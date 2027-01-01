// client/src/lib/voiceClient.ts
// Encapsulates the client-side WebRTC media pipeline powered by mediasoup-client.
// Manages the SFU Device, send/recv WebRtcTransports, mic/camera/screen Producers,
// and remote Consumers while coordinating signaling strictly over Socket.IO VOICE_EVENTS.

// mediasoup-client negotiates WebRTC capabilities (codecs, DTLS, ICE, RTP parameters)
// with our mediasoup SFU server in media/. Audio/video bytes flow directly between the
// browser and the SFU over UDP/TCP — never through Express or Socket.IO.
import { Device, types as mediasoupTypes } from 'mediasoup-client';
import type { Socket } from 'socket.io-client';
import {
  VOICE_EVENTS,
  type MediaKind,
  type MediaSource,
  type VoiceParticipantState,
} from '@echosphere/shared';

export interface ExistingProducerInfo {
  producerId: string;
  userId: string;
  kind: MediaKind;
  source: MediaSource;
}

export interface RemoteStreamEntry {
  producerId: string;
  userId: string;
  kind: MediaKind;
  source: MediaSource;
  stream: MediaStream;
}

interface AckBase {
  ok?: boolean;
  error?: string;
}

interface JoinAck extends AckBase {
  rtpCapabilities?: mediasoupTypes.RtpCapabilities;
  existingProducers?: ExistingProducerInfo[];
  participants?: VoiceParticipantState[];
}

interface CreateTransportAck extends AckBase {
  transport?: mediasoupTypes.TransportOptions;
}

interface ProduceAck extends AckBase {
  id?: string;
}

interface ConsumeAck extends AckBase {
  consumer?: {
    id: string;
    producerId: string;
    kind: MediaKind;
    rtpParameters: mediasoupTypes.RtpParameters;
  };
}

function emitAck<T extends AckBase>(
  socket: Socket,
  event: string,
  payload: Record<string, unknown>,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    socket.emit(event, payload, (response?: T) => {
      if (!response) {
        reject(new Error(`No acknowledgement received for ${event}`));
        return;
      }
      if (response.ok === false) {
        reject(new Error(response.error ?? `Signaling failed for ${event}`));
        return;
      }
      resolve(response);
    });
  });
}

