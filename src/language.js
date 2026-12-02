// Turns post text into words and fingerspelling letters. No DOM or browser APIs,
// so the tests can run it in Node.
(() => {
  const SF = (globalThis.SignFeed ??= {});

  const LEADS = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
  const VOWELS = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
  const TAILS = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];

  // Letters without a photo of their own, shown as their component letters.
  // ㅆ is absent because it has its own photo.
  const PARTS = {
    ㄲ: 'ㄱㄱ', ㄸ: 'ㄷㄷ', ㅃ: 'ㅂㅂ', ㅉ: 'ㅈㅈ',
    ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ',
    ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ',
    ㅘ: 'ㅗㅏ', ㅙ: 'ㅗㅐ', ㅝ: 'ㅜㅓ', ㅞ: 'ㅜㅔ',
  };

  // Common particles, longest first so 에서는 is tried before 는.
  const PARTICLES = [
    '에서는', '에게서', '으로는', '이라고', '까지는', '부터는',
    '에서', '에게', '한테', '으로', '까지', '부터', '처럼', '보다', '라고', '이랑', '하고',
    '은', '는', '이', '가', '을', '를', '의', '에', '도', '만', '와', '과', '로', '랑',
  ].sort((a, b) => b.length - a.length);

  const WORD = /[가-힣ㄱ-ㅎㅏ-ㅣ]+|\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['’]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*|[0-9]+/gu;
  const LINK = /(?:https?:\/\/|www\.)\S+/giu;

  function splitSyllable(char) {
    const index = char.codePointAt(0) - 0xac00;
    if (index < 0 || index > 11171) return [char];
    const lead = LEADS[Math.floor(index / 588)];
    const vowel = VOWELS[Math.floor((index % 588) / 28)];
    const tail = TAILS[index % 28];
    return tail ? [lead, vowel, tail] : [lead, vowel];
  }

  // Each letter records which character of the word it belongs to (position),
  // and the combined letter it came from (from), if any.
  function spellKorean(word) {
    return [...word].flatMap((char, position) =>
      splitSyllable(char).flatMap((jamo) =>
        PARTS[jamo]
          ? [...PARTS[jamo]].map((letter) => ({ letter, from: jamo, position }))
          : [{ letter: jamo, from: null, position }]
      )
    );
  }

  function spellEnglish(word) {
    return [...word].flatMap((char, position) =>
      [...char.normalize('NFD').toLowerCase()]
        .filter((letter) => /\p{L}/u.test(letter))
        .map((letter) => ({ letter, from: null, position }))
    );
  }

  // 'latin' is Latin letters in a language other than English, such as Swahili.
  // They're spelled with the same letters as English.
  function spell({ text, lang }) {
    if (lang === 'ko') return spellKorean(text);
    if (lang === 'en' || lang === 'latin') return spellEnglish(text);
    return [...text].map((letter, position) => ({ letter, from: null, position }));
  }

  // Splits where the script changes, so "BTS가" becomes "BTS" and "가".
  // spoken: the language of a speech transcript, if known. Latin words count as
  // English unless it's another language. Korean speech often has English words.
  function tokenize(text, spoken = null) {
    const latin = spoken && spoken !== 'en' && spoken !== 'ko' ? 'latin' : 'en';
    const clean = String(text ?? '').normalize('NFC').replace(LINK, ' ');
    return Array.from(clean.matchAll(WORD), ([match]) => {
      if (/^[0-9]/.test(match)) return { text: match, lang: 'num' };
      if (/^[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(match)) {
        // ㅋㅋㅋㅋㅋㅋ is laughter. Two are enough to show it.
        return { text: match.replace(/([ㄱ-ㅎㅏ-ㅣ])\1{2,}/g, '$1$1'), lang: 'ko' };
      }
      return { text: match, lang: latin };
    });
  }

  // The word as written, then the word without its particle. This is a guess,
  // not grammar analysis: 고양이 (cat) also gives 고양. Callers try the first
  // form first and never replace the displayed word.
  function lookupForms({ text, lang }) {
    if (lang === 'en') return [text.toLowerCase().replace(/’/g, "'")];
    if (lang !== 'ko') return [text];
    const particle = PARTICLES.find((p) => text.endsWith(p) && [...text].length - [...p].length >= 2);
    return particle ? [text, text.slice(0, -particle.length)] : [text];
  }

  function dictionaryLinks(word) {
    // The dictionaries are for Korean and English words only.
    if (word.lang === 'num' || word.lang === 'latin') return [];
    const base =
      word.lang === 'ko'
        ? 'https://sldict.korean.go.kr/front/search/searchAllList.do?searchKeyword='
        : 'https://www.signingsavvy.com/search/';
    return lookupForms(word).map((form) => ({ form, url: base + encodeURIComponent(form) }));
  }

  // clips: { ko: { 사랑: { file, credit } }, en: { love: { file, credit } } }
  function findClip(word, clips) {
    const entries = clips?.[word.lang];
    if (!entries) return null;
    const form = lookupForms(word).find((f) => Object.hasOwn(entries, f));
    return form === undefined ? null : { ...entries[form], form };
  }

  // Captions often repeat the end of the previous caption, or grow word by word.
  // Returns only the words that come after the part they share.
  function newCaptionText(previous, next) {
    const before = previous.split(/\s+/).filter(Boolean);
    const after = next.split(/\s+/).filter(Boolean);
    let shared = Math.min(before.length, after.length);
    while (shared > 0 && before.slice(-shared).join(' ') !== after.slice(0, shared).join(' ')) shared -= 1;
    return after.slice(shared).join(' ');
  }

  Object.assign(SF, { newCaptionText, splitSyllable, spell, tokenize, lookupForms, dictionaryLinks, findClip });
})();
