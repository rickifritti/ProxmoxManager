package main

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Failure is an expected way for a job to end. The app explains the code.
type Failure struct {
	Code   string
	Detail string
	State  State
}

func (f *Failure) Error() string { return f.Code + ": " + f.Detail }

func fail(code, format string, args ...any) error {
	return &Failure{code, fmt.Sprintf(format, args...), Failed}
}

// Jobs carries out updates, rollbacks and cleanups, one at a time.
type Jobs struct {
	store *Store
	// guests is held while something works inside a container, so that a look for
	// new packages and a job never get in each other's way.
	guests  sync.Mutex
	host    Host
	ownVMID int
	// updateLimit is a safety net above the time limit inside the container.
	updateLimit   time.Duration
	verifyLimit   time.Duration
	verifyEvery   time.Duration
	onFinish      func(vmid int)
	afterEachStep func(Job) // for tests
}

func (j *Jobs) step(id, step string) {
	job := j.store.Update(id, func(job *Job) { job.Step = step })
	if j.afterEachStep != nil {
		j.afterEachStep(job)
	}
}

// Run carries out a stored job until it has a result.
func (j *Jobs) Run(ctx context.Context, job Job) {
	log, err := j.store.OpenLog(job.ID)
	if err == nil {
		defer log.Close()
		j.guests.Lock()
		defer j.guests.Unlock()
		// Checked again here, so that no path around the API can touch the app itself.
		if job.VMID == j.ownVMID {
			err = fail("own_container", "VMID %d", job.VMID)
		} else if job.Type == "rollback" {
			err = j.rollback(ctx, job, log)
		} else if job.Type == "cleanup" {
			err = j.cleanup(ctx, job, log)
		} else {
			err = j.update(ctx, job, log)
		}
	}
	if ctx.Err() != nil {
		return // The helper is stopping. The next start marks the job as interrupted.
	}
	j.store.Update(job.ID, func(job *Job) {
		job.State, job.EndedAt = Done, time.Now().Unix()
		if err == nil {
			return
		}
		var failure *Failure
		if !errors.As(err, &failure) {
			failure = &Failure{"internal", err.Error(), Failed}
		}
		job.State, job.Error, job.Detail = failure.State, failure.Code, failure.Detail
	})
	if j.onFinish != nil {
		j.onFinish(job.VMID)
	}
}

func (j *Jobs) update(ctx context.Context, job Job, log *LogWriter) error {
	vmid := strconv.Itoa(job.VMID)

	j.step(job.ID, "check")
	log.Say("Prüfen")
	container, shell, before, err := j.check(ctx, job, log)
	if err != nil {
		return err
	}
	if job.AutoRollback {
		if reason := j.cannotJudge(ctx, job, log); reason != "" {
			job = j.store.Update(job.ID, func(job *Job) { job.AutoRollback, job.NoRollback = false, reason })
		}
	}

	crashed, _ := j.crashes(ctx, job.VMID, looksBefore)

	j.step(job.ID, "backup")
	switch job.Backup {
	case "snapshot":
		name := map[string]string{"os": "vor-os-update-"}[job.Kind]
		if name == "" {
			name = "vor-update-"
		}
		name += time.Now().Format("20060102-1504")
		log.Say("Snapshot " + name)
		j.store.Update(job.ID, func(job *Job) { job.PlannedSnapshot = name })
		code, err := j.host.run.Stream(ctx, log, "pct", "snapshot", vmid, name,
			"--description", "Vor dem Update angelegt von ProxmoxManager")
		if err != nil || code != 0 {
			return fail("backup_failed", "%s", reason(err, log))
		}
		j.store.Update(job.ID, func(job *Job) { job.Snapshot = name })
	case "backup":
		log.Say("Backup nach " + job.Storage)
		// --remove 0: this run must not delete older backups.
		code, err := j.host.run.Stream(ctx, log, "vzdump", vmid, "--storage", job.Storage,
			"--mode", "snapshot", "--compress", "zstd", "--remove", "0",
			"--notes-template", "{{guestname}}, vor dem Update (ProxmoxManager)")
		if err != nil || code != 0 {
			return fail("backup_failed", "%s", reason(err, log))
		}
		j.store.Update(job.ID, func(job *Job) { job.BackedUp = true })
	case "none":
		log.Say("Ohne Sicherung")
	default:
		return fail("internal", "Sicherung %q", job.Backup)
	}

	err = j.install(ctx, job, container, shell, before, crashed, log)
	if err == nil || !job.AutoRollback || ctx.Err() != nil {
		return err
	}
	job, _ = j.store.Get(job.ID) // The snapshot has been noted there in the meantime.
	return j.undo(ctx, job, log, err)
}

