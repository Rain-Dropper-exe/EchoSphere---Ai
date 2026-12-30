# V7 WebRTC Guide — Signaling vs Media, SFU vs Mesh, and Why TURN Matters

This guide explains the core architecture behind V7's voice, video, and screen-share service (`media/`) without requiring prior WebRTC experience.

---

## 1. Signaling vs Media Transport

WebRTC uses **two completely separate channels**:

1. **Signaling (Socket.IO through `server/` — TCP/WebSocket)**
   Before two browsers can stream audio or video, they have to *introduce themselves* and agree on technical details:
   - Who is in the voice channel?
   - What codecs (Opus for audio, VP8/H.264 for video) do both sides support (`rtpCapabilities`)?
   - What IP addresses, ports, and DTLS fingerprints should be used (`WebRtcTransport` parameters)?
   - Who started/stopped sharing their mic, camera, or screen?
   Our main Express + Socket.IO server handles **only signaling** — it checks auth/RBAC, calls the internal HTTP API on `media/`, and relays those small JSON messages. **Zero audio/video bytes touch `server/`.**

2. **Media Transport (directly to `media/` — UDP, encrypted with SRTP/DTLS)**
   Once signaling finishes, each browser sends/receives encrypted audio and video packets straight to the `mediasoup` container over UDP ports `40000–40100`.

---

## 2. SFU vs Mesh Topology

How do 5 people in a voice call share video?

- **Mesh (peer-to-peer):** Every browser connects directly to all 4 other browsers.
  - Each user uploads **4 separate video streams**. With 10 users, everyone uploads 9 streams and browsers/home Wi-Fi melt down.
- **SFU (Selective Forwarding Unit — `mediasoup`):** Every browser sends **only 1 upload stream** to the central SFU server. The SFU does *not* decode or re-encode the video (unlike an MCU); it simply copies and forwards packets to the other participants.
  - Scales cleanly to dozens of participants per room with low CPU and minimal upload bandwidth per user.

---

## 3. Why TURN is Needed on Real Networks (Not Implemented in V7)

In local Docker Compose, your browser talks directly to `MEDIASOUP_ANNOUNCED_IP=127.0.0.1`. On the real internet, many users sit behind:
- **Home routers (NAT)**
- **Strict corporate firewalls** or symmetric NATs that block arbitrary inbound/outbound UDP ports

When direct UDP fails, WebRTC needs **ICE**:
- **STUN** asks a public server *"what is my public IP and port?"* (cheap, handles ~80% of connections).
- **TURN** acts as a **relay server** that forwards encrypted media packets over standard TCP/TLS port 443 when direct UDP is completely blocked (handles the remaining ~20%, costs real bandwidth).

We intentionally do **not** run a TURN server locally in V7; in production you would deploy `coturn` or a managed TURN service and pass its credentials into the client's `RTCPeerConnection` config.
