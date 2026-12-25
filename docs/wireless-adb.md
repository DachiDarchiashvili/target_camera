# Reconnect a previously paired wireless ADB device

These steps were verified on Linux with the Samsung Galaxy S24 Ultra (`SM-S928B`) on December 23, 2026. The phone already had wireless debugging enabled and had been paired with this computer.

## 1. Check existing connections and discovery

```sh
adb devices -l
adb mdns services
```

Initially, ADB listed only the emulator and returned no mDNS services. The saved pairing could still be found with:

```sh
strings ~/.android/adb_known_hosts.pb
```

## 2. Find the phone's current debugging address

When ADB's mDNS discovery is empty, use Avahi to look up the wireless debugging service:

```sh
avahi-browse -rt _adb-tls-connect._tcp
```

The service reported `adb-R5CY323XKJA-51yDJA` at `10.0.1.110:35013`. Use the IP address and port from the current discovery result, since they can change.

Check reachability and attempt the connection:

```sh
ping -c 2 -W 2 10.0.1.110
adb connect 10.0.1.110:35013
adb devices -l
```

The connection failed even though the phone was reachable. The advertised TCP port was open:

```sh
nc -vz -w 3 10.0.1.110 35013
tail -n 50 /tmp/adb.$(id -u).log
```

The ADB server log reported a TLS handshake failure. Retrying `adb connect` returned the same error.

## 3. Restart the ADB server

```sh
adb kill-server
adb start-server
adb mdns services
adb devices -l
```

Restarting the server restored mDNS discovery and automatically reconnected the phone using the existing pairing. The emulator also reappeared in the device list. If discovery succeeds but the phone has not connected automatically, run `adb connect` with the advertised address again.

## 4. Verify the wireless device

With both an emulator and a phone connected, use the phone's serial from `adb devices -l` to select it explicitly.

```sh
adb -s adb-R5CY323XKJA-51yDJA._adb-tls-connect._tcp shell getprop ro.product.model
```

Expected output for this phone:

```text
SM-S928B
```
