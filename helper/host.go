package main

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

// Host reads what the update needs to know about this Proxmox host.
type Host struct {
	run Runner
	// root is where the files of the host lie. Empty except in tests.
	root string
}

func validVMID(vmid int) bool { return vmid >= 100 && vmid <= 999_999_999 }

// Container is the part of `pct config` that matters here.
type Container struct {
	Name       string
	OSType     string
	Lock       string
	Community  bool
	BindMounts []string
	Volumes    []string // names of the logical volumes, for example vm-101-disk-0
}

var configLine = regexp.MustCompile(`^([a-z]+\d*): (.*)$`)

func parseContainer(config string) Container {
	var c Container
	for line := range strings.Lines(config) {
		match := configLine.FindStringSubmatch(strings.TrimRight(line, "\r\n"))
		if match == nil {
			continue
		}
		key, value := match[1], match[2]
		switch {
		case key == "hostname":
			c.Name = value
		case key == "ostype":
			c.OSType = value
		case key == "lock":
			c.Lock = value
		case key == "tags":
			for _, tag := range strings.FieldsFunc(value, func(r rune) bool { return strings.ContainsRune(";, ", r) }) {
				c.Community = c.Community || tag == "community-script" || tag == "proxmox-helper-scripts"
			}
		case key == "rootfs" || strings.HasPrefix(key, "mp"):
			source, _, _ := strings.Cut(value, ",")
			if strings.HasPrefix(source, "/") {
				c.BindMounts = append(c.BindMounts, source)
			} else if _, volume, ok := strings.Cut(source, ":"); ok {
				c.Volumes = append(c.Volumes, volume[strings.LastIndex(volume, "/")+1:])
			}
		}
	}
	return c
}

func (h Host) Container(ctx context.Context, vmid int) (Container, error) {
	out, err := h.run.Output(ctx, "pct", "config", strconv.Itoa(vmid))
	return parseContainer(out), err
}

func (h Host) Running(ctx context.Context, vmid int) (bool, error) {
	out, err := h.run.Output(ctx, "pct", "status", strconv.Itoa(vmid))
	state := strings.TrimSpace(out)
	if err == nil && state != "status: running" && state != "status: stopped" {
		err = fmt.Errorf("unklarer Zustand: %q", state)
	}
	return state == "status: running", err
}

// RunningContainers lists the VMIDs of all running containers on this host.
func (h Host) RunningContainers(ctx context.Context) ([]int, error) {
	out, err := h.run.Output(ctx, "pct", "list")
	if err != nil {
		return nil, err
	}
	var vmids []int
	for line := range strings.Lines(out) {
		fields := strings.Fields(line)
		if len(fields) < 2 || fields[1] != "running" {
			continue
		}
		if vmid, err := strconv.Atoi(fields[0]); err == nil && validVMID(vmid) {
			vmids = append(vmids, vmid)
		}
	}
	return vmids, nil
}

// Pool is a thin pool with its fill level in percent.
type Pool struct {
	Name           string
	Data, Metadata float64
}

// Pools returns the thin pools that hold the given volumes. Volumes on other
// storage types have no pool and are left out.
func (h Host) Pools(ctx context.Context, volumes []string) ([]Pool, error) {
	out, err := h.run.Output(ctx, "lvs", "--reportformat", "json",
		"-o", "vg_name,lv_name,pool_lv,data_percent,metadata_percent")
	if err != nil {
		return nil, err
	}
	var report struct {
		Report []struct {
			LV []struct {
				VG       string `json:"vg_name"`
				Name     string `json:"lv_name"`
				Pool     string `json:"pool_lv"`
				Data     string `json:"data_percent"`
				Metadata string `json:"metadata_percent"`
			} `json:"lv"`
		} `json:"report"`
	}
	if err := json.Unmarshal([]byte(out), &report); err != nil {
		return nil, fmt.Errorf("lvs: %w", err)
	}
	needed := map[string]bool{}
	for _, part := range report.Report {
		for _, lv := range part.LV {
			if lv.Pool != "" && slices.Contains(volumes, lv.Name) {
				needed[lv.VG+"/"+lv.Pool] = true
			}
		}
	}
	var pools []Pool
	for _, part := range report.Report {
		for _, lv := range part.LV {
			name := lv.VG + "/" + lv.Name
			if !needed[name] {
				continue
			}
			data, dataErr := strconv.ParseFloat(lv.Data, 64)
			metadata, metadataErr := strconv.ParseFloat(lv.Metadata, 64)
			if dataErr != nil || metadataErr != nil {
				return nil, fmt.Errorf("lvs: Füllstand von %s fehlt", name)
			}
			pools = append(pools, Pool{name, data, metadata})
			delete(needed, name)
		}
	}
	if len(needed) > 0 {
		return nil, fmt.Errorf("lvs: Thin-Pool nicht gefunden")
	}
	return pools, nil
}

// BackupStorageActive reports whether backups can be written to this storage.
func (h Host) BackupStorageActive(ctx context.Context, name string) (bool, error) {
	out, err := h.run.Output(ctx, "pvesm", "status", "--content", "backup")
	if err != nil {
		return false, err
	}
	for line := range strings.Lines(out) {
		fields := strings.Fields(line)
		if len(fields) >= 3 && fields[0] == name {
			return fields[2] == "active", nil
		}
	}
	return false, nil
}

// HasSnapshot looks for the exact name in `pct listsnapshot`, which prints a tree.
func (h Host) HasSnapshot(ctx context.Context, vmid int, name string) (bool, error) {
	out, err := h.run.Output(ctx, "pct", "listsnapshot", strconv.Itoa(vmid))
	return slices.Contains(strings.Fields(out), name), err
}

// shellFor returns the shell the update needs, or "" for an unknown system.
func shellFor(osType string) string {
	switch osType {
	case "alpine":
		return "ash"
	case "debian", "ubuntu", "devuan", "fedora", "centos", "archlinux", "opensuse":
		return "bash"
	}
	return ""
}
