import { useMultiFileAuthState } from '@whiskeysockets/baileys';
import { PrismaClient } from '@prisma/client';
import path from 'path';
import fs from 'fs';
import { logger } from '../../core/logger.js';

// BufferJSON is the correct export name
const BufferJSON = {
  replacer: (key: string, value: any) => {
    if (Buffer.isBuffer(value)) {
      return {
        type: 'Buffer',
        data: Array.from(value),
      };
    }
    return value;
  },
  reviver: (key: string, value: any) => {
    if (value && value.type === 'Buffer') {
      return Buffer.from(value.data);
    }
    return value;
  },
};

/**
 * AuthStateHandler - Manages hybrid auth storage (files + DB)
 *
 * Strategy:
 * 1. Primary: Local files for fast access (default Baileys behavior)
 * 2. Backup: PostgreSQL for persistence and recovery
 *
 * On reconnect:
 * 1. Try to load from files first (fast)
 * 2. If files missing, restore from DB (recovery)
 */
export class AuthStateHandler {
  constructor(
    private prisma: PrismaClient,
    private authStatesPath: string
  ) {}

  /**
   * Get auth state (files-first, with DB fallback)
   */
  async getAuthState(accountId: string) {
    const authPath = path.join(this.authStatesPath, accountId);

    // Try to load from files first (fast path)
    if (fs.existsSync(authPath)) {
      logger.info(`Loading auth state from files for ${accountId}`);
      const { state, saveCreds } = await useMultiFileAuthState(authPath);
      return { state, saveCreds };
    }

    // Fallback: Try to restore from database
    logger.warn(
      `Auth files not found for ${accountId}, attempting DB restore...`
    );

    try {
      const account = await this.prisma.account.findUnique({
        where: { id: accountId },
      });

      if (account?.authState) {
        logger.info(`Restoring auth state from DB for ${accountId}`);

        // Create directory
        fs.mkdirSync(authPath, { recursive: true });

        // Write files from DB
        const authState = account.authState as any;
        for (const [key, value] of Object.entries(authState)) {
          const filePath = path.join(authPath, `${key}.json`);
          fs.writeFileSync(filePath, JSON.stringify(value, BufferJSON.replacer));
        }

        logger.info(`Auth state restored from DB for ${accountId}`);
      }
    } catch (error) {
      logger.error(`Error restoring auth state from DB: ${error}`);
    }

    // Either way, return from files (or create fresh)
    const { state, saveCreds } = await useMultiFileAuthState(authPath);
    return { state, saveCreds };
  }

  /**
   * Persist auth state to database (called on creds.update)
   */
  async persistAuthState(accountId: string, state: any, socket: any) {
    try {
      const authPath = path.join(this.authStatesPath, accountId);

      // Read all auth files
      const authState: any = {};

      if (fs.existsSync(authPath)) {
        for (const file of fs.readdirSync(authPath)) {
          if (file.endsWith('.json')) {
            const key = file.replace('.json', '');
            const filePath = path.join(authPath, file);
            const content = fs.readFileSync(filePath, 'utf-8');

            try {
              authState[key] = JSON.parse(content, BufferJSON.reviver);
            } catch (parseError) {
              logger.warn(`Failed to parse ${file}, skipping...`);
            }
          }
        }
      }

      // Save to DB
      await this.prisma.account.update({
        where: { id: accountId },
        data: {
          authState,
          displayName: socket.user?.name,
          profilePicUrl: socket.user?.imgUrl || undefined,
        },
      });

      logger.debug(`Auth state persisted to DB for ${accountId}`);
    } catch (error) {
      logger.error(`Error persisting auth state: ${error}`);
      // Don't throw - this is best-effort backup
    }
  }

  /**
   * Clean up auth files
   */
  cleanupAuthState(accountId: string) {
    try {
      const authPath = path.join(this.authStatesPath, accountId);

      if (fs.existsSync(authPath)) {
        fs.rmSync(authPath, { recursive: true, force: true });
        logger.info(`Cleaned up auth state for ${accountId}`);
      }
    } catch (error) {
      logger.error(`Error cleaning up auth state: ${error}`);
    }
  }
}

// Type definitions
export interface AuthState {
  creds: any;
  keys: any;
}
