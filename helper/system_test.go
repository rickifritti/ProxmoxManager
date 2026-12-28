package main

import (
	"encoding/json"
	"os/exec"
	"slices"
	"strings"
	"testing"
	"time"
)

const systemOutput = "ID=debian\nVERSION=13\n" + systemMarker + `
NOTE: This is only a simulation!
Inst libssl3t64 [3.5.1-1] (3.5.4-1 Debian-Security:13/stable-security [amd64])
Inst base-files [13.8] (13.8+deb13u2 Debian:13.2/stable [amd64]) []
Inst grafana [12.3.0] (12.3.1 grafana stable:stable [amd64])
Inst libneu (1.0 Debian:13.2/stable, Debian-Security:13/stable-security [amd64])
Conf libssl3t64 (3.5.4-1 Debian-Security:13/stable-security [amd64])
` + sourceMarker + `
Installed: base-files 13.8 base-files 13.8
Installed: libssl3t64 3.5.1-1 openssl 3.5.1-1
Installed: grafana 12.3.0 grafana 12.3.0
Package: libssl3t64
Source: openssl
Version: 3.5.4-1
Package: libssl3t64
Source: openssl
Version: 3.5.1-1
Package: base-files
Version: 13.8+deb13u2
Package: libneu
Version: 1.0
Source: neu (1.0~rc1)
`

func osRequest(backup string) string {
	return `{"type":"update","kind":"os","vmid":101,"backup":"` + backup + `","poolLimit":85}`
}

func TestParseSystem(t *testing.T) {
	t.Parallel()
	got := parseSystem(systemOutput)
	if got.Name != "Debian 13" || got.Packages != 4 || got.Security != 2 || !slices.Equal(got.Other, []string{"grafana"}) || got.Error != "" {
		t.Errorf("%+v", got)
	}
	want := []Package{
		{Name: "libssl3t64", From: "3.5.1-1", To: "3.5.4-1", Security: true, Source: "openssl", SourceFrom: "3.5.1-1", SourceTo: "3.5.4-1"},
		{Name: "base-files", From: "13.8", To: "13.8+deb13u2", Source: "base-files", SourceFrom: "13.8", SourceTo: "13.8+deb13u2"},
		{Name: "grafana", From: "12.3.0", To: "12.3.1", Foreign: true},
		{Name: "libneu", To: "1.0", Security: true, Source: "neu", SourceTo: "1.0~rc1"},
	}
	if !slices.Equal(got.List, want) {
		t.Errorf("%+v", got.List)
	}
	ubuntu := parseSystem("ID=ubuntu\nVERSION=24.04\n" + systemMarker + "\nInst bash [5.2] (5.3 Ubuntu:24.04/noble-updates, Ubuntu:24.04/noble-security [amd64])\n")
	if ubuntu.Name != "Ubuntu 24.04" || ubuntu.Packages != 1 || ubuntu.Security != 1 || ubuntu.Other != nil {
		t.Errorf("%+v", ubuntu)
	}
	// Whatever is unclear must never look like "up to date".
	for _, output := range []string{"", "ID=debian\nVERSION=13\n", "ID=debian\nVERSION=13\nINCOMPLETE=1\n" + systemMarker + "\n"} {
		if parseSystem(output).Error == "" {
			t.Errorf("%q gilt als aktuell", output)
		}
	}
	if got := parseSystem("ID=debian\nVERSION=<b>\n" + systemMarker + "\n"); got.Name != "Debian" || got.Error != "" {
		t.Errorf("%+v", got)
	}
}

func TestSystemUpdate(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	// No tag of the community scripts and no update command are needed here.
	h.set("config-101", "hostname: app\nostype: ubuntu\nrootfs: local-lvm:vm-101-disk-0,size=4G\n")
	h.set("inspect-code", "3")
	job := h.order(osRequest("snapshot"))
	h.expect(job, Done, "")
	if job.Kind != "os" || job.Packages != 4 || job.Restarted || !strings.HasPrefix(job.Snapshot, "vor-os-update-") || !job.keepsSnapshot() {
		t.Errorf("%+v", job)
	}
	if calls := h.calls(); strings.Contains(calls, "pct reboot") || strings.Contains(calls, "/usr/bin/update") || !strings.Contains(calls, "pct snapshot 101 vor-os-update-") {
		t.Errorf("%s", calls)
	}
	h.set("restart", "yes")
	job = h.order(osRequest("none"))
	h.expect(job, Done, "")
	if !job.Restarted || !strings.Contains(h.calls(), "pct reboot 101 --timeout 120") {
		t.Errorf("Neustart fehlt: %+v", job)
	}
	h.set("restart-out", "timeout\n")
	h.expect(h.order(osRequest("none")), Failed, "restart_failed")
	h.set("calls", "")
	h.set("os-update", "echo '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.'")
	h.expect(h.order(osRequest("none")), Done, "")
	if strings.Contains(h.calls(), "pct reboot") {
		t.Error("Ohne neue Pakete darf nichts neu starten")
	}
	h.set("restart", "no")
	h.set("os-update", "exit 76")
	h.expect(h.order(osRequest("none")), Failed, "sources_failed")
	h.set("os-update", "echo 'E: dpkg was interrupted'; exit 100")
	if job := h.order(osRequest("none")); job.Error != "update_failed" || job.Detail != "Exit-Code 100: E: dpkg was interrupted" {
		t.Errorf("%+v", job)
	}
	h.set("config-101", "hostname: app\nostype: alpine\ntags: community-script\n")
	h.expect(h.order(osRequest("none")), Failed, "os_unsupported")
}

