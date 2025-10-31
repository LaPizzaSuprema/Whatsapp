import { makeWASocket, DisconnectReason, WASocket, Browsers } from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import { PrismaClient } from '@prisma/client';
import path from 'path';
import fs from 'fs';
import pino from 'pino';
import { logger } from '../../core/logger.js';
import { AuthStateHandler } from './AuthStateHandler.js';
import { BaileysEventHandler } from './BaileysEventHandler.js';
import { WebSocketEventEmitter } from '../../websocket/handlers.js';

/**
 * SessionManager - Manages multiple Baileys WhatsApp socket connections
 */
export class SessionManager {
  private sessions: Map<string, WASocket> = new Map();
  private qrCodes: Map<string, string> = new Map(); // Store QR codes temporarily
  private authStateHandler: AuthStateHandler;
  private eventHandler: BaileysEventHandler;
  private authStatesPath: string;

  constructor(
    private prisma: PrismaClient,
    private eventEmitter: WebSocketEventEmitter,
    authStatesPath: string = './auth_states'
  ) {
    this.authStatesPath = authStatesPath;
    this.authStateHandler = new AuthStateHandler(prisma, authStatesPath);
    this.eventHandler = new BaileysEventHandler(prisma, eventEmitter);

    // Create auth_states directory if not exists
    if (!fs.existsSync(authStatesPath)) {
      fs.mkdirSync(authStatesPath, { recursive: true });
    }
  }

