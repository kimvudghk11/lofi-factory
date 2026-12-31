import type { ProjectView, Track } from '../../../src/domain/types.ts';
import { player, vote } from '../state/player.ts';
import { RoundBtn } from './Button.tsx';
import { Icon } from './Icon.tsx';

/** 좋아요와 별로예요. 다시 누르면 취소된다. */
export function VoteButtons({ track, project, named = true }: { track: Track; project: ProjectView; named?: boolean }) {
  const label = (text: string) => (named ? `${track.name} ${text}` : text),
    liked = track.status === 'accepted',
    disliked = track.status === 'rejected';
  return (
    <>
      <RoundBtn
        icon={liked ? 'heartFill' : 'heart'}
        label={label('좋아요')}
        className="vote like"
        aria-pressed={liked}
        run={() => vote(track, 'accepted', project)}
      />
      <RoundBtn
        icon="x"
        label={label('별로예요')}
        className="vote nope"
        aria-pressed={disliked}
        run={() => vote(track, 'rejected', project)}
      />
    </>
  );
}
export function TrackIcon({ id }: { id: string }) {
  const playing = player.use((s) => !s.paused && s.track?.id === id);
  return <Icon name={playing ? 'pause' : 'play'} />;
}
export function UnheardDot({ id }: { id: string }) {
  const heard = player.use((s) => s.heard.has(id));
  return heard ? null : <span className="new" role="img" aria-label="안 들은 곡" title="안 들은 곡" />;
}
export const Issues = ({ track }: { track: Track }) =>
  track.issues?.length ? <p className="warn">{track.issues.join(', ')}</p> : null;
