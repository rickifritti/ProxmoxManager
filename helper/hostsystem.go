package main

import (
	"cmp"
	"context"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

// Everything about the packages of the Proxmox host itself. This only looks: the helper
// has no way to install anything on the host, that is left to the user.

// HostInfo tells which packages wait on the host.
type HostInfo struct {
	SystemInfo
	// Incomplete: a package source did not answer, so packages may be missing.
	Incomplete bool `json:"incomplete,omitempty"`
	// Enterprise: that was the source of Proxmox that needs a subscription.
	Enterprise bool `json:"enterprise,omitempty"`
	// Restart: a newer kernel is installed than the one that is running.
	Restart bool `json:"restart,omitempty"`
}

var pveKernel = regexp.MustCompile(`^\d{1,4}(\.\d{1,4}){1,3}-\d{1,4}-pve$`)

// compareKernels sorts versions such as 6.17.2-1-pve by their numbers.
func compareKernels(a, b string) int {
	numbers := func(version string) (parts []int) {
		for _, part := range strings.FieldsFunc(version, func(r rune) bool { return r == '.' || r == '-' }) {
			if number, err := strconv.Atoi(part); err == nil {
				parts = append(parts, number)
			}
		}
		return parts
	}
	return slices.CompareFunc(numbers(a), numbers(b), cmp.Compare[int])
}

func (h Host) file(path string) string {
	content, _ := os.ReadFile(filepath.Join("/", h.root, path))
	return strings.TrimSpace(string(content))
}

// KernelWaits reports whether a restart would start a newer kernel. Whatever is unclear is no.
func (h Host) KernelWaits() bool {
	running := h.file("/proc/sys/kernel/osrelease")
	// Someone who has chosen a kernel on purpose wants to keep it.
	if !pveKernel.MatchString(running) || h.file("/etc/kernel/proxmox-boot-pin") != "" {
		return false
	}
	installed, _ := filepath.Glob(filepath.Join("/", h.root, "/boot/vmlinuz-*-pve"))
	return slices.ContainsFunc(installed, func(path string) bool {
		version := strings.TrimPrefix(filepath.Base(path), "vmlinuz-")
		return pveKernel.MatchString(version) && compareKernels(version, running) > 0
	})
}

// checkHost loads the list of available packages and lets apt tell what an upgrade would do.
// dist-upgrade is what Proxmox itself uses. With -s it changes nothing.
func (h Host) checkHost(ctx context.Context) HostInfo {
	var info HostInfo
	limit, cancel := context.WithTimeout(ctx, 50*time.Second)
	defer cancel()
	if _, err := h.run.Output(limit, "apt-get", "-qq", "-o", "APT::Update::Error-Mode=any", "update"); err != nil {
		info.Incomplete = true
		var failed *CommandError
		info.Enterprise = errors.As(err, &failed) && strings.Contains(failed.Detail, "enterprise.proxmox.com")
	}
	waiting, err := h.run.Output(ctx, "apt-get", "-s", "dist-upgrade")
	if err != nil {
		info.SystemInfo = SystemInfo{Supported: true, Error: "check"}
	} else {
		info.SystemInfo = parseSystem(h.describe(ctx, waiting, info.Incomplete))
	}
	info.CheckedAt = time.Now().Unix()
	return info
}

// describe puts the answers together the way the script for containers does.
func (h Host) describe(ctx context.Context, waiting string, incomplete bool) string {
	var out strings.Builder
	for line := range strings.Lines(h.file("/etc/os-release")) {
		key, value, _ := strings.Cut(strings.TrimSpace(line), "=")
		switch value = strings.Trim(value, `"`); key {
		case "ID":
			out.WriteString("ID=" + value + "\n")
		case "VERSION_ID":
			out.WriteString("VERSION=" + value + "\n")
		}
	}
	if incomplete {
		out.WriteString("INCOMPLETE=1\n")
	}
	out.WriteString("\n" + systemMarker + "\n" + waiting + "\n" + sourceMarker + "\n")

	var names []string
	for line := range strings.Lines(waiting) {
		if match := packageLine.FindStringSubmatch(line); match != nil {
			// The name starts with a letter or digit, so it is never taken for an option.
			name, _, _ := strings.Cut(match[1], ":")
			names = append(names, name)
		}
	}
	if len(names) == 0 {
		return out.String()
	}
	// Without these two answers the sources are unknown, but the packages are still right.
	installed, _ := h.run.Output(ctx, "dpkg-query", "-W", "-f", `Installed: ${Package} ${Version} ${source:Package} ${source:Version}\n`)
	out.WriteString(installed)
	available, _ := h.run.Output(ctx, "apt-cache", append([]string{"show"}, names[:min(len(names), maxPackages)]...)...)
	for line := range strings.Lines(available) {
		if strings.HasPrefix(line, "Package: ") || strings.HasPrefix(line, "Version: ") || strings.HasPrefix(line, "Source: ") {
			out.WriteString(line)
		}
	}
	return out.String()
}

// hostChanged reports whether packages were installed on the host after this time.
func (h Host) hostChanged(since int64) bool {
	status, err := os.Stat(filepath.Join("/", h.root, "/var/lib/dpkg/status"))
	return err == nil && status.ModTime().Unix() >= since
}

// hostSystem answers at once with what is known and looks again in the background if that is old.
func (a *API) hostSystem(w http.ResponseWriter, r *http.Request) {
	host := a.jobs.host
	a.mu.Lock()
	info := a.host
	age := systemTTL
	if info.Error != "" || info.Incomplete {
		age = 15 * time.Minute
	}
	if !a.hostChecking && (time.Since(time.Unix(info.CheckedAt, 0)) > age || host.hostChanged(info.CheckedAt)) {
		a.hostChecking = true
		a.running.Add(1)
		go func() {
			defer a.running.Done()
			found := host.checkHost(a.background)
			a.mu.Lock()
			defer a.mu.Unlock()
			a.host, a.hostChecking = found, false
		}()
	}
	a.mu.Unlock()
	info.Supported = true
	info.Restart = host.KernelWaits()
	reply(w, 200, info)
}
