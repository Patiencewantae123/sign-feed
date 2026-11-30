# Sign Feed

A browser extension for Chrome and Edge (version 116 or later) that shows social media posts, video speech and on-screen text as fingerspelling and sign clips. Korean words use the Korean Sign Language (KSL) alphabet, and English words use the American Sign Language (ASL) alphabet. The menus are in Korean and English.

**This is an early version, not a translator.** It goes word by word and doesn't use KSL or ASL grammar. It has ASL clips for 98 English words. **There are no KSL clips yet,** so every Korean word is fingerspelled, as are all other English words. Fluent signers still need to check the letters and clips.

## Install

1. Open `edge://extensions` in Edge or `chrome://extensions` in Chrome.
2. Turn on **Developer mode**.
3. Select **Load unpacked**, then choose the folder that contains `manifest.json`.
4. Read the page that opens, then select **Agree and turn on** (**동의하고 켜기**). Sign Feed doesn't read anything on a page until you do.
5. It then offers **video reading**. To read what's said and written in videos, select **Agree and download** (**동의하고 다운로드**) and wait until it says video reading is ready. **If you choose Not now, it won't read the sound or picture of videos.**
6. Refresh any social media pages you already have open.

To turn it off completely, select the extension's icon, then **Turn off and withdraw permission** (**동의를 철회하고 끄기**). This also turns off video reading.

Keep the folder where it is, because the browser loads the extension from there. After changing any files, select **Reload** on the extension's card and then **refresh every social media page that's open**. Until you do, those pages are still running the old version, and Sign Feed will ask you to refresh them.

## Use

### Videos

- The panel opens by itself when a large video is playing and has readable text. It changes when you move to another video. If you close it, it stays closed until the video or its text changes.
- To open it again, select **Show in sign** (**수어로 보기**) at the top left of the video. This also works in full screen, unless the site makes only the video itself full screen. The panel may then be visible but not clickable.
- It shows the title or description first. **On YouTube, turn on captions (CC) to follow the speech.** Other sites work only if their player uses the browser's standard captions. For videos without captions, see the next section.
- Fingerspelling is slower than speech, so some captions are skipped. Select **Show latest** to jump to the newest one.
- Small videos in a feed only get the button. Videos with no readable text don't open the panel by themselves unless video reading is on.
- Drag the top of the panel to move it. If the window changes size, the panel goes back to where you put it, or beside the video if you haven't moved it.
- The letter being shown is in the corner of the picture and highlighted in the word. The label says if it's **KSL** (yellow) or **ASL** (turquoise). The bar shows how far through the text you are.

### Reading speech and on-screen text

What's said and what's written on screen appears as a live transcript. Select any line to see it in sign. **This is off until you turn it on.** You can turn it on:

