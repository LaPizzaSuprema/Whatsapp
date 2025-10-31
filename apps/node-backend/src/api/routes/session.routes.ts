import express, { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { logger } from '../../core/logger.js';
import { SessionManager } from '../../services/session/SessionManager.js';

export function createSessionRouter(
  sessionManager: SessionManager,
  prisma: PrismaClient
): express.Router {
  const router = express.Router();

  /**
   * GET /api/sessions - List all sessions
   */
  router.get('/', async (req: Request, res: Response) => {
    try {
      const accounts = await prisma.account.findMany({
        select: {
          id: true,
          phoneNumber: true,
          displayName: true,
          status: true,
          createdAt: true,
          connectedAt: true,
        },
      });

      res.json({
        success: true,
        data: accounts,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Error listing sessions:', error);
      res.status(500).json({
        success: false,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
    }
  });

  /**
   * POST /api/sessions - Create new session (with QR)
   */
  router.post('/', async (req: Request, res: Response) => {
    try {
      const { phoneNumber } = req.body;

      if (!phoneNumber) {
        res.status(400).json({
          success: false,
          error: 'phoneNumber is required',
        });
        return;
      }

      // Check if account already exists
      const existing = await prisma.account.findUnique({
        where: { phoneNumber },
      });

      if (existing) {
        res.status(400).json({
          success: false,
          error: 'Account already exists',
        });
        return;
      }

      // Create account record
      const account = await prisma.account.create({
        data: {
          id: randomUUID(),
          phoneNumber,
          status: 'CONNECTING',
        },
      });

      logger.info(`Created account ${account.id} for ${phoneNumber}`);

      // Create session (generates QR)
      const { qr, status } = await sessionManager.createSession(account.id);

      res.json({
        success: true,
        data: {
          accountId: account.id,
          phoneNumber,
          qr,
          status,
          message: 'Session created. The QR code will be available shortly. Poll the /api/sessions/:id endpoint to get the QR.',
        },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Error creating session:', error);
      res.status(500).json({
        success: false,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
    }
  });

  /**
   * GET /api/sessions/:id - Get session details
   */
  router.get('/:id', async (req: Request, res: Response) => {
    try {
      const account = await prisma.account.findUnique({
        where: { id: req.params.id },
        select: {
          id: true,
          phoneNumber: true,
          displayName: true,
          status: true,
          createdAt: true,
          connectedAt: true,
          lastError: true,
        },
      });

      if (!account) {
        res.status(404).json({
          success: false,
          error: 'Account not found',
        });
        return;
      }

      // Try to get QR code if available
      const qr = sessionManager.getQRCode(req.params.id);

      res.json({
        success: true,
        data: {
          ...account,
          qr,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Error getting session:', error);
      res.status(500).json({
        success: false,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
    }
  });

  /**
   * DELETE /api/sessions/:id - Logout/delete session
   */
  router.delete('/:id', async (req: Request, res: Response) => {
    try {
      const account = await prisma.account.findUnique({
        where: { id: req.params.id },
      });

      if (!account) {
        res.status(404).json({
          success: false,
          error: 'Account not found',
        });
        return;
      }

      // Destroy session
      await sessionManager.destroySession(req.params.id);

      // Delete account from DB
      await prisma.account.delete({
        where: { id: req.params.id },
      });

      logger.info(`Deleted account ${req.params.id}`);

      res.json({
        success: true,
        message: 'Account deleted',
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Error deleting session:', error);
      res.status(500).json({
        success: false,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
    }
  });

  /**
   * GET /api/sessions/:accountId/chats - List chats for account
   */
  router.get('/:accountId/chats', async (req: Request, res: Response) => {
    try {
      const chats = await prisma.chat.findMany({
        where: {
          accountId: req.params.accountId,
        },
        select: {
          id: true,
          remoteJid: true,
          name: true,
          isGroup: true,
          unreadCount: true,
          lastMessageAt: true,
        },
        orderBy: {
          lastMessageAt: 'desc',
        },
        take: 50,
      });

      res.json({
        success: true,
        data: chats,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Error getting chats:', error);
      res.status(500).json({
        success: false,
        error: String(error),
      });
    }
  });

  /**
   * GET /api/sessions/:accountId/messages/:chatId - Get messages from chat
   */
  router.get(
    '/:accountId/messages/:chatId',
    async (req: Request, res: Response) => {
      try {
        const { limit = '50', before } = req.query;

        const messages = await prisma.message.findMany({
          where: {
            accountId: req.params.accountId,
            chatId: req.params.chatId,
          },
          orderBy: {
            timestamp: 'desc',
          },
          take: parseInt(limit as string),
        });

        res.json({
          success: true,
          data: messages,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        logger.error('Error getting messages:', error);
        res.status(500).json({
          success: false,
          error: String(error),
        });
      }
    }
  );

  /**
   * POST /api/sessions/:accountId/send - Send message
   */
  router.post(
    '/:accountId/send',
    async (req: Request, res: Response) => {
      try {
        const { chatId, text } = req.body;

        if (!chatId || !text) {
          res.status(400).json({
            success: false,
            error: 'chatId and text are required',
          });
          return;
        }

        const result = await sessionManager.sendMessage(
          req.params.accountId,
          chatId,
          text
        );

        res.json({
          success: true,
          data: result,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        logger.error('Error sending message:', error);
        res.status(500).json({
          success: false,
          error: String(error),
        });
      }
    }
  );

  return router;
}

// Also export default for backward compatibility
export function setupSessionRoutes(app: express.Express, sessionManager: SessionManager, prisma: PrismaClient) {
  app.use('/api/sessions', createSessionRouter(sessionManager, prisma));
}
