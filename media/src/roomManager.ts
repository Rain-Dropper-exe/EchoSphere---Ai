// Manages mediasoup Workers, per-channel Routers, WebRtcTransports, Producers,
// Consumers, and AudioLevelObservers for active voice/video/screen-share rooms.

import * as mediasoup from 'mediasoup';
import type { types as mediasoupTypes } from 'mediasoup';
import { mediaEnv } from './env.js';

// Supported media codecs negotiated with WebRTC clients (Opus audio + VP8 video).
const MEDIA_CODECS: mediasoupTypes.RtpCodecCapability[] = [
  {
    kind: 'audio',
    mimeType: 'audio/opus',
    clockRate: 48000,
    channels: 2,
    preferredPayloadType: 111,
  },
  {
    kind: 'video',
    mimeType: 'video/VP8',
    clockRate: 90000,
    parameters: { 'x-google-start-bitrate': 1000 },
    preferredPayloadType: 96,
  },
];

interface PeerState {
  userId: string;
  transports: Map<string, mediasoupTypes.WebRtcTransport>;
  producers: Map<string, { producer: mediasoupTypes.Producer; source: string }>;
  consumers: Map<string, mediasoupTypes.Consumer>;
}

interface RoomState {
  channelId: string;
  router: mediasoupTypes.Router;
  audioLevelObserver: mediasoupTypes.AudioLevelObserver;
  activeSpeakerProducerIds: Set<string>;
  peers: Map<string, PeerState>;
}

export class RoomManager {
  private worker: mediasoupTypes.Worker | null = null;
  private readonly rooms = new Map<string, RoomState>();

  async init(): Promise<void> {
    this.worker = await mediasoup.createWorker({
      logLevel: 'warn',
      rtcMinPort: mediaEnv.MEDIASOUP_MIN_PORT,
      rtcMaxPort: mediaEnv.MEDIASOUP_MAX_PORT,
    });

    this.worker.on('died', () => {
      console.error('mediasoup worker died unexpectedly — exiting so supervisor restarts it');
      process.exit(1);
    });
  }

  private async getOrCreateRoom(channelId: string): Promise<RoomState> {
    const existing = this.rooms.get(channelId);
    if (existing) return existing;

    if (!this.worker) {
      throw new Error('mediasoup worker not initialized');
    }

    const router = await this.worker.createRouter({ mediaCodecs: MEDIA_CODECS });
    const audioLevelObserver = await router.createAudioLevelObserver({
      maxEntries: 5,
      threshold: -60,
      interval: 400,
    });

    const room: RoomState = {
      channelId,
      router,
      audioLevelObserver,
      activeSpeakerProducerIds: new Set(),
      peers: new Map(),
    };

    audioLevelObserver.on('volumes', (volumes) => {
      room.activeSpeakerProducerIds.clear();
      for (const v of volumes) {
        room.activeSpeakerProducerIds.add(v.producer.id);
      }
    });

    audioLevelObserver.on('silence', () => {
      room.activeSpeakerProducerIds.clear();
    });

    this.rooms.set(channelId, room);
    return room;
  }

  private getOrCreatePeer(room: RoomState, userId: string): PeerState {
    let peer = room.peers.get(userId);
    if (!peer) {
      peer = {
        userId,
        transports: new Map(),
        producers: new Map(),
        consumers: new Map(),
      };
      room.peers.set(userId, peer);
    }
    return peer;
  }

  async joinRoom(channelId: string, userId: string): Promise<{
    rtpCapabilities: mediasoupTypes.RtpCapabilities;
    existingProducers: Array<{ producerId: string; userId: string; kind: string; source: string }>;
  }> {
    const room = await this.getOrCreateRoom(channelId);
    this.getOrCreatePeer(room, userId);

    const existingProducers: Array<{
      producerId: string;
      userId: string;
      kind: string;
      source: string;
    }> = [];
    for (const [peerUserId, peer] of room.peers) {
      if (peerUserId === userId) continue;
      for (const [producerId, entry] of peer.producers) {
        existingProducers.push({
          producerId,
          userId: peerUserId,
          kind: entry.producer.kind,
          source: entry.source,
        });
      }
    }

    return {
      rtpCapabilities: room.router.rtpCapabilities,
      existingProducers,
    };
  }

