package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"syscall"
	"testing"
	"time"
)

const testToken = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func TestMain(m *testing.M) {
	log.SetOutput(io.Discard)
	os.Exit(m.Run())
}

// fakeHost replaces pct, vzdump, lvs, pvesm and apt with scripts. They note every
// call and answer from files, so a test can change what the "host" says.
type fakeHost struct {
	t   *testing.T
	dir string
	api *API
}

const fakePct = `#!/bin/sh
D='@DIR@'
echo "pct $1 $2 $3 $4 $5 $6" | head -n1 >> "$D/calls"
case "$1" in
list) printf 'VMID Status Lock Name\n101 running app\n102 stopped aus\n150 running proxmoxmanager\n' ;;
config) cat "$D/config-$2" 2>/dev/null || { echo "Configuration file 'nodes/a/lxc/$2.conf' does not exist" >&2; exit 2; } ;;
status) cat "$D/status" ;;
snapshot) cat "$D/snapshot-out"; [ ! -s "$D/snapshot-out" ] || exit 255; echo "$3" >> "$D/snapshots" ;;
listsnapshot) while read -r s; do printf '\140-> %s  2026-12-22 17:03:00  Text\n' "$s"; done < "$D/snapshots"; echo ' \140-> current' ;;
delsnapshot) [ ! -s "$D/delete-out" ] || { cat "$D/delete-out"; exit 255; }; grep -vx "$3" "$D/snapshots" > "$D/rest"; mv "$D/rest" "$D/snapshots" ;;
reboot) cat "$D/restart-out"; [ ! -s "$D/restart-out" ] || exit 255 ;;
rollback) echo rolled; rm -f "$D/broken"; exit "$(cat "$D/rollback-code")" ;;
exec)
  case "$6" in
  *proxmoxmanager-versions*) cat "$D/inspect"; exit "$(cat "$D/inspect-code")" ;;
  *journalctl*) cat "$D/journal"; exit "$(cat "$D/journal-code")" ;;
  *'ip -o addr'*) cat "$D/addresses" ;;
  *auto-restart*) echo look >> "$D/looks"; . "$D/crashed" ;;
  *cmdline*) cat "$D/updating" ;;
  *errinfo*) cat "$D/errinfo" ;;
  *proxmoxmanager-packages*) cat "$D/system"; exit "$(cat "$D/system-code")" ;;
  *force-confold*) . "$D/os-update" ;;
  *deleted*) cat "$D/restart" ;;
  *reboot-required*) cat "$D/reboot" ;;
  *) . "$D/update" ;;
  esac ;;
*) exit 99 ;;
esac
`

func newFakeHost(t *testing.T) *fakeHost {
	t.Helper()
	h := &fakeHost{t: t, dir: t.TempDir()}
	h.set("config-101", "arch: amd64\nhostname: app\nostype: debian\nrootfs: local-lvm:vm-101-disk-0,size=4G\ntags: community-script;dns\n")
	h.set("config-150", "hostname: proxmoxmanager\nostype: debian\ntags: community-script\n")
	h.set("status", "status: running\n")
	h.set("inspect", "export UPDATE_SCRIPT_NAME=\"app\"\n"+versionMarker+"\napp=v1.0.0\n")
	h.set("inspect-code", "0")
	h.set("rollback-code", "0")
	h.set("journal", "2026-12-22T17:03:00+01:00 app[1]: \x1b[32mbereit\x1b[0m\n")
	h.set("journal-code", "0")
	h.set("reboot", "no")
	h.set("updating", "no")
	h.set("addresses", "1: lo    inet 127.0.0.1/8 scope host lo\n2: eth0    inet 192.168.1.20/24 brd 192.168.1.255 scope global eth0\n")
	h.set("system", systemOutput)
	h.set("system-code", "0")
	h.set("restart", "no")
	h.set("restart-out", "")
	h.set("os-update", "echo '3 upgraded, 1 newly installed, 0 to remove and 0 not upgraded.'")
	h.set("update", "echo fertig")
	for _, name := range []string{"calls", "snapshots", "snapshot-out", "delete-out", "errinfo", "looks", "crashed"} {
		h.set(name, "")
	}
	h.pool("46.00", "12.50")
	h.set("storages", "Name Type Status Total Used Available %\nnas nfs active 10 5 5 50%\nweg nfs inactive 0 0 0 0%\n")
	h.program("pct", fakePct)
	h.program("lvs", "#!/bin/sh\ncat '@DIR@/lvs.json'\n")
	h.program("pvesm", "#!/bin/sh\ncat '@DIR@/storages'\n")
	h.program("vzdump", "#!/bin/sh\necho \"vzdump $*\" >> '@DIR@/calls'\necho 'INFO: Finished Backup of VM 101'\n")

	store, err := openStore(filepath.Join(h.dir, "jobs"))
	if err != nil {
		t.Fatal(err)
	}
	config := Config{OwnVMID: 150, Token: testToken, AppIP: netip.MustParseAddr("192.0.2.1")}
	h.api = newAPI(t.Context(), config, store, h.runner())
	h.api.jobs.host.root = filepath.Join(h.dir, "root")
	h.api.jobs.verifyLimit, h.api.jobs.verifyEvery = 50*time.Millisecond, 10*time.Millisecond
	return h
}

func (h *fakeHost) runner() Runner {
	paths := map[string]string{}
	for _, name := range []string{"pct", "lvs", "pvesm", "vzdump", "apt-get", "apt-cache", "dpkg-query"} {
		paths[name] = filepath.Join(h.dir, name)
	}
	return Runner{paths}
}

func (h *fakeHost) set(name, content string) {
	if err := os.WriteFile(filepath.Join(h.dir, name), []byte(content), 0o600); err != nil {
		h.t.Fatal(err)
	}
}

func (h *fakeHost) program(name, content string) {
	h.set(name, strings.ReplaceAll(content, "@DIR@", h.dir))
	if err := os.Chmod(filepath.Join(h.dir, name), 0o700); err != nil {
		h.t.Fatal(err)
	}
}

func (h *fakeHost) pool(data, metadata string) {
	h.set("lvs.json", `{"report":[{"lv":[
		{"vg_name":"pve","lv_name":"data","pool_lv":"","data_percent":"`+data+`","metadata_percent":"`+metadata+`"},
		{"vg_name":"pve","lv_name":"root","pool_lv":"","data_percent":"","metadata_percent":""},
		{"vg_name":"pve","lv_name":"vm-101-disk-0","pool_lv":"data","data_percent":"40.00","metadata_percent":""},
		{"vg_name":"ssd","lv_name":"voll","pool_lv":"","data_percent":"99.00","metadata_percent":"99.00"}]}]}`)
}

func (h *fakeHost) calls() string {
	raw, _ := os.ReadFile(filepath.Join(h.dir, "calls"))
	return string(raw)
}

func (h *fakeHost) send(method, path, body string, change func(*http.Request)) (int, string) {
	request := httptest.NewRequest(method, path, strings.NewReader(body))
	request.RemoteAddr = "192.0.2.1:5000"
	request.Header.Set("Authorization", "Bearer "+testToken)
	if change != nil {
		change(request)
	}
	recorder := httptest.NewRecorder()
	h.api.Handler().ServeHTTP(recorder, request)
	return recorder.Code, recorder.Body.String()
}

// order sends a job and waits for its result.
func (h *fakeHost) order(body string) Job {
	h.t.Helper()
	code, answer := h.send("POST", "/v1/jobs", body, nil)
	if code != 201 {
		h.t.Fatalf("Auftrag abgelehnt: %d %s", code, answer)
	}
	var job Job
	if err := json.Unmarshal([]byte(answer), &job); err != nil {
		h.t.Fatal(err)
	}
	h.api.running.Wait()
	job, _ = h.api.jobs.store.Get(job.ID)
	return job
}

func updateRequest(backup string) string {
	return `{"type":"update","vmid":101,"backup":"` + backup + `","poolLimit":85}`
}

