# Sign Feed

**See social media in sign.** Sign Feed is a browser extension that shows posts, video speech and on-screen text as fingerspelling, with sign clips for some English words. It reads speech in 99 languages, including Korean, English and Swahili, and finds which language a post is in.

It works in Chrome and Edge (version 116 or later) on a computer. The menus are in Korean, English and Swahili.

| Version | Status |
| --- | --- |
| **0.7.0** | **Early version.** Adds Swahili menus, reads speech in 99 languages, and finds the language of posts and on-screen text. It isn't in the Chrome Web Store yet. |
| 0.6.2 | Adds Vincent Mwania Ngundi's full name to the copyright notice, and a **Check for updates** button. Prepared for the Chrome Web Store on 2 December 2026. |

> **Sign Feed isn't a translator.** It goes word by word and doesn't use Korean Sign Language (KSL) or American Sign Language (ASL) grammar. Fluent signers haven't checked the letters or clips yet, and the AI makes mistakes. Please don't rely on it for anything important.

| Korean post | English post | Video speech and on-screen text |
| --- | --- | --- |
| ![A Korean post shown as a KSL fingerspelling photo, with the current syllable highlighted](docs/screenshots/korean-post.png) | ![An English post shown as an ASL fingerspelling drawing, with the letter M highlighted](docs/screenshots/english-post.png) | ![A video beside the Sign Feed panel, with a live transcript and a KSL fingerspelling photo](docs/screenshots/video-transcript.png) |

*These screenshots show the real extension on sample pages. KSL photos: Kwamikagami, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). See [CREDITS.md](CREDITS.md).*

## What it can do now

