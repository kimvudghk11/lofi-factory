import { useRef, useState } from 'react';
import type { Idea, ProjectView } from '../../../src/domain/types.ts';
import { Btn, Press } from '../components/Button.tsx';
import { ChatLog, EnglishPrompt, PromptBox, Reply, Said } from '../components/Chat.tsx';
import { Icon } from '../components/Icon.tsx';
import { api } from '../lib/api.ts';
import { coverFile, drawDesigns, markUsed } from '../lib/cover.ts';
import { pathTo } from '../lib/route.ts';
import { clearDraft, draft, think } from '../state/draft.ts';
import { FIRST_SONGS, moodOf, usedScenes } from '../lib/playlists.ts';
import { generate, refresh, studio } from '../state/studio.ts';
import { attempt } from '../state/ui.ts';

const EXAMPLES = [
  '비 그친 저녁, 창문 열고 커피 마시는 느낌',
  '일하기 싫은 월요일에 고개 까딱이게',
  '눈 오는 밤 따뜻한 방에서 책 읽는 느낌',
];
const COLORS = ['#ffd35c', '#9cc3f2', '#ff9f93', '#c8b6f7', '#8fd0b5'],
  CAST = ['basset', 'shiba', 'terrier'];

/** 고른 제목으로 플리를 만들고, 표지를 그리고, 첫 곡들을 주문한다. */
async function start(idea: Idea) {
  const { title, feeling, look, minutes } = draft.get();
  if (!title.trim()) throw new Error('제목을 골라 주세요');
  const p = await api<ProjectView>('POST', 'projects', {
    title,
    line: idea.line,
    feeling,
    understood: idea.understood,
    direction: idea.direction,
    pitch: idea.pitch,
    hooks: idea.hooks,
    look,
    art: idea.art,
    targetMinutes: minutes,
  });
  clearDraft();
  // 표지는 새 플리마다 저절로 다르게 만든다. 실패해도 플리는 그대로 쓴다.
  await attempt(async () => {
    const [design] = drawDesigns(1, p.title, moodOf(p), usedScenes(studio.get().state?.projects ?? [], p.id));
    await api('POST', `projects/${p.id}/cover?scene=${design.scene}`, await coverFile(design, p.title));
    markUsed(design);
  });
  location.hash = pathTo(p.id, 'make');
  void attempt(async () => {
    await generate(p.id, FIRST_SONGS);
    await refresh();
  });
}

/** 썸네일은 여기 적은 분위기와 소리를 함께 보고 정한다. 비워도 된다. */
function Look() {
  const look = draft.use((s) => s.look);
  return (
    <label className="look">
      <span>썸네일 분위기</span>
      <input
        maxLength={200}
        placeholder="예: 비 갠 밤 골목, 조금 쓸쓸하지만 웃기게 (비워도 돼요)"
        value={look}
        onChange={(e) => draft.set({ look: e.target.value })}
      />
    </label>
  );
}
function Blank() {
  const minutes = draft.use((s) => s.minutes),
    [text, setText] = useState(draft.get().feeling),
    box = useRef<HTMLDivElement>(null);
  const length = (
    <select
      className="tool"
      aria-label="길이"
      value={minutes}
      onChange={(e) => draft.set({ minutes: +e.target.value })}
    >
      {[60, 90, 120, 180].map((m) => (
        <option key={m} value={m}>
          {Math.floor(m / 60)}시간{m % 60 ? ` ${m % 60}분` : ''}
        </option>
      ))}
    </select>
  );
  return (
    <div className="blank" ref={box}>
      <img className="hero-dog" src="art/basset-sit.png" alt="헤드폰을 쓰고 앉은 바셋하운드" />
      <h1>오늘은 어떤 플리 만들까요?</h1>
      <PromptBox
        large
        placeholder="떠오르는 느낌을 그대로 적어 주세요"
        value={text}
        onChange={setText}
        onSend={think}
        tools={length}
      />
      <Look />
      <div className="ex">
        {EXAMPLES.map((x) => (
          <button
            key={x}
            type="button"
            onClick={() => {
              setText(x);
              box.current?.querySelector('textarea')?.focus();
            }}
          >
            {x}
          </button>
        ))}
      </div>
    </div>
  );
}

function Titles({ idea }: { idea: Idea }) {
  const title = draft.use((s) => s.title),
    feeling = draft.use((s) => s.feeling);
  return (
    <>
      <header>
        <h2>제목을 골라 주세요</h2>
      </header>
      <div className="covers5">
        {idea.titles.map((t, i) => (
          <button
            key={t}
            type="button"
            style={{ background: COLORS[i] }}
            aria-pressed={title === t}
            onClick={() => draft.set({ title: t })}
          >
            <img src={`art/${CAST[i % 3]}.png`} alt="" />
            <b>{t}</b>
          </button>
        ))}
        <Press className="again" run={() => think(feeling)}>
          <Icon name="plus" />
          다른 제목 5개
        </Press>
      </div>
      <footer>
        <div className="own">
          <input
            maxLength={60}
            placeholder="직접 쓰기"
            aria-label="제목 직접 쓰기"
            value={idea.titles.includes(title) ? '' : title}
            onChange={(e) => draft.set({ title: e.target.value })}
          />
        </div>
        <Btn className="go" run={() => start(idea)}>
          이 제목으로 곡 만들기
        </Btn>
      </footer>
    </>
  );
}

function Studio() {
  const { feeling, idea, busy } = draft.use((s) => s),
    [text, setText] = useState(feeling);
  return (
    <div className="studio">
      <section className="chat" aria-label="대화">
        <ChatLog turns={idea ? 2 : 1}>
          <Said>{feeling}</Said>
          <Reply>
            {idea ? (
              <>
                <b>이렇게 이해했어요</b>
                <p>{idea.understood}</p>
                {idea.art && (
                  <details>
                    <summary>썸네일 장면 보기</summary>
                    <p>{idea.art}</p>
                  </details>
                )}
                <EnglishPrompt direction={idea.direction} />
              </>
            ) : (
              '느낌을 소리로 바꾸는 중이에요. 10초쯤 걸려요.'
            )}
          </Reply>
        </ChatLog>
        {!busy && (
          <>
            <Look />
            <PromptBox placeholder="느낌을 고쳐서 다시 보내기" value={text} onChange={setText} onSend={think} />
          </>
        )}
      </section>
      <section className="result" aria-label="결과물">
        {idea ? (
          <Titles idea={idea} />
        ) : (
          <div className="wait">
            <img src="art/basset-sit.png" alt="" />
            <p>제목 5개를 고르고 있어요</p>
          </div>
        )}
      </section>
    </div>
  );
}
export const NewPage = () => (draft.use((s) => s.busy || s.idea !== null) ? <Studio /> : <Blank />);
