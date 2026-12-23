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

	j.step(job.ID, "backup")
	switch job.Backup {
	case "snapshot":
		name := map[string]string{"os": "vor-os-update-"}[job.Kind]
		if name == "" {
			name = "vor-update-"
		}
		name += time.Now().Format("20060102-1504")
		log.Say("Snapshot " + name)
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
		return j.finishSystem(ctx, job, log, code)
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
	return j.verify(ctx, job, log)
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
	vmid := strconv.Itoa(job.VMID)
	j.step(job.ID, "check")
	log.Say("Prüfen")
	container, err := j.host.Container(ctx, job.VMID)
	if err != nil {
		return fail("not_here", "%v", err)
	}
	if container.Lock != "" {
		return fail("locked", "%s", container.Lock)
	}
	if exists, err := j.host.HasSnapshot(ctx, job.VMID, job.Snapshot); err != nil || !exists {
		return fail("snapshot_missing", "%s", job.Snapshot)
	}

	j.step(job.ID, "rollback")
	log.Say("Zurückrollen auf " + job.Snapshot)
	code, err := j.host.run.Stream(ctx, log, "pct", "rollback", vmid, job.Snapshot, "--start", "1")
	if err != nil || code != 0 {
		return fail("rollback_failed", "%s", reason(err, log))
	}
	for _, other := range j.store.List() {
		if other.Type == "update" && other.VMID == job.VMID && other.Snapshot == job.Snapshot {
			j.store.Update(other.ID, func(job *Job) { job.RolledBack = true })
		}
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