func TestSystemOrdersAreChecked(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	for _, body := range []string{
		strings.Replace(osRequest("none"), `"os"`, `"apt"`, 1),
		`{"type":"cleanup","kind":"os","vmid":101,"job":"0123456789abcdef"}`,
	} {
		if code, _ := h.send("POST", "/v1/jobs", body, nil); code != 400 {
			t.Errorf("%s: %d", body, code)
		}
	}
	if code, _ := h.send("POST", "/v1/jobs", strings.Replace(osRequest("none"), "101", "150", 1), nil); code != 403 {
		t.Errorf("eigener Container: %d", code)
	}
}

func TestListSystems(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	list := func(path string) SystemInfo {
		t.Helper()
		code, answer := h.send("GET", path, "", nil)
		var infos []SystemInfo
		if err := json.Unmarshal([]byte(answer), &infos); err != nil || code != 200 || len(infos) != 1 || infos[0].VMID != 101 {
			t.Fatalf("%d %s", code, answer)
		}
		return infos[0]
	}
	if first := list("/v1/systems"); first.CheckedAt != 0 || !first.Supported {
		t.Errorf("Die erste Antwort darf nicht warten: %+v", first)
	}
	if info := list("/v1/systems?wait=1"); info.CheckedAt == 0 || info.Packages != 4 {
		t.Errorf("%+v", info)
	}
	h.api.running.Wait()
	h.set("system", "ID=debian\nVERSION=13\n"+systemMarker+"\n")
	if info := list("/v1/systems?wait=1"); info.Packages != 4 {
		t.Errorf("Bekanntes wird nicht ständig neu geprüft: %+v", info)
	}
	h.expect(h.order(osRequest("none")), Done, "")
	if info := list("/v1/systems?wait=1"); info.Packages != 0 || info.Error != "" {
		t.Errorf("Nach einem Update wird neu geprüft: %+v", info)
	}
	h.api.forget(101)
	h.set("system-code", "100")
	if info := list("/v1/systems?wait=1"); info.Error != "check" {
		t.Errorf("%+v", info)
	}
	h.set("config-101", "hostname: app\nostype: alpine\n")
	h.api.forget(101)
	begin := time.Now()
	if info := list("/v1/systems?wait=1"); info.Supported || info.CheckedAt != 0 || time.Since(begin) > 5*time.Second {
		t.Errorf("%+v", info)
	}
}

// Runs on GitHub, where the output of a real apt can be read.
func TestCheckOnARealSystem(t *testing.T) {
	t.Parallel()
	if _, err := exec.LookPath("apt-get"); err != nil {
		t.Skip("kein apt")
	}
	out, err := exec.Command("sh", "-c", systemCheckScript).Output()
	if err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
	got := parseSystem(string(out))
	if want := strings.Count(string(out), "\nInst "); got.Packages != want || !strings.Contains(got.Name, " ") {
		t.Errorf("%d Pakete erwartet: %+v", want, got)
	}
	for _, waiting := range got.List {
		if !waiting.Foreign && waiting.Source == "" {
			t.Errorf("Quellpaket fehlt: %+v", waiting)
		}
	}
	if !strings.Contains(string(out), "\nInstalled: dpkg ") {
		t.Error("Die Quellen der installierten Pakete fehlen")
	}
	if out, err := exec.Command("sh", "-c", restartScript).Output(); err != nil || !slices.Contains([]string{"yes", "no"}, strings.TrimSpace(string(out))) {
		t.Errorf("%v %q", err, out)
	}
}

func TestSystemScriptsAreValid(t *testing.T) {
	t.Parallel()
	for _, script := range []string{systemUpdateScript, systemCheckScript, restartScript, crashedScript} {
		if out, err := exec.Command("/bin/sh", "-n", "-c", script).CombinedOutput(); err != nil {
			t.Errorf("%v: %s", err, out)
		}
	}
}
