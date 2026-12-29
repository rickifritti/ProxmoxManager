package main

import (
	"encoding/json"
	"testing"
	"time"
)

func (h *fakeHost) backupFiles() BackupFiles {
	h.t.Helper()
	code, answer := h.send("GET", "/v1/backups", "", nil)
	var files BackupFiles
	if err := json.Unmarshal([]byte(answer), &files); code != 200 || err != nil {
		h.t.Fatalf("%d %s", code, answer)
	}
	return files
}

func TestBackupFiles(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	h.program("pvesm", `#!/bin/sh
case "$1 $2" in
"status --content") cat '@DIR@/storages' ;;
"list nas") cat '@DIR@/volumes' ;;
*) echo "storage '$2' is not online" >&2; exit 255 ;;
esac
`)
	const head = "Name Type Status Total Used Available %\nnas nfs active 10 5 5 50%\n"
	h.set("volumes", `Volid                                                     Format  Type            Size VMID
nas:backup/vzdump-lxc-101-2026_12_22-03_00_01.tar.zst     tar.zst backup     123456789 101
nas:backup/vzdump-qemu-301-2026_12_21-03_10_00.vma.zst    vma.zst backup     123456789 301
nas:backup/ct/102/2026-12-22T02:00:01Z                    pbs-ct  backup     123456789 102
nas:backup/eigene.tar.zst                                 tar.zst backup     123456789
`)
	h.set("storages", head+"alt dir disabled 0 0 0 N/A\n")
	files := h.backupFiles()
	want := []BackupFile{
		{101, time.Date(2026, 12, 22, 3, 0, 1, 0, time.Local).Unix()},
		{301, time.Date(2026, 12, 21, 3, 10, 0, 0, time.Local).Unix()},
		{102, time.Date(2026, 12, 22, 2, 0, 1, 0, time.UTC).Unix()},
	}
	if !files.Complete || len(files.Files) != len(want) {
		t.Fatalf("%+v", files)
	}
	for i := range want {
		if files.Files[i] != want[i] {
			t.Errorf("%+v statt %+v", files.Files[i], want[i])
		}
	}

	// Whatever could hide a file makes the list incomplete.
	for name, storages := range map[string]string{
		"nicht erreichbar": head + "weg nfs inactive 0 0 0 0%\n",
		"nicht lesbar":     head + "kaputt nfs active 0 0 0 0%\n",
		"kein Speicher":    "Name Type Status Total Used Available %\n",
	} {
		h.set("storages", storages)
		if h.backupFiles().Complete {
			t.Error(name)
		}
	}
	h.set("storages", head)
	h.set("volumes", "nas:backup/anders/101 raw backup 5 101\n")
	if h.backupFiles().Complete {
		t.Error("unbekannter Name")
	}

	h.api.listing.Lock()
	if code, _ := h.send("GET", "/v1/backups", "", nil); code != 409 {
		t.Error(code)
	}
}
