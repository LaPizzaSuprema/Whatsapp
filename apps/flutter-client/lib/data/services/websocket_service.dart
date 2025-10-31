import 'package:socket_io_client/socket_io_client.dart' as IO;
import 'package:flutter/foundation.dart';

class WebSocketService {
  late IO.Socket _socket;
  bool _isConnected = false;

  bool get isConnected => _isConnected;

  /// Initialize WebSocket connection
  Future<void> connect(String serverUrl) async {
    try {
      _socket = IO.io(
        serverUrl,
        IO.OptionBuilder()
            .setTransports(['websocket'])
            .disableAutoConnect()
            .build(),
      );

      _setupListeners();
      _socket.connect();
    } catch (e) {
      debugPrint('WebSocket connection error: $e');
      rethrow;
    }
  }

  /// Setup event listeners
  void _setupListeners() {
    _socket.onConnect((_) {
      _isConnected = true;
      debugPrint('WebSocket connected');
    });

    _socket.onDisconnect((_) {
      _isConnected = false;
      debugPrint('WebSocket disconnected');
    });

    _socket.onError((error) {
      debugPrint('WebSocket error: $error');
    });

    _socket.onReconnect((_) {
      _isConnected = true;
      debugPrint('WebSocket reconnected');
    });
  }

  /// Subscribe to account events
  void subscribeToAccount(String accountId) {
    if (!_isConnected) {
      debugPrint('Cannot subscribe: WebSocket not connected');
      return;
    }
    _socket.emit('subscribe:account', accountId);
    debugPrint('Subscribed to account: $accountId');
  }

  /// Unsubscribe from account events
  void unsubscribeFromAccount(String accountId) {
    _socket.emit('unsubscribe:account', accountId);
    debugPrint('Unsubscribed from account: $accountId');
  }

  /// Listen for QR updates
  void onQRUpdate(Function(String qr) callback) {
    _socket.on('qr:update', (data) {
      if (data is Map && data.containsKey('qr')) {
        callback(data['qr'] as String);
      }
    });
  }

  /// Listen for connection status updates
  void onConnectionUpdate(
    Function(String status, String? error) callback,
  ) {
    _socket.on('connection:update', (data) {
      if (data is Map) {
        final status = data['status'] as String?;
        final error = data['error'] as String?;
        if (status != null) {
          callback(status, error);
        }
      }
    });
  }

  /// Listen for new messages
  void onNewMessage(Function(Map<String, dynamic> message) callback) {
    _socket.on('message:new', (data) {
      if (data is Map) {
        callback(Map<String, dynamic>.from(data));
      }
    });
  }

  /// Listen for message status updates
  void onMessageStatusUpdate(
    Function(String messageId, String status) callback,
  ) {
    _socket.on('message:status_update', (data) {
      if (data is Map) {
        final messageId = data['messageId'] as String?;
        final status = data['status'] as String?;
        if (messageId != null && status != null) {
          callback(messageId, status);
        }
      }
    });
  }

  /// Listen for chat updates
  void onChatUpdate(Function(Map<String, dynamic> chat) callback) {
    _socket.on('chat:update', (data) {
      if (data is Map) {
        callback(Map<String, dynamic>.from(data));
      }
    });
  }

  /// Listen for sync progress
  void onSyncProgress(
    Function(int current, int total, String? chatId) callback,
  ) {
    _socket.on('sync:progress', (data) {
      if (data is Map) {
        final current = data['current'] as int?;
        final total = data['total'] as int?;
        final chatId = data['chatId'] as String?;
        if (current != null && total != null) {
          callback(current, total, chatId);
        }
      }
    });
  }

  /// Listen for sync completion
  void onSyncComplete(Function(Map<String, dynamic> summary) callback) {
    _socket.on('sync:complete', (data) {
      if (data is Map) {
        callback(Map<String, dynamic>.from(data));
      }
    });
  }

  /// Send ping (for connection health check)
  void ping() {
    if (_isConnected) {
      _socket.emit('ping');
    }
  }

  /// Listen for pong response
  void onPong(Function(int latency) callback) {
    _socket.on('pong', (data) {
      if (data is Map && data.containsKey('timestamp')) {
        final timestamp = data['timestamp'] as int?;
        if (timestamp != null) {
          final latency = DateTime.now().millisecondsSinceEpoch - timestamp;
          callback(latency);
        }
      }
    });
  }

  /// Disconnect WebSocket
  void disconnect() {
    _socket.disconnect();
    _isConnected = false;
    debugPrint('WebSocket disconnected');
  }

  /// Dispose resources
  void dispose() {
    _socket.dispose();
  }
}
