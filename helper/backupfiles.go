package main

import (
	"context"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// BackupFile says of which guest there is a backup and when it was started. Nothing else is
// told about the file, and it is never opened.
type BackupFile struct {
	VMID int   `json:"vmid"`
	At   int64 `json:"at"`
}

type BackupFiles struct {
	// Complete is false if a file could exist that is not in the list. Its absence then proves nothing.
	Complete bool         `json:"complete"`
	Files    []BackupFile `json:"files"`
}

var (
	// The name holds the time by the clock of the host, as Proxmox reads it itself.
	backupArchive = regexp.MustCompile(`/vzdump-(?:lxc|qemu|openvz)-(\d{3,9})-(\d{4}_\d\d_\d\d-\d\d_\d\d_\d\d)\.`)
	// On a Proxmox Backup Server it is in UTC.
	backupOnServer = regexp.MustCompile(`:backup/(?:ct|vm)/(\d{3,9})/(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)$`)
)

func parseBackupVolume(volume string, zone *time.Location) (BackupFile, bool) {
	match, layout := backupArchive.FindStringSubmatch(volume), "2006_01_02-15_04_05"
	if match == nil {
		match, layout, zone = backupOnServer.FindStringSubmatch(volume), time.RFC3339, time.UTC
	}
	if match == nil {
		return BackupFile{}, false
	}
	vmid, err := strconv.Atoi(match[1])
	at, timeErr := time.ParseInLocation(layout, match[2], zone)
	return BackupFile{vmid, at.Unix()}, err == nil && timeErr == nil
}

// BackupFiles lists the backups on all storages that this host can reach.
func (h Host) BackupFiles(ctx context.Context) (BackupFiles, error) {
	result := BackupFiles{Files: []BackupFile{}}
	storages, err := h.run.Output(ctx, "pvesm", "status", "--content", "backup")
	if err != nil {
		return result, err
	}
	active, complete := 0, true
	for line := range strings.Lines(storages) {
		fields := strings.Fields(line)
		// Someone has switched off a disabled storage on purpose.
		if len(fields) < 3 || fields[2] == "Status" || fields[2] == "disabled" {
			continue
		}
		if fields[2] != "active" || !storageName.MatchString(fields[0]) {
			complete = false
			continue
		}
		active++
		volumes, err := h.run.Output(ctx, "pvesm", "list", fields[0], "--content", "backup")
		if err != nil {
			complete = false
			continue
		}
		for volume := range strings.Lines(volumes) {
			// Volid, format, type, size and VMID. The last one is missing for files with a name of their own.
			columns := strings.Fields(volume)
			if len(columns) < 5 || columns[0] == "Volid" {
				continue
			}
			if file, ok := parseBackupVolume(columns[0], time.Local); ok {
				result.Files = append(result.Files, file)
			} else {
				complete = false
			}
		}
	}
	result.Complete = complete && active > 0
	return result, nil
}

// backupFiles only reads. A slow storage must not collect one request after the other.
func (a *API) backupFiles(w http.ResponseWriter, r *http.Request) {
	if !a.listing.TryLock() {
		refuse(w, 409, "busy", "")
		return
	}
	defer a.listing.Unlock()
	files, err := a.jobs.host.BackupFiles(r.Context())
	if err != nil {
		refuse(w, 500, "internal", err.Error())
		return
	}
	reply(w, 200, files)
}
