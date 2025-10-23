import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  tauriWhatsAppService,
  WhatsAppMessage,
  Chat,
  ConnectionState,
} from '../services/tauri-whatsapp';

interface WhatsAppContextType {
  connectionState: ConnectionState;
  qrCode: string | null;
  pairingCode: string | null;
  phoneNumber: string | null;
  messages: WhatsAppMessage[];
  chats: Chat[];
  currentChat: string | null;
  initialize: (phoneNumber?: string) => Promise<void>;
  sendMessage: (to: string, text: string) => Promise<void>;
  setCurrentChat: (chatId: string | null) => void;
  disconnect: () => Promise<void>;
}

const WhatsAppContext = createContext<WhatsAppContextType | undefined>(undefined);

export const WhatsAppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [phoneNumber, setPhoneNumber] = useState<string | null>(null);
  const [messages, setMessages] = useState<WhatsAppMessage[]>([]);
  const [chats, setChats] = useState<Chat[]>([]);
  const [currentChat, setCurrentChat] = useState<string | null>(null);

  useEffect(() => {
    // Set up callbacks for events from Tauri sidecar
    tauriWhatsAppService.onQR((qr) => {
      setQrCode(qr);
    });

    tauriWhatsAppService.onPairingCode((code, phone) => {
      setPairingCode(code);
      setPhoneNumber(phone);
    });

    tauriWhatsAppService.onConnectionState((state) => {
      setConnectionState(state);
      if (state === 'connected') {
        setQrCode(null);
        setPairingCode(null);
      }
    });

    tauriWhatsAppService.onMessage((message) => {
      setMessages((prev) => [...prev, message]);
    });

    tauriWhatsAppService.onChats((chatList) => {
      setChats(chatList);
    });
  }, []);

  const initialize = async (phoneNumber?: string) => {
    try {
      setConnectionState('connecting');
      if (phoneNumber) {
        setPhoneNumber(phoneNumber);
      }
      await tauriWhatsAppService.initialize(phoneNumber);
    } catch (error) {
      console.error('Failed to initialize WhatsApp:', error);
      setConnectionState('disconnected');
    }
  };

  const sendMessage = async (to: string, text: string) => {
    try {
      await tauriWhatsAppService.sendMessage(to, text);
    } catch (error) {
      console.error('Failed to send message:', error);
      throw error;
    }
  };

  const disconnect = async () => {
    await tauriWhatsAppService.disconnect();
    setConnectionState('disconnected');
    setQrCode(null);
    setPairingCode(null);
    setPhoneNumber(null);
    setMessages([]);
    setChats([]);
    setCurrentChat(null);
  };

  return (
    <WhatsAppContext.Provider
      value={{
        connectionState,
        qrCode,
        pairingCode,
        phoneNumber,
        messages,
        chats,
        currentChat,
        initialize,
        sendMessage,
        setCurrentChat,
        disconnect,
      }}
    >
      {children}
    </WhatsAppContext.Provider>
  );
};

export const useWhatsApp = (): WhatsAppContextType => {
  const context = useContext(WhatsAppContext);
  if (!context) {
    throw new Error('useWhatsApp must be used within a WhatsAppProvider');
  }
  return context;
};
