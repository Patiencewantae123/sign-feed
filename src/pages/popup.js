(async () => {
  const SF = globalThis.SignFeed;
  const settings = await SF.loadSettings();
  const version = chrome.runtime.getManifest().version;
  const updateButton = document.getElementById('update');
  const updateStatus = document.getElementById('updateStatus');
  let status = ['version', { version }];
  let t;

  function render() {
    t = SF.translator(settings.uiLang, navigator.language);
    document.documentElement.lang = t.lang;
    for (const node of document.querySelectorAll('[data-text]')) node.textContent = t(node.dataset.text);
    updateStatus.textContent = t(...status);
  }

  function showStatus(key, values = { version }) {
    status = [key, values];
    updateStatus.textContent = t(key, values);
  }

  // Chrome checks the Chrome Web Store for updates every few hours by itself.
  // This button lets people check now.
  updateButton.addEventListener('click', async () => {
    updateButton.disabled = true;
    showStatus('updateChecking');
    try {
      const { installType } = await chrome.management.getSelf();
      if (installType === 'development') {
        showStatus('updateFolder');
        return;
      }
      const result = await chrome.runtime.requestUpdateCheck();
      if (result.status === 'update_available') {
        showStatus('updateFound', { version: result.version });
        // Give Chrome time to download it. Restarting then installs it. If it
        // isn't ready yet, Chrome installs it soon after Sign Feed goes idle.
        await new Promise((resolve) => {
          chrome.runtime.onUpdateAvailable.addListener(resolve);
          setTimeout(resolve, 8000);
        });
        chrome.runtime.reload();
        return;
      }
      showStatus(result.status === 'throttled' ? 'updateWait' : 'updateNone');
    } catch (error) {
      console.warn('Sign Feed: the update check failed.', error);
      showStatus('updateFailed');
    } finally {
      updateButton.disabled = false;
    }
  });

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
      chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/welcome.html') });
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
    chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/welcome.html') });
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
