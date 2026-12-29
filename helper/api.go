package main

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"net/netip"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

const version = "1"

// ownBuild is the checksum of this program. The app compares it with the one of its release.
// It is read at the start, because an installation replaces the file. Empty if that fails.
var ownBuild = sync.OnceValue(func() string {
	path, err := os.Executable()
	if err != nil {
		return ""
	}
	file, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer file.Close()
	sum := sha256.New()
	if _, err := io.Copy(sum, file); err != nil {
		return ""
	}
	return hex.EncodeToString(sum.Sum(nil))
})

var storageName = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9_.-]{0,98}[A-Za-z0-9]$`)

// API is all the app can ask of the helper.
type API struct {
	jobs  *Jobs
	token string
	appIP netip.Addr
	// background ends when the helper stops. Jobs must not depend on a request.
	background context.Context
	running    sync.WaitGroup

	mu          sync.Mutex
	inspections map[int]inspected
	systems     map[int]SystemInfo
	// checking is closed when the round that is looking for packages ends. nil: there is none.
	checking chan struct{}
	// host is empty until the host itself has been looked at.
	host         HostInfo
	hostChecking bool
	// listing is held while the backup files are listed.
	listing sync.Mutex
}

type inspected struct {
	at    time.Time
	value ContainerInfo
}

type ContainerInfo struct {
	VMID int `json:"vmid"`
	// Error is set if the container could not be asked.
	Error string `json:"error,omitempty"`
	Inspection
}

func (a *API) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1/info", func(w http.ResponseWriter, r *http.Request) {
		reply(w, 200, map[string]any{"version": version, "ownVmid": a.jobs.ownVMID, "build": ownBuild()})
	})
	mux.HandleFunc("GET /v1/containers", a.containers)
	mux.HandleFunc("GET /v1/containers/{vmid}/log", a.containerLog)
	mux.HandleFunc("GET /v1/systems", a.listSystems)
	mux.HandleFunc("GET /v1/host", a.hostSystem)
	mux.HandleFunc("GET /v1/backups", a.backupFiles)
	mux.HandleFunc("GET /v1/jobs", func(w http.ResponseWriter, r *http.Request) { reply(w, 200, a.jobs.store.List()) })
	mux.HandleFunc("GET /v1/jobs/{id}/log", a.log)
	mux.HandleFunc("POST /v1/jobs", a.create)
	return a.guard(mux)
}

// guard lets only the app in. The firewall should already have stopped everyone else.
func (a *API) guard(next http.Handler) http.Handler {
	want := sha256.Sum256([]byte("Bearer " + a.token))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got := sha256.Sum256([]byte(r.Header.Get("Authorization")))
		if remoteIP(r.RemoteAddr) != a.appIP.Unmap() {
			refuse(w, 403, "wrong_address", "")
		} else if subtle.ConstantTimeCompare(got[:], want[:]) != 1 {
			refuse(w, 401, "wrong_token", "")
		} else {
			next.ServeHTTP(w, r)
		}
	})
}

func reply(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(value)
}

func refuse(w http.ResponseWriter, status int, code, detail string) {
	reply(w, status, map[string]string{"error": code, "detail": detail})
}

// containers tells for every running community container what its update command knows.
func (a *API) containers(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	vmids, err := a.jobs.host.RunningContainers(ctx)
	if err != nil {
		refuse(w, 500, "internal", err.Error())
		return
	}
	result := []ContainerInfo{}
	for _, vmid := range vmids {
		if vmid == a.jobs.ownVMID {
			continue
		}
		a.mu.Lock()
		known, ok := a.inspections[vmid]
		a.mu.Unlock()
		if !ok || time.Since(known.at) > 10*time.Minute {
			container, err := a.jobs.host.Container(ctx, vmid)
			if err != nil || !container.Community {
				continue
			}
			known = inspected{time.Now(), ContainerInfo{VMID: vmid}}
			known.value.Inspection, err = a.jobs.Inspect(ctx, vmid)
			if err != nil {
				known.value.Error = err.Error()
			} else {
				a.mu.Lock()
				a.inspections[vmid] = known
				a.mu.Unlock()
			}
		}
		result = append(result, known.value)
	}
	reply(w, 200, result)
}

// containerLog returns the last lines a container has logged. It only reads.
func (a *API) containerLog(w http.ResponseWriter, r *http.Request) {
	vmid, err := strconv.Atoi(r.PathValue("vmid"))
	if err != nil || !validVMID(vmid) {
		refuse(w, 400, "invalid", "vmid")
		return
	}
	if vmid == a.jobs.ownVMID {
		refuse(w, 403, "own_container", "")
		return
	}
	ctx, host := r.Context(), a.jobs.host
	if _, err := host.Container(ctx, vmid); err != nil {
		refuse(w, 404, "not_here", err.Error())
		return
	}
	if running, err := host.Running(ctx, vmid); err != nil {
		refuse(w, 500, "internal", err.Error())
		return
	} else if !running {
		refuse(w, 409, "log_stopped", "")
		return
	}
	out, err := host.run.Output(ctx, "pct", "exec", strconv.Itoa(vmid), "--", "sh", "-c", logScript)
	if err != nil {
		refuse(w, 500, "log_failed", err.Error())
		return
	}
	if len(out) > maxLogChunk {
		out = out[len(out)-maxLogChunk:]
		out = out[strings.IndexByte(out, '\n')+1:]
	}
	var text strings.Builder
	for line := range strings.Lines(out) {
		text.WriteString(cleanLine(line) + "\n")
	}
	reply(w, 200, map[string]string{"text": text.String()})
}

func (a *API) forget(vmid int) {
	a.mu.Lock()
	defer a.mu.Unlock()
	delete(a.inspections, vmid)
	delete(a.systems, vmid)
}

func (a *API) log(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	from, err := strconv.ParseInt(r.URL.Query().Get("from"), 10, 64)
	if _, ok := a.jobs.store.Get(id); !ok {
		refuse(w, 404, "unknown_job", "")
	} else if err != nil || from < 0 {
		refuse(w, 400, "invalid", "from")
	} else if chunk, err := a.jobs.store.ReadLog(id, from); err != nil {
		refuse(w, 500, "internal", err.Error())
	} else {
		reply(w, 200, chunk)
	}
}

// Request is the only thing the app can order: one of three fixed job types.
type Request struct {
	Type      string `json:"type"`
	VMID      int    `json:"vmid"`
	Backup    string `json:"backup"`
	Storage   string `json:"storage"`
	PoolLimit int    `json:"poolLimit"`
	CheckURL  string `json:"checkUrl"`
	Ref       string `json:"ref"`
	// Job is the update that a rollback undoes, or whose snapshot a cleanup deletes.
	// The app cannot name a snapshot itself.
	Job string `json:"job"`
	// Kind is "os" to update the packages of the system instead of the app.
	Kind string `json:"kind"`
	// AutoRollback needs a snapshot to go back to and an address that tells whether the service works.
	AutoRollback bool `json:"autoRollback"`
}

func (a *API) validate(request Request) (Job, error) {
	job := Job{Type: request.Type, VMID: request.VMID, Ref: request.Ref, CheckURL: request.CheckURL, Step: "check"}
	if !validVMID(request.VMID) {
		return job, errors.New("vmid")
	}
	if request.CheckURL != "" {
		if _, err := parseCheckURL(request.CheckURL); err != nil {
			return job, errors.New("checkUrl: " + err.Error())
		}
	}
	if request.Ref != "" && !jobID.MatchString(request.Ref) {
		return job, errors.New("ref")
	}
	if request.Kind != "" && (request.Kind != "os" || request.Type != "update") {
		return job, errors.New("kind")
	}
	job.Kind = request.Kind
	if request.AutoRollback && (request.Type != "update" || request.Kind != "" || request.Backup != "snapshot" || request.CheckURL == "") {
		return job, errors.New("autoRollback")
	}
	job.AutoRollback = request.AutoRollback
	switch request.Type {
	case "update":
		if request.Job != "" {
			return job, errors.New("job")
		}
		if request.PoolLimit < 50 || request.PoolLimit > 95 {
			return job, errors.New("poolLimit")
		}
		isBackup := request.Backup == "backup"
		if !isBackup && request.Backup != "snapshot" && request.Backup != "none" {
			return job, errors.New("backup")
		}
		if isBackup != (request.Storage != "") || isBackup && !storageName.MatchString(request.Storage) {
			return job, errors.New("storage")
		}
		job.Backup, job.Storage, job.PoolLimit = request.Backup, request.Storage, request.PoolLimit
	case "rollback", "cleanup":
		if request.Backup != "" || request.Storage != "" || request.PoolLimit != 0 {
			return job, errors.New(request.Type)
		}
		update, ok := a.jobs.store.Get(request.Job)
		if !ok || update.VMID != request.VMID || !update.keepsSnapshot() {
			return job, errors.New("job")
		}
		job.Snapshot = update.Snapshot
		if request.Type == "cleanup" {
			if request.CheckURL != "" {
				return job, errors.New("checkUrl")
			}
			job.Target = update.ID
		}
	default:
		return job, errors.New("type")
	}
	return job, nil
}

func (a *API) create(w http.ResponseWriter, r *http.Request) {
	var request Request
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&request); err != nil {
		refuse(w, 400, "invalid", "json")
		return
	}
	job, err := a.validate(request)
	if err != nil {
		refuse(w, 400, "invalid", err.Error())
		return
	}
	if job.VMID == a.jobs.ownVMID {
		refuse(w, 403, "own_container", "")
		return
	}
	if _, err := a.jobs.host.Container(r.Context(), job.VMID); err != nil {
		refuse(w, 404, "not_here", err.Error())
		return
	}
	wanted := job
	job, err = a.jobs.store.Create(job)
	if errors.Is(err, errKnown) {
		if job.Type != wanted.Type || job.Kind != wanted.Kind || job.VMID != wanted.VMID {
			refuse(w, 400, "invalid", "ref")
			return
		}
		reply(w, 200, job)
		return
	}
	if errors.Is(err, errBusy) {
		refuse(w, 409, "busy", "")
		return
	}
	if err != nil {
		refuse(w, 500, "internal", err.Error())
		return
	}
	log.Printf("Auftrag %s: %s für %d (%s)", job.ID, strings.TrimSpace(job.Type+" "+job.Kind), job.VMID, strings.TrimSpace(job.Backup+" "+job.Snapshot))
	a.running.Add(1)
	go func() {
		defer a.running.Done()
		a.jobs.Run(a.background, job)
	}()
	reply(w, 201, job)
}
