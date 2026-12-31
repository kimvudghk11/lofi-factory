import { Icon } from '../components/Icon.tsx';
import { useState } from 'react';
import type { ProjectView, Reference, Source, Track } from '../../../src/domain/types.ts';
import { Btn } from '../components/Button.tsx';
import { Field } from '../components/Field.tsx';
import { ModalActions } from '../components/Modal.tsx';
import { api, messageOf } from '../lib/api.ts';
import { hooksOf, shortFiles } from '../lib/cover.ts';
import { about, mins } from '../lib/format.ts';
import { isLive, moodOf, withStatus } from '../lib/playlists.ts';
import { generate, poll, refresh, renewCovers, studio } from '../state/studio.ts';
import { closeModal, openModal, toast } from '../state/ui.ts';

const SOURCE: Record<Source, string> = {
  'suno-paid': 'Suno 유료 플랜에서 다운로드',
  'suno-free': 'Suno 무료(상업 사용 불가)',
  'stable-audio': 'Stable Audio',
  'ace-step': 'ACE-Step(내 PC)',
  own: '직접 작곡하거나 연주',
  licensed: '라이선스 구매',
  unknown: '모름',
};
function SourceSelect({ value, onChange }: { value: Source; onChange: (source: Source) => void }) {
  const sources = studio.use((s) => s.state?.sources) ?? [];
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Source)}>
      {sources.map((s) => (
        <option key={s} value={s}>
          {SOURCE[s]}
        </option>
      ))}
    </select>
  );
}

function TrackInfo({ project, track: t }: { project: ProjectView; track: Track }) {
  const [name, setName] = useState(t.name),
    [source, setSource] = useState(t.source),
    [note, setNote] = useState(t.note);
  const save = async () => {
    await api('PATCH', `projects/${project.id}/tracks/${t.id}`, { name, source, note });
    closeModal();
    await refresh();
    toast('저장했어요');
  };
  return (
    <>
      <Field label="곡 이름">
        <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="출처">
        <SourceSelect value={source} onChange={setSource} />
      </Field>
      <Field label="내가 한 작업이나 증빙">
        <input
          value={note}
          maxLength={500}
          placeholder="예: 베이스를 직접 연주했어요"
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <p className="lead">{about(t)}</p>
      {!!t.issues?.length && <p className="warn">{t.issues.join(', ')}</p>}
      {t.prompt && (
        <details>
          <summary>
            <Icon name="caret" />이 곡을 만든 영어 프롬프트
          </summary>
          <p className="en">{t.prompt}</p>
        </details>
      )}
      <ModalActions label="저장" run={save} />
    </>
  );
}
export const openTrackInfo = (project: ProjectView, track: Track) =>
  openModal('곡 정보', <TrackInfo project={project} track={track} />);

function AddFiles({ project }: { project: ProjectView }) {
  const [files, setFiles] = useState<File[]>([]),
    [source, setSource] = useState<Source>('own'),
    suno = studio.use((s) => s.state?.sunoThisMonth) ?? 0;
  const add = async () => {
    if (!files.length) throw new Error('음악 파일을 골라 주세요');
    const failed: string[] = [];
    for (const file of files) {
      toast(`${file.name} 살펴보는 중`);
      try {
        await api('POST', `projects/${project.id}/tracks?source=${source}&name=${encodeURIComponent(file.name)}`, file);
      } catch (e) {
        failed.push(messageOf(e));
      }
    }
    closeModal();
    await refresh();
    if (failed.length) toast(failed.join(' / '), true);
    else toast('곡을 넣었어요');
  };
  return (
    <>
      <Field label="음악 파일">
        <input
          type="file"
          multiple
          accept=".mp3,.wav,.flac,.m4a"
          onChange={(e) => setFiles([...(e.target.files ?? [])])}
        />
      </Field>
      <Field label="어디서 온 곡이에요?">
        <SourceSelect value={source} onChange={setSource} />
      </Field>
      <p className="lead">이번 달 Suno 유료 곡은 {suno}개예요.</p>
      <ModalActions label="넣기" run={add} />
    </>
  );
}
export const openAddFiles = (project: ProjectView) => openModal('내 음악 넣기', <AddFiles project={project} />);

function MakeMore({ project, count }: { project: ProjectView; count: number }) {
  const engines = studio.use((s) => s.state?.engines) ?? [],
    [amount, setAmount] = useState(String(count)),
    [key, setKey] = useState(engines[0]?.key ?? 'ace-step');
  const make = async () => {
    const n = Number(amount),
      cost = engines.find((e) => e.key === key)?.costPerTrack ?? 0;
    if (cost && !confirm(`${n}곡에 약 $${(n * cost).toFixed(2)}가 들어요. 만들까요?`)) return;
    await generate(project.id, n, key);
    closeModal();
    await refresh();
  };
  return (
    <>
      <Field label="몇 곡 만들까요?">
        <input type="number" min={1} max={60} value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label="음악 엔진">
        <select value={key} onChange={(e) => setKey(e.target.value)}>
          {engines.map((e) => (
            <option key={e.key} value={e.key}>
              {e.label}, {e.costPerTrack ? `곡당 약 $${e.costPerTrack}` : '무료'}
            </option>
          ))}
        </select>
      </Field>
      <p className="lead">내 PC에서는 한 곡에 3분쯤 걸려요. 게임할 때는 왼쪽 아래에서 엔진을 꺼 주세요.</p>
      <ModalActions label="만들기" run={make} />
    </>
  );
}
export const openMakeMore = (project: ProjectView, count = 6) =>
  openModal('곡 더 만들기', <MakeMore project={project} count={Math.min(60, count)} />);