- on the page that opens after installing, straight after you select **Agree and turn on**
- in the video panel, with **Read speech and screen text** (**말소리와 화면 글자 읽기**)
- in settings (the extension's icon). Changes there work on open videos straight away.

**If it isn't reading, check the light and message at the top of the video panel:**

| Light | What it means |
| --- | --- |
| **Amber: video reading is off** | Turn it on with the button below the message. |
| **Amber, with a percentage** | It's getting ready. Wait for it to finish. |
| **Green** | It's ready to read both speech and on-screen text. Speech can take 10 to 15 seconds to appear. If no talking is heard for about 20 seconds, the panel says so. **Singing usually can't be read.** |
| **Red** | Speech, on-screen text or both can't be read. The message says why. Select **Try again** if it's there. |

More about video reading:

- **The first time**, it asks before downloading about 190 MB of AI models from Hugging Face. In testing, this took about a minute. After that, it starts by itself on each video while the panel is open, until you select **Stop reading** or turn it off in settings.
- The video's sound and pictures are processed on your device, not sent anywhere. This uses more power and memory.
- Reading speech needs a device whose graphics work with the browser's WebGPU feature, including 16-bit (`shader-f16`) support. Without it, only on-screen text is read.
- Choose **Auto**, **한국어** or **English**. Only Korean and English speech are supported. Auto tries to leave out other languages, but it can get this wrong. In one test, English lines appeared on a Swahili video, and the cause wasn't found. If you choose a language, that check is off, so other languages can come out as made-up sentences.
- If no clear talking is heard for about 20 seconds, the panel says so. A muted video can still be read.
- YouTube sometimes plays a dubbed version. To hear the original, change **Audio track** in the video's settings.

**The AI makes mistakes, so don't rely on it for anything important.** Names and numbers are often wrong. In testing, "2026" was heard as "2016", "3:2" as "free to two", and "며느리로" as "면으로". Speech can appear about 10 seconds late, and some is skipped if the computer falls behind. It can also:

- **Make up words.** The speech model invented sentences from silence, such as "MBC 뉴스 김성현입니다". A speech detector, a confidence limit and a list of common made-up phrases reduce this, but can't prevent it completely. Real phrases on that list, such as "구독과 좋아요", are also left out.
- **Miss or misread singing.** It skips most singing. Any lyrics it does show may be wrong. It can still read lyrics shown on screen.
- **Miss very quiet speech,** especially straight after something loud.
- **Miss or misread on-screen text,** especially if it's small, stylised, moving or partly covered. It reads Korean and Latin letters only.

### How well it reads speech

Tested on 10 Korean and 10 English sentences from the [FLEURS](https://huggingface.co/datasets/google/fleurs) recordings (CC BY 4.0), which come with correct text. Each was set to the same volume, with a song playing behind it. This is a small test, and real videos can be harder. The table shows how many letters were wrong or missing.

| | Version 0.3.0 | After the detector fix |
| --- | --- | --- |
| Korean, quiet song | 27% | 18% |
| English, quiet song | 10% | 5% |
| Korean, loud song | 36% | 24% |
| English, loud song | 17% | 10% |

Version 0.3.0 gave the speech detector incomplete input, so it missed quieter speech. In the original recordings, six of the ten English sentences are unusually quiet. Version 0.3.0 showed nothing for seven of the ten. After the fix, all ten produced text. These tests were run before the confidence limit was lowered from 0.8 to 0.7, which stopped it rejecting some quiet speech after loud music. In tests with about 11 minutes of music and noise, the lower limit let no extra sound through. Some group singing was already getting through.

### Posts and comments

- Select **Show in sign** (**수어로 보기**) under a post.
- No button? Select the text with your mouse or keyboard, and a button will appear. It won't appear for text you're typing.
- In the panel, select a word to go to it, use the dictionary link to look it up, or change the speed.
- Select the extension's icon to change the language, stop the panel opening on videos, turn off autoplay or turn the extension off.

If your device is set to reduce motion, the panel still opens on videos, but the letters don't start until you select **Play**. On Windows 11, this is under **Settings > Accessibility > Visual effects > Animation effects**.

## Supported sites

Live-site tests were on 30 November 2026, signed out. Unless a version is given, the results below are for version 0.5.0 in Chrome. **YouTube was also tested with development builds of version 0.6.0:** the new panel worked on a video and a Short. Video reading read English speech and on-screen text, including in a visible Chrome window. Versions 0.5.0 and 0.6.0 both worked there once video reading was on. With only the first permission, nothing was read, and the old panel didn't say so. The tests don't show that every post or video will work.

| Site | Posts and comments | Videos | Live-site tests |
| --- | --- | --- | --- |
| YouTube | Titles, descriptions, comments, community posts | Title, then captions if CC is on | **Permission:** nothing appeared before agreeing. Turning it off removed everything from the page. **Panel:** opened by itself on videos and Shorts, and changed with the next Short. It worked in full screen in version 0.2 (Edge). **Video reading:** read real Korean and English speech, with mistakes. **Not confirmed:** captions, singing, and playback for longer than about 45 seconds. In a comparison, YouTube's player showed an error after playing about 42 to 44 seconds of a talk, both with and without Sign Feed. |
| TikTok | Comments | Description | **Panel:** opened and changed with each video. **Video reading:** read speech in one of four videos, and said when it heard no clear talking. It read on-screen text in development builds of version 0.3. A development build of version 0.6.0 opened on four videos, but showed no speech or on-screen text results before a sign-in pop-up appeared. Comments weren't tested. |
| Facebook | Posts (select text for comments) | Post text, if it's found near the video | **Posts:** a button worked on one public page behind a sign-in pop-up. **Videos:** a preview in a list got a button. Single-video pages were only tested as sample pages. |
| Instagram | Some captions (select text for comments) | Caption text, if it's found near the video | **Not confirmed:** there was no caption button on the one post tested, which showed a sign-in prompt. Selecting text in that prompt made a button appear. Reel pages were only tested as sample pages. |
| X | Posts and replies | Post text, if it's found near the video | **Not confirmed:** X blocked the test browser (error 403), even without Sign Feed. |

Post and comment buttons also passed tests on simplified sample pages for all five sites. Video mode passed on sample pages for YouTube and TikTok, including captions, full screen and switching videos. If buttons stop appearing after a site changes its layout, update `src/sites.js`.

## Checking the letters

The KSL photos were copied from a chart in a book, and the photographer said their hand positions were stiff. **Please ask fluent Deaf KSL signers to check all of them before a public release**, and ask ASL signers to check the ASL drawings. Until then, each picture is labelled as unchecked.

Start with these:

| Letters | Why |
| --- | --- |
| ㅡ ㅔ ㅖ | The available photos were reported wrong, so the extension shows the written letter and a warning. New photos are needed. |
| ㄹ | Someone questioned this photo, but the photographer disagreed. |
| ㄲ ㄸ ㅃ ㅉ and ㅆ | ㅆ has its own photo. The others show the single letter twice, without any movement. Check how each should be signed. |
| Combined letters, such as ㅘ ㅝ ㄳ ㅄ | They are shown as separate letters. Check that this is right. |
| J and Z | These ASL letters use movement, but the drawings don't move. |

To update a letter in `src/letters.js`:

- **Picture is correct:** change its `status` to `'reviewed'`. The main lists set the status for all their letters at once. To approve just one, add a line after the lists, such as `ksl['ㄱ'].status = 'reviewed';`.
- **New picture:** put the file in `signs/ksl/` or `signs/asl/`, then update the letter's `image`. Remove `credit` and `source` if they no longer apply, and add the new credit to `CREDITS.md`. For ㅡ, ㅔ or ㅖ, use a new file name, because a test blocks the old ones.

## Adding sign clips

The 96 ASL clips cover 98 words, because some clips work for two words, such as "we" and "us". They're from PopSign ASL v1.0. They were recorded by Deaf adults, and the PopSign project sorted them as showing the intended sign. They're one way to sign each word, and signs vary.

PopSign focuses on one-handed signing, so its videos may show only one hand for signs that normally use two. To avoid that, we used [ASL-LEX 2.0](https://osf.io/zpha4/) to choose signs where every part uses one hand and doesn't touch the other hand or arm. We also left out a few others that usually use the other hand or arm. We compared still pictures from the clips with ASL-LEX or familiar signs, and removed any that looked wrong or unclear. **This doesn't replace a check by a fluent signer.**

We left out words that could easily show the wrong meaning, such as "like", "fall" and "close". Each clip shows its credit. See [CREDITS.md](CREDITS.md).

**KSL clips:** search results list KSL word videos on [공유마당 (Gongu Madang)](https://gongu.copyright.or.kr) from the Korea Copyright Commission under CC BY. Their names start with `일상생활_수어`. The site's `robots.txt` doesn't allow automated downloads, so a person needs to download them. Before using each video, check that its own page says **CC BY**, and keep the page's link for the credit. Other KSL sources weren't suitable. Their licences weren't open or couldn't be confirmed, or they had only body-position or depth data instead of normal video.

Only add videos you have permission to use and share, such as clips recorded with Deaf signers who agreed to it. **Don't copy videos from the Korean Sign Language Dictionary** unless that video's own terms allow it or you have permission. Its [copyright policy](https://sldict.korean.go.kr/front/main/copyRightPolicy.do) says each video has its own terms, and that the institute doesn't own the rights to some of them.

1. Put the video (MP4 or WebM) in `signs/clips/`.
2. Add the word to `signs/clips.json`, using lowercase for English:

   ```json
   {
     "ko": { "사랑": { "file": "clips/love-ksl.mp4", "credit": "Signer name" } },
     "en": { "love": { "file": "clips/love-asl.mp4", "credit": "Signer name" } }
   }
   ```

3. Run `npm test`, then reload the extension and the page.

A clip for `사랑` also plays for `사랑을`, because the extension looks for the exact word first and then tries it without common particles. It can't recognise different verb forms or tell apart words with the same spelling, so choose clips carefully.

## Privacy

Nothing on a page is read until you agree on the page that opens after installing. Sign Feed reads text on the supported sites: posts, comments, video titles, descriptions, captions and any text you select. Selected text could include private messages. It also uses the page address to tell which site and video you're on, but doesn't save it. It reads video sound and pictures only if you turn on video reading, which asks again first.

This is processed on your device. Apart from words you look up with a dictionary link, it isn't sent anywhere. Other services are only contacted in these cases:

- **Dictionary links:** if you open one, that site receives the word.
- **Video reading:** when you turn it on, it downloads the models from Hugging Face. As with any download, Hugging Face can see your IP address. The library may also contact Hugging Face again later to check its files.

If an update changes what Sign Feed reads or how that information is used, update the permission page and raise `SF.CONSENT` in `src/settings.js`. It will then ask everyone again before reading anything.

It asks for three permissions: `storage` saves your settings, `offscreen` runs the AI in a hidden page, and `unlimitedStorage` helps keep the browser from deleting the downloaded models. Most settings may sync through your browser account. The choices for video reading stay on that device.

 It can read and change pages on the supported sites so it can find posts and add buttons.

## Design

- **Colours:** navy, turquoise and yellow. These are also the colours of the [World Federation of the Deaf's flag](https://wfdeaf.org/deaf-flag/), but Sign Feed doesn't use the flag's design. It isn't connected to or endorsed by the Federation.
- **Hands first:** in tests of a sample video with video reading on, the whole hand stayed in view in windows from 950 to 600 pixels tall. The area behind it is always light, because the drawings are black lines.
- **Dark mode and contrast:** dark mode follows the device's setting. In both modes, the text checked by the automatic test had a contrast of at least 4.5:1, or 3:1 for large text.
- **Less movement:** animations are off when the device is set to reduce motion.
- **Icons:** `src/icons.js` draws the button icons in the page, because some sites block image files.

## Copyright

© 2026 Chosun University · ICLAB NLP PROJECT · PWG GICHUHI PATIENCE · VICENT MWANIA. All rights reserved, except for third-party content. See [CREDITS.md](CREDITS.md).

## Development

Run `npm test` (requires Node.js 22 or later). There is nothing to install or build.

Video reading works like this:

1. `src/reader.js` takes sound and one picture about every two seconds from the video.
2. `src/ai/worker.js` runs the models in a hidden page. `speech.js` decides which speech to use, and `screen-text.js` finds and reads text.
3. `src/live.js` shows the transcript.

The AI engine in `src/ai/lib/` comes with the extension, because extensions can't download code. We changed one line in Transformers.js so that it uses these files by default instead of a public website. If you update the library, make the same change. A test checks for this. The models use fixed versions, set in `worker.js`. The three smaller models are also checked against SHA-256 fingerprints.

See [CREDITS.md](CREDITS.md) for picture sources and licences.
