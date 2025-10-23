import React, { useState, useEffect, useRef } from 'react';
import { useWhatsApp } from '../contexts/WhatsAppContext';
import { Send, Paperclip, Smile, Phone, Video, MoreVertical, MessageCircle } from 'lucide-react';
import { cn } from '../lib/utils';

export const ChatWindow: React.FC = () => {
  const { currentChat, messages, chats, sendMessage } = useWhatsApp();
  const [messageText, setMessageText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const currentChatData = chats.find((chat) => chat.id === currentChat);
  const chatMessages = messages.filter(
    (msg) => msg.from === currentChat || msg.to === currentChat
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim() || !currentChat) return;

    try {
      await sendMessage(currentChat, messageText);
      setMessageText('');
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };

  if (!currentChat) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-50 dark:bg-gray-950">
        <div className="text-center text-gray-500 dark:text-gray-400">
          <MessageCircle className="w-24 h-24 mx-auto mb-4 opacity-50" />
          <h3 className="text-xl font-semibold mb-2">WhatsApp Linux</h3>
          <p>Selecciona un chat para empezar a conversar</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full bg-gray-50 dark:bg-gray-950">
      {/* Chat Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-wa-teal dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-wa-green to-wa-dark flex items-center justify-center text-white font-bold">
            {currentChatData?.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <h3 className="font-semibold text-white">{currentChatData?.name}</h3>
            <p className="text-xs text-gray-200">En línea</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="p-2 hover:bg-wa-dark dark:hover:bg-gray-700 rounded-full transition-colors">
            <Video className="w-5 h-5 text-white" />
          </button>
          <button className="p-2 hover:bg-wa-dark dark:hover:bg-gray-700 rounded-full transition-colors">
            <Phone className="w-5 h-5 text-white" />
          </button>
          <button className="p-2 hover:bg-wa-dark dark:hover:bg-gray-700 rounded-full transition-colors">
            <MoreVertical className="w-5 h-5 text-white" />
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {chatMessages.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500 dark:text-gray-400">
            <p>No hay mensajes. ¡Envía el primero! 👋</p>
          </div>
        ) : (
          <>
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  'flex',
                  msg.fromMe ? 'justify-end' : 'justify-start'
                )}
              >
                <div
                  className={cn(
                    'max-w-[70%] rounded-lg px-4 py-2',
                    msg.fromMe
                      ? 'bg-wa-light dark:bg-wa-dark text-gray-900 dark:text-white'
                      : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white'
                  )}
                >
                  {msg.type !== 'text' && (
                    <div className="text-xs text-gray-600 dark:text-gray-400 mb-1">
                      {msg.type === 'image' && '📷 Imagen'}
                      {msg.type === 'video' && '🎥 Video'}
                      {msg.type === 'audio' && '🎵 Audio'}
                      {msg.type === 'document' && '📎 Documento'}
                    </div>
                  )}
                  <p className="break-words">{msg.message}</p>
                  <div className="flex items-center justify-end gap-1 mt-1">
                    <span className="text-xs text-gray-600 dark:text-gray-400">
                      {new Date(msg.timestamp).toLocaleTimeString('es-MX', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {msg.fromMe && (
                      <svg
                        className="w-4 h-4 text-blue-500"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" />
                      </svg>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800">
        <form onSubmit={handleSendMessage} className="flex items-center gap-2">
          <button
            type="button"
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
          >
            <Smile className="w-6 h-6 text-gray-600 dark:text-gray-400" />
          </button>
          <button
            type="button"
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
          >
            <Paperclip className="w-6 h-6 text-gray-600 dark:text-gray-400" />
          </button>
          <input
            type="text"
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder="Escribe un mensaje..."
            className="flex-1 px-4 py-2 bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white rounded-full focus:outline-none focus:ring-2 focus:ring-wa-green"
          />
          <button
            type="submit"
            disabled={!messageText.trim()}
            className={cn(
              'p-2 rounded-full transition-colors',
              messageText.trim()
                ? 'bg-wa-green hover:bg-wa-dark text-white'
                : 'bg-gray-200 dark:bg-gray-800 text-gray-400 cursor-not-allowed'
            )}
          >
            <Send className="w-6 h-6" />
          </button>
        </form>
      </div>
    </div>
  );
};
