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
flowchart TB
  UI["웹 화면<br/>React · Vite"] --> API["로컬 서버<br/>Node 24 · TypeScript"]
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

| 폴더 | 하는 일 |
|---|---|
| [client/src/pages](client/src/pages) | 화면마다 파일 하나 |
| [client/src/components](client/src/components), [modals](client/src/modals) | 여러 화면이 함께 쓰는 조각과 창 |
| [client/src/state](client/src/state) | 재생, 작업, 새 플리처럼 화면을 옮겨도 남는 상태 |
| [client/src/lib](client/src/lib) | 주소, 상태 구분, 정렬, 표지 그리기 |
| [src](src) | 서버, 작업 큐, 음악 엔진과 유튜브 연결 |
| [src/domain](src/domain) | 파일이나 네트워크를 쓰지 않는 규칙. 타입은 화면과 서버가 함께 씁니다 |

내 PC에서만 여는 앱이라 검색 노출이나 서버 렌더링이 필요 없고, 곡과 영상을 오래 만드는 서버가 이미 따로 있어서 Next.js 대신 React와 Vite를 골랐습니다. 서버는 Node 기본 기능으로 만들었습니다.

## 만들면서 푼 문제

- **화면이 한 파일에 몰렸다.** 처음에는 빨리 써 보려고 바닐라 JS로 만들었는데, 기능이 늘면서 고칠 곳을 찾기 어려워졌습니다. React와 TypeScript로 옮기며 화면, 상태, 규칙을 나눴고, 옛 화면과 새 화면을 PC와 휴대폰 크기로 찍어 비교하며 똑같이 나오는지 확인했습니다. ([client/src](client/src))
- **곡과 영상이 서로 기다렸다.** 처음에는 모든 작업이 한 줄이라, 영상 하나를 만들려면 남은 곡이 다 끝나야 했습니다. 곡은 GPU, 영상은 CPU, 업로드는 네트워크를 쓰므로 줄을 셋으로 나눠 동시에 돌립니다. 같은 종류는 메모리 때문에 하나씩만 합니다. ([server.ts](src/server.ts))
- **게임하려고 엔진을 끄면 대기 목록이 사라졌다.** 엔진이 꺼진 것을 실패와 구분해서, 남은 곡은 기다리게 두고 다시 켜면 이어서 만듭니다. ([server.ts](src/server.ts))
- **만든 곡을 전부 끝까지 확인하기 어렵다.** 초마다 음량을 재서 비었거나 끊긴 곡을 먼저 알려 주고, 곡 끝의 무음은 영상에서 잘라 냅니다. 좋은 곡인지는 판단하지 않습니다. ([quality.ts](src/domain/quality.ts))
- **쇼츠는 첫 순간이 약하면 바로 넘겨진다.** 초마다 음량을 재서 곡에서 가장 힘 있는 30초를 고르고, 쇼츠마다 다른 장면을 따로 그려 넣습니다. ([highlight.ts](src/domain/highlight.ts), [ffmpeg-args.ts](src/domain/ffmpeg-args.ts))
- **업로드가 끊기거나 두 번 올라갈 수 있다.** 유튜브가 받은 위치를 물어 이어서 올리고, 올리자마자 번호를 적어 다시 올리지 않습니다. 긴 영상이 먼저 올라가야 쇼츠 설명에 주소를 넣을 수 있어서 순서대로 올리고, 앞이 실패하면 뒤도 멈춥니다. 시간을 정하지 않으면 언제나 비공개입니다. ([youtube.ts](src/youtube.ts), [server.ts](src/server.ts))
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

### 윈도우 앱

```
npm run app
```

`lofi-factory.exe`와 바탕 화면 바로 가기를 만듭니다. 서버를 알아서 켜고 전용 창으로 엽니다. 창을 닫아도 트레이에 남아 곡을 계속 만들고, 트레이 아이콘의 "끄기"로 끝냅니다. 이 폴더와 Node를 그대로 쓰므로 exe만 따로 옮기면 켜지지 않습니다.

화면을 고칠 때는 `npm start`를 켜 둔 채 다른 창에서 `npm run dev`를 실행하고 http://127.0.0.1:5173 을 엽니다. 고친 내용이 바로 보입니다.

## 음악 엔진

- **ACE-Step 1.5**: [공식 저장소](https://github.com/ACE-Step/ACE-Step-1.5) 안내대로 `engines/ACE-Step-1.5`에 설치하고 `npm run engine`이나 화면 왼쪽 아래 단추로 켭니다. 게임할 때는 같은 단추로 끕니다. 남은 곡은 다시 켜면 이어서 만들지만, 앱이나 PC를 끄면 목록이 사라집니다. VRAM 8GB 미만이면 모델을 INT8로 줄여 올리고, 윈도우에서는 메모리가 바닥나기 전에 엔진이 스스로 꺼집니다. `127.0.0.1:8001`로 연결합니다.
- **Stable Audio**: 환경변수 `STABILITY_API_KEY`를 설정합니다. 곡마다 요금이 듭니다.
- 직접 만든 음원은 파일로 넣습니다.

## 유튜브 연결 (선택)

연결하면 앱에서 조회수와 댓글을 1분마다 보고, **올리기** 화면에서 긴 영상과 쇼츠를 바로 올리거나 예약할 수 있습니다.

1. Google Cloud에서 YouTube Data API v3와 YouTube Analytics API를 켜고 **데스크톱 앱** OAuth 클라이언트를 만듭니다.
2. 받은 JSON을 홈 폴더의 `.zzenddo/youtube-client.json`에 둡니다. 키와 로그인 정보는 저장소 밖에만 있으니 커밋하지 마세요.
3. **내 채널**에서 **유튜브 연결하기**를 눌러 로그인합니다. OAuth 앱이 테스트 상태면 7일마다 다시 연결해야 합니다.

공개 시간은 이미 예약한 영상을 피해 먼저 채워 줍니다. 시간을 지우면 **비공개**로만 올립니다. AI 사용 표시는 항상 켭니다.

## 확인

```
npm test
npm run typecheck
npm run format:check
```

깃허브에 올릴 때마다 같은 검사와 빌드가 [자동으로](.github/workflows/check.yml) 돕니다.

생성한 음악의 사용 권리와 AI 사용 표시는 각 서비스 약관과 공개할 플랫폼의 정책을 확인하세요.
