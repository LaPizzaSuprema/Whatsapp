# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

WhatsApp Linux es un cliente de escritorio nativo para WhatsApp construido con **Tauri v2**. Implementa una arquitectura de 3 capas que combina React (frontend), Rust (backend Tauri), y Node.js (sidecar para WhatsApp) comunicándose vía IPC sobre stdin/stdout.

## Development Commands

```bash
# Development (ejecuta Vite + Tauri + Node.js sidecar automáticamente)
cd whatsapp-linux
npm run tauri dev

# Build frontend only
npm run build

# Build producción completa (app + binario)
npm run tauri build

# Compilar sidecar Node.js a binario standalone (src-node/)
cd src-node
npm run build        # Genera whatsapp-backend usando pkg
npm run rename       # Renombra a whatsapp-backend-x86_64-unknown-linux-gnu
```

## Architecture

### 3-Layer Communication Stack

El proyecto usa una arquitectura única de comunicación entre procesos:

```
┌─────────────────────────────────────┐
│  Frontend (React + TypeScript)      │
│  - src/                             │
│  - Vite dev server: localhost:1420  │
└──────────────┬──────────────────────┘
               │ Tauri API (@tauri-apps/api)
               │ invoke() / listen()
               ▼
┌─────────────────────────────────────┐
│  Tauri Backend (Rust)               │
│  - src-tauri/src/lib.rs             │
│  - Maneja proceso sidecar           │
│  - IPC vía stdin/stdout             │
└──────────────┬──────────────────────┘
               │ JSON over stdio
               │ (IPCCommand / IPCEvent)
               ▼
┌─────────────────────────────────────┐
│  Node.js Sidecar                    │
│  - src-node/index.js                │
│  - whatsapp-service.js (Baileys)    │
│  - Ejecuta como proceso separado    │
└─────────────────────────────────────┘
```

### Layer 1: Frontend (src/)

- **src/services/tauri-whatsapp.ts**: Servicio singleton que comunica con Tauri backend
  - Usa `invoke()` para llamar comandos Tauri
  - Usa `listen()` para recibir eventos del sidecar
  - Wrapper sobre la Tauri API para tipado TypeScript

- **src/contexts/WhatsAppContext.tsx**: Context Provider que gestiona estado global
  - Connection state, QR code, mensajes, chats
  - Inicializa el servicio al montar

