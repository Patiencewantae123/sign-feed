// Finds the language of written text, such as a post, a caption or screen text,
// among the languages of XLM-RoBERTa. It uses the browser's own language
// detector, so nothing leaves the device and nothing is downloaded. Pure parts
// run in Node, so the tests can check them.
(() => {
  const SF = (globalThis.SignFeed ??= {});

  // XLM-RoBERTa's languages, as its model card lists them. Its paper counts 100,
  // because it counts some of them twice, in two writing systems.
  // https://huggingface.co/FacebookAI/xlm-roberta-base
  const XLMR_LANGUAGES = [
    'af', 'am', 'ar', 'as', 'az', 'be', 'bg', 'bn', 'br', 'bs', 'ca', 'cs', 'cy', 'da', 'de', 'el',
    'en', 'eo', 'es', 'et', 'eu', 'fa', 'fi', 'fr', 'fy', 'ga', 'gd', 'gl', 'gu', 'ha', 'he', 'hi',
    'hr', 'hu', 'hy', 'id', 'is', 'it', 'ja', 'jv', 'ka', 'kk', 'km', 'kn', 'ko', 'ku', 'ky', 'la',
    'lo', 'lt', 'lv', 'mg', 'mk', 'ml', 'mn', 'mr', 'ms', 'my', 'ne', 'nl', 'no', 'om', 'or', 'pa',
    'pl', 'ps', 'pt', 'ro', 'ru', 'sa', 'sd', 'si', 'sk', 'sl', 'so', 'sq', 'sr', 'su', 'sv', 'sw',
    'ta', 'te', 'th', 'tl', 'tr', 'ug', 'uk', 'ur', 'uz', 'vi', 'xh', 'yi', 'zh',
  ];
  const KNOWN = new Set(XLMR_LANGUAGES);

  // Codes the browser uses for some of these languages.
  const ALIASES = { iw: 'he', fil: 'tl', jw: 'jv', nb: 'no', nn: 'no', in: 'id', ji: 'yi' };

  // In short text, the detector often names the wrong language. Latin letters
  // need this many characters, or this many if the detector says it's sure.
  // Shorter text keeps the usual treatment, where Latin letters count as English.
  // Chosen on FLORES-200: English stayed English at least 99.6% of the time at
  // every length, and 97.8% of full sentences in other Latin-letter languages
  // were no longer taken for English.
  const MIN_LATIN_CHARS = 75;
  const MIN_LATIN_CHARS_SURE = 40;

  // Common English words that other languages rarely use. If text has one, it's
  // treated as English, so its English words keep their sign clips. Not "are",
  // which is a common Romanian word.
  const ENGLISH_WORDS = new Set([
    'the', 'and', 'you', 'your', 'this', 'that', 'with', 'have', 'has', 'what', 'they', 'just',
    "it's", "don't", "i'm", 'thanks', 'thank', 'would', 'their', 'there', 'about', 'been', 'which',
    'when', 'not', 'but',
  ]);

  // Not English, but the language isn't known, so no name is shown.
  const UNKNOWN = 'und';

  // Kikuyu and Kamba write ĩ and ũ. The detector doesn't know these languages
  // and names others for them, such as Vietnamese, Slovak or Swahili. Of
  // XLM-RoBERTa's languages, only Vietnamese uses ĩ and ũ, always with letters
  // such as ơ, ư, â or đ. In FLORES-200, 1,008 of 1,012 Kikuyu sentences had ĩ or
  // ũ without these, and no Vietnamese sentence did.
  const KIKUYU_KAMBA_LETTERS = /[ĩũ]/iu;
  // After splitting letters from their marks: â ê ô, ă, ơ ư, hooks, dots below, đ.
  const VIETNAMESE_MARKS = /[̛̣̂̆̉đ]/iu;

  function normalize(code) {
    const plain = String(code ?? '');
    return ALIASES[plain] ?? ALIASES[plain.split('-')[0]] ?? plain.split('-')[0];
  }

  function hasEnglishWord(text) {
    return text.toLowerCase().replace(/’/g, "'").split(/[^\p{L}']+/u).some((word) => ENGLISH_WORDS.has(word));
  }

  // text: what was checked. found: the detector's answer, as
  // { isReliable, languages: [{ language, percentage }] }.
  // Returns an XLM-RoBERTa language code, UNKNOWN for text that isn't English
  // but whose language can't be named, or null if it isn't clear enough.
  function chooseTextLanguage(text, found) {
    const clean = String(text ?? '').normalize('NFC');
    if (KIKUYU_KAMBA_LETTERS.test(clean) && !VIETNAMESE_MARKS.test(clean.normalize('NFD'))) {
      return hasEnglishWord(clean) ? null : UNKNOWN;
    }
    const code = normalize(found?.languages?.[0]?.language);
    if (!KNOWN.has(code)) return null;
    // Only Latin letters can be mistaken for English. Other writing systems
    // narrow down the language by themselves.
    if (!/\p{Script=Latin}/u.test(clean)) return code;
    if (code === 'en') return 'en';
    const length = [...clean.trim()].length;
    if (length < (found.isReliable ? MIN_LATIN_CHARS_SURE : MIN_LATIN_CHARS)) return null;
    return hasEnglishWord(clean) ? null : code;
  }

  async function detectTextLanguage(text) {
    const detect = globalThis.chrome?.i18n?.detectLanguage;
    if (!String(text ?? '').trim()) return null;
    if (!detect) return chooseTextLanguage(text, null);
    try {
      return chooseTextLanguage(text, await chrome.i18n.detectLanguage(String(text)));
    } catch {
      return chooseTextLanguage(text, null); // for example, the extension was reloaded
    }
  }

  // The language's name in the interface language, such as "Kiswahili" or "스와힐리어".
  function languageName(code, uiLang) {
    if (!code || code === UNKNOWN) return null;
    try {
      const name = new Intl.DisplayNames([uiLang], { type: 'language', fallback: 'none' }).of(code === 'jw' ? 'jv' : code);
      return name && name !== code ? name : null;
    } catch {
      return null;
    }
  }

  Object.assign(SF, { XLMR_LANGUAGES, chooseTextLanguage, detectTextLanguage, languageName });
})();
