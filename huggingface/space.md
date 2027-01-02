---
title: 꼬마손 · Little Crayon
emoji: 🖍️
colorFrom: yellow
colorTo: blue
sdk: static
app_file: index.html
thumbnail: "https://huggingface.co/{{repo}}/resolve/main/examples.png"
short_description: 사진 한 장으로 크레용 그림과 네 가지 표정 스티커를 만들어요.
models:
  - {{repo}}
tags:
  - webgpu
  - image-to-image
  - javascript
  - crayon
---

# 꼬마손 · Little Crayon

강아지 예시에서 **표정 스티커**를 눌러 보세요. 손 흔들기부터 하트 안기까지, 네 가지 표정 중 하나를 누르면 투명 PNG로 저장돼요. 네 컷을 한 장에 담거나 파일 네 개를 ZIP으로 받을 수도 있어요.

사진 한 장을 넣고 **원본 비교**를 눌러 보세요. 파란 선을 밀면 왼쪽 원본 사진과 오른쪽 크레용 그림이 얼마나 닮았는지 볼 수 있어요. 오른쪽 그림의 강도를 바꾸거나 **하찮음 비교**에서 두 강도를 골라 보세요. 마음에 드는 강도를 적용하고 색감을 조절한 뒤 PNG로 저장하세요.

이 정적 데모는 인식 모델과 생성 모델을 HTML 안에 담았습니다. 사진은 브라우저에서만 처리합니다. 웹페이지를 내려받은 뒤에는 인터넷 없이도 그림을 그릴 수 있습니다.

[모델과 사용법](https://huggingface.co/{{repo}}) · [오프라인용 HTML 받기](https://huggingface.co/spaces/{{repo}}/resolve/main/index.html?download=true)

## English

Try **Stickers** with the dog example. Tap a reaction to save a transparent PNG, or download a sheet or ZIP of all four. You can switch to English at the top of the demo.

Little Crayon turns a photo into a playful crayon drawing. Pick a sample or add your own photo, then open **원본 비교** (Compare with original) and drag the blue divider to see the photo and drawing side by side. Adjust **하찮음** (Silliness) for more exaggerated shapes and **색감** (Colorfulness) for brighter colors, then save the drawing as a PNG.

Your photos are processed in your browser. The downloadable HTML includes the models and works offline.

[Model card and usage](https://huggingface.co/{{repo}}) · [Download the offline demo](https://huggingface.co/spaces/{{repo}}/resolve/main/index.html?download=true)
