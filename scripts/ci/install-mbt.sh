#!/usr/bin/env bash
# Installs the MTA Build Tool from SAP's GitHub release, verified by sha256.
# Replaces `npm install -g mbt`, whose install script downloads the binary unverified.
# To upgrade: take version and sha256 from the release's checksums.txt
# (https://github.com/SAP/cloud-mta-build-tool/releases).
# Run as root (GitHub: via sudo).
set -euo pipefail

MBT_VERSION=1.2.53
MBT_SHA256=4c1a4ed738c4962d488dfad5d7188f8f49059b5dfb64559462a397810f4c67ed
[[ "$(uname -m)" == x86_64 ]] || { echo "install-mbt.sh supports x86_64 runners only" >&2; exit 1; }

archive=/tmp/mbt.tar.gz
curl -fsSL "https://github.com/SAP/cloud-mta-build-tool/releases/download/v${MBT_VERSION}/cloud-mta-build-tool_${MBT_VERSION}_Linux_amd64.tar.gz" -o "$archive"
echo "${MBT_SHA256}  ${archive}" | sha256sum -c -
tar -xzf "$archive" -C /usr/local/bin mbt
mbt --version
