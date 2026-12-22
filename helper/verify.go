package main

import (
	"context"
	"crypto/tls"
	"errors"
	"fmt"
	"net/http"
	"net/netip"
	"net/url"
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

// waitForService asks until the service answers or the time is over.
func waitForService(ctx context.Context, address string, limit, every time.Duration) (string, error) {
	client := &http.Client{
		Timeout:       5 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		Transport:     &http.Transport{DisableKeepAlives: true, Proxy: nil},
	}
	deadline := time.Now().Add(limit)
	for {
		answer, err := askService(ctx, client, address)
		if err == nil {
			return answer, nil
		}
		if time.Now().After(deadline) {
			return "", err
		}
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case <-time.After(every):
		}
	}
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
