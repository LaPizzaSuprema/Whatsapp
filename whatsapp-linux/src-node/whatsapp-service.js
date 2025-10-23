import makeWASocket, { DisconnectReason, useMultiFileAuthState } from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';

class WhatsAppService {
  constructor() {
    this.sock = null;
    this.connectionState = 'disconnected';
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 3000; // 3 segundos inicial
    this.phoneNumber = null; // Número de teléfono para pairing
    this.usePairingCode = true; // Usar pairing code por defecto
    this.isPairing = false; // Flag para indicar que estamos en proceso de pairing
    this.pairingCodeGenerated = null; // Almacenar el código generado
  }

  async initialize(phoneNumber = null) {
    // Si se proporciona número, usar pairing code
    if (phoneNumber) {
      this.phoneNumber = phoneNumber;
      this.usePairingCode = true;
    }
    // Cambiar a 'debug' temporalmente para ver errores de Baileys
    const logger = pino({ level: 'debug' });

    // Use multi-file auth state
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');

    // Guardar state para verificar si está registrado
    this.authState = state;

    this.sock = makeWASocket({
      auth: state,
      logger,
      printQRInTerminal: false,
      // Browser info personalizado para evitar detección
      browser: ['WhatsApp Linux Client', 'Chrome', '120.0.0'],
      // Opciones de conexión mejoradas
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      keepAliveIntervalMs: 10000,
      // Configuración de reconexión
      retryRequestDelayMs: 250,
      maxMsgRetryCount: 5,
      // Más configuraciones
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });

    // Handle connection updates
    this.sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      // DEBUG: Log completo del update
      console.error('[DEBUG] connection.update:', JSON.stringify({
        connection,
        hasQR: !!qr,
        qrLength: qr?.length || 0,
        hasLastDisconnect: !!lastDisconnect,
        errorCode: lastDisconnect?.error?.output?.statusCode,
        errorMessage: lastDisconnect?.error?.message,
      }));

      // Solicitar pairing code cuando connection === 'connecting' (según docs de Baileys)
      if (connection === 'connecting' && this.usePairingCode && this.phoneNumber &&
          !this.authState?.creds?.registered && !this.pairingCodeGenerated) {
        console.error('[DEBUG] Connection is connecting, requesting pairing code for:', this.phoneNumber);

        try {
          // Limpiar número: remover "+" según formato E.164 requerido por Baileys
          const cleanNumber = this.phoneNumber.replace(/^\+/, '');
          console.error('[DEBUG] Cleaned number (without +):', cleanNumber);

          const code = await this.sock.requestPairingCode(cleanNumber);
          console.error('[DEBUG] Pairing code generated:', code);

          this.connectionState = 'pairing';
          this.isPairing = true;
          this.pairingCodeGenerated = code;
          this.reconnectAttempts = 0;

          // Emitir código de emparejamiento
          this.emit('pairingCode', { code, phoneNumber: this.phoneNumber });
          this.emit('connectionState', { state: this.connectionState });
          console.error('[DEBUG] Pairing code events emitted');
        } catch (error) {
          console.error('[ERROR] Failed to generate pairing code:', error);
          this.isPairing = false;
          this.emit('connectionState', { state: 'disconnected' });
        }
      }

      // Manejo de QR code (solo si no usamos pairing code)
      if (qr && !this.usePairingCode) {
        console.error('[DEBUG] QR Code generated! Length:', qr.length);
        this.connectionState = 'qr';
        this.reconnectAttempts = 0; // Reset intentos cuando hay QR

        // Emitir eventos
        this.emit('qr', { qr });
        this.emit('connectionState', { state: this.connectionState });
        console.error('[DEBUG] QR events emitted to stdout');
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const errorMsg = lastDisconnect?.error?.message || 'Unknown error';
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

        console.error('[ERROR] Connection closed:', {
          statusCode,
          errorMsg,
          shouldReconnect,
          isPairing: this.isPairing,
          reconnectAttempts: this.reconnectAttempts,
          maxAttempts: this.maxReconnectAttempts,
        });

        // NO reconectar si estamos esperando que el usuario ingrese el pairing code
        if (this.isPairing) {
          console.error('[INFO] Pairing in progress, NOT reconnecting. Waiting for user to enter code.');
          return;
        }

        if (shouldReconnect && this.reconnectAttempts < this.maxReconnectAttempts) {
          this.reconnectAttempts++;
          this.connectionState = 'connecting';
          this.emit('connectionState', { state: this.connectionState });

          // Delay exponencial: 3s, 6s, 12s, 24s, 48s
          const delay = Math.min(this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1), 60000);
          console.error(`[INFO] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);

          await new Promise(resolve => setTimeout(resolve, delay));
          await this.initialize();
        } else {
          this.connectionState = 'disconnected';
          this.emit('connectionState', { state: this.connectionState });

          if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            console.error('[ERROR] Max reconnect attempts reached. Giving up.');
          }
        }
      } else if (connection === 'open') {
        this.connectionState = 'connected';
        this.reconnectAttempts = 0; // Reset intentos al conectar
        this.isPairing = false; // Reset pairing flag
        this.pairingCodeGenerated = null; // Reset pairing code
        this.emit('connectionState', { state: this.connectionState });
        console.error('[SUCCESS] WhatsApp connected!');
        await this.loadChats();
      }
    });

    // Handle credentials update
    this.sock.ev.on('creds.update', saveCreds);

    // Handle incoming messages
    this.sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type === 'notify') {
        for (const msg of messages) {
          if (!msg.message) continue;

          const messageData = {
            id: msg.key.id || '',
            from: msg.key.remoteJid || '',
            to: msg.key.participant || msg.key.remoteJid || '',
            message: this.extractMessageText(msg.message),
            timestamp: Number(msg.messageTimestamp) * 1000,
            fromMe: msg.key.fromMe || false,
            type: this.getMessageType(msg.message),
          };

          this.emit('message', messageData);
        }
      }
    });
  }

  extractMessageText(message) {
    if (message.conversation) return message.conversation;
    if (message.extendedTextMessage?.text) return message.extendedTextMessage.text;
    if (message.imageMessage?.caption) return message.imageMessage.caption || '[Image]';
    if (message.videoMessage?.caption) return message.videoMessage.caption || '[Video]';
    if (message.documentMessage?.fileName) return `[Document: ${message.documentMessage.fileName}]`;
    if (message.audioMessage) return '[Audio]';
    return '[Message]';
  }

  getMessageType(message) {
    if (message.imageMessage) return 'image';
    if (message.videoMessage) return 'video';
    if (message.audioMessage) return 'audio';
    if (message.documentMessage) return 'document';
    return 'text';
  }

  async loadChats() {
    if (!this.sock) return;

    try {
      const chatList = [];

      // Get all group chats
      const groups = await this.sock.groupFetchAllParticipating?.();
      if (groups) {
        for (const [id, group] of Object.entries(groups)) {
          chatList.push({
            id,
            name: group.subject || 'Unknown Group',
            lastMessage: '',
            timestamp: 0,
            unreadCount: 0,
          });
        }
      }

      this.emit('chats', { chats: chatList });
    } catch (error) {
      console.error('Error loading chats:', error);
    }
  }

  async sendMessage(to, text) {
    if (!this.sock) throw new Error('WhatsApp not initialized');
    await this.sock.sendMessage(to, { text });
  }

  async disconnect() {
    if (this.sock) {
      await this.sock.logout();
      this.sock = null;
      this.connectionState = 'disconnected';
    }
  }

  emit(event, data) {
    // Send event to parent process via stdout
    const message = {
      type: 'event',
      event,
      data,
    };
    const jsonString = JSON.stringify(message);

    console.error(`[DEBUG] Emitting event "${event}":`, jsonString.substring(0, 100) + '...');
    console.log(jsonString);

    // Forzar flush de stdout para asegurar que el mensaje llegue inmediatamente
    if (process.stdout.write('')) {
      // stdout está listo
    }
  }
}

export default WhatsAppService;
