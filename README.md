# LocalConnect

Private 1:1 video calls on the local network. The Host phone runs a TCP signaling server. Media uses WebRTC with **no STUN, TURN, or cloud**.

**Android only.** Both devices must share Wi-Fi or the Host’s hotspot.

## Requirements

- Node.js 22.11 or later
- JDK 17
- Android SDK (API 24+)
- [React Native environment setup](https://reactnative.dev/docs/set-up-your-environment)
- Two Android phones (or a phone and an emulator on a reachable LAN)

Enable USB debugging on physical devices. Camera and microphone are requested when a call starts.

## Setup

```sh
git clone https://github.com/Ankit628792/LocalConnect.git
cd LocalConnect
npm install
```

## Run (development)

Terminal 1 — Metro:

```sh
npm start
```

Terminal 2 — install and launch on a connected device:

```sh
npm run android
```

Second device while the first is still plugged in:

```sh
adb devices
npx react-native run-android --deviceId <serial>
```

You can also open `android/` in Android Studio and run from there.

## Test APK 
Available in Google Drive: https://drive.google.com/drive/folders/1SKDmdFeLUCiwpEDXXnqlrobdC-tDubW9?usp=sharing


## Make a call

1. Same Wi-Fi, or Host hotspot + Client joined to it.
2. Device A: **Host a call** → **Start Hosting**. Share IP, port (`8765`), and room ID.
3. Device B: **Join a call**, enter Host IP and room ID → **Connect to Host**.
4. Client: **Request Call**. Host: **Accept**. Grant camera and microphone on both sides.
5. When ICE is `CONNECTED`, video should appear.

Keep the Host screen open while the room is live. **Back to Home** stops the signaling server.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm start` | Metro bundler |
| `npm run android` | Build, install, and run (dev) |
| `npm run android:apk` | Standalone release APK |
| `npm test` | Jest |
| `npm run lint` | ESLint |

## More docs

- [Architecture and signaling flow](docs/ARCHITECTURE.md)
- [Connection handling, lifecycle, and limitations](docs/CONNECTION_AND_LIFECYCLE.md)

## Troubleshooting

| Problem | Check |
| --- | --- |
| Host cannot start | Wi-Fi or hotspot is up; an IPv4 address exists; port 8765 is free |
| Client cannot connect | Same network; use the Host LAN IP (not `127.0.0.1`); room ID matches |
| Join rejected | Room ID is the 8-character code shown on the Host |
| No video / ICE failed | Peers must reach each other over UDP. Router guest isolation and many emulator setups block this |
| Camera or mic error | Grant both permissions; no other app should hold the camera |

There is no TURN server. If local ICE candidates cannot reach the peer, the call will not connect.
