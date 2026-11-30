// Adds a "Show in sign" button after each post, and a floating one next to
// selected text. Selecting text still works if a site changes its layout.
(async () => {
  const SF = globalThis.SignFeed;
  const site = SF.siteFor(location.hostname);
  if (!site) return;
  await SF.waitForConsent();

  const SCAN_DELAY_MS = 400;
  const selector = site.selectors.join(',');
  const panel = SF.createPanel();
  const buttons = new Map(); // post element -> button host
  const settings = await SF.loadSettings();
  const clips = await loadClips();
  let t = SF.translator(settings.uiLang, navigator.language);
  let scanTimer = 0;
  let selectionTimer = 0;
  let floating = null;
  let stopped = false;
  const video = await SF.watchVideos({ site, settings, clips, panel, createButton });

  async function loadClips() {
    try {
      return await (await fetch(chrome.runtime.getURL('signs/clips.json'))).json();
    } catch (error) {
      console.warn('Sign Feed: signs/clips.json could not be read, so words will be fingerspelled.', error);
      return {};
    }
  }

  function createButton(onClick) {
    const host = document.createElement('span');
    host.dataset.signFeed = 'button';
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
      :host { all: initial; display: block; margin: 6px 0; }
      :host([data-floating]) { position: fixed; z-index: 2147483646; margin: 0; }
      button {
        display: inline-flex; align-items: center; gap: 7px; min-height: 36px; padding: 4px 15px 4px 10px;
        border: 1px solid rgb(255 255 255 / 0.5); border-radius: 999px;
        background: #0b2149; color: #ffffff; cursor: pointer; white-space: nowrap;
        box-shadow: 0 2px 8px rgb(11 33 73 / 0.25);
        font: 600 14px/1.4 system-ui, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif;
      }
      svg { flex: none; width: 21px; height: 21px; color: #5fe0d3; }
      button:hover { background: #17407f; }
      button:focus-visible { outline: 3px solid #0b7f86; outline-offset: 3px; }
    `;
    const button = document.createElement('button');
    button.type = 'button';
    button.append(SF.icon('hand'), t('show'));
    button.addEventListener('click', () => onClick(button));
    root.append(style, button);

    // Posts are often inside links, so keep clicks from opening the post.
    for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'keydown', 'keyup']) {
      host.addEventListener(type, (event) => {
        event.stopPropagation();
        // For mousedown, this also keeps the text selected.
        if (type === 'click' || type === 'mousedown') event.preventDefault();
      });
    }
    return host;
  }

  // Anything opened by the user. The video panel won't replace it.
  function openText(text, opener) {
    panel.open(text, { clips, settings, opener });
  }

  function scan() {
    for (const [post, host] of buttons) {
      if (!post.isConnected) {
        host.remove();
        buttons.delete(post);
      }
    }
    if (stopped || !settings.enabled) return;
    for (const post of document.querySelectorAll(selector)) {
      if (post.parentElement?.closest(selector)) continue; // part of a post that has a button
      const existing = buttons.get(post);
      const outer = site.outer ? post.closest(site.outer) : null;
      const hiddenCopy = outer && post.getClientRects().length === 0;
      if (hiddenCopy || SF.tokenize(post.innerText).length === 0) {
        existing?.remove();
        buttons.delete(post);
        continue;
      }
      if (existing?.isConnected) continue;
      // Read the text on click, because sites reuse elements for other posts.
      const host = existing ?? createButton((button) => openText(post.innerText, button));
      (outer ?? post).after(host);
      buttons.set(post, host);
    }
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = 0;
      scan();
    }, SCAN_DELAY_MS);
  }

  function hideFloating() {
    floating?.remove();
    floating = null;
  }

  function updateFloating() {
    // Clicking the floating button can change the selection, so keep it while focused.
    if (floating && document.activeElement === floating) return;
    hideFloating();
    if (stopped || !settings.enabled) return;
    const selection = getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
    const node = selection.anchorNode;
    const element = node instanceof Element ? node : node?.parentElement;
    // Leave out anything being typed, such as a draft or private message.
    if (!element || element.closest('input, textarea, [contenteditable]:not([contenteditable="false"])')) return;
    const text = selection.toString();
    if (SF.tokenize(text).length === 0) return;

    const rect = selection.getRangeAt(0).getBoundingClientRect();
    floating = createButton((button) => openText(text, button));
    floating.dataset.floating = '';
    floating.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - 180))}px`;
    floating.style.top = `${Math.max(8, Math.min(rect.bottom + 8, innerHeight - 48))}px`;
    floating.addEventListener('click', hideFloating);
    document.documentElement.append(floating);
  }

  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributeFilter: ['hidden', 'is-expanded'], // YouTube descriptions opening and closing
  });
  document.addEventListener('selectionchange', () => {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(updateFloating, 250);
  });
  addEventListener('scroll', hideFloating, { capture: true, passive: true });

  // If the extension is reloaded or turned off, stop and say so. Buttons stay on
  // the page, and selecting one shows the message again.
  const heartbeat = setInterval(() => {
    if (SF.isActive()) return;
    stop();
    panel.openUpdated(settings);
  }, 1000);

  function stop() {
    stopped = true;
    clearInterval(heartbeat);
    clearTimeout(scanTimer);
    clearTimeout(selectionTimer);
    observer.disconnect();
    video.stop();
  }

  // Permission was withdrawn. It stays off until the page is refreshed.
  function turnOff() {
    stop();
    hideFloating();
    for (const host of buttons.values()) host.remove();
    buttons.clear();
    panel.close();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (stopped) return;
    if (area === 'local' && 'consent' in changes && changes.consent.newValue !== SF.CONSENT) turnOff();
    if (area !== 'sync') return;
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (Object.hasOwn(SF.DEFAULTS, key)) settings[key] = newValue ?? SF.DEFAULTS[key];
    }
    if (!('enabled' in changes || 'uiLang' in changes)) return;
    // Rebuild the buttons to update their language, or remove them if turned off.
    t = SF.translator(settings.uiLang, navigator.language);
    for (const host of buttons.values()) host.remove();
    buttons.clear();
    hideFloating();
    video.reset();
    if (!settings.enabled) panel.close();
    scan();
  });

  scan();
})();
