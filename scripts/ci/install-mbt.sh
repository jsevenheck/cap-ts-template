#!/usr/bin/env bash
# Installs the latest MTA Build Tool 1.x from SAP's GitHub release and verifies it
# against that release's checksums.txt. Replaces `npm install -g mbt`, whose install
# script downloads the binary without any check. Run as root (GitHub: via sudo).
set -euo pipefail

[[ "$(uname -m)" == x86_64 ]] || { echo "install-mbt.sh supports x86_64 runners only" >&2; exit 1; }
# npm registry instead of the GitHub API: no rate limit for shared CI runners.
version=$(npm view 'mbt@^1' version --json | node -p 'const v = JSON.parse(require("fs").readFileSync(0, "utf8")); [].concat(v).pop()')
file="cloud-mta-build-tool_${version}_Linux_amd64.tar.gz"
base="https://github.com/SAP/cloud-mta-build-tool/releases/download/v${version}"

cd "$(mktemp -d)"
curl -fsSL "$base/$file" -o "$file"
curl -fsSL "$base/checksums.txt" | grep " ${file}\$" | sha256sum -c -
tar -xzf "$file" -C /usr/local/bin mbt
mbt --version
