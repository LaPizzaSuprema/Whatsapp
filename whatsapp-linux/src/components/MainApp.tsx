import React from 'react';
import { useWhatsApp } from '../contexts/WhatsAppContext';
import { ChatList } from './ChatList';
import { ChatWindow } from './ChatWindow';
import { LogOut, Moon, Sun } from 'lucide-react';

export const MainApp: React.FC = () => {
  const { disconnect } = useWhatsApp();
  const [isDark, setIsDark] = React.useState(false);

  React.useEffect(() => {
    // Check system preference
    const isDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
    setIsDark(isDarkMode);
    document.documentElement.classList.toggle('dark', isDarkMode);
  }, []);

  const toggleTheme = () => {
    setIsDark(!isDark);
    document.documentElement.classList.toggle('dark');
  };

  const handleLogout = async () => {
    if (confirm('¿Estás seguro de que quieres cerrar sesión?')) {
      await disconnect();
    }
  };

  return (
    <div className="flex h-screen">
      {/* Sidebar with Chat List */}
      <div className="w-96 flex flex-col">
        {/* Sidebar Header */}
        <div className="flex items-center justify-between p-4 bg-wa-teal dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
          <h1 className="text-xl font-bold text-white">WhatsApp Linux</h1>
          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="p-2 hover:bg-wa-dark dark:hover:bg-gray-700 rounded-full transition-colors"
              title={isDark ? 'Modo claro' : 'Modo oscuro'}
            >
              {isDark ? (
                <Sun className="w-5 h-5 text-white" />
              ) : (
                <Moon className="w-5 h-5 text-white" />
              )}
            </button>
            <button
              onClick={handleLogout}
              className="p-2 hover:bg-wa-dark dark:hover:bg-gray-700 rounded-full transition-colors"
              title="Cerrar sesión"
            >
              <LogOut className="w-5 h-5 text-white" />
            </button>
          </div>
        </div>
        <ChatList />
      </div>

      {/* Main Chat Window */}
      <ChatWindow />
    </div>
  );
};
