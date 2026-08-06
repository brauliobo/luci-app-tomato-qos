# LuCI Tomato QoS

LuCI frontend for the `tomato-qos` service. It provides six pages under
`Network -> Tomato QoS`: Basic Settings, Classification, View Graphs, View
Details, Transfer Rates, and Bandwidth Limiter.

![LuCI Tomato QoS page tour](assets/tomato-qos-demo.gif)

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

## Use

The UI edits `/etc/config/tomato-qos` and calls the `tomato-qos` rpcd object
for runtime state. Configure and validate the backend before enabling shaping.
The bandwidth limiter is an exclusive mode and cannot run beside main QoS.

SQM migration is preview-first. Review the proposed mappings before confirming
an import; the import keeps the resulting Tomato configuration disabled and
creates a backup.

## License

AGPL-3.0-or-later.
