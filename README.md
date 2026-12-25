# 꼬마손

[브라우저에서 바로 써 보기](https://yeonseong-lee.github.io/little-crayon/)

`index.html`을 브라우저에서 직접 연다. 약 4.5MB인 이 파일에 인식 모델, 생성 모델, 크레용 붓, 예시 사진, 글꼴과 스킬 ZIP이 들어 있다. 웹 서버를 켜거나 프로그램을 설치할 필요가 없다.

## 먼저 그려 보기

- 강아지 예시에서 **다시 그리기**를 누르면 같은 사진을 보고 새로운 밑그림을 만든다. 그림을 누르면 설정과 저장 버튼이 열린다. 마음에 드는 그림은 새로 그리거나 새로고침하기 전에 PNG로 저장한다.
- 내 사진은 파일 선택, 끌어 놓기, 붙여넣기로 넣는다. JPG, PNG, WebP, BMP와 브라우저가 디코딩할 수 있는 AVIF, HEIC, HEIF를 지원한다. 최대 25MB, 4,800만 화소까지 읽는다. 열리지 않는 형식은 JPG나 PNG로 저장한 사본을 사용한다. 긴 쪽을 1,600픽셀로 맞추고 투명한 영역을 종이색으로 채운다.
- **AI 낙서**는 사진에 무엇이 담겼든 색과 윤곽으로 밑그림을 만든다. 음식, 물건, 꽃, 건물처럼 주인공이 뚜렷하면 따로 그린다. 멀리 있는 등대처럼 작은 주인공은 가까이 당겨서 그린다. 인물이나 풍경, 주인공이 불분명한 장면은 전체 구도를 살린다.
- **하찮음**은 AI 낙서에서 50%로 시작한다. 첫 화면의 그림을 좌우로 밀면 0·25·50·75·100%로 바뀐다. 아래 막대에서는 1%씩 조절할 수 있다. 강도를 바꿔도 시드는 유지되고, 사진을 바꿔도 선택한 강도는 새로고침할 때까지 유지된다.
- 그림 아래나 그림 설정에서 **원본 비교**를 누른다. 왼쪽은 원본 사진, 오른쪽은 지금 완성한 그림이다. 파란 선을 좌우로 밀거나 방향키로 움직이면 된다. AI 낙서에서는 왼쪽 사진과 비교선 위치를 그대로 두고 오른쪽 강도를 바꿔 볼 수 있다. 0%도 크레용으로 그린 그림이다.
- **하찮음 비교**로 바꾸면 0%와 100%가 나란히 열린다. 양쪽에서 0·25·50·75·100%와 현재 강도 중 원하는 두 값을 고른다. **적용**을 누르면 선택한 강도로 다시 그린다. 닫기나 Esc로 나오면 기존 그림을 유지한다.
- 첫 그림이 완성되면 같은 사진의 인식 결과, 시드, 색감과 그리기 설정을 유지한 채 기기에서 작은 미리보기를 준비한다. 비교선을 움직일 때는 두 장의 표시 범위만 바꾼다. 하찮음 막대를 조절할 때는 가까운 단계의 미리보기를 먼저 보여 주고 정확한 강도의 그림이 완성되면 PNG 저장을 활성화한다. 비교선과 버튼은 저장되지 않는다.
- 강도를 높이면 동물은 머리가 커지고 눈과 발이 작아진다. 물건은 위가 커지고 아래가 작아지면서 기울고, 카메라 렌즈처럼 눈에 띄는 부분이 부풀어 오른다. 인물은 머리가 커지고 풍경은 물결치듯 휜다. 동물이 아닌 그림은 색도 단순해지고 선이 굵고 삐뚤어진다. 인물과 풍경은 전체 구도를 보존하기 때문에 비율 변화가 상대적으로 작다. 0%는 사진의 비율을 따른다. 100%에서는 작은 표정이나 무늬가 사라질 수 있다.
- **색감**은 모든 모드에서 조절한다. 처음에는 60%로 그린다. 왼쪽 무지개를 누르면 기존 크레용 색(0%), 오른쪽을 누르면 가장 알록달록한 색(100%)으로 같은 밑그림을 칠한다. 색감을 바꿔도 하찮음과 세밀함, 시드는 유지된다. 다른 사진을 넣어도 선택한 색감을 그대로 쓴다.
- **그림 설정 → 그릴 대상**에서 ‘사진 전체’를 고르면 배경을 포함한다. ‘주인공 윤곽’은 사진 속 형태를 살려 주인공만 그린다. ‘웃는 얼굴’은 주인공 안쪽에 눈, 입과 볼터치를 그린다. 주인공을 찾았을 때만 두 선택지가 나타난다.
- 강아지·고양이·새는 얼굴과 몸을 새로 그린다. 동물을 잘못 알아봤다면 ‘그릴 대상’에서 종류를 바꾼다. 하찮음과 별개로 ‘머리 크기’ 슬라이더를 왼쪽으로 움직이면 머리가 커진다. 다른 그림에서는 ‘세밀함’을 오른쪽으로 움직이면 더 작은 색 덩어리까지 그린다.
- 원본의 자세를 살리고 싶으면 **사진대로**를 고른다. **주인공만**은 대상을 인식한 경우에 배경을 비워 그린다. **강아지**와 **고양이**는 눈·코 위치와 털색을 반영한 기존 초상화 도안이다.

## 아키텍처

`src/app.js`가 사진을 읽고 그리기 설정과 함께 Web Worker에 전달한다. 아래는 기본 모드인 **AI 낙서**의 처리 흐름이다.

```mermaid
flowchart TD
    A["사진 선택 · 붙여넣기 · 드롭"] --> B["브라우저에서 디코딩 및 크기 조정"]
    B --> C["Web Worker · DeepLab v3 / U²-NetP로 대상 분석"]
    C --> D{"동물 전신을 그릴 조건인가?"}
    D -->|예| E["동물 모델 · 몸과 얼굴의 기준점 생성"]
    D -->|아니요| F["윤곽 모델 · 색 영역의 경계 변형"]
    E --> G["Canvas · 색감, 크레용 획, 종이 결 적용"]
    F --> G
    G --> H["그림 표시 · 원본 비교 · PNG 저장"]
```

`subject.js`가 대상을 분석하고, `imagine.js`가 생성 경로를 고른다. `sketch.js`는 좌표를 생성하며, `crayon.js`는 기본 변환을 담당한다. 같은 사진을 다시 그릴 때는 대상 분석을 재사용한다. 각 단계는 브라우저 안에서 실행된다.

### 어떤 부분을 생성하나

1. [MediaPipe DeepLab v3](https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-DeepLab-V3)로 257×257 크기의 사진에서 주된 대상을 찾는다. 강아지·고양이·새나 크게 찍힌 사람을 확실히 알아보면 이 결과를 그대로 쓴다. 나머지는 사진의 투명도를 확인하고, 불투명한 사진이면 [U²-NetP](https://github.com/xuebinqin/U-2-Net)로 이름에 관계없이 눈에 띄는 영역을 찾는다. 두 모델이 같은 물체를 가리키면 이름은 DeepLab, 윤곽은 U²-NetP에서 가져온다. 윤곽 안쪽의 평균 확률이 80%보다 낮거나, 주인공이 화면의 1.6%보다 작거나, 산맥처럼 사진의 양옆에 모두 닿으면 전체 구도를 우선한다. 이때도 ‘주인공 윤곽’은 직접 고를 수 있다. 같은 사진을 다시 그릴 때는 인식 결과를 재사용한다. 주인공 옆에 다른 사람이나 동물이 함께 보이면 어느 쪽도 빠지지 않도록 사진 전체를 그린다.
2. **동물**은 사진에서 종류, 눈 사이 거리, 기울기, 너비, 무게중심 등을 추정한다. 이를 조건으로 첫 번째 신경망이 108개 점을 생성한다. 머리, 귀, 몸통, 발, 꼬리와 얼굴의 위치가 달라진다. 불확실한 부분은 사진의 색과 대략적인 비율로 보완한다.
3. **그 밖의 장면**은 색 영역의 둘레에서 32개 점을 골라 두 번째 신경망으로 각 점의 이동량을 생성한다. 큰 윤곽 최대 120개의 이동량을 공통 격자에 보간해 색의 경계와 작은 특징이 같이 움직이게 한다. 여기에 하찮음에 따른 비율 변형을 코드로 더한다. 50%까지는 귀여움 연구를 따라 긴 물건을 짧고 통통하게, 모서리를 둥글게 만들고 눈에 띄는 덩어리나 사람의 머리는 1.2배까지만 키운다. 50%를 넘으면 위를 크게, 아래를 작게 과장한다. 물건의 유형은 윤곽의 비율과 인식한 종류로 정한다. 탈것과 자전거, 의자는 아래를 거의 좁히지 않는다. 근거와 유형별 값은 [귀여움 적용 방안](docs/cuteness-plan.md)에 있다. 물건의 손잡이처럼 안쪽이 뚫린 부분을 보존한다. ‘웃는 얼굴’은 윤곽에서 충분히 떨어진 자리를 찾아 코드로 그린다.
4. 두 모델은 [플로 매칭](https://arxiv.org/abs/2210.02747)을 이용한다. 난수 시드에서 가우시안 잡음을 만들고, 모델이 예측한 최종 좌표 쪽으로 12단계에 걸쳐 이동한다. 생성한 점을 곡선으로 연결한 뒤 Canvas에서 색칠, 종이 결, 크레용의 거친 획과 표정을 더한다. 주위를 꾸미는 꽃과 별 등은 코드로 그린다.
5. **색감**은 밑그림이 나온 뒤에 적용한다. 사진에서 뽑은 색을 OKLCH 색 공간에서 밝은 쪽과 어두운 쪽으로 나눈 다음, 원래 색 위에 짧은 크레용 획을 엇갈리게 덧칠한다. 피부색에 가까운 부분은 변화 폭을 줄이고 종이색은 그대로 둔다. 흑백 사진의 금빛, 청록색, 보랏빛은 명암에 맞춰 고른 상상의 색이다. 덧칠용 난수를 밑그림과 분리해 색감을 바꿔도 같은 위치에 선을 긋는다.

이 모델은 크레용 밑그림에 특화돼 있다. 자유로운 문장으로 새 장면을 생성하는 기능은 없다. 동물은 실제로 보이지 않는 부위까지 상상해서 그리므로 자세와 무늬가 달라지고 여러 마리가 하나로 합쳐질 수 있다. 인식이 안 된 사진에서 동물을 수동 선택하면 사진 중앙을 주로 참고한다. 풍경과 사람의 경우 물체의 의미에 맞춰 새 포즈를 만들지는 않는다. 작은 얼굴, 손가락, 글씨 등은 생략되거나 왜곡될 수 있다. 얇은 물체나 복잡한 배경에서는 주인공이 잘리거나 다른 물체가 포함될 수 있다. 빠진 부분이 있으면 ‘사진 전체’를 선택한다.

## 실행 위치와 비용

- 사진과 모델은 브라우저 안에서만 처리한다. 외부 API 키, 사진 업로드, 모델 추가 다운로드가 없다. HTML의 `connect-src 'none'`으로 네트워크 연결을 차단했다. 새로고침하면 작업이 사라진다.
- [Web Worker](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers)에서 인식과 생성 각각 [WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API)를 먼저 시도한다. 사용할 수 없거나 실행이 실패하면 CPU로 같은 모델을 실행한다. ‘그림 설정’에서 실제 사용한 방식을 확인할 수 있다. 인식이 실패하면 사진 전체를 그린다. 생성에 실패하거나 워커 및 OffscreenCanvas가 없거나 워커가 새 사진에서 24초, 재생성에서 12초 안에 응답하지 않으면 기본 변환기로 전환한다.
- 로컬 파일을 열면 서버 추론료와 외부 API 비용이 없다. 정적 호스팅으로 공개할 경우 파일 전송량, 호스팅, 도메인 요금은 별도다. 홈페이지는 Codex 없이도 동작한다. 스킬을 에이전트에서 실행할 때는 해당 서비스의 요금과 데이터 처리 조건이 적용될 수 있다.

## 스킬과 개발 환경

- `little-crayon.zip`의 `little-crayon` 폴더를 프로젝트의 `.agents/skills/`에 넣고 Codex에서 프로젝트를 다시 연다. 예를 들어 `$little-crayon으로 이 강아지를 크레용 낙서 두 장으로 그려 줘.`라고 요청한다.
- 홈페이지와 스킬은 `.agents/skills/little-crayon/assets/`를 공유한다. 화면은 `src/`에서 수정한다. Node.js와 시스템 `zip`이 있으면 `rtk proxy node build.mjs`로 HTML과 ZIP을 만든다. 홈페이지는 스킬 ZIP에서 모델 세 파일을 읽으므로 가중치가 중복되지 않는다.
- Playwright와 Chromium이 설치된 환경에서 `rtk proxy pnpm render art/photos/dog.jpg puppy.png imagine 45 on 912 dog`로 변환한다. 선택 인수는 모드, 세밀함, 장식, 시드, 대상, 하찮음 순서다. 기본값은 `auto 45 on 739 auto 50`이다. 하찮음은 `auto`와 `imagine`에서만 지정한다. 강도를 비교하려면 `rtk proxy pnpm render art/photos/dog.jpg puppy-100.png imagine 45 on 912 dog 100`처럼 파일명과 마지막 숫자만 바꾼다. `rtk proxy pnpm render art/photos/cake.jpg cake.png imagine 45 on 739 smile`은 주인공에 표정을 더한다. `object`는 윤곽을 그리며 `scene`은 전체 구도를 그린다. 주인공을 못 찾으면 `scene`으로 전환하고 실제 적용한 결과를 명령줄에 표시한다. 기존 파일은 덮어쓰지 않는다. 상세 옵션은 스킬의 `SKILL.md`에 있다.
- 모든 모드에서 명령 끝에 `--color 0`부터 `--color 100`까지 정수로 색감을 지정한다. 생략하면 60이다. 예를 들어 `rtk proxy pnpm render art/photos/cake.jpg cake-85.png imagine 45 on 739 smile 90 --color 85`는 하찮음 90에 색감 85를 적용한다. 다른 옵션 없이 `rtk proxy pnpm render art/photos/lake.jpg lake.png --color 0`으로 기존 색을 쓸 수도 있다.
- `rtk proxy pnpm test`는 Chromium, Firefox, WebKit에서 사진 입력, 그림 밀기, 원본·하찮음 비교와 적용, 색감 조절, 대상 변경, 재생성, 저장, ZIP 다운로드, 모델 실패, 반응형 화면과 외부 요청 유무를 검사한다. Chromium과 Firefox는 오프라인 모드를 사용한다. WebKit은 오프라인 모드에서 로컬 파일까지 차단하므로 HTTP와 HTTPS를 가로채 차단한다. 외부 요청을 시도하면 테스트가 실패한다.
- `rtk proxy pnpm test:subject`는 모델이나 브라우저 없이 손으로 만든 마스크로 주인공 판정 규칙을 검사한다. 이 검사도 `rtk proxy pnpm test`에 포함되어 있다.
- `rtk proxy pnpm test:caricature`는 동물이 아닌 그림이 하찮음 단계마다 달라지는지, 50%에서 특징이 지나치게 커지지 않는지, 그림이 접히지 않는지 검사한다. 물건의 유형과 모서리 둥글리기도 확인한다. 이 검사도 `rtk proxy pnpm test`에 포함되어 있다.
- `rtk proxy pnpm test:silliness`는 렌더링을 거치지 않고 양자화한 모델에 다섯 강도를 넣어 좌표와 붓 설정을 비교한다. 이 검사도 `rtk proxy pnpm test`에 포함되어 있다.
- `rtk proxy pnpm test:webgpu`는 하드웨어 WebGPU가 있는 Chromium에서 실행한다. 생성 좌표와 인식 결과를 CPU와 비교하고 시드와 조건에 따른 좌표 변화, GPU 실패 시 복구, 빠른 사진 교체와 인식 결과 재사용을 검사한다.

## Hugging Face 배포

`huggingface/model.md`와 `huggingface/space.md`는 모델과 [정적 HTML Space](https://huggingface.co/docs/hub/spaces-sdks-static)의 설명 문서다. 배포 과정에서 계정 이름을 넣어 두 페이지를 연결한다. [Space의 models 항목](https://huggingface.co/docs/hub/spaces-overview#linking-models-and-datasets-on-the-hub)과 데모 하단 ‘모델 보기’에도 같은 모델을 연결한다. 데모는 페이지를 열 때 모든 가중치를 함께 받는다.

1. 소스를 변경했다면 `rtk proxy pnpm build`로 홈페이지와 ZIP을 다시 만든다.
2. `rtk proxy python3 tools/hub_release.py --prepare ./hub-preview --owner my-account`로 새 폴더에 배포 파일을 만든다. `my-account`에는 미리 볼 계정 이름을 넣는다. 이 단계는 오프라인에서 실행할 수 있다.
3. `rtk proxy node tests/hub.cjs ./hub-preview`로 별도 도메인의 프레임 안에서 사진 선택, 변환, PNG와 ZIP 다운로드, 모델 링크를 확인한다.
4. 새 저장소 두 개를 공개할 때만 `rtk proxy uv run --no-project --with huggingface_hub python tools/hub_release.py --publish`를 실행한다. [Hugging Face 쓰기 권한](https://huggingface.co/docs/hub/security-tokens)이 있는 로그인 계정의 개인 공간에 동명의 모델과 Space를 만든다. 이름은 기본 `little-crayon`이며 `--name`으로 바꿀 수 있다. 어느 한쪽이라도 이미 존재하면 업로드 전에 멈춘다. 인증 정보는 배포 파일에 넣지 않는다.

## 모델 학습과 출처

### 생성 모델 학습

```mermaid
flowchart TD
    A["종류·자세 또는 윤곽과 난수 고정"] --> B["하찮음만 다른 합성 밑그림 한 쌍 생성"]
    B --> C["두 밑그림에 같은 가우시안 잡음과 시간 적용"]
    C --> D["각 밑그림의 최종 좌표와 붓 설정 예측"]
    D --> E["정답과의 오차 및 두 예측의 변화량 오차로 학습"]
    E --> F["동물 모델과 윤곽 모델을 int8로 양자화해 sketch.bin에 저장"]
```

짝을 이루는 두 예제는 같은 잡음과 시간에서 시작한다. 학습 손실은 각 예측이 목표에 가까운지와 하찮음을 바꿨을 때 두 예측이 목표만큼 달라지는지를 함께 반영한다. 브라우저에서도 시드를 고정하면 같은 잡음에서 시작하므로, 하찮음에 따른 변화를 비교할 수 있다.

꼬마손용 `sketch.bin`은 동물과 윤곽 생성기를 합쳐 322,588바이트다. KCF2에서는 두 신경망에 각각 하찮음을 나타내는 입력 4개를 추가했다. 동물은 16개 조건에서 좌표 216개와 붓 설정 4개를 예측한다. 일반 그림은 72개 조건에서 좌표 이동량 64개와 붓 설정 4개를 예측한다. 붓 설정은 선 굵기, 색칠 폭, 표정 크기, 단순화 정도다. 가중치는 출력 채널별 int8로 저장하고 추론은 float32로 수행한다. 배포할 때는 `sketch.js`와 `sketch.bin`의 버전을 맞춘다.

`tools/sketches.py`와 `tools/train_sketch.py`에서 종류, 자세, 윤곽과 난수를 공유하는 합성 밑그림을 모델당 98,304쌍 생성했다. 한 쌍 안에서는 하찮음만 달라진다. 매 스텝마다 256쌍을 뽑아 두 그림의 좌표와 붓 설정을 예측하고, 강도에 따른 변화량도 함께 학습했다. 두 모델 모두 10,000스텝 학습했다. 사용자 사진, 예시 사진, 외부 학습 데이터는 사용하지 않았다.

검증에는 학습 코드와 별도로 만든 동물 조건 72개와 임의의 닫힌 윤곽 72개를 사용했다. 시드를 27001로 고정하고 하찮음 0, 25, 50, 75, 100을 순서대로 입력했다. 배포한 모델의 동물 머리 너비를 몸통 너비로 나눈 값의 평균은 0.93에서 2.32로, 윤곽 이동량의 제곱평균제곱근은 평균 0.033에서 0.167로 커졌다. 이 검사는 도형의 변화 방향을 측정한다. 실제 그림에서 하찮음을 얼마나 느끼는지는 사진과 보는 사람에 따라 달라진다.

학습은 홈페이지 실행이나 일반 빌드에 필요하지 않다. Apple Silicon에서 Python 3.12, mlx 0.32.5, numpy 2.5.5 환경을 준비한 뒤 `rtk proxy python3 tools/train_sketch.py sketch-new.bin`을 실행하면 별도 파일로 학습한다. `rtk proxy pnpm test:silliness sketch-new.bin`으로 생성 좌표를 검토한 후 `.agents/skills/little-crayon/assets/sketch.bin`에 반영하고 다시 빌드한다. 색칠 엔진의 입력과 출력 형태를 바꾸면 학습 코드와 실행기를 함께 맞춘다.

[Google에서 배포한 원본 모델](https://storage.googleapis.com/mediapipe-models/image_segmenter/deeplab_v3/float32/1/deeplab_v3.tflite)의 가중치를 출력 채널별로 int8로 양자화했다. 편향과 스케일은 float32로 보존한다. 변환한 모델은 753,596바이트다. 출처, 수정 내역과 Apache 2.0 라이선스는 스킬의 `assets/MODEL.txt`, `assets/Apache-2.0.txt` 및 홈페이지의 ‘사진·글꼴·AI 모델 출처’에 있다.

[U²-NetP 배포 파일](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx)에서 원래 해상도의 side1 출력을 사용한다. 계수에 세제곱근을 취한 뒤 채널별로 int8로 양자화했다. 추론할 때는 세제곱과 스케일로 복원한다. 이 모델은 1,156,064바이트이며 WebGPU에서는 256×256, CPU에서는 160×160 크기로 실행한다. CPU에서 무언가 보이지만 확실하지 않으면 224×224로 한 번 더 확인한다. 첫 실행이 4초를 넘긴 기기에서는 생략한다. Python 3.12, onnx 1.24와 numpy 2.5.5 환경에서 `rtk proxy python3 tools/pack_saliency.py u2netp.onnx saliency-copy.bin`으로 재현한다. 원본 해시와 수정 내용은 `assets/SALIENCY.txt`에 있다.

주인공 판정 기준은 [DUTS-TE](https://saliencydetection.net/duts/) 사진 240장으로 정하고 겹치지 않는 240장으로 확인했다. 사람이 주인공인 사진을 뺀 197장에서 자동으로 분리한 윤곽이 정답과 절반 이상 겹친(IoU 0.5 이상) 사진은 WebGPU 해상도에서 119장에서 138장으로, CPU 해상도에서 95장에서 130장으로 늘었다. 엉뚱한 곳을 분리한 사진도 각각 19장에서 25장, 14장에서 27장으로 늘었다. 이 사진들은 평가에만 사용했으며 저장소에 포함하지 않는다.

일반 빌드에는 이미 포함된 모델을 사용한다. 모델 파일을 재현하려면 Python 3.12에 ai-edge-litert 2.5.0, numpy, flatbuffers를 설치한 환경에서 `rtk proxy python3 tools/pack_model.py deeplab_v3.tflite copy.bin`을 실행한다. 도구는 원본의 SHA-256을 확인한 뒤 변환한다.

예시 사진은 Pexels에 공개된 [강아지 · Karen F](https://www.pexels.com/photo/close-up-of-a-dog-12778035/), [고양이 · Yavuz Eren Güngör](https://www.pexels.com/photo/charming-orange-kitten-portrait-outdoors-34147117/), [아기 오리 · Pixabay](https://www.pexels.com/photo/yellow-and-brown-duckling-on-green-grass-432989/), [집 · Trygve Finkelsen](https://www.pexels.com/photo/red-barn-house-2893177/), [케이크 · René Roa](https://www.pexels.com/photo/strawberry-on-pink-cake-on-plate-18160775/), [인물 · Anna Shvets](https://www.pexels.com/photo/a-woman-in-yellow-sweater-smiling-5325837/), [카메라 · Fortal Fototeca](https://www.pexels.com/photo/close-up-shot-of-a-film-camera-12447600/), [호수 · Francesco Ungaro](https://www.pexels.com/photo/lake-surrounded-by-trees-and-mountains-1525057/)다. 변환 결과는 페이지에서 매번 계산한다.

[Gaegu Bold](https://github.com/google/fonts/tree/main/ofl/gaegu)와 [Jua](https://github.com/google/fonts/tree/main/ofl/jua)는 페이지에 쓰인 글자만 WOFF2로 묶었다. 글꼴 라이선스는 `art/fonts/`와 홈페이지에 포함되어 있다.
