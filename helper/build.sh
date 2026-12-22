#!/bin/sh
# Builds the helper for Proxmox and puts all files for the hosts into dist/.
set -eu
cd "$(dirname "$0")"
mkdir -p dist
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -buildvcs=false -ldflags='-s -w' -o dist/proxmoxmanager-helper .
cp deploy/install.sh deploy/firewall.nft deploy/proxmoxmanager-helper.service dist/
echo "Fertig: helper/dist"
