// 유튜브 연결. node scripts/youtube.mjs login [이메일] [크롬 프로필] | status | upload <플리 id> ["2027-01-03 22:00" 한국 시간 예약]
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { get, login, publishTime, setThumbnail, upload, videoBody } from '../src/youtube.ts';

const [cmd, id] = process.argv.slice(2),
  LOG = 'data/youtube.json';
const sent = JSON.parse(await readFile(LOG, 'utf8').catch(() => '{}'));
async function status() {
  const c = (await get('channels', { part: 'snippet,statistics,contentDetails,status', mine: 'true' })).items?.[0];
  if (!c) throw new Error('이 계정에는 유튜브 채널이 없어요. 채널을 만든 계정으로 다시 로그인해 주세요.');
  console.log(
    `채널: ${c.snippet.title} ${c.snippet.customUrl ?? ''} (${c.id}) 구독자 ${c.statistics.subscriberCount}, 조회 ${c.statistics.viewCount}, 긴 영상 ${c.status.longUploadsStatus}`,
  );
  const list = await get('playlistItems', {
    part: 'contentDetails',
    playlistId: c.contentDetails.relatedPlaylists.uploads,
    maxResults: '20',
  }).catch((e) => {
    if (e.status === 404) return { items: [] };
    throw e;
  });
  if (!list.items.length) {
    console.log('아직 영상이 없어요.');
    return;
  }
  const { items } = await get('videos', {
    part: 'snippet,status,statistics,contentDetails,processingDetails',
    id: list.items.map((x) => x.contentDetails.videoId).join(','),
  });
  for (const v of items)
    console.log(
      JSON.stringify(
        {
          id: v.id,
          title: v.snippet.title,
          privacy: v.status.privacyStatus,
          upload: v.status.uploadStatus,
          reject: v.status.rejectionReason,
          processing: v.processingDetails?.processingStatus,
          duration: v.contentDetails.duration,
          definition: v.contentDetails.definition,
          blocked: v.contentDetails.regionRestriction,
          kids: v.status.selfDeclaredMadeForKids,
          category: v.snippet.categoryId,
          lang: v.snippet.defaultLanguage,
          tags: v.snippet.tags,
          thumb: !!v.snippet.thumbnails?.maxres,
          views: v.statistics?.viewCount,
          description: v.snippet.description,
        },
        null,
        1,
      ),
    );
}
try {
  if (cmd === 'login') {
    await login((url) => {
      console.log('브라우저에서 로그인해 주세요.');
      spawn(
        'powershell',
        [
          '-NoProfile',
          '-Command',
          "try { $a = @('--new-window', $env:LOGIN_URL); if ($env:LOGIN_PROFILE) { $a = @('--profile-directory=\"' + $env:LOGIN_PROFILE + '\"') + $a }; Start-Process chrome -ArgumentList $a } catch { Start-Process $env:LOGIN_URL }",
        ],
        {
          env: { ...process.env, LOGIN_URL: url, LOGIN_PROFILE: process.argv[4] ?? '' },
          stdio: 'ignore',
          windowsHide: true,
        },
      );
    }, id);
    await status();
  } else if (cmd === 'status') await status();
  else if (cmd === 'upload' && /^[0-9a-f-]{36}$/.test(id ?? '')) {
    if (sent[id]) throw new Error(`이미 올린 플리예요: https://youtu.be/${sent[id]}`);
    const when = process.argv[4],
      publishAt = when && publishTime(when);
    const dir = `data/projects/${id}`,
      p = JSON.parse(await readFile(`${dir}/project.json`, 'utf8'));
    if (!p.rendered) throw new Error('영상을 먼저 만들어 주세요.');
    const video = await upload(`${dir}/${p.rendered.playlist}`, videoBody(p, publishAt), (n) => console.log(`${n}%`));
    sent[id] = video;
    await writeFile(LOG, JSON.stringify(sent, null, 1));
    console.log(
      `${publishAt ? `${when}(한국 시간)에 공개되게 예약했어요` : '비공개로 올렸어요'}: https://youtu.be/${video}`,
    );
    if (p.cover) await setThumbnail(video, `${dir}/${p.cover}`);
  } else console.log('사용법: node scripts/youtube.mjs login | status | upload <플리 id> ["2027-01-03 22:00"]');
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