func (h *fakeHost) expect(job Job, state State, code string) {
	h.t.Helper()
	if job.State != state || job.Error != code {
		h.t.Fatalf("erwartet %s/%s, bekommen %s/%s (%s)", state, code, job.State, job.Error, job.Detail)
	}
}

func TestUpdateWithSnapshot(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	h.set("update", `printf 'export UPDATE_SCRIPT_NAME="app"\n`+versionMarker+`\napp=1.1.0\n' > "$D/inspect"; printf '\033[32mok\033[0m\rfertig\n'; echo yes > "$D/reboot"`)
	job := h.order(updateRequest("snapshot"))
	h.expect(job, Done, "")
	if !strings.HasPrefix(job.Snapshot, "vor-update-") || len(job.Snapshot) != len("vor-update-20261222-1703") {
		t.Errorf("Name des Snapshots: %q", job.Snapshot)
	}
	if len(job.Changes) != 1 || job.Changes[0] != (VersionChange{"app", "1.0.0", "1.1.0"}) || !job.RebootRequired {
		t.Errorf("Ergebnis: %+v", job)
	}
	calls := h.calls()
	if snapshot, update := strings.Index(calls, "pct snapshot 101 vor-update-"), strings.Index(calls, "pct exec 101 -- bash -c d=$(mktemp -d)"); snapshot < 0 || update < snapshot {
		t.Errorf("Der Snapshot muss vor dem Update kommen:\n%s", calls)
	}
	chunk, err := h.api.jobs.store.ReadLog(job.ID, 0)
	if err != nil || chunk.Running || !strings.Contains(chunk.Text, "\nok\nfertig\n") {
		t.Errorf("Protokoll: %v %+v", err, chunk)
	}
}

func TestBackupChoice(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	job := h.order(`{"type":"update","vmid":101,"backup":"backup","storage":"nas","poolLimit":85}`)
	h.expect(job, Done, "")
	if !job.BackedUp || job.Snapshot != "" || !strings.Contains(h.calls(), "vzdump 101 --storage nas --mode snapshot --compress zstd --remove 0") {
		t.Errorf("Backup: %+v\n%s", job, h.calls())
	}
	h.set("calls", "")
	job = h.order(updateRequest("none"))
	h.expect(job, Done, "")
	if job.BackedUp || job.Snapshot != "" || strings.Contains(h.calls(), "snapshot 101") || strings.Contains(h.calls(), "vzdump") {
		t.Errorf("Ohne Sicherung: %+v\n%s", job, h.calls())
	}
	h.expect(h.order(`{"type":"update","vmid":101,"backup":"backup","storage":"weg","poolLimit":85}`), Failed, "storage_missing")
}

func TestNoUpdateWithoutBackup(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	h.set("snapshot-out", "snapshot feature is not available\n")
	job := h.order(updateRequest("snapshot"))
	h.expect(job, Failed, "backup_failed")
	if job.Detail != "snapshot feature is not available" || job.Snapshot != "" || strings.Contains(h.calls(), "-- bash") {
		t.Errorf("Nach einer gescheiterten Sicherung darf kein Update starten: %+v\n%s", job, h.calls())
	}
	h.program("vzdump", "#!/bin/sh\necho 'ERROR: No space left on device'\nexit 1\n")
	h.expect(h.order(`{"type":"update","vmid":101,"backup":"backup","storage":"nas","poolLimit":85}`), Failed, "backup_failed")
	if strings.Contains(h.calls(), "-- bash") {
		t.Error("Update trotz gescheitertem Backup")
	}
}

func TestChecksBeforeUpdate(t *testing.T) {
	t.Parallel()
	config := "hostname: app\nostype: debian\nrootfs: local-lvm:vm-101-disk-0\ntags: community-script\n"
	tests := map[string]struct {
		prepare func(*fakeHost)
		backup  string
		code    string
	}{
		"Daten voll":         {func(h *fakeHost) { h.pool("85.00", "1.00") }, "none", "pool_full"},
		"Metadaten voll":     {func(h *fakeHost) { h.pool("10.00", "91.20") }, "snapshot", "pool_full"},
		"Füllstand fehlt":    {func(h *fakeHost) { h.pool("", "") }, "snapshot", "pool_unknown"},
		"lvs unverständlich": {func(h *fakeHost) { h.set("lvs.json", "kaputt") }, "snapshot", "pool_unknown"},
		"gestoppt":           {func(h *fakeHost) { h.set("status", "status: stopped\n") }, "snapshot", "not_running"},
		"gesperrt":           {func(h *fakeHost) { h.set("config-101", config+"lock: backup\n") }, "snapshot", "locked"},
		"kein Community-Tag": {func(h *fakeHost) { h.set("config-101", "hostname: app\nostype: debian\ntags: dns\n") }, "snapshot", "not_community"},
		"Bind-Mount":         {func(h *fakeHost) { h.set("config-101", config+"mp0: /mnt/medien,mp=/medien\n") }, "snapshot", "bind_mount"},
		"fremdes System":     {func(h *fakeHost) { h.set("config-101", strings.Replace(config, "debian", "nixos", 1)) }, "snapshot", "unknown_system"},
		"kein update-Befehl": {func(h *fakeHost) { h.set("inspect", ""); h.set("inspect-code", "3") }, "snapshot", "no_updater"},
		"alte Quelle": {func(h *fakeHost) {
			h.set("inspect", "bash -c \"$(curl -fsSL https://git.community-scripts.org/x/ct/app.sh)\"\n"+versionMarker+"\n")
		}, "snapshot", "retired_source"},
	}
	for name, test := range tests {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			h := newFakeHost(t)
			test.prepare(h)
			h.expect(h.order(updateRequest(test.backup)), Failed, test.code)
			if calls := h.calls(); strings.Contains(calls, "pct snapshot") || strings.Contains(calls, "-- bash") {
				t.Errorf("Es darf noch nichts passiert sein:\n%s", calls)
			}
		})
	}
	h := newFakeHost(t)
	h.set("config-101", config+"mp0: /mnt/medien,mp=/medien\n")
	h.expect(h.order(updateRequest("none")), Done, "")
	h.set("config-101", strings.Replace(config, "debian", "alpine", 1))
	h.expect(h.order(updateRequest("none")), Done, "")
	if !strings.Contains(h.calls(), "-- ash -c") {
		t.Error("Alpine braucht ash")
	}
}

func TestExitCodes(t *testing.T) {
	t.Parallel()
	for code, want := range map[int]struct {
		state State
		error string
	}{
		0: {Done, ""}, 1: {Failed, "update_failed"}, 75: {NeedsInput, "needs_input"},
		113: {Failed, "too_small"}, 114: {Failed, "disk_full"}, 124: {Failed, "timeout"}, 137: {Failed, "killed"},
	} {
		h := newFakeHost(t)
		h.set("update", "echo 'letzte Zeile'; exit "+strconv.Itoa(code))
		job := h.order(updateRequest("snapshot"))
		h.expect(job, want.state, want.error)
		if job.Snapshot == "" {
			t.Errorf("Code %d: Der Snapshot muss für das Zurückrollen bekannt bleiben", code)
		}
		if strings.Contains(h.calls(), "rollback") {
			t.Errorf("Code %d: Es darf nie von selbst zurückgerollt werden", code)
		}
	}
	h := newFakeHost(t)
	h.set("update", "exit 100")
	h.set("errinfo", "apt-get install fehlgeschlagen")
	if job := h.order(updateRequest("none")); job.Detail != "Exit-Code 100: apt-get install fehlgeschlagen" {
		t.Errorf("Ursache: %q", job.Detail)
	}
}

func TestTimeLimit(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	h.api.jobs.updateLimit = 100 * time.Millisecond
	h.set("update", "sleep 20")
	begin := time.Now()
	h.expect(h.order(updateRequest("none")), Failed, "timeout")
	if time.Since(begin) > 5*time.Second {
		t.Error("Das Zeitlimit greift zu spät")
	}
}

