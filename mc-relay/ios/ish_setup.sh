#!/bin/sh
# mc-relay on-device setup for iSH (Alpine Linux on iPhone). Not tested on a real device.
set -e

apk update
apk add nodejs npm git

echo "node $(node -v)"
NODE_MAJOR=$(node -v | sed 's/^v//; s/\..*//')
if [ "$NODE_MAJOR" -lt 14 ]; then
  echo "STOP: Node >= 14 is required, this Alpine provides $(node -v). Send this output back."
  exit 1
fi
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "NOTE: Node $NODE_MAJOR is below the library's official minimum (18); offline mode is tested, Xbox login is not."
fi

cd "$(dirname "$0")/.."
npm install
npm test

echo
echo "OK. Start: node src/index.js --dest <server[:port]> --version <x.y.z>"
echo "Keep iSH alive in the background: cat /dev/location > /dev/null &"
