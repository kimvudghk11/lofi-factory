import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { videoTags } from '../../../src/domain/title.ts';
import type { Check, ProjectView } from '../../../src/domain/types.ts';
import { Btn, External, LinkBtn, Press } from '../components/Button.tsx';
import { SaveField } from '../components/Field.tsx';
import { Icon } from '../components/Icon.tsx';
import { ModalActions } from '../components/Modal.tsx';
import { Face, videoLine, watchUrl } from '../components/Playlist.tsx';
import { api } from '../lib/api.ts';
import { artPrompt, coverFile, drawDesigns, markUsed, paintCover, type Design } from '../lib/cover.ts';
import { mins } from '../lib/format.ts';
import { moodOf, rendering, usedScenes, uploading, videoOf, withStatus } from '../lib/playlists.ts';
import { pathTo, type Tab } from '../lib/route.ts';
import { openRender, sendShortArt } from '../modals/modals.tsx';
import { Connect, leftToUpload, openUpload } from '../modals/upload.tsx';
import { coverUrl, poll, refresh, renewCovers, studio } from '../state/studio.ts';
import { attempt, closeModal, openModal, toast } from '../state/ui.ts';
import type { TabProps } from './ProjectPage.tsx';

const PINNED = `What should the next playlist sound like? 🎧
Drop a genre, a mood or a moment below (rainy bus ride, late night coding, sunday cleaning...) and I'll pick from your comments.

다음 플리는 어떤 느낌이면 좋을까요? 듣고 싶은 장르나 분위기를 댓글로 남겨 주세요. 골라서 만들어 볼게요!`;

/** 고치러 갈 화면. 여기에 없으면 이 화면의 글 칸에서 고친다. */
const FIX_AT: Record<string, Tab> = { length: 'pick', rights: 'pick', proof: 'order' };
function Tip({
  project,
  check: c,
  details,
}: {
  project: ProjectView;
  check: Check;
  details: RefObject<HTMLDetailsElement | null>;
}) {
  const write = () => {
    if (!details.current) return;
    details.current.open = true;
    details.current.querySelector<HTMLElement>(c.blocking ? 'input' : 'textarea')?.focus();
  };
  return (
    <p className="tip">
      {c.fix}{' '}
      {FIX_AT[c.id] ? (
        <a href={pathTo(project.id, FIX_AT[c.id])}>고치러 가기</a>
      ) : (
        c.id !== 'cover' && (
          <button type="button" className="undo" onClick={write}>
            적기
          </button>
        )
      )}
    </p>
  );
}

