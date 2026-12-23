package main

import (
	"context"
	"crypto/tls"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"syscall"
	"time"
)

// parseCheckURL only accepts web addresses with an internal IP. The helper
// must not become a way to send requests to anywhere else.
func parseCheckURL(raw string) (*url.URL, error) {
	address, err := url.Parse(raw)
	if err != nil || len(raw) > 500 || (address.Scheme != "http" && address.Scheme != "https") {
		return nil, errors.New("keine Webadresse")
	}
	if address.User != nil {
		return nil, errors.New("Zugangsdaten sind nicht erlaubt")
	}
	ip, err := netip.ParseAddr(address.Hostname())
	if err != nil || !ip.IsPrivate() {
		return nil, errors.New("nur interne IP-Adressen sind erlaubt")
	}
	return address, nil
}

// ownsAddress looks for the address of a URL in the output of addressScript.
func ownsAddress(output, raw string) bool {
	address, err := url.Parse(raw)
	if err != nil {
		return false
	}
	want, err := netip.ParseAddr(address.Hostname())
	if err != nil {
		return false
	}
	words := strings.Fields(output)
	for i := range len(words) - 1 {
		if words[i] != "inet" && words[i] != "inet6" {
			continue
		}
		ip, _, _ := strings.Cut(words[i+1], "/")
		if own, err := netip.ParseAddr(ip); err == nil && own == want {
			return true
		}
	}
	return false
}

// steadyAnswers is how often a service has to answer in a row. One that starts
// and crashes a moment later does not count as working.
const steadyAnswers = 5

func checkClient() *http.Client {
	return &http.Client{
		Timeout:       5 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		Transport: &http.Transport{
			DisableKeepAlives: true,
			Proxy:             nil,
			// Shorter than the timeout above, so that "nobody there" and "too slow" can be told apart.
			DialContext: (&net.Dialer{Timeout: 3 * time.Second}).DialContext,
		},
	}
}

// waitForService asks until the service answers steadily or the time is over.
func waitForService(ctx context.Context, address string, limit, every time.Duration) (string, error) {
	client := checkClient()
	streak := 0
	deadline := time.Now().Add(limit)
	for {
		answer, err := askService(ctx, client, address)
		if err == nil {
			if streak++; streak >= steadyAnswers {
				return answer, nil
			}
		} else {
			streak = 0
		}
		if err != nil && time.Now().After(deadline) {
			return "", err
		}
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case <-time.After(every):
		}
	}
}

// clearlyDown is true if somebody was reached, but not a working service. If the
// container cannot be reached at all, the network may be to blame.
func clearlyDown(err error) bool {
	var op *net.OpError
	if errors.As(err, &op) && op.Op == "dial" {
		return errors.Is(err, syscall.ECONNREFUSED)
	}
	return err != nil
}

func askService(ctx context.Context, client *http.Client, address string) (string, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return "", err
	}
	response, err := client.Do(request)
	var certificate *tls.CertificateVerificationError
	if errors.As(err, &certificate) {
		// Most services at home sign their own certificate. The check stays on, so no
		// request was sent. But the service did answer, which is the question here.
		return "Der Dienst antwortet, sein Zertifikat ist selbst signiert", nil
	}
	if err != nil {
		return "", err
	}
	response.Body.Close()
	if response.StatusCode >= 500 {
		return "", fmt.Errorf("%s antwortet mit %s", address, response.Status)
	}
	return "Der Dienst antwortet mit " + response.Status, nil
}
