import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/shared/language.js';

const SF = globalThis.SignFeed;
const letters = (text) => SF.tokenize(text).map((word) => SF.spell(word).map((l) => l.letter).join(''));
const texts = (text) => SF.tokenize(text).map((word) => `${word.lang}:${word.text}`);

test('splits every Hangul syllable the same way Unicode does', () => {
  // NFD gives an independent answer, using separate code points for each position.
  const L = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
  const V = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
  const T = [...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
  for (let code = 0xac00; code <= 0xd7a3; code++) {
    const syllable = String.fromCodePoint(code);
    const [l, v, t] = [...syllable.normalize('NFD')].map((c) => c.codePointAt(0));
    const expected = [L[l - 0x1100], V[v - 0x1161], ...(t ? [T[t - 0x11a8]] : [])];
    assert.deepEqual(SF.splitSyllable(syllable), expected, syllable);
  }
});

test('spells Korean, including combined letters', () => {
  assert.deepEqual(letters('사랑'), ['ㅅㅏㄹㅏㅇ']);
  assert.deepEqual(letters('값'), ['ㄱㅏㅂㅅ']);
  assert.deepEqual(letters('꽃'), ['ㄱㄱㅗㅊ']);
  assert.deepEqual(letters('왜 뭐 웨'), ['ㅇㅗㅐ', 'ㅁㅜㅓ', 'ㅇㅜㅔ']);
  assert.deepEqual(letters('있'), ['ㅇㅣㅆ']);
});

test('records which combined letter a part came from, and its position', () => {
  assert.deepEqual(SF.spell({ text: '가꽃', lang: 'ko' }).map((l) => [l.letter, l.from, l.position]), [
    ['ㄱ', null, 0], ['ㅏ', null, 0],
    ['ㄱ', 'ㄲ', 1], ['ㄱ', 'ㄲ', 1], ['ㅗ', null, 1], ['ㅊ', null, 1],
  ]);
});

test('spells English, including apostrophes and accents', () => {
  assert.deepEqual(letters("Don't"), ['dont']);
  assert.deepEqual(letters('Café'), ['cafe']);
  assert.deepEqual(letters('Café'), ['cafe']);
});

test('splits mixed text by language', () => {
  assert.deepEqual(texts('BTS가 2026년 Hello!'), ['en:BTS', 'ko:가', 'num:2026', 'ko:년', 'en:Hello']);
  assert.deepEqual(texts('#수어_sign @user'), ['ko:수어', 'en:sign', 'en:user']);
});

test('ignores links, emoji and empty text', () => {
  assert.deepEqual(texts('안녕 https://example.com/a?b=c 😀'), ['ko:안녕']);
  assert.deepEqual(texts('😀 ... !!!'), []);
  assert.deepEqual(texts(''), []);
  assert.deepEqual(texts(undefined), []);
});

test('joins decomposed Hangul and shortens repeated letters', () => {
  assert.deepEqual(texts('사랑'.normalize('NFD')), ['ko:사랑']);
  assert.deepEqual(texts('ㅋㅋㅋㅋㅋㅋ'), ['ko:ㅋㅋ']);
});

test('looks up the word as written before trying it without a particle', () => {
  assert.deepEqual(SF.lookupForms({ text: '사랑을', lang: 'ko' }), ['사랑을', '사랑']);
  assert.deepEqual(SF.lookupForms({ text: '학교에서는', lang: 'ko' }), ['학교에서는', '학교']);
  assert.deepEqual(SF.lookupForms({ text: '나는', lang: 'ko' }), ['나는']);
  assert.deepEqual(SF.lookupForms({ text: 'Don’t', lang: 'en' }), ["don't"]);
});

test('prefers an exact clip and handles words named like object properties', () => {
  const clips = {
    ko: { 고양이: { file: 'cat.mp4' }, 고양: { file: 'city.mp4' }, 사랑: { file: 'love.mp4' } },
    en: {},
  };
  assert.equal(SF.findClip({ text: '고양이', lang: 'ko' }, clips).file, 'cat.mp4');
  assert.deepEqual(SF.findClip({ text: '사랑을', lang: 'ko' }, clips), { file: 'love.mp4', form: '사랑' });
  assert.equal(SF.findClip({ text: 'constructor', lang: 'en' }, clips), null);
  assert.equal(SF.findClip({ text: '7', lang: 'num' }, clips), null);
  assert.equal(SF.findClip({ text: '사랑', lang: 'ko' }, {}), null);
});

test('dictionary links encode the word', () => {
  assert.deepEqual(SF.dictionaryLinks({ text: '사랑', lang: 'ko' }), [
    { form: '사랑', url: 'https://sldict.korean.go.kr/front/search/searchAllList.do?searchKeyword=%EC%82%AC%EB%9E%91' },
  ]);
  assert.equal(SF.dictionaryLinks({ text: 'Love', lang: 'en' })[0].url, 'https://www.signingsavvy.com/search/love');
  assert.deepEqual(SF.dictionaryLinks({ text: '7', lang: 'num' }), []);
  // The dictionaries are for Korean and English, not Swahili.
  assert.deepEqual(SF.dictionaryLinks({ text: 'habari', lang: 'latin' }), []);
});

test('speech in other languages: Latin letters are spelled, without English clips', () => {
  assert.deepEqual(texts('Habari yako'), ['en:Habari', 'en:yako']);
  const swahili = SF.tokenize('Habari yako', 'sw');
  assert.deepEqual(swahili.map((w) => `${w.lang}:${w.text}`), ['latin:Habari', 'latin:yako']);
  assert.equal(SF.spell(swahili[0]).map((l) => l.letter).join(''), 'habari');
  // Kikuyu letters with a tilde are spelled as the plain letter.
  assert.equal(SF.spell(SF.tokenize('mũndũ', 'sw')[0]).map((l) => l.letter).join(''), 'mundu');
  assert.equal(SF.findClip(SF.tokenize('hello', 'sw')[0], { en: { hello: { file: 'x' } } }), null);
  // English words in Korean speech still count as English.
  assert.deepEqual(SF.tokenize('BTS 좋아요', 'ko').map((w) => w.lang), ['en', 'ko']);
  assert.deepEqual(SF.tokenize('hello', 'en').map((w) => w.lang), ['en']);
  // Scripts with no fingerspelling letters give no words.
  assert.deepEqual(SF.tokenize('Привет', 'ru'), []);
});

test('captions: keeps only the new words', () => {
  assert.equal(SF.newCaptionText('', 'hello there'), 'hello there');
  assert.equal(SF.newCaptionText('hello', 'hello there'), 'there');
  assert.equal(SF.newCaptionText('one two three', 'two three four'), 'four');
  assert.equal(SF.newCaptionText('안녕하세요 여러분', '여러분 반갑습니다'), '반갑습니다');
  assert.equal(SF.newCaptionText('same', 'same'), '');
  assert.equal(SF.newCaptionText('first line', 'something else'), 'something else');
});