/** 지금 할 일 하나만 크게 보여 준다. */
function NowDo({ project: p, details }: { project: ProjectView; details: RefObject<HTMLDetailsElement | null> }) {
  const jobs = studio.use((s) => s.jobs),
    channel = studio.use((s) => s.channel),
    offline = studio.use((s) => s.channelError),
    job = rendering(jobs, p.id),
    [sending, ...waiting] = uploading(jobs, p.id),
    video = channel?.videos.find((v) => v.id === p.uploads?.long) ?? videoOf(channel, p),
    left = p.rendered ? leftToUpload(p, video) : [],
    last = jobs.filter((j) => j.projectId === p.id && j.kind === 'upload').at(-1);
  const todo = p.checks.filter((c) => !c.ok && c.id !== 'render'),
    picked = withStatus(p, 'accepted').length;
  const say = (title: string, text: string, action: ReactNode) => (
    <section className="nowdo">
      <h2>{title}</h2>
      <p>{text}</p>
      {last?.state === 'failed' && <p className="warn">올리지 못했어요. {last.error}</p>}
      {action}
      {!video && todo.map((c) => <Tip key={c.id} project={p} check={c} details={details} />)}
    </section>
  );
  if (job)
    return say(
      job.state === 'running' ? '영상을 만들고 있어요' : '곧 영상을 만들어요',
      job.state === 'running' ? job.step : '앞 영상이 끝나면 저절로 시작해요.',
      <progress max={100} value={job.pct} />,
    );
  if (sending)
    return say(
      '유튜브에 올리고 있어요',
      `${sending.step}${waiting.length ? `, 다음은 ${waiting.map((j) => j.step).join(', ')}` : ''}. 다른 화면을 봐도 괜찮아요.`,
      <progress max={100} value={sending.pct} />,
    );
  // 연결이 끊기면 이미 올렸는지 알 수 없으니 먼저 연결한다.
  if (p.rendered && offline && left.length) return say('유튜브를 연결해 주세요', offline, <Connect />);
  if (video)
    return say(
      '유튜브에 올라가 있어요',
      videoLine(video),
      <div className="line">
        {left.length > 0 && (
          <Btn className="go" run={() => openUpload(p, left)}>
            쇼츠 {left.length}개 올리기
          </Btn>
        )}
        <External className={`btn ${left.length ? '' : 'go'}`} href={watchUrl(video.id)}>
          유튜브에서 보기
        </External>
        {!p.rendered && (
          <Btn disabled={!p.cover || !p.seconds} run={() => openRender(p)}>
            영상 다시 만들기
          </Btn>
        )}
      </div>,
    );
  if (p.rendered)
    return say(
      todo.some((c) => c.blocking) ? '올리기 전에 고칠 게 있어요' : '올릴 준비가 됐어요',
      `${mins(p.rendered.seconds)}짜리 영상과 쇼츠 ${p.rendered.shorts.length}개가 있어요. 공개할 시간을 정하면 앱이 올려요.`,
      <div className="line">
        <Btn className="go" disabled={!channel || todo.some((c) => c.blocking)} run={() => openUpload(p, left)}>
          유튜브에 올리기
        </Btn>
        <Btn className="plain" run={() => openRender(p)}>
          영상 다시 만들기
        </Btn>
      </div>,
    );
  return say(
    '영상을 만들 차례예요',
    !p.seconds
      ? '좋아요를 누른 곡이 있어야 만들 수 있어요.'
      : !p.cover
        ? '먼저 아래에서 표지를 골라 주세요.'
        : `고른 ${picked}곡, ${mins(p.seconds)}짜리 영상과 쇼츠를 만들어요.`,
    p.seconds ? (
      <Btn className="go" disabled={!p.cover} run={() => openRender(p)}>
        영상 만들기
      </Btn>
    ) : (
      <LinkBtn className="go" href={pathTo(p.id, 'pick')}>
        곡 고르러 가기
      </LinkBtn>
    ),
  );
}

const Paste = ({ label, text }: { label: string; text: string }) => (
  <Press
    className="give"
    aria-label={`${label} 복사`}
    run={async () => {
      await navigator.clipboard.writeText(text);
      toast('복사했어요');
    }}
  >
    <span>{label}</span>
    <b>{text.replace(/\s+/g, ' ')}</b>
    <Icon name="copy" />
  </Press>
);
const Take = ({ label, text, href, as }: { label: string; text: string; href: string; as: string }) => (
  <a className="give" href={href} download={as} aria-label={`${label} 받기`}>
    <span>{label}</span>
    <b>{text}</b>
    <Icon name="save" />
  </a>
);
function ForYoutube({ project: p }: { project: ProjectView }) {
  const { en } = p.titles,
    name = p.title.replace(/\W+/g, '-').replace(/-$/, '');
  return (
    <details className="box">
      <summary>
        <Icon name="caret" />
        직접 올릴 때 쓸 파일과 글
      </summary>
      <div className="gives">
        {p.rendered && (
          <Take
            label="영상"
            text={`${mins(p.rendered.seconds)}, mp4`}
            href={`/files/${p.id}/${p.rendered.playlist}`}
            as={`${name}.mp4`}
          />
        )}
        {p.cover && (
          <Take
            label="썸네일"
            text="표지 그림"
            href={`/files/${p.id}/${p.cover}`}
            as={`${name}-cover${p.cover.slice(p.cover.lastIndexOf('.'))}`}
          />
        )}
        <Paste label="제목" text={en} />
        <Paste label="설명" text={p.description} />
        <Paste label="태그" text={videoTags(p).join(', ')} />
        <Paste label="댓글" text={PINNED} />
      </div>
    </details>
  );
}

