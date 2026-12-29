import type { ProjectView } from '../../../src/domain/types.ts';
import { Btn, External } from '../components/Button.tsx';
import { Cover, VideoBadge, watchUrl } from '../components/Playlist.tsx';
import { mins } from '../lib/format.ts';
import { rendering, videoOf, withStatus } from '../lib/playlists.ts';
import { pathTo, TABS, type Tab } from '../lib/route.ts';
import { setKeep, studio } from '../state/studio.ts';
import { MakeTab } from './MakeTab.tsx';
import { OrderTab } from './OrderTab.tsx';
import { PickTab } from './PickTab.tsx';
import { PublishTab } from './PublishTab.tsx';

/** 영상을 만드는 동안(locked)에는 곡과 표지를 바꾸지 못한다. */
export interface TabProps {
  project: ProjectView;
  locked: boolean;
}
const VIEWS = { make: MakeTab, pick: PickTab, order: OrderTab, publish: PublishTab };

function Actions({ project: p, locked, className }: TabProps & { className: string }) {
  const video = videoOf(
    studio.use((s) => s.channel),
    p,
  );
  return (
    <>
      {video && (
        <External href={watchUrl(video.id)}>
          <VideoBadge video={video} />
        </External>
      )}
      <Btn className={className} disabled={locked} run={() => setKeep(p.id, !p.keep)}>
        {p.keep ? '보관함에서 꺼내기' : '보관'}
      </Btn>
    </>
  );
}
function Hero(props: TabProps) {
  const p = props.project,
    picked = withStatus(p, 'accepted').length,
    goal = p.targetMinutes * 60;
  return (
    <div className="heropl">
      <Cover project={p} />
      <div>
        <h1>{p.title}</h1>
        <p className="meta">
          {p.tracks.length}곡 중 {picked}곡 골랐어요.{' '}
          {p.seconds >= goal
            ? `${mins(goal)}을 채웠어요`
            : `${mins(goal)}까지 ${Math.max(1, p.needed - picked)}곡쯤 남았어요`}
        </p>
        <progress max={goal} value={p.seconds} aria-label="고른 길이" />
        <div className="line">
          <Actions {...props} className="plain" />
        </div>
      </div>
    </div>
  );
}

export function ProjectPage({ project: p, tab }: { project: ProjectView; tab: Tab }) {
  const locked = !!rendering(
      studio.use((s) => s.jobs),
      p.id,
    ),
    View = VIEWS[tab],
    props = { project: p, locked };
  return (
    <>
      <div className="plhead">
        {tab === 'pick' && p.tracks.length ? (
          <Hero {...props} />
        ) : (
          <div className="line">
            <h1>{p.title}</h1>
            <Actions {...props} className="small" />
          </div>
        )}
        <nav className="tabs" aria-label="플리 단계">
          {(Object.keys(TABS) as Tab[]).map((k) =>
            p.tracks.length || k === 'make' ? (
              <a key={k} href={pathTo(p.id, k)} aria-current={k === tab ? 'page' : undefined}>
                {TABS[k]}
              </a>
            ) : (
              <span key={k} className="off" title="곡이 생기면 열려요">
                {TABS[k]}
              </span>
            ),
          )}
        </nav>
      </div>
      <div className="page" key={tab}>
        <View {...props} />
      </div>
    </>
  );
}
