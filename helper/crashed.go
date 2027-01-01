package main

import (
	"context"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

const (
	// One look before the update could miss a service that keeps crashing and is just
	// starting again. It would then be blamed on the update.
	looksBefore = 3
	looksAfter  = 5
	// maxCrashed is how many names a message holds. A container decides what it prints.
	maxCrashed = 10
)

var unitName = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9@:._\\-]{0,120}$`)

// parseCrashed reads the first word of every line, which is the name of the service.
func parseCrashed(output string) []string {
	var names []string
	for line := range strings.Lines(output) {
		fields := strings.Fields(line)
		if len(fields) > 0 && unitName.MatchString(fields[0]) && !slices.Contains(names, fields[0]) {
			names = append(names, fields[0])
		}
	}
	return names
}

// crashes looks several times which services of a container have crashed and counts
// how often each one was seen. It fails if most of the looks did.
func (j *Jobs) crashes(ctx context.Context, vmid, looks int) (map[string]int, error) {
	seen := map[string]int{}
	failed := 0
	for look := range looks {
		if look > 0 {
			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(j.verifyEvery):
			}
		}
		out, err := j.host.run.Output(ctx, "pct", "exec", strconv.Itoa(vmid), "--", "sh", "-c", crashedScript)
		if err != nil {
			if failed++; failed > looks/2 {
				return nil, err
			}
			continue
		}
		for _, name := range parseCrashed(out) {
			seen[name]++
		}
	}
	return seen, nil
}

// noNewCrash is the second check after an update: the address may still answer while
// another service in the container has crashed. Those that were down before do not
// count, and neither does one that only needed a second try to start.
// before is nil if nobody knows how it was.
func (j *Jobs) noNewCrash(ctx context.Context, job Job, before map[string]int, log *LogWriter) error {
	var after map[string]int
	var err error
	if before != nil {
		after, err = j.crashes(ctx, job.VMID, looksAfter)
	}
	if before == nil || err != nil {
		log.Say("Ob Dienste im Container abgestürzt sind, ließ sich nicht prüfen")
		return nil
	}
	var crashed []string
	for name, count := range after {
		if before[name] == 0 && count > looksAfter/2 {
			crashed = append(crashed, name)
		}
	}
	if len(crashed) == 0 {
		log.Say("Kein Dienst im Container ist durch das Update abgestürzt")
		return nil
	}
	slices.Sort(crashed)
	names := strings.Join(crashed[:min(len(crashed), maxCrashed)], ", ")
	log.Say("Seit dem Update abgestürzt: " + names)
	j.store.Update(job.ID, func(job *Job) { job.Verified = "failed" })
	return fail("service_crashed", "%s", names)
}
