// The player. It lives in a shadow root so site styles can't affect it. Post text
// is untrusted and some sites enforce Trusted Types, so everything is built with
// DOM methods, never innerHTML.
(() => {
  const SF = (globalThis.SignFeed ??= {});

  const MAX_WORDS = 120;
  const GAP_MS = 140; // blank moment between letters, so doubled letters are visible
  const MARGIN = 16;
  const SPEEDS = { slow: 1500, normal: 900, fast: 500 };
  // A letter that can't be spelled: not Latin and not Korean, such as Arabic or Cyrillic.
  const OTHER_LETTERS = /[^\P{L}\p{Script=Latin}\p{Script=Hangul}]/u;

  // Navy, turquoise and yellow. The area behind the hand stays light in dark mode,
  // because the drawings are black lines.
  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .panel {
      --bg: #ffffff; --fg: #0e1b33; --muted: #475569; --line: #cbdbe3; --soft: #edf7f8;
      --accent: #006d77; --accent-hover: #00555d; --on-accent: #ffffff;
      --pick: #0b2149; --on-pick: #ffffff; --focus: #0b2149;
      --warn-bg: #fff4cf; --warn-fg: #594300;
      --head: #0b2149; --ink: #0b2149; --turquoise: #5fe0d3; --yellow: #ffd23f;
      --stage: 260px;
      position: fixed; right: 16px; bottom: 16px; z-index: 2147483647;
      width: min(392px, calc(100vw - 32px)); max-height: calc(100vh - 32px);
      overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin;
      border: 1px solid var(--line); border-radius: 22px;
      background: var(--bg); color: var(--fg);
      box-shadow: 0 18px 48px rgb(11 33 73 / 0.3), 0 2px 8px rgb(11 33 73 / 0.16);
      font: 15px/1.45 system-ui, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif;
      overflow-wrap: anywhere;
    }
    .panel:lang(ko) { word-break: keep-all; }
    @media (prefers-color-scheme: dark) {
      .panel {
        --bg: #0f1b33; --fg: #eef6fb; --muted: #b4c4d8; --line: #3a5278; --soft: #192b4a;
        --accent: #5fe0d3; --accent-hover: #8eece2; --on-accent: #06262b;
        --pick: #5fe0d3; --on-pick: #06262b; --focus: #ffd23f;
        --warn-bg: #3b300d; --warn-fg: #ffe7a0; --head: #091529;
      }
    }
    @media (prefers-reduced-motion: no-preference) {
      .panel { animation: appear 160ms ease-out; }
      .progress i { transition: width 160ms linear; }
      button { transition: background-color 120ms, border-color 120ms; }
    }
    @keyframes appear { from { opacity: 0; } }
    .icon { flex: none; width: 20px; height: 20px; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    header, .controls { display: flex; align-items: center; gap: 8px; }
    header {
      position: sticky; top: 0; z-index: 3; padding: 8px 8px 8px 16px;
      background: var(--head); color: #ffffff;
      cursor: move; touch-action: none; user-select: none;
    }
    header .icon-hand { width: 26px; height: 26px; color: var(--turquoise); }
    h2 { flex: 1; margin: 0; font-size: 17px; font-weight: 700; }
    .body { padding: 2px 16px 14px; }
    button, select {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      min-height: 44px; padding: 6px 14px; border: 1px solid var(--line); border-radius: 999px;
      background: var(--bg); color: var(--fg); font: inherit; cursor: pointer;
    }
    button:hover:not(:disabled), select:hover { border-color: var(--accent); background: var(--soft); }
    button:disabled { opacity: 0.45; cursor: default; }
    button:focus-visible, select:focus-visible, a:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
    .round { flex: none; width: 46px; min-height: 46px; padding: 0; }
    header button { width: 40px; min-height: 40px; border-color: transparent; background: transparent; color: #ffffff; }
    header button:hover:not(:disabled) { border-color: transparent; background: rgb(255 255 255 / 0.18); }
    header button:focus-visible { outline-color: var(--yellow); outline-offset: -1px; }
    select {
      padding-right: 32px; appearance: none;
      background-image: linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(-45deg, transparent 50%, currentColor 50%);
      background-position: right 18px center, right 13px center; background-size: 5px 5px; background-repeat: no-repeat;
    }
    option { background: var(--bg); color: var(--fg); }
    .latest { width: 100%; margin-top: 12px; border: 2px solid var(--accent); color: var(--accent); font-weight: 700; }
    .words { display: flex; flex-wrap: wrap; gap: 6px; max-height: 122px; overflow-y: auto; scrollbar-width: thin; margin: 10px -4px; padding: 4px; }
    .words button { min-height: 36px; padding: 4px 14px; }
    .words button.done { border-color: transparent; background: var(--soft); color: var(--muted); }
    .words button[aria-current="true"] { border-color: var(--pick); background: var(--pick); color: var(--on-pick); font-weight: 600; }
    .frame { position: relative; overflow: hidden; border-radius: 18px; background: #e6f5f4; color: #0b2149; }
    .stage { display: grid; place-items: center; height: var(--stage); overflow: hidden; }
    .stage video { max-width: 100%; height: var(--stage); object-fit: contain; }
    .stage img { max-width: calc(100% - 24px); height: calc(var(--stage) - 26px); margin-bottom: 6px; border-radius: 12px; object-fit: contain; }
    .stage .glyph { font-size: 130px; font-weight: 600; line-height: 1; }
    .stage.gap > * { visibility: hidden; }
    .badge, .tag { position: absolute; top: 10px; z-index: 1; display: grid; place-items: center; font-weight: 800; pointer-events: none; }
    .badge { left: 10px; min-width: 42px; height: 42px; border-radius: 13px; background: var(--ink); color: #ffffff; font-size: 24px; line-height: 1; }
    .tag { right: 10px; padding: 3px 11px; border-radius: 999px; background: var(--turquoise); color: var(--ink); font-size: 13px; }
    .tag.ko { background: var(--yellow); }
    .progress { position: absolute; inset: auto 0 0; height: 6px; background: rgb(11 33 73 / 0.14); }
    .progress i { display: block; height: 100%; border-radius: 0 3px 3px 0; background: #0b7f86; }
    @media (max-height: 760px) {
      .panel { --stage: 170px; }
      .stage .glyph { font-size: 96px; }
      .words { max-height: 84px; }
    }
    .word { margin: 12px 0 0; font-size: 30px; font-weight: 800; line-height: 1.2; text-align: center; }
    .word mark { padding: 0 5px; border-radius: 8px; background: var(--yellow); color: var(--ink); }
    .detail, .small { margin: 4px 0 0; color: var(--muted); text-align: center; }
    .small { font-size: 13px; text-align: left; }
    .note { margin-top: 10px; }
    .status {
      display: flex; align-items: center; gap: 8px; margin: 10px 0 0; padding: 8px 12px;
      border-radius: 12px; background: var(--warn-bg); color: var(--warn-fg); font-size: 14px; line-height: 1.35;
    }
    .controls { flex-wrap: wrap; margin: 12px 0; }
    .play {
      flex: 1; min-height: 50px; border-color: var(--accent);
      background: var(--accent); color: var(--on-accent); font-size: 16px; font-weight: 700;
    }
    .play:hover:not(:disabled) { border-color: var(--accent-hover); background: var(--accent-hover); }
    .play .icon-pause, .play.playing .icon-play { display: none; }
    .play.playing .icon-pause { display: block; }
    a { color: var(--accent); }
    .links { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .links a {
      display: inline-flex; align-items: center; gap: 5px; min-height: 32px; padding: 3px 12px 3px 9px;
      border: 1px solid var(--line); border-radius: 999px; background: var(--soft);
      font-size: 14px; font-weight: 600; text-decoration: none;
    }
    .links a:hover { border-color: var(--accent); text-decoration: underline; }
    .links .icon { width: 16px; height: 16px; }
    .foot { margin-top: 10px; padding-top: 6px; border-top: 1px solid var(--line); }
    .empty, .updated p { margin: 16px 0; font-size: 17px; }
    [hidden] { display: none !important; }
    @media (forced-colors: active) {
      .words button[aria-current="true"], .word mark { forced-color-adjust: none; background: Highlight; color: HighlightText; }
      .progress i { background: Highlight; forced-color-adjust: none; }
    }
  `;

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  // A button with an icon. The text is always there, but can be hidden from view.
  function iconButton(name, text, { className = '', showText = false } = {}) {
    const label = el('span', { className: showText ? 'label' : 'sr', textContent: text });
    const button = el('button', { type: 'button', className }, SF.icon(name), label);
    if (!showText) button.title = text;
    return button;
  }

  function link(text, href) {
    return el('a', { textContent: text, href, target: '_blank', rel: 'noopener noreferrer' });
  }

  // Shows something above everything else, including full-screen video. It has to
  // be in the browser's top layer to be seen, and inside the full-screen element
  // to be clicked. The most recent addition to the top layer is on top, so this
  // takes it out and adds it back.
  function bringToFront(host) {
    if (!host.isConnected) return;
    const full = document.fullscreenElement;
    // These can't show anything placed inside them. If one is full screen, the
    // panel can still be seen, but not clicked.
    const canHold = full && !full.matches('video, iframe, img, canvas, object, embed');
    const home = canHold ? full : document.documentElement;
    if (host.parentNode !== home) {
      const focused = host.shadowRoot.activeElement; // moving it would lose focus
      home.append(host);
      focused?.focus();
    }
    host.popover = 'manual';
    if (host.matches(':popover-open')) host.hidePopover();
    host.showPopover();
  }

  function createPanel() {
    let view = null;
    let dragged = null; // where the user last dragged the panel on this page

    function close() {
      view?.stop();
      view?.host.remove();
      view = null;
    }

    function open(text, options) {
      if (!SF.isActive()) return openUpdated(options.settings);
      close();
      view = createView(text, options);
    }

    // Shown instead of a panel that can't work. See SF.isActive.
    function openUpdated(settings) {
      close();
      const t = SF.translator(settings.uiLang, navigator.language);
      const host = document.createElement('div');
      host.dataset.signFeed = 'panel';
      const root = host.attachShadow({ mode: 'open' });
      const closeButton = iconButton('close', t('close'), { className: 'round' });
      closeButton.addEventListener('click', close);
      const refresh = iconButton('refresh', t('refresh'), { className: 'play', showText: true });
      refresh.addEventListener('click', () => location.reload());
      const panel = el('section', { className: 'panel', lang: t.lang },
        el('header', {}, SF.icon('hand'), el('h2', { textContent: 'Sign Feed' }), closeButton),
        el('div', { className: 'body updated' },
          el('p', { textContent: t('updated') }),
          el('div', { className: 'controls' }, refresh)));
      panel.setAttribute('role', 'alertdialog');
      panel.setAttribute('aria-label', t('updated'));
      for (const type of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'keydown', 'keyup']) {
        host.addEventListener(type, (event) => event.stopPropagation());
      }
      root.append(el('style', { textContent: CSS }), panel);
      document.documentElement.append(host);
      bringToFront(host);
      view = { host, mode: 'text', offer: () => false, showNow() {}, refit() {}, stop() {} };
    }

    function place(panel, left, top) {
      const maxLeft = Math.max(0, innerWidth - panel.offsetWidth);
      const maxTop = Math.max(0, innerHeight - panel.offsetHeight);
      panel.style.left = `${Math.min(Math.max(0, left), maxLeft)}px`;
      panel.style.top = `${Math.min(Math.max(0, top), maxTop)}px`;
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
    }

    // Beside the video if there's room. Otherwise the top right, which leaves the
    // player controls at the bottom uncovered.
    function placeNear(panel, rect) {
      const needed = panel.offsetWidth + MARGIN * 2;
      if (innerWidth - rect.right >= needed) place(panel, rect.right + MARGIN, Math.max(MARGIN, rect.top));
      else if (rect.left >= needed) place(panel, rect.left - MARGIN - panel.offsetWidth, Math.max(MARGIN, rect.top));
      else place(panel, innerWidth - panel.offsetWidth - MARGIN, MARGIN);
    }

    function makeDraggable(header, panel) {
      let start = null;
      header.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || event.target.closest('button')) return;
        const r = panel.getBoundingClientRect();
        start = { x: event.clientX - r.left, y: event.clientY - r.top };
        header.setPointerCapture(event.pointerId);
      });
      header.addEventListener('pointermove', (event) => {
        if (!start) return;
        dragged = { left: event.clientX - start.x, top: event.clientY - start.y };
        place(panel, dragged.left, dragged.top);
      });
      for (const type of ['pointerup', 'pointercancel']) header.addEventListener(type, () => { start = null; });
    }

    function createView(firstText, options) {
      const { clips, settings, opener = null, mode = 'text', focus = true, avoid = null } = options;
      const t = SF.translator(settings.uiLang, navigator.language);
      const autoplay = () => settings.autoplay && !matchMedia('(prefers-reduced-motion: reduce)').matches;

      const host = document.createElement('div');
      host.dataset.signFeed = 'panel';
      const root = host.attachShadow({ mode: 'open' });
      root.append(el('style', { textContent: CSS + (options.extra ? SF.LIVE_CSS + SF.SIGNING_CSS : '') }));

      const closeButton = iconButton('close', t('close'), { className: 'round' });
      const dismiss = () => {
        close();
        if (opener?.isConnected) opener.focus();
      };
      closeButton.addEventListener('click', dismiss);

      const panel = el('section', { className: 'panel', lang: t.lang });
      panel.setAttribute('role', 'dialog');
      const title = t(mode === 'video' ? 'videoPanel' : 'panel');
      panel.setAttribute('aria-label', title);
      const header = el('header', {}, SF.icon('hand'), el('h2', { textContent: title }), closeButton);

      const empty = el('p', { className: 'empty' });
      const latest = iconButton('latest', t('latest'), { className: 'latest', showText: true });
      latest.hidden = true;
      const note = el('p', { className: 'small note' });
      const truncated = el('p', { className: 'small truncated' });
      const list = el('div', { className: 'words' });
      list.setAttribute('role', 'group');
      list.setAttribute('aria-label', t('words'));
      const stage = el('div', { className: 'stage' });
      // The current letter, which sign language it's in, and how far through the
      // text it is. The text below says the same, so screen readers skip these.
      const badge = el('span', { className: 'badge' });
      const tag = el('span', { className: 'tag' });
      const bar = el('i');
      const progress = el('div', { className: 'progress' }, bar);
      for (const node of [badge, tag, progress]) node.setAttribute('aria-hidden', 'true');
      const frame = el('div', { className: 'frame' }, stage, badge, tag, progress);
      const wordLine = el('p', { className: 'word' });
      const detail = el('p', { className: 'detail' });
      const statusText = el('span');
      const status = el('p', { className: 'status' }, SF.icon('info'), statusText);
      const prev = iconButton('previous', t('previous'), { className: 'round' });
      const play = iconButton('play', t('play'), { className: 'play', showText: true });
      play.prepend(SF.icon('pause'));
      const next = iconButton('next', t('next'), { className: 'round' });
      const speed = el('select');
      speed.setAttribute('aria-label', t('speed'));
      for (const [name, ms] of Object.entries(SPEEDS)) {
        speed.append(el('option', { value: String(ms), textContent: t(name) }));
      }
      speed.value = String(settings.letterMs);
      if (!speed.value) speed.value = String(SPEEDS.normal);
      const links = el('p', { className: 'small links' });
      const credit = el('p', { className: 'small credit' });
      const player = el('div', { className: 'player' },
        truncated, list, frame, wordLine, detail, status,
        el('div', { className: 'controls' }, prev, play, next, speed),
        links,
        el('div', { className: 'foot' },
          el('p', { className: 'small', textContent: t('notTranslation') }),
          credit,
          el('p', { className: 'small copyright', textContent: t('copyright') })));
      panel.append(header,
        el('div', { className: 'body' }, ...(options.extra ? [options.extra(t)] : []), latest, note, empty, player));
      root.append(panel);

      // Keep key presses in the panel from also triggering site shortcuts, and
      // clicks from pausing a full-screen video.
      for (const type of ['keydown', 'keyup', 'keypress', 'click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup']) {
        host.addEventListener(type, (event) => event.stopPropagation());
      }
      root.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') dismiss();
      });

      let words = [];
      let chips = [];
      let steps = [];
      let current = -1;
      let playing = false;
      let finished = false; // reached the end without being stopped
      let touched = false; // the user has used the controls for this text
      // How much the text being shown matters: 0 for the text the panel opened
      // with, then what offer() was given. Text the user picked counts as 2.
      let rank = 0;
      let waiting = null; // newest text that hasn't been shown: { text, onShow, noteKey, spoken, rank }
      let loads = 0; // goes up with each text, so a late answer about an older one is ignored
      let textLang = null; // the language of the text shown, if known
      let timer = 0;
      let drawn = 0; // goes up with each draw, so events from an old clip are ignored

      function buildSteps() {
        steps = words.flatMap((word, wordIndex) =>
          word.clip
            ? [{ wordIndex, clip: word.clip }]
            : SF.spell(word).map((letter) => ({ wordIndex, ...letter }))
        );
      }

      function setPlaying(value) {
        playing = value;
        play.querySelector('.label').textContent = t(playing ? 'pause' : 'play');
        play.classList.toggle('playing', playing);
      }

      function advance() {
        if (current >= steps.length - 1) {
          setPlaying(false);
          finished = true;
          if (waiting) showWaiting();
          return;
        }
        stage.classList.add('gap');
        timer = setTimeout(() => show(current + 1), GAP_MS);
      }

      function schedule() {
        clearTimeout(timer);
        stage.classList.remove('gap');
        const video = stage.querySelector('video');
        if (video) {
          const id = drawn;
          // Only stop if the browser blocks this clip. A broken clip also rejects
          // play(), but its error handler has already switched to letters.
          if (playing) {
            video.play().catch((error) => {
              if (id === drawn && error.name === 'NotAllowedError') setPlaying(false);
            });
          } else video.pause();
        } else if (playing) {
          timer = setTimeout(advance, Number(speed.value));
        }
      }

      function drawWord(word, position) {
        if (position === null) return wordLine.replaceChildren(word.text);
        const chars = [...word.text];
        wordLine.replaceChildren(
          chars.slice(0, position).join(''),
          el('mark', { textContent: chars[position] }),
          chars.slice(position + 1).join(''),
        );
      }

      function drawClip(step, word) {
        const id = drawn;
        const video = el('video', { muted: true, playsInline: true, src: chrome.runtime.getURL(`signs/${step.clip.file}`) });
        video.setAttribute('aria-label', t('clipFor', { word: step.clip.form }));
        video.addEventListener('ended', () => {
          if (id === drawn && playing) advance();
        });
        // If a clip can't play, spell the word so it isn't skipped.
        video.addEventListener('error', () => {
          if (id !== drawn) return;
          word.clip = null;
          buildSteps();
          show(steps.findIndex((s) => s.wordIndex === step.wordIndex));
        });
        stage.replaceChildren(video);
        drawWord(word, null);
        // Name the clip's word: it may be the word without its particle.
        detail.textContent = [t('clipFor', { word: step.clip.form }), step.clip.credit].filter(Boolean).join(' · ');
        const source = SF.CLIP_SOURCES[step.clip.from];
        status.hidden = !source?.status;
        if (source?.status) statusText.textContent = t(source.status);
        showCredit(source);
      }

      function showCredit(info) {
        credit.hidden = !info?.credit;
        if (credit.hidden) return;
        const parts = [t(info.credit)];
        if (info.licence) parts.push(' · ', link(info.licence, info.licenceUrl));
        credit.replaceChildren(...parts, ' · ', link(t('source'), info.source));
      }

      function drawLetter(step, word) {
        const info = SF.letterImage(word.lang, step.letter);
        const glyph = word.lang === 'ko' ? step.letter : step.letter.toUpperCase();
        // Latin letters in a language other than English say which language, such
        // as "Swahili · Fingerspelling (ASL letters)".
        const language = word.lang === 'latin' ? SF.languageName(textLang, t.lang) : null;
        const label = `${language ? `${language} · ` : ''}${t(word.lang === 'latin' ? 'en' : word.lang)}: ${glyph}`;
        stage.replaceChildren(
          info.image
            ? el('img', { src: chrome.runtime.getURL(info.image), alt: label })
            : el('span', { className: 'glyph', textContent: glyph })
        );
        drawWord(word, step.position);
        detail.textContent = step.from ? `${label} · ${t('partOf', { letter: step.from })}` : label;
        status.hidden = info.status !== 'withheld'; // only say when a letter has no picture
        if (!status.hidden) statusText.textContent = t(info.status);
        badge.textContent = glyph;
        showCredit(info);
      }

      function show(index) {
        clearTimeout(timer);
        finished = false;
        const previousWord = steps[current]?.wordIndex;
        current = Math.min(Math.max(index, 0), steps.length - 1);
        drawn += 1;
        const step = steps[current];
        const word = words[step.wordIndex];
        if (step.clip) drawClip(step, word);
        else drawLetter(step, word);

        badge.hidden = Boolean(step.clip);
        tag.hidden = word.lang === 'num';
        tag.textContent = word.lang === 'ko' ? 'KSL' : 'ASL';
        tag.classList.toggle('ko', word.lang === 'ko');
        bar.style.width = `${(100 * (current + 1)) / steps.length}%`;
        chips.forEach((chip, i) => {
          chip.setAttribute('aria-current', String(i === step.wordIndex));
          chip.classList.toggle('done', i < step.wordIndex);
        });
        if (previousWord !== step.wordIndex) {
          // Scroll only the word list. scrollIntoView could also scroll the site.
          const chip = chips[step.wordIndex];
          list.scrollTop = chip.offsetTop - list.offsetTop - 4;
        }
        const found = SF.dictionaryLinks(word);
        links.hidden = found.length === 0;
        links.replaceChildren(`${t('lookup')} `, ...found.map(({ form, url }) => {
          const a = link(form, url);
          a.prepend(SF.icon('lookup'));
          return a;
        }));
        prev.disabled = current === 0;
        next.disabled = current === steps.length - 1;
        schedule();
      }

      // Replaces the text without rebuilding the panel, so its position and
      // keyboard focus stay the same.
      // spoken: the language of the text if known, such as a speech line's.
      // Otherwise the browser is asked, and Latin letters count as English until
      // it answers, usually within a few milliseconds.
      function load(text, noteKey, startPlaying, spoken = null) {
        const id = ++loads;
        textLang = spoken;
        clearTimeout(timer);
        const all = SF.tokenize(text, spoken);
        words = all.slice(0, MAX_WORDS).map((word) => ({ ...word, clip: SF.findClip(word, clips) }));
        current = -1;
        touched = false;
        finished = words.length === 0;
        note.hidden = !noteKey;
        if (noteKey) note.textContent = t(noteKey);
        note.dataset.key = noteKey ?? '';
        empty.hidden = words.length > 0;
        player.hidden = words.length === 0;
        if (words.length === 0) {
          empty.textContent = t(options.emptyMessage ?? 'nothing');
          if (spoken) nameOtherLetters(text, spoken);
          else findLanguage(id, text, noteKey);
          return;
        }
        // Say when words are left out: past the word limit, or written in letters
        // that can't be spelled, such as Arabic or Cyrillic.
        const notes = [];
        if (all.length > words.length) notes.push(t('truncated', { shown: words.length, total: all.length }));
        if (OTHER_LETTERS.test(text)) notes.push(t('skippedLetters'));
        truncated.hidden = notes.length === 0;
        truncated.textContent = notes.join(' ');
        chips = words.map((word, wordIndex) => {
          const chip = el('button', { type: 'button', textContent: word.text });
          chip.addEventListener('click', () => {
            touched = true;
            show(steps.findIndex((step) => step.wordIndex === wordIndex));
          });
          return chip;
        });
        list.replaceChildren(...chips);
        buildSteps();
        setPlaying(startPlaying);
        show(0);
        if (spoken === null) findLanguage(id, text, noteKey);
      }

      // Asks the browser which language the text is in. Latin letters in another
      // language are then spelled without English sign clips or dictionaries, and
      // text that can't be spelled names its language.
      function findLanguage(id, text, noteKey) {
        SF.detectTextLanguage(text).then((lang) => {
          if (id !== loads || !lang || lang === 'en' || lang === 'ko') return;
          if (words.length === 0) nameOtherLetters(text, lang);
          else if (!touched && words.some((word) => word.lang === 'en')) load(text, noteKey, playing, lang);
          else textLang = lang;
        });
      }

      // Nothing to spell: if it's in letters that can't be spelled, say which
      // language, such as "Arabic text can't be shown in sign".
      function nameOtherLetters(text, lang) {
        const name = ['en', 'ko'].includes(lang) ? null : SF.languageName(lang, t.lang);
        if (name && OTHER_LETTERS.test(text)) empty.textContent = t('otherLetters', { language: name });
      }

      function showWaiting() {
        const { text, onShow, noteKey, spoken } = waiting;
        rank = waiting.rank;
        waiting = null;
        latest.hidden = true;
        onShow();
        load(text, noteKey, autoplay(), spoken);
      }

      // Shows new text (a caption, or something read from the video) if that
      // won't interrupt the user. Otherwise keeps only the newest text, because
      // spelling can't keep up. Returns whether it was shown now.
      //
      // newRank says how much the text matters: 2 for speech and captions, 1 for
      // text read from the screen. Text that matters more replaces what's playing
      // by itself. Text that matters less never replaces text that's waiting.
      function offer(text, onShow, noteKey = 'fromCaption', spoken = null, newRank = 2) {
        if (waiting && newRank < waiting.rank) return false;
        waiting = { text, onShow, noteKey, spoken, rank: newRank };
        if (finished || (!touched && newRank > rank)) {
          showWaiting();
          return true;
        }
        latest.hidden = false;
        return false;
      }

      prev.addEventListener('click', () => { touched = true; setPlaying(false); show(current - 1); });
      next.addEventListener('click', () => { touched = true; setPlaying(false); show(current + 1); });
      play.addEventListener('click', () => {
        touched = true;
        setPlaying(!playing);
        const atEnd = current === steps.length - 1;
        const video = stage.querySelector('video');
        if (playing && atEnd && (!video || video.ended)) show(0);
        else schedule();
      });
      speed.addEventListener('change', () => {
        settings.letterMs = Number(speed.value);
        chrome.storage.sync.set({ letterMs: settings.letterMs });
        schedule();
      });
      latest.addEventListener('click', () => {
        if (waiting) showWaiting();
        // The button is hidden now, so move keyboard focus to one that isn't.
        play.focus();
      });

      document.documentElement.append(host);
      bringToFront(host);
      load(firstText, options.note ?? null, autoplay());
      // Work this out again each time the window changes size. Otherwise, a panel
      // moved to fit a small window would stay there when the window grew.
      function position() {
        const rect = avoid?.();
        if (dragged) place(panel, dragged.left, dragged.top);
        else if (rect) placeNear(panel, rect);
      }
      position();
      makeDraggable(header, panel);
      if (focus) (words.length > 0 ? play : closeButton).focus();

      return {
        host,
        mode,
        offer,
        // The user picked this text, so show it straight away.
        showNow(text, noteKey, spoken = null) {
          rank = 2;
          load(text, noteKey, autoplay(), spoken);
        },
        refit: position,
        stop() {
          clearTimeout(timer);
          drawn += 1;
          waiting = null;
          stage.querySelector('video')?.pause();
        },
      };
    }

    addEventListener('resize', () => view?.refit());

    return {
      open,
      openUpdated,
      close,
      // 'text', 'video', or null when closed. If the site removed the panel, such as
      // with its full-screen player, it counts as closed so it can open again.
      mode() {
        if (view && !view.host.isConnected) close();
        return view?.mode ?? null;
      },
      offer: (text, onShow, noteKey, spoken, rank) => view?.offer(text, onShow, noteKey, spoken, rank) ?? false,
      showNow: (text, noteKey, spoken) => view?.showNow(text, noteKey, spoken),
      bringToFront() {
        if (!view) return;
        bringToFront(view.host);
        view.refit();
      },
    };
  }

  Object.assign(SF, { createPanel, bringToFront, MAX_WORDS, SPEEDS });
})();
