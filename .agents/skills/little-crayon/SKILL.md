---
name: little-crayon
description: "꼬마손으로 사진을 아이가 그린 듯한 크레용 그림이나 투명 표정 스티커로 바꾸고 웹 프로젝트에 로컬 변환기를 넣는다. 반려동물 네 컷, 인물·사물·풍경 낙서, 하찮음과 색감 조절, 주인공 분리, 사물에 웃는 얼굴 그리기, 동물 전신 생성에 사용한다."
---

# 꼬마손 크레용

사진은 기기 안에서만 처리한다. 외부 이미지 API, 원격 추론, CDN, 업로드, 사용자 사진 로깅을 추가하지 않는다. 파일 변환을 원하면 완성 PNG를 돌려주고, 웹 기능을 원하면 함께 제공한 모델과 그림 코드를 연결한다.

## 사진을 그릴 때

이 스킬 폴더에서 `node scripts/render.cjs "입력 사진" "새 PNG 경로" [모드] [세밀함] [장식] [시드] [대상] [하찮음] [--color 색감] [--reaction 표정] [--sticker | --sheet]`을 실행한다. 설치된 Node.js, Playwright, Chromium이 필요하다. 호스트의 Playwright가 다른 곳에 있으면 모듈 경로를 지정한다. 실행 도중 패키지나 브라우저를 내려받지 않는다. 원본과 기존 결과를 덮어쓰지 않는다.

- `auto`와 `imagine`은 AI 낙서다. 기본값은 `auto`다. 사진의 소재를 몰라도 실행한다. 뚜렷한 주인공이 있으면 종류와 관계없이 윤곽과 색을 살려 그리고, 작으면 가까이 당겨서 그린다. 사람, 풍경이나 주인공이 불분명한 사진은 전체 구도를 그린다. 강아지·고양이·새의 전신은 종류, 비율과 방향을 참고해 새로 그린다. 실제로 보이지 않는 부분을 상상해서 그리며 여러 마리가 하나로 합쳐질 수 있다.
- `picture`는 원래 구도를 유지하고 배경까지 그린다. 단체 사진이나 자세를 살릴 때 쓴다.
- `focus`는 주인공을 분리해 배경을 종이색으로 비운다. 분리가 어렵다면 `picture`를 적용한다. 이때 배경을 뺐다고 말하지 않는다.
- `dog`와 `cat` 모드는 눈·코 위치와 털색을 참고해 그리는 고정된 초상화 도안이다. 동물 전신을 원하면 모드는 `imagine`으로 두고 대상에 동물 종류를 넣는다.
- **하찮음**은 `auto`와 `imagine`에서만 쓰는 0~100 정수다. 기본은 50이다. 반듯하게 그리려면 0~25, 엉뚱하고 허술한 그림을 원하면 75~100을 쓴다. 값이 클수록 동물은 머리가 커지고 눈과 발이 작아진다. 사물은 50까지 짧고 통통하고 둥글어지며, 그 위로는 위가 커지고 아래가 작아지고 눈에 띄는 부분이 부푼다. 귀여운 사물은 50 안팎, 웃긴 사물은 75~100이 어울린다. 인물은 머리가 커지고 풍경은 휜다. 모두 더 굵고 삐뚤빼뚤한 선과 적은 색으로 그린다. 사물의 비율을 지키려면 0을 쓴다. 사용자가 강도를 정했다면 그 값을 쓴다.
- **색감**은 모든 모드에서 쓴다. 명령 맨 뒤에 `--color 0`부터 `--color 100`까지 정수로 지정한다. 생략하면 60이다. 기존 크레용 색만 쓰려면 0, 더 알록달록한 그림은 80~100을 쓴다. 흑백 사진에는 명암을 따라 상상한 색을 더한다. 원래 색을 복원했다고 말하지 않는다. 색만 비교할 때는 시드, 모드, 대상, 하찮음과 나머지 옵션을 고정하고 파일명과 `--color` 값만 바꾼다. 예를 들어 `node scripts/render.cjs "lake.jpg" "lake-85.png" picture --color 85`로 풍경에 색을 더한다.
- 하찮음만 비교할 때는 시드, 세밀함, 장식, 대상과 색감을 그대로 두고 하찮음만 바꿔 각각 새 파일로 만든다. 예를 들어 `node scripts/render.cjs "cake.jpg" "cake-90.png" imagine 45 on 739 smile 90`과 같은 명령에서 출력 파일명과 마지막 값을 10, 50, 90으로 바꾼다. 출력 모드가 `imagine`인지, 표시된 `silliness`가 요청과 같은지 확인한다.
- 세밀함은 0~100, 기본 45다. AI 동물에서는 값이 작을수록 머리가 커진다. 다른 장면에서는 작을수록 색과 윤곽이 단순해진다. 장식은 `on`이 기본이고 주변 꽃, 별, 하트 등을 생략할 때는 `off`다.
- 시드는 1~4294967295의 정수다. 첫 그림은 739, 다음 그림은 912, 이후에는 173씩 더해 다른 밑그림을 생성한다. ‘다시 그리기’는 직전과 다른 시드를 쓴다. 다른 포즈를 여러 장 요청하면 각각 새 파일로 저장하고 실제로 구도가 다른지 확인한다.
- 대상은 기본 `auto`다. 이 옵션은 AI 낙서에서만 쓴다. 배경이나 여러 피사체를 빠짐없이 담을 때는 `scene`, 종류와 무관하게 주인공의 원래 윤곽을 살릴 때는 `object`를 지정한다. 물건이나 음식에 눈, 입과 볼터치를 그려 달라고 하면 `smile`을 쓴다. 두 경우 모두 주인공을 분리하지 못하면 `scene`으로 그린다. 동물을 잘못 알아봤다면 `dog`, `cat`, `bird`로 바로잡는다.

