#!/usr/bin/env node

import readline from 'readline';
import WhatsAppService from './whatsapp-service.js';

// Create WhatsApp service instance
const whatsapp = new WhatsAppService();

// Setup readline interface for stdin/stdout communication
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false
});

// Handle incoming commands from parent process
rl.on('line', async (line) => {
  try {
    const command = JSON.parse(line);
    await handleCommand(command);
  } catch (error) {
    sendResponse({
      id: null,
      error: error.message,
      success: false,
    });
  }
});

async function handleCommand(command) {
  const { id, method, params } = command;

  try {
    let result = null;

    switch (method) {
      case 'initialize':
        const { phoneNumber } = params || {};
        await whatsapp.initialize(phoneNumber);
        result = { success: true };
        break;

      case 'sendMessage':
        const { to, text } = params;
        await whatsapp.sendMessage(to, text);
        result = { success: true };
        break;

      case 'disconnect':
        await whatsapp.disconnect();
        result = { success: true };
        break;

      case 'getConnectionState':
        result = { state: whatsapp.connectionState };
        break;

      default:
        throw new Error(`Unknown method: ${method}`);
    }

    sendResponse({
      id,
      result,
      success: true,
    });
  } catch (error) {
    sendResponse({
      id,
      error: error.message,
      success: false,
    });
  }
}

function sendResponse(response) {
  console.log(JSON.stringify(response));
}

// Handle process termination
process.on('SIGINT', async () => {
  await whatsapp.disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await whatsapp.disconnect();
  process.exit(0);
});

// Signal that the sidecar is ready
console.error('[WhatsApp Sidecar] Started and ready');