func TestRollback(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	h.set("update", "exit 1")
	update := h.order(updateRequest("snapshot"))
	order := `{"type":"rollback","vmid":101,"job":"` + update.ID + `"}`
	job := h.order(order)
	h.expect(job, Done, "")
	if !strings.Contains(h.calls(), "pct rollback 101 "+update.Snapshot+" --start 1") {
		t.Errorf("Aufrufe:\n%s", h.calls())
	}
	if update, _ = h.api.jobs.store.Get(update.ID); !update.RolledBack {
		t.Error("Das Update muss als zurückgerollt gelten")
	}
	h.set("rollback-code", "255")
	h.expect(h.order(order), Failed, "rollback_failed")
	h.set("snapshots", "von-hand\n"+update.Snapshot+"-anders\n")
	h.expect(h.order(order), Failed, "snapshot_missing")

	without := h.order(updateRequest("none"))
	for _, body := range []string{
		`{"type":"rollback","vmid":101,"job":"` + without.ID + `"}`,
		`{"type":"rollback","vmid":102,"job":"` + update.ID + `"}`,
		`{"type":"rollback","vmid":101,"job":"von-hand"}`,
		`{"type":"rollback","vmid":101}`,
	} {
		if code, _ := h.send("POST", "/v1/jobs", body, nil); code != 400 {
			t.Errorf("%s: %d", body, code)
		}
	}
}

func TestCleanup(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	update := h.order(updateRequest("snapshot"))
	h.set("snapshots", "von-hand\n"+update.Snapshot+"\n"+update.Snapshot+"-anders\n")
	order := `{"type":"cleanup","vmid":101,"job":"` + update.ID + `"}`

	h.set("delete-out", "pool kaputt")
	job := h.order(order)
	h.expect(job, Failed, "cleanup_failed")
	if update, _ = h.api.jobs.store.Get(update.ID); update.SnapshotDeleted || job.Target != update.ID {
		t.Errorf("Nach einem Fehler bleibt der Snapshot bekannt: %+v", update)
	}
	h.set("delete-out", "")
	h.set("config-101", "hostname: app\nlock: backup\n")
	h.expect(h.order(order), Failed, "locked")
	h.set("config-101", "hostname: app\nostype: debian\ntags: community-script\n")
	h.expect(h.order(order), Done, "")
	if left, _ := os.ReadFile(filepath.Join(h.dir, "snapshots")); string(left) != "von-hand\n"+update.Snapshot+"-anders\n" {
		t.Errorf("Übrig: %q", left)
	}
	if update, _ = h.api.jobs.store.Get(update.ID); !update.SnapshotDeleted {
		t.Error("Der Snapshot muss als gelöscht gelten")
	}
	without := h.order(updateRequest("none"))
	for _, body := range []string{
		order, // already deleted
		`{"type":"rollback","vmid":101,"job":"` + update.ID + `"}`,
		`{"type":"cleanup","vmid":101,"job":"` + job.ID + `"}`,
		`{"type":"cleanup","vmid":101,"job":"` + without.ID + `"}`,
		`{"type":"cleanup","vmid":101,"job":"von-hand"}`,
		`{"type":"cleanup","vmid":101}`,
		`{"type":"cleanup","vmid":101,"snapshot":"von-hand"}`,
	} {
		if code, _ := h.send("POST", "/v1/jobs", body, nil); code != 400 {
			t.Errorf("%s: %d", body, code)
		}
	}
	// A snapshot that somebody else deleted only has to be forgotten.
	update = h.order(updateRequest("snapshot"))
	h.set("snapshots", "von-hand\n")
	h.set("calls", "")
	h.expect(h.order(`{"type":"cleanup","vmid":101,"job":"`+update.ID+`"}`), Done, "")
	if strings.Contains(h.calls(), "delsnapshot") {
		t.Errorf("Aufrufe:\n%s", h.calls())
	}
}

func TestSameOrderRunsOnce(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	body := func(vmid, ref string) string {
		return `{"type":"update","vmid":` + vmid + `,"backup":"none","poolLimit":85,"ref":"` + ref + `"}`
	}
	first := h.order(body("101", "00000000000000aa"))
	h.set("calls", "")
	code, answer := h.send("POST", "/v1/jobs", body("101", "00000000000000aa"), nil)
	h.api.running.Wait()
	if code != 200 || !strings.Contains(answer, first.ID) || strings.Contains(h.calls(), "exec") || len(h.api.jobs.store.List()) != 1 {
		t.Errorf("%d %s\n%s", code, answer, h.calls())
	}
	h.set("config-102", "hostname: b\n")
	for _, wrong := range []string{body("102", "00000000000000aa"), body("101", "x")} {
		if code, _ := h.send("POST", "/v1/jobs", wrong, nil); code != 400 {
			t.Errorf("%s: %d", wrong, code)
		}
	}
	if again := h.order(body("101", "00000000000000ab")); again.ID == first.ID {
		t.Error("Eine neue Kennung ist ein neuer Auftrag")
	}
}

