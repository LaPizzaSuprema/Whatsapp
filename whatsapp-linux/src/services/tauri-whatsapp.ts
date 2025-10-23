import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

// Type definitions matching backend
export interface WhatsAppMessage {
  id: string;
  from: string;
  to: string;
  message: string;
  timestamp: number;
  fromMe: boolean;
  type: 'text' | 'image' | 'video' | 'audio' | 'document';
}

export interface Chat {
  id: string;
  name: string;
  lastMessage?: string;
  timestamp?: number;
  unreadCount?: number;
  profilePic?: string;
}

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'qr' | 'pairing';

// Event payloads
interface QREvent {
  qr: string;
}

interface PairingCodeEvent {
  code: string;
  phoneNumber: string;
}

interface ConnectionStateEvent {
  state: ConnectionState;
}

interface ChatsEvent {
  chats: Chat[];
}

class TauriWhatsAppService {
  private qrCallback: ((qr: string) => void) | null = null;
  private pairingCodeCallback: ((code: string, phoneNumber: string) => void) | null = null;
  private messageCallback: ((message: WhatsAppMessage) => void) | null = null;
  private connectionCallback: ((state: ConnectionState) => void) | null = null;
  private chatsCallback: ((chats: Chat[]) => void) | null = null;
  private unlisteners: UnlistenFn[] = [];

  /**
   * Initialize WhatsApp connection via Tauri sidecar
   * @param phoneNumber - Phone number for pairing code (optional)
   */
  async initialize(phoneNumber?: string): Promise<void> {
    // Set up event listeners first
    await this.setupEventListeners();

    // Invoke Tauri command to start sidecar with phone number
    await invoke('initialize_whatsapp', { phoneNumber });
  }

  /**
   * Set up listeners for events from the sidecar
   */
  private async setupEventListeners(): Promise<void> {
    // Listen for QR code events
    const unlistenQR = await listen<QREvent>('whatsapp:qr', (event) => {
      if (this.qrCallback && event.payload.qr) {
        this.qrCallback(event.payload.qr);
      }
    });
    this.unlisteners.push(unlistenQR);

    // Listen for pairing code events
    const unlistenPairingCode = await listen<PairingCodeEvent>('whatsapp:pairingCode', (event) => {
      if (this.pairingCodeCallback && event.payload.code) {
        this.pairingCodeCallback(event.payload.code, event.payload.phoneNumber);
      }
    });
    this.unlisteners.push(unlistenPairingCode);

    // Listen for connection state changes
    const unlistenState = await listen<ConnectionStateEvent>('whatsapp:connectionState', (event) => {
      if (this.connectionCallback && event.payload.state) {
        this.connectionCallback(event.payload.state);
      }
    });
    this.unlisteners.push(unlistenState);

    // Listen for incoming messages
    const unlistenMessage = await listen<WhatsAppMessage>('whatsapp:message', (event) => {
      if (this.messageCallback && event.payload) {
        this.messageCallback(event.payload);
      }
    });
    this.unlisteners.push(unlistenMessage);

    // Listen for chat list updates
    const unlistenChats = await listen<ChatsEvent>('whatsapp:chats', (event) => {
      if (this.chatsCallback && event.payload.chats) {
        this.chatsCallback(event.payload.chats);
      }
    });
    this.unlisteners.push(unlistenChats);
  }

  /**
   * Send a text message
   */
  async sendMessage(to: string, text: string): Promise<void> {
    await invoke('send_whatsapp_message', { to, text });
  }

  /**
   * Disconnect from WhatsApp
   */
  async disconnect(): Promise<void> {
    await invoke('disconnect_whatsapp');

    // Clean up event listeners
    for (const unlisten of this.unlisteners) {
      unlisten();
    }
    this.unlisteners = [];

    // Reset callbacks
    this.qrCallback = null;
    this.pairingCodeCallback = null;
    this.messageCallback = null;
    this.connectionCallback = null;
    this.chatsCallback = null;
  }

  // Callback registration methods
  onQR(callback: (qr: string) => void): void {
    this.qrCallback = callback;
  }

  onPairingCode(callback: (code: string, phoneNumber: string) => void): void {
    this.pairingCodeCallback = callback;
  }

  onMessage(callback: (message: WhatsAppMessage) => void): void {
    this.messageCallback = callback;
  }

  onConnectionState(callback: (state: ConnectionState) => void): void {
    this.connectionCallback = callback;
  }

  onChats(callback: (chats: Chat[]) => void): void {
    this.chatsCallback = callback;
  }
}

export const tauriWhatsAppService = new TauriWhatsAppService();
