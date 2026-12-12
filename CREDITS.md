# Copyright and credits

© 2026 Chosun University · ICLAB NLP PROJECT · PWG GICHUHI PATIENCE · VINCENT MWANIA NGUNDI · MESHACK CHEBOI. All rights reserved, except for third-party content.

This notice covers only Sign Feed's own code and design. **It doesn't cover the third-party content listed below,** such as the sign pictures, sign clips and AI tools. Each item keeps its own licence. Nothing in this notice limits what those licences allow.

# Third-party credits

## Korean (KSL) letter photos: `signs/ksl/`

29 photos by Kwamikagami at English Wikipedia, from Wikimedia Commons, used unmodified except that the files were renamed (for example, `KSL g.jpg` is now `g.jpg`).

- Licence: [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- Source: `https://commons.wikimedia.org/wiki/File:KSL_<name>.jpg`, for example [KSL g.jpg](https://commons.wikimedia.org/wiki/File:KSL_g.jpg)

Some of these photos also appear in the screenshots in `docs/screenshots/`. The same credit and licence apply to the photos there.

Keep this credit and licence if you share the photos. If you change the photos, share your versions under the same or a compatible licence.

The Commons photos for ㅡ, ㅔ and ㅖ are left out because they were [reported wrong](https://en.wikipedia.org/wiki/Talk:Korean_manual_alphabet).

## American (ASL) letter drawings: `signs/asl/`

26 drawings from wpclipart.com, marked as public domain on Wikimedia Commons, used unmodified except that the files were renamed.

- Source: `https://commons.wikimedia.org/wiki/File:Sign_language_<LETTER>.svg`, for example [Sign language A.svg](https://commons.wikimedia.org/wiki/File:Sign_language_A.svg)

## ASL sign clips: `signs/clips/`

96 clips covering 98 words, from [PopSign ASL v1.0](https://signdata.cc.gatech.edu/view/datasets/popsign_v1_0/index.html) by Georgia Tech and the Deaf Professional Arts Network (DPAN).

- Licence: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Changes: made smaller, empty space cropped from the top of some clips, converted to WebM, and sound removed. PopSign doesn't endorse this extension.
- Original file names: [signs/popsign-files.json](signs/popsign-files.json)
- Paper: Starner et al., [PopSign ASL v1.0: An Isolated American Sign Language Dataset Collected via Smartphones](https://proceedings.neurips.cc/paper_files/paper/2023/hash/00dada608b8db212ea7d9d92b24c68de-Abstract.html), NeurIPS 2023

PopSign says the signers agreed to identifiable videos of them being used in public online databases. It also says its data isn't meant for sign-to-English translation or for recognising full signed sentences. This extension uses the clips to show single words. It also tracked the clips to make `signs/sign-patterns.json`, the movement of each sign, so the avatar can recognise single, separate signs, which is what PopSign was made for. It doesn't translate or recognise sentences. The patterns are numbers describing hand positions and shapes, not pictures of the signers. They're shared under the same licence as the clips.

Some PopSign clips are played in the screenshots `docs/screenshots/signing-avatar.png` and `docs/screenshots/video-transcript.png`. The same credit and licence apply there.

[ASL-LEX 2.0](https://osf.io/zpha4/) (CC BY 4.0) helped us choose the clips. None of its data is included.

Keep the PopSign credit and licence if you share the clips.

## AI for reading videos

Included in the extension, in `src/backend/`:

| What | By | Licence |
| --- | --- | --- |
| [Transformers.js](https://github.com/huggingface/transformers.js) 4.3.2, with one line changed so that it uses the engine files included here by default | Hugging Face | Apache 2.0 ([copy](src/backend/lib/LICENSE-transformers.js.txt)) |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.0-dev.20260914-8d85527a0 | Microsoft | MIT ([copy](src/backend/lib/LICENSE-onnxruntime.txt)) |
| `characters.json`, the character list from the Korean PP-OCRv5 model below, converted to JSON | PaddlePaddle | Apache 2.0 (same text as the [Transformers.js copy](src/backend/lib/LICENSE-transformers.js.txt)) |

Downloaded from Hugging Face if someone turns on video reading. Not included in the extension:

| Model | Used for | Licence on its page |
| --- | --- | --- |
| [onnx-community/whisper-base](https://huggingface.co/onnx-community/whisper-base), based on OpenAI's Whisper | Speech to text | Apache 2.0 |
| [onnx-community/silero-vad](https://huggingface.co/onnx-community/silero-vad) | Detecting speech | MIT |
| [PaddlePaddle/PP-OCRv5_mobile_det_onnx](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det_onnx) | Finding on-screen text | Apache 2.0 |
| [PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx](https://huggingface.co/PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx) | Reading on-screen text | Apache 2.0 |

## The avatar: `src/avatar/`

Included in the extension. Nothing for the avatar is downloaded.

| What | By | Licence |
| --- | --- | --- |
| The 3D person in `src/avatar/glb/avatar.glb`, made from `Female_Adult_01` in the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) (version `0943055`). Changes: converted to GLB, textures made smaller, and only the 52 face shapes MediaPipe uses kept. | Microsoft | MIT ([copy](src/avatar/glb/LICENSE-rocketbox.md)) |
| [three.js](https://github.com/mrdoob/three.js) 0.187.0, with its GLTF loader. Changes: imports point at the files here. | three.js authors | MIT ([copy](src/avatar/lib/three/LICENSE-three.js.txt)) |
| [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) 1.4.0. Changes: its usage logging is turned off, so it never contacts Google. | Google | Apache 2.0 ([copy](src/avatar/lib/mediapipe/LICENSE-mediapipe.txt)) |
| MediaPipe's [pose](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) (lite), [hand](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) and [face](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) landmarker models, in `src/avatar/lib/mediapipe/models/` | Google | Apache 2.0 |

`tools/build-avatar-glb.mjs` also uses [glTF-Transform](https://gltf-transform.dev) (MIT) to make the file smaller. It isn't part of the extension.

## Dictionaries

The extension only links to the [Korean Sign Language Dictionary](https://sldict.korean.go.kr/) (National Institute of Korean Language) and [Signing Savvy](https://www.signingsavvy.com/). It includes no content from either site and isn't affiliated with them.
