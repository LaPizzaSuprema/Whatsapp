# WhatsApp Linux Client - Flutter Frontend

Modern Flutter desktop application for WhatsApp on Linux.

## Requirements

- Flutter SDK 3.2.0+
- Dart SDK 3.2.0+
- Linux development libraries

### Install Flutter

```bash
# Clone Flutter
git clone https://github.com/flutter/flutter.git -b stable
export PATH="$PATH:$HOME/flutter/bin"

# Verify installation
flutter doctor
```

### Install Linux dependencies

```bash
# Ubuntu/Debian
sudo apt-get install -y \
  libgtk-3-0 \
  libglib2.0-0 \
  libsqlite3-0 \
  libx11-6 \
  libx11-xcb1 \
  libxcb1 \
  libxrandr2 \
  libxrender1

# Fedora
sudo dnf install -y \
  gtk3 \
  glib2 \
  sqlite \
  libX11 \
  libxcb \
  libxrandr \
  libxrender

# Arch
sudo pacman -S \
  gtk3 \
  glib2 \
  sqlite \
  libx11 \
  libxcb \
  libxrandr \
  libxrender
```

## Development

### Get dependencies

```bash
flutter pub get
```

### Run in debug mode

```bash
flutter run -d linux
```

### Run specific configuration

```bash
# Debug
flutter run -d linux --debug

# Release (optimized)
flutter run -d linux --release

# Profile (performance testing)
flutter run -d linux --profile
```

## Build

### Debug build

```bash
flutter build linux --debug
```

### Release build (optimized)

```bash
flutter build linux --release
```

Output will be in `build/linux/x64/release/bundle/`

## Code Generation

This project uses code generation for:
- Riverpod providers
- Freezed models
- JSON serialization
- Drift database

Run code generation:

```bash
dart run build_runner build
```

Watch for changes:

```bash
dart run build_runner watch
```

## Project Structure

```
lib/
├── core/                      # Core utilities
│   ├── theme/                 # App themes
│   ├── providers/             # Shared Riverpod providers
│   └── utils/                 # Utilities
├── data/                      # Data layer
│   ├── datasources/           # Remote/local data sources
│   ├── models/                # Data models
│   └── repositories/          # Repository implementations
├── domain/                    # Domain layer
│   ├── entities/              # Domain entities
│   └── repositories/          # Repository interfaces
└── presentation/              # Presentation layer
    ├── providers/             # Screen-specific providers
    ├── screens/               # Screen widgets
    └── widgets/               # Reusable widgets
```

## Performance Tips

- Use `const` constructors
- Use `Riverpod` for state management (auto-dispose unused providers)
- Use `Drift` for local database (type-safe)
- Profile with DevTools: `flutter pub global activate devtools && devtools`

## Debugging

### Enable Flutter logs

```bash
flutter run -v
```

### DevTools

```bash
flutter pub global activate devtools
devtools
```

Then open `http://localhost:9100`

## Testing

```bash
flutter test
```

## Distribution

See root `README.md` for packaging instructions (AppImage, Snap, Flatpak).
