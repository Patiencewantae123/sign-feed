// Settings shared by the popup and the content scripts.
(() => {
  const SF = (globalThis.SignFeed ??= {});

  SF.DEFAULTS = {
    enabled: true,
    uiLang: 'auto', // 'auto' | 'en' | 'ko'
    letterMs: 900, // how long each letter stays on screen
    autoplay: true,
    popOnVideo: true, // open the panel when a video starts
  };

  SF.loadSettings = () => chrome.storage.sync.get(SF.DEFAULTS);

  // Nothing on a page is handled until the user agrees on the welcome page.
  // Stored on this device only. If what's handled changes, raise this number to
  // ask again.
  SF.CONSENT = 1;
  SF.hasConsent = async () => (await chrome.storage.local.get('consent')).consent === SF.CONSENT;
  SF.waitForConsent = () => new Promise((resolve) => {
    const onChange = async () => {
      if (!(await SF.hasConsent())) return;
      chrome.storage.onChanged.removeListener(onChange);
      resolve();
    };
    chrome.storage.onChanged.addListener(onChange);
    onChange();
  });

  // After the extension is reloaded, updated or turned off, its old code keeps
  // running on open pages but can't load pictures or save settings.
  SF.isActive = () => Boolean(globalThis.chrome?.runtime?.id);
})();