| Feature | What it does |
| --- | --- |
| **Show text in sign** | Adds a **Show in sign** (**수어로 보기**) button to many posts, comments, titles and descriptions. You can also select any text, except text you're typing. |
| **Korean fingerspelling** | Splits Hangul into letters and shows them with KSL photos. Three letters don't have a photo yet. |
| **Latin-letter fingerspelling** | Shows all 26 letters with ASL drawings, for English and other languages written in Latin letters, such as Swahili. Letters with accents, such as *ũ*, are shown as the plain letter. When it knows the language, the panel names it, such as **Swahili · Fingerspelling (ASL letters)**. |
| **Find the language of text** | Finds which language a post, title or line of on-screen text is in. It covers the 100 languages of the [XLM-RoBERTa](https://huggingface.co/FacebookAI/xlm-roberta-base) AI model, but uses the browser's own language detector instead of downloading that model. Words in another language are then fingerspelled, instead of getting English sign clips that look right but mean something else, such as *no* in Spanish. Text with *ĩ* or *ũ*, as in Kikuyu and Kamba, is never treated as English. [How well it works](#how-well-does-it-find-the-language-of-text) |
| **ASL sign clips** | Plays 96 clips of Deaf adults signing, covering 98 English words such as *hello*, *thanks*, *water* and *happy*. |
| **Open on videos** | Opens a panel with the video's title or description when you watch a video. On YouTube, it's also designed to follow captions when they're on. |
| **Read speech in 99 languages** | Uses AI to turn speech into a live transcript. **Auto** finds the language, or you can choose it. It works best in English and Korean. |
| **Read on-screen text** | Uses AI to read Korean and Latin letters shown in a video. |
| **Show the transcript in sign** | Select any line to see it in sign. The panel keeps up to 40 recent lines. |
| **Check for updates** | In the settings, checks the Chrome Web Store for a newer version and installs it. Chrome also checks by itself every few hours. A copy added from a folder can't update itself. |
| **Process everything on your device** | The AI runs on your computer. Posts, sound and pictures aren't sent to us or an AI service. |
| **Ask for permission** | Reads nothing on a page until you agree. Video reading asks separately. You can withdraw permission at any time. |
| **Look words up** | Links Korean words to the Korean Sign Language Dictionary, and English words to Signing Savvy. Words in a post found to be in another language don't get a link. Short posts are treated as English, so a short Swahili post still gets Signing Savvy links, which won't find its words. |
| **Show where you are** | Highlights the current letter, labels it **KSL** or **ASL**, and shows your progress with a bar. |
| **Fit how you use it** | Lets you change the menu language (Korean, English or Swahili) and speed, move the panel and use a keyboard. It also supports dark mode and reduced motion, and stays visible in many full-screen videos. |

<details>
<summary><b>All 98 words with ASL clips</b></summary>

airplane, any, apple, aunt, bad, because, bee, better, bird, black, blue, boy, brown, bug, bye, carrot, cereal, cheek, child, chin, clown, cow, cute, dirty, dog, doll, drink, dry, dryer, duck, ear, elephant, face, farm, find, fireman, flower, frog, girl, give, grass, green, gum, hair, happy, he, head, hear, hello, home, horse, hot, hungry, if, lion, lips, mad, man, moon, mouse, mouth, napkin, no, nose, not, old, penny, pig, please, red, scissors, see, she, sleep, stairs, stuck, sun, talk, taste, thanks, think, thirsty, tomorrow, tongue, toothbrush, uncle, us, water, we, where, white, who, why, will, wolf, yellow, yes, yesterday

</details>

## What it can't do yet

- **Translate into KSL or ASL.** It shows one word at a time, with no sign language grammar.
- **Show Korean words as signs.** There are no KSL word clips, so Korean words are always fingerspelled. English words without a clip are fingerspelled too.
- **Show every letter and number.** ㅡ, ㅔ and ㅖ don't have a photo, so you'll see the written letter. Numbers also appear as written digits. The pictures don't show movement, including for the ASL letters J and Z.
- **Read most singing.** Any lyrics it gets from singing may be wrong, but it may be able to read lyrics shown on screen.
- **Read Kikuyu, Kamba or other languages the speech AI doesn't know.** It knows 99 languages, but Kikuyu and Kamba aren't among them. It may mistake them for Swahili or leave them out.
- **Read other languages as well as English and Korean.** It makes many more mistakes in most other languages. In a small Swahili test, only about 20% of words were exactly right.
- **Use Kenyan Sign Language letters.** Latin letters are shown with ASL drawings. Kenyan Sign Language's alphabet [comes mainly from the ASL alphabet](https://en.wikipedia.org/wiki/Kenyan_Sign_Language), but a Kenyan signer hasn't checked whether any letters differ.
- **Fingerspell other writing systems,** such as Arabic, Cyrillic, Chinese or Japanese. Speech and on-screen text in these languages appear in the transcript, but can't be shown in sign. If you select one of these lines, the panel says which language it's in. If a text mixes them with Latin or Korean letters, the panel says that some words are left out.
- **Tell the language of short posts, or of every language.** Posts shorter than about 40 to 75 characters are treated as English, because the detector often gets short text wrong. So a short Swahili post can still get an English sign clip, such as for *no*. The detector doesn't know Kikuyu, Kamba, Assamese, Oriya, Sanskrit, Uyghur or Oromo. Kikuyu and Kamba text with *ĩ* or *ũ* is fingerspelled without naming a language, but Kamba text without these letters is often called Swahili.
- **Describe what's happening in a video.** It reads words on screen, but doesn't describe people, actions or objects.
- **Work in phone apps.**

## Install

1. Download this project and unzip it. Keep the folder, because the browser runs Sign Feed from there.
2. Go to `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Turn on **Developer mode**.
4. Select **Load unpacked**, then choose the folder that contains `manifest.json`.
5. Read the page that opens, then select **Agree and turn on** (**동의하고 켜기**).
6. It then asks about **video reading**. To read what's said and written in videos, select **Agree and download** (**동의하고 다운로드**). The download is about 190 MB, and took about 40 to 70 seconds in recent tests. Wait for **Video reading is ready** (**영상 읽기가 준비되었습니다**).
7. Refresh any social media pages that are already open.

> **If you choose Not now in step 6, Sign Feed won't read the sound or picture of videos.** You can turn this on later.

**After updating the files:** select **Reload** on Sign Feed's extension card, then refresh your social media pages. If a page is still using the old version, Sign Feed shows a **Refresh page** (**페이지 새로 고침**) button.

## How to use it

### Posts and comments

1. Select **Show in sign** under a post. If there's no button, select some text and a button will appear.
2. Use **Play** and the arrow buttons, or select any word to jump to it.
3. Change the speed beside the arrows. To look up a word, use the dictionary link.
4. Press **Esc** while you're using the panel, or select **×**, to close it.

If a text has more than 120 words, only the first 120 are shown. If your device is set to reduce motion, signs don't play until you select **Play**.

If a long post is in a language other than English or Korean, the panel names the language above the letters. Its words are fingerspelled, without English sign clips or dictionary links.

### Videos

- **Opening:** the panel opens by itself on a page for watching one video, or when a video takes up a lot of the window. The video must be playing and at least half visible. It must also have text Sign Feed can find, unless video reading is on. Very small videos (under 200 × 150 pixels) are ignored.
- **Opening it yourself:** select **Show in sign** at the top left of the video. Smaller videos in a feed only get this button.
- **Closing:** if you close the panel, it stays closed until the video or its text changes.
- **Moving:** drag the top of the panel. If the window changes size, the panel goes back to where you put it, or beside the video if you haven't moved it. If there isn't room there, it may cover part of the video.
- **Speech comes first:** while video reading is on, the sign follows what's said, or the video's captions if they're on. On-screen text, such as titles and names, is shown in sign only when nothing has been said for 30 seconds, for example before the talking starts. It's always in the transcript, so you can select it to see it in sign.
- **Newest text:** fingerspelling is slower than speech, so some text is skipped. Select **Show latest** (**최신 내용 보기**) to see the newest text in sign.
- **Full screen:** the panel can stay on top. If a site makes only the video itself full screen, you may see the panel but not be able to select anything in it.

### Reading speech and on-screen text

Video reading is **off until you turn it on**. You can turn it on:

- on the page that opens after installing, after you select **Agree and turn on**
- in the video panel, with **Read speech and screen text** (**말소리와 화면 글자 읽기**)
- in settings, by selecting the Sign Feed icon

If you haven't agreed to video reading yet, it asks first. Once it's on, it reads new videos by itself while the video panel is open and you're viewing that tab. A muted video can still be read.

**Choosing a language:** leave it on **Auto**, which finds the language by itself. If it isn't sure, it leaves that speech out and says so. **한국어**, **English** and **Kiswahili** are at the top of the list, with the other 96 languages below. If you choose a language, it reads all speech as that language, so speech in another language can turn into made-up sentences. YouTube sometimes plays a dubbed version. To hear the original, change **Audio track** in the video's settings.

### If it isn't reading a video

Check the light and message at the top of the video panel:

| Light | What it means | What to do |
| --- | --- | --- |
| 🟠 **Amber: "Video reading is off"** | It isn't reading the sound or picture. | Select **Read speech and screen text**. |
| 🟠 **Amber, with a percentage** | It's getting ready. | Wait for it to finish. |
| 🟢 **Green** | It's ready to read both speech and on-screen text. | Wait 10 to 15 seconds, or try a video with someone **talking**. English and Korean work best. If it doesn't hear clear talking for about 20 seconds, it says so. |
| 🔴 **Red** | It can't read the speech, the on-screen text or both. | Read the message. Select **Try again** (**다시 시도**) if it's there. |

Reading speech needs graphics that support the browser's WebGPU feature with `shader-f16`. Without it, only on-screen text can be read, and the panel says so.

### Settings

Select the Sign Feed icon to:

- turn sign buttons, opening on videos, video reading or automatic playback on or off
- change the menu language or fingerspelling speed
- turn everything off with **Turn off and withdraw permission** (**동의를 철회하고 끄기**). This also removes permission for video reading.

## How accurate is the speech reading?

We tested it with 10 Korean and 10 English sentences from [FLEURS](https://huggingface.co/datasets/google/fleurs) (CC BY 4.0), a set of recordings with correct transcripts. We set all the recordings to the same volume and added a song in the background.

| Letters wrong or missing | Quiet song | Loud song |
| --- | --- | --- |
| **Korean** | 18% | 24% |
| **English** | 5% | 10% |

**Swahili:** we played 3 Swahili FLEURS sentences through the extension, without music. **Auto** recognised Swahili by itself, but only about **20% of the words were exactly right**. For example, "Wana miguu yenye magamba" became "Wanda migui anye magamba". This counts whole words, so it isn't comparable with the letter counts above.

**These were small tests, and real videos can be harder.** It used the same speech AI and corrected speech detector as the current version. After the test, we lowered one detector limit so that it catches more quiet speech after loud music. In tests with about 11 minutes of music and noise, this didn't let any extra sound through.

**AI mistakes can be serious:**

- **Names and numbers are often wrong.** In tests, it heard "2026" as "2016", "3:2" as "free to two", and "며느리로" as "면으로".
- **It can make up words.** In early tests, the speech AI made up sentences during silence, such as "MBC 뉴스 김성현입니다". Safeguards make this less likely, but can't prevent it. They also hide some common phrases that people may really say, such as "구독과 좋아요".
- **It can be late or miss things.** Speech often takes 10 to 15 seconds to appear. Some is skipped if the computer can't keep up. It can also miss very quiet speech, especially after something loud.
- **It can misread on-screen text,** especially if it's small, decorative, moving or partly covered.

## How well does it find the language of text?

We tested Sign Feed's language rules with Chrome 158's built-in detector on [FLORES-200](https://github.com/facebookresearch/flores/tree/main/flores200) (CC BY-SA 4.0). It has the same 1,012 sentences in 90 of XLM-RoBERTa's languages, and in Kikuyu and Kamba. Breton, Western Frisian and Latin aren't in it. We also cut the sentences short, to look like short posts.

| Text length | English treated as English | Other Latin-letter languages not treated as English | Language named correctly |
| --- | --- | --- | --- |
| 20 to 40 characters | 100% | 3% | 0% |
| 50 characters | 100% | 26% | 23% |
| 75 characters | 99.9% | 96% | 88% |
| Full sentences | 100% | 98% | 90% |

**Other writing systems,** such as Arabic, Cyrillic or Thai, can't be mistaken for English. The detector named their language correctly for 90% of full sentences, and wrongly for 9%. Most wrong answers were in Assamese, Oriya, Sanskrit and Uyghur, which it doesn't know.

**Kikuyu and Kamba:** 98% of Kikuyu sentences were fingerspelled without English clips and without naming a wrong language. For Kamba, 35% were, 46% were called Swahili, and 15% were treated as English.

**This only tests the language choice.** Real posts have names, emoji, hashtags and mixed languages, which can make it harder.

## Supported sites

We tested the live sites on 30 November 2026, without signing in. **These results don't mean every post or video will work.** We haven't retested versions 0.6.1 or 0.6.2 on these sites. They only changed the copyright notice and version number from 0.6.0. Unless another version is given, the results are from version 0.5.0 in Chrome.

| Site | What it's designed to use | Confirmed on the live site | Not confirmed |
| --- | --- | --- | --- |
| **YouTube** | Titles, descriptions, comments, community posts, captions, speech and on-screen text | **0.6.0:** the panel opened on a video. It read English speech and on-screen text.<br>**Development version of 0.6.0:** the panel opened on a Short.<br>**0.5.0:** it read Korean speech, with mistakes. It read nothing before permission was given. Withdrawing permission removed everything it had added.<br>**0.2 (Edge):** the panel worked in full screen. | Captions, singing, and videos longer than about 45 seconds. YouTube's player stopped with an error after about 42 to 44 seconds in the test browser, **even without Sign Feed**. |
| **TikTok** | Descriptions, comments, speech and on-screen text | The panel opened and changed with each video. It read speech in 1 of 4 videos.<br>**Development version of 0.3:** it read on-screen text. | Comments. A development version of 0.6.0 opened on 4 videos, but didn't show any speech or on-screen text before a sign-in pop-up appeared. |
| **Facebook** | Post text, speech and on-screen text. For comments, select the text. | A post button worked on one public page, behind a sign-in pop-up. A video preview in a list got a button. | Videos on their own page, speech and on-screen text |
| **Instagram** | Some captions, speech and on-screen text. For comments, select the text. | Selecting text in a sign-in prompt made a button appear. | Captions, reels, speech and on-screen text. The post we tested had no caption button and showed a sign-in prompt. |
| **X** | Posts, replies, speech and on-screen text | Nothing yet | Everything. X blocked the test browser (error 403), **even without Sign Feed**. |

Sites change often, and this can stop buttons from appearing. If that happens, you can usually still select text.

## Privacy

**Sign Feed doesn't read anything on a page until you agree.** It only runs on YouTube, Facebook, Instagram, X (including twitter.com) and TikTok.

| What it reads | When |
| --- | --- |
| **Text:** posts, comments, video titles, descriptions, captions and text you select. Text you select could include private messages. It doesn't read what you type. | After you agree |
| **Page address:** to tell which site and video you're on. It isn't saved. | After you agree |
| **Video sound and pictures** | Only after you agree to video reading and turn it on |

This is all processed on your device. Sign Feed doesn't save it, send it to its developers, or use it for adverts or tracking. It only connects to other services in these cases:

- **Dictionary links:** if you open one, that website receives the word.
- **Updates:** Chrome checks the Chrome Web Store for new versions by itself. **Check for updates** asks it to check straight away.
- **Video reading:** the AI models come from Hugging Face, which can see information such as your IP address. The AI library may contact it again later to check the files. It doesn't receive your posts, or any video sound or pictures.
- **Source and licence links:** if you open one, your browser visits that website.

Settings such as language and speed may sync through your browser account. Your permission choices, video reading choices and the downloaded AI models stay on your device.

| Browser permission | Why it's needed |
| --- | --- |
| `storage` | Saves settings and permission choices |
| `offscreen` | Runs the AI on a hidden extension page |
| `unlimitedStorage` | Helps keep the browser from deleting the AI models |
| Access to the supported sites | Finds text and videos, and adds the buttons and panel |

## Help improve Sign Feed

### Check the letters

The KSL photos were copied from a chart in a book, and the photographer said the hand positions were stiff. **Fluent Deaf KSL signers need to check the KSL photos, and fluent Deaf ASL signers need to check the ASL drawings and clips.** Until then, Sign Feed labels them as unchecked.

Start with these:

| Letters | Why |
| --- | --- |
| ㅡ ㅔ ㅖ | The available photos were reported wrong, so new ones are needed. |
| ㄹ | Someone questioned this photo, but the photographer disagreed. |
| ㄲ ㄸ ㅃ ㅉ and ㅆ | ㅆ has its own photo. The others show the single letter twice, without movement. Check how each should be signed. |
| Combined letters, such as ㅘ ㅝ ㄳ ㅄ | They're shown as separate letters. Check that this is right. |
| J and Z | These ASL letters use movement, but the drawings don't show it. |

To update a letter in `src/letters.js`:

- **If the picture is correct:** change its `status` to `'reviewed'`. Each main list sets the status for all its letters. To approve just one, add a line after the lists, such as `ksl['ㄱ'].status = 'reviewed';`.
- **If it needs a new picture:** put the file in `signs/ksl/` or `signs/asl/`, then update the letter's `image`. Update its credit, source and licence details, and add the new credit to `CREDITS.md`. For ㅡ, ㅔ or ㅖ, use a new file name, because a test blocks the old ones.

### Translate the menus

The menus are in Korean, English and Swahili. **Kikuyu and Kamba menus need fluent speakers to write them.** Each menu language is a list in `src/i18n.js` with the same keys as English. Keep words in curly brackets, such as `{version}`, as they are. Then add the language to the menus in `src/popup.html` and `src/welcome.html`, add a `_locales` folder for it, and run `npm test`. Fluent speakers should also check the Swahili.

### Add sign clips

**KSL word clips are needed most.** Only add videos you have permission to use and share, such as clips recorded with Deaf signers who agreed to it.

1. Put the video (MP4 or WebM) in `signs/clips/`.
2. Add the word to the existing `ko` or `en` list in `signs/clips.json`. Use lowercase for English. Each entry should look like this:

   ```json
   "사랑": { "file": "clips/love-ksl.mp4", "credit": "Signer name" }
   ```

3. Add the source and licence to `CREDITS.md`. If you're adding a set of clips from one source, you can also add the source to `CLIP_SOURCES` in `src/letters.js`, so the panel shows its full credit and licence link.
4. Run `npm test`. Then reload the extension and refresh the page.

A clip for `사랑` also plays for `사랑을`. Sign Feed looks for the exact word first, then tries it without common endings (particles). It can't recognise different verb forms or tell apart words with the same spelling, so choose clips carefully.

**Where to find KSL clips:**

- **[공유마당 (Gongu Madang)](https://gongu.copyright.or.kr):** search results list KSL word videos there under CC BY. Their names start with `일상생활_수어`. The site doesn't allow automated downloads, so **a person needs to download them**. Check that each video's page says **CC BY**, and save its link for the credit.
- **Korean Sign Language Dictionary:** don't copy its videos unless that video's own terms allow it or you have permission. Its [copyright policy](https://sldict.korean.go.kr/front/main/copyRightPolicy.do) says each video has its own terms, and that the institute doesn't own the rights to some of them.

**How we chose the ASL clips:** they come from PopSign ASL v1.0, which focuses on one-handed signs. We used [ASL-LEX 2.0](https://osf.io/zpha4/) to find signs that use one hand throughout and don't touch the other hand or arm. We then removed a few more that often use the other hand or arm, words that could easily show the wrong meaning, and clips that looked wrong or unclear. **This doesn't replace a check by a fluent signer.**

## For developers

There's nothing to install or build. To run the 53 code tests, use Node.js 22 or later:

```
npm test
```

We also tested the final 0.6.1 store files in Chrome, mostly on sample pages. **All of these checks passed:** setup (16), AI (20), permission (19), general (28), video (32), video page addresses (11) and window resizing (8). All 98 words with clips also played correctly. Version 0.6.2 changed the copyright notice and added the **Check for updates** button. The button passed its own 16 checks, using pretend Chrome Web Store answers. We reran the setup (16), AI (20), permission (19), general (28), video (32), video page address (11) and window resizing (8) checks on its store files, and all of them passed.

For 0.7.0, we ran the setup (16), AI (20), Swahili (10), permission (19), general (28), video (32), video page address (11), window resizing (8) and update button (16) checks on its store files, and all of them passed. All 98 words with clips played correctly. We also checked every screen in English, Korean and Swahili, in light and dark mode. Later, on the development files, we checked how the language of text is found: 9 checks on sample X posts with each menu language, and 4 checks that text Sign Feed can't spell names its language. All of them passed. These browser tests aren't included in this project.

### How video reading works

1. `src/reader.js` captures the video's sound, plus one picture about every two seconds.
2. `src/ai/offscreen.js` passes them to `src/ai/worker.js`, which runs the AI on a hidden page. The page closes after about a minute without use.
3. The AI finds speech and turns it into text. It also finds and reads text in the pictures.
4. `src/live.js` shows the results as a transcript.

| Job | AI model |
| --- | --- |
| Find speech | Silero VAD |
| Check the language and turn speech into text | Whisper base, using WebGPU |
| Find and read on-screen text | PaddleOCR PP-OCRv5 |

Every model uses a fixed version, set in `worker.js`. All except Whisper are also checked against a SHA-256 fingerprint.

### Main files

| File or folder | What it does |
| --- | --- |
| `src/content.js` | Starts Sign Feed after permission is given and adds the buttons |
| `src/panel.js`, `src/icons.js` | The sign panel and its icons |
| `src/video.js` | Finds the main video and opens its panel |
| `src/reader.js`, `src/live.js` | Capture sound and pictures, and show the transcript |
| `src/language.js`, `src/letters.js` | Split words into letters, and choose the pictures and clips |
| `src/text-language.js` | Finds the language of written text with the browser's detector, among XLM-RoBERTa's languages |
| `src/sites.js` | Says where to find text on each site. **Update this if buttons stop appearing.** |
| `src/i18n.js` | Korean, English and Swahili menu text |
| `src/speech-languages.js` | The 99 languages the speech AI can read |
| `src/settings.js`, `src/popup.*` | Settings |
| `src/welcome.*`, `src/theme.css` | The permission and video reading setup page. Settings also use `theme.css`. |
| `src/ai/` | The AI code and the engine files it needs |
| `signs/` | Letter pictures and sign clips |
| `tests/` | Code tests |

### Before you change something

- **What it reads, or how that information is used:** update the permission page and privacy policy, then raise `SF.CONSENT` in `src/settings.js`. Sign Feed will then ask everyone for permission again.
- **Transformers.js:** we changed one line so that it loads the engine files in this project instead of files from a website. If you update the library, make the same change and keep the notice at the top of the file. A test checks this, because the Chrome Web Store doesn't allow extensions to load code from the internet.
- **Design:** keep the hand in view in short windows, and the settings window under 600 pixels tall in every menu language. Keep the area behind the hand light, because the drawings are black lines. Check the contrast in light and dark mode. The colours are also used in the [World Federation of the Deaf's flag](https://wfdeaf.org/deaf-flag/), but Sign Feed doesn't use the flag's design. It isn't connected to or endorsed by the Federation.

## Credits and copyright

© 2026 Chosun University · ICLAB NLP PROJECT · PWG GICHUHI PATIENCE · VINCENT MWANIA NGUNDI · MESHACK CHEBOI. All rights reserved, except for third-party content.

The letter pictures, sign clips and AI tools belong to other people and keep their own licences. See [CREDITS.md](CREDITS.md) for details.

Sign Feed isn't connected to or endorsed by the social media sites, dictionaries, or third-party projects and creators mentioned here.
