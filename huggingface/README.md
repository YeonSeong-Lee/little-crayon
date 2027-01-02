# 꼬마손 배포 파일

압축을 푼 뒤 `index.html`을 열면 인터넷 없이도 데모를 쓸 수 있습니다. 강아지 예시에서 **표정 스티커**를 눌러 네 가지 자세를 확인하세요. `little-crayon.zip` 안에는 KCF3 가중치, 두 인식 모델, 브라우저용 실행 코드와 스킬이 들어 있습니다.

## 게시 전 확인

Python 3에서 아래 명령을 실행하면 `hub-preview/model`과 `hub-preview/space`에 게시할 파일을 준비합니다. `my-account`는 Hugging Face 계정 이름으로 바꿔 주세요. 이 단계에는 로그인이 필요 없습니다. 미리보기 폴더는 새 경로여야 합니다.

```sh
python3 tools/hub_release.py --prepare hub-preview --owner my-account
```

- 모델 문서 상단에 데모 링크와 오프라인 HTML 다운로드 링크가 있습니다.
- 정적 Space의 설명과 데모 하단에 모델 링크가 있습니다.
- `model/SHA256SUMS`에는 세 가중치 파일의 체크섬이 있습니다.

## 새 모델과 데모 공개

[Hugging Face 계정](https://huggingface.co/settings/tokens)에서 모델과 Space를 생성하고 파일을 쓸 수 있는 권한이 필요합니다. Hugging Face에 로그인한 환경에서 압축을 푼 폴더를 기준으로 실행합니다. 아래 명령에는 [uv](https://docs.astral.sh/uv/)가 필요합니다.

```sh
uv run --no-project --with huggingface_hub python tools/hub_release.py --publish
```

이 명령은 로그인한 개인 계정에 `little-crayon`이라는 이름으로 공개 모델 저장소와 공개 [정적 HTML Space](https://huggingface.co/docs/hub/spaces-sdks-static)를 생성합니다. 기존 저장소가 있으면 업로드 전에 중지합니다. 다른 이름으로 새로 만들려면 `--name` 옵션을 사용합니다. 토큰은 배포 파일이나 명령줄에 직접 넣지 마세요.
