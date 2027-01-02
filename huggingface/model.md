---
language:
  - ko
  - en
pipeline_tag: image-to-image
tags:
  - webgpu
  - browser
  - javascript
  - crayon
  - flow-matching
  - image-stylization
  - stickers
inference: false
---

# 꼬마손 · Little Crayon

[**브라우저에서 바로 그리기**](https://huggingface.co/spaces/{{repo}}) · [오프라인 HTML 받기](https://huggingface.co/spaces/{{repo}}/resolve/main/index.html?download=true) · [KCF3 가중치 받기](https://huggingface.co/{{repo}}/resolve/main/assets/sketch.bin?download=true)

반려동물 사진 한 장으로 손을 흔들고, 하트를 안고, 졸고, 깜짝 놀라는 크레용 스티커를 만들어 보세요. 케이크에도 표정을 그릴 수 있어요. 인물과 풍경은 사진의 구도를 따라 그립니다. 사진 선택부터 저장까지 기기 안에서 처리합니다.

[![강아지, 딸기 케이크, 빨간 집의 사진과 꼬마손이 그린 크레용 그림, 네 가지 표정 스티커](./examples.png)](https://huggingface.co/spaces/{{repo}})

## 데모에서 해 보기

1. 예시를 누르거나 사진 한 장을 넣으세요. 그림을 누르면 크게 볼 수 있습니다.
2. **하찮음**을 올리면 동물은 머리가 커지고 발이 짧아집니다. 다른 그림은 선이 굵어지고 윤곽이 단순해집니다. 기본값은 50%입니다.
3. **원본 비교**를 누르고 파란 선을 밀어 왼쪽 사진과 오른쪽 그림을 비교하세요. 오른쪽 강도를 바꾸거나 **하찮음 비교**에서 두 강도를 골라 볼 수 있습니다. **적용**을 누르면 고른 강도로 다시 그립니다.
4. **색감**은 밑그림을 그대로 두고 덧칠을 조절합니다. 0%는 기존 크레용 색, 60%는 기본값, 100%는 가장 알록달록한 색입니다.
5. 케이크를 선택하고 그림 설정에서 ‘그릴 대상’을 ‘웃는 얼굴’로 바꿔 보세요. 마음에 들면 그림을 PNG로 저장하세요.
6. **표정 스티커**를 누르면 같은 주인공의 네 가지 표정이 나옵니다. 하나를 누르면 투명 PNG로 저장됩니다. 네 컷 PNG 한 장이나 개별 PNG 네 장을 담은 ZIP도 받을 수 있습니다. 동물 종류가 다르면 스티커 창에서 바꿔 보세요.

## 모델과 실행 방식

자체 학습한 **KCF3**는 사진의 특징과 하찮음 값을 받아 밑그림 좌표와 붓 설정을 생성하는 두 개의 조건부 플로 매칭 신경망입니다. 학습 파라미터는 총 **311,200개(약 0.31M)**이며, 동물 모델에 250,844개, 윤곽 모델에 60,356개가 있습니다. 12단계에 걸쳐 동물은 108개 점을, 다른 그림은 닫힌 윤곽의 32개 점에 대한 이동량을 만듭니다. 브라우저가 이 점들을 곡선으로 잇고 캔버스에 크레용 획을 겹쳐 칠합니다.

| 구성 | 파일 | 역할 |
| --- | --- | --- |
| 꼬마손 KCF3 | [sketch.bin](./assets/sketch.bin) · 323,612 B | 동물 전신과 일반 윤곽 생성, 선 굵기와 색칠 폭 등 예측 |
| MediaPipe DeepLab v3 | [deeplab.bin](./assets/deeplab.bin) · 753,596 B | 사람, 동물 등 주요 대상 인식 |
| U²-NetP | [saliency.bin](./assets/saliency.bin) · 1,156,064 B | 종류를 모르는 피사체의 눈에 띄는 영역 추정 |

동물 모델은 사진과 자세를 나타내는 값 12개, 표정별 자세를 고르는 입력 4개, 하찮음 입력 4개를 받습니다. 앞발이나 날개의 위치와 몸의 기울기를 학습했습니다. 털색과 무늬는 사진에서 추정합니다. 사물 스티커 네 장은 같은 윤곽을 씁니다. 표정 그림과 스티커에서는 케이크 옆의 포크처럼 가늘고 긴 물건을 생략할 수 있습니다. 눈과 입, 하트, 흰 테두리는 코드로 그립니다.

가중치는 브라우저용 전용 바이너리에 int8로 저장합니다. 파일과 함께 제공하는 JavaScript가 float32로 추론합니다. 지원 기기에서 WebGPU를 먼저 시도하고, 사용할 수 없으면 CPU에서 실행합니다. 생성기를 실행할 수 없는 경우 기본 크레용 그림을 제공하며 스티커 저장은 지원하지 않습니다.

## 로컬에서 사용하기

[HTML 한 파일](https://huggingface.co/spaces/{{repo}}/resolve/main/index.html?download=true)을 내려받아 열면 모델과 예시, 스킬 ZIP을 오프라인에서 이용할 수 있습니다. 별도 추론 서버나 API 키가 필요하지 않습니다.

자동 변환은 이 저장소의 파일을 같은 구조로 내려받아 사용합니다. Node.js와 Playwright, Chromium을 설치한 환경에서 다음 명령을 실행하면 위의 케이크처럼 주인공에 표정을 그립니다. 기존 파일은 덮어쓰지 않습니다.

```sh
node scripts/render.cjs cake.jpg cake-crayon.png imagine 45 on 739 smile 70 --color 75
node scripts/render.cjs dog.jpg hello.png --reaction wave --sticker
node scripts/render.cjs dog.jpg four.png --sheet
```

웹 앱에 통합할 때는 [스킬 문서](./SKILL.md)의 예시를 참고하세요. [sketch.js](./assets/sketch.js)와 [sketch.bin](./assets/sketch.bin)은 같은 버전을 사용하세요.

## 학습과 검사

KCF3의 두 신경망은 각각 하찮음만 다른 합성 스케치 98,304쌍으로 10,000스텝 학습했습니다. 사용자 사진과 데모 사진은 학습에 사용하지 않았습니다. 인식 모델 두 개는 아래 원본을 변환한 것으로 추가 학습하지 않았습니다.

고정 시드 27001로 합성 동물 조건 72개와 닫힌 윤곽 72개에 하찮음 0, 25, 50, 75, 100을 입력했습니다. 모든 동물 조건에서 몸통 대비 머리 너비가, 모든 윤곽 조건에서 점 이동량의 제곱평균제곱근이 단계마다 증가했습니다. 별도 검사에서 동물 조건 72개에 강도 다섯 단계와 표정 네 가지를 조합한 1,440건이 머리·발·날개 위치 기준을 통과했습니다. 이 검사는 생성 좌표의 변화를 측정합니다. 그림에 대한 사람들의 선호도는 아직 조사하지 않았습니다.

## 한계와 출처

- 동물이 여러 마리면 하나로 합쳐지거나 사진에 보이지 않는 몸과 발이 생길 수 있습니다. 실제 자세와 배경을 유지하려면 ‘사진대로’를 선택하세요.
- 가느다란 물체, 손가락, 작은 얼굴과 글씨는 달라질 수 있습니다. 흑백 사진에는 명암에 맞춰 상상한 색을 더합니다.
- 입력은 최대 25MB, 4,800만 화소입니다. 일반 그림은 원본 비율을 유지하며 긴 쪽을 1,600픽셀로 맞춥니다. 스티커는 강아지, 고양이, 새나 분리 가능한 사물 하나가 필요합니다. 배경이 투명하며 한 장은 800×800, 네 컷은 1,600×1,600픽셀입니다.
- [KCF3 모델 설명](./assets/SKETCH.txt) · [DeepLab v3 출처와 변경 내역](./assets/MODEL.txt) · [U²-NetP 출처와 변경 내역](./assets/SALIENCY.txt) · [두 인식 모델에 적용되는 Apache 2.0](./assets/Apache-2.0.txt)
- 예시 원본은 Pexels의 [Karen F](https://www.pexels.com/photo/close-up-of-a-dog-12778035/), [René Roa](https://www.pexels.com/photo/strawberry-on-pink-cake-on-plate-18160775/), [Trygve Finkelsen](https://www.pexels.com/photo/red-barn-house-2893177/) 사진입니다. 데모의 ‘사진·글꼴·AI 모델 출처’에서 전체 목록을 볼 수 있습니다.

## English

Turn one pet photo into four crayon stickers. Watch a dog wave, hug a heart, doze off and look surprised. Try a cake with a smile, or draw a landscape in its original composition. Everything runs on your device.

[Open the browser demo](https://huggingface.co/spaces/{{repo}}) · [Download the offline HTML](https://huggingface.co/spaces/{{repo}}/resolve/main/index.html?download=true) · [Download the KCF3 weights](./assets/sketch.bin)

### Try the demo

Choose a sample or add a photo. Use **하찮음** (Silliness) to exaggerate proportions or simplify outlines, and **색감** (Colorfulness) to adjust the colors while keeping the same sketch. Select **원본 비교** (Compare with original) and drag the divider to compare the photo and drawing. Save your favorite result as a PNG.

Select **Stickers** for a dog, cat, bird or isolated object. Tap one sticker to save a transparent 800×800 PNG. You can also download a 1,600×1,600 sheet or a ZIP of all four PNGs. Change the species in the sticker window if the model guessed wrong.

### How the model works

KCF3 uses two conditional flow-matching networks to generate animal sketches and closed contours from photo features and the silliness setting. KCF3 has **311,200 trained parameters (about 0.31M)** in total, with 250,844 in the animal network and 60,356 in the contour network. The browser joins the predicted points into curves and layers textured crayon strokes on a canvas. MediaPipe DeepLab v3 recognizes common subjects, and U²-NetP estimates salient regions for other subjects. Inference uses WebGPU where available and falls back to the CPU.

KCF3 learned four reaction poses from synthetic animal sketches. The renderer estimates markings from the photo and draws facial details and the paper border. Objects keep one generated contour across all reactions. Smile drawings and stickers may omit thin nearby objects such as a fork beside a cake. A check using 72 animal conditions and 72 contour conditions confirmed that exaggeration increased with the silliness setting. A separate test checked the positions of heads, paws and wings in 1,440 generated poses. Human preferences have yet to be tested.

### Offline use and limitations

Open the standalone HTML file to run the demo without a network connection. For local batch rendering, use the command above. For integration, see the [skill guide](./SKILL.md) and [model notes](./assets/SKETCH.txt).

Multiple animals may be combined into one, and the model can invent paws or body parts outside the original frame. Use **사진대로** (Follow photo) to preserve the composition. Input is limited to 25 MB and 48 megapixels. Regular drawings preserve the aspect ratio with a 1,600-pixel long edge.
