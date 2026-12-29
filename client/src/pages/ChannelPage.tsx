import { External } from '../components/Button.tsx';
import { Connect } from '../modals/upload.tsx';
import { videoLine, watchUrl } from '../components/Playlist.tsx';
import { ago, count } from '../lib/format.ts';
import { studio } from '../state/studio.ts';

export function ChannelPage() {
  const channel = studio.use((s) => s.channel),
    error = studio.use((s) => s.channelError);
  if (!channel)
    return (
      <div className="wait">
        <img src="art/basset-sit.png" alt="" />
        <p>{error || '유튜브에서 가져오는 중이에요.'}</p>
        {error && <Connect />}
      </div>
    );
  const { videos } = channel,
    comments = channel.comments.filter((c) => !c.mine);
  const stats = {
    조회: videos.reduce((sum, v) => sum + v.views, 0),
    구독자: channel.subscribers,
    좋아요: videos.reduce((sum, v) => sum + v.likes, 0),
    '받은 댓글': comments.length,
  };
  return (
    <>
      <div className="title">
        <h1>내 채널</h1>
        {error && <Connect />}
        <External className="btn" href="https://studio.youtube.com">
          유튜브 스튜디오
        </External>
      </div>
      <p className="lead">
        {error || `${ago(channel.at)} 맞췄어요`}. 이 화면을 켜 두면 1분마다 새로 가져와요. 스튜디오의 실시간 조회수보다
        늦게 오를 수 있어요.
      </p>
      <dl className="stats">
        {Object.entries(stats).map(([label, n]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{count(n)}</dd>
          </div>
        ))}
      </dl>
      <div className="two">
        <section>
          <h2>영상</h2>
          <div className="soon">
            {videos.map((v) => (
              <External key={v.id} href={watchUrl(v.id)}>
                <img src={v.thumb} alt="" loading="lazy" />
                <span>
                  <b>{v.title}</b>
                  <small>
                    {v.short && '쇼츠, '}
                    {videoLine(v)}
                  </small>
                </span>
              </External>
            ))}
            {!videos.length && <p>아직 영상이 없어요.</p>}
          </div>
        </section>
        <section>
          <h2>댓글</h2>
          <div className="comments">
            {comments.map((c) => (
              <article key={c.id}>
                <b>{c.author}</b>
                <small>
                  {' '}
                  {ago(c.at)}
                  {c.replies > 0 && `, 답글 ${c.replies}`}
                </small>
                <p>{c.text}</p>
                <External href={`https://www.youtube.com/watch?v=${c.videoId}&lc=${c.id}`}>
                  {(videos.find((v) => v.id === c.videoId)?.title ?? '').slice(0, 40)}에서 답글 달기
                </External>
              </article>
            ))}
            {!comments.length && <p>아직 받은 댓글이 없어요. 장르 신청이 달리면 여기에 보여요.</p>}
          </div>
        </section>
      </div>
    </>
  );
}