func TestSnapshotsAreNotForgotten(t *testing.T) {
	t.Parallel()
	store, err := openStore(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	add := func(job Job, at int64) Job {
		job, err := store.Create(job)
		if err != nil {
			t.Fatal(err)
		}
		return store.Update(job.ID, func(job *Job) { job.State, job.StartedAt = Done, at })
	}
	kept := add(Job{Type: "update", Snapshot: "a"}, 1)
	deleted := add(Job{Type: "update", Snapshot: "b", SnapshotDeleted: true}, 2)
	for i := range keepJobs + 1 {
		add(Job{Type: "update"}, int64(10+i))
	}
	if _, ok := store.Get(kept.ID); !ok {
		t.Error("Ein Auftrag mit Snapshot darf nicht verschwinden")
	}
	if _, ok := store.Get(deleted.ID); ok {
		t.Error("Ohne Snapshot wird der alte Auftrag vergessen")
	}
}

func TestOwnContainerIsLocked(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	for _, body := range []string{
		`{"type":"update","vmid":150,"backup":"none","poolLimit":85}`,
		`{"type":"update","vmid":150,"backup":"snapshot","poolLimit":85}`,
	} {
		if code, answer := h.send("POST", "/v1/jobs", body, nil); code != 403 || !strings.Contains(answer, "own_container") {
			t.Errorf("%d %s", code, answer)
		}
	}
	// Even a job that got past the API must not run.
	for _, kind := range []string{"update", "rollback", "cleanup"} {
		job, err := h.api.jobs.store.Create(Job{Type: kind, VMID: 150, Backup: "none", Snapshot: "x", PoolLimit: 85})
		if err != nil {
			t.Fatal(err)
		}
		h.api.jobs.Run(t.Context(), job)
		job, _ = h.api.jobs.store.Get(job.ID)
		h.expect(job, Failed, "own_container")
	}
	if h.calls() != "" {
		t.Errorf("Es darf kein Befehl gelaufen sein:\n%s", h.calls())
	}
	_, answer := h.send("GET", "/v1/containers", "", nil)
	if strings.Contains(answer, "150") || !strings.Contains(answer, `"versions":{"app":"1.0.0"}`) {
		t.Errorf("Liste: %s", answer)
	}
}

func TestContainerLog(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	expect := func(vmid string, code int, want string) {
		t.Helper()
		if got, answer := h.send("GET", "/v1/containers/"+vmid+"/log", "", nil); got != code || !strings.Contains(answer, want) {
			t.Errorf("%s: %d %.200s", vmid, got, answer)
		}
	}
	for _, vmid := range []string{"99", "-101", "101x", "101%3Breboot"} {
		expect(vmid, 400, "invalid")
	}
	expect("150", 403, "own_container")
	if h.calls() != "" {
		t.Errorf("Es darf kein Befehl gelaufen sein:\n%s", h.calls())
	}
	expect("777", 404, "not_here")
	expect("101", 200, `{"text":"2026-12-22T17:03:00+01:00 app[1]: bereit\n"}`)

	h.set("journal", "anfang\n"+strings.Repeat(strings.Repeat("ä", 500)+"\n", 400)+"ende\n")
	_, answer := h.send("GET", "/v1/containers/101/log", "", nil)
	if len(answer) > maxLogChunk+1000 || strings.Contains(answer, "anfang") || strings.Contains(answer, "?") || !strings.Contains(answer, "ende") {
		t.Errorf("Zu langes Log: %d Zeichen", len(answer))
	}
	h.set("journal-code", "3")
	expect("101", 500, "log_failed")
	h.set("status", "status: stopped\n")
	expect("101", 409, "log_stopped")
}

func TestInputIsChecked(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	for _, body := range []string{
		``, `[]`, `{"type":"exec","vmid":101}`, `{"type":"update"}`,
		`{"type":"update","vmid":"101; reboot","backup":"none","poolLimit":85}`,
		`{"type":"update","vmid":99,"backup":"none","poolLimit":85}`,
		`{"type":"update","vmid":-101,"backup":"none","poolLimit":85}`,
		`{"type":"update","vmid":101,"backup":"none","poolLimit":85,"command":"reboot"}`,
		`{"type":"update","vmid":101,"backup":"vielleicht","poolLimit":85}`,
		`{"type":"update","vmid":101,"poolLimit":85}`,
		`{"type":"update","vmid":101,"backup":"none","poolLimit":100}`,
		`{"type":"update","vmid":101,"backup":"none"}`,
		`{"type":"update","vmid":101,"backup":"backup","poolLimit":85}`,
		`{"type":"update","vmid":101,"backup":"backup","storage":"--all","poolLimit":85}`,
		`{"type":"update","vmid":101,"backup":"backup","storage":"nas mode","poolLimit":85}`,
		`{"type":"update","vmid":101,"backup":"none","poolLimit":85,"checkUrl":"file:///etc/passwd"}`,
		`{"type":"update","vmid":101,"backup":"none","poolLimit":85,"checkUrl":"http://example.org/"}`,
		`{"type":"update","vmid":101,"backup":"none","poolLimit":85,"checkUrl":"http://8.8.8.8/"}`,
		`{"type":"update","vmid":101,"backup":"none","poolLimit":85,"checkUrl":"https://127.0.0.1:8006/"}`,
		`{"type":"update","vmid":101,"backup":"none","poolLimit":85,"checkUrl":"http://a:b@192.168.1.5/"}`,
	} {
		if code, answer := h.send("POST", "/v1/jobs", body, nil); code != 400 {
			t.Errorf("%s: %d %s", body, code, answer)
		}
	}
	if h.calls() != "" {
		t.Errorf("Es darf kein Befehl gelaufen sein:\n%s", h.calls())
	}
	if code, _ := h.send("POST", "/v1/jobs", `{"type":"update","vmid":777,"backup":"none","poolLimit":85}`, nil); code != 404 {
		t.Errorf("Unbekannte VMID: %d", code)
	}
}

func TestOnlyTheAppGetsIn(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	for name, test := range map[string]struct {
		code   int
		change func(*http.Request)
	}{
		"richtig":        {200, nil},
		"ohne Token":     {401, func(r *http.Request) { r.Header.Del("Authorization") }},
		"falscher Token": {401, func(r *http.Request) { r.Header.Set("Authorization", "Bearer "+strings.Repeat("0", 64)) }},
		"andere Adresse": {403, func(r *http.Request) { r.RemoteAddr = "192.0.2.2:5000" }},
	} {
		if code, _ := h.send("GET", "/v1/jobs", "", test.change); code != test.code {
			t.Errorf("%s: %d", name, code)
		}
	}
}

// An IPv4 address can also be written as IPv6, and a system may report it either way.
func TestAppAddressInIPv6(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	for _, test := range []struct {
		app, remote string
		code        int
	}{
		{"192.0.2.1", "[::ffff:192.0.2.1]:5000", 200},
		{"::ffff:192.0.2.1", "192.0.2.1:5000", 200},
		{"192.0.2.1", "[::ffff:192.0.2.2]:5000", 403},
		{"192.0.2.1", "[::1]:5000", 403},
		{"192.0.2.1", "", 403},
		{"fd00::5", "[fd00:0:0:0:0:0:0:5]:5000", 200},
		{"fd00::5", "[FD00::5]:5000", 200},
		{"fd00::5", "[fd00::6]:5000", 403},
		{"fd00::5", "[fd00::5%eth0]:5000", 200},
	} {
		h.api.appIP = netip.MustParseAddr(test.app)
		if code, _ := h.send("GET", "/v1/jobs", "", func(r *http.Request) { r.RemoteAddr = test.remote }); code != test.code {
			t.Errorf("App %s, Anfrage von %q: %d", test.app, test.remote, code)
		}
	}
}

func TestLargeRequestsAreRefused(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	padded := func(size int) string {
		body := updateRequest("none")
		return "{" + strings.Repeat(" ", size-len(body)) + body[1:]
	}
	if code, answer := h.send("POST", "/v1/jobs", padded(4097), nil); code != 400 {
		t.Errorf("Zu groß: %d %s", code, answer)
	}
	// Without a length, the limit counts too.
	if code, answer := h.send("POST", "/v1/jobs", padded(1<<20), func(r *http.Request) { r.ContentLength = -1 }); code != 400 {
		t.Errorf("Zu groß ohne Länge: %d %s", code, answer)
	}
	if h.calls() != "" || len(h.api.jobs.store.List()) != 0 {
		t.Errorf("Es darf nichts gelaufen sein:\n%s", h.calls())
	}
	h.expect(h.order(padded(4096)), Done, "")
}

func TestCheckURL(t *testing.T) {
	t.Parallel()
	for _, raw := range []string{"http://192.168.1.20:8096/", "https://10.0.0.5/", "http://[fd00::1]/", "http://[FD00:0::1]:8080/x", "http://[::ffff:192.168.1.5]/"} {
		if _, err := parseCheckURL(raw); err != nil {
			t.Errorf("%s: %v", raw, err)
		}
	}
	for _, raw := range []string{
		"http://[::1]/", "http://[::]/", "http://[::ffff:127.0.0.1]/", "http://[::ffff:7f00:1]/", "http://[::ffff:8.8.8.8]/", "http://[::ffff:169.254.169.254]/",
		"http://[fe80::1]/", "http://[fe80::1%25eth0]/", "http://[2001:db8::1]/", "http://[64:ff9b::7f00:1]/", "http://[::127.0.0.1]/",
		"http://169.254.169.254/", "http://0.0.0.0/", "http://2130706433/", "http://0x7f.0.0.1/", "http://127.1/", "http://localhost/",
	} {
		if _, err := parseCheckURL(raw); err == nil {
			t.Errorf("%s muss abgelehnt werden", raw)
		}
	}
}

// A redirect could lead anywhere, so only the first answer counts.
func TestVerifyFollowsNoRedirect(t *testing.T) {
	t.Parallel()
	var asked atomic.Int32
	target := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { asked.Add(1) }))
	defer target.Close()
	for _, code := range []int{301, 302, 303, 307, 308} {
		service := httptest.NewServer(http.RedirectHandler(target.URL, code))
		answer, err := waitForService(t.Context(), service.URL, 100*time.Millisecond, time.Millisecond)
		service.Close()
		if err != nil || !strings.Contains(answer, strconv.Itoa(code)) {
			t.Errorf("%d: %q %v", code, answer, err)
		}
	}
	if asked.Load() != 0 {
		t.Errorf("Der Weiterleitung wurde %d-mal gefolgt", asked.Load())
	}
}

