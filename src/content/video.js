// Video mode. Opens the panel when someone watches a video, keeps it in step with
// the video and its captions, and puts a button on the video to open it again.
(() => {
  const SF = (globalThis.SignFeed ??= {});

  const TICK_MS = 500;
  const MIN_WIDTH = 200;
  const MIN_HEIGHT = 150;

  function visibleArea(video) {
    const r = video.getBoundingClientRect();
    if (r.width < MIN_WIDTH || r.height < MIN_HEIGHT) return 0;
    const width = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
    const height = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    const area = Math.max(0, width) * Math.max(0, height);
    return area >= (r.width * r.height) / 2 ? area : 0; // at least half on screen
  }

  function findMainVideo() {
    let best = null;
    let bestScore = 0;
    for (const video of document.querySelectorAll('video')) {
      // Prefer a playing video, then the one that takes up the most space.
      const score = visibleArea(video) * (video.paused ? 1 : 10);
      if (score > bestScore) {
        best = video;
        bestScore = score;
      }
    }
    return best;
  }

  // Small previews in a feed get a button, but don't open the panel by themselves.
  function isWatching(video, site) {
    if (site.videoPath?.test(location.pathname)) return true;
    const r = video.getBoundingClientRect();
    return r.height >= innerHeight * 0.7 || r.width * r.height >= innerWidth * innerHeight * 0.35;
  }

  // Looks outward from the video for its text. Stops before reaching another
  // visible video, so it can't use that video's text.
  function findVideoText(video, site) {
    const selectors = site.videoText ?? site.selectors;
    const usable = (node) => node.getClientRects().length > 0 && SF.tokenize(node.innerText).length > 0;
    for (let box = video.parentElement; box; box = box.parentElement) {
      const others = [...box.querySelectorAll('video')].some((v) => v !== video && v.getClientRects().length > 0);
      if (others) break;
      for (const selector of selectors) {
        const found = [...box.querySelectorAll(selector)].find(usable);
        if (found) return found.innerText;
      }
    }
    if (!site.videoText) return '';

    // TikTok can show the current video's description in a layer outside the
    // video's own section. Use it only if it's the only one on screen, because
    // picking between several could give another video's text.
    const onScreen = [...document.querySelectorAll(site.videoText.join(','))].filter((node) => {
      const r = node.getBoundingClientRect();
      const x = (r.left + r.right) / 2;
      const y = (r.top + r.bottom) / 2;
      return x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight && usable(node);
    });
    return onScreen.length === 1 ? onScreen[0].innerText : '';
  }

  function findCaption(video, site) {
    const lines = [];
    if (site.captions) {
      for (const node of document.querySelectorAll(site.captions)) {
        if (node.getClientRects().length > 0) lines.push(node.textContent);
      }
    }
    if (lines.length === 0) {
      for (const track of video.textTracks) {
        if (track.mode !== 'showing' || !['captions', 'subtitles'].includes(track.kind)) continue;
        for (const cue of track.activeCues ?? []) lines.push(String(cue.text ?? '').replace(/<[^>]*>/g, ''));
      }
    }
    return lines.join(' ').replace(/\s+/g, ' ').trim();
  }

  const CAPTIONS_ON_MS = 10000; // captions count as on for this long after the last one
  const SPEECH_FIRST_MS = 30000; // screen text waits this long after the last speech or caption
  const NOTES = { speech: 'fromSpeech', screen: 'fromScreen', signing: 'fromSigning' };

  // Whether a line read from the video is shown in sign, as its rank for
  // panel.offer(): 2 for speech, 1 for screen text, or 0 to keep it in the
  // transcript only. heardAt and captionSeenAt are when speech and captions were
  // last seen.
  //
  // The site's own captions are more reliable than AI speech reading, so they're
  // used while they're on. Screen text is often a title, a name or a logo, so
  // it's shown only when nothing has been said for a while. Otherwise it would
  // keep pushing out the speech, which arrives later.
  function signRank(kind, now, { heardAt, captionSeenAt }) {
    if (kind === 'speech') return now - captionSeenAt < CAPTIONS_ON_MS ? 0 : 2;
    return now - Math.max(heardAt, captionSeenAt) < SPEECH_FIRST_MS ? 0 : 1;
  }

  async function watchVideos({ site, settings, clips, panel, createButton }) {
    let current = null; // { video, page, key, text }
    let candidateKey = null;
    let handledKey = null; // already opened for this video, so don't open again
    let lastCaption = '';
    let captionSeenAt = 0;
    let heardAt = 0; // when the last speech line arrived
    let buttonHost = null;
    let stopped = false;
    const live = await SF.createLive({
      onNewLine(line) {
        const now = Date.now();
        const rank = signRank(line.kind, now, { heardAt, captionSeenAt });
        if (line.kind === 'speech') heardAt = now;
        // A line that isn't shown is still in the transcript.
        if (rank > 0 && panel.mode() === 'video' && SF.tokenize(line.text).length > 0) {
          panel.offer(line.text, () => {}, NOTES[line.kind], line.lang, rank);
        }
      },
    });

    // Signs the avatar reads are shown in sign too, as their ASL clip, which
    // lets the viewer check what was read.
    const signing = await SF.createSigning({
      onSign(word) {
        if (panel.mode() === 'video') panel.offer(word, () => {}, NOTES.signing, 'en', 2);
      },
    });

    function removeButton() {
      buttonHost?.remove();
      buttonHost = null;
    }

    function openFor({ video, text }, opener = null) {
      handledKey = current.key;
      lastCaption = '';
      heardAt = 0; // speech from the last video doesn't hold back this one's screen text
      panel.open(text, {
        clips,
        settings,
        opener,
        mode: 'video',
        focus: opener !== null, // opening by itself must not take over the keyboard
        // Use the video that's showing now, because sites can replace it.
        avoid: () => {
          const shown = current?.video ?? video;
          return shown.isConnected ? shown.getBoundingClientRect() : null;
        },
        note: text ? (site.captions ? 'turnOnCaptions' : 'fromVideo') : null,
        emptyMessage: 'noVideoText',
        // Shows the transcript. Selecting a line shows it in sign.
        extra: (t) => {
          const both = document.createElement('div');
          both.append(
            signing.mount(t, (word) => panel.showNow(word, NOTES.signing, 'en')),
            live.mount(t, (line) => panel.showNow(line.text, NOTES[line.kind], line.lang)),
          );
          return both;
        },
      });
      updateCaption();
      followVideo();
    }

    // Only read the video the panel is open for, and only while it can be seen.
    function followVideo() {
      if (stopped) return;
      const reading = current && !document.hidden && panel.mode() === 'video';
      live.follow(reading ? { video: current.video, key: handledKey } : null);
      signing.follow(reading ? { video: current.video, key: handledKey } : null);
    }

    function updateCaption() {
      if (panel.mode() !== 'video') return;
      const caption = findCaption(current.video, site);
      if (caption) captionSeenAt = Date.now();
      if (!caption || caption === lastCaption) return;
      const text = SF.newCaptionText(lastCaption, caption);
      if (SF.tokenize(text).length === 0) return;
      // offer() shows it now, or keeps it for the "latest caption" button.
      if (panel.offer(text, () => { lastCaption = caption; })) lastCaption = caption;
    }

    function updateButton(video) {
      if (panel.mode()) return removeButton();
      if (!buttonHost?.isConnected) {
        buttonHost = createButton((button) => {
          if (current) openFor(current, button);
        });
        buttonHost.dataset.floating = '';
        buttonHost.dataset.video = '';
        document.documentElement.append(buttonHost);
        SF.bringToFront(buttonHost);
      }
      const r = video.getBoundingClientRect();
      buttonHost.style.left = `${Math.max(8, r.left + 12)}px`;
      buttonHost.style.top = `${Math.max(8, r.top + 12)}px`;
    }

    function tick() {
      if (stopped || document.hidden) return;
      const video = settings.enabled ? findMainVideo() : null;
      if (!video) {
        current = null;
        candidateKey = null;
        removeButton();
        followVideo();
        // Leave the panel open: the video may only be scrolled out of view.
        return;
      }

      const page = `${location.pathname}${location.search}`;
      let text = findVideoText(video, site);
      // YouTube hides its title in full screen. Keep the text already found, as
      // long as it's still the same video on the same page.
      if (!text && document.fullscreenElement && current?.video === video && current.page === page) {
        text = current.text;
      }
      const key = `${page}|${text}`;
      // When moving between videos, the old title can stay for a moment. Wait
      // until the page and text match on two checks in a row.
      const settled = key === candidateKey;
      candidateKey = key;
      current = { video, page, key, text };

      if (settled && key !== handledKey && !video.paused && isWatching(video, site)) {
        const mode = panel.mode();
        // Reading can find words in a video that has no text of its own.
        const hasWords = text || live.isOn() || signing.isOn() || findCaption(video, site);
        // An open panel also updates for a video without text, so it doesn't keep
        // showing words from the previous video.
        if (mode === 'video' || (mode === null && settings.popOnVideo && hasWords)) openFor(current);
      }
      updateCaption();
      updateButton(video);
      followVideo();
    }

    document.addEventListener('visibilitychange', followVideo);
    document.addEventListener('fullscreenchange', () => {
      // Full screen covers the page, so move these back on top of it.
      if (buttonHost) SF.bringToFront(buttonHost);
      panel.bringToFront();
      tick();
    });
    addEventListener('scroll', () => current && buttonHost && updateButton(current.video), { capture: true, passive: true });
    addEventListener('resize', () => current && buttonHost && updateButton(current.video));
    const ticker = setInterval(tick, TICK_MS);

    return {
      reset: removeButton,
      stop() {
        stopped = true;
        clearInterval(ticker);
        live.stop();
        signing.stop();
      },
    };
  }

  Object.assign(SF, { watchVideos, signRank });
})();