// install runs the update command and looks whether the service works afterwards.
func (j *Jobs) install(ctx context.Context, job Job, container Container, shell string, before Inspection, crashed map[string]int, log *LogWriter) error {
	vmid := strconv.Itoa(job.VMID)
	j.step(job.ID, "update")
	script := updateScript
	if job.Kind == "os" {
		script = systemUpdateScript
		log.Say("OS-Update von " + container.Name)
	} else {
		log.Say("Update von " + container.Name)
	}
	limit, cancel := context.WithTimeout(ctx, j.updateLimit)
	defer cancel()
	code, err := j.host.run.Stream(limit, log, "pct", "exec", vmid, "--", shell, "-c", script)
	switch {
	case errors.Is(err, context.DeadlineExceeded), code == 124, code == 143: // 143 on Alpine
		return fail("timeout", "%s", log.Last())
	case code == 137:
		return fail("killed", "Exit-Code 137: %s", log.Last())
	case err != nil:
		return fail("update_failed", "%v", err)
	case job.Kind == "os":
		return j.finishSystem(ctx, job, crashed, log, code)
	case code == 75:
		return &Failure{"needs_input", log.Last(), NeedsInput}
	case code == 113:
		return fail("too_small", "Exit-Code 113: %s", log.Last())
	case code == 114:
		return fail("disk_full", "Exit-Code 114: %s", log.Last())
	case code != 0:
		detail := log.Last()
		if noted, err := j.host.run.Output(ctx, "pct", "exec", vmid, "--", "sh", "-c", reasonScript); err == nil && strings.TrimSpace(noted) != "" {
			detail = strings.TrimSpace(noted)
		}
		return fail("update_failed", "Exit-Code %d: %s", code, detail)
	}
	j.notice(ctx, job, before)
	if err := j.verify(ctx, job, log); err != nil {
		return err
	}
	return j.noNewCrash(ctx, job, crashed, log)
}

// cannotJudge says why a failed check after the update would prove nothing. Empty if it would.
func (j *Jobs) cannotJudge(ctx context.Context, job Job, log *LogWriter) string {
	// Behind another address, for example that of a proxy, something else may have failed.
	out, _ := j.host.run.Output(ctx, "pct", "exec", strconv.Itoa(job.VMID), "--", "sh", "-c", addressScript)
	if !ownsAddress(out, job.CheckURL) {
		log.Say("Kein automatisches Zurückrollen: Die Adresse für den Funktionscheck gehört nicht zu diesem Container")
		return "other_address"
	}
	client := checkClient()
	for range 3 {
		if _, err := askService(ctx, client, job.CheckURL); err == nil {
			return ""
		}
		select {
		case <-ctx.Done():
			return "unclear"
		case <-time.After(j.verifyEvery):
		}
	}
	log.Say("Kein automatisches Zurückrollen: Der Dienst antwortet schon vor dem Update nicht")
	return "down_before"
}

// undo goes back to the snapshot of a failed update, but only if the service is
// clearly down. Otherwise the update stays as it is and the cause is returned.
func (j *Jobs) undo(ctx context.Context, job Job, log *LogWriter, cause error) error {
	keep := func(reason, text string) error {
		log.Say("Nicht zurückgerollt: " + text)
		j.store.Update(job.ID, func(job *Job) { job.NoRollback = reason })
		return cause
	}
	var failure *Failure
	known := errors.As(cause, &failure)
	if known && failure.Code == "service_crashed" {
		// Going back would throw away data for a service that may not matter.
		return keep("still_answering", "Die Adresse des Dienstes antwortet noch")
	}
	if !known || failure.Code != "not_answering" {
		// The update command has failed, but the service may have survived that.
		if j.verify(ctx, job, log) == nil {
			return keep("still_running", "Der Dienst läuft trotzdem")
		}
	}
	// Asked once more right before data is thrown away.
	_, down := askService(ctx, checkClient(), job.CheckURL)
	running, err := j.host.Running(ctx, job.VMID)
	if ctx.Err() != nil {
		return cause
	}
	if err != nil || running && !clearlyDown(down) {
		return keep("unclear", "Es ist unklar, ob es am Update liegt")
	}

	j.step(job.ID, "rollback")
	log.Say("Der Dienst läuft nicht. Automatisch zurück auf " + job.Snapshot)
	err = j.canRestore(ctx, job.VMID, job.Snapshot)
	if err == nil {
		err = j.restore(ctx, job.VMID, job.Snapshot, log)
	}
	if err != nil {
		return fail("auto_rollback_failed", "%v", err)
	}
	answer, err := waitForService(ctx, job.CheckURL, j.verifyLimit, j.verifyEvery)
	if err != nil {
		return fail("rolled_back_down", "%v", err)
	}
	log.Say(answer)
	return fail("rolled_back", "%v", cause)
}