function stopStreamTracks(stream: MediaStream | undefined): void {
  if (!stream) {
    return;
  }
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

export class VoiceClient {
  private readonly socket: Socket;
  private readonly channelId: string;

  private device: Device | null = null;
  private sendTransport: mediasoupTypes.Transport | null = null;
  private recvTransport: mediasoupTypes.Transport | null = null;

  private readonly producers = new Map<MediaSource, mediasoupTypes.Producer>();
  private readonly localStreams = new Map<MediaSource, MediaStream>();
  private readonly consumers = new Map<
    string,
    {
      consumer: mediasoupTypes.Consumer;
      entry: RemoteStreamEntry;
    }
  >();

  private joined = false;

  constructor(socket: Socket, channelId: string) {
    this.socket = socket;
    this.channelId = channelId;
  }

  async join(): Promise<{
    participants: VoiceParticipantState[];
    existingProducers: ExistingProducerInfo[];
  }> {
    const joinRes = await emitAck<JoinAck>(this.socket, VOICE_EVENTS.JOIN, {
      channelId: this.channelId,
    });

    if (!joinRes.rtpCapabilities) {
      throw new Error('Server did not return router RTP capabilities.');
    }

    const device = new Device();
    await device.load({ routerRtpCapabilities: joinRes.rtpCapabilities });
    this.device = device;
    this.joined = true;

    await Promise.all([this.createSendTransport(device), this.createRecvTransport(device)]);

    return {
      participants: joinRes.participants ?? [],
      existingProducers: joinRes.existingProducers ?? [],
    };
  }

  private async createSendTransport(device: Device): Promise<void> {
    const res = await emitAck<CreateTransportAck>(this.socket, VOICE_EVENTS.CREATE_TRANSPORT, {
      channelId: this.channelId,
      direction: 'send',
    });
    if (!res.transport) {
      throw new Error('Failed to create send transport.');
    }

    const transport = device.createSendTransport(res.transport);

    transport.on('connect', ({ dtlsParameters }, callback, errback) => {
      emitAck(this.socket, VOICE_EVENTS.CONNECT_TRANSPORT, {
        channelId: this.channelId,
        transportId: transport.id,
        dtlsParameters,
      })
        .then(() => callback())
        .catch((err: unknown) =>
          errback(err instanceof Error ? err : new Error('Send transport connect failed')),
        );
    });

    transport.on('produce', ({ kind, rtpParameters, appData }, callback, errback) => {
      const source = (appData.source as MediaSource | undefined) ?? 'mic';
      emitAck<ProduceAck>(this.socket, VOICE_EVENTS.PRODUCE, {
        channelId: this.channelId,
        transportId: transport.id,
        kind,
        rtpParameters,
        source,
      })
        .then((produceRes) => {
          if (!produceRes.id) {
            errback(new Error('Server did not return producer ID'));
            return;
          }
          callback({ id: produceRes.id });
        })
        .catch((err: unknown) =>
          errback(err instanceof Error ? err : new Error('Produce signaling failed')),
        );
    });

    this.sendTransport = transport;
  }

  private async createRecvTransport(device: Device): Promise<void> {
    const res = await emitAck<CreateTransportAck>(this.socket, VOICE_EVENTS.CREATE_TRANSPORT, {
      channelId: this.channelId,
      direction: 'recv',
    });
    if (!res.transport) {
      throw new Error('Failed to create receive transport.');
    }

    const transport = device.createRecvTransport(res.transport);

    transport.on('connect', ({ dtlsParameters }, callback, errback) => {
      emitAck(this.socket, VOICE_EVENTS.CONNECT_TRANSPORT, {
        channelId: this.channelId,
        transportId: transport.id,
        dtlsParameters,
      })
        .then(() => callback())
        .catch((err: unknown) =>
          errback(err instanceof Error ? err : new Error('Receive transport connect failed')),
        );
    });

    this.recvTransport = transport;
  }

  async startMic(): Promise<MediaStream> {
    if (!this.sendTransport) {
      throw new Error('Voice send transport is not connected.');
    }
    if (this.producers.has('mic')) {
      return this.localStreams.get('mic')!;
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const track = stream.getAudioTracks()[0];
    if (!track) {
      stopStreamTracks(stream);
      throw new Error('No microphone audio track available.');
    }

    const producer = await this.sendTransport.produce({
      track,
      appData: { source: 'mic' satisfies MediaSource },
    });

    this.localStreams.set('mic', stream);
    this.producers.set('mic', producer);
    return stream;
  }

  setMuted(muted: boolean): void {
    const producer = this.producers.get('mic');
    if (producer) {
      if (muted) {
        producer.pause();
      } else {
        producer.resume();
      }
    }
    const stream = this.localStreams.get('mic');
    if (stream) {
      for (const track of stream.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
  }

  async startCamera(): Promise<MediaStream> {
    if (!this.sendTransport) {
      throw new Error('Voice send transport is not connected.');
    }
    this.stopCamera();

    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    const track = stream.getVideoTracks()[0];
    if (!track) {
      stopStreamTracks(stream);
      throw new Error('No camera video track available.');
    }

    const producer = await this.sendTransport.produce({
      track,
      appData: { source: 'camera' satisfies MediaSource },
    });

    this.localStreams.set('camera', stream);
    this.producers.set('camera', producer);
    return stream;
  }

  stopCamera(): void {
    const producer = this.producers.get('camera');
    if (producer) {
      producer.close();
      this.producers.delete('camera');
    }
    stopStreamTracks(this.localStreams.get('camera'));
    this.localStreams.delete('camera');
  }

  async startScreenShare(onEnded?: () => void): Promise<MediaStream> {
    if (!this.sendTransport) {
      throw new Error('Voice send transport is not connected.');
    }
    this.stopScreenShare();

    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    const track = stream.getVideoTracks()[0];
    if (!track) {
      stopStreamTracks(stream);
      throw new Error('No screen-share video track available.');
    }

    // Handle the browser's built-in "Stop sharing" floating button.
    track.addEventListener('ended', () => {
      this.stopScreenShare();
      onEnded?.();
    });

    const producer = await this.sendTransport.produce({
      track,
      appData: { source: 'screen' satisfies MediaSource },
    });

    this.localStreams.set('screen', stream);
    this.producers.set('screen', producer);
    return stream;
  }

  stopScreenShare(): void {
    const producer = this.producers.get('screen');
    if (producer) {
      producer.close();
      this.producers.delete('screen');
    }
    stopStreamTracks(this.localStreams.get('screen'));
    this.localStreams.delete('screen');
  }

  async consumeProducer(
    producerId: string,
    userId: string,
    source: MediaSource,
  ): Promise<RemoteStreamEntry> {
    const existing = this.consumers.get(producerId);
    if (existing) {
      return existing.entry;
    }

    if (!this.device || !this.recvTransport) {
      throw new Error('Voice receive transport is not connected.');
    }

    const res = await emitAck<ConsumeAck>(this.socket, VOICE_EVENTS.CONSUME, {
      channelId: this.channelId,
      transportId: this.recvTransport.id,
      producerId,
      rtpCapabilities: this.device.rtpCapabilities,
    });

    if (!res.consumer) {
      throw new Error('Server did not return consumer parameters.');
    }

    const consumer = await this.recvTransport.consume({
      id: res.consumer.id,
      producerId: res.consumer.producerId,
      kind: res.consumer.kind,
      rtpParameters: res.consumer.rtpParameters,
    });

    // Server creates consumers paused so media only starts once the client is ready.
    await emitAck(this.socket, VOICE_EVENTS.RESUME, {
      channelId: this.channelId,
      consumerId: consumer.id,
    });

    const stream = new MediaStream([consumer.track]);
    const entry: RemoteStreamEntry = {
      producerId,
      userId,
      kind: res.consumer.kind,
      source,
      stream,
    };

    this.consumers.set(producerId, { consumer, entry });
    return entry;
  }

  closeProducer(producerId: string): void {
    const record = this.consumers.get(producerId);
    if (!record) {
      return;
    }
    record.consumer.close();
    stopStreamTracks(record.entry.stream);
    this.consumers.delete(producerId);
  }

  getRemoteStreams(): RemoteStreamEntry[] {
    return Array.from(this.consumers.values()).map((r) => r.entry);
  }

  leave(): void {
    for (const record of this.consumers.values()) {
      record.consumer.close();
      stopStreamTracks(record.entry.stream);
    }
    this.consumers.clear();

    for (const producer of this.producers.values()) {
      producer.close();
    }
    this.producers.clear();

    for (const stream of this.localStreams.values()) {
      stopStreamTracks(stream);
    }
    this.localStreams.clear();

    this.sendTransport?.close();
    this.recvTransport?.close();
    this.sendTransport = null;
    this.recvTransport = null;
    this.device = null;

    if (this.joined) {
      this.socket.emit(VOICE_EVENTS.LEAVE, { channelId: this.channelId });
      this.joined = false;
    }
  }
}