func TestOneJobAtATime(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	h.set("update", `while [ ! -f "$D/weiter" ]; do sleep 0.02; done`)
	if code, _ := h.send("POST", "/v1/jobs", updateRequest("none"), nil); code != 201 {
		t.Fatal(code)
	}
	if code, answer := h.send("POST", "/v1/jobs", updateRequest("none"), nil); code != 409 || !strings.Contains(answer, "busy") {
		t.Errorf("%d %s", code, answer)
	}
	h.set("weiter", "")
	h.api.running.Wait()
	h.order(updateRequest("none"))
}

func TestRestartMarksInterrupted(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	ctx, stop := context.WithCancel(t.Context())
	h.api.background = ctx
	h.set("update", `echo halb; touch "$D/laeuft"; sleep 20`)
	if code, _ := h.send("POST", "/v1/jobs", updateRequest("snapshot"), nil); code != 201 {
		t.Fatal(code)
	}
	for range 200 {
		if _, err := os.Stat(filepath.Join(h.dir, "laeuft")); err == nil {
			break
		}
		time.Sleep(20 * time.Millisecond)
	}
	stop()
	h.api.running.Wait()
	calls := h.calls()

	store, err := openStore(filepath.Join(h.dir, "jobs"))
	if err != nil {
		t.Fatal(err)
	}
	jobs := store.List()
	if len(jobs) != 1 {
		t.Fatalf("%+v", jobs)
	}
	h.expect(jobs[0], Interrupted, "interrupted")
	if jobs[0].Snapshot == "" || jobs[0].EndedAt == 0 {
		t.Errorf("%+v", jobs[0])
	}
	if chunk, _ := store.ReadLog(jobs[0].ID, 0); !strings.Contains(chunk.Text, "halb") || chunk.Running {
		t.Errorf("Protokoll: %+v", chunk)
	}
	if h.calls() != calls {
		t.Error("Ein unterbrochener Auftrag darf nicht von selbst weiterlaufen")
	}
}

func TestNoSecondUpdateInTheContainer(t *testing.T) {
	t.Parallel()
	for _, kind := range []string{"", "os"} {
		h := newFakeHost(t)
		h.set("updating", "yes")
		request := strings.Replace(updateRequest("snapshot"), `"vmid"`, `"kind":"`+kind+`","vmid"`, 1)
		job := h.order(request)
		h.expect(job, Failed, "still_updating")
		if job.Step != "check" || strings.Contains(h.calls(), "pct snapshot") {
			t.Errorf("%+v\n%s", job, h.calls())
		}
		h.set("updating", "no")
		h.expect(h.order(request), Done, "")
	}
}

func TestInterruptedSnapshotIsFound(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	store := h.api.jobs.store
	there, _ := store.Create(Job{Type: "update", VMID: 101})
	store.Update(there.ID, func(job *Job) { job.State, job.PlannedSnapshot = Interrupted, "vor-update-1" })
	never, _ := store.Create(Job{Type: "update", VMID: 101})
	store.Update(never.ID, func(job *Job) { job.State, job.PlannedSnapshot = Interrupted, "vor-update-2" })
	h.set("snapshots", "vor-update-1\n")
	h.api.jobs.findSnapshots(t.Context())
	if job, _ := store.Get(there.ID); job.Snapshot != "vor-update-1" || !job.keepsSnapshot() {
		t.Errorf("%+v", job)
	}
	if job, _ := store.Get(never.ID); job.Snapshot != "" {
		t.Errorf("%+v", job)
	}
}

func TestVerify(t *testing.T) {
	t.Parallel()
	status := 200
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(status) })
	plain, selfSigned := httptest.NewServer(handler), httptest.NewTLSServer(handler)
	defer selfSigned.Close()
	ask := func(address string) error {
		_, err := waitForService(t.Context(), address, 30*time.Millisecond, 10*time.Millisecond)
		return err
	}
	for code, ok := range map[int]bool{200: true, 302: true, 401: true, 404: true, 500: false, 502: false} {
		status = code
		// A self-signed certificate must not hide what the service says.
		for _, address := range []string{plain.URL, selfSigned.URL} {
			if err := ask(address); (err == nil) != ok {
				t.Errorf("%s, %d: %v", address, code, err)
			}
		}
	}
	plain.Close()
	if ask(plain.URL) == nil {
		t.Error("Ohne Antwort muss der Check scheitern")
	}
	h := newFakeHost(t)
	job, _ := h.api.jobs.store.Create(Job{Type: "update", VMID: 101, Backup: "snapshot", PoolLimit: 85, CheckURL: plain.URL})
	h.api.jobs.Run(t.Context(), job)
	job, _ = h.api.jobs.store.Get(job.ID)
	h.expect(job, Failed, "not_answering")
	if job.Verified != "failed" || job.Snapshot == "" {
		t.Errorf("%+v", job)
	}
}

// A service that crashes a moment after its start does not work.
func TestVerifyNeedsSteadyAnswers(t *testing.T) {
	t.Parallel()
	count := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if count++; count%steadyAnswers == 0 {
			w.WriteHeader(502)
		}
	}))
	defer server.Close()
	if _, err := waitForService(t.Context(), server.URL, 100*time.Millisecond, time.Millisecond); err == nil {
		t.Error("Einzelne Antworten dürfen nicht reichen")
	}
}

func TestAutoRollback(t *testing.T) {
	t.Parallel()
	type result struct {
		state      State
		code       string
		noRollback string
		rolledBack bool
	}
	const breaks = `touch "$D/broken"`
	for name, test := range map[string]struct {
		update  string
		prepare func(h *fakeHost)
		off     bool
		want    result
	}{
		"Update gut":               {update: "echo ok", want: result{Done, "", "", false}},
		"Dienst kaputt":            {update: breaks, want: result{Failed, "rolled_back", "", true}},
		"Befehl und Dienst kaputt": {update: breaks + "; exit 1", want: result{Failed, "rolled_back", "", true}},
		"Nur der Befehl scheitert": {update: "exit 1", want: result{Failed, "update_failed", "still_running", false}},
		"Nicht gewünscht":          {update: breaks, off: true, want: result{Failed, "not_answering", "", false}},
		"Schon vorher kaputt":      {update: breaks, prepare: func(h *fakeHost) { h.set("broken", "") }, want: result{Failed, "not_answering", "down_before", false}},
		"Fremde Adresse":           {update: breaks, prepare: func(h *fakeHost) { h.set("addresses", "2: eth0 inet 192.168.1.20/24 brd 127.0.0.1") }, want: result{Failed, "not_answering", "other_address", false}},
		"Adresse unbekannt":        {update: breaks, prepare: func(h *fakeHost) { h.set("addresses", "") }, want: result{Failed, "not_answering", "other_address", false}},
		"Zustand unlesbar":         {update: breaks + `; echo kaputt > "$D/status"`, want: result{Failed, "not_answering", "unclear", false}},
		"Zurückrollen scheitert":   {update: breaks, prepare: func(h *fakeHost) { h.set("rollback-code", "1") }, want: result{Failed, "auto_rollback_failed", "", false}},
		"Snapshot verschwunden":    {update: breaks + `; : > "$D/snapshots"`, want: result{Failed, "auto_rollback_failed", "", false}},
		"Auch danach ohne Antwort": {update: breaks + `; touch "$D/forever"`, want: result{Failed, "rolled_back_down", "", true}},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			h := newFakeHost(t)
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				for _, file := range []string{"broken", "forever"} {
					if _, err := os.Stat(filepath.Join(h.dir, file)); err == nil {
						w.WriteHeader(502)
						return
					}
				}
			}))
			defer server.Close()
			h.set("update", test.update)
			if test.prepare != nil {
				test.prepare(h)
			}
			job, err := h.api.jobs.store.Create(Job{Type: "update", VMID: 101, Backup: "snapshot", PoolLimit: 85, CheckURL: server.URL, AutoRollback: !test.off})
			if err != nil {
				t.Fatal(err)
			}
			h.api.jobs.Run(t.Context(), job)
			job, _ = h.api.jobs.store.Get(job.ID)
			if got := (result{job.State, job.Error, job.NoRollback, job.RolledBack}); got != test.want {
				t.Errorf("erwartet %+v, bekommen %+v (%s)", test.want, got, job.Detail)
			}
			wantCall := test.want.rolledBack || name == "Zurückrollen scheitert"
			if called := strings.Contains(h.calls(), "pct rollback 101 "+job.Snapshot); called != wantCall {
				t.Errorf("Zurückrollen aufgerufen: %v\n%s", called, h.calls())
			}
		})
	}
}

