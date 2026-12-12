// The live transcript in the video panel: what's said and what's written on
// screen. It keeps its own state, so it stays the same when the panel is rebuilt.
(() => {
  const SF = (globalThis.SignFeed ??= {});

  const MAX_LINES = 40;
  const DEFAULTS = { readVideo: false, agreed: false, speechLang: 'auto' }; // speechLang: 'auto' or a Whisper code
  // Shown first in the language menu, in their own language. The rest follow.
  const MAIN_LANGUAGES = { ko: '한국어', en: 'English', sw: 'Kiswahili' };

  const LIVE_CSS = `
    .live { margin: 12px 0 0; padding: 12px; border-radius: 18px; background: var(--soft); }
    .live-controls { display: flex; flex-wrap: wrap; gap: 8px; }
    .live-controls > button { flex: 1; font-weight: 600; }
    /* Long language names are cut short here, but shown in full in the list. */
    .live-controls > select { flex: none; width: 8.5em; text-overflow: ellipsis; }
    .live .primary { border-color: var(--accent); background: var(--accent); color: var(--on-accent); font-weight: 700; }
    .live .primary:hover { border-color: var(--accent-hover); background: var(--accent-hover); }
    .live p { margin: 8px 2px 0; }
    .live[data-state="off"] .live-status { margin: 0 2px 10px; color: var(--fg); font-size: 15px; font-weight: 600; }
    .live[data-state="off"] { display: flex; flex-direction: column; }
    .live[data-state="off"] .live-status { order: -1; }
    .live-retry { width: 100%; margin-top: 8px; font-weight: 600; }
    .live-toggle .icon-stop, .live.on .live-toggle .icon-speech { display: none; }
    .live.on .live-toggle .icon-stop { display: block; }
    .live-consent .live-controls { margin-top: 12px; }
    .live-consent button { padding-inline: 12px; white-space: nowrap; }
    .live-consent .primary { flex-grow: 2; }
    .live-consent > p:first-child { margin-top: 0; }
    .live-status::before {
      content: ""; display: inline-block; width: 10px; height: 10px; margin-right: 7px;
      border-radius: 50%; background: #d08700;
    }
    .live[data-state="reading"] .live-status::before { background: #12a594; }
    .live[data-state="problem"] .live-status::before { background: #c2410c; }
    .live-progress { height: 8px; margin: 10px 2px 2px; overflow: hidden; border-radius: 4px; background: var(--line); }
    .live-progress i { display: block; height: 100%; border-radius: 4px; background: var(--accent); }
    @media (prefers-reduced-motion: no-preference) {
      .live[data-state="reading"] .live-status::before { animation: pulse 1.6s ease-in-out infinite; }
      .live-progress i { transition: width 300ms; }
    }
    @keyframes pulse { 50% { opacity: 0.35; } }
    .live ol {
      max-height: 150px; overflow-y: auto; scrollbar-width: thin;
      margin: 8px -4px 0; padding: 4px; list-style: none;
    }
    .live li + li { margin-top: 6px; }
    .live li button {
      display: block; width: 100%; min-height: 0; padding: 8px 12px 10px;
      border-radius: 14px; text-align: left; font-size: 17px; line-height: 1.4;
    }
    .live li span {
      display: flex; align-items: center; gap: 5px; width: max-content; max-width: 100%; margin-bottom: 4px;
      padding: 1px 9px 1px 7px; border-radius: 999px;
      background: var(--turquoise); color: var(--ink); font-size: 12px; font-weight: 700;
    }
    .live li.screen span { background: var(--yellow); }
    .live li .icon { width: 14px; height: 14px; }
    @media (min-height: 761px) { .panel:has(.live) { --stage: 236px; } }
    .panel:has(.live.on) { --stage: 200px; }
    /* Keep the play controls in view when the panel needs to scroll. */
    .panel:has(.live) .controls { position: sticky; bottom: 0; z-index: 2; margin: 4px 0 0; padding: 8px 0; background: var(--bg); }
    .panel:has(.live.on) .stage .glyph { font-size: 90px; }
    .panel:has(.live.on) .words { max-height: 84px; }
    /* In a short window, keep the hand in view. The note about AI text isn't
       needed here, because the warning under the transcript says the same. */
    @media (max-height: 860px) {
      .panel:has(.live.on) { --stage: 160px; }
      .panel:has(.live.on) .note:is([data-key="fromSpeech"], [data-key="fromScreen"]) { display: none; }
      .live ol { max-height: 88px; }
      .live li button { padding-block: 6px; font-size: 16px; }
      .live li span { display: inline-flex; margin: 0 7px 0 0; vertical-align: 1px; }
    }
    @media (max-height: 760px) {
      .panel:has(.live.on) { --stage: 140px; }
      .panel:has(.live.on) header { padding-block: 2px; }
      .panel:has(.live.on) .live { margin-top: 8px; padding: 8px 10px; }
      .panel:has(.live.on) .live p { margin-top: 5px; font-size: 12px; }
      .panel:has(.live.on) .latest { min-height: 36px; margin-top: 8px; }
      .panel:has(.live.on) .words { max-height: 48px; margin-block: 6px; }
      .panel:has(.live.on) .word { margin-top: 6px; font-size: 25px; }
    }
    @media (max-height: 640px) {
      .panel:has(.live.on) { --stage: 120px; }
      .live ol { max-height: 64px; }
    }
  `;

  // Turns the reader's status into messages: what to show, with any values.
  function liveMessages(status) {
    const { speech, screen, percent = 0, soundBlocked, pictureBlocked, otherLanguage, noSpeech } = status;
    if (speech === 'failed' && screen === 'failed') return [['readFailed']];
    const messages = [];
    if (speech === 'loading' && screen === 'ready') {
      messages.push(['speechLoading', { percent }]);
    } else if ([speech, screen].includes('loading') || [speech, screen].includes('off')) {
      messages.push(['readLoading', { percent }]);
    }
    if (speech === 'noGpu' || speech === 'failed') messages.push([speech === 'noGpu' ? 'speechNoGpu' : 'speechFailed']);
    else if (soundBlocked) messages.push(['soundBlocked']);
    if (screen === 'failed') messages.push(['screenFailed']);
    else if (pictureBlocked) messages.push(['pictureBlocked']);
    const hears = speech === 'ready' && !soundBlocked;
    const sees = screen === 'ready' && !pictureBlocked;
    if (hears && sees) messages.push(['readingBoth']);
    else if (hears) messages.push(['readingSpeech']);
    else if (sees) messages.push(['readingScreen']);
    if (hears && otherLanguage) messages.push(['otherLanguage']);
    else if (hears && noSpeech) messages.push(['noSpeech']);
    return messages;
  }

  const FAILED = ['readFailed', 'speechFailed', 'screenFailed']; // trying again may help

  // 'loading', 'reading' or 'problem'. Sets the colour of the light and whether
  // the progress bar shows. It's only 'reading' if both sound and pictures can
  // be read, so the light isn't green when speech isn't being read.
  function liveState(messages) {
    const keys = messages.map(([name]) => name);
    if (keys.some((name) => ['readLoading', 'speechLoading'].includes(name))) return 'loading';
    return keys.includes('readingBoth') ? 'reading' : 'problem';
  }

  // onNewLine(line) is called with each new line.
  async function createLive({ onNewLine }) {
    // Stored on this device only, because each device needs its own download
    // and should ask first.
    const saved = await chrome.storage.local.get(DEFAULTS);
    let target = null; // { video, key }: what to read while reading is on
    let key = null; // the video the current lines are from
    let running = false;
    let asking = false;
    let status = {};
    let lines = [];
    let ui = null;

    const reader = SF.createReader({
      onStatus(next) {
        status = next;
        render();
      },
      onLine(line) {
        lines.push(line);
        if (lines.length > MAX_LINES) lines.shift();
        if (ui) addLine(line);
        render();
        onNewLine(line);
      },
    });

    function save(changes) {
      Object.assign(saved, changes);
      chrome.storage.local.set(changes);
    }

    // Reading can also be turned on or off in settings, on the welcome page or
    // from another tab.
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      const changed = Object.keys(saved).filter((name) => name in changes && changes[name].newValue !== saved[name]);
      if (changed.length === 0) return;
      for (const name of changed) saved[name] = changes[name].newValue ?? DEFAULTS[name];
      asking = false;
      if (changed.includes('readVideo') || changed.includes('speechLang')) restart();
      else render();
    });

    function restart() {
      if (running) reader.stop();
      running = false;
      if (saved.readVideo && target) {
        running = true;
        reader.start(target.video, saved.speechLang);
      }
      render();
    }

    function addLine(line) {
      const { t, list, onSign } = ui;
      const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 30;
      const label = document.createElement('span');
      label.append(SF.icon(line.kind), t(line.kind === 'speech' ? 'kindSpeech' : 'kindScreen'));
      const button = document.createElement('button');
      button.type = 'button';
      button.append(label, line.text);
      button.addEventListener('click', () => onSign(line));
      const item = document.createElement('li');
      item.className = line.kind;
      item.append(button);
      list.append(item);
      while (list.children.length > MAX_LINES) list.firstChild.remove();
      // Follow new lines, unless the user has scrolled up to read older ones.
      if (atEnd) list.scrollTop = list.scrollHeight;
    }

    function render() {
      if (!ui) return;
      const { t } = ui;
      const on = saved.readVideo;
      ui.box.classList.toggle('on', on);
      ui.toggleLabel.textContent = t(on ? 'readStop' : 'readStart');
      ui.toggle.classList.toggle('primary', !on);
      ui.controls.hidden = asking;
      ui.consent.hidden = !asking;
      ui.lang.value = saved.speechLang;
      const messages = on ? liveMessages(status) : [['readOff']];
      const state = on ? liveState(messages) : 'off';
      ui.box.dataset.state = state;
      ui.warning.hidden = !on;
      ui.status.hidden = !on && asking;
      ui.retry.hidden = !messages.some(([name]) => FAILED.includes(name));
      ui.list.hidden = !on || lines.length === 0;
      ui.waiting.hidden = state !== 'reading' || lines.length > 0;
      ui.progress.hidden = state !== 'loading';
      ui.bar.style.width = `${status.percent ?? 0}%`;
      const text = messages.map(([name, values]) => t(name, values)).join(' ');
      if (ui.status.textContent !== text) ui.status.textContent = text;
    }

    // Builds the transcript for a new panel. onSign(line) is called on click.
    function mount(t, onSign) {
      const make = (tag, props = {}, ...children) => {
        const node = Object.assign(document.createElement(tag), props);
        node.append(...children);
        return node;
      };
      const toggleLabel = make('span');
      const toggle = make('button', { type: 'button', className: 'live-toggle' }, SF.icon('speech'), SF.icon('stop'), toggleLabel);
      // Other languages are named in the interface language, in its alphabetical order.
      const names = new Intl.DisplayNames([t.lang], { type: 'language', fallback: 'code' });
      const others = SF.SPEECH_LANGUAGES.filter((code) => !Object.hasOwn(MAIN_LANGUAGES, code))
        .map((code) => make('option', { value: code, textContent: names.of(code === 'jw' ? 'jv' : code) }))
        .sort((a, b) => a.textContent.localeCompare(b.textContent, t.lang));
      const lang = make('select', {},
        make('option', { value: 'auto', textContent: t('langAuto') }),
        ...Object.entries(MAIN_LANGUAGES).map(([code, name]) => make('option', { value: code, lang: code, textContent: name })),
        make('optgroup', { label: t('langOther') }, ...others));
      lang.setAttribute('aria-label', t('speechLang'));
      lang.title = t('speechLang');
      const agree = make('button', { type: 'button', className: 'primary live-agree', textContent: t('readAgree') });
      const cancel = make('button', { type: 'button', textContent: t('cancel') });
      const consent = make('div', { className: 'live-consent' },
        make('p', { textContent: t('readConsent') }),
        make('div', { className: 'live-controls' }, agree, cancel));
      const statusLine = make('p', { className: 'small live-status' });
      statusLine.setAttribute('role', 'status');
      // The status text also gives the percentage, so screen readers skip the bar.
      const bar = make('i');
      const progress = make('div', { className: 'live-progress' }, bar);
      progress.setAttribute('aria-hidden', 'true');
      const waiting = make('p', { className: 'small', textContent: t('waitingLines') });
      const retry = make('button', { type: 'button', className: 'live-retry' }, SF.icon('refresh'), t('tryAgain'));
      retry.addEventListener('click', () => {
        restart();
        toggle.focus(); // this button is hidden now
      });
      const list = make('ol');
      list.setAttribute('aria-label', t('transcript'));
      const warning = make('p', { className: 'small live-warning', textContent: t('aiWarning') });
      const controls = make('div', { className: 'live-controls' }, toggle, lang);
      const box = make('section', { className: 'live' }, controls, consent, statusLine, retry, progress, waiting, list, warning);
      box.setAttribute('aria-label', t('transcript'));
      ui = { t, box, controls, toggle, toggleLabel, lang, consent, status: statusLine, retry, progress, bar, waiting, list, warning, onSign };

      toggle.addEventListener('click', () => {
        if (!saved.readVideo && !saved.agreed) {
          asking = true;
          render();
          agree.focus();
          return;
        }
        save({ readVideo: !saved.readVideo });
        restart();
      });
      agree.addEventListener('click', () => {
        asking = false;
        save({ agreed: true, readVideo: true });
        restart();
        toggle.focus();
      });
      cancel.addEventListener('click', () => {
        asking = false;
        render();
        toggle.focus();
      });
      lang.addEventListener('change', () => {
        save({ speechLang: lang.value });
        restart();
      });

      lines.forEach(addLine);
      render();
      return box;
    }

    // Call often with the video to read, or null to pause reading.
    function follow(next) {
      if (next && next.key !== key) {
        key = next.key;
        lines = [];
        ui?.list.replaceChildren();
        render();
      } else if (next?.video === target?.video) {
        return;
      }
      target = next;
      restart();
    }

    function stop() {
      target = null;
      running = false;
      reader.stop();
    }

    return { mount, follow, stop, isOn: () => saved.readVideo };
  }

  Object.assign(SF, { LIVE_CSS, createLive, liveMessages, liveState });
})();
