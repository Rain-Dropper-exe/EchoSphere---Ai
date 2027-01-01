// Creates and configures the Express application without binding a network port.
// Exporting `createApp` separately from server.ts lets Vitest + supertest send
// HTTP requests directly against Express in memory without starting a real server.

// cookie-parser parses Cookie request headers into req.cookies so controllers can
// read the HttpOnly refresh token cookie cleanly.
import cookieParser from 'cookie-parser';
// cors adds Cross-Origin Resource Sharing headers so the browser allows requests
// from our React dev server (different port/origin) to this API.
import cors from 'cors';
// Express is our Node.js HTTP web framework built around composable middleware.
import express from 'express';
// pino-http automatically logs each incoming HTTP request and response status/timing.
import { pinoHttp } from 'pino-http';
import { env } from './lib/env.js';
import { logger } from './lib/logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { accountRouter } from './modules/account/account.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { configurePassport, passport } from './modules/auth/passport.js';
import { serverBotsRouter } from './modules/bots/bots.routes.js';
import { channelsRouter, serverChannelsRouter } from './modules/channels/channels.routes.js';
import { serverCommandsRouter } from './modules/commands/commands.routes.js';
import {
  channelOverwritesRouter,
  serverAuditLogRouter,
  serverBansRouter,
  serverEmojiRouter,
  serverMemberModRouter,
  serverRolesRouter,
  serverSectionsRouter,
} from './modules/governance/governance.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { invitesRouter, serverInvitesRouter } from './modules/invites/invites.routes.js';
import { channelMessagesRouter, messagesRouter } from './modules/messages/messages.routes.js';
import {
  channelPinsRouter,
  channelThreadsRouter,
  linkPreviewRouter,
  threadsRouter,
} from './modules/messaging/p5.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { serversRouter } from './modules/servers/servers.routes.js';
import { dmsRouter } from './modules/social/dms.routes.js';
import { friendsRouter } from './modules/social/friends.routes.js';
import {
  channelReadRouter,
  messageReactionsRouter,
  readStatesRouter,
} from './modules/social/reactions.routes.js';
import { gifsRouter, searchRouter } from './modules/social/search.routes.js';
import { attachmentsRouter, uploadsRouter } from './modules/uploads/uploads.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { serverQueuesRouter, serverWebhooksRouter } from './modules/webhooks/webhooks.routes.js';

export function createApp(): express.Express {
  const app = express();

  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    }),
  );

  // Parse incoming application/json request bodies into req.body.
  app.use(express.json());

  // Populate req.cookies for HttpOnly refresh token handling.
  app.use(cookieParser());

  // Register Passport OAuth strategies (only when env keys are configured) — no Express sessions.
  configurePassport();
  app.use(passport.initialize());

  // Attach structured HTTP request/response logging (quiet during automated tests).
  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  // Probe routes stay at root so Docker/Kubernetes healthchecks stay simple.
  app.use(healthRouter);

  // Versioned public API routes live under /api/v1.
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/account', accountRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/servers', serversRouter);
  app.use('/api/v1/servers/:serverId/channels', serverChannelsRouter);
  app.use('/api/v1/servers/:serverId/invites', serverInvitesRouter);
  app.use('/api/v1/servers/:serverId/bots', serverBotsRouter);
  app.use('/api/v1/servers/:serverId/webhooks', serverWebhooksRouter);
  app.use('/api/v1/servers/:serverId/queues', serverQueuesRouter);
  app.use('/api/v1/servers/:serverId/commands', serverCommandsRouter);
  app.use('/api/v1/servers/:serverId/roles', serverRolesRouter);
  app.use('/api/v1/servers/:serverId/sections', serverSectionsRouter);
  app.use('/api/v1/servers/:serverId/bans', serverBansRouter);
  app.use('/api/v1/servers/:serverId/audit-log', serverAuditLogRouter);
  app.use('/api/v1/servers/:serverId/emoji', serverEmojiRouter);
  app.use('/api/v1/servers/:serverId/members', serverMemberModRouter);
  app.use('/api/v1/channels', channelsRouter);
  app.use('/api/v1/channels/:channelId/overwrites', channelOverwritesRouter);
  app.use('/api/v1/channels/:channelId/messages', channelMessagesRouter);
  app.use('/api/v1/channels/:channelId/pins', channelPinsRouter);
  app.use('/api/v1/channels/:channelId/threads', channelThreadsRouter);
  app.use('/api/v1/threads', threadsRouter);
  app.use('/api/v1/link-preview', linkPreviewRouter);
  app.use('/api/v1/messages', messagesRouter);
  app.use('/api/v1/invites', invitesRouter);
  app.use('/api/v1/uploads', uploadsRouter);
  app.use('/api/v1/attachments', attachmentsRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/dms', dmsRouter);
  app.use('/api/v1/friends', friendsRouter);
  app.use('/api/v1/messages/:messageId/reactions', messageReactionsRouter);
  app.use('/api/v1/channels/:channelId/read', channelReadRouter);
  app.use('/api/v1/read-states', readStatesRouter);
  app.use('/api/v1/search', searchRouter);
  app.use('/api/v1/gifs', gifsRouter);

  // Order matters in Express: 404 runs after all routes, and errorHandler must be last.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
