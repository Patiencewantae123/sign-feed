// Says what Sign Feed reads, and asks for permission before it reads anything.
// Then it offers to set up video reading, which needs its own permission.
(async () => {
  const SF = globalThis.SignFeed;
  const { uiLang } = await SF.loadSettings();
  const language = document.getElementById('language');
  const result = document.getElementById('result');
  const ask = document.getElementById('ask');
  const setup = document.getElementById('setup');
  const setupAsk = document.getElementById('setupAsk');
  const setupStatus = document.getElementById('setupStatus');
  const setupBar = document.getElementById('setupBar');
  const setupRetry = document.getElementById('setupRetry');
  let setupMessages = []; // [key, values]
  let port = null; // connected to the AI while it gets ready
  let t = SF.translator(uiLang, navigator.language);
  let message = null;

  // Spells "sign" in the page's language, as an example.
  function drawExample() {
    const word = t.lang === 'ko' ? { text: '수어', lang: 'ko' } : { text: 'sign', lang: 'en' };
    const letters = SF.spell(word).map(({ letter }) => ({ letter, ...SF.letterImage(word.lang, letter) }));
    document.getElementById('spell').replaceChildren(...letters.map(({ letter, image }) => {
      const glyph = letter.toUpperCase();
      const picture = Object.assign(new Image(), { src: `../../${image}`, alt: `${t(word.lang)}: ${glyph}` });
      const label = Object.assign(document.createElement('span'), { textContent: glyph });
      label.setAttribute('aria-hidden', 'true');
      const item = document.createElement('li');
      item.append(picture, label);
      return item;
    }));
    const { credit, licence, licenceUrl, status } = letters[0];
    const parts = [`${t(status)} · ${t(credit)}`];
    if (licence) {
      parts.push(' · ', Object.assign(document.createElement('a'), {
        href: licenceUrl, textContent: licence, target: '_blank', rel: 'noopener noreferrer',
      }));
    }
    document.getElementById('spellCredit').replaceChildren(...parts);
  }

  function render() {
    document.documentElement.lang = t.lang;
    language.value = t.lang;
    language.setAttribute('aria-label', t('uiLang'));
    for (const node of document.querySelectorAll('[data-text]')) node.textContent = t(node.dataset.text);
    result.textContent = message ? t(message) : '';
    document.getElementById('setupTitle').textContent = t(setupAsk.hidden ? 'setupDone' : 'setupTitle');
    setupStatus.textContent = setupMessages.map(([name, values]) => t(name, values)).join(' ');
    drawExample();
  }

  language.addEventListener('change', () => {
    t = SF.translator(language.value, navigator.language);
    chrome.storage.sync.set({ uiLang: language.value });
    render();
  });
  document.getElementById('agree').addEventListener('click', async () => {
    await chrome.storage.local.set({ consent: SF.CONSENT });
    await showAgreed();
    setup.focus();
  });
  document.getElementById('later').addEventListener('click', () => {
    message = 'welcomeOff';
    render();
  });

  // After permission is given, shows the video reading step, or its progress if
  // that's already been agreed to.
  async function showAgreed() {
    message = 'welcomeOn';
    ask.hidden = true;
    setup.hidden = false;
    const { readVideo, agreed } = await chrome.storage.local.get({ readVideo: false, agreed: false });
    if (readVideo && agreed) prepare();
    render();
  }

  function setupFailed() {
    port?.disconnect();
    port = null;
    setupMessages = [['readFailed']];
    setupBar.hidden = true;
    setupRetry.hidden = false;
    render();
  }

  // Starts the AI so its models download now, not when the first video opens.
  // Nothing is read here: no sound or pictures are sent to it.
  async function prepare() {
    setupAsk.hidden = true;
    setupRetry.hidden = true;
    setupBar.hidden = false;
    setupMessages = [['readLoading', { percent: 0 }]];
    render();
    try {
      const reply = await chrome.runtime.sendMessage({ type: 'sign-feed-ai-open' });
      if (!reply?.ok) throw new Error(reply?.error ?? 'No reply');
      const mine = chrome.runtime.connect({ name: 'sign-feed-ai' });
      port = mine;
      mine.onDisconnect.addListener(() => { if (port === mine) setupFailed(); });
      mine.onMessage.addListener((status) => { if (port === mine && status.type === 'status') showProgress(status); });
      mine.postMessage({ type: 'start', session: 1, lang: 'auto' });
    } catch (error) {
      console.warn('Sign Feed: could not start the video reader.', error);
      setupFailed();
    }
  }

  function showProgress({ speech, screen, percent = 0 }) {
    setupBar.firstElementChild.style.width = `${percent}%`;
    const busy = (state) => state === 'off' || state === 'loading';
    // Screen text gets ready first. "Off" means speech hasn't started loading yet.
    if (busy(screen) || busy(speech)) {
      setupMessages = [['readLoading', { percent }]];
      return render();
    }
    if (speech === 'failed' || screen === 'failed') return setupFailed();
    setupMessages = speech === 'noGpu' ? [['speechNoGpu'], ['readingScreen']] : [['setupReady']];
    setupBar.hidden = true;
    const done = port;
    port = null;
    done.disconnect();
    render();
  }

  document.getElementById('setupAgree').addEventListener('click', async () => {
    await chrome.storage.local.set({ agreed: true, readVideo: true });
    setup.focus(); // the button is hidden now
    await prepare();
  });
  document.getElementById('setupLater').addEventListener('click', () => {
    setupAsk.hidden = true;
    setupMessages = [['setupLater']];
    setup.focus();
    render();
  });
  setupRetry.addEventListener('click', () => {
    setup.focus();
    prepare();
  });

  if (await SF.hasConsent()) await showAgreed();
  render();
})();
