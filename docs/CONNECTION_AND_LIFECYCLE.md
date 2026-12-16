# Connection handling, lifecycle, and limitations

## Connection handling

### Host

`startHost()` stops any existing session, binds `ServerSocket` on port **8765**, generates an 8-character room ID, and advertises a LAN IPv4 address. Interface preference is `wlan*` → `ap*` → `eth*` → other.

The accept loop allows **one active Client**. A second TCP connect is closed immediately while the first socket is still open.

On accept, the Host emits `client_connected` to JS and writes `host_ready`. A `join` with the correct room ID emits `client_joined` and writes `join_accepted`. A wrong room ID writes `join_rejected` and closes that socket.

All other JSON lines become `signaling_message` events. Sends fail (return `false`) if no Client writer exists.

### Client

`connectToHost(host, port, roomId)` stops any existing session, then connects on a background thread with a **10s** TCP timeout and `tcpNoDelay`. The JS promise resolves as soon as the connect **call** is scheduled, not when the socket is up. UI must wait for `connected` / `joined` / `connection_error`.

After connect, the Client emits `connected` and sends `join`. `join_accepted` becomes `joined`. `join_rejected` or a read/connect failure ends the socket and emits `disconnected` (and `connection_error` on exceptions).

The Client UI hardcodes port `8765`.

### ICE candidates

`WebRTCManager` queues remote ICE until `setRemoteDescription` succeeds, then flushes. Local candidates are emitted to JS and copied onto the TCP channel. There are **no STUN or TURN servers**, so only host (and similar local) candidates are used.

### Concurrency

Socket writes are synchronized. Signaling and WebRTC share one `LocalConnectModule` instance. Starting Host or Client, or calling `stopConnection()`, clears the other role and closes WebRTC.

## Lifecycle

```text
idle
  Host: startHost → waiting for Client
  Client: connectToHost → connected → joined
    → call_request
        Host ringing (incomingCall)
          reject → idle in room
          accept → prepareWebRTC (Host) → call_response
            → prepareWebRTC + createOffer (Client)
            → answer (Host)
            → ICE CONNECTED
            → in call (mute / camera / switch / end)
          end or peer call_ended → closeWebRTC, TCP may remain
    Client disconnect / Host stop / leave screen → stopConnection
```

**Prepare:** `CallService.prepareWebRTC()` requires camera and microphone, then initializes the factory, peer connection, and local tracks (front camera if present).

**In call:** tracks stay attached until `closeWebRTC()`. Mute and camera-off toggle `MediaStreamTrack.setEnabled`. Switch camera uses `CameraVideoCapturer.switchCamera`.

**End call:** send `call_ended`, then `closeCall()`. That clears renderers, disposes the peer connection, stops capture, and releases the factory and EGL context. The Host server keeps listening unless `stopConnection()` runs.

**Tear down TCP:** `stopConnection()` / leaving Host or Client (`useEffect` cleanup) closes the server or client socket **and** WebRTC. Host `client_disconnected` also runs `closeCall()`. Client `disconnected` resets UI; it does not always call `closeCall()` (disconnect button does).

**Renderer views:** `LocalConnectVideoView` attaches on `streamType` and detaches when the view is dropped, so unmounting the in-call UI does not leak Surface bindings.

## Known limitations

- **Android only.** `NativeBridge` throws on iOS or if the native module is missing.
- **1:1 only.** A second Client is dropped while one is connected. No rooms with more than two peers.
- **LAN / hotspot only.** Empty ICE config; no NAT traversal, no internet calling.
- **Signaling is cleartext TCP.** No TLS, no authentication beyond matching an 8-character room ID. Anyone who can reach port 8765 and guess or see the ID can join.
- **No reconnect.** Dropped sockets do not retry. ICE `FAILED` / `DISCONNECTED` only updates status.
- **Connect promise is not the socket.** Client JS can show “Connecting…” until native events arrive; errors are event-driven.
- **Fixed port.** Host always uses 8765; Client UI cannot choose another port.
- **Host must stay on the Host screen.** Navigating home stops the server.
- **Guest Wi-Fi isolation** and many emulator network setups block peer UDP even when TCP signaling works.
- **Local capture is 640×480@30.** No bitrate or resolution controls.
- **Permissions are requested at accept/offer time**, not at app launch.
- **Duplicate signaling helpers.** `src/services/SignalingMessages.ts` is unused; screens parse via `NativeEventParser`.
- **Debug-oriented release signing** in `android/app/build.gradle` (debug keystore for release). Use `npm run android:apk` for sideload testing; not store-ready.