/** 쇼츠마다 다른 그림을 새로 그려 보낸다. 인스타 피드용도 함께 보내고, feedOnly면 피드용만 보낸다. */
export async function sendShortArt(p: ProjectView, fresh = false, feedOnly = false) {
  const files = await shortFiles(
    p.title,
    withStatus(p, 'accepted')
      .slice(0, 3)
      .map((t) => t.name),
    moodOf(p),
    p.hooks ?? hooksOf(p.title),
    fresh,
  );
  for (const [i, { short, feed }] of files.entries()) {
    if (!feedOnly) await api('POST', `projects/${p.id}/shortart?n=${i + 1}`, short);
    await api('POST', `projects/${p.id}/shortart?n=${i + 1}&feed=1`, feed);
  }
  renewCovers();
}
export function openRender(p: ProjectView) {
  const render = async () => {
    await sendShortArt(p);
    await api('POST', `projects/${p.id}/render`);
    closeModal();
    await poll();
    await refresh();
  };
  openModal(
    '영상을 만들까요?',
    <>
      <p>
        고른 {withStatus(p, 'accepted').length}곡({mins(p.seconds)})으로 긴 영상 하나와 쇼츠를 만들어요. 7분쯤 걸리고,
        곡을 만드는 중에도 함께 만들어요. 게임이 조금 버벅일 수 있어요.
      </p>
      <ModalActions label="영상 만들기" run={render} />
    </>,
  );
}

function JobList() {
  const jobs = studio.use((s) => s.jobs),
    engineOn = studio.use((s) => s.engineOn);
  const live = jobs.filter(isLive),
    ended = jobs
      .filter((j) => j.state === 'done' || j.state === 'failed')
      .slice(-5)
      .reverse();
  if (!live.length && !ended.length) return <p>지금은 작업이 없어요.</p>;
  return [...live, ...ended].map((j) => {
    const line = {
      queued: j.local && !engineOn ? '엔진을 켜면 이어서 만들어요' : `기다리는 중: ${j.step}`,
      running: j.kind === 'upload' ? `${j.step} 올리는 중` : j.step,
      done: { render: '영상을 만들었어요', generate: '곡을 만들었어요', upload: `${j.step} 올렸어요` }[j.kind],
      failed: `실패: ${j.error}`,
      canceled: '뺐어요',
    }[j.state];
    return (
      <div key={j.id} className={`job ${j.state}`}>
        <b>{j.title}</b>
        <small>{line}</small>
        {j.state === 'running' && <progress max={100} value={j.pct} />}
        {isLive(j) && !(j.kind !== 'generate' && j.state === 'running') && (
          <Btn
            run={async () => {
              await api('DELETE', `jobs/${j.id}`);
              await poll();
            }}
          >
            빼기
          </Btn>
        )}
      </div>
    );
  });
}
export const openJobs = () => openModal('작업 목록', <JobList />);

function AddReferences() {
  const [text, setText] = useState('');
  const add = async () => {
    const urls = text.split(/\s+/).filter(Boolean),
      failed: string[] = [];
    if (!urls.length) throw new Error('주소를 넣어 주세요');
    for (const url of urls)
      try {
        await api('POST', 'references', { url });
      } catch (e) {
        failed.push(`${url}: ${messageOf(e)}`);
      }
    closeModal();
    await refresh();
    toast(failed.length ? failed.join(' / ') : `${urls.length}개를 넣었어요`, failed.length > 0);
  };
  return (
    <>
      <Field label="유튜브 주소">
        <textarea
          rows={4}
          value={text}
          placeholder={'https://www.youtube.com/watch?v=...\n한 줄에 하나씩'}
          onChange={(e) => setText(e.target.value)}
        />
      </Field>
      <p className="lead">제목에서 장르와 분위기만 읽어요. 소리는 가져오지 않아요.</p>
      <ModalActions label="넣기" run={add} />
    </>
  );
}
export const openAddReferences = () => openModal('참고 영상 넣기', <AddReferences />);
export const openRemoveReference = (r: Reference) =>
  openModal(
    '이 영상을 뺄까요?',
    <>
      <p>{r.title}</p>
      <ModalActions
        label="빼기"
        run={async () => {
          await api('DELETE', `references/${r.id}`);
          closeModal();
          await refresh();
        }}
      />
    </>,
  );
