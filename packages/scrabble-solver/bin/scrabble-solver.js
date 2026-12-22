#!/usr/bin/env node

const { spawn } = require('child_process');
const path = require('path');
const { setTimeout: delay } = require('timers/promises');

const PORT = 3333;
const APP_URL = `http://localhost:${PORT}`;
const POLL_INTERVAL_MS = 250;
const POLL_TIMEOUT_MS = 5_000;

const server = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '-p', String(PORT)], {
  cwd: path.join(__dirname, '..'),
  stdio: 'inherit',
});

process.on('SIGINT', forwardSignal);
process.on('SIGTERM', forwardSignal);
server.on('exit', exitWithServer);

openBrowser().catch(reportBrowserFailure);

function forwardSignal(signal) {
  server.kill(signal);
}

function exitWithServer(code) {
  process.exit(code ?? 1);
}

async function openBrowser() {
  const { default: open } = await import('open');

  await waitForApp();
  await open(APP_URL);
}

async function waitForApp() {
  while (!(await isAppReady())) {
    await delay(POLL_INTERVAL_MS);
  }
}

async function isAppReady() {
  try {
    const { ok } = await fetch(APP_URL, { method: 'HEAD', signal: AbortSignal.timeout(POLL_TIMEOUT_MS) });
    return ok;
  } catch {
    return false;
  }
}

function reportBrowserFailure(error) {
  console.error(`Cannot open the browser: ${error.message}`);
  console.log(`Open ${APP_URL} in your browser`);
}
