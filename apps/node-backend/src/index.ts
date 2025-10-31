import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { logger } from './core/logger.js';
import {
  setupWebSocketHandlers,
  createEventEmitter,
} from './websocket/handlers.js';
import { SessionManager } from './services/session/SessionManager.js';
import { createSessionRouter } from './api/routes/session.routes.js';

// Load environment variables
dotenv.config();

// Initialize clients
const app: express.Application = express();
const httpServer = createServer(app);
const prisma = new PrismaClient();

// Socket.IO setup
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST'],
  },
  pingTimeout: 60000,
  pingInterval: 25000,
});

// Initialize WebSocket event emitter
const eventEmitter = createEventEmitter(io);

// Initialize SessionManager
const sessionManager = new SessionManager(prisma, eventEmitter);

// Setup WebSocket handlers
setupWebSocketHandlers(io);

// Middleware
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.info(`${req.method} ${req.path}`);
  next();
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/sessions', createSessionRouter(sessionManager, prisma));

// Make sessionManager available to routes
app.locals.sessionManager = sessionManager;

// Global error handler
app.use(
  (
    err: any,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    logger.error('Error:', err);
    res.status(err.statusCode || 500).json({
      error: err.message || 'Internal server error',
      statusCode: err.statusCode || 500,
    });
  }
);

// Start server
const PORT = process.env.PORT || 3000;

let isShuttingDown = false;

httpServer.listen(PORT, async () => {
  logger.info(`🚀 Server running on port ${PORT}`);
  logger.info(`📱 Restoring previous sessions...`);

  // Restore all previously connected accounts
  await sessionManager.restoreSessions();

  logger.info('✅ Server ready!');
});

// Graceful shutdown
process.on('SIGINT', async () => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info('Shutting down gracefully...');

  // Shutdown SessionManager
  await sessionManager.shutdown();

  // Close WebSocket connections
  io.close();

  // Disconnect Prisma
  await prisma.$disconnect();

  httpServer.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

export { app, httpServer, io, prisma, sessionManager };
