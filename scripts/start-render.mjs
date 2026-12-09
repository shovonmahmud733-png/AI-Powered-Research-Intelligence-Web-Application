import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const nextBin = path.resolve(__dirname, '..', 'node_modules', 'next', 'dist', 'bin', 'next');

const port = process.env.PORT || '10000';
const hostname = process.env.HOSTNAME || '0.0.0.0';

console.log(`[RENDER-START] Starting Research Intelligence Backend on http://${hostname}:${port}`);

const child = spawn(process.execPath, [nextBin, 'start', '-H', hostname, '-p', port], {
  stdio: 'inherit',
  env: process.env,
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 0);
  }
});
