import { useState } from 'react';
import type { ProjectView, UploadItem, UploadKey, Video } from '../../../src/domain/types.ts';
import { Btn } from '../components/Button.tsx';
import { Field } from '../components/Field.tsx';
import { ModalActions } from '../components/Modal.tsx';
import { api } from '../lib/api.ts';
import { videoOf, withStatus } from '../lib/playlists.ts';
import { fromInput, longSlot, shortSlots, toInput } from '../lib/schedule.ts';
import { poll, studio } from '../state/studio.ts';
import { closeModal, openModal, toast } from '../state/ui.ts';

/** 구글 로그인은 새 탭에서 한다. 기다린 뒤 열면 브라우저가 막아서 빈 탭부터 연다. */
async function connect() {
  const tab = window.open('', '_blank');
  try {
    const { url } = await api<{ url: string }>('POST', 'youtube/login');
    if (tab) tab.location.href = url;
    else location.href = url;
    toast('새 탭에서 채널 계정으로 로그인해 주세요');
  } catch (e) {
    tab?.close();
    throw e;
  }
}
export const Connect = () => (
  <Btn className="go" run={connect}>
    유튜브 연결하기
  </Btn>
);

/** 아직 안 올린 것. 긴 영상을 직접 올렸으면 채널에서 찾은 것으로 친다. */
export function leftToUpload(p: ProjectView, video?: Video): UploadKey[] {
  const shorts = (p.rendered?.shorts ?? []).map((f) => f.replace('.mp4', '') as UploadKey);
  return [...(video ? [] : ['long' as const]), ...shorts].filter((k) => !p.uploads?.[k]);
}

interface Row {
  what: UploadKey;
  on: boolean;
  at: string;
  ko: string;
  en: string;
}
function UploadForm({ project: p, videos, left }: { project: ProjectView; videos: Video[]; left: UploadKey[] }) {
  const [rows, setRows] = useState<Row[]>(() => {
    const live = videos.find((v) => v.id === p.uploads?.long) ?? videoOf(studio.get().channel, p),
      first = left.includes('long') ? longSlot(videos) : new Date(live?.publishAt ?? live?.publishedAt ?? Date.now()),
      slots = shortSlots(videos, left.length, first),
      songs = withStatus(p, 'accepted');
    return left.map((what) => {
      if (what === 'long') return { what, on: true, at: toInput(first), ...p.titles };
      const song = songs[Number(what.slice(-1)) - 1]?.name ?? p.title;
      return {
        what,
        on: true,
        at: toInput(slots.shift()!),
        ko: `${song} 🐶🎧 #로파이 #플레이리스트`,
        en: `${song} 🐶🎧 #lofi #jazzhop`,
      };
    });
  });
  const edit = (what: UploadKey, change: Partial<Row>) =>
    setRows((all) => all.map((r) => (r.what === what ? { ...r, ...change } : r)));
  const chosen = rows.filter((r) => r.on);
  const send = async () => {
    if (!chosen.length) throw new Error('올릴 영상을 골라 주세요');
    const items: UploadItem[] = chosen.map(({ what, at, ko, en }) => ({
      what,
      at: fromInput(at),
      ...(what === 'long' ? {} : { ko, en }),
    }));
    await api('POST', `projects/${p.id}/upload`, { items });
    closeModal();
    await poll();
    toast('유튜브에 올리기 시작했어요');
  };
  return (
    <>
      <div className="ups">
        {rows.map((r) => (
          <section key={r.what} className={r.on ? '' : 'off'}>
            <div className="uphead">
              <label className="upname">
                <input type="checkbox" checked={r.on} onChange={(e) => edit(r.what, { on: e.target.checked })} />
                {r.what === 'long' ? '긴 영상' : `쇼츠 ${r.what.slice(-1)}`}
              </label>
              <input
                type="datetime-local"
                aria-label="공개 시간"
                value={r.at}
                disabled={!r.on}
                onChange={(e) => edit(r.what, { at: e.target.value })}
              />
            </div>
            {r.on &&
              (r.what === 'long' ? (
                <p>{r.ko}</p>
              ) : (
                <>
                  <Field label="한국어 제목">
                    <input value={r.ko} maxLength={100} onChange={(e) => edit(r.what, { ko: e.target.value })} />
                  </Field>
                  <Field label="영어 제목">
                    <input value={r.en} maxLength={100} onChange={(e) => edit(r.what, { en: e.target.value })} />
                  </Field>
                </>
              ))}
          </section>
        ))}
      </div>
      <p className="lead">정한 시간에 공개돼요. 시간을 지우면 비공개로만 올려요. AI 표시와 설명은 앱이 넣어요.</p>
      <ModalActions label={`${chosen.length}개 올리기`} run={send} />
    </>
  );
}
export const openUpload = (p: ProjectView, left: UploadKey[]) =>
  openModal('유튜브에 올리기', <UploadForm project={p} videos={studio.get().channel?.videos ?? []} left={left} />);
