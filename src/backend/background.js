importScripts('/src/shared/settings.js');

// Listeners must be added each time the service worker starts.
SignFeed.mirrorAgreement();

// Ask for permission after it's installed, or after an update that needs new
// permission.
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (!['install', 'update'].includes(reason) || (await SignFeed.hasConsent())) return;
  chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/welcome.html') });
});

// Opens and closes the hidden page that runs the AI models. Video sound and
// pictures don't pass through here: they go straight to that page.

const PAGE = 'src/backend/offscreen.html';
let opening = null;

async function open() {
  const pages = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (pages.length > 0) return;
  opening ??= chrome.offscreen
    .createDocument({
      url: PAGE,
      reasons: ['WORKERS'],
      justification: 'Reads speech and on-screen text in videos on this device.',
    })
    .finally(() => { opening = null; });
  await opening;
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (message?.type === 'sign-feed-ai-open') {
    open().then(() => reply({ ok: true }), (error) => reply({ ok: false, error: String(error) }));
    return true; // reply later
  }
  if (message?.type === 'sign-feed-ai-close') chrome.offscreen.closeDocument().catch(() => {});
  return false;
});
