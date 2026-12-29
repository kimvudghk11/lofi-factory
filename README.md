# lofi-factory

한국어로 느낌을 적으면 로파이 플레이리스트가 되는 제작 스튜디오입니다. 곡 만들기, 듣고 고르기, 1시간 영상과 쇼츠, 유튜브 예약 공개까지 내 PC에서 이어집니다.

**유튜브 채널 [Woof Groove](https://www.youtube.com/@WoofGrooveOfficial)를 실제로 이 앱으로 운영합니다.**

![느낌을 적고, 제목을 고르고, 곡을 듣고, 올리기까지 이어지는 화면](docs/demo.webp)

## 왜 만들었나

1시간짜리 플레이리스트 하나를 올리려면 20곡 넘게 만들어 듣고 고르고, 순서를 정하고, 영상과 표지와 쇼츠를 만들고, 제목과 설명을 써야 합니다. 반복되는 일은 앱이 맡고, **무엇이 좋은지 고르는 일과 공개하는 결정은 사람에게 남겼습니다.**

## 화면

| 느낌을 적으면 제목과 소리 방향을 추천 | 음악 앱처럼 듣고 고르기 |
|---|---|
| ![제목 추천 화면](docs/titles.webp) | ![듣고 고르기 화면](docs/pick.webp) |
| **영상, 쇼츠, 올릴 글을 한곳에** | **만드는 중인 플리와 채널 반응** |
| ![올리기 화면](docs/publish.webp) | ![피드 화면](docs/feed.webp) |

## 구조

```mermaid
flowchart LR
  UI["웹 화면<br/>vanilla JS"] --> API["로컬 서버<br/>Node 24 · TypeScript"]
  API --> Idea["Claude Code<br/>느낌 → 제목, 영어 프롬프트"]
  API --> Q{"작업 큐"}
  Q -->|"곡 · GPU"| Ace["ACE-Step 1.5<br/>음악 생성"]
  Q -->|"영상 · CPU"| FF["ffmpeg<br/>믹싱, 영상, 쇼츠"]
  Ace --> Check["소리 분석<br/>음량, 무음, 끊김"]
  Check --> Data[("로컬 파일")]
  FF --> Data
  Data --> YT["YouTube Data API<br/>예약 공개, 조회수, 댓글"]
  YT -->|"요즘 인기 있는 제목"| Idea
```

서버와 화면에는 프레임워크를 쓰지 않았습니다. 실행에 필요한 npm 패키지는 `ffmpeg-static` 하나입니다.

## 만들면서 푼 문제

- **곡과 영상이 서로 기다렸다.** 처음에는 모든 작업이 한 줄이라, 영상 하나를 만들려면 남은 곡이 다 끝나야 했습니다. 곡은 GPU, 영상은 CPU를 쓰므로 줄을 둘로 나눠 동시에 돌립니다. 같은 종류는 메모리 때문에 하나씩만 합니다. ([server.ts](src/server.ts))
- **게임하려고 엔진을 끄면 대기 목록이 사라졌다.** 엔진이 꺼진 것을 실패와 구분해서, 남은 곡은 기다리게 두고 다시 켜면 이어서 만듭니다. ([server.ts](src/server.ts))
- **만든 곡을 전부 끝까지 확인하기 어렵다.** 초마다 음량을 재서 비었거나 끊긴 곡을 먼저 알려 주고, 곡 끝의 무음은 영상에서 잘라 냅니다. 좋은 곡인지는 판단하지 않습니다. ([quality.ts](src/domain/quality.ts))
- **멈춘 그림은 쇼츠 피드에서 쉽게 넘겨진다.** 곡에서 가장 힘 있는 30초를 고르고, 저음에서 실제 박자를 찾아 그림을 박자에 맞춰 움직입니다. ([highlight.ts](src/domain/highlight.ts), [ffmpeg-args.ts](src/domain/ffmpeg-args.ts))
- **업로드가 끊기거나 두 번 올라갈 수 있다.** 유튜브가 받은 위치를 물어 이어서 올리고, 올린 플리는 기록해 다시 올리지 않습니다. 시간을 정하지 않으면 언제나 비공개입니다. ([youtube.ts](src/youtube.ts))
- **플레이리스트가 서로 비슷해진다.** 유튜브에서 요즘 잘되는 플리를 사흘마다 모아 참고하되, 최근 만든 플리와 장르, 악기, 빠르기가 겹치지 않게 합니다. ([trends.ts](src/trends.ts), [ideas.ts](src/ideas.ts))

## AI를 쓴 곳

- **음악**은 ACE-Step으로, **캐릭터 그림**은 이미지 생성 AI로 만들고 직접 골랐습니다. 유튜브에도 AI 사용을 표시합니다.
- **코드**는 Claude Code와 함께 작성했습니다. 무엇을 만들지와 화면의 방향은 직접 써 보면서 정하고 고쳤습니다.

## 실행

Node 24 이상이 필요합니다. ffmpeg는 설치할 때 함께 받습니다.

```
npm install
npm start
```

브라우저에서 http://127.0.0.1:4321 을 엽니다. 음원과 작업 내용은 `data/`에 저장되고 저장소에는 올라가지 않습니다. 포트는 `PORT`, 저장 위치는 `LOFI_DATA` 환경변수로 바꿉니다.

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
