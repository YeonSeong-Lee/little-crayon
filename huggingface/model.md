---
language:
  - ko
pipeline_tag: image-to-image
tags:
  - webgpu
  - browser
  - javascript
  - crayon
  - flow-matching
  - image-stylization
inference: false
---

# 꼬마손 · Little Crayon

[**브라우저에서 바로 그리기**](https://huggingface.co/spaces/{{repo}}) · [오프라인 HTML 받기](https://huggingface.co/spaces/{{repo}}/resolve/main/index.html?download=true) · [KCF2 가중치 받기](https://huggingface.co/{{repo}}/resolve/main/assets/sketch.bin?download=true)

사진을 넣으면 아이가 크레용으로 그린 듯한 그림 한 장을 만듭니다. 강아지 사진에서는 짧은 발과 동그란 얼굴을 새로 그리고, 케이크에는 눈과 입을 붙일 수 있어요. 풍경은 사진의 구도를 따라 그립니다. 사진 선택부터 PNG 저장까지 기기 안에서 처리합니다.

[![강아지, 딸기 케이크, 빨간 집의 사진과 꼬마손이 그린 크레용 그림](./examples.png)](https://huggingface.co/spaces/{{repo}})

## 데모에서 해 보기

1. 예시를 누르거나 사진 한 장을 넣으세요. 그림을 누르면 크게 볼 수 있습니다.
2. **하찮음**을 올리면 동물은 머리가 커지고 발이 짧아집니다. 물건은 50%까지 짧고 통통하고 둥글어지다가, 그 위로는 머리만 큰 엉뚱한 모양이 됩니다. 선도 굵어지고 윤곽이 단순해집니다. 기본값은 50%입니다.
3. **원본 비교**를 누르고 파란 선을 밀어 왼쪽 사진과 오른쪽 그림을 비교하세요. 오른쪽 강도를 바꾸거나 **하찮음 비교**에서 두 강도를 골라 볼 수 있습니다. **적용**을 누르면 고른 강도로 다시 그립니다.
4. **색감**은 밑그림을 그대로 두고 덧칠을 조절합니다. 0%는 기존 크레용 색, 60%는 기본값, 100%는 가장 알록달록한 색입니다.
5. 케이크를 선택하고 그림 설정에서 ‘그릴 대상’을 ‘웃는 얼굴’로 바꿔 보세요. 마음에 들면 그림을 PNG로 저장하세요.

## 모델과 실행 방식

자체 학습한 **KCF2**는 사진의 특징과 하찮음 값을 받아 밑그림 좌표와 붓 설정을 생성하는 두 개의 조건부 플로 매칭 신경망입니다. 12단계에 걸쳐 동물은 108개 점을, 다른 그림은 닫힌 윤곽의 32개 점에 대한 이동량을 만듭니다. 브라우저가 이 점들을 곡선으로 잇고 캔버스에 크레용 획을 겹쳐 칠합니다.

| 구성 | 파일 | 역할 |
| --- | --- | --- |
| 꼬마손 KCF2 | [sketch.bin](./assets/sketch.bin) · 322,588 B | 동물 전신과 일반 윤곽 생성, 선 굵기와 색칠 폭 등 예측 |
| MediaPipe DeepLab v3 | [deeplab.bin](./assets/deeplab.bin) · 753,596 B | 사람, 동물 등 주요 대상 인식 |
| U²-NetP | [saliency.bin](./assets/saliency.bin) · 1,156,064 B | 종류와 관계없이 눈에 띄는 피사체의 윤곽 추정 |

가중치는 브라우저용 전용 바이너리에 int8로 저장합니다. 파일과 함께 제공하는 JavaScript가 float32로 추론합니다. 지원 기기에서 WebGPU를 먼저 시도하고, 사용할 수 없으면 CPU에서 실행합니다. 생성기를 실행할 수 없는 경우 기본 크레용 그림을 제공합니다.

## 로컬에서 사용하기

[HTML 한 파일](https://huggingface.co/spaces/{{repo}}/resolve/main/index.html?download=true)을 내려받아 열면 모델과 예시, 스킬 ZIP을 오프라인에서 이용할 수 있습니다. 별도 추론 서버나 API 키가 필요하지 않습니다.

자동 변환은 이 저장소의 파일을 같은 구조로 내려받아 사용합니다. Node.js와 Playwright, Chromium을 설치한 환경에서 다음 명령을 실행하면 위의 케이크처럼 주인공에 표정을 그립니다. 기존 파일은 덮어쓰지 않습니다.

```sh
node scripts/render.cjs cake.jpg cake-crayon.png imagine 45 on 739 smile 70 --color 75
```

웹 앱에 통합할 때는 [스킬 문서](./SKILL.md)의 예시를 참고하세요. [sketch.js](./assets/sketch.js)와 [sketch.bin](./assets/sketch.bin)은 같은 버전을 사용하세요.

## 학습과 검사

KCF2의 두 신경망은 각각 하찮음만 다른 합성 스케치 98,304쌍으로 10,000스텝 학습했습니다. 사용자 사진과 데모 사진은 학습에 사용하지 않았습니다. 인식 모델 두 개는 아래 원본을 변환한 것으로 추가 학습하지 않았습니다.

고정 시드 27001로 합성 동물 조건 72개와 닫힌 윤곽 72개에 하찮음 0, 25, 50, 75, 100을 입력했습니다. 모든 동물 조건에서 몸통 대비 머리 너비가, 모든 윤곽 조건에서 점 이동량의 제곱평균제곱근이 단계마다 증가했습니다. 이 검사는 슬라이더에 따른 도형의 변화를 측정합니다. 실제 사진의 인식 정확도나 그림에 대한 선호도는 측정하지 않았습니다.

## 한계와 출처

- 동물이 여러 마리면 하나로 합쳐지거나 사진에 보이지 않는 몸과 발이 생길 수 있습니다. 실제 자세와 배경을 유지하려면 ‘사진대로’를 선택하세요.
- 가느다란 물체, 손가락, 작은 얼굴과 글씨는 달라질 수 있습니다. 흑백 사진에는 명암에 맞춰 상상한 색을 더합니다.
- 입력은 최대 25MB, 4,800만 화소입니다. 출력은 원본 비율을 유지하며 긴 쪽을 1,600픽셀로 맞춥니다. 투명한 부분은 종이색으로 채웁니다.
- [KCF2 모델 설명](./assets/SKETCH.txt) · [DeepLab v3 출처와 변경 내역](./assets/MODEL.txt) · [U²-NetP 출처와 변경 내역](./assets/SALIENCY.txt) · [두 인식 모델에 적용되는 Apache 2.0](./assets/Apache-2.0.txt)
- 예시 원본은 Pexels의 [Karen F](https://www.pexels.com/photo/close-up-of-a-dog-12778035/), [René Roa](https://www.pexels.com/photo/strawberry-on-pink-cake-on-plate-18160775/), [Trygve Finkelsen](https://www.pexels.com/photo/red-barn-house-2893177/) 사진입니다. 데모의 ‘사진·글꼴·AI 모델 출처’에서 전체 목록을 볼 수 있습니다.
