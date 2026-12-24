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

// Output returns what a short command prints. The error carries its own message.
func (r Runner) Output(ctx context.Context, name string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, time.Minute)
	defer cancel()
	cmd, err := r.command(ctx, name, args)
	if err != nil {
		return "", err
	}
	var stdout, stderr bytes.Buffer
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	if err := cmd.Run(); err != nil {
		detail := strings.TrimSpace(stderr.String())
		if detail == "" {
			detail = err.Error()
		}
		return stdout.String(), &CommandError{Name: name, Code: exitCode(err), Detail: detail}
	}
	return stdout.String(), nil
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