  async createTransport(channelId: string, userId: string) {
    const room = await this.getOrCreateRoom(channelId);
    const peer = this.getOrCreatePeer(room, userId);

    const transport = await room.router.createWebRtcTransport({
      // mediasoup v3.15+ uses `listenInfos` (replacing deprecated `listenIps`).
      listenInfos: [
        {
          protocol: 'udp',
          ip: mediaEnv.MEDIASOUP_LISTEN_IP,
          announcedAddress: mediaEnv.MEDIASOUP_ANNOUNCED_IP,
        },
        {
          protocol: 'tcp',
          ip: mediaEnv.MEDIASOUP_LISTEN_IP,
          announcedAddress: mediaEnv.MEDIASOUP_ANNOUNCED_IP,
        },
      ],
      enableUdp: true,
      enableTcp: true,
      preferUdp: true,
    });

    peer.transports.set(transport.id, transport);

    return {
      id: transport.id,
      iceParameters: transport.iceParameters,
      iceCandidates: transport.iceCandidates,
      dtlsParameters: transport.dtlsParameters,
    };
  }

  async connectTransport(
    channelId: string,
    userId: string,
    transportId: string,
    dtlsParameters: mediasoupTypes.DtlsParameters,
  ): Promise<void> {
    const room = this.rooms.get(channelId);
    const transport = room?.peers.get(userId)?.transports.get(transportId);
    if (!transport) {
      throw new Error('Transport not found');
    }
    await transport.connect({ dtlsParameters });
  }

  async produce(
    channelId: string,
    userId: string,
    transportId: string,
    kind: mediasoupTypes.MediaKind,
    rtpParameters: mediasoupTypes.RtpParameters,
    source: string,
  ): Promise<{ id: string }> {
    const room = this.rooms.get(channelId);
    const peer = room?.peers.get(userId);
    const transport = peer?.transports.get(transportId);
    if (!room || !peer || !transport) {
      throw new Error('Transport not found');
    }

    const producer = await transport.produce({ kind, rtpParameters });
    peer.producers.set(producer.id, { producer, source });

    if (kind === 'audio') {
      await room.audioLevelObserver.addProducer({ producerId: producer.id });
    }

    producer.on('transportclose', () => {
      peer.producers.delete(producer.id);
    });

    return { id: producer.id };
  }

  async consume(
    channelId: string,
    userId: string,
    transportId: string,
    producerId: string,
    rtpCapabilities: mediasoupTypes.RtpCapabilities,
  ) {
    const room = this.rooms.get(channelId);
    const peer = room?.peers.get(userId);
    const transport = peer?.transports.get(transportId);
    if (!room || !peer || !transport) {
      throw new Error('Room or transport not found');
    }

    if (!room.router.canConsume({ producerId, rtpCapabilities })) {
      throw new Error('Client cannot consume this producer');
    }

    const consumer = await transport.consume({
      producerId,
      rtpCapabilities,
      // Always start consumers paused; the client sends `voice:resume` once attached.
      paused: true,
    });
    peer.consumers.set(consumer.id, consumer);

    consumer.on('transportclose', () => peer.consumers.delete(consumer.id));
    consumer.on('producerclose', () => peer.consumers.delete(consumer.id));

    return {
      id: consumer.id,
      producerId,
      kind: consumer.kind,
      rtpParameters: consumer.rtpParameters,
    };
  }

  async resumeConsumer(channelId: string, userId: string, consumerId: string): Promise<void> {
    const room = this.rooms.get(channelId);
    const consumer = room?.peers.get(userId)?.consumers.get(consumerId);
    if (!consumer) {
      throw new Error('Consumer not found');
    }
    await consumer.resume();
  }

  leaveRoom(channelId: string, userId: string): { closedProducerIds: string[] } {
    const room = this.rooms.get(channelId);
    if (!room) return { closedProducerIds: [] };

    const peer = room.peers.get(userId);
    if (!peer) return { closedProducerIds: [] };

    const closedProducerIds = Array.from(peer.producers.keys());
    for (const c of peer.consumers.values()) c.close();
    for (const entry of peer.producers.values()) entry.producer.close();
    for (const t of peer.transports.values()) t.close();

    room.peers.delete(userId);

    // Close empty rooms so idle routers do not leak memory.
    if (room.peers.size === 0) {
      room.audioLevelObserver.close();
      room.router.close();
      this.rooms.delete(channelId);
    }

    return { closedProducerIds };
  }

  getRoomStats(channelId: string): {
    participantCount: number;
    activeSpeakerUserIds: string[];
  } {
    const room = this.rooms.get(channelId);
    if (!room) return { participantCount: 0, activeSpeakerUserIds: [] };

    const speakers: string[] = [];
    for (const [userId, peer] of room.peers) {
      for (const producerId of peer.producers.keys()) {
        if (room.activeSpeakerProducerIds.has(producerId)) {
          speakers.push(userId);
          break;
        }
      }
    }

    return {
      participantCount: room.peers.size,
      activeSpeakerUserIds: speakers,
    };
  }

  async close(): Promise<void> {
    for (const room of this.rooms.values()) {
      room.audioLevelObserver.close();
      room.router.close();
    }
    this.rooms.clear();
    this.worker?.close();
    this.worker = null;
  }
}