function Texts({ project: p, locked, details }: TabProps & { details: RefObject<HTMLDetailsElement | null> }) {
  const save = async (change: object) => {
    await api('PATCH', `projects/${p.id}`, change);
    await refresh();
    toast('저장했어요');
  };
  const suggest = async () => {
    toast('제목을 짓고 있어요. 10초쯤 걸려요');
    await api('POST', `projects/${p.id}/titles`);
    await refresh();
    toast('새 제목으로 바꿨어요');
  };
  return (
    <details className="box" ref={details}>
      <summary>
        <Icon name="caret" />
        제목과 소개 고치기
      </summary>
      <div className="stack">
        <SaveField
          label="유튜브 제목(영어)"
          value={p.titles.en}
          max={100}
          disabled={locked}
          onSave={(en) => save({ titles: { ...p.titles, en } })}
        />
        {p.direction && (
          <Btn disabled={locked} run={suggest}>
            다른 제목 추천받기
          </Btn>
        )}
        <SaveField label="플리 이름" value={p.title} max={60} disabled={locked} onSave={(title) => save({ title })} />
        <SaveField
          label="한 줄 소개(영어)"
          value={p.line}
          max={200}
          disabled={locked}
          onSave={(line) => save({ line })}
        />
        <SaveField
          label="내가 한 작업"
          value={p.humanNote}
          max={2000}
          rows={3}
          disabled={locked}
          placeholder="어떤 기준으로 골랐는지, 직접 연주한 부분이 있는지"
          onSave={(humanNote) => save({ humanNote })}
        />
        <a href={`/files/${p.id}/rights.csv`}>곡별 출처 기록 받기</a>
      </div>
    </details>
  );
}

