#!/bin/sh
# Creates a small private CA and a certificate for the IP address of the app.
# Usage: scripts/make-cert.sh 192.168.1.50 [output directory]
set -eu
umask 077

ip="${1:-}"
out="${2:-certs}"
if ! printf '%s' "$ip" | grep -Eq '^([0-9]{1,3}\.){3}[0-9]{1,3}$'; then
	echo "Aufruf: scripts/make-cert.sh 192.168.1.50 [Zielordner]" >&2
	exit 1
fi
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

cat > "$tmp/ca.cnf" <<CNF
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no
[dn]
CN = ProxmoxManager CA
[ext]
basicConstraints = critical, CA:TRUE, pathlen:0
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
# This CA is only good for addresses at home, never for a name on the internet.
nameConstraints = critical, @names
[names]
permitted;DNS.1 = proxmoxmanager.internal
permitted;IP.1 = 10.0.0.0/255.0.0.0
permitted;IP.2 = 172.16.0.0/255.240.0.0
permitted;IP.3 = 192.168.0.0/255.255.0.0
permitted;IP.4 = 127.0.0.0/255.0.0.0
CNF
cat > "$tmp/app.cnf" <<CNF
[req]
distinguished_name = dn
prompt = no
[dn]
# No CN: OpenSSL would check it like a DNS name and refuse it because of nameConstraints.
O = ProxmoxManager
[ext]
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature
extendedKeyUsage = serverAuth
subjectAltName = IP:$ip, IP:127.0.0.1
authorityKeyIdentifier = keyid
CNF

if [ -f "$out/ca.key" ] && [ -f "$out/ca.crt" ]; then
	echo "Vorhandene CA in $out wird weiter benutzt."
else
	openssl ecparam -name prime256v1 -genkey -noout -out "$out/ca.key"
	openssl req -x509 -new -key "$out/ca.key" -sha256 -days 3650 -config "$tmp/ca.cnf" -out "$out/ca.crt"
fi
openssl ecparam -name prime256v1 -genkey -noout -out "$out/app.key"
openssl req -new -key "$out/app.key" -config "$tmp/app.cnf" -out "$tmp/app.csr"
# Apple devices accept at most 825 days.
openssl x509 -req -in "$tmp/app.csr" -CA "$out/ca.crt" -CAkey "$out/ca.key" \
	-set_serial "0x$(openssl rand -hex 16)" -sha256 -days 820 \
	-extfile "$tmp/app.cnf" -extensions ext -out "$out/app.crt" 2>/dev/null

echo "Fertig. In $out liegen:"
echo "  ca.crt            auf Mac und iPhone als vertrauenswürdig einrichten"
echo "  app.crt, app.key  gehören auf den App-Container"
echo "  ca.key            bleibt hier, nie weitergeben"
