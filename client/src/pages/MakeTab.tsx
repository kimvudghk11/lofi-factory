import { Fragment, useState } from 'react';
import type { ProjectView, Track } from '../../../src/domain/types.ts';
import { Btn, LinkBtn } from '../components/Button.tsx';
import { ChatLog, EnglishPrompt, PromptBox, Reply, Said } from '../components/Chat.tsx';
import { Icon } from '../components/Icon.tsx';
import { Cover } from '../components/Playlist.tsx';
import { Issues, TrackIcon, UnheardDot, VoteButtons } from '../components/Track.tsx';
import { api, messageOf } from '../lib/api.ts';
import { about, mins } from '../lib/format.ts';
import { jobsOf, restOfSample, songsLeft, withStatus } from '../lib/playlists.ts';
import { pathTo } from '../lib/route.ts';
import { openAddFiles, openJobs, openMakeMore } from '../modals/modals.tsx';
import { play, player, toggle } from '../state/player.ts';
import { refresh, studio, wakeEngine } from '../state/studio.ts';
import { attempt, toast } from '../state/ui.ts';
import type { TabProps } from './ProjectPage.tsx';

function Conversation({ project: p }: { project: ProjectView }) {
  const [text, setText] = useState(''),
    [sending, setSending] = useState('');
  const turns = p.chat?.length
    ? p.chat
    : [
        {
          said: p.theme || p.title,
          understood: '예전 방식으로 만든 플리예요. 바꾸고 싶은 점을 말하면 다음 곡부터 새 느낌으로 만들게요.',
        },
      ];
  const send = async (said: string) => {
    setSending(said);
    setText('');
    try {
      await api('POST', `projects/${p.id}/refine`, { text: said });
      await refresh();
      toast('다음 곡부터 이렇게 만들게요');
    } catch (e) {
      setText(said);
      toast(messageOf(e), true);
    }
    setSending('');
  };
  return (
    <section className="chat" aria-label="대화">
      <ChatLog turns={turns.length + (sending ? 1 : 0)}>
        {turns.map((t, i) => (
          <Fragment key={i}>
            <Said>{t.said}</Said>
            <Reply>
              {i === 0 && t.understood && <b>이렇게 이해했어요</b>}
              <p>{t.understood}</p>
              {i === turns.length - 1 && <EnglishPrompt direction={p.direction} />}
            </Reply>
          </Fragment>
        ))}
        {sending && (
          <>
            <Said>{sending}</Said>
            <Reply>소리를 바꾸는 중이에요. 10초쯤 걸려요.</Reply>
          </>
        )}
      </ChatLog>
      <PromptBox
        placeholder="예: 색소폰 더 많이, 조금 더 신나게"
        value={text}
        onChange={setText}
        onSend={send}
        tools={
          <button type="button" className="tool" onClick={() => openAddFiles(p)}>
            <Icon name="plus" />내 음악
          </button>
        }
      />
    </section>
  );
}

function Tile({ project, track: t }: { project: ProjectView; track: Track }) {
  const current = player.use((s) => s.track?.id === t.id);
  return (
    <article className={`tile ${t.status} ${current ? 'on' : ''}`}>
      <button
        type="button"
        className="art"
        aria-label={`${t.name} 재생`}
        onClick={() => (current ? void attempt(toggle) : play(t, project))}
      >
        <Cover project={project} />
        <UnheardDot id={t.id} />
        <span className="round">
          <TrackIcon id={t.id} />
        </span>
      </button>
      <div className="tt">
        <b>{t.name}</b>
        <small>{about(t)}</small>
      </div>
      <div className="acts">
        <VoteButtons track={t} project={project} />
      </div>
      <Issues track={t} />
    </article>
  );
}

export function MakeTab({ project: p }: TabProps) {
  const jobs = studio.use((s) => s.jobs),
    live = jobsOf(jobs, p.id).filter((j) => j.kind === 'generate'),
    running = live.find((j) => j.state === 'running');
  const ahead = jobs.find((j) => j.state === 'running' && j.kind === 'generate' && j.projectId !== p.id);
  const rest = live.length || p.auto ? 0 : restOfSample(p);
  const status = running
    ? `지금 만드는 곡: ${running.step}`
    : live.length
      ? `${ahead ? `${ahead.title} 다음에 ` : '곧 '}이어서 만들어요`
      : rest
        ? `맛보기 ${p.tracks.length}곡이 나왔어요. 들어 보고 마음에 들면 이어서 만드세요`
        : `좋아요 ${withStatus(p, 'accepted').length}곡, ${mins(p.targetMinutes * 60)}이면 ${p.needed}곡쯤 필요해요`;
  // 새 곡이 앞에, 뺀 곡은 맨 뒤에 온다.
  const list = [...p.tracks]
    .reverse()
    .sort((a, b) => Number(a.status === 'rejected') - Number(b.status === 'rejected'));
  const fill = async () => {
    await wakeEngine();
    await api('PATCH', `projects/${p.id}`, { auto: true });
    await refresh();
    toast(`${mins(p.targetMinutes * 120)} 분량이 모일 때까지 만들게요`);
  };
  return (
    <div className="studio">
      <Conversation project={p} />
      <section className="result" aria-label="만든 곡">
        <header>
          <div>
            <h2>{p.tracks.length}곡 만들었어요</h2>
            <small>{status}</small>
          </div>
          <div className="line">
            {live.length > 0 && <Btn run={openJobs}>작업 목록</Btn>}
            {!p.auto && <Btn run={fill}>알아서 채우기</Btn>}
            <Btn
              className={rest ? 'go' : ''}
              run={() => openMakeMore(p, live.length || p.auto ? undefined : songsLeft(p) || undefined)}
            >
              {rest ? '이어서 만들기' : '더 만들기'}
            </Btn>
          </div>
        </header>
        {p.autoError && <p className="warn autoerror">{p.autoError}</p>}
        <div className="tiles">
          {running && (
            <article className="tile busy">
              <div className="art">
                <Cover project={p} />
                <span className="round">
                  <Icon name="clock" />
                </span>
              </div>
              <div className="tt">
                <b>{running.step}</b>
                <small>만드는 중, 3분쯤 걸려요</small>
              </div>
            </article>
          )}
          {list.map((t) => (
            <Tile key={t.id} project={p} track={t} />
          ))}
          {!running && !list.length && (
            <p>
              {live.length
                ? '앞 작업이 끝나면 여기에 곡이 하나씩 쌓여요.'
                : '아직 곡이 없어요. 더 만들기를 눌러 주세요.'}
            </p>
          )}
        </div>
        {p.tracks.length > 0 && (
          <footer>
            <p>안 고른 곡이 {withStatus(p, 'candidate').length}개 있어요</p>
            <LinkBtn className="go" href={pathTo(p.id, 'pick')}>
              듣고 고르기
            </LinkBtn>
          </footer>
        )}
      </section>
    </div>
  );
}
