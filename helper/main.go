// proxmoxmanager-helper runs on every Proxmox host and carries out updates of
// containers for the ProxmoxManager app. It accepts fixed job types only.
package main

import (
	"context"
	"crypto/tls"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

func main() {
	log.SetFlags(0) // journald adds the time
	if err := serve(); err != nil {
		log.Fatal(err)
	}
}

func serve() error {
	config, err := loadConfig(os.Getenv)
	if err != nil {
		return err
	}
	store, err := openStore(config.StateDir)
	if err != nil {
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	api := newAPI(ctx, config, store, hostRunner())
	api.jobs.findSnapshots(ctx)
	server := &http.Server{
		Addr:              config.Listen,
		Handler:           api.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		IdleTimeout:       2 * time.Minute,
		TLSConfig: &tls.Config{
			MinVersion: tls.VersionTLS12,
			// Read again for every connection, because Proxmox renews it by itself.
			GetCertificate: func(*tls.ClientHelloInfo) (*tls.Certificate, error) {
				certificate, err := tls.LoadX509KeyPair(config.CertFile, config.KeyFile)
				return &certificate, err
			},
		},
	}
	if _, err := server.TLSConfig.GetCertificate(nil); err != nil {
		return err
	}
	go func() {
		<-ctx.Done()
		limit, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		server.Shutdown(limit)
	}()
	ownBuild()
	log.Printf("Update Agent %s wartet auf %s, nur für %s", version, config.Listen, config.AppIP)
	if err := server.ListenAndServeTLS("", ""); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	api.running.Wait()
	return nil
}

func newAPI(ctx context.Context, config Config, store *Store, run Runner) *API {
	api := &API{
		token: config.Token, appIP: config.AppIP, background: ctx,
		inspections: map[int]inspected{}, systems: map[int]SystemInfo{},
		jobs: &Jobs{
			store: store, host: Host{run: run}, ownVMID: config.OwnVMID,
			updateLimit: 65 * time.Minute, verifyLimit: 5 * time.Minute, verifyEvery: 3 * time.Second,
		},
	}
	api.jobs.onFinish = api.forget
	return api
}
