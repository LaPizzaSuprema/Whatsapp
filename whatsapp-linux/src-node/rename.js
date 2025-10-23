import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Get the target triple from rustc
const rustInfo = execSync('rustc -vV').toString();
const targetTripleMatch = /host: (\S+)/g.exec(rustInfo);

if (!targetTripleMatch) {
  console.error('Failed to get target triple from rustc');
  process.exit(1);
}

const targetTriple = targetTripleMatch[1];
console.log(`Target triple detected: ${targetTriple}`);

// Define paths
const ext = process.platform === 'win32' ? '.exe' : '';
const sourceBinary = `whatsapp-backend${ext}`;
const targetBinary = `whatsapp-backend-${targetTriple}${ext}`;
const binariesDir = path.join(__dirname, '../src-tauri/binaries');
const targetPath = path.join(binariesDir, targetBinary);

// Create binaries directory if it doesn't exist
if (!fs.existsSync(binariesDir)) {
  console.log(`Creating binaries directory: ${binariesDir}`);
  fs.mkdirSync(binariesDir, { recursive: true });
}

// Check if source binary exists
if (!fs.existsSync(sourceBinary)) {
  console.error(`Source binary not found: ${sourceBinary}`);
  console.error('Make sure to run "npm run build" first');
  process.exit(1);
}

// Move and rename the binary
console.log(`Moving ${sourceBinary} -> ${targetPath}`);
fs.renameSync(sourceBinary, targetPath);

// Make it executable on Unix systems
if (process.platform !== 'win32') {
  fs.chmodSync(targetPath, 0o755);
  console.log('Made binary executable (chmod 755)');
}

console.log('✓ Sidecar binary ready!');
console.log(`  Location: ${targetPath}`);
