# lofi-factory

![platform nine. 표지에 쓰는 바셋하운드 Boom](web/art/full-platform.webp)

내 PC에서 도는 로파이·재즈 플레이리스트 제작 스튜디오입니다. 한국어로 느낌을 적으면 곡을 만들고, 듣고 고른 곡을 1~3시간 영상과 쇼츠 3개로 묶어 유튜브에 올릴 준비까지 해 줍니다.

유튜브 채널 [Woof Groove](https://www.youtube.com/@WoofGrooveOfficial)를 이걸로 만듭니다.

## 실행

Node 24 이상이 필요합니다. ffmpeg는 설치할 때 함께 받습니다.

```
npm install
npm start
```

브라우저에서 http://127.0.0.1:4321 을 엽니다. 음원과 작업 내용은 `data/`에 저장되고 저장소에는 올라가지 않습니다. 포트는 `PORT`, 저장 위치는 `LOFI_DATA` 환경변수로 바꿉니다.

## 흐름

1. **만들기**: 느낌을 한국어로 적으면 제목 5개와 소리 방향을 추천받습니다. 유튜브를 연결해 두면 요즘 인기 있는 로파이 플리를 참고하고, 최근에 만든 플리와 겹치는 스타일은 피합니다. 이 PC에 로그인된 [Claude Code](https://code.claude.com/docs)를 부르므로 그 사용량을 씁니다.
2. **듣고 고르기**: 좋아요와 별로예요로 곡을 고릅니다. 맛보기를 켜면 곡마다 30초씩만 들려줍니다.
3. **순서**: 끌어서 옮기거나 빠르기가 이어지게 정렬합니다.
4. **올리기**: 표지를 고르고 영상을 만든 뒤, 제목, 설명, 태그, 댓글을 한 줄씩 복사합니다. 쇼츠는 세 개의 그림이 서로 다르고 박자에 맞춰 움직입니다.

곡은 그래픽카드로, 영상은 CPU로 만들어서 둘을 동시에 진행합니다. 같은 종류끼리는 한 번에 하나씩 하고, 진행률은 왼쪽 플리 목록에 나옵니다.

플리는 작업 중, 유튜브에 올림, 보관함, 준비 중으로 나뉩니다. 당장 안 쓸 플리는 보관함에 넣었다가 언제든 꺼냅니다.

## 음악 엔진

- **ACE-Step 1.5**: [공식 저장소](https://github.com/ACE-Step/ACE-Step-1.5) 안내대로 `engines/ACE-Step-1.5`에 설치하고 `npm run engine`이나 화면 왼쪽 아래 단추로 켭니다. 게임할 때는 같은 단추로 끕니다. 남은 곡은 다시 켜면 이어서 만들지만, 앱이나 PC를 끄면 목록이 사라집니다. VRAM 8GB 미만이면 모델을 INT8로 줄여 올리고, 윈도우에서는 메모리가 바닥나기 전에 엔진이 스스로 꺼집니다. `127.0.0.1:8001`로 연결합니다.
- **Stable Audio**: 환경변수 `STABILITY_API_KEY`를 설정합니다. 곡마다 요금이 듭니다.
- 직접 만든 음원은 파일로 넣습니다.

## 유튜브 연결 (선택)

연결하면 앱에서 조회수와 댓글을 1분마다 보고, 명령으로 영상을 올릴 수 있습니다.

1. Google Cloud에서 YouTube Data API v3와 YouTube Analytics API를 켜고 **데스크톱 앱** OAuth 클라이언트를 만듭니다.
2. 받은 JSON을 홈 폴더의 `.zzenddo/youtube-client.json`에 둡니다. 키와 로그인 정보는 저장소 밖에만 있으니 커밋하지 마세요.
3. 로그인합니다. 앱이 테스트 상태면 7일마다 다시 로그인해야 합니다.

```
node scripts/youtube.mjs login
node scripts/youtube.mjs status
node scripts/youtube.mjs upload <플리 id>
node scripts/youtube.mjs upload <플리 id> "2027-01-03 22:00"
```

시간을 적지 않으면 **비공개**로 올립니다. 시간을 적으면 한국 시간 그때 공개되게 예약합니다. AI 사용 표시는 항상 켭니다.

## 확인

```
npm test
npm run typecheck
```

생성한 음악의 사용 권리와 AI 사용 표시는 각 서비스 약관과 공개할 플랫폼의 정책을 확인하세요.
