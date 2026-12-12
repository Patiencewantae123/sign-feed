# Chrome Web Store listing: Sign Feed 0.8.0

Copy these into the Chrome Web Store Developer Dashboard. The short description comes from the extension itself (`_locales/*/messages.json`), in English, Korean and Swahili.

## Store listing

**Name:** Sign Feed

**Category:** Accessibility

**Language:** English (the extension also includes Korean and Swahili)

**Short description (from the extension, 119 characters):**
Shows social media posts and video speech in sign, with fingerspelling, sign clips and a 3D avatar that copies signers.

**Detailed description:**

```
See social media in sign.

Sign Feed shows posts, comments, video speech and on-screen text as fingerspelling, with clips of Deaf adults signing 98 everyday English words. A new 3D avatar copies the body, hands and face of people signing in videos, and reads some single ASL signs.

WHAT IT DOES
• Show in sign: adds a button to posts, comments and video titles on YouTube, Facebook, Instagram, X and TikTok. You can also select any text.
• Fingerspelling: Korean with KSL letter photos, and English and other Latin-letter languages with ASL letter drawings.
• Sign clips: 98 English words, such as hello, thanks and water, signed by Deaf adults.
• Video reading: turns speech in 99 languages into a live transcript, and reads text shown in videos. Select a line to see it in sign.
• Avatar: a realistic 3D person copies the arms, hands, fingers and face of someone signing in a video, and lists the ASL signs it recognises.
• Menus in Korean, English and Swahili. Dark mode, keyboard use and reduced motion are supported.

PRIVATE BY DESIGN
• Nothing on a page is read until you agree.
• Everything is processed on your device. Posts, sound and pictures are never sent to us or to an AI service.
• The avatar downloads nothing. Video reading downloads its AI models once (about 190 MB), only after you agree.

PLEASE NOTE
Sign Feed is an early version. It goes word by word, and isn't a translation into KSL or ASL. Fluent Deaf signers haven't checked the letters, clips or avatar yet. The AI and the avatar make mistakes, and the avatar reads only the 98 ASL signs that have clips. Please don't rely on it for anything important.

Works in Chrome and Edge 116 or later, on a computer.

Credits: ASL clips from PopSign ASL v1.0 (Georgia Tech and DPAN), CC BY 4.0. KSL letter photos by Kwamikagami, CC BY-SA 3.0. Avatar from Microsoft Rocketbox (MIT). Full credits: CREDITS.md in the extension.

© 2026 Chosun University · ICLAB NLP PROJECT · PWG GICHUHI PATIENCE · VINCENT MWANIA NGUNDI · MESHACK CHEBOI.
```

**Screenshots (1280 × 800), in this order:**

1. `signing-avatar.png`: the avatar copying someone signing in a video
2. `english-post.png`: an English post in ASL fingerspelling
3. `korean-post.png`: a Korean post in KSL fingerspelling
4. `video-transcript.png`: a video's speech and on-screen text read and shown in sign

**Small promotional tile (440 × 280):** `promo-tile.png`

**Icon (128 × 128):** `icons/128.png` in the extension

## Privacy practices

**Single purpose:**
Shows social media text and video content in sign language, as fingerspelling, sign clips and an avatar that copies signers, to make social media more accessible to Deaf and hard of hearing people.

**Permission justifications:**

| Permission | Justification |
| --- | --- |
| `storage` | Saves the user's settings, such as menu language and speed, and their permission choices. |
| `offscreen` | Runs the on-device AI that turns video speech into text, on a hidden extension page, because service workers can't run it. |
| `unlimitedStorage` | Keeps the browser from deleting the 190 MB of AI models the user agreed to download, so they aren't downloaded again. |
| Host permissions (YouTube, Facebook, Instagram, X, Twitter, TikTok) | Finds post text, captions and videos on these sites, and adds the Show in sign buttons, the panel and the avatar. It runs only after the user agrees. |

**Remote code:** No. All code comes with the extension. Only AI model data files (not code) are downloaded from Hugging Face, after the user agrees.

**Data usage (what to tick in the dashboard):**

- Website content: **Yes.** The extension reads post text, captions, and video sound and pictures, after the user agrees. It's processed on the device only and never sent anywhere.
- Personally identifiable information, health, financial, authentication, personal communications, location, web history, user activity: **No.** Text the user selects could include private messages, but it's only shown in sign on the device, and isn't saved or sent.

**Certify:**

- I don't sell or transfer user data to third parties, outside of the approved use cases.
- I don't use or transfer user data for purposes that are unrelated to my item's single purpose.
- I don't use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** publish `privacy-policy.md` at a public web address, such as the project's GitHub page, and paste that address here.

## Before submitting

- Upload `sign-feed-0.8.0.zip`, not the project folder.
- The developer account needs a contact email and the one-time registration fee.
- Review usually takes a few days. Extensions with broad site access, or AI, can take longer.
