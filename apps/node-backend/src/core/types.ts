// API Response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

// Session types
export interface SessionCreateRequest {
  phoneNumber: string;
}

export interface QRResponse {
  accountId: string;
  qr: string;
  timestamp: string;
}

export interface SessionResponse {
  id: string;
  phoneNumber: string;
  displayName?: string;
  status: string;
  createdAt: string;
  connectedAt?: string;
}

// Message types
export interface MessageSendRequest {
  accountId: string;
  chatId: string;
  textContent: string;
}

export interface ChatResponse {
  id: string;
  remoteJid: string;
  name?: string;
  isGroup: boolean;
  unreadCount: number;
  lastMessageAt?: string;
}

export interface MessageResponse {
  id: string;
  messageId: string;
  chatId: string;
  fromMe: boolean;
  messageType: string;
  textContent?: string;
  timestamp: string;
  status: string;
}

// Sync types
export interface SyncRequest {
  chatId: string;
  limit?: number;
}

export interface SyncResponse {
  newCount: number;
  hasMore: boolean;
  lastSyncCursor?: string;
}
