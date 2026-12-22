package main

import (
	"errors"
	"fmt"
	"net"
	"net/netip"
	"os"
	"regexp"
	"strconv"
	"strings"
)

// Config comes from the environment. The token is read from its own file, so
// that it never shows up in the environment of this or any other process.
type Config struct {
	Listen   string
	OwnVMID  int // 0 when the app does not run inside the cluster
	AppIP    netip.Addr
	Token    string
	CertFile string
	KeyFile  string
	StateDir string
}

var tokenPattern = regexp.MustCompile(`^[0-9a-f]{64}$`)

func loadConfig(getenv func(string) string) (Config, error) {
	get := func(name, fallback string) string {
		if value := strings.TrimSpace(getenv(name)); value != "" {
			return value
		}
		return fallback
	}
	config := Config{
		Listen:   get("LISTEN", ""),
		CertFile: get("CERT_FILE", "/etc/pve/local/pve-ssl.pem"),
		KeyFile:  get("KEY_FILE", "/etc/pve/local/pve-ssl.key"),
		StateDir: get("STATE_DIR", "/var/lib/proxmoxmanager-helper"),
	}

	address, err := netip.ParseAddrPort(config.Listen)
	if err != nil {
		return config, errors.New("LISTEN muss eine Adresse mit Port sein, zum Beispiel 192.168.1.11:8010")
	}
	if !isInternal(address.Addr()) {
		return config, errors.New("LISTEN muss die interne Adresse dieses Hosts sein, nicht 0.0.0.0")
	}
	if config.AppIP, err = netip.ParseAddr(get("APP_IP", "")); err != nil || !isInternal(config.AppIP) {
		return config, errors.New("APP_IP muss die interne Adresse des App-Containers sein")
	}
	// Must be answered, because a forgotten value would switch off the protection silently.
	switch own := get("OWN_VMID", ""); own {
	case "":
		return config, errors.New("OWN_VMID fehlt: die VMID des App-Containers, oder \"keine\"")
	case "keine":
	default:
		if config.OwnVMID, err = strconv.Atoi(own); err != nil || !validVMID(config.OwnVMID) {
			return config, errors.New("OWN_VMID muss eine VMID sein, oder \"keine\"")
		}
	}
	config.Token, err = readToken(get("TOKEN_FILE", "/etc/proxmoxmanager-helper/token"))
	return config, err
}

func readToken(path string) (string, error) {
	info, err := os.Stat(path)
	if err != nil {
		return "", err
	}
	if info.Mode().Perm()&0o077 != 0 {
		return "", fmt.Errorf("%s darf nur für root lesbar sein: chmod 600 %s", path, path)
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	token := strings.TrimSpace(string(raw))
	if !tokenPattern.MatchString(token) {
		// Never print the content here, it ends up in the log.
		return "", fmt.Errorf("%s muss 64 Zeichen aus 0-9 und a-f enthalten", path)
	}
	return token, nil
}

func isInternal(address netip.Addr) bool {
	address = address.Unmap()
	return address.IsPrivate() || address.IsLoopback()
}

func remoteIP(remote string) netip.Addr {
	host, _, err := net.SplitHostPort(remote)
	if err != nil {
		return netip.Addr{}
	}
	address, _ := netip.ParseAddr(host)
	return address.Unmap().WithZone("")
}
