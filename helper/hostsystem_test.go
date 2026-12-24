package main

import (
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

const hostUpgrade = `NOTE: This is only a simulation!
Inst openssl [3.5.1-1] (3.5.4-1 Debian-Security:13/stable-security [amd64])
Inst pve-manager [9.1.1] (9.1.4 Proxmox:13/stable [amd64])
Inst proxmox-kernel-6.17.4-1-pve-signed (6.17.4-1 Proxmox:13/stable [amd64])
`

func newProxmox(t *testing.T) *fakeHost {
	t.Helper()
	h := newFakeHost(t)
	h.rootFile("etc/os-release", "PRETTY_NAME=\"Debian GNU/Linux 13 (trixie)\"\nVERSION_ID=\"13\"\nID=debian\n")
	h.rootFile("proc/sys/kernel/osrelease", "6.17.2-1-pve\n")
	h.rootFile("boot/vmlinuz-6.17.2-1-pve", "")
	h.rootFile("var/lib/dpkg/status", "")
	h.dpkgAt(time.Now().Add(-time.Hour))
	h.set("upgrade", hostUpgrade)
	h.set("apt-error", "")
	h.program("apt-get", `#!/bin/sh
echo "apt-get $*" >> '@DIR@/calls'
case "$*" in
*" update") [ ! -s '@DIR@/apt-error' ] || { cat '@DIR@/apt-error' >&2; exit 100; } ;;
"-s dist-upgrade") cat '@DIR@/upgrade' ;;
*) exit 99 ;;
esac
`)
	h.program("dpkg-query", "#!/bin/sh\necho 'Installed: openssl 3.5.1-1 openssl 3.5.1-1'\n")
	h.program("apt-cache", "#!/bin/sh\necho \"apt-cache $*\" >> '@DIR@/calls'\nprintf 'Package: openssl\\nVersion: 3.5.4-1\\nDescription: x\\n Source: falsch\\n'\n")
	return h
}

func (h *fakeHost) rootFile(name, content string) {
	path := filepath.Join(h.dir, "root", name)
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		h.t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		h.t.Fatal(err)
	}
}

func (h *fakeHost) dpkgAt(at time.Time) {
	if err := os.Chtimes(filepath.Join(h.dir, "root/var/lib/dpkg/status"), at, at); err != nil {
		h.t.Fatal(err)
	}
}

// host asks twice: the first question starts the check, the second one gets its result.
func (h *fakeHost) host() HostInfo {
	h.t.Helper()
	var info HostInfo
	for range 2 {
		code, answer := h.send("GET", "/v1/host", "", nil)
		info = HostInfo{}
		if err := json.Unmarshal([]byte(answer), &info); err != nil || code != 200 {
			h.t.Fatalf("%d %s", code, answer)
		}
		h.api.running.Wait()
	}
	return info
}

func TestHostSystem(t *testing.T) {
	t.Parallel()
	h := newProxmox(t)
	if _, answer := h.send("GET", "/v1/host", "", nil); !strings.Contains(answer, `"checkedAt":0`) {
		t.Errorf("Die erste Antwort darf nicht warten: %s", answer)
	}
	h.api.running.Wait()
	info := h.host()
	want := []Package{
		{Name: "openssl", From: "3.5.1-1", To: "3.5.4-1", Security: true, Source: "openssl", SourceFrom: "3.5.1-1", SourceTo: "3.5.4-1"},
		{Name: "pve-manager", From: "9.1.1", To: "9.1.4", Foreign: true},
		{Name: "proxmox-kernel-6.17.4-1-pve-signed", To: "6.17.4-1", Foreign: true},
	}
	if info.Name != "Debian 13" || info.Packages != 3 || info.Security != 1 || !slices.Equal(info.List, want) || info.Error != "" || info.Incomplete || info.Restart {
		t.Errorf("%+v", info)
	}
	calls := h.calls()
	if strings.Count(calls, "apt-get -s dist-upgrade") != 1 || strings.Count(calls, " update\n") != 1 {
		t.Errorf("Bekanntes wird nicht ständig neu geprüft: %s", calls)
	}
	if !strings.Contains(calls, "apt-cache show openssl pve-manager proxmox-kernel") {
		t.Errorf("%s", calls)
	}

	h.set("upgrade", "")
	h.dpkgAt(time.Now().Add(time.Minute))
	if info := h.host(); info.Packages != 0 || info.Error != "" {
		t.Errorf("Nach einem Update auf dem Host wird neu geprüft: %+v", info)
	}
	// Nothing found, but a source did not answer: that is not "up to date".
	h.set("apt-error", "E: Failed to fetch https://enterprise.proxmox.com/debian/pve/dists/trixie/InRelease  401  Unauthorized\n")
	if info := h.host(); info.Error != "sources" || !info.Incomplete || !info.Enterprise {
		t.Errorf("%+v", info)
	}
	h.set("apt-error", "E: Failed to fetch http://deb.debian.org\n")
	h.set("upgrade", hostUpgrade)
	if info := h.host(); info.Error != "" || !info.Incomplete || info.Enterprise || info.Packages != 3 {
		t.Errorf("%+v", info)
	}
	h.program("apt-get", "#!/bin/sh\necho kaputt >&2\nexit 100\n")
	if info := h.host(); info.Error != "check" {
		t.Errorf("%+v", info)
	}
}

func TestKernelWaits(t *testing.T) {
	t.Parallel()
	h := newProxmox(t)
	expect := func(want bool, why string) {
		t.Helper()
		if h.api.jobs.host.KernelWaits() != want {
			t.Errorf("%s: %v erwartet", why, want)
		}
	}
	h.rootFile("boot/vmlinuz-6.14.11-4-pve", "")
	expect(false, "nur ein älterer Kernel")
	h.rootFile("boot/vmlinuz-6.17.10-1-pve", "")
	expect(true, "6.17.10 ist neuer als 6.17.2")
	h.rootFile("etc/kernel/proxmox-boot-pin", "6.17.2-1-pve\n")
	expect(false, "der Kernel ist absichtlich festgelegt")
	h.rootFile("etc/kernel/proxmox-boot-pin", "")
	h.rootFile("proc/sys/kernel/osrelease", "6.12.57+deb13-amd64\n")
	expect(false, "ein fremder Kernel")
}

// Runs on GitHub, where a real apt can be asked.
func TestHostCheckOnARealSystem(t *testing.T) {
	t.Parallel()
	if _, err := exec.LookPath("apt-get"); err != nil {
		t.Skip("kein apt")
	}
	info := Host{run: hostRunner()}.checkHost(t.Context())
	if info.Error == "check" || !strings.Contains(info.Name, " ") {
		t.Errorf("%+v", info)
	}
	for _, waiting := range info.List {
		if !waiting.Foreign && waiting.Source == "" {
			t.Errorf("Quellpaket fehlt: %+v", waiting)
		}
	}
}
