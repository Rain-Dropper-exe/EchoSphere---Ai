// Internal HTTP signaling control server for the standalone mediasoup SFU service.
// Only the main `server/` process calls these routes (authenticated by `X-Media-Secret`).

import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { mediaEnv } from './env.js';
import { RoomManager } from './roomManager.js';

const app = express();
app.use(express.json());

const roomManager = new RoomManager();

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'media' });
});

function requireInternalSecret(req: Request, res: Response, next: NextFunction): void {
  const provided = req.headers['x-media-secret'];
  if (typeof provided !== 'string') {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid media secret' } });
    return;
  }
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(mediaEnv.MEDIA_INTERNAL_SECRET, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid media secret' } });
    return;
  }
  next();
}

app.use('/internal', requireInternalSecret);

app.post('/internal/rooms/:channelId/join', async (req, res, next) => {
  try {
    const result = await roomManager.joinRoom(req.params.channelId!, String(req.body.userId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post('/internal/rooms/:channelId/transports', async (req, res, next) => {
  try {
    const result = await roomManager.createTransport(req.params.channelId!, String(req.body.userId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post('/internal/rooms/:channelId/transports/:transportId/connect', async (req, res, next) => {
  try {
    await roomManager.connectTransport(
      req.params.channelId!,
      String(req.body.userId),
      req.params.transportId!,
      req.body.dtlsParameters,
    );
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

app.post('/internal/rooms/:channelId/produce', async (req, res, next) => {
  try {
    const result = await roomManager.produce(
      req.params.channelId!,
      String(req.body.userId),
      String(req.body.transportId),
      req.body.kind,
      req.body.rtpParameters,
      String(req.body.source ?? 'mic'),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post('/internal/rooms/:channelId/consume', async (req, res, next) => {
  try {
    const result = await roomManager.consume(
      req.params.channelId!,
      String(req.body.userId),
      String(req.body.transportId),
      String(req.body.producerId),
      req.body.rtpCapabilities,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post('/internal/rooms/:channelId/consumers/:consumerId/resume', async (req, res, next) => {
  try {
    await roomManager.resumeConsumer(
      req.params.channelId!,
      String(req.body.userId),
      req.params.consumerId!,
    );
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

app.post('/internal/rooms/:channelId/leave', (req, res) => {
  const result = roomManager.leaveRoom(req.params.channelId!, String(req.body.userId));
  res.json(result);
});

app.get('/internal/rooms/:channelId/stats', (req, res) => {
  res.json(roomManager.getRoomStats(req.params.channelId!));
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : 'Media service error';
  res.status(500).json({ error: { code: 'MEDIA_ERROR', message } });
});

async function main(): Promise<void> {
  await roomManager.init();
  const server = app.listen(mediaEnv.PORT, () => {
    console.log(`Media SFU service listening on port ${mediaEnv.PORT}`);
  });

  const shutdown = async () => {
    server.close();
    await roomManager.close();
    process.exit(0);
  };

  process.on('SIGTERM', () => {
    void shutdown();
  });
  process.on('SIGINT', () => {
    void shutdown();
  });
}

void main();
