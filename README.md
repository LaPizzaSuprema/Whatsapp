# WhatsApp Linux Client 🚀

Advanced WhatsApp client for Linux with multi-account support, automation, and deep Linux integration.

## Features

- **Multi-Account**: Manage unlimited WhatsApp accounts simultaneously
- **Incremental Sync**: Smart sync that only downloads new messages (no full reloads)
- **Auto-Responses & Chatbots**: Create automated responses and chatbots
- **Scheduled Messages**: Schedule messages for later
- **Custom Themes**: Personalize your interface with custom themes
- **Deep Linux Integration**: Native notifications, system tray, global hotkeys

## Tech Stack

### Backend
- Node.js 20 LTS + TypeScript
- Baileys (WhatsApp API)
- Express + Socket.io
- Prisma ORM + PostgreSQL
- Pino (logging)
- BullMQ + Redis (message queue)

### Frontend
- Flutter Desktop
- Riverpod (state management)
- Dio + Socket.io client
- Drift (SQLite cache)

## Project Structure

```
whatsapp-linux-client/
├── apps/
│   ├── flutter-client/       # Frontend Flutter app
│   └── node-backend/         # Backend Baileys API
├── packages/
│   └── shared-types/         # Shared TypeScript types
├── infrastructure/           # Docker, scripts
├── package.json             # Root package
└── pnpm-workspace.yaml
```

## Getting Started

### Prerequisites
- Node.js 20+
- PNPM
- Flutter SDK
- PostgreSQL 15+
- Linux (Ubuntu 22.04+, Fedora 38+, Arch, etc)

### Installation

```bash
# Install dependencies
pnpm install

# Setup backend
cd apps/node-backend
pnpm db:push  # Create database

# Start development
pnpm dev
```

## Development

### Backend Development
```bash
pnpm backend:dev
```

### Frontend Development
```bash
pnpm flutter:dev
```

### Build

```bash
# Build all
pnpm build

# Build specific app
pnpm --filter node-backend build
pnpm --filter flutter-client build
```

## Roadmap

- **Phase 1**: MVP (multi-account, basic sync, notifications)
- **Phase 2**: Advanced automation (chatbots, scheduled messages)
- **Phase 3**: Performance optimization & distribution

## Security & Legal

⚠️ This project uses the Baileys library which is a reverse-engineered WhatsApp API.
Use responsibly and in accordance with WhatsApp's Terms of Service.

## License

MIT

## Author

Steve (@zenarios)