// The address may still answer although a service behind it has crashed.
func TestCrashedServices(t *testing.T) {
	t.Parallel()
	const (
		unit  = `echo 'worker.service loaded failed failed Worker'`
		other = `echo 'alt.service loaded failed failed Alt'`
		// The looks after the update are number 4 to 8.
		look = `n=$(wc -l < "$D/looks"); `
	)
	for name, test := range map[string]struct {
		before, after string
		code, detail  string
		log           string
	}{
		"Nichts abgestürzt":          {"", "", "", "", "Kein Dienst im Container ist durch das Update abgestürzt"},
		"Neu abgestürzt":             {other, other + "; " + unit, "service_crashed", "worker.service", "Seit dem Update abgestürzt: worker.service"},
		"Schon vorher abgestürzt":    {unit, unit, "", "", "Kein Dienst im Container"},
		"Stürzt immer wieder ab":     {"", look + `[ $n = 6 ] || ` + unit, "service_crashed", "worker.service", "Seit dem Update"},
		"Startet beim zweiten Mal":   {"", look + `[ $n -gt 5 ] || ` + unit, "", "", "Kein Dienst im Container"},
		"Vorher gerade beim Starten": {look + `[ $n != 2 ] || ` + unit, unit, "", "", "Kein Dienst im Container"},
		"Vorher unbekannt":           {"exit 3", unit, "", "", "ließ sich nicht prüfen"},
		"Nachher unbekannt":          {"", "exit 3", "", "", "ließ sich nicht prüfen"},
		"Einmal keine Antwort":       {"", look + `[ $n != 4 ] || exit 1; ` + unit, "service_crashed", "worker.service", "Seit dem Update"},
	} {
		for _, kind := range []string{"", "os"} {
			t.Run(name+kind, func(t *testing.T) {
				t.Parallel()
				h := newFakeHost(t)
				server := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))
				defer server.Close()
				h.set("addresses", "1: lo inet 127.0.0.1/8 scope host lo\n")
				h.set("crashed", test.before)
				h.set("crashed-after", test.after)
				update := `cp "$D/crashed-after" "$D/crashed"; echo '1 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.'`
				h.set("update", update)
				h.set("os-update", update)
				job, err := h.api.jobs.store.Create(Job{Type: "update", Kind: kind, VMID: 101, Backup: "snapshot", PoolLimit: 85, CheckURL: server.URL, AutoRollback: true})
				if err != nil {
					t.Fatal(err)
				}
				h.api.jobs.Run(t.Context(), job)
				job, _ = h.api.jobs.store.Get(job.ID)
				state, verified, kept := Done, "ok", ""
				if test.code != "" {
					state, verified, kept = Failed, "failed", "still_answering"
				}
				h.expect(job, state, test.code)
				if job.Detail != test.detail || job.Verified != verified || job.NoRollback != kept {
					t.Errorf("%+v", job)
				}
				if strings.Contains(h.calls(), "pct rollback") {
					t.Error("Solange die Adresse antwortet, darf nichts zurückgerollt werden")
				}
				if chunk, _ := h.api.jobs.store.ReadLog(job.ID, 0); !strings.Contains(chunk.Text, test.log) {
					t.Errorf("%q fehlt:\n%s", test.log, chunk.Text)
				}
			})
		}
	}
}

func TestParseCrashed(t *testing.T) {
	t.Parallel()
	got := parseCrashed("redis@1.service loaded failed failed Redis\nnginx\n\n<b>x</b> loaded\n--x loaded\nnginx\n" + `a\x2db.service loaded activating auto-restart A` + "\n" + strings.Repeat("z", 300) + "\n")
	if strings.Join(got, " ") != `redis@1.service nginx a\x2db.service` {
		t.Errorf("%q", got)
	}
}

func TestClearlyDown(t *testing.T) {
	t.Parallel()
	dial := func(cause error) error { return &net.OpError{Op: "dial", Err: cause} }
	for name, test := range map[string]struct {
		err  error
		want bool
	}{
		"antwortet":        {nil, false},
		"abgelehnt":        {dial(syscall.ECONNREFUSED), true},
		"nicht erreichbar": {dial(syscall.EHOSTUNREACH), false},
		"kein Netz":        {dial(syscall.ENETUNREACH), false},
		"niemand da":       {dial(os.ErrDeadlineExceeded), false},
		"Fehlerseite":      {errors.New("antwortet mit 502"), true},
	} {
		if got := clearlyDown(test.err); got != test.want {
			t.Errorf("%s: %v", name, got)
		}
	}
}

func TestAutoRollbackRequest(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	for _, body := range []string{
		`{"type":"update","vmid":101,"backup":"none","poolLimit":85,"checkUrl":"http://192.168.1.20/","autoRollback":true}`,
		`{"type":"update","vmid":101,"backup":"snapshot","poolLimit":85,"autoRollback":true}`,
		`{"type":"update","kind":"os","vmid":101,"backup":"snapshot","poolLimit":85,"checkUrl":"http://192.168.1.20/","autoRollback":true}`,
		`{"type":"rollback","vmid":101,"job":"0000000000000000","checkUrl":"http://192.168.1.20/","autoRollback":true}`,
	} {
		if code, answer := h.send("POST", "/v1/jobs", body, nil); code != 400 || !strings.Contains(answer, "autoRollback") {
			t.Errorf("%d %s\n%s", code, answer, body)
		}
	}
}

func TestLogChunks(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	h.set("update", "echo eins; echo zwei")
	job := h.order(updateRequest("none"))
	_, answer := h.send("GET", "/v1/jobs/"+job.ID+"/log?from=0", "", nil)
	var first LogChunk
	if err := json.Unmarshal([]byte(answer), &first); err != nil || !strings.Contains(first.Text, "eins\nzwei\n") {
		t.Fatalf("%v %s", err, answer)
	}
	if rest, _ := h.api.jobs.store.ReadLog(job.ID, first.Next); rest.Text != "" || rest.Next != first.Next {
		t.Errorf("%+v", rest)
	}
	for path, want := range map[string]int{
		"/v1/jobs/" + job.ID + "/log?from=-1": 400, "/v1/jobs/" + job.ID + "/log": 400,
		"/v1/jobs/0000000000000000/log?from=0": 404,
	} {
		if code, _ := h.send("GET", path, "", nil); code != want {
			t.Errorf("%s: %d", path, code)
		}
	}
}

func TestInspectionOnlyShowsVersions(t *testing.T) {
	t.Parallel()
	got := parseInspection("bash -c \"$(curl -fsSL https://raw.githubusercontent.com/community-scripts/ProxmoxVE/main/ct/mealie.sh)\"\n" +
		versionMarker + "\nmealie=v2.8.0\n\nimmich=2.1.0-rc.1\nbash_history=ls\npassword=geheim123\ntoken=9f3ab2c4d5e6f7a8b9c0d1e2f3a4b5c6\n../x=1.0\n")
	if got.Script != "mealie" || got.Retired || len(got.Versions) != 2 || got.Versions["mealie"] != "2.8.0" || got.Versions["immich"] != "2.1.0-rc.1" {
		t.Errorf("%+v", got)
	}
}

