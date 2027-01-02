#!/bin/sh
# Builds the packages of a release into dist/. Needs Node.js, Go, curl and tar.
# Usage: deploy/build-release.sh 1.2.3, or 1.2.3-beta.1
set -eu
VERSION=${1#v}
printf '%s' "$VERSION" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+(-beta\.[1-9][0-9]*)?$' || { echo "Aufruf: deploy/build-release.sh 1.2.3" >&2; exit 1; }
# The version of Node.js that runs in the container
NODE=v24.24.0
cd "$(dirname "$0")/.."
OUT=$PWD/dist
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
sum() { if command -v sha256sum > /dev/null; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }

[ -s deploy/container/release-key.txt ] || { echo "Es fehlt der öffentliche Schlüssel, siehe deploy/sign.mjs" >&2; exit 1; }
rm -rf "$OUT"
mkdir -p "$OUT" "$WORK/proxmoxmanager/node/bin"
# The name makes the result the same on every computer, see deploy/sign.mjs.
(cd app && RELEASE_VERSION=$VERSION npm run build)
./helper/build.sh

file=node-$NODE-linux-x64.tar.gz
curl -fsSL -o "$WORK/$file" "https://nodejs.org/dist/$NODE/$file"
curl -fsSL "https://nodejs.org/dist/$NODE/SHASUMS256.txt" | grep " $file\$" > "$WORK/node.sum"
(cd "$WORK" && sum -c node.sum)
tar -xzf "$WORK/$file" -C "$WORK/proxmoxmanager/node" --strip-components=1 "node-$NODE-linux-x64/bin/node" "node-$NODE-linux-x64/LICENSE"

cp -R app/build app/src app/scripts app/server.js app/package.json "$WORK/proxmoxmanager/"
cp -R deploy/container "$WORK/proxmoxmanager/container"
cp LICENSE "$WORK/proxmoxmanager/"
cp LICENSE helper/dist/
printf '%s\n' "$VERSION" > "$WORK/proxmoxmanager/VERSION"
# Where the app looks for new versions
printf '%s\n' "${GITHUB_REPOSITORY:-rickifritti/undryx-server}" > "$WORK/proxmoxmanager/REPO"
sum helper/dist/proxmoxmanager-helper | cut -d' ' -f1 > "$WORK/proxmoxmanager/helper.sha256"

chmod -R u=rwX,go=rX "$WORK/proxmoxmanager"

# No files with extra attributes of macOS
export COPYFILE_DISABLE=1
tar -czf "$OUT/proxmoxmanager-linux-amd64.tar.gz" -C "$WORK" proxmoxmanager
# Without a token: every host group makes its own.
tar -czf "$OUT/proxmoxmanager-helper.tar.gz" -C helper/dist proxmoxmanager-helper install.sh firewall.nft proxmoxmanager-helper.service LICENSE
cp deploy/install.sh "$OUT/"
# Lets the app tell before an update whether the helpers need one too
cp "$WORK/proxmoxmanager/helper.sha256" "$OUT/helper.sha256"
# The list of everything it is made of
node deploy/sbom.mjs "$VERSION" "$NODE" > "$OUT/proxmoxmanager-sbom.cdx.json"
(cd "$OUT" && for name in proxmoxmanager-linux-amd64.tar.gz proxmoxmanager-helper.tar.gz; do sum "$name" > "$name.sha256"; done)
echo "Fertig: dist/ für Version $VERSION"
