import React, { useState } from 'react';
import { useWhatsApp } from '../contexts/WhatsAppContext';
import { Loader2, Smartphone } from 'lucide-react';

export const QRAuth: React.FC = () => {
  const { connectionState, pairingCode, phoneNumber: connectedPhone, initialize } = useWhatsApp();
  const [phoneNumber, setPhoneNumber] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber || isSubmitting) return;

    setIsSubmitting(true);
    try {
      // Limpiar número: remover espacios, guiones, paréntesis
      const cleanNumber = phoneNumber.replace(/[\s\-\(\)]/g, '');
      await initialize(cleanNumber);
    } catch (error) {
      console.error('Failed to connect:', error);
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-wa-teal to-wa-dark">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl p-8 max-w-md w-full mx-4">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center mb-4">
            <Smartphone className="w-12 h-12 text-wa-green" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
            WhatsApp Linux
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            {pairingCode ? 'Ingresa el código en tu WhatsApp' : 'Conecta tu cuenta de WhatsApp'}
          </p>
        </div>

        <div className="flex flex-col items-center justify-center">
          {/* Formulario de número de teléfono */}
          {connectionState === 'disconnected' && !pairingCode && (
            <form onSubmit={handleConnect} className="w-full space-y-4">
              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Número de teléfono (con código de país)
                </label>
                <input
                  type="tel"
                  id="phone"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+52 55 1234 5678"
                  className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-lg
                             focus:ring-2 focus:ring-wa-green focus:border-transparent
                             dark:bg-gray-800 dark:text-white text-lg"
                  required
                />
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                  Ejemplo: +52 para México, +1 para USA, +34 para España
                </p>
              </div>
              <button
                type="submit"
                disabled={!phoneNumber || isSubmitting}
                className="w-full bg-wa-green hover:bg-wa-green-dark text-white font-semibold py-3 px-4
                           rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? 'Conectando...' : 'Conectar WhatsApp'}
              </button>
            </form>
          )}

          {/* Estado conectando */}
          {(connectionState === 'connecting' || connectionState === 'pairing') && !pairingCode && (
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="w-12 h-12 animate-spin text-wa-green" />
              <p className="text-gray-600 dark:text-gray-400">Generando código...</p>
            </div>
          )}

          {/* Código de emparejamiento */}
          {pairingCode && connectionState === 'pairing' && (
            <div className="flex flex-col items-center gap-6 w-full">
              <div className="bg-gradient-to-br from-wa-green to-wa-teal p-8 rounded-2xl shadow-xl">
                <p className="text-white text-6xl font-bold tracking-widest text-center">
                  {pairingCode}
                </p>
              </div>

              <div className="text-center space-y-3">
                <p className="text-gray-700 dark:text-gray-300 font-semibold text-lg">
                  Sigue estos pasos:
                </p>
                <ol className="text-left text-sm text-gray-600 dark:text-gray-400 space-y-2 bg-gray-50 dark:bg-gray-800 p-4 rounded-lg">
                  <li className="flex items-start gap-2">
                    <span className="font-bold text-wa-green">1.</span>
                    <span>Abre WhatsApp en tu teléfono ({connectedPhone})</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-bold text-wa-green">2.</span>
                    <span>Ve a <strong>Configuración → Dispositivos vinculados</strong></span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-bold text-wa-green">3.</span>
                    <span>Toca <strong className="text-wa-green text-base">Vincular con código</strong></span>
                  </li>
                  <li className="flex items-start gap-2 bg-yellow-50 dark:bg-yellow-900/20 p-2 rounded">
                    <span className="font-bold text-red-600">⚠️</span>
                    <span><strong>NO</strong> uses "Vincular dispositivo" (ese es para QR)</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-bold text-wa-green">4.</span>
                    <span>Ingresa el código manualmente: <strong className="text-wa-green text-base">{pairingCode}</strong></span>
                  </li>
                </ol>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-4">
                  El código es válido por varios minutos
                </p>
              </div>
            </div>
          )}

          {/* Conectado */}
          {connectionState === 'connected' && (
            <div className="flex flex-col items-center gap-4">
              <div className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center">
                <svg
                  className="w-10 h-10 text-white"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
              <p className="text-green-600 dark:text-green-400 font-medium text-lg">
                ¡Conectado exitosamente!
              </p>
            </div>
          )}
        </div>

        <div className="mt-8 pt-6 border-t border-gray-200 dark:border-gray-700">
          <p className="text-xs text-center text-gray-500">
            Esta aplicación usa la API no oficial de WhatsApp Web.
            <br />
            Tu información está segura y encriptada de extremo a extremo.
          </p>
        </div>
      </div>
    </div>
  );
};
