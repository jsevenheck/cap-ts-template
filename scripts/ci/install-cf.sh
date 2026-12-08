#!/usr/bin/env bash
# Run as root on a Debian/Ubuntu CI runner.
set -euo pipefail

apt-get update -qq
apt-get install -y --no-install-recommends curl ca-certificates gnupg
curl -fsSL https://packages.cloudfoundry.org/debian/cli.cloudfoundry.org.key -o /tmp/cf.key
gpg --batch --yes --dearmor -o /usr/share/keyrings/cf-cli.gpg /tmp/cf.key
echo 'deb [signed-by=/usr/share/keyrings/cf-cli.gpg] https://packages.cloudfoundry.org/debian stable main' > /etc/apt/sources.list.d/cf-cli.list
apt-get update -qq
# Pinned for reproducible deploys; update deliberately (versions: apt-cache madison cf8-cli).
apt-get install -y --no-install-recommends cf8-cli=8.19.0
# Pinned + checksum-verified instead of "latest from CF-Community" (supply chain).
# To upgrade: take version and URL from https://plugins.cloudfoundry.org/list and update the sha256.
MULTIAPPS_VERSION=3.12.0
MULTIAPPS_SHA256=f989129783bb50422622ce36846db0e031f79f361b8d3141701a1fb697d3ac03
[[ "$(uname -m)" == x86_64 ]] || { echo "install-cf.sh supports x86_64 runners only" >&2; exit 1; }
curl -fsSL "https://github.com/cloudfoundry/multiapps-cli-plugin/releases/download/v${MULTIAPPS_VERSION}/multiapps-plugin.linux64" -o /tmp/multiapps-plugin
echo "${MULTIAPPS_SHA256}  /tmp/multiapps-plugin" | sha256sum -c -
cf install-plugin /tmp/multiapps-plugin -f
