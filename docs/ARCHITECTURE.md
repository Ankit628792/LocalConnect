# Architecture

LocalConnect splits **signaling** (who is in the room, SDP, ICE) from **media** (camera and microphone). JavaScript owns call UX and message order. Native Android owns sockets and WebRTC.

```mermaid
flowchart TB
  subgraph js [JavaScript]
    App[App.tsx]
    HostUI[HostScreen]
    ClientUI[ClientScreen]
    Call[CallService]
    BridgeJS[NativeBridge]
    App --> HostUI
    App --> ClientUI
    HostUI --> Call
    ClientUI --> Call
    HostUI --> BridgeJS
    ClientUI --> BridgeJS
    Call --> BridgeJS
  end

  subgraph native [Android]
    Module[LocalConnectModule]
    Server[LocalSignalingServer]
    Client[LocalSignalingClient]
    RTC[WebRTCManager]
    Views[LocalConnectVideoView]
    BridgeJS --> Module
    Module --> Server
    Module --> Client
    Module --> RTC
    RTC --> Views
  end

  Server <-->|TCP port 8765 newline JSON| Client
  RTC <-->|RTP audio and video| PeerRTC[Peer WebRTC]
```

## Layers

**UI** (`HostScreen`, `ClientScreen`) listens for `LocalConnectEvent`, updates status, and sends signaling JSON through `NativeBridge.sendMessage`.

**CallService** requests camera/mic permissions, then `initializeWebRTC` → `createPeerConnection` → `startLocalMedia`. `closeCall` only tears down WebRTC, not the TCP session.

**LocalConnectModule** is a single native module. It holds at most one signaling role (`host` or `client`) and one `WebRTCManager`. Events from sockets and WebRTC are forwarded as `{ type, data }` where `data` is the original JSON object serialized to a string.

**Signaling** is a TCP server on the Host (`LocalSignalingServer`, default port **8765**). The Client (`LocalSignalingClient`) opens one socket, waits for `host_ready`, then sends `join`. After join, all other JSON lines are opaque signaling payloads.

**WebRTC** uses `io.github.webrtc-sdk:android` with an **empty ICE server list** (host candidates only). Local tracks are 640×480 at 30 fps. Remote video is attached when `onTrack` delivers a `VideoTrack`. Views bind through `WebRTCVideoRegistry` using `streamType` `local` or `remote`.

## Signaling flow

Room join happens before any WebRTC. The Host answers the call; the Client is the SDP offerer.

```mermaid
sequenceDiagram
  participant H as Host JS
  participant HS as Signaling server
  participant CS as Signaling client
  participant C as Client JS
  participant HW as Host WebRTC
  participant CW as Client WebRTC

  H->>HS: startHost()
  Note over HS: bind 8765, room ID, LAN IPv4
  C->>CS: connectToHost(ip, 8765, roomId)
  CS->>HS: TCP connect
  HS-->>CS: host_ready
  CS->>HS: join roomId
  alt room matches
    HS-->>CS: join_accepted
    HS-->>H: client_joined
    CS-->>C: joined
  else mismatch
    HS-->>CS: join_rejected
    HS->>HS: close socket
  end

  C->>HS: call_request
  H->>H: user Accept
  H->>HW: prepareWebRTC()
  H->>CS: call_response accepted true
  C->>CW: prepareWebRTC()
  C->>CW: createOffer()
  CW-->>C: offer_created
  C->>HS: offer SDP
  H->>HW: setRemoteDescription offer
  HW-->>H: remote_description_set
  H->>HW: createAnswer()
  HW-->>H: answer_created
  H->>CS: answer SDP
  C->>CW: setRemoteDescription answer

  par trickle ICE
    HW-->>H: ice_candidate
    H->>CS: ice_candidate
    C->>CW: addIceCandidate
  and
    CW-->>C: ice_candidate
    C->>HS: ice_candidate
    H->>HW: addIceCandidate
  end

  HW-->>H: ice_connection_state CONNECTED
  CW-->>C: ice_connection_state CONNECTED
```

Reject path: Host sends `{ "type": "call_response", "accepted": false }`. Client does not start WebRTC.

Hangup path: either side sends `{ "type": "call_ended" }` and calls `closeWebRTC()`. The TCP room can stay open for another request.

## Wire format

Each signaling frame is one UTF-8 JSON object followed by a newline.

Control messages handled by the server/client sockets:

| type | Direction | Meaning |
| --- | --- | --- |
| `host_ready` | Host → Client | Server accepted the TCP connection |
| `join` | Client → Host | `{ roomId }` |
| `join_accepted` / `join_rejected` | Host → Client | Room check |

Application messages forwarded to JS as `signaling_message`:

| type | Payload |
| --- | --- |
| `call_request` | none |
| `call_response` | `accepted: boolean` |
| `offer` / `answer` | `sdp` |
| `ice_candidate` | `sdp`, `sdpMid`, `sdpMLineIndex` |
| `call_ended` | none |

Native WebRTC events (not sent over TCP) include `offer_created`, `answer_created`, `ice_candidate`, `ice_connection_state`, `remote_video_track_received`, and `webrtc_error`.
