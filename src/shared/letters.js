// Which image shows each fingerspelling letter, and whether a signer has checked it.
//
// status:
//   'unreviewed'  has an image, but no fluent signer has confirmed it yet
//   'reviewed'    confirmed by a fluent signer
//   'withheld'    the available image was reported wrong, so none is shown
//
// To fix or approve a letter, see "Checking the letters" in README.md.
(() => {
  const SF = (globalThis.SignFeed ??= {});

  const kslFiles = {
    ㄱ: 'g', ㄴ: 'n', ㄷ: 'd', ㄹ: 'r', ㅁ: 'm', ㅂ: 'b', ㅅ: 's', ㅆ: 'ss',
    ㅇ: 'ng', ㅈ: 'j', ㅊ: 'ch', ㅋ: 'k', ㅌ: 't', ㅍ: 'p', ㅎ: 'h',
    ㅏ: 'a', ㅑ: 'ya', ㅓ: 'eo', ㅕ: 'yeo', ㅗ: 'o', ㅛ: 'yo', ㅜ: 'u', ㅠ: 'yu',
    ㅣ: 'i', ㅐ: 'ae', ㅒ: 'yae', ㅚ: 'oe', ㅟ: 'wi', ㅢ: 'ui',
  };

  const ksl = {};
  for (const [letter, name] of Object.entries(kslFiles)) {
    ksl[letter] = {
      image: `signs/ksl/${name}.jpg`,
      status: 'unreviewed',
      credit: 'kslCredit',
      licence: 'CC BY-SA 3.0',
      licenceUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
      source: `https://commons.wikimedia.org/wiki/File:KSL_${name}.jpg`,
    };
  }
  // Reported wrong on the source's talk page. Do not add the Wikimedia photos back.
  for (const letter of 'ㅡㅔㅖ') ksl[letter] = { image: null, status: 'withheld' };

  const asl = {};
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
    asl[letter] = {
      image: `signs/asl/${letter}.svg`,
      status: 'unreviewed',
      // Public domain: no credit is shown under the drawing. CREDITS.md names the source.
      source: `https://commons.wikimedia.org/wiki/File:Sign_language_${letter.toUpperCase()}.svg`,
    };
  }

  const ALPHABETS = { ko: ksl, en: asl, latin: asl };

  // Where sets of sign clips come from. In signs/clips.json, "from" names one.
  const CLIP_SOURCES = {
    popsign: {
      status: 'clipUnreviewed',
      credit: 'popsignCredit',
      licence: 'CC BY 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
      source: 'https://signdata.cc.gatech.edu/view/datasets/popsign_v1_0/index.html',
    },
  };

  function letterImage(lang, letter) {
    return ALPHABETS[lang]?.[letter] ?? { image: null, status: 'missing' };
  }

  Object.assign(SF, { ALPHABETS, CLIP_SOURCES, letterImage });
})();
