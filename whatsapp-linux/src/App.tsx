import React from 'react';
import { WhatsAppProvider, useWhatsApp } from './contexts/WhatsAppContext';
import { QRAuth } from './components/QRAuth';
import { MainApp } from './components/MainApp';

const AppContent: React.FC = () => {
  const { connectionState } = useWhatsApp();

  if (connectionState === 'connected') {
    return <MainApp />;
  }

  return <QRAuth />;
};

function App() {
  return (
    <WhatsAppProvider>
      <AppContent />
    </WhatsAppProvider>
  );
}

export default App;