- **src/components/**: Componentes React
  - `QRAuth.tsx`: Pantalla de autenticación con QR code
  - `MainApp.tsx`: App principal (post-autenticación)
  - `ChatList.tsx` / `ChatWindow.tsx`: UI de mensajería

### Layer 2: Tauri Backend (src-tauri/)

**src-tauri/src/lib.rs**: Core del backend Rust

- **Sidecar Process Management**:
  - En **desarrollo**: Ejecuta `node ../src-node/index.js` directamente
  - En **producción**: Ejecuta binario `whatsapp-backend` empaquetado
  - Gestiona ciclo de vida del proceso child

- **IPC Protocol** (JSON sobre stdin/stdout):
  ```rust
  // Frontend → Tauri → Sidecar
  IPCCommand {
      id: "uuid",
      method: "initialize" | "sendMessage" | "disconnect",
      params: {...}
  }

  // Sidecar → Tauri → Frontend
  IPCEvent {
      type: "event",
      event: "qr" | "connectionState" | "message" | "chats",
      data: {...}
  }
  ```

- **Tauri Commands** (llamables desde frontend):
  - `initialize_whatsapp()`: Inicia sidecar y envía comando initialize
  - `send_whatsapp_message(to, text)`: Envía mensaje
  - `disconnect_whatsapp()`: Desconecta y mata proceso sidecar

- **Event Forwarding**: Lee stdout del sidecar y emite eventos a frontend usando `app.emit()`

### Layer 3: Node.js Sidecar (src-node/)

**src-node/index.js**: Entry point del sidecar
- Lee comandos JSON desde stdin (línea por línea)
- Ejecuta métodos en `WhatsAppService`
- Envía respuestas/eventos por stdout como JSON

**src-node/whatsapp-service.js**: Implementación WhatsApp usando Baileys
- `@whiskeysockets/baileys`: Librería WhatsApp Web (protocol-level)
- Maneja conexión, autenticación (multi-device), mensajes
- Eventos importantes:
  - `connection.update`: Genera QR, maneja reconexión
  - `creds.update`: Guarda credenciales en `auth_info/`
  - `messages.upsert`: Procesa mensajes entrantes

**src-node/package.json**: Build del sidecar
- `npm run build`: Compila a binario standalone usando `@yao-pkg/pkg`
- `npm run rename`: Renombra a formato esperado por Tauri (`whatsapp-backend-x86_64-unknown-linux-gnu`)
- Binario final: `src-tauri/binaries/whatsapp-backend-*`

## Important Details

### Authentication & State

- **WhatsApp credentials**: Guardadas en `src-tauri/auth_info/` (multi-file auth state de Baileys)
- Esta carpeta se crea automáticamente al autenticarse
- Contiene session keys, device info, pre-keys
- **NUNCA** commitear `auth_info/` (ya está en .gitignore)

### Development vs Production

| Aspecto | Development | Production |
|---------|-------------|------------|
| Sidecar execution | `node ../src-node/index.js` | Binario `whatsapp-backend` |
| Auth directory | `src-node/auth_info/` | `src-tauri/auth_info/` |
| Build | Solo frontend (Vite HMR) | Frontend + Rust + Binario sidecar |
| Hot reload | ✅ Frontend only | ❌ |

### IPC Communication Pattern

1. **Frontend inicia conexión**:
   ```typescript
   await tauriWhatsAppService.initialize();
   // Internamente llama: invoke('initialize_whatsapp')
   ```

2. **Tauri spawns sidecar** y envía comando via stdin:
   ```json
   {"id":"uuid","method":"initialize","params":{}}
   ```

3. **Sidecar responde** via stdout:
   ```json
   {"id":"uuid","result":{"success":true},"success":true}
   ```

4. **Sidecar emite eventos** (por ejemplo, QR code):
   ```json
   {"type":"event","event":"qr","data":{"qr":"QR_CODE_STRING"}}
   ```

5. **Tauri recibe stdout**, parsea JSON, y hace `emit()`:
   ```rust
   app.emit("whatsapp:qr", {"qr": "QR_CODE_STRING"})
   ```

6. **Frontend recibe evento**:
   ```typescript
   listen('whatsapp:qr', (event) => {
       setQRCode(event.payload.qr);
   });
   ```

## Build Process

Para crear un release completo:

```bash
# 1. Compilar sidecar Node.js
cd src-node
npm run build
npm run rename
# Esto crea: src-tauri/binaries/whatsapp-backend-x86_64-unknown-linux-gnu

# 2. Build Tauri app
cd ..
npm run tauri build
# Output: src-tauri/target/release/bundle/
```

El binario final incluye:
- Frontend React (bundle Vite en `dist/`)
- Backend Rust compilado
- Sidecar Node.js empaquetado como external binary

## Tech Stack

- **Frontend**: React 19 + TypeScript + Vite 7 + TailwindCSS 4
- **Backend**: Tauri 2 + Rust (tokio async runtime)
- **Sidecar**: Node.js 18+ + Baileys (WhatsApp Web protocol)
- **IPC**: JSON over stdin/stdout + Tauri events
- **Build**: Vite, Cargo, pkg (Node.js to binary)

## Working Directory

El proyecto principal está en `whatsapp-linux/`, que contiene:
- `src/`: Frontend React
- `src-tauri/`: Backend Rust + configuración Tauri
- `src-node/`: Sidecar Node.js + Baileys