/** 표지를 바꾸면 영상을 다시 만들어야 한다. 만들어 둔 영상이 있으면 먼저 묻는다. */
async function swapCover(p: ProjectView, make: () => Promise<Blob>, scene?: string) {
  const put = async () => {
    await api('POST', `projects/${p.id}/cover${scene ? `?scene=${scene}` : ''}`, await make());
    renewCovers();
    await refresh();
    toast('표지를 바꿨어요');
  };
  if (!p.rendered) return put();
  openModal(
    '표지를 바꿀까요?',
    <>
      <p>만들어 둔 영상에는 지금 표지가 들어 있어서, 바꾸면 영상을 다시 만들어야 해요.</p>
      <ModalActions
        label="바꾸기"
        run={async () => {
          closeModal();
          await put();
        }}
      />
    </>,
  );
}
function DesignPreview({ design, title }: { design: Design; title: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) {
      const target = canvas.current;
      void attempt(() => paintCover(target, design, title, 480));
    }
  }, [design, title]);
  return <canvas ref={canvas} />;
}
function Covers({ project: p, locked }: TabProps) {
  const [designs, setDesigns] = useState(() =>
      drawDesigns(6, p.title, moodOf(p), usedScenes(studio.get().state?.projects ?? [], p.id)),
    ),
    file = useRef<HTMLInputElement>(null);
  return (
    <section>
      <div className="sect">
        <h2>표지 바꾸기</h2>
        <input
          ref={file}
          type="file"
          accept=".png,.jpg,.jpeg,.webp"
          hidden
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = '';
            if (picked) void attempt(() => swapCover(p, async () => picked));
          }}
        />
        <Btn
          className="plain"
          disabled={locked}
          run={() =>
            setDesigns(drawDesigns(6, p.title, moodOf(p), usedScenes(studio.get().state?.projects ?? [], p.id)))
          }
        >
          다른 후보 보기
        </Btn>
        {p.art && (
          <Btn
            className="plain"
            run={async () => {
              await navigator.clipboard.writeText(artPrompt(p.art!));
              toast('복사했어요. 그림을 그려서 내 그림 넣기로 넣어 주세요');
            }}
          >
            그림 프롬프트 복사
          </Btn>
        )}
        <Btn className="plain" disabled={locked} run={() => file.current?.click()}>
          내 그림 넣기
        </Btn>
      </div>
      <div className="strip">
        {designs.map((d, i) => (
          <Press
            key={i}
            disabled={locked}
            aria-label={`표지 후보 ${i + 1}로 바꾸기`}
            run={() =>
              swapCover(
                p,
                async () => {
                  const blob = await coverFile(d, p.title);
                  markUsed(d);
                  return blob;
                },
                d.scene,
              )
            }
          >
            <DesignPreview design={d} title={p.title} />
          </Press>
        ))}
      </div>
    </section>
  );
}
function Shorts({ project: p, locked, files, at }: TabProps & { files: string[]; at: string }) {
  const stamp = studio.use((s) => s.stamp);
  const redo = async () => {
    await sendShortArt(p, true);
    await api('POST', `projects/${p.id}/shorts`);
    await poll();
    await refresh();
    toast('쇼츠를 새 그림으로 만들고 있어요');
  };
  return (
    <section>
      <div className="sect">
        <h2>쇼츠</h2>
        <Btn className="plain" disabled={locked} run={redo}>
          그림 새로 넣기
        </Btn>
      </div>
      <div className="reels">
        {files.map((f, i) => {
          const src = `/files/${p.id}/${f}`;
          return (
            <div key={f}>
              <video
                controls
                preload="metadata"
                src={`${src}?v=${encodeURIComponent(at)}${stamp}`}
                aria-label={`쇼츠 ${i + 1}`}
              />
              <a className="get" href={src} download="">
                쇼츠 {i + 1} 받기
                <Icon name="save" />
              </a>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** 인스타 피드에 올릴 4:5 파일. 소리 나는 영상과 그림 한 장을 쇼츠마다 준다. */
function Feeds({ project: p, locked, files, at }: TabProps & { files: string[]; at: string }) {
  const stamp = studio.use((s) => s.stamp);
  const make = async () => {
    await sendShortArt(p, files.length > 0, true);
    await api('POST', `projects/${p.id}/shorts?feed=1`);
    await poll();
    await refresh();
    toast('인스타 피드용을 만들고 있어요');
  };
  return (
    <section>
      <div className="sect">
        <h2>인스타 피드용</h2>
        <Btn className="plain" disabled={locked} run={make}>
          {files.length ? '그림 새로 넣기' : '만들기'}
        </Btn>
      </div>
      {files.length ? (
        <div className="reels feeds">
          {files.map((f, i) => {
            const src = `/files/${p.id}/${f}`,
              art = `/files/${p.id}/feed-art-${i + 1}.jpg`;
            return (
              <div key={f}>
                <video
                  controls
                  preload="metadata"
                  src={`${src}?v=${encodeURIComponent(at)}${stamp}`}
                  aria-label={`피드용 ${i + 1}`}
                />
                <a className="get" href={src} download="">
                  영상 {i + 1} 받기
                  <Icon name="save" />
                </a>
                <a className="get" href={art} download="">
                  그림 {i + 1} 받기
                  <Icon name="save" />
                </a>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="lead">쇼츠와 같은 곡으로 피드 크기(4:5) 영상과 그림을 만들어요.</p>
      )}
    </section>
  );
}

function Preview({ project: p }: { project: ProjectView }) {
  const stamp = studio.use((s) => s.stamp),
    cover = p.cover ? coverUrl(p, stamp) : undefined,
    { en } = p.titles;
  return (
    <div className="show">
      {p.rendered ? (
        <video
          className="hero"
          controls
          preload="none"
          poster={cover}
          src={`/files/${p.id}/${p.rendered.playlist}?v=${encodeURIComponent(p.rendered.at)}`}
        />
      ) : cover ? (
        <img className="hero" src={cover} alt="지금 표지" />
      ) : (
        <div className="hero wait">아래에서 표지를 골라 주세요</div>
      )}
      <div className="ytlook">
        <Face />
        <div>
          <b>{en}</b>
          <small>Woof Groove</small>
        </div>
      </div>
    </div>
  );
}

/** 표지, 영상, 붙여 넣을 글을 한 화면에서 끝낸다. */
export function PublishTab(props: TabProps) {
  const { project: p } = props,
    details = useRef<HTMLDetailsElement>(null);
  return (
    <div className="pub">
      <Preview project={p} />
      <div className="do">
        <NowDo project={p} details={details} />
        <ForYoutube project={p} />
        <Texts {...props} details={details} />
      </div>
      <div className="more">
        {p.rendered && <Shorts {...props} files={p.rendered.shorts} at={p.rendered.at} />}
        {p.rendered && <Feeds {...props} files={p.rendered.feeds ?? []} at={p.rendered.at} />}
        <Covers {...props} />
      </div>
    </div>
  );
}
