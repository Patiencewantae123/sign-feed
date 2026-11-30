// Passes messages between video pages and the worker that runs the AI models.

const IDLE_MS = 60_000; // then close, to free the memory the models use
const worker = new Worker('worker.js', { type: 'module' });
const ports = new Map();
let nextId = 1;
let idleTimer = 0;

function closeWhenIdle() {
  clearTimeout(idleTimer);
  if (ports.size > 0) return;
  idleTimer = setTimeout(() => {
    if (ports.size === 0) chrome.runtime.sendMessage({ type: 'sign-feed-ai-close' });
  }, IDLE_MS);
}

function sendToAll(message) {
  for (const port of ports.values()) port.postMessage(message);
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'sign-feed-ai' || port.sender?.id !== chrome.runtime.id) return;
  const id = nextId++;
  ports.set(id, port);
  clearTimeout(idleTimer);
  port.onMessage.addListener((message) => worker.postMessage({ ...message, id }));
  port.onDisconnect.addListener(() => {
    ports.delete(id);
    worker.postMessage({ type: 'close', id });
    closeWhenIdle();
  });
});

worker.addEventListener('message', ({ data: { id, ...message } }) => {
  if (id === undefined) sendToAll(message);
  else ports.get(id)?.postMessage(message);
});

worker.addEventListener('error', (event) => {
  console.error('Sign Feed: the video reader stopped.', event.message);
  sendToAll({ type: 'status', speech: 'failed', screen: 'failed', percent: 0 });
});

closeWhenIdle();
