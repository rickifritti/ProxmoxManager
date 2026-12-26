package main

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os/exec"
	"path/filepath"
	"strings"
	"sync/atomic"
	"syscall"
	"time"
)

// Runner starts one of the few programs below with a list of arguments.
// There is no shell on the host in between.
type Runner struct {
	paths map[string]string
}

func hostRunner() Runner {
	return Runner{map[string]string{
		"pct":    "/usr/sbin/pct",
		"pvesm":  "/usr/sbin/pvesm",
		"lvs":    "/usr/sbin/lvs",
		"vzdump": "/usr/bin/vzdump",
		// Only to look for packages that wait on the host
		"apt-get":    "/usr/bin/apt-get",
		"apt-cache":  "/usr/bin/apt-cache",
		"dpkg-query": "/usr/bin/dpkg-query",
	}}
}

func (r Runner) command(ctx context.Context, name string, args []string) (*exec.Cmd, error) {
	path, ok := r.paths[name]
	if !ok || !filepath.IsAbs(path) {
		return nil, fmt.Errorf("Programm %q ist nicht erlaubt", name)
	}
	cmd := exec.CommandContext(ctx, path, args...)
	// `pct exec` hands this environment on to the container, so it holds nothing else.
	cmd.Env = []string{
		"PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
		"HOME=/root", "USER=root", "LC_ALL=C.UTF-8", "TERM=dumb",
	}
	cmd.Dir = "/"
	// Its own process group, so that a timeout ends the children as well.
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error { return syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM) }
	cmd.WaitDelay = 15 * time.Second
	return cmd, nil
}

const (
	// maxOutput is far more than any of these commands has to say. A container decides
	// itself what it prints, and all of it is kept in memory.
	maxOutput = 16 << 20
	maxErrors = 64 << 10
)

// limited keeps the first bytes and calls full as soon as there are more.
// The buffer is not embedded: its ReadFrom would be used instead of Write, without a limit.
type limited struct {
	kept  bytes.Buffer
	limit int
	full  func()
}

func (l *limited) Write(data []byte) (int, error) {
	room := l.limit - l.kept.Len()
	if len(data) > room {
		l.full()
	}
	l.kept.Write(data[:min(len(data), room)])
	return len(data), nil
}

// Output returns what a short command prints. The error carries its own message.
// A command that prints more than maxOutput is stopped, and nothing of it is used.
func (r Runner) Output(ctx context.Context, name string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, time.Minute)
	defer cancel()
	cmd, err := r.command(ctx, name, args)
	if err != nil {
		return "", err
	}
	var tooMuch atomic.Bool
	stdout := limited{limit: maxOutput, full: func() { tooMuch.Store(true); cancel() }}
	stderr := limited{limit: maxErrors, full: func() {}}
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	err = cmd.Run()
	if tooMuch.Load() {
		return "", &CommandError{Name: name, Code: -1, Detail: "Zu viele Daten, abgebrochen"}
	}
	if err != nil {
		detail := strings.TrimSpace(strings.ToValidUTF8(stderr.kept.String(), ""))
		if detail == "" {
			detail = err.Error()
		}
		return stdout.kept.String(), &CommandError{Name: name, Code: exitCode(err), Detail: detail}
	}
	return stdout.kept.String(), nil
}

// Stream writes everything a long command prints to out and returns its exit code.
func (r Runner) Stream(ctx context.Context, out io.Writer, name string, args ...string) (int, error) {
	cmd, err := r.command(ctx, name, args)
	if err != nil {
		return -1, err
	}
	cmd.Stdout, cmd.Stderr = out, out
	err = cmd.Run()
	if ctx.Err() != nil {
		return -1, ctx.Err()
	}
	if code := exitCode(err); err == nil || code >= 0 {
		return code, nil
	}
	return -1, err
}

type CommandError struct {
	Name   string
	Code   int
	Detail string
}

func (e *CommandError) Error() string { return e.Name + ": " + e.Detail }

func exitCode(err error) int {
	if err == nil {
		return 0
	}
	var exit *exec.ExitError
	if errors.As(err, &exit) {
		return exit.ExitCode()
	}
	return -1
}