func TestInspectionKnowsUnusualVersions(t *testing.T) {
	t.Parallel()
	for value, want := range map[string]bool{
		"release-5.3.2_v2.1.3": true, "@papra/app@26.8.0": true, "RELEASE.2026-12-26T00-00-00Z": true, "version/2026.11.1": true, "twenty/v2.77.0": true,
		"2.4.1.2_stable_2026-11-30": true, "precompiled-2026-12-21-26984c6": true, "release-2026-07-14d": true, "@emdash-cms/plugin-test@0.2.16": true, "26984c6": true,
		"geheim": false, "geheim123": false, "mein-geheim-2024": false, "sk-9f3ab2c4d5e6f7a8b9c0": false, "1.2.3 x": false, "$(id)": false, "1.0/../x": false, "root:x:0:0": false,
	} {
		got := parseInspection("x\n" + versionMarker + "\napp=" + value + "\n").Versions["app"]
		if (got == value) != want {
			t.Errorf("%s: %q", value, got)
		}
	}
	got := parseInspection("x\n" + versionMarker + "\n@os=alpine\n@package=grafana=12.3.0\n@package=mariadb-server=1:11.8.3+maria~deb13\n@package=x=geheim\n@package=../x=1.0\n")
	if got.OS != "alpine" || len(got.Versions) != 0 || len(got.Packages) != 2 || got.Packages["mariadb-server"] != "1:11.8.3+maria~deb13" {
		t.Errorf("%+v", got)
	}
	if got := parseInspection("x\n" + versionMarker + "\n@os=$(id)\n"); got.OS != "" {
		t.Errorf("%+v", got)
	}
}

func TestConfig(t *testing.T) {
	t.Parallel()
	token := filepath.Join(t.TempDir(), "token")
	os.WriteFile(token, []byte(testToken+"\n"), 0o600)
	valid := map[string]string{"LISTEN": "192.168.1.11:8010", "APP_IP": "192.168.1.50", "OWN_VMID": "150", "TOKEN_FILE": token}
	load := func(name, value string) error {
		_, err := loadConfig(func(key string) string {
			if key == name {
				return value
			}
			return valid[key]
		})
		return err
	}
	if err := load("", ""); err != nil {
		t.Fatal(err)
	}
	for _, bad := range [][2]string{
		{"LISTEN", "0.0.0.0:8010"}, {"LISTEN", "[::]:8010"}, {"LISTEN", "8.8.8.8:8010"}, {"LISTEN", ""},
		{"APP_IP", ""}, {"APP_IP", "0.0.0.0"}, {"OWN_VMID", ""}, {"OWN_VMID", "12"}, {"OWN_VMID", "x"},
		{"TOKEN_FILE", "/gibt/es/nicht"},
	} {
		if load(bad[0], bad[1]) == nil {
			t.Errorf("%s=%q muss abgelehnt werden", bad[0], bad[1])
		}
	}
	os.Chmod(token, 0o644)
	if load("", "") == nil {
		t.Error("Ein für alle lesbarer Token muss abgelehnt werden")
	}
	os.Chmod(token, 0o600)
	os.WriteFile(token, []byte("zu-kurz"), 0o600)
	if err := load("", ""); err == nil || strings.Contains(err.Error(), "zu-kurz") {
		t.Errorf("Falscher Token: %v", err)
	}
}

func TestRunnerKnowsOnlyItsPrograms(t *testing.T) {
	t.Parallel()
	if _, err := hostRunner().Output(t.Context(), "sh", "-c", "true"); err == nil {
		t.Error("Andere Programme dürfen nicht starten")
	}
	var out bytes.Buffer
	if _, err := hostRunner().Stream(t.Context(), &out, "/bin/sh"); err == nil {
		t.Error("Andere Programme dürfen nicht starten")
	}
}

// A container decides itself what it prints. That must not fill the memory of the host.
func TestEndlessOutputIsStopped(t *testing.T) {
	t.Parallel()
	h := newFakeHost(t)
	h.program("lvs", "#!/bin/sh\nyes aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n")
	h.program("pvesm", "#!/bin/sh\nhead -c 1000000 /dev/zero | tr '\\0' 'e' >&2\necho da\nexit 1\n")
	h.program("vzdump", "#!/bin/sh\nhead -c "+strconv.Itoa(maxOutput)+" /dev/zero\n")
	start := time.Now()
	out, err := h.runner().Output(t.Context(), "lvs")
	var failed *CommandError
	if out != "" || !errors.As(err, &failed) || failed.Detail != "Zu viele Daten, abgebrochen" {
		t.Errorf("%d Zeichen, %v", len(out), err)
	}
	if took := time.Since(start); took > 20*time.Second {
		t.Errorf("Erst nach %v beendet", took)
	}
	out, err = h.runner().Output(t.Context(), "pvesm")
	if out != "da\n" || !errors.As(err, &failed) || failed.Code != 1 || len(failed.Detail) != maxErrors {
		t.Errorf("Lange Fehlermeldung: %q, %d", out, len(failed.Detail))
	}
	if out, err := h.runner().Output(t.Context(), "vzdump"); err != nil || len(out) != maxOutput {
		t.Errorf("Genau an der Grenze: %d, %v", len(out), err)
	}
}

func TestOneContainerCannotBloatTheAnswer(t *testing.T) {
	t.Parallel()
	var versions strings.Builder
	for i := range 5000 {
		fmt.Fprintf(&versions, "app%d=1.0\n", i)
	}
	if got := parseInspection("x\n" + versionMarker + "\n" + versions.String()); len(got.Versions) != maxVersions {
		t.Errorf("%d Versionen", len(got.Versions))
	}
	long := "Inst lang [" + strings.Repeat("1", 100_000) + "] (2 Debian:13/stable [amd64])\n"
	info := parseSystem("ID=debian\n" + systemMarker + "\n" + long + "Inst kurz [1] (2 Debian:13/stable [amd64])\n" + sourceMarker + "\n")
	if info.Packages != 1 || info.List[0].Name != "kurz" {
		t.Errorf("%d Pakete", info.Packages)
	}
}