// findSnapshots looks for snapshots whose job was interrupted while they were created.
// Without this, nobody would know that they belong to the app, and they would stay forever.
func (j *Jobs) findSnapshots(ctx context.Context) {
	for _, job := range j.store.List() {
		if job.State != Interrupted || job.PlannedSnapshot == "" || job.Snapshot != "" {
			continue
		}
		// Whatever is unclear is looked at again after the next start.
		if exists, err := j.host.HasSnapshot(ctx, job.VMID, job.PlannedSnapshot); err == nil && exists {
			j.store.Update(job.ID, func(job *Job) { job.Snapshot = job.PlannedSnapshot })
		}
	}
}

func (j *Jobs) canRestore(ctx context.Context, vmid int, snapshot string) error {
	container, err := j.host.Container(ctx, vmid)
	if err != nil {
		return fail("not_here", "%v", err)
	}
	if container.Lock != "" {
		return fail("locked", "%s", container.Lock)
	}
	if exists, err := j.host.HasSnapshot(ctx, vmid, snapshot); err != nil || !exists {
		return fail("snapshot_missing", "%s", snapshot)
	}
	return nil
}

// restore goes back to a snapshot and starts the container.
func (j *Jobs) restore(ctx context.Context, vmid int, snapshot string, log *LogWriter) error {
	code, err := j.host.run.Stream(ctx, log, "pct", "rollback", strconv.Itoa(vmid), snapshot, "--start", "1")
	if err != nil || code != 0 {
		return fail("rollback_failed", "%s", reason(err, log))
	}
	for _, other := range j.store.List() {
		if other.Type == "update" && other.VMID == vmid && other.Snapshot == snapshot {
			j.store.Update(other.ID, func(job *Job) { job.RolledBack = true })
		}
	}
	return nil
}

// check makes sure that an update can start. Whatever is unclear stops it.
func (j *Jobs) check(ctx context.Context, job Job, log *LogWriter) (Container, string, Inspection, error) {
	var inspection Inspection
	container, err := j.host.Container(ctx, job.VMID)
	stop := func(err error) (Container, string, Inspection, error) { return container, "", inspection, err }
	if err != nil {
		return stop(fail("not_here", "%v", err))
	}
	if job.Kind == "os" && !hasApt(container.OSType) {
		return stop(fail("os_unsupported", "%s", container.OSType))
	}
	if job.Kind != "os" && !container.Community {
		return stop(fail("not_community", "Tag community-script fehlt"))
	}
	if container.Lock != "" {
		return stop(fail("locked", "%s", container.Lock))
	}
	running, err := j.host.Running(ctx, job.VMID)
	if err != nil {
		return stop(fail("internal", "%v", err))
	}
	if !running {
		return stop(fail("not_running", "Der Container läuft nicht"))
	}
	shell := shellFor(container.OSType)
	if shell == "" {
		return stop(fail("unknown_system", "%s", container.OSType))
	}
	updating, err := j.host.run.Output(ctx, "pct", "exec", strconv.Itoa(job.VMID), "--", "sh", "-c", updatingScript)
	if err != nil {
		return stop(fail("internal", "%v", err))
	}
	if strings.TrimSpace(updating) != "no" {
		return stop(fail("still_updating", "/usr/bin/update"))
	}
	if job.Backup == "snapshot" && len(container.BindMounts) > 0 {
		return stop(fail("bind_mount", "%s", strings.Join(container.BindMounts, ", ")))
	}
	if job.Backup == "backup" {
		active, err := j.host.BackupStorageActive(ctx, job.Storage)
		if err != nil || !active {
			return stop(fail("storage_missing", "%s", job.Storage))
		}
	}
	pools, err := j.host.Pools(ctx, container.Volumes)
	if err != nil {
		return stop(fail("pool_unknown", "%v", err))
	}
	for _, pool := range pools {
		log.Say(fmt.Sprintf("Thin-Pool %s: Daten %.1f %%, Metadaten %.1f %%", pool.Name, pool.Data, pool.Metadata))
		if max(pool.Data, pool.Metadata) >= float64(job.PoolLimit) {
			return stop(fail("pool_full", "%s: Daten %.1f %%, Metadaten %.1f %%, Grenze %d %%",
				pool.Name, pool.Data, pool.Metadata, job.PoolLimit))
		}
	}
	if job.Kind == "os" {
		return container, shell, inspection, nil
	}
	inspection, err = j.Inspect(ctx, job.VMID)
	if err != nil {
		return stop(fail("no_updater", "%v", err))
	}
	if inspection.Retired {
		return stop(fail("retired_source", "git.community-scripts.org in /usr/bin/update"))
	}
	return container, shell, inspection, nil
}

