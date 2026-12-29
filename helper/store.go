package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"
)

type State string

const (
	Running     State = "running"
	Done        State = "done"
	NeedsInput  State = "needs_input"
	Failed      State = "failed"
	Interrupted State = "interrupted"
)

// Job is an update, a rollback or a cleanup, from the request to its result.
type Job struct {
	ID   string `json:"id"`
	Type string `json:"type"` // update, rollback or cleanup
	// Ref is chosen by the app. The same order sent twice runs only once.
	Ref string `json:"ref,omitempty"`
	// Target is the update whose snapshot a cleanup deletes.
	Target string `json:"target,omitempty"`
	VMID   int    `json:"vmid"`
	// Kind is "os" for the packages of the system. Empty means the app in the container.
	Kind      string `json:"kind,omitempty"`
	Backup    string `json:"backup,omitempty"` // snapshot, backup or none
	Storage   string `json:"storage,omitempty"`
	PoolLimit int    `json:"poolLimit,omitempty"`
	CheckURL  string `json:"checkUrl,omitempty"`

	State State  `json:"state"`
	Step  string `json:"step"` // check, backup, update, restart, rollback, verify, cleanup
	// Error is a fixed code that the app explains. Detail is the original message.
	Error  string `json:"error,omitempty"`
	Detail string `json:"detail,omitempty"`

	// PlannedSnapshot is noted before it is created. If the helper is stopped right then,
	// the next start looks whether it exists.
	PlannedSnapshot string `json:"plannedSnapshot,omitempty"`
	// Snapshot is set once it exists. For a rollback or cleanup it is the target.
	Snapshot string `json:"snapshot,omitempty"`
	// SnapshotDeleted is set on an update once its snapshot is gone.
	SnapshotDeleted bool `json:"snapshotDeleted,omitempty"`
	BackedUp        bool `json:"backedUp,omitempty"`
	RolledBack      bool `json:"rolledBack,omitempty"`
	// AutoRollback asks to undo the update by itself if the service does not work afterwards.
	AutoRollback bool `json:"autoRollback,omitempty"`
	// NoRollback says why that was not done: down_before, other_address, still_running or unclear.
	NoRollback string `json:"noRollback,omitempty"`
	// Verified is ok, failed, or empty if no address was given.
	Verified       string          `json:"verified,omitempty"`
	Changes        []VersionChange `json:"changes,omitempty"`
	RebootRequired bool            `json:"rebootRequired,omitempty"`
	// Packages is how many packages an update of the system has changed.
	Packages  int   `json:"packages,omitempty"`
	Restarted bool  `json:"restarted,omitempty"`
	StartedAt int64 `json:"startedAt"`
	EndedAt   int64 `json:"endedAt,omitempty"`
}

type VersionChange struct {
	Name string `json:"name"`
	From string `json:"from"`
	To   string `json:"to"`
}

const (
	keepJobs    = 200
	maxLogBytes = 4 << 20
	maxLogChunk = 256 << 10
)

var jobID = regexp.MustCompile(`^[0-9a-f]{16}$`)

// Store keeps every job as a JSON file with a log next to it.
type Store struct {
	dir  string
	mu   sync.Mutex
	jobs map[string]Job
}

func openStore(dir string) (*Store, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	store := &Store{dir: dir, jobs: map[string]Job{}}
	files, err := filepath.Glob(filepath.Join(dir, "*.json"))
	if err != nil {
		return nil, err
	}
	for _, file := range files {
		raw, err := os.ReadFile(file)
		if err != nil {
			return nil, err
		}
		var job Job
		if json.Unmarshal(raw, &job) != nil || !jobID.MatchString(job.ID) {
			log.Printf("Auftrag nicht lesbar: %s", file)
			continue
		}
		if job.State == Running {
			// Nobody knows how far it got. It is never continued or repeated by itself.
			job.State, job.Error, job.EndedAt = Interrupted, "interrupted", time.Now().Unix()
			if err := store.write(job); err != nil {
				return nil, err
			}
		}
		store.jobs[job.ID] = job
	}
	return store, nil
}

func (s *Store) write(job Job) error {
	raw, err := json.Marshal(job)
	if err != nil {
		return err
	}
	path := filepath.Join(s.dir, job.ID+".json")
	file, err := os.OpenFile(path+".tmp", os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return err
	}
	_, writeErr := file.Write(raw)
	if err := errors.Join(writeErr, file.Sync(), file.Close()); err != nil {
		return err
	}
	return os.Rename(path+".tmp", path)
}

var (
	errBusy = errors.New("busy")
	// errKnown means that this order has already arrived. The job is returned with it.
	errKnown = errors.New("known")
)

// Create stores a new job, unless another one is still running.
func (s *Store) Create(job Job) (Job, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, other := range s.jobs {
		if job.Ref != "" && other.Ref == job.Ref {
			return other, errKnown
		}
	}
	for _, other := range s.jobs {
		if other.State == Running {
			return job, errBusy
		}
	}
	id := make([]byte, 8)
	rand.Read(id)
	job.ID, job.State, job.StartedAt = hex.EncodeToString(id), Running, time.Now().Unix()
	if err := s.write(job); err != nil {
		return job, err
	}
	s.jobs[job.ID] = job
	s.prune()
	return job, nil
}

