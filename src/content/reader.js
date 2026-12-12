// Takes sound and pictures from a playing video and sends them to the AI models
// in the extension's hidden page. See src/backend/.
(() => {
  const SF = (globalThis.SignFeed ??= {});

  const RATE = 16000;
  const CHUNK = RATE / 2; // send half a second of sound at a time
  const FRAME_MS = 2000;
  const FRAME_TIMEOUT_MS = 15000;
  const FRAME_SIZE = 960; // longer side, in pixels
  const REPEAT_MS = 30000; // don't repeat text that's still on screen
  const MAX_RETRIES = 3;
  const SILENT_MS = 3000; // reconnect after this long without sound
  const MAX_SILENT_MS = 60000;
  const PAUSE_MS = 600; // time for the last sound to arrive after a pause
  const NO_SPEECH_CHUNKS = 40; // after 20 seconds of sound, say that no speech was heard

  // Converts sound to 16 kHz by averaging. Calls onChunk with each Int16Array.
  function createResampler(onChunk, size = CHUNK) {
    let chunk = new Int16Array(size);
    let filled = 0;
    let sum = 0;
    let count = 0;
    let position = 0; // how far through the current output sample, from 0 to 1
    return function push(samples, sampleRate) {
      const step = RATE / sampleRate;
      for (const sample of samples) {
        sum += sample;
        count += 1;
        position += step;
        while (position >= 1) {
          position -= 1;
          const value = count > 0 ? sum / count : sample;
          chunk[filled++] = Math.max(-1, Math.min(1, value)) * 32767;
          sum = 0;
          count = 0;
          if (filled === size) {
            onChunk(chunk);
            chunk = new Int16Array(size);
            filled = 0;
          }
        }
      }
    };
  }

  function toBase64(int16) {
    const bytes = new Uint8Array(int16.buffer, int16.byteOffset, int16.byteLength);
    let text = '';
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(text);
  }

  // How alike two texts are, from 0 to 1, based on the letter pairs they share.
  function similarity(a, b) {
    const pairs = new Map();
    for (let i = 0; i < a.length - 1; i++) {
      const pair = a.slice(i, i + 2);
      pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
    }
    let shared = 0;
    for (let i = 0; i < b.length - 1; i++) {
      const pair = b.slice(i, i + 2);
      const left = pairs.get(pair) ?? 0;
      if (left > 0) {
        shared += 1;
        pairs.set(pair, left - 1);
      }
    }
    return (2 * shared) / Math.max(1, a.length + b.length - 2);
  }

  // The same text can be read slightly differently each time, and scrolling text
  // moves a little. Short text has to match exactly, and numbers always do.
  function isSameText(a, b) {
    if (a === b) return true;
    const length = Math.min(a.length, b.length);
    if (length < 16 || a.replace(/\P{N}/gu, '') !== b.replace(/\P{N}/gu, '')) return false;
    return similarity(a, b) >= (length >= 40 ? 0.5 : 0.8);
  }

  // Leaves out text seen recently. Spaces and punctuation are ignored, because
  // the reader sometimes adds or misses them.
  function createRepeatFilter() {
    let seen = []; // { key, at } for each line that was shown
    return (lines, now) => {
      seen = seen.filter(({ at }) => now - at <= REPEAT_MS);
      return lines.filter((line) => {
        const key = line.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
        const match = seen.find((shown) => isSameText(shown.key, key));
        if (match) match.at = now;
        else seen.push({ key, at: now });
        return !match;
      });
    };
  }

  function mixToMono(data) {
    const mono = new Float32Array(data.numberOfFrames);
    const plane = new Float32Array(data.numberOfFrames);
    for (let channel = 0; channel < data.numberOfChannels; channel++) {
      data.copyTo(plane, { planeIndex: channel, format: 'f32-planar' });
      for (let i = 0; i < mono.length; i++) mono[i] += plane[i] / data.numberOfChannels;
    }
    return mono;
  }

  // Reads the video's sound without changing what's played. Returns a stop function.
  //
  // When a player changes its source, such as after an advert, the old sound
  // track can stay "live" but send nothing. So this switches to each new track,
  // and reconnects if the video is playing but no sound arrives.
  function captureSound(video, onChunk, onBlocked) {
    let stopped = false;
    let stream = null;
    let sound = null; // the track being read
    let current = 0; // goes up each time it switches, so older tracks stop
    let heardAt = Date.now();
    let lastTime = video.currentTime;
    let patience = SILENT_MS;

    async function read(track) {
      const mine = ++current;
      const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
      const push = createResampler((chunk) => { if (!stopped && mine === current) onChunk(chunk); });
      try {
        while (!stopped && mine === current) {
          const { done, value } = await reader.read();
          if (done) break;
          try {
            if (stopped || mine !== current) break;
            heardAt = Date.now();
            patience = SILENT_MS;
            push(mixToMono(value), value.sampleRate);
          } finally {
            value.close();
          }
        }
      } finally {
        reader.cancel().catch(() => {});
        track.stop();
      }
    }

    function use(track) {
      if (track.kind === 'video') return track.stop(); // only sound is needed
      // The browser also reports the first track as newly added. Reading it twice
      // would stop it when the first read finishes.
      if (track === sound) return;
      sound = track;
      read(track).catch((error) => console.warn('Sign Feed: could not read the sound.', error));
    }

    // Only the newest capture of a video gets sound. Stop the old one first, so
    // its cleanup can't turn off the new one.
    function connect() {
      heardAt = Date.now();
      stream?.getTracks().forEach((track) => track.stop());
      try {
        const next = video.captureStream();
        stream = next;
        next.addEventListener('addtrack', ({ track }) => {
          if (!stopped && stream === next) use(track);
        });
        next.getVideoTracks().forEach(use);
        const newest = next.getAudioTracks().filter((track) => track.readyState === 'live').at(-1);
        if (newest) use(newest);
      } catch {
        clearInterval(watchdog);
        onBlocked(); // for example, a protected video
      }
    }

    const watchdog = setInterval(() => {
      const playing = !video.paused && video.currentTime !== lastTime;
      lastTime = video.currentTime;
      if (!playing) {
        heardAt = Date.now();
      } else if (Date.now() - heardAt > patience) {
        // The video may really have no sound, so wait longer each time.
        patience = Math.min(patience * 2, MAX_SILENT_MS);
        connect();
      }
    }, 1000);

    connect();
    return () => {
      stopped = true;
      clearInterval(watchdog);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }

  // onStatus({ speech, screen, percent, soundBlocked, pictureBlocked, otherLanguage, noSpeech })
  // onLine({ kind: 'speech' | 'screen', text })
  function createReader({ onStatus, onLine }) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    let port = null;
    let run = 0; // goes up with each start and stop, so old results are ignored
    let video = null;
    let lang = 'auto';
    let status = {};
    let stopSound = null;
    let frameTimer = 0;
    let frameSentAt = 0; // 0 when no picture is being read
    let retries = 0;
    let chunksSinceSpeech = 0;
    let pauseTimer = 0;
    let isNew = createRepeatFilter();

    function setStatus(changes) {
      status = { ...status, ...changes };
      onStatus(status);
    }

    function send(message) {
      try {
        port?.postMessage({ ...message, session: run });
      } catch {
        // The port just closed. onDisconnect deals with it.
      }
    }

    function sendFrame() {
      if (video.paused || video.seeking || !video.videoWidth) return;
      if (frameSentAt && Date.now() - frameSentAt < FRAME_TIMEOUT_MS) return;
      const scale = Math.min(1, FRAME_SIZE / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      let url;
      try {
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        url = canvas.toDataURL('image/jpeg', 0.9);
      } catch {
        clearInterval(frameTimer);
        frameTimer = 0;
        setStatus({ pictureBlocked: true });
        return;
      }
      frameSentAt = Date.now();
      send({ type: 'frame', jpeg: url.slice(url.indexOf(',') + 1) });
    }

    // A piece of speech ends with a pause in the sound. When the video stops, no
    // more sound arrives, so send silence or the last sentence wouldn't be read.
    function finishSpeech() {
      clearTimeout(pauseTimer);
      pauseTimer = setTimeout(() => {
        pauseTimer = 0;
        if (!video?.paused) return;
        const silence = toBase64(new Int16Array(CHUNK));
        for (let i = 0; i < 3; i++) send({ type: 'audio', pcm: silence });
      }, PAUSE_MS);
    }

    function capture() {
      if (!video) return;
      if (status.speech === 'ready' && !stopSound) {
        video.addEventListener('pause', finishSpeech); // also happens when it ends
        stopSound = captureSound(
          video,
          (chunk) => {
            if (!video || (video.paused && !pauseTimer)) return;
            send({ type: 'audio', pcm: toBase64(chunk) });
            chunksSinceSpeech += 1;
            if (chunksSinceSpeech >= NO_SPEECH_CHUNKS && !status.noSpeech) setStatus({ noSpeech: true });
          },
          () => setStatus({ soundBlocked: true }),
        );
      }
      if (status.screen === 'ready' && !frameTimer && !status.pictureBlocked) {
        frameTimer = setInterval(sendFrame, FRAME_MS);
        sendFrame();
      }
    }

    function stopCapture() {
      stopSound?.();
      stopSound = null;
      video?.removeEventListener('pause', finishSpeech);
      clearTimeout(pauseTimer);
      pauseTimer = 0;
      clearInterval(frameTimer);
      frameTimer = 0;
      frameSentAt = 0;
    }

    function handle(message) {
      if (message.type === 'status') {
        const { speech, screen, percent } = message;
        if (speech === 'ready' || screen === 'ready') retries = 0;
        setStatus({ speech, screen, percent });
        capture();
      } else if (message.session !== run) {
        // From a video that's no longer being read.
      } else if (message.type === 'speech') {
        chunksSinceSpeech = 0;
        if (status.otherLanguage || status.noSpeech) setStatus({ otherLanguage: false, noSpeech: false });
        onLine({ kind: 'speech', text: message.text, lang: message.lang });
      } else if (message.type === 'otherLanguage') {
        chunksSinceSpeech = 0;
        if (!status.otherLanguage || status.noSpeech) setStatus({ otherLanguage: true, noSpeech: false });
      } else if (message.type === 'screen') {
        frameSentAt = 0;
        const lines = isNew(message.lines, Date.now());
        if (lines.length > 0) onLine({ kind: 'screen', text: lines.join(' ') });
      }
    }

    async function connect(thisRun) {
      try {
        const reply = await chrome.runtime.sendMessage({ type: 'sign-feed-ai-open' });
        if (!reply?.ok) throw new Error(reply?.error ?? 'No reply');
        if (thisRun !== run) return;
        const newPort = chrome.runtime.connect({ name: 'sign-feed-ai' });
        port = newPort;
        newPort.onMessage.addListener((message) => { if (port === newPort) handle(message); });
        newPort.onDisconnect.addListener(() => {
          if (port !== newPort) return;
          port = null;
          stopCapture();
          if (video) retry(run);
        });
        send({ type: 'start', lang });
      } catch (error) {
        console.warn('Sign Feed: could not start the video reader.', error);
        if (thisRun === run) retry(thisRun);
      }
    }

    function retry(thisRun) {
      retries += 1;
      if (retries > MAX_RETRIES) return setStatus({ speech: 'failed', screen: 'failed' });
      setTimeout(() => { if (thisRun === run && video) connect(thisRun); }, 1000);
    }

    function start(newVideo, newLang) {
      stopCapture();
      run += 1;
      video = newVideo;
      lang = newLang;
      retries = 0;
      chunksSinceSpeech = 0;
      isNew = createRepeatFilter();
      status = { speech: 'loading', screen: 'loading', percent: status.percent ?? 0 };
      onStatus(status);
      if (port) send({ type: 'start', lang });
      else connect(run);
    }

    function stop() {
      stopCapture();
      run += 1;
      video = null;
      const oldPort = port;
      port = null;
      oldPort?.disconnect();
    }

    return { start, stop };
  }

  Object.assign(SF, { createReader, createRepeatFilter, createResampler, toBase64 });
})();
