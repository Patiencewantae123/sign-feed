(async () => {
  const SF = globalThis.SignFeed;
  const settings = await SF.loadSettings();

  function render() {
    const t = SF.translator(settings.uiLang, navigator.language);
    document.documentElement.lang = t.lang;
    for (const node of document.querySelectorAll('[data-text]')) node.textContent = t(node.dataset.text);
  }

  for (const key of Object.keys(SF.DEFAULTS)) {
    const input = document.getElementById(key);
    if (input.type === 'checkbox') input.checked = settings[key];
    else input.value = String(settings[key]);

    input.addEventListener('change', () => {
      if (input.type === 'checkbox') settings[key] = input.checked;
      else settings[key] = key === 'letterMs' ? Number(input.value) : input.value;
      chrome.storage.sync.set({ [key]: settings[key] });
      render();
    });
  }

  // Video reading is stored on this device only, and needs its own permission.
  const readVideo = document.getElementById('readVideo');
  const showReading = async () => {
    const saved = await chrome.storage.local.get({ readVideo: false, agreed: false });
    readVideo.checked = saved.readVideo && saved.agreed;
    return saved;
  };
  readVideo.addEventListener('change', async () => {
    const on = readVideo.checked;
    if (on && !(await showReading()).agreed) {
      // It asks for permission there.
      chrome.tabs.create({ url: chrome.runtime.getURL('src/welcome.html') });
      close();
      return;
    }
    await chrome.storage.local.set({ readVideo: on });
    await showReading();
  });

  async function showConsent() {
    await showReading();
    const agreed = await SF.hasConsent();
    document.getElementById('off').hidden = agreed;
    document.getElementById('on').hidden = !agreed;
  }

  document.getElementById('review').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/welcome.html') });
    close();
  });
  document.getElementById('withdraw').addEventListener('click', async () => {
    // Also turns off video reading, so it has to be agreed to again.
    await chrome.storage.local.set({ consent: 0, readVideo: false, agreed: false });
    await showConsent();
    document.getElementById('review').focus();
  });

  render();
  await showConsent();
})();
