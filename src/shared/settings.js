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
  SF.CONSENT = 2; // 2: the avatar reads video pictures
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

  // Agreeing to download the video reading models is saved on this device as
  // `agreed`, and copied to the browser account as `downloadAgreed`. So after
  // signing in to the browser on another computer, it isn't asked again. The
  // models are still downloaded there. Withdrawing on any device withdraws it
  // for the account. Only the agreement is copied: video reading itself stays
  // off on each device until it's turned on there.
  SF.ACCOUNT_AGREEMENT = 'downloadAgreed';
  SF.mirrorAgreement = () => {
    const copy = async () => {
      const { agreed } = await chrome.storage.local.get({ agreed: false });
      const { [SF.ACCOUNT_AGREEMENT]: account } = await chrome.storage.sync.get({ [SF.ACCOUNT_AGREEMENT]: false });
      if (account && !agreed) await chrome.storage.local.set({ agreed: true });
    };
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && 'agreed' in changes) {
        const agreed = Boolean(changes.agreed.newValue);
        chrome.storage.sync.get({ [SF.ACCOUNT_AGREEMENT]: false }).then((saved) => {
          if (saved[SF.ACCOUNT_AGREEMENT] !== agreed) chrome.storage.sync.set({ [SF.ACCOUNT_AGREEMENT]: agreed });
        });
      } else if (area === 'sync' && SF.ACCOUNT_AGREEMENT in changes) {
        const agreed = Boolean(changes[SF.ACCOUNT_AGREEMENT].newValue);
        chrome.storage.local.get({ agreed: false }).then((saved) => {
          if (saved.agreed !== agreed) chrome.storage.local.set({ agreed, ...(agreed ? {} : { readVideo: false }) });
        });
      }
    });
    return copy().catch((error) => console.warn('Sign Feed: could not read the saved agreement.', error));
  };

  // After the extension is reloaded, updated or turned off, its old code keeps
  // running on open pages but can't load pictures or save settings.
  SF.isActive = () => Boolean(globalThis.chrome?.runtime?.id);
})();