// keepsSnapshot is true while the job is the only proof that a snapshot belongs to the app.
func (job Job) keepsSnapshot() bool {
	return job.Type == "update" && job.Snapshot != "" && !job.SnapshotDeleted
}

func (s *Store) prune() {
	jobs := s.sorted()
	for _, job := range jobs[min(len(jobs), keepJobs):] {
		if job.State == Running || job.keepsSnapshot() {
			continue
		}
		delete(s.jobs, job.ID)
		os.Remove(filepath.Join(s.dir, job.ID+".json"))
		os.Remove(s.logPath(job.ID))
	}
}

func (s *Store) Update(id string, change func(*Job)) Job {
	s.mu.Lock()
	defer s.mu.Unlock()
	job := s.jobs[id]
	change(&job)
	s.jobs[id] = job
	if err := s.write(job); err != nil {
		log.Printf("Auftrag %s nicht gespeichert: %v", id, err)
	}
	return job
}

func (s *Store) Get(id string) (Job, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	job, ok := s.jobs[id]
	return job, ok
}

// List returns all jobs, newest first.
func (s *Store) List() []Job {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.sorted()
}

func (s *Store) sorted() []Job {
	jobs := make([]Job, 0, len(s.jobs))
	for _, job := range s.jobs {
		jobs = append(jobs, job)
	}
	slices.SortFunc(jobs, func(a, b Job) int {
		if a.StartedAt != b.StartedAt {
			return int(b.StartedAt - a.StartedAt)
		}
		return strings.Compare(b.ID, a.ID)
	})
	return jobs
}

func (s *Store) logPath(id string) string { return filepath.Join(s.dir, id+".log") }

type LogChunk struct {
	Text string `json:"text"`
	Next int64  `json:"next"`
	// Running is false once nothing more will be added after this chunk.
	Running bool `json:"running"`
}

func (s *Store) ReadLog(id string, from int64) (LogChunk, error) {
	job, _ := s.Get(id) // before reading, so that the last lines cannot be missed
	chunk := LogChunk{Next: from, Running: job.State == Running}
	file, err := os.Open(s.logPath(id))
	if errors.Is(err, os.ErrNotExist) {
		return chunk, nil
	}
	if err != nil {
		return chunk, err
	}
	defer file.Close()
	raw := make([]byte, maxLogChunk)
	n, err := file.ReadAt(raw, from)
	if err != nil && !errors.Is(err, io.EOF) {
		return chunk, err
	}
	raw = raw[:n]
	// Only whole lines, so that no character is cut in half.
	raw = raw[:strings.LastIndexByte(string(raw), '\n')+1]
	chunk.Text, chunk.Next = string(raw), from+int64(len(raw))
	chunk.Running = chunk.Running || n == maxLogChunk
	return chunk, nil
}

var escapes = regexp.MustCompile(`\x1b(\[[0-9;?]*[ -/]*[@-~]|\][^\x07]*(\x07|\x1b\\)|[@-Z\\-_])`)

// LogWriter turns the output of a terminal program into plain lines.
type LogWriter struct {
	mu      sync.Mutex
	file    *os.File
	pending []byte
	size    int
	last    string // last line that says something, used to explain a failure
	blank   bool
}

func (s *Store) OpenLog(id string) (*LogWriter, error) {
	file, err := os.OpenFile(s.logPath(id), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
	return &LogWriter{file: file, blank: true}, err
}

func (w *LogWriter) Write(data []byte) (int, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	for _, b := range data {
		if b == '\n' || b == '\r' || len(w.pending) >= 4096 {
			w.flush()
		}
		if b != '\n' && b != '\r' {
			w.pending = append(w.pending, b)
		}
	}
	return len(data), nil
}

// cleanLine removes colours, control characters and broken text.
func cleanLine(raw string) string {
	line := escapes.ReplaceAllString(strings.ToValidUTF8(raw, "?"), "")
	return strings.TrimRight(strings.Map(func(r rune) rune {
		if r < ' ' && r != '\t' || r == 0x7f {
			return -1
		}
		return r
	}, line), " \t")
}

func (w *LogWriter) flush() {
	line := cleanLine(string(w.pending))
	w.pending = w.pending[:0]
	if line == "" && w.blank {
		return
	}
	w.blank = line == ""
	if line != "" {
		w.last = strings.TrimSpace(line)
	}
	if w.size > maxLogBytes {
		return
	}
	w.size += len(line) + 1
	if w.size > maxLogBytes {
		line = "Das Protokoll ist zu lang. Der Rest fehlt."
	}
	io.WriteString(w.file, line+"\n")
}

func (w *LogWriter) finishLine() {
	if len(w.pending) > 0 {
		w.flush()
	}
}

// Say adds a line from the helper itself.
func (w *LogWriter) Say(text string) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.finishLine()
	last := w.last
	w.pending = append(w.pending, "== "+text...)
	w.flush()
	w.last = last
}

func (w *LogWriter) Last() string {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.finishLine()
	return w.last
}

func (w *LogWriter) Close() error {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.finishLine()
	return w.file.Close()
}
