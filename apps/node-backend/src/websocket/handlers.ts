import { Server as SocketIOServer, Socket } from 'socket.io';
import { logger } from '../core/logger.js';

/**
 * Setup WebSocket event handlers
 */
export function setupWebSocketHandlers(io: SocketIOServer) {
  io.on('connection', (socket: Socket) => {
    logger.info(`Client connected: ${socket.id}`);

    /**
     * Client subscribes to account events
     * Emits: socket.emit('subscribe:account', accountId)
     */
    socket.on('subscribe:account', (accountId: string) => {
      try {
        socket.join(`account:${accountId}`);
        logger.info(
          `Socket ${socket.id} subscribed to account:${accountId}`
        );

        socket.emit('subscription:success', {
          accountId,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        logger.error('Error subscribing to account:', error);
        socket.emit('subscription:error', {
          error: 'Failed to subscribe',
        });
      }
    });

    /**
     * Client unsubscribes from account
     */
    socket.on('unsubscribe:account', (accountId: string) => {
      socket.leave(`account:${accountId}`);
      logger.info(`Socket ${socket.id} unsubscribed from account:${accountId}`);
    });

    /**
     * Ping-pong for connection health
     */
    socket.on('ping', () => {
      socket.emit('pong', { timestamp: Date.now() });
    });

    socket.on('disconnect', () => {
      logger.info(`Client disconnected: ${socket.id}`);
    });

    socket.on('error', (error) => {
      logger.error(`Socket error for ${socket.id}:`, error);
    });
  });
}

/**
 * Emitter class for sending events to clients
 */
export class WebSocketEventEmitter {
  constructor(private io: SocketIOServer) {}

  /**
   * Emit QR update to account subscribers
   */
  emitQRUpdate(accountId: string, qr: string) {
    this.io.to(`account:${accountId}`).emit('qr:update', {
      qr,
      accountId,
      timestamp: new Date().toISOString(),
    });
    logger.info(`QR updated for account ${accountId}`);
  }

  /**
   * Emit connection status change
   */
  emitConnectionUpdate(
    accountId: string,
    status: 'connecting' | 'connected' | 'disconnected' | 'error',
    error?: string
  ) {
    this.io.to(`account:${accountId}`).emit('connection:update', {
      accountId,
      status,
      error,
      timestamp: new Date().toISOString(),
    });
    logger.info(`Connection updated for account ${accountId}: ${status}`);
  }

  /**
   * Emit new message event
   */
  emitNewMessage(accountId: string, message: any) {
    this.io.to(`account:${accountId}`).emit('message:new', {
      ...message,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Emit message status update (delivered, read, etc)
   */
  emitMessageStatusUpdate(
    accountId: string,
    messageId: string,
    status: string
  ) {
    this.io.to(`account:${accountId}`).emit('message:status_update', {
      messageId,
      status,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Emit chat update (new chat, archived, etc)
   */
  emitChatUpdate(accountId: string, chat: any) {
    this.io.to(`account:${accountId}`).emit('chat:update', {
      ...chat,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Emit sync progress
   */
  emitSyncProgress(
    accountId: string,
    progress: { current: number; total: number; chatId?: string }
  ) {
    this.io.to(`account:${accountId}`).emit('sync:progress', {
      ...progress,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Emit sync completion
   */
  emitSyncComplete(accountId: string, summary: any) {
    this.io.to(`account:${accountId}`).emit('sync:complete', {
      ...summary,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Broadcast system message to all connected clients
   */
  broadcastSystemMessage(message: string) {
    this.io.emit('system:message', {
      message,
      timestamp: new Date().toISOString(),
    });
  }
}

// Export singleton instance helper
export function createEventEmitter(io: SocketIOServer): WebSocketEventEmitter {
  return new WebSocketEventEmitter(io);
}
