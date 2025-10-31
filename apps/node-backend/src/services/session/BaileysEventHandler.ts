import { WAMessage } from '@whiskeysockets/baileys';
import { PrismaClient, MessageType, MessageStatus } from '@prisma/client';
import { logger } from '../../core/logger.js';
import { WebSocketEventEmitter } from '../../websocket/handlers.js';

/**
 * BaileysEventHandler - Processes Baileys/WhatsApp events
 * Saves messages, chats, and emits real-time updates
 */
export class BaileysEventHandler {
  constructor(
    private prisma: PrismaClient,
    private eventEmitter: WebSocketEventEmitter
  ) {}

  /**
   * Handle new incoming/outgoing messages
   */
  async handleNewMessages(accountId: string, messages: WAMessage[]) {
    try {
      for (const msg of messages) {
        await this.processMessage(accountId, msg);
      }
    } catch (error) {
      logger.error('Error handling new messages:', error);
    }
  }

  /**
   * Process a single message
   */
  private async processMessage(accountId: string, msg: WAMessage) {
    try {
      const key = msg.key;
      if (!key?.remoteJid || !key?.id) {
        logger.warn('Invalid message key, skipping...');
        return;
      }

      const remoteJid = key.remoteJid;
      const messageId = key.id;
      const fromMe = key.fromMe || false;

      // Get or create chat
      const chat = await this.getOrCreateChat(accountId, remoteJid);

      // Extract message content
      const { messageType, textContent, mediaUrl } =
        this.extractMessageContent(msg);

      // Check if message already exists
      const existingMsg = await this.prisma.message.findFirst({
        where: {
          accountId,
          messageId,
        },
      });

      if (existingMsg) {
        logger.debug(`Message ${messageId} already exists, skipping...`);
        return;
      }

      // Save message to DB
      const savedMsg = await this.prisma.message.create({
        data: {
          accountId,
          chatId: chat.id,
          remoteJid,
          messageId,
          fromMe,
          fromJid: undefined,
          messageType: messageType as MessageType,
          textContent: textContent || undefined,
          mediaUrl: mediaUrl || undefined,
          timestamp: new Date((msg.messageTimestamp as number) * 1000),
          status: MessageStatus.DELIVERED,
          rawMessage: JSON.stringify(msg),
        },
      });

      logger.info(
        `Saved message ${messageId} to ${remoteJid} (${messageType})`
      );

      // Emit via WebSocket for real-time updates
      this.eventEmitter.emitNewMessage(accountId, {
        id: savedMsg.id,
        messageId: savedMsg.messageId,
        chatId: savedMsg.chatId,
        textContent: savedMsg.textContent,
        messageType: savedMsg.messageType,
        fromMe: savedMsg.fromMe,
        timestamp: savedMsg.timestamp.toISOString(),
      });

      // Update chat metadata
      await this.prisma.chat.update({
        where: { id: chat.id },
        data: {
          lastMessageAt: new Date((msg.messageTimestamp as number) * 1000),
          totalMessages: {
            increment: 1,
          },
        },
      });
    } catch (error) {
      logger.error('Error processing message:', error);
    }
  }

  /**
   * Handle chat updates
   */
  async handleChatsUpdate(accountId: string, chats: any[]) {
    try {
      for (const chat of chats) {
        const jid = chat.key?.remoteJid || chat.id;
        if (!jid) continue;

        const isGroup = jid.endsWith('@g.us');

        const existingChat = await this.prisma.chat.findFirst({
          where: {
            accountId,
            remoteJid: jid,
          },
        });

        if (existingChat) {
          // Update existing chat
          await this.prisma.chat.update({
            where: { id: existingChat.id },
            data: {
              name: chat.name || undefined,
              isArchived: chat.archive || false,
              isPinned: chat.pin || false,
              unreadCount: chat.unreadCount || 0,
            },
          });
        } else {
          // Create new chat
          await this.prisma.chat.create({
            data: {
              accountId,
              remoteJid: jid,
              name: chat.name || undefined,
              isGroup,
              isArchived: chat.archive || false,
              isPinned: chat.pin || false,
              unreadCount: chat.unreadCount || 0,
            },
          });

          logger.info(`Created new chat ${jid} for account ${accountId}`);
        }
      }

      // Emit update via WebSocket
      this.eventEmitter.emitChatUpdate(accountId, {
        action: 'chats_updated',
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Error handling chat updates:', error);
    }
  }

  /**
   * Handle message updates (delivered, read, etc) - Placeholder for now
   */
  async handleMessageUpdates(accountId: string, updates: any[]) {
    try {
      // Baileys message.update event not fully implemented yet
      logger.debug(`Received ${updates.length} message updates`);
    } catch (error) {
      logger.error('Error handling message updates:', error);
    }
  }

  /**
   * Get or create a chat record
   */
  private async getOrCreateChat(accountId: string, remoteJid: string) {
    const isGroup = remoteJid.endsWith('@g.us');

    let chat = await this.prisma.chat.findFirst({
      where: {
        accountId,
        remoteJid,
      },
    });

    if (!chat) {
      chat = await this.prisma.chat.create({
        data: {
          accountId,
          remoteJid,
          isGroup,
        },
      });

      logger.info(`Created chat ${remoteJid} for account ${accountId}`);
    }

    return chat;
  }

  /**
   * Extract message content and type
   */
  private extractMessageContent(
    msg: WAMessage
  ): {
    messageType: string;
    textContent?: string;
    mediaUrl?: string;
  } {
    const msgContent = msg.message as any;

    if (!msgContent) {
      return { messageType: 'UNKNOWN' };
    }

    // Text message
    if (msgContent.conversation) {
      return {
        messageType: 'TEXT',
        textContent: msgContent.conversation,
      };
    }

    if (msgContent.extendedTextMessage) {
      return {
        messageType: 'TEXT',
        textContent: msgContent.extendedTextMessage.text,
      };
    }

    // Image
    if (msgContent.imageMessage) {
      return {
        messageType: 'IMAGE',
      };
    }

    // Video
    if (msgContent.videoMessage) {
      return {
        messageType: 'VIDEO',
      };
    }

    // Audio
    if (msgContent.audioMessage) {
      return {
        messageType: 'AUDIO',
      };
    }

    // Document
    if (msgContent.documentMessage) {
      return {
        messageType: 'DOCUMENT',
        textContent: msgContent.documentMessage.title,
      };
    }

    // Sticker
    if (msgContent.stickerMessage) {
      return {
        messageType: 'STICKER',
      };
    }

    // Location
    if (msgContent.locationMessage) {
      return {
        messageType: 'LOCATION',
      };
    }

    // Contact
    if (msgContent.contactMessage) {
      return {
        messageType: 'CONTACT',
        textContent: msgContent.contactMessage.displayName,
      };
    }

    // Poll
    if (msgContent.pollCreationMessage) {
      return {
        messageType: 'POLL',
      };
    }

    // Reaction
    if (msgContent.reactionMessage) {
      return {
        messageType: 'REACTION',
      };
    }

    return { messageType: 'UNKNOWN' };
  }
}
