# LuCI Tomato QoS

LuCI frontend for the `tomato-qos` service. It provides six pages under
`Network -> Tomato QoS`: Basic Settings, Classification, View Graphs, View
Details, Transfer Rates, and Bandwidth Limiter.

![Animated LuCI tour](assets/tomato-qos-demo.gif)

The preview is rendered with Remotion from `demo/src/index.jsx`.

## Install

Add the package feed for the router architecture:

```sh
ARCH=x86_64
echo "https://openwrt.brauliobo.org/tomato-qos/packages/${ARCH}/packages.adb" \
  > /etc/apk/repositories.d/tomato-qos.list
apk --allow-untrusted update
apk --allow-untrusted add --upgrade tomato-qos luci-app-tomato-qos
```

Use the matching OpenWrt APK architecture in place of `x86_64`. Omit
`--allow-untrusted` when the repository index is signed and its public key is
installed. The backend package is required by the LuCI package.

For local APKs:

```sh
apk --allow-untrusted add --upgrade \
  /tmp/tomato-qos-<version>.apk \
  /tmp/luci-app-tomato-qos-<version>.apk
```

## Use

The UI edits `/etc/config/tomato-qos` and calls the `tomato-qos` rpcd object
for runtime state. Configure and validate the backend before enabling shaping.
The bandwidth limiter is an exclusive mode and cannot run beside main QoS.

SQM migration is preview-first. Review the proposed mappings before confirming
an import; the import keeps the resulting Tomato configuration disabled and
creates a backup.

## Build And Test

In an OpenWrt buildroot, stage this directory through the LuCI feed:

```sh
cp -a luci-app-tomato-qos feeds/luci/applications/
./scripts/feeds update luci
./scripts/feeds install luci
make package/feeds/luci/luci-app-tomato-qos/compile V=s
```

Run static tests:

```sh
node tests/acl-security.test.js
node tests/view-contract.test.js
```

Run browser smoke coverage against a router where both packages are installed:

```sh
npm install --no-save @playwright/test@1.59.1
npx playwright install chromium
env LUCI_URL=http://<router> LUCI_USER=root LUCI_PASS='<password>' \
  npx playwright test --config tests/e2e/playwright.config.js --browser=chromium
```

Regenerate the animated preview:

```sh
cd demo
npm install
npm run render
ffmpeg -y -i /tmp/tomato-qos-demo.mp4 \
  -vf 'fps=8,scale=960:-1:flags=lanczos' -loop 0 ../assets/tomato-qos-demo.gif
```

## License

AGPL-3.0-or-later.
