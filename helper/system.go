package main

import (
	"context"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// Everything about the packages of the system in a container (Debian and Ubuntu).
// Like the scripts for apps, these are fixed and nothing is ever inserted into them.
const (
	aptEnvironment = `export DEBIAN_FRONTEND=noninteractive APT_LISTCHANGES_FRONTEND=none NEEDRESTART_MODE=a LC_ALL=C TERM=dumb PAGER=cat
`
	// Error-Mode=any: a source that does not answer is an error, not just a warning.
	// Settings that the user has changed stay as they are (confold).
	systemUpdateScript = aptEnvironment + `timeout -k 30 600 apt-get -o APT::Update::Error-Mode=any update || incomplete=1
timeout -k 30 3000 apt-get -y -o DPkg::Lock::Timeout=300 -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold --with-new-pkgs upgrade || exit $?
[ -z "$incomplete" ] || exit 76`

	systemMarker = "@@proxmoxmanager-packages@@"
	// Only looks: -s changes nothing. The list of available packages is loaded before.
	systemCheckScript = aptEnvironment + `. /etc/os-release
printf 'ID=%s\nVERSION=%s\n' "$ID" "$VERSION_ID"
timeout 45 apt-get -qq -o APT::Update::Error-Mode=any update >/dev/null 2>&1 || echo INCOMPLETE=1
echo '` + systemMarker + `'
apt-get -s --with-new-pkgs upgrade`

	// A restart is needed if the system says so, or if programs still use a library that has been replaced.
	restartScript = `if [ -e /var/run/reboot-required ] || grep -qsE ' /(usr/)?lib/.*[.]so[^ ]* [(]deleted[)]$' /proc/[0-9]*/maps; then echo yes; else echo no; fi`
)

// systemTTL is how long the number of waiting packages is believed.
const systemTTL = 6 * time.Hour

func hasApt(osType string) bool { return osType == "debian" || osType == "ubuntu" }

// SystemInfo tells which packages wait in a container.
type SystemInfo struct {
	VMID int `json:"vmid"`
	// Supported is false for systems without apt, such as Alpine.
	Supported bool   `json:"supported"`
	Name      string `json:"name,omitempty"` // for example "Debian 13"
	Packages  int    `json:"packages"`
	Security  int    `json:"security"`
	// Other holds packages that do not come from Debian or Ubuntu. These are often apps.
	Other []string `json:"other,omitempty"`
	Error string   `json:"error,omitempty"`
	// CheckedAt is 0 until the container has been looked at.
	CheckedAt int64 `json:"checkedAt"`
}

var (
	systemVersion = regexp.MustCompile(`^[0-9][0-9.]{0,9}$`)
	packageLine   = regexp.MustCompile(`^Inst ([a-z0-9][a-z0-9+.:-]{0,80}) (?:\[[^\]]*\] )?\(\S+ ([^\[)]*)`)
	packageCount  = regexp.MustCompile(`(?m)^(\d{1,6}) upgraded, (\d{1,6}) newly installed`)
)

func parseSystem(output string) SystemInfo {
	info := SystemInfo{Supported: true}
	head, packages, complete := strings.Cut(output, "\n"+systemMarker+"\n")
	fields := map[string]string{}
	for line := range strings.Lines(head) {
		key, value, _ := strings.Cut(strings.TrimSpace(line), "=")
		fields[key] = value
	}
	info.Name = map[string]string{"debian": "Debian", "ubuntu": "Ubuntu"}[fields["ID"]]
	if info.Name != "" && systemVersion.MatchString(fields["VERSION"]) {
		info.Name += " " + fields["VERSION"]
	}
	for line := range strings.Lines(packages) {
		match := packageLine.FindStringSubmatch(line)
		if match == nil {
			continue
		}
		info.Packages++
		if strings.Contains(strings.ToLower(match[2]), "security") {
			info.Security++
		}
		if !strings.HasPrefix(match[2], "Debian") && !strings.HasPrefix(match[2], "Ubuntu") && len(info.Other) < 5 {
			info.Other = append(info.Other, match[1])
		}
	}
	// Nothing found, but not everything was asked: that is not the same as "up to date".
	if !complete || fields["INCOMPLETE"] != "" && info.Packages == 0 {
		info.Error = "sources"
	}
	return info
}

func (j *Jobs) checkSystem(ctx context.Context, vmid int) SystemInfo {
	j.guests.Lock()
	defer j.guests.Unlock()
	out, err := j.host.run.Output(ctx, "pct", "exec", strconv.Itoa(vmid), "--", "sh", "-c", systemCheckScript)
	info := parseSystem(out)
	if err != nil {
		info.Error = "check"
	}
	info.VMID, info.CheckedAt = vmid, time.Now().Unix()
	return info
}

// finishSystem explains the result of the package update and restarts the container if that is needed.
func (j *Jobs) finishSystem(ctx context.Context, job Job, log *LogWriter, code int) error {
	last := log.Last()
	if code != 0 && code != 76 {
		return fail("update_failed", "Exit-Code %d: %s", code, last)
	}
	packages := 0
	if chunk, err := j.store.ReadLog(job.ID, 0); err == nil {
		if match := packageCount.FindStringSubmatch(chunk.Text); match != nil {
			upgraded, _ := strconv.Atoi(match[1])
			added, _ := strconv.Atoi(match[2])
			packages = upgraded + added
		}
	}
	j.store.Update(job.ID, func(job *Job) { job.Packages = packages })

	vmid := strconv.Itoa(job.VMID)
	needed, _ := j.host.run.Output(ctx, "pct", "exec", vmid, "--", "sh", "-c", restartScript)
	if packages > 0 && strings.TrimSpace(needed) == "yes" {
		j.step(job.ID, "restart")
		log.Say("Neustart, damit alle Programme die neuen Pakete nutzen")
		limit, cancel := context.WithTimeout(ctx, 5*time.Minute)
		defer cancel()
		code, err := j.host.run.Stream(limit, log, "pct", "reboot", vmid, "--timeout", "120")
		if err != nil || code != 0 {
			return fail("restart_failed", "%s", reason(err, log))
		}
		j.store.Update(job.ID, func(job *Job) { job.Restarted = true })
	}
	if err := j.verify(ctx, job, log); err != nil {
		return err
	}
	if code == 76 {
		return fail("sources_failed", "apt-get update: nicht alle Paketquellen haben geantwortet")
	}
	return nil
}

// listSystems answers at once with what is known and looks for new packages in the
// background. With ?wait=1 it answers after that.
func (a *API) listSystems(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	infos, stale, err := a.knownSystems(ctx)
	if err != nil {
		refuse(w, 500, "internal", err.Error())
		return
	}
	if len(stale) > 0 {
		done := a.checkSystems(stale)
		if r.URL.Query().Get("wait") == "1" {
			select {
			case <-done:
			case <-ctx.Done():
				return
			}
			if infos, _, err = a.knownSystems(ctx); err != nil {
				refuse(w, 500, "internal", err.Error())
				return
			}
		}
	}
	reply(w, 200, infos)
}

func (a *API) knownSystems(ctx context.Context) (infos []SystemInfo, stale []int, err error) {
	vmids, err := a.jobs.host.RunningContainers(ctx)
	if err != nil {
		return nil, nil, err
	}
	infos = []SystemInfo{}
	for _, vmid := range vmids {
		if vmid == a.jobs.ownVMID {
			continue
		}
		a.mu.Lock()
		info, ok := a.systems[vmid]
		a.mu.Unlock()
		if !ok {
			container, err := a.jobs.host.Container(ctx, vmid)
			if err != nil {
				continue
			}
			info = SystemInfo{VMID: vmid, Supported: hasApt(container.OSType)}
			a.mu.Lock()
			a.systems[vmid] = info
			a.mu.Unlock()
		}
		age := systemTTL
		if info.Error != "" {
			age = 15 * time.Minute
		}
		if info.Supported && time.Since(time.Unix(info.CheckedAt, 0)) > age {
			stale = append(stale, vmid)
		}
		infos = append(infos, info)
	}
	return infos, stale, nil
}

// checkSystems looks into the containers one after the other. There is never more than one round.
func (a *API) checkSystems(vmids []int) <-chan struct{} {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.checking != nil {
		return a.checking
	}
	done := make(chan struct{})
	a.checking = done
	a.running.Add(1)
	go func() {
		defer a.running.Done()
		for _, vmid := range vmids {
			if a.background.Err() != nil {
				break
			}
			info := a.jobs.checkSystem(a.background, vmid)
			a.mu.Lock()
			a.systems[vmid] = info
			a.mu.Unlock()
		}
		a.mu.Lock()
		a.checking = nil
		a.mu.Unlock()
		close(done)
	}()
	return done
}
