import 'dotenv/config';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const port = Number(process.env.PORT || 3000);
const children = [];
let stopping = false;

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw Error(`Invalid PORT value: ${process.env.PORT}`);
}

async function isCampusPathApiRunning(candidatePort) {
  try {
    const response = await fetch(`http://127.0.0.1:${candidatePort}/api/health`, {
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return false;
    const body = await response.json();
    return body.service === 'campuspath' && body.apiVersion === 'social-feed-v1';
  } catch {
    return false;
  }
}

function isPortAvailable(candidatePort) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', (error) => {
      if (error.code === 'EADDRINUSE') resolve(false);
      else reject(error);
    });
    probe.listen(candidatePort, '127.0.0.1', () => {
      probe.close((error) => {
        if (error) reject(error);
        else resolve(true);
      });
    });
  });
}

function findAvailablePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const availablePort = probe.address().port;
      probe.close((error) => {
        if (error) reject(error);
        else resolve(availablePort);
      });
    });
  });
}

function stopChildren() {
  stopping = true;
  for (const child of children) {
    if (child.exitCode === null) child.kill();
  }
}

function start(name, script, args = [], nodeOptions = [], environment = process.env) {
  const child = spawn(process.execPath, [...nodeOptions, script, ...args], { stdio: 'inherit', env: environment });
  children.push(child);
  child.once('error', (error) => {
    console.error(`[dev] Could not start ${name}: ${error.message}`);
    stopChildren();
    process.exitCode = 1;
  });
  child.once('exit', (code, signal) => {
    if (stopping) return;
    if (code !== 0) {
      console.error(`[dev] ${name} exited${signal ? ` after ${signal}` : ` with code ${code}`}.`);
      stopChildren();
      process.exitCode = code || 1;
    }
  });
}

process.once('SIGINT', () => {
  process.exitCode = 130;
  stopChildren();
});
process.once('SIGTERM', () => {
  process.exitCode = 143;
  stopChildren();
});

const root = path.dirname(fileURLToPath(import.meta.url));
let apiPort = port;
let apiAlreadyRunning = await isCampusPathApiRunning(apiPort);

if (apiAlreadyRunning) {
  console.log(`[dev] Reusing the current CampusPath API on port ${apiPort}.`);
} else if (!(await isPortAvailable(apiPort))) {
  const fallbackPort = port === 65535 ? port - 1 : port + 1;
  if (await isCampusPathApiRunning(fallbackPort)) {
    apiPort = fallbackPort;
    apiAlreadyRunning = true;
    console.log(`[dev] Reusing the current CampusPath API on fallback port ${apiPort}.`);
  } else if (await isPortAvailable(fallbackPort)) {
    apiPort = fallbackPort;
    console.warn(`[dev] Port ${port} is occupied by an older or unrelated service; starting the current API on ${apiPort}.`);
  } else {
    apiPort = await findAvailablePort();
    console.warn(`[dev] Configured API ports are occupied; starting the current API on ${apiPort}.`);
  }
}

const childEnvironment = {
  ...process.env,
  PORT: String(apiPort),
  CAMPUSPATH_API_PORT: String(apiPort),
};
if (!apiAlreadyRunning) {
  start('API server', path.join(root, 'server', 'index.js'), [], ['--watch'], childEnvironment);
}
start('Vite', path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), [
  '--config',
  'vite.config.js',
], [], childEnvironment);