func (j *Jobs) Inspect(ctx context.Context, vmid int) (Inspection, error) {
	out, err := j.host.run.Output(ctx, "pct", "exec", strconv.Itoa(vmid), "--", "sh", "-c", inspectScript)
	return parseInspection(out), err
}

// notice records what the update changed. Nothing here can make it fail.
func (j *Jobs) notice(ctx context.Context, job Job, before Inspection) {
	var changes []VersionChange
	if after, err := j.Inspect(ctx, job.VMID); err == nil {
		for name, version := range after.Versions {
			if old, known := before.Versions[name]; known && old != version {
				changes = append(changes, VersionChange{name, old, version})
			}
		}
		slices.SortFunc(changes, func(a, b VersionChange) int { return strings.Compare(a.Name, b.Name) })
	}
	reboot, _ := j.host.run.Output(ctx, "pct", "exec", strconv.Itoa(job.VMID), "--", "sh", "-c", rebootScript)
	j.store.Update(job.ID, func(job *Job) {
		job.Changes, job.RebootRequired = changes, strings.TrimSpace(reboot) == "yes"
	})
}

func (j *Jobs) rollback(ctx context.Context, job Job, log *LogWriter) error {
	j.step(job.ID, "check")
	log.Say("Prüfen")
	if err := j.canRestore(ctx, job.VMID, job.Snapshot); err != nil {
		return err
	}
	j.step(job.ID, "rollback")
	log.Say("Zurückrollen auf " + job.Snapshot)
	if err := j.restore(ctx, job.VMID, job.Snapshot, log); err != nil {
		return err
	}
	return j.verify(ctx, job, log)
}

// cleanup deletes the snapshot of one update of this app, and never any other.
func (j *Jobs) cleanup(ctx context.Context, job Job, log *LogWriter) error {
	j.step(job.ID, "check")
	log.Say("Prüfen")
	update, ok := j.store.Get(job.Target)
	if !ok || update.VMID != job.VMID || !update.keepsSnapshot() {
		return fail("snapshot_missing", "%s", job.Target)
	}
	container, err := j.host.Container(ctx, job.VMID)
	if err != nil {
		return fail("not_here", "%v", err)
	}
	if container.Lock != "" {
		return fail("locked", "%s", container.Lock)
	}
	exists, err := j.host.HasSnapshot(ctx, job.VMID, update.Snapshot)
	if err != nil {
		return fail("cleanup_failed", "%v", err)
	}
	if exists {
		j.step(job.ID, "cleanup")
		log.Say("Snapshot löschen: " + update.Snapshot)
		code, err := j.host.run.Stream(ctx, log, "pct", "delsnapshot", strconv.Itoa(job.VMID), update.Snapshot)
		if err != nil || code != 0 {
			return fail("cleanup_failed", "%s", reason(err, log))
		}
	} else {
		log.Say("Den Snapshot gibt es nicht mehr: " + update.Snapshot)
	}
	j.store.Update(update.ID, func(job *Job) { job.SnapshotDeleted = true })
	return nil
}

func (j *Jobs) verify(ctx context.Context, job Job, log *LogWriter) error {
	j.step(job.ID, "verify")
	if job.CheckURL == "" {
		log.Say("Kein Funktionscheck, weil keine Adresse eingetragen ist")
		return nil
	}
	log.Say("Funktionscheck: " + job.CheckURL)
	answer, err := waitForService(ctx, job.CheckURL, j.verifyLimit, j.verifyEvery)
	if err != nil {
		j.store.Update(job.ID, func(job *Job) { job.Verified = "failed" })
		return fail("not_answering", "%v", err)
	}
	log.Say(answer)
	j.store.Update(job.ID, func(job *Job) { job.Verified = "ok" })
	return nil
}

func reason(err error, log *LogWriter) string {
	if err != nil {
		return err.Error()
	}
	return log.Last()
}
