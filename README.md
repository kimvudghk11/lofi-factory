# lofi-factory

내 PC에서 도는 로파이·재즈 플레이리스트 제작 스튜디오입니다. 곡을 만들거나 넣고, 듣고 고르면 1~3시간 영상과 쇼츠 3개로 묶어 줍니다.

## 실행

Node 24 이상이 필요합니다. ffmpeg는 설치할 때 함께 받습니다.

```
npm install
npm start
```

브라우저에서 http://127.0.0.1:4321 을 엽니다. 음원과 작업 내용은 `data/`에 저장됩니다.

## 음악 엔진

- **ACE-Step 1.5**: [공식 저장소](https://github.com/ACE-Step/ACE-Step-1.5) 안내대로 `engines/ACE-Step-1.5`에 설치하고 `npm run engine`으로 켭니다. VRAM 8GB 미만이면 모델을 INT8로 줄여 올리고, 윈도우에서는 메모리가 바닥나기 전에 엔진이 스스로 꺼집니다. `127.0.0.1:8001`로 연결합니다.
- **Stable Audio**: 환경변수 `STABILITY_API_KEY`를 설정합니다. 곡마다 요금이 듭니다.
- 직접 만든 음원은 파일로 넣습니다.

## 확인

```
npm test
npm run typecheck
```

생성한 음악의 사용 권리와 AI 사용 표시는 각 서비스 약관과 공개할 플랫폼의 정책을 확인하세요.