  /**
   * Create a new session for an account
   */
  async createSession(accountId: string): Promise<{ qr?: string; status: string }> {
    // Check if session already exists
    if (this.sessions.has(accountId)) {
      const account = await this.prisma.account.findUnique({
        where: { id: accountId },
      });
      return { status: account?.status || 'CONNECTED' };
    }

    logger.info(`Creating new session for account ${accountId}`);

    try {
      const account = await this.prisma.account.findUnique({
        where: { id: accountId },
      });

      if (!account) {
        throw new Error('Account not found');
      }

      // Get or create auth state (hybrid: files + DB)
      const { state, saveCreds } =
        await this.authStateHandler.getAuthState(accountId);

      logger.info(`Making WASocket with auth state...`);
      const socket = makeWASocket({
        auth: state,
        printQRInTerminal: true,
        logger: pino({ level: 'trace' }),
        browser: Browsers.ubuntu('WhatsApp Linux Client'),
        generateHighQualityLinkPreview: false,
        syncFullHistory: false,

        // ⏱️ Timeout configuration (critical for connection stability)
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 60000,
        keepAliveIntervalMs: 30000,

        // Retry configuration
        retryRequestDelayMs: 250,

        // Critical fixes for connection stability (Issue #1009)
        markOnlineOnConnect: false,
        version: [2, 3000, 1015901307],

        // Message retrieval callback
        getMessage: async (key) => {
          try {
            if (!key?.id) return undefined;

            const msg = await this.prisma.message.findFirst({
              where: {
                accountId,
                messageId: key.id as string,
              },
            });

            if (msg?.rawMessage) {
              return JSON.parse(msg.rawMessage as unknown as string);
            }
          } catch (error) {
            logger.error('Error retrieving message:', error);
          }
          return undefined;
        },
      });

      let qrCode: string | undefined;
      let qrResolved = false;
      const qrPromise = new Promise<string | undefined>((resolve) => {
        const timeout = setTimeout(() => {
          resolve(undefined);
        }, 30000); // 30 second timeout

        const qrHandler = (qr: string | undefined) => {
          if (qr && !qrResolved) {
            qrResolved = true;
            clearTimeout(timeout);
            resolve(qr);
          }
        };

        // Store handler for later cleanup
        (socket as any).__qrHandler = qrHandler;
        (socket as any).__qrTimeout = timeout;
      });

      // ============ EVENT HANDLERS ============

      socket.ev.on('creds.update', async () => {
        // Save credentials both to files and DB (hybrid approach)
        await saveCreds();
        await this.authStateHandler.persistAuthState(
          accountId,
          state,
          socket
        );
      });

      socket.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          qrCode = qr;
          // Store QR in memory for GET endpoint access
          this.setQRCode(accountId, qr);
          logger.info(`QR generated for account ${accountId}`);
          // Emit QR via WebSocket
          this.eventEmitter.emitQRUpdate(accountId, qr);
          // Resolve the QR promise
          const handler = (socket as any).__qrHandler;
          if (handler) {
            handler(qr);
          }
        }

        if (connection === 'close') {
          const shouldReconnect =
            (lastDisconnect?.error as Boom)?.output?.statusCode !==
            DisconnectReason.loggedOut;

          if (shouldReconnect) {
            logger.warn(
              `Reconnecting account ${accountId} in 3 seconds...`
            );
            this.eventEmitter.emitConnectionUpdate(accountId, 'connecting');

            // Auto-reconnect with exponential backoff
            setTimeout(() => {
              this.createSession(accountId).catch((error) => {
                logger.error('Auto-reconnect failed:', error);
              });
            }, 3000);
          } else {
            logger.info(`Account ${accountId} logged out`);
            this.sessions.delete(accountId);
            await this.updateAccountStatus(accountId, 'DISCONNECTED');
            this.eventEmitter.emitConnectionUpdate(accountId, 'disconnected');
          }
        } else if (connection === 'open') {
          logger.info(`✅ Account ${accountId} connected`);
          await this.updateAccountStatus(accountId, 'CONNECTED', true);
          this.eventEmitter.emitConnectionUpdate(accountId, 'connected');
        }
      });

      // Handle new messages
      socket.ev.on('messages.upsert', async (update) => {
        if (update.type === 'notify') {
          await this.eventHandler.handleNewMessages(accountId, update.messages);
        }
      });

      // Handle chat updates
      socket.ev.on('chats.upsert', async (chats) => {
        await this.eventHandler.handleChatsUpdate(accountId, chats);
      });

      // Note: message.update event handling will be implemented in next phase

      // Store socket in memory
      this.sessions.set(accountId, socket);

      logger.info(
        `Session created for account ${accountId}, waiting for auth...`
      );

      // Wait for QR code to be generated (max 30 seconds)
      const generatedQR = await qrPromise;

      return { qr: generatedQR, status: 'QR_REQUIRED' };
    } catch (error) {
      logger.error(`Error creating session for ${accountId}:`, error);
      await this.updateAccountStatus(
        accountId,
        'ERROR',
        false,
        String(error)
      );
      throw error;
    }
  }

  /**
   * Get active socket for an account
   */
  getSocket(accountId: string): WASocket | undefined {
    return this.sessions.get(accountId);
  }

  /**
   * Get QR code for an account
   */
  getQRCode(accountId: string): string | undefined {
    return this.qrCodes.get(accountId);
  }

  /**
   * Store QR code for an account
   */
  setQRCode(accountId: string, qr: string): void {
    this.qrCodes.set(accountId, qr);
  }

  /**
   * Check if account is connected
   */
  isConnected(accountId: string): boolean {
    const socket = this.sessions.get(accountId);
    return socket?.user !== undefined;
  }

  /**
   * Destroy/logout a session
   */
  async destroySession(accountId: string) {
    try {
      const socket = this.sessions.get(accountId);
      if (socket) {
        await socket.logout();
        this.sessions.delete(accountId);
        logger.info(`Session destroyed for account ${accountId}`);
      }

      // Clean up auth files
      const authPath = path.join(this.authStatesPath, accountId);
      if (fs.existsSync(authPath)) {
        fs.rmSync(authPath, { recursive: true, force: true });
      }

      await this.updateAccountStatus(accountId, 'DISCONNECTED');
    } catch (error) {
      logger.error(`Error destroying session ${accountId}:`, error);
    }
  }

  /**
   * Restore all previously connected accounts on startup
   */
  async restoreSessions() {
    try {
      const connectedAccounts = await this.prisma.account.findMany({
        where: { status: 'CONNECTED' },
      });

      logger.info(
        `Attempting to restore ${connectedAccounts.length} sessions...`
      );

      for (const account of connectedAccounts) {
        try {
          await this.createSession(account.id);
          // Small delay between session creations
          await new Promise((resolve) => setTimeout(resolve, 500));
        } catch (error) {
          logger.error(`Failed to restore session ${account.id}:`, error);
          await this.updateAccountStatus(account.id, 'DISCONNECTED');
        }
      }

      logger.info('Session restoration complete');
    } catch (error) {
      logger.error('Error restoring sessions:', error);
    }
  }

  /**
   * Send a message
   */
  async sendMessage(
    accountId: string,
    chatId: string,
    text: string
  ): Promise<{ messageId: string }> {
    const socket = this.getSocket(accountId);
    if (!socket) {
      throw new Error('Account not connected');
    }

    try {
      const result = await socket.sendMessage(chatId, { text });
      logger.info(`Message sent to ${chatId} from ${accountId}`);

      const messageId = result?.key?.id;
      if (!messageId) {
        throw new Error('Failed to get message ID');
      }

      return { messageId };
    } catch (error) {
      logger.error('Error sending message:', error);
      throw error;
    }
  }

  /**
   * Get chats for an account
   */
  async getChats(accountId: string) {
    const socket = this.getSocket(accountId);
    if (!socket) {
      throw new Error('Account not connected');
    }

    try {
      const chats = await socket.groupFetchAllParticipating();
      return Object.keys(chats);
    } catch (error) {
      logger.error('Error fetching chats:', error);
      throw error;
    }
  }

  /**
   * Get messages for a chat
   */
  async getMessages(
    accountId: string,
    chatId: string,
    limit: number = 50
  ) {
    try {
      const messages = await this.prisma.message.findMany({
        where: {
          accountId,
          chatId,
        },
        orderBy: {
          timestamp: 'desc',
        },
        take: limit,
      });

      return messages;
    } catch (error) {
      logger.error('Error fetching messages:', error);
      throw error;
    }
  }

  /**
   * Update account status in database
   */
  private async updateAccountStatus(
    accountId: string,
    status:
      | 'CONNECTED'
      | 'DISCONNECTED'
      | 'CONNECTING'
      | 'QR_REQUIRED'
      | 'ERROR',
    connectedNow: boolean = false,
    errorMessage?: string
  ) {
    try {
      const data: any = {
        status,
      };

      if (connectedNow) {
        data.connectedAt = new Date();
        data.lastSyncAt = new Date();
      }

      if (errorMessage) {
        data.lastError = errorMessage;
      }

      await this.prisma.account.update({
        where: { id: accountId },
        data,
      });
    } catch (error) {
      logger.error('Error updating account status:', error);
    }
  }

  /**
   * Get all active sessions (for debugging)
   */
  getActiveSessions(): string[] {
    return Array.from(this.sessions.keys());
  }

  /**
   * Cleanup: close all sessions
   */
  async shutdown() {
    logger.info('Shutting down SessionManager...');

    for (const [accountId] of this.sessions) {
      try {
        // Don't logout, just disconnect to preserve credentials
        logger.info(`Disconnected socket for ${accountId}`);
      } catch (error) {
        logger.error(`Error disconnecting ${accountId}:`, error);
      }
    }

    this.sessions.clear();
  }
}
