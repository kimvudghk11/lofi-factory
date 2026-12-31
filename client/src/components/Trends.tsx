import { useEffect, useState } from 'react';
import type { TrendReport } from '../../../src/domain/types.ts';
import { api, messageOf } from '../lib/api.ts';
import { ago, count, mins } from '../lib/format.ts';
import { External } from './Button.tsx';
import { watchUrl } from './Playlist.tsx';

const GROUPS = ['계절', '때', '장소', '쓰임', '장르'] as const;

/** 유튜브에서 최근 많이 본 연주곡 플리의 주제, 제목, 태그. 서버가 사흘에 한 번 새로 모은다. */
export function Trends() {
  const [report, setReport] = useState<TrendReport>(),
    [error, setError] = useState('');
  useEffect(() => {
    api<TrendReport>('GET', 'trends').then(setReport, (e) => setError(messageOf(e)));
  }, []);
  if (!report) return <p className="lead">{error || '유튜브에서 요즘 뜨는 플리를 모으고 있어요.'}</p>;
  const most = Math.max(1, ...report.topics.map((t) => t.videos));
  return (
    <>
      <p className="lead">
        최근 두 달 안에 올라온 연주곡 플리 {report.count}개를 봤어요. {ago(report.at)} 모았고 사흘마다 새로 모아요.
        길이는 보통 {mins(report.minutes * 60)}이에요.
      </p>
      <div className="goals trends">
        <section>
          <h2>잘 퍼지는 주제</h2>
          <p className="lead">채널 크기보다 잘 퍼진 영상 {report.best}개의 제목에 몇 번 나왔는지 셌어요.</p>
          {GROUPS.map((group) => {
            const topics = report.topics.filter((t) => t.group === group);
            return (
              topics.length > 0 && (
                <div key={group} className="topics">
                  <h3>{group}</h3>
                  <ul>
                    {topics.map((t) => (
                      <li key={t.key}>
                        <span>{t.label}</span>
                        <meter max={most} value={t.videos} aria-hidden="true" />
                        <b>{t.videos}번</b>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            );
          })}
        </section>
        <section>
          <h2>채널 크기보다 잘 퍼진 제목</h2>
          <div className="soon">
            {report.rising.slice(0, 10).map((v) => (
              <External key={v.id} href={watchUrl(v.id)}>
                <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" />
                <span>
                  <b>{v.title}</b>
                  <small>
                    {v.name}, 구독자 {count(v.subscribers)}명, 하루 {count(v.perDay)}회
                  </small>
                </span>
              </External>
            ))}
          </div>
          {report.tags.length > 0 && (
            <>
              <h3>자주 쓴 태그</h3>
              <p>{report.tags.map((t) => t.tag).join(', ')}</p>
            </>
          )}
        </section>
      </div>
      <p className="lead">
        새 플리를 만들 때 이 주제와 제목을 함께 보고 소리와 제목을 지어요. 태그와 해시태그는 그 플리에 맞는 말만 골라
        붙여요.
      </p>
    </>
  );
}