// The real scripts, with only the paths changed, in a real shell.
func TestScriptsInARealShell(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	// All in one pass: on Linux dir itself is below /tmp and must not be replaced again.
	run := func(script string, more ...string) string {
		script = strings.NewReplacer(append([]string{"/usr/bin/update", dir + "/update", "/root", dir, "/tmp/", dir + "/", "/run/", dir + "/", "/root /tmp", dir}, more...)...).Replace(script)
		out, err := exec.Command("/bin/sh", "-c", script).CombinedOutput()
		if err != nil {
			t.Fatalf("%v: %s", err, out)
		}
		return string(out)
	}
	for name, content := range map[string]string{
		"update": "export SCRIPT_SLUG='app'\necho hallo", ".app": "v1.2.3", ".neu": "4.5.6\n", ".lang": strings.Repeat("1", 200),
	} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(content), 0o700); err != nil {
			t.Fatal(err)
		}
	}
	got := parseInspection(run(inspectScript))
	if got.Script != "app" || len(got.Versions) != 2 || got.Versions["app"] != "1.2.3" || got.Versions["neu"] != "4.5.6" {
		t.Errorf("%+v", got)
	}
	for name, content := range map[string]string{
		"node/n8n/package.json":       "{\n\t\"name\": \"n8n\",\n\t\"version\": \"2.50.19\",\n\t\"x\": {\"version\": \"9\"}\n}",
		"opt/Apache-Tika_version.txt": "3.4.0\n",
		".local/share/uv/tools/open-webui/lib/python3.12/site-packages/open_webui-0.14.3.dist-info/METADATA": "",
		"dpkg":                       "#!/bin/sh\ncase \"$*\" in *grafana*) printf '@package=grafana=12.3.0=installed\\n@package=loki=3.0=config-files\\n' ;; *) printf 17.9.12-1797847826.6f773c8.debian12 ;; esac",
		"opt/Nx Witness_version.txt": "6.1.1.42624\n",
		"opt/app_version.txt":        "1.0.0\n",
		"opt/matter-server/node_modules/matter-server/package.json":                     "{\n  \"version\": \"1.6.2\"\n}",
		"opt/octoprint/lib/python3.13/site-packages/OctoPrint-2.0.3.dist-info/METADATA": "",
		"opt/AdGuardHome/CHANGELOG.md":                                                  "<!--\n## [v1.1.0] – TBA\n\n## [v1.0.4] - 2026-12-24 (APPROX.)\n-->\n## [v1.0.3] - 2026-12-21\n## [v1.0.2] - 2026-12-07\n",
		"opt/tomcat-11/RELEASE-NOTES":                                                   "\n                     Apache Tomcat Version 11.0.30\n",
		"opt/fileflows/Agent/FileFlows.Agent.deps.json":                                 "{\n    \"FileFlows.Agent/26.12.9.9167\": {\n",
		"pihole/versions": "CORE_VERSION=v6.7\nWEB_VERSION=v6.6.2\nFTL_VERSION=v6.9.1\nGITHUB_CORE_VERSION=v6.8\n",
		"wp/version.php":  "<?php\n$wp_version = '7.2';\n",
		"ha/.HA_VERSION":  "2026.12.4",
		"os-release":      "NAME=\"Debian\"\nID=debian\n",
	} {
		path := filepath.Join(dir, name)
		os.MkdirAll(filepath.Dir(path), 0o700)
		if err := os.WriteFile(path, []byte(content), 0o700); err != nil {
			t.Fatal(err)
		}
	}
	os.MkdirAll(filepath.Join(dir, "opt/kasm/1.19.0"), 0o700)
	os.Symlink(filepath.Join(dir, "opt/kasm/1.19.0"), filepath.Join(dir, "opt/kasm/current"))
	elsewhere := parseInspection(run(inspectScript, "/usr/lib/node_modules", dir+"/node", "/opt/", dir+"/opt/", "dpkg-query", dir+"/dpkg", "/etc/pihole", dir+"/pihole",
		"/var/www/html/wordpress/wp-includes", dir+"/wp", "/var/lib/docker/volumes/hass_config/_data", dir+"/ha", "/etc/os-release", dir+"/os-release"))
	for name, want := range map[string]string{
		"n8n": "2.50.19", "apache-tika": "3.4.0", "open-webui": "0.14.3", "openproject": "17.9.12", "nxwitness": "6.1.1.42624", "matter-server": "1.6.2",
		"octoprint": "2.0.3", "adguard": "1.0.3", "apache-tomcat": "11.0.30", "fileflows": "26.12.9.9167", "pihole": "6.7", "pihole-web": "6.6.2", "pihole-ftl": "6.9.1",
		"wordpress": "7.2", "homeassistant": "2026.12.4", "kasm": "1.19.0",
		// The newer file in /root counts more than the old one.
		"app": "1.2.3",
	} {
		if elsewhere.Versions[name] != want {
			t.Errorf("%s: %q statt %q", name, elsewhere.Versions[name], want)
		}
	}
	// A package that was removed can leave its settings behind.
	if elsewhere.OS != "debian" || len(elsewhere.Packages) != 1 || elsewhere.Packages["grafana"] != "12.3.0" {
		t.Errorf("%q %v", elsewhere.OS, elsewhere.Packages)
	}
	os.WriteFile(filepath.Join(dir, "messages"), []byte("alt\nneu\n"), 0o600)
	if out := run(logScript, "journalctl", "gibt-es-nicht", "/var/log", dir); out != "alt\nneu\n" {
		t.Errorf("Log ohne Journal: %q", out)
	}
	// macOS has no `timeout`, so this only replaces that one word.
	run(strings.Replace(updateScript, "timeout -k 30 3600 ", "sh ", 1))
	os.WriteFile(filepath.Join(dir, "x.errinfo"), []byte("COMMAND=apt\nMESSAGE=Platte voll\n"), 0o600)
	later := time.Now().Add(time.Minute)
	os.Chtimes(filepath.Join(dir, "x.errinfo"), later, later)
	if out := run(reasonScript); out != "Platte voll" {
		t.Errorf("Ursache: %q", out)
	}
}

// Any user of a container can write to /tmp. Nothing from there may run as root.
func TestUpdateIgnoresPreparedFolder(t *testing.T) {
	t.Parallel()
	for _, shell := range []string{"/bin/sh", "/bin/bash", "/bin/dash"} {
		if _, err := os.Stat(shell); err != nil {
			continue
		}
		// start runs the update script with /tmp, /run and the update command in a folder of its own.
		start := func(update, tmp string) (string, *exec.Cmd, *bytes.Buffer) {
			dir := t.TempDir()
			for name, content := range map[string]string{
				"tmp/.nc/curl": "#!/bin/sh\necho FALSCH\n", "tmp/.nc/clear": "#!/bin/sh\necho FALSCH\n", "run/x": "", "update": update,
			} {
				path := filepath.Join(dir, name)
				os.MkdirAll(filepath.Dir(path), 0o777)
				if err := os.WriteFile(path, []byte(content), 0o777); err != nil {
					t.Fatal(err)
				}
			}
			script := strings.NewReplacer("/usr/bin/update", dir+"/update", "/tmp/", dir+"/tmp/", "/run/", dir+"/run/", "timeout -k 30 3600 ", "sh ",
				// macOS does not look at TMPDIR here.
				"mktemp -d", "mktemp -d "+filepath.Join(dir, tmp, "tmp.XXXXXX")).Replace(updateScript)
			cmd := exec.Command(shell, "-c", script)
			var out bytes.Buffer
			cmd.Stdout, cmd.Stderr = &out, &out
			return dir, cmd, &out
		}
		empty := func(dir string) {
			t.Helper()
			if left, _ := os.ReadDir(filepath.Join(dir, "tmp")); len(left) != 1 {
				t.Errorf("%s: In /tmp bleibt etwas liegen: %v", shell, left)
			}
		}

		dir, cmd, out := start("curl --version >/dev/null 2>&1; curl --version; clear; echo \"clear=$(command -v clear)\"; ls -ld \"${PATH%%:*}\"; exit 113", "tmp")
		if cmd.Run(); cmd.ProcessState.ExitCode() != 113 {
			t.Errorf("%s: Exit-Code %d: %s", shell, cmd.ProcessState.ExitCode(), out)
		}
		if text := out.String(); strings.Contains(text, "FALSCH") || !strings.Contains(text, "clear="+dir+"/tmp/") || !strings.Contains(text, "drwxr-xr-x") {
			t.Errorf("%s: %s", shell, text)
		}
		empty(dir)

		// No folder, for example because the disk is full: the update runs anyway, without an empty entry in PATH.
		dir, cmd, out = start("echo \"PATH=$PATH\"; exit 114", "gibt-es-nicht")
		if cmd.Run(); cmd.ProcessState.ExitCode() != 114 || !strings.Contains(out.String(), "PATH="+os.Getenv("PATH")+"\n") {
			t.Errorf("%s: Exit-Code %d: %s", shell, cmd.ProcessState.ExitCode(), out)
		}
		empty(dir)

		dir, cmd, _ = start("sleep 1", "tmp")
		if err := cmd.Start(); err != nil {
			t.Fatal(err)
		}
		time.Sleep(300 * time.Millisecond)
		cmd.Process.Signal(syscall.SIGTERM)
		if cmd.Wait(); cmd.ProcessState.ExitCode() != 143 {
			t.Errorf("%s: abgebrochen mit %v", shell, cmd.ProcessState)
		}
		empty(dir)
	}
}

func TestInfoNamesTheBuild(t *testing.T) {
	t.Parallel()
	path, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	code, answer := newFakeHost(t).send("GET", "/v1/info", "", nil)
	if want := fmt.Sprintf(`"build":"%x"`, sha256.Sum256(raw)); code != 200 || !strings.Contains(answer, want) {
		t.Errorf("%d %s, erwartet %s", code, answer, want)
	}
}
