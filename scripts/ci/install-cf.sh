#!/usr/bin/env bash
# Run as root on a Debian/Ubuntu CI runner.
set -euo pipefail

apt-get update -qq
apt-get install -y --no-install-recommends curl ca-certificates gnupg
curl -fsSL https://packages.cloudfoundry.org/debian/cli.cloudfoundry.org.key -o /tmp/cf.key
gpg --batch --yes --dearmor -o /usr/share/keyrings/cf-cli.gpg /tmp/cf.key
echo 'deb [signed-by=/usr/share/keyrings/cf-cli.gpg] https://packages.cloudfoundry.org/debian stable main' > /etc/apt/sources.list.d/cf-cli.list
apt-get update -qq
apt-get install -y --no-install-recommends cf8-cli
cf install-plugin -r CF-Community multiapps -f
