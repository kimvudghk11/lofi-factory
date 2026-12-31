import { Icon } from '../components/Icon.tsx';
import { useState } from 'react';
import type { Reference } from '../../../src/domain/types.ts';
import { Btn, External, Press } from '../components/Button.tsx';
import { api } from '../lib/api.ts';
import { openAddReferences, openRemoveReference } from '../modals/modals.tsx';
import { refresh, studio } from '../state/studio.ts';

function Card({ reference: r }: { reference: Reference }) {
  const all = studio.use((s) => s.state?.tags) ?? [],
    [tags, setTags] = useState(r.tags);
  const flip = async (key: string) => {
    const next = tags.includes(key) ? tags.filter((x) => x !== key) : [...tags, key];
    setTags(next);
    try {
      await api('PATCH', `references/${r.id}`, { tags: next });
    } catch (e) {
      setTags(tags);
      throw e;
    }
    await refresh();
  };
  return (
    <article>
      <External href={r.url}>
        <img src={`https://i.ytimg.com/vi/${r.videoId}/mqdefault.jpg`} alt="" loading="lazy" />
      </External>
      <b>{r.title}</b>
      <small>{r.author}</small>
      <details>
        <summary>
          <Icon name="caret" />
          {all
            .filter((t) => tags.includes(t.key))
            .map((t) => t.label)
            .join(', ') || '특징 고르기'}
        </summary>
        {[...new Set(all.map((t) => t.group))].map((group) => (
          <div key={group} className="traits" role="group" aria-label={group}>
            <small>{group}</small>
            <div className="line">
              {all
                .filter((t) => t.group === group)
                .map((t) => (
                  <Press key={t.key} className="chip" aria-pressed={tags.includes(t.key)} run={() => flip(t.key)}>
                    {t.label}
                  </Press>
                ))}
            </div>
          </div>
        ))}
      </details>
      <Btn run={() => openRemoveReference(r)}>빼기</Btn>
    </article>
  );
}
export function ReferencesPage() {
  const references = studio.use((s) => s.state?.references) ?? [];
  return (
    <>
      <div className="title">
        <h1>참고 영상</h1>
        <Btn className="go" run={openAddReferences}>
          영상 넣기
        </Btn>
      </div>
      <p className="lead">
        좋아하는 플리를 모아 두는 곳이에요. 고른 특징은 새 플리를 만들 때 취향으로 반영해요. 멜로디는 따라 만들지
        않아요.
      </p>
      <div className="refs">
        {references.map((r) => (
          <Card key={r.id} reference={r} />
        ))}
      </div>
      {!references.length && <p>아직 없어요. 유튜브 주소를 넣어 보세요.</p>}
    </>
  );
}