실행 결과가 `scene`이면 주인공을 구별하기 어려워 전체를 그린 것이라고 알린다. 명령줄의 실제 모드, 생성기 종류(`animal` 또는 `contour`), 실행 경로, 시드와 `color`를 확인한다. 생성에 실패해 기본 변환기를 쓴 경우 사용자에게 알린다.

입력은 JPG, PNG, WebP, BMP 또는 현재 브라우저가 읽을 수 있는 AVIF, HEIC, HEIF 중 최대 25MB, 4,800만 화소다. Chromium에서 열리지 않는 형식은 JPG나 PNG 사본이 필요하다. 일반 그림은 원본 비율을 유지해 긴 쪽이 1,600픽셀이 되며 투명한 영역은 종이색으로 채운다. 결과를 확인하고 피사체가 심하게 변형됐다면 대상을 수정하거나 원래 구도 모드로 한 장 더 시도한다.

## 표정과 스티커

- `auto`와 `imagine`에서 강아지, 고양이, 새 또는 분리할 수 있는 사물 하나에 쓴다. 동물은 자세도 바뀐다. 사물은 같은 윤곽에 네 가지 표정을 그린다. 표정 그림과 스티커는 옆에 붙은 가늘고 긴 물건을 생략할 수 있다. 함께 그리려면 스티커 옵션 없이 `object`나 `scene`을 쓴다.
- `--reaction wave`는 안녕, `love`는 좋아해, `sleepy`는 졸려, `wow`는 깜짝이다. 표정만 지정하면 종이 위에 그린다. `--sticker`를 붙이면 흰 테두리가 있는 투명한 800×800 PNG 한 장을 만든다. 예를 들어 `node scripts/render.cjs cat.jpg love.png imagine 45 on 739 cat --sticker --reaction love`를 실행한다.
- `node scripts/render.cjs pet.jpg stickers.png --sheet`는 위 순서로 왼쪽 위부터 두 장씩 배치한 투명한 1,600×1,600 PNG를 만든다. `--sheet`는 `--reaction`, `--sticker`와 함께 쓰지 않는다. 개별 파일 네 장을 요청하면 시드와 설정을 고정하고 표정과 출력 파일명만 바꿔 `--sticker`로 네 번 실행한다.
- 대상을 못 찾으면 스티커 파일을 만들지 않는다. 동물 종류를 알면 대상에 `dog`, `cat`, `bird`를 지정해 다시 시도한다. 사람이나 풍경은 일반 그림을 사용한다.

## 웹에 넣을 때

`assets/`의 `crayon.js`, `subject.js`, `sketch.js`, `imagine.js`를 함께 로드한다. `deeplab.bin`, `saliency.bin`과 `sketch.bin`을 빌드에 포함하고 각각 별도 ArrayBuffer로 전달한다. `MODEL.txt`, `SALIENCY.txt`, `Apache-2.0.txt`, `SKETCH.txt`를 배포물에 넣는다. 사용자 사진이나 글을 학습에 사용하지 않는다.

```js
// pixels는 원본 ImageData, output은 같은 크기의 캔버스다.
const analysis = await LittleSubject().analyze(pixels, recognitionWeights, saliencyWeights)
const result = await LittleImagine().render(output, pixels, {
  mode: 'imagine', subject: 'auto', detail: 45, silliness: 50, colorfulness: 60, seed: 739, decorate: true, analysis
}, sketchWeights)
```

- Web Worker 안에서 실행한다. WebGPU 장치를 사용할 수 없거나 실행이 실패하면 CPU로 같은 모델을 실행한다. 인식만 실패했다면 `analysis: null`로 사진 전체를 그린다. 생성 모델이 없으면 `LittleCrayon().paint`에 `mode: 'auto'`를 전달해 기본 그림을 만든다.
- `analysis.subject`가 21이면 종류를 모르는 주인공이다. 0이면 ‘주인공만’, `object`, `smile`을 숨긴다. `analysis.full`이 참이면 자동 모드에서 전체 구도를 유지한다. 이때도 `analysis.subject`가 있으면 `object`로 주인공만 그릴 수 있다. 인식 결과는 현재 사진에 한해 재사용한다. 새 사진을 열면 이전 결과와 대상 선택을 초기화하고 이전 작업이 뒤늦게 화면에 반영되지 않도록 한다.
- `silliness`, `detail`, `colorfulness`를 별도 값으로 전달한다. 색감은 기본 변환기에도 같은 이름으로 넘긴다. 강도를 바꿀 때 기존 `analysis`와 `seed`를 유지한다. `sketch.js`와 `sketch.bin`은 모두 KCF3 버전으로 맞춘다. 기본 변환기로 전환되면 하찮음 조절을 숨긴다.
- `result.canReact`가 참이면 `reaction`과 `sticker: true`로 한 장을 그리거나 `await LittleImagine().stickers(frame, pixels, settings, sketchWeights, emit)`으로 네 장을 그린다. `settings`에 기존 `analysis`를 넣는다. 800×800 캔버스 한 장을 재사용하므로 매번 `emit(result, frame)`에서 다음 그림을 그리기 전에 복사한다. 표정은 `result.reaction`으로 구별한다.
- 표시할 때 `result.mode`와 `result.backend`를 확인한다. 사진 업로드 없이 오프라인에서 실제 그림 생성, 재생성, PNG 저장이 되는지 검사한다.
