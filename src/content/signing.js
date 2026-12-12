// Reading signing in the video panel. When it's on, a 3D avatar copies the
// signer's body, hands and face, and the ASL signs it reads are listed. The
// avatar runs in the extension's own page (src/avatar/), shown in a frame, and
// gets small pictures of the video 10 times a second. Nothing is downloaded or
// sent anywhere: all its files come with the extension.
(() => {
  const SF = (globalThis.SignFeed ??= {});

  const FRAME_MS = 100; // 10 a second, the rate the sign patterns were made at
  const FRAME_SIZE = 480; // longer side, in pixels: enough for hands, and quick to track
  const MAX_SIGNS = 12;
  const DEFAULTS = { readSigning: false }; // on this device only, like video reading

  const SIGNING_CSS = `
    .signing { margin: 12px 0 0; padding: 12px; border-radius: 18px; background: var(--soft); }
    .signing-toggle { width: 100%; font-weight: 600; }
    .signing:not(.on) .signing-toggle { border-color: var(--accent); background: var(--accent); color: var(--on-accent); font-weight: 700; }
    .signing:not(.on) .signing-toggle:hover { border-color: var(--accent-hover); background: var(--accent-hover); }
    .signing-toggle .icon-stop, .signing.on .signing-toggle .icon-hand { display: none; }
    .signing.on .signing-toggle .icon-stop { display: block; }
    .signing p { margin: 8px 2px 0; }
    .signing-view {
      position: relative; height: 220px; margin-top: 10px; overflow: hidden; border-radius: 14px;
      background: linear-gradient(#f4fbfb, #d9eef0);
    }
    .signing-view iframe { display: block; width: 100%; height: 100%; border: 0; }
    .signing-view .bar { position: absolute; inset: auto 0 0; height: 6px; background: rgb(11 33 73 / 0.14); }
    .signing-view .bar i { display: block; height: 100%; background: #0b7f86; }
    .signing ul { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0 0; padding: 0; list-style: none; }
    .signing li button { min-height: 34px; padding: 3px 12px; font-weight: 600; }
    @media (max-height: 760px) { .signing-view { height: 170px; } }
  `;

  // The message for the avatar's state: [key, values].
  function signingMessage({ on, state, percent = 0, blocked, seen }) {
    if (!on) return ['signOff'];
    if (blocked) return ['signBlocked'];
    if (state === 'failed') return ['signFailed'];
    if (state !== 'ready') return ['signLoading', { percent }];
    return [seen ? 'signSeen' : 'signReady'];
  }

  // Whether the page lets us see the video's picture. Some sites' videos come
  // from another address without permission to read them.
  function canSee(video, canvas) {
    try {
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(video, 0, 0, 1, 1);
      context.getImageData(0, 0, 1, 1);
      return true;
    } catch {
      return false;
    }
  }

  // onSign(word) is called with each sign that's read.
  async function createSigning({ onSign }) {
    const saved = await chrome.storage.local.get(DEFAULTS);
    const testCanvas = document.createElement('canvas');
    let target = null; // { video, key }
    let key = null;
    let ui = null;
    let status = { state: 'loading', percent: 0, blocked: false, seen: false };
    let signs = [];
    let frame = null; // the avatar's frame
    let port = null;
    let busy = false; // a picture is with the avatar
    let timer = 0;
    let checked = null; // the video whose picture we know we can see

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !('readSigning' in changes)) return;
      saved.readSigning = Boolean(changes.readSigning.newValue);
      update();
    });

    function setStatus(changes) {
      status = { ...status, ...changes };
      render();
    }

    function handle(message) {
      if (message.type === 'status') {
        setStatus({ state: message.state, percent: message.percent ?? status.percent });
      } else if (message.type === 'done') {
        busy = false;
        if (message.error === 'blocked') setStatus({ blocked: true });
        if (message.seen !== status.seen) setStatus({ seen: message.seen });
        if (message.sign) addSign(message.sign.word);
      }
    }

    function addSign(word) {
      signs.push(word);
      if (signs.length > MAX_SIGNS) signs.shift();
      render();
      onSign(word);
    }

    // Starts the avatar in the panel, or removes it, which frees its memory.
    function update() {
      const wanted = saved.readSigning && ui && target;
      if (wanted && !frame) {
        status = { state: 'loading', percent: 0, blocked: false, seen: false };
        frame = document.createElement('iframe');
        frame.title = ui.t('signAvatar');
        frame.src = chrome.runtime.getURL('src/avatar/avatar.html');
        frame.addEventListener('load', () => {
          const channel = new MessageChannel();
          port = channel.port1;
          port.onmessage = ({ data }) => handle(data);
          // Only the avatar's page can receive this.
          frame.contentWindow.postMessage({ type: 'sign-feed-avatar' }, new URL(frame.src).origin, [channel.port2]);
        }, { once: true });
        ui.view.prepend(frame);
      } else if (!wanted && frame) {
        frame.remove();
        frame = null;
        port?.close();
        port = null;
        busy = false;
      }
      clearTimeout(timer);
      if (wanted) timer = setTimeout(sendFrame, FRAME_MS);
      render();
    }

    async function sendFrame() {
      timer = setTimeout(sendFrame, FRAME_MS);
      const video = target?.video;
      if (!port || busy || status.state !== 'ready' || document.hidden || !video) return;
      if (video.paused || video.seeking || !video.videoWidth) return;
      if (checked !== video) {
        if (!canSee(video, testCanvas)) return setStatus({ blocked: true });
        checked = video;
        setStatus({ blocked: false });
      }
      const scale = Math.min(1, FRAME_SIZE / Math.max(video.videoWidth, video.videoHeight));
      busy = true;
      try {
        const image = await createImageBitmap(video, {
          resizeWidth: Math.round(video.videoWidth * scale),
          resizeHeight: Math.round(video.videoHeight * scale),
          resizeQuality: 'medium',
        });
        if (!port) {
          image.close();
          busy = false;
          return;
        }
        port.postMessage({ type: 'frame', image, time: performance.now() }, [image]);
      } catch {
        busy = false; // for example, the video changed while the picture was taken
      }
    }

    function render() {
      if (!ui) return;
      const { t } = ui;
      const on = saved.readSigning;
      ui.box.classList.toggle('on', on);
      ui.label.textContent = t(on ? 'signStop' : 'signStart');
      ui.view.hidden = !on;
      ui.bar.parentElement.hidden = !on || status.state !== 'loading';
      ui.bar.style.width = `${status.percent}%`;
      const [name, values] = signingMessage({ on, ...status });
      const text = t(name, values);
      if (ui.status.textContent !== text) ui.status.textContent = text;
      ui.warning.hidden = !on;
      ui.list.hidden = signs.length === 0;
      if (ui.list.childElementCount !== signs.length || [...ui.list.children].some((li, i) => li.textContent !== signs[i])) {
        ui.list.replaceChildren(...signs.map((word) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = word;
          button.addEventListener('click', () => ui.onPick(word));
          const item = document.createElement('li');
          item.append(button);
          return item;
        }));
      }
    }

    // Builds the section for a new panel. onPick(word) is called when a read
    // sign is selected.
    function mount(t, onPick) {
      const make = (tag, props = {}, ...children) => {
        const node = Object.assign(document.createElement(tag), props);
        node.append(...children);
        return node;
      };
      // The old panel's frame goes with it.
      frame?.remove();
      frame = null;
      port?.close();
      port = null;
      busy = false;
      const label = make('span');
      const toggle = make('button', { type: 'button', className: 'signing-toggle' }, SF.icon('hand'), SF.icon('stop'), label);
      const statusLine = make('p', { className: 'small' });
      statusLine.setAttribute('role', 'status');
      const bar = make('i');
      const track = make('div', { className: 'bar' }, bar);
      track.setAttribute('aria-hidden', 'true');
      const view = make('div', { className: 'signing-view' }, track);
      const list = make('ul');
      list.setAttribute('aria-label', t('signWords'));
      const warning = make('p', { className: 'small', textContent: t('signWarning') });
      const box = make('section', { className: 'signing' }, toggle, statusLine, view, list, warning);
      box.setAttribute('aria-label', t('signTitle'));
      ui = { t, box, label, status: statusLine, view, bar, list, warning, onPick };
      toggle.addEventListener('click', () => {
        saved.readSigning = !saved.readSigning;
        chrome.storage.local.set({ readSigning: saved.readSigning });
        update();
      });
      update();
      return box;
    }

    // Call often with the video to read, or null to stop.
    function follow(next) {
      if (next && next.key !== key) {
        key = next.key;
        signs = [];
        port?.postMessage({ type: 'reset' });
      }
      if (next?.video === target?.video && Boolean(next) === Boolean(target)) return;
      target = next;
      if (!target) ui = ui?.box.isConnected ? ui : null;
      update();
    }

    function stop() {
      target = null;
      ui = null;
      update();
    }

    return { mount, follow, stop, isOn: () => saved.readSigning };
  }

  Object.assign(SF, { SIGNING_CSS, createSigning, signingMessage });
})();
