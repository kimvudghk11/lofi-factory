import { coverFile, drawDesigns, paintCover, shortFiles, used } from './cover.js';

const $ = (s) => document.querySelector(s), $main = $('#main'), $toast = $('#toast'), $layer = $('#layer'), audio = $('#audio');
const SOURCE = { 'suno-paid': 'Suno 유료 플랜에서 다운로드', 'suno-free': 'Suno 무료(상업 사용 불가)', 'stable-audio': 'Stable Audio', 'ace-step': 'ACE-Step(내 PC)', own: '직접 작곡하거나 연주', licensed: '라이선스 구매', unknown: '모름' };
const ICON = { copy: 'M9 9h11v11H9zM5 15H4V4h11v1', save: 'M12 4v11M7 11l5 5 5-5M5 20h14', home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', heart: 'M12 20.5S3.5 15.6 3.5 9.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.4C20.5 15.6 12 20.5 12 20.5z', x: 'M5 5l14 14M19 5L5 19', play: 'M7 4l13 8-13 8z', pause: 'M8 4v16M16 4v16', next: 'M5 4l10 8-10 8zM18 4v16', prev: 'M19 4L9 12l10 8zM6 4v16', plus: 'M12 4v16M4 12h16', star: 'M12 3l2.7 6 6.3.6-4.8 4.3 1.5 6.3-5.7-3.4-5.7 3.4 1.5-6.3L3 9.6 9.3 9z', chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2', more: 'M5 12h.01M12 12h.01M19 12h.01', up: 'M12 20V5M5 12l7-7 7 7', down: 'M12 4v15M5 12l7 7 7-7', chat: 'M4 5h16v11H11l-5 4v-4H4z' };
const COLORS = ['#ffd35c', '#9cc3f2', '#ff9f93', '#c8b6f7', '#8fd0b5', '#ffb876'], CAST = ['basset', 'shiba', 'terrier'];
const EXAMPLES = ['비 그친 저녁, 창문 열고 커피 마시는 느낌', '일하기 싫은 월요일에 고개 까딱이게', '눈 오는 밤 따뜻한 방에서 책 읽는 느낌'];
const TABS = { make: '만들기', pick: '듣고 고르기', order: '순서', publish: '올리기' };
const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };
const heard = new Set(store('heard') ?? []);
let state, project = null, playing = null, engineOn = null, jobs = [], seen = '', toastTimer, lastOut = null;
let deck = null, sample = store('sample') === true, from = 0, startAt = 0, filter = 'all';
let stamp = Date.now(), designs = null;
let yt = null, ytError = '';
let draft = { feeling: '', minutes: 60, idea: null, title: '', busy: false }, refining = '';

/** 글자는 모두 textContent로 들어간다. 영상 제목 같은 바깥 글자가 HTML로 해석되지 않는다. */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter((x) => x !== null && x !== undefined && x !== false));
  if (tag === 'select' && props.value !== undefined) el.value = props.value;
  return el;
}
function icon(n) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', `i-${n}`); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICON[n]); s.append(p); return s;
}
const btn = (label, onclick, cls = '', more = {}) => h('button', { type: 'button', class: `btn ${cls}`, onclick, ...more }, label);
const round = (name, label, onclick, cls = '', more = {}) => h('button', { type: 'button', class: `round ${cls}`, 'aria-label': label, title: label, onclick, ...more }, icon(name));
const link = (label, href, cls = '', more = {}) => h('a', { class: `btn ${cls}`, href, ...more }, label);
const face = () => h('img', { class: 'face', src: 'art/basset-face.png', alt: '' });
function toast(msg, err = false) {
  clearTimeout(toastTimer); $toast.textContent = msg; $toast.className = err ? 'err' : '';
  toastTimer = setTimeout(() => { $toast.textContent = ''; }, err ? 8000 : 2600);
}
async function api(method, path, body) {
  const r = await fetch('/api/' + path, { method, body: body === undefined || body instanceof Blob ? body : JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  return j;
}
/** 누른 동안 버튼을 잠그고 실패를 알린다. */
const act = (fn) => async (e) => {
  const b = e?.currentTarget; if (b instanceof HTMLButtonElement) b.disabled = true;
  try { await fn(e); } catch (x) { toast(x.message, true); } finally { if (b instanceof HTMLButtonElement) b.disabled = false; }
};
const mins = (s) => { const m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`; };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const field = (name, input) => h('label', {}, name, input);
const copy = (text) => act(async () => { await navigator.clipboard.writeText(text); toast('복사했어요'); });
const about = (t) => [clock(t.duration), t.bpm && `${t.bpm} BPM`, t.key].filter(Boolean).join(', ');
const at = (p, tab) => `#/p/${p.id}/${tab}`;
/** 한 플리의 곡은 모두 그 플리 표지로 보여 준다. */
const art = (p) => h('img', { src: thumb(p), alt: '', loading: 'lazy' });
const by = (p, s) => p.tracks.filter((t) => t.status === s);
const jobsOf = (id) => jobs.filter((j) => j.projectId === id && ['queued', 'running'].includes(j.state));
/** 플리마다 지금 하는 일과 기다리는 일. 영상과 곡은 함께 돌아가서 두 줄이 될 수도 있다. */
const workLines = (id) => jobsOf(id).sort((a, b) => (b.kind === 'render') - (a.kind === 'render')).map((j) => {
  const what = j.kind === 'render' ? '영상' : '곡', turn = /\((\d+\/\d+)\)$/.exec(j.step)?.[1];
  if (j.state === 'running') return { text: `${what} 만드는 중 ${turn ?? `${Math.floor(j.pct)}%`}`, pct: j.pct };
  return { text: j.local && engineOn === false ? '엔진을 켜면 곡을 만들어요' : `${what} 만들 차례 기다리는 중` };
});
const workBox = (id) => h('span', { class: 'work', 'data-work': id });
/** 화면 전체를 다시 그리지 않고 진행률만 바꾼다. */
function showWork() {
  for (const el of document.querySelectorAll('[data-work]')) {
    const lines = workLines(el.dataset.work), key = JSON.stringify(lines); if (el.dataset.now === key) continue;
    el.dataset.now = key; el.replaceChildren(...lines.map((l) => h('span', { class: l.pct === undefined ? '' : 'on' }, l.text, l.pct === undefined ? null : h('progress', { max: 100, value: l.pct, 'aria-label': l.text }))));
  }
}
const rendering = (id) => jobsOf(id).find((j) => j.kind === 'render');

// ---- 아래 플레이어. 듣던 목록(deck)을 따로 들고 있어서 다른 플리나 화면을 열어도 이어서 나온다.
function play(t, p = project, ids = null, out = false) {
  if (ids || deck?.p.id !== p.id || !deck.ids.includes(t.id)) deck = { p, out, ids: ids ?? p.tracks.filter((x) => x.status !== 'rejected' || x.id === t.id).map((x) => x.id) };
  if (playing?.id !== t.id) { playing = { ...t, pid: p.id }; from = 0; startAt = 0; audio.src = `/files/${p.id}/${t.file}`; }
  audio.play().catch((e) => { if (e.name !== 'AbortError') toast('재생할 수 없는 곡이에요', true); });
  mark();
}
const nowTrack = () => playing && deck?.p.tracks.find((x) => x.id === playing.id);
/** 듣던 목록에서 앞뒤 곡으로 간다. 뺀 곡은 건너뛴다. 갈 곡이 없으면 false. */
function step(d) {
  if (!playing || !deck) return false;
  for (let k = deck.ids.indexOf(playing.id) + d; k >= 0 && k < deck.ids.length; k += d) {
    const t = deck.p.tracks.find((x) => x.id === deck.ids[k]);
    if (t && (deck.out || t.status !== 'rejected')) { play(t, deck.p); return true; }
  }
  return false;
}
/** 플리를 열지 않고 바로 튼다. */
async function playList(id) {
  if (deck?.p.id === id && playing) return toggle();
  const p = await api('GET', `projects/${id}`), t = p.tracks.find((x) => x.status !== 'rejected');
  if (t) play(t, p); else toast('아직 들을 곡이 없어요');
}
async function toggle() {
  if (playing) return void (audio.paused ? audio.play() : audio.pause());
  const id = project?.tracks.length ? project.id : state.projects.find((p) => p.count)?.id;
  if (id) await playList(id); else toast('아직 들을 곡이 없어요');
}
const jump = (d) => { if (playing) { audio.currentTime = Math.max(0, Math.min(playing.duration - 1, audio.currentTime + d)); from = audio.currentTime; tick(); } };
function setSample(on) { sample = on; store('sample', on); from = audio.currentTime; document.querySelectorAll('[data-sample]').forEach((b) => b.setAttribute('aria-checked', String(on))); toast(on ? '곡마다 가운데 30초만 듣고 넘어가요' : '처음부터 끝까지 들어요'); }
function mark() {
  const on = !audio.paused;
  document.querySelectorAll('[data-track]').forEach((el) => el.classList.toggle('on', el.dataset.track === playing?.id));
  document.querySelectorAll('[data-icon]').forEach((el) => el.replaceChildren(icon(el.dataset.icon === playing?.id && on ? 'pause' : 'play')));
  document.querySelectorAll('[data-list]').forEach((el) => el.replaceChildren(icon(el.dataset.list === deck?.p.id && on ? 'pause' : 'play')));
  $('#play').replaceChildren(icon(on ? 'pause' : 'play')); $('#play').setAttribute('aria-label', on ? '멈춤' : '재생');
  if (!playing) return;
  $('#nowName').textContent = playing.name; $('#nowArt').src = thumb(deck.p);
  const t = nowTrack(); $('#nowLink').href = `#/p/${playing.pid}/pick`;
  $('#nowVotes').replaceChildren(...(t ? [round('heart', '좋아요', act(() => vote(t, 'accepted', deck.p)), t.status === 'accepted' ? 'loved' : '', { 'aria-pressed': String(t.status === 'accepted') }), round('x', '별로예요', act(() => vote(t, 'rejected', deck.p)), '', { 'aria-pressed': String(t.status === 'rejected') })] : []));
  if (navigator.mediaSession) navigator.mediaSession.metadata = new MediaMetadata({ title: playing.name, artist: 'woof groove', artwork: [{ src: thumb(deck.p) }] });
}
function tick() {
  if (!playing) return;
  $('#nowTime').textContent = `${clock(audio.currentTime)} / ${clock(playing.duration)}, ${deck.p.title}`;
  $('#seek').value = (audio.currentTime / playing.duration) * 1000;
  if (audio.paused) return;
  if (audio.currentTime - from > 15 && !heard.has(playing.id)) { heard.add(playing.id); store('heard', [...heard].slice(-2000)); document.querySelectorAll(`[data-track="${playing.id}"] .new`).forEach((x) => x.remove()); }
  store('last', { pid: playing.pid, id: playing.id, t: audio.currentTime });
  if (sample && audio.currentTime - from >= 30 && !step(1)) audio.pause();
}
setInterval(() => { if (!audio.paused) tick(); }, 500);
for (const ev of ['play', 'pause']) audio.addEventListener(ev, () => { mark(); tick(); });
audio.addEventListener('ended', () => step(1));
audio.addEventListener('loadedmetadata', () => { if (startAt) audio.currentTime = startAt; else if (sample) audio.currentTime = audio.duration * .35; from = audio.currentTime; startAt = 0; tick(); });
$('#prev').append(icon('prev')); $('#next').append(icon('next'));
$('#play').onclick = toggle; $('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1);
$('#seek').oninput = (e) => { if (playing) { audio.currentTime = (e.target.value / 1000) * playing.duration; from = audio.currentTime; tick(); } };
audio.volume = (store('volume') ?? 80) / 100; $('#vol').value = audio.volume * 100; $('#vol').oninput = (e) => { audio.volume = e.target.value / 100; store('volume', +e.target.value); };
// 게임하면서 키보드의 재생, 다음 곡 단추로 넘길 수 있다.
for (const [k, f] of [['play', toggle], ['pause', toggle], ['nexttrack', () => step(1)], ['previoustrack', () => step(-1)]]) navigator.mediaSession?.setActionHandler(k, f);

async function vote(t, status, p = project) {
  const next = t.status === status ? 'candidate' : status;
  await api('PATCH', `projects/${p.id}/tracks/${t.id}`, { status: next, ...(next === 'rejected' ? {} : { why: [] }) });
  t.status = next; const same = deck?.p.id === p.id && deck.p.tracks.find((x) => x.id === t.id); if (same) same.status = next;
  lastOut = next === 'rejected' ? t.id : lastOut === t.id ? null : lastOut;
  // 좋아요는 듣던 곡을 끊지 않고, 별로예요만 다음 곡으로 넘긴다.
  if (next === 'rejected' && playing?.id === t.id && !deck.out && !step(1)) audio.pause();
  await draw();
}
addEventListener('keydown', (e) => {
  const on = (q) => e.target instanceof Element && e.target.closest(q);
  if (e.key === 'Escape' && $layer.firstChild) return close();
  if ($layer.firstChild || on('input,select,textarea') && e.target.type !== 'range' || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase(), t = nowTrack();
  if (e.code === 'Space' && !on('button,a,summary')) { e.preventDefault(); act(toggle)(); }
  else if (key === 'a' && t) act(() => vote(t, 'accepted', deck.p))();
  else if (key === 'x' && t) act(() => vote(t, 'rejected', deck.p))();
  else if (key === 'n') step(1);
  else if (key === 'b') step(-1);
  else if (key === 'arrowright' && !on('input')) jump(10);
  else if (key === 'arrowleft' && !on('input')) jump(-10);
});

// ---- 모달
let opener;
function modal(title, ...body) {
  opener = document.activeElement;
  const box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' }, h('div', { class: 'mh' }, h('h2', {}, title), round('x', '닫기', close)), h('div', { class: 'mb' }, body));
  $layer.replaceChildren(box); box.focus();
}
function close() { $layer.replaceChildren(); opener?.focus?.(); }
$layer.addEventListener('mousedown', (e) => { if (e.target === $layer) close(); });
const end = (label, fn, cls = 'go') => h('div', { class: 'line end' }, btn('취소', close), btn(label, act(async (e) => { await fn(e); }), cls));

function trackModal(p, t) {
  const name = h('input', { value: t.name, maxlength: 80 }), source = h('select', { value: t.source }, state.sources.map((s) => h('option', { value: s }, SOURCE[s]))), note = h('input', { value: t.note, maxlength: 500, placeholder: '예: 베이스를 직접 연주했어요' });
  modal('곡 정보', field('곡 이름', name), field('출처', source), field('내가 한 작업이나 증빙', note), h('p', { class: 'lead' }, about(t)), t.issues?.length ? h('p', { class: 'warn' }, t.issues.join(', ')) : null,
    t.prompt ? h('details', {}, h('summary', {}, '이 곡을 만든 영어 프롬프트'), h('p', { class: 'en' }, t.prompt)) : null,
    end('저장', async () => { await api('PATCH', `projects/${p.id}/tracks/${t.id}`, { name: name.value, source: source.value, note: note.value }); close(); await draw(); toast('저장했어요'); }));
}
function fileModal(p) {
  const files = h('input', { type: 'file', multiple: true, accept: '.mp3,.wav,.flac,.m4a' }), source = h('select', { value: 'own' }, state.sources.map((s) => h('option', { value: s }, SOURCE[s])));
  modal('내 음악 넣기', field('음악 파일', files), field('어디서 온 곡이에요?', source), h('p', { class: 'lead' }, `이번 달 Suno 유료 곡은 ${state.sunoThisMonth}개예요.`), end('넣기', async () => {
    if (!files.files.length) throw new Error('음악 파일을 골라 주세요');
    const fails = [];
    for (const f of files.files) try { toast(`${f.name} 살펴보는 중`); await api('POST', `projects/${p.id}/tracks?source=${source.value}&name=${encodeURIComponent(f.name)}`, f); } catch (x) { fails.push(x.message); }
    close(); await draw(); fails.length ? toast(fails.join(' / '), true) : toast('곡을 넣었어요');
  }));
}
function moreModal(p) {
  const count = h('input', { type: 'number', min: 1, max: 60, value: 6 }), engine = h('select', {}, state.engines.map((e) => h('option', { value: e.key }, `${e.label}, ${e.costPerTrack ? `곡당 약 $${e.costPerTrack}` : '무료'}`)));
  modal('곡 더 만들기', field('몇 곡 만들까요?', count), field('음악 엔진', engine), h('p', { class: 'lead' }, '내 PC에서는 한 곡에 3분쯤 걸려요. 게임할 때는 왼쪽 아래에서 엔진을 꺼 주세요.'), end('만들기', async () => {
    const e = state.engines.find((x) => x.key === engine.value), n = Number(count.value);
    if (e.costPerTrack && !confirm(`${n}곡에 약 $${(n * e.costPerTrack).toFixed(2)}가 들어요. 만들까요?`)) return;
    await generate(p.id, n, e.key); close(); await draw();
  }));
}
/** 쇼츠마다 다른 그림을 새로 그려 보낸다. */
async function sendShortArt(p) {
  const files = await shortFiles(p.title, by(p, 'accepted').slice(0, 3).map((t) => t.name));
  for (const [i, f] of files.entries()) await api('POST', `projects/${p.id}/shortart?n=${i + 1}`, f);
  stamp = Date.now();
}
function renderModal(p) {
  modal('영상을 만들까요?', h('p', {}, `고른 ${by(p, 'accepted').length}곡(${mins(p.seconds)})으로 긴 영상 하나와 쇼츠를 만들어요. 7분쯤 걸리고, 곡을 만드는 중에도 함께 만들어요. 게임이 조금 버벅일 수 있어요.`),
    end('영상 만들기', async () => { await sendShortArt(p); await api('POST', `projects/${p.id}/render`); close(); await poll(); await draw(); }));
}
function jobsModal() {
  const live = jobs.filter((j) => ['queued', 'running'].includes(j.state)), done = jobs.filter((j) => ['done', 'failed'].includes(j.state)).slice(-5).reverse();
  modal('작업 목록', live.length || done.length ? [...live, ...done].map((j) => h('div', { class: `job ${j.state}` }, h('b', {}, j.title), h('small', {}, { queued: j.local && !engineOn ? '엔진을 켜면 이어서 만들어요' : `기다리는 중: ${j.step}`, running: j.step, done: j.kind === 'render' ? '영상을 만들었어요' : '곡을 만들었어요', failed: `실패: ${j.error}` }[j.state]),
    j.state === 'running' ? h('progress', { max: 100, value: j.pct }) : null, live.includes(j) && !(j.kind === 'render' && j.state === 'running') ? btn('빼기', act(async () => { await api('DELETE', `jobs/${j.id}`); await poll(); jobsModal(); })) : null)) : h('p', {}, '지금은 작업이 없어요.'));
}
function refModal() {
  const box = h('textarea', { rows: 4, placeholder: 'https://www.youtube.com/watch?v=...\n한 줄에 하나씩' });
  modal('참고 영상 넣기', field('유튜브 주소', box), h('p', { class: 'lead' }, '제목에서 장르와 분위기만 읽어요. 소리는 가져오지 않아요.'), end('넣기', async () => {
    const urls = box.value.split(/\s+/).filter(Boolean), fails = [];
    if (!urls.length) throw new Error('주소를 넣어 주세요');
    for (const url of urls) try { await api('POST', 'references', { url }); } catch (x) { fails.push(`${url}: ${x.message}`); }
    close(); await draw(); toast(fails.length ? fails.join(' / ') : `${urls.length}개를 넣었어요`, fails.length > 0);
  }));
}

// ---- 만들기
/** 무료 엔진이 꺼져 있으면 켠다. 켜지는 동안 곡이 실패하지 않게 기다린다. */
async function wakeEngine() {
  if ((await api('GET', 'jobs')).engineOn) return;
  await api('POST', 'engine', { on: true });
  for (let i = 0; i < 90; i++) {
    toast('음악 엔진을 켜고 있어요. 1분쯤 걸려요');
    await new Promise((r) => setTimeout(r, 2000));
    if ((await api('GET', 'jobs')).engineOn) return;
  }
  throw new Error('음악 엔진이 켜지지 않았어요. engines 폴더의 engine.log를 봐 주세요.');
}
async function generate(id, count, engine = 'ace-step') {
  if (engine === 'ace-step') await wakeEngine();
  await api('POST', `projects/${id}/generate`, { engine, count }); await poll(); toast(`${count}곡을 만들게요`);
}
function promptBox(placeholder, onsend, { large = false, value = '', tools = [] } = {}) {
  const ta = h('textarea', { rows: large ? 3 : 2, maxlength: 300, placeholder, 'aria-label': placeholder, value });
  const form = h('form', { class: `prompt ${large ? 'large' : ''}`, onsubmit: (e) => { e.preventDefault(); const t = ta.value.trim(); if (t.length < 2) return toast('느낌을 한 줄만 적어 주세요'); onsend(t); } }, ta, h('div', { class: 'tools' }, tools, h('button', { class: 'send', 'aria-label': '보내기' }, icon('up'))));
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  return form;
}
const mine = (t) => h('p', { class: 'bub me' }, t), reply = (...x) => h('div', { class: 'turn' }, face(), h('div', { class: 'bub' }, x));
const english = (d) => d ? h('details', {}, h('summary', {}, '음악 엔진에 보내는 영어 보기'), h('p', { class: 'en' }, `${d.base}. ${d.leads.join(', ')}. ${d.feels.join(', ')}. ${d.bpm[0]}~${d.bpm[1]} BPM`)) : null;

async function think(feeling) {
  Object.assign(draft, { feeling, idea: null, title: '', busy: true }); await draw();
  try { draft.idea = await api('POST', 'ideas', { feeling }); draft.title = draft.idea.titles[0]; } catch (x) { toast(x.message, true); }
  draft.busy = false; if (page() === 'new') await draw();
}
function fresh() {
  if (!draft.busy && !draft.idea) {
    const len = h('select', { class: 'tool', 'aria-label': '길이', value: String(draft.minutes), onchange: (e) => { draft.minutes = +e.target.value; } }, [60, 120, 180].map((m) => h('option', { value: String(m) }, `${m / 60}시간`)));
    const box = promptBox('떠오르는 느낌을 그대로 적어 주세요', think, { large: true, value: draft.feeling, tools: [len] });
    return h('div', { class: 'blank' }, h('img', { class: 'hero-dog', src: 'art/basset-sit.png', alt: '헤드폰을 쓰고 앉은 바셋하운드' }), h('h1', {}, '오늘은 어떤 플리 만들까요?'), box,
      h('div', { class: 'ex' }, EXAMPLES.map((x) => h('button', { type: 'button', onclick: () => { const t = box.querySelector('textarea'); t.value = x; t.focus(); } }, x))));
  }
  const i = draft.idea, own = h('input', { maxlength: 60, placeholder: '직접 쓰기', 'aria-label': '제목 직접 쓰기', value: i && !i.titles.includes(draft.title) ? draft.title : '', oninput: (e) => { draft.title = e.target.value; document.querySelectorAll('.covers5 [aria-pressed]').forEach((b) => b.setAttribute('aria-pressed', 'false')); } });
  const start = act(async () => {
    if (!draft.title.trim()) throw new Error('제목을 골라 주세요');
    const p = await api('POST', 'projects', { title: draft.title, line: i.line, feeling: draft.feeling, understood: i.understood, direction: i.direction, pitch: i.pitch, targetMinutes: draft.minutes });
    draft = { feeling: '', minutes: 60, idea: null, title: '', busy: false };
    // 표지는 새 플리마다 자동으로 다르게 만든다. 실패해도 플리는 그대로 쓴다.
    try { const [d] = drawDesigns(1, p.title); await api('POST', `projects/${p.id}/cover`, await coverFile(d, p.title)); used(d.scene); } catch (x) { toast(x.message, true); }
    location.hash = at(p, 'make');
    generate(p.id, 6).then(draw).catch((x) => toast(x.message, true));
  });
  return h('div', { class: 'studio' }, h('section', { class: 'chat', 'aria-label': '대화' }, h('div', { class: 'log' }, mine(draft.feeling), i ? reply(h('b', {}, '이렇게 이해했어요'), h('p', {}, i.understood), english(i.direction)) : reply('느낌을 소리로 바꾸는 중이에요. 10초쯤 걸려요.')),
    draft.busy ? null : promptBox('느낌을 고쳐서 다시 보내기', think, { value: draft.feeling })),
  h('section', { class: 'result', 'aria-label': '결과물' }, i ? [h('header', {}, h('h2', {}, '제목을 골라 주세요')), h('div', { class: 'covers5' }, i.titles.map((t, n) => h('button', { type: 'button', style: `background:${COLORS[n]}`, 'aria-pressed': String(draft.title === t), onclick: () => { draft.title = t; draw(); } }, h('img', { src: `art/${CAST[n % 3]}.png`, alt: '' }), h('b', {}, t))),
    h('button', { type: 'button', class: 'again', onclick: () => think(draft.feeling) }, icon('plus'), '다른 제목 5개')), h('footer', {}, h('div', { style: 'flex:1;min-width:160px' }, own), btn('이 제목으로 곡 만들기', start, 'go'))]
    : h('div', { class: 'wait' }, h('img', { src: 'art/basset-sit.png', alt: '' }), h('p', {}, '제목 5개를 고르고 있어요'))));
}

function tile(p, t) {
  return h('article', { class: `tile ${t.status}`, 'data-track': t.id }, h('button', { type: 'button', class: 'art', 'aria-label': `${t.name} 재생`, onclick: () => (playing?.id === t.id ? toggle() : play(t)) }, art(p), heard.has(t.id) ? null : h('span', { class: 'new', role: 'img', 'aria-label': '안 들은 곡', title: '안 들은 곡' }), h('span', { class: 'round', 'data-icon': t.id }, icon('play'))),
    h('div', { class: 'tt' }, h('b', {}, t.name), h('small', {}, about(t))), h('div', { class: 'acts' }, round('heart', `${t.name} 좋아요`, act(() => vote(t, 'accepted')), t.status === 'accepted' ? 'loved' : '', { 'aria-pressed': String(t.status === 'accepted') }), round('x', `${t.name} 별로예요`, act(() => vote(t, 'rejected')), '', { 'aria-pressed': String(t.status === 'rejected') })),
    t.issues?.length ? h('p', { class: 'warn' }, t.issues.join(', ')) : null);
}
function make(p) {
  const live = jobsOf(p.id).filter((j) => j.kind === 'generate'), run = live.find((j) => j.state === 'running'), ahead = jobs.find((j) => j.state === 'running' && j.projectId !== p.id);
  const turns = p.chat?.length ? p.chat : [{ said: p.theme || p.title, understood: '예전 방식으로 만든 플리예요. 바꾸고 싶은 점을 말하면 다음 곡부터 새 느낌으로 만들게요.' }];
  const send = async (text) => {
    refining = text; await draw();
    try { await api('POST', `projects/${p.id}/refine`, { text }); toast('다음 곡부터 이렇게 만들게요'); } catch (x) { toast(x.message, true); }
    refining = ''; await draw();
  };
  const list = [...p.tracks].reverse().sort((a, b) => (a.status === 'rejected') - (b.status === 'rejected'));
  return h('div', { class: 'studio' }, h('section', { class: 'chat', 'aria-label': '대화' }, h('div', { class: 'log' }, turns.map((t, i) => [mine(t.said), reply(i === 0 && t.understood ? h('b', {}, '이렇게 이해했어요') : null, h('p', {}, t.understood), i === turns.length - 1 ? english(p.direction) : null)]),
    refining ? [mine(refining), reply('소리를 바꾸는 중이에요. 10초쯤 걸려요.')] : null), promptBox('예: 색소폰 더 많이, 조금 더 신나게', send, { tools: [h('button', { type: 'button', class: 'tool', onclick: () => fileModal(p) }, icon('plus'), '내 음악')] })),
  h('section', { class: 'result', 'aria-label': '만든 곡' }, h('header', {}, h('div', {}, h('h2', {}, `${p.tracks.length}곡 만들었어요`), h('small', {}, run ? `지금 만드는 곡: ${run.step}` : live.length ? `${ahead ? `${ahead.title} 다음에 ` : '곧 '}이어서 만들어요` : `좋아요 ${by(p, 'accepted').length}곡, 1시간이면 ${p.needed}곡쯤 필요해요`)),
    h('div', { class: 'line' }, live.length ? btn('작업 목록', jobsModal) : null, p.auto ? null : btn('알아서 채우기', act(async () => { await wakeEngine(); await api('PATCH', `projects/${p.id}`, { auto: true }); await draw(); toast(`${mins(p.targetMinutes * 120)} 분량이 모일 때까지 만들게요`); })), btn('더 만들기', () => moreModal(p)))),
  p.autoError ? h('p', { class: 'warn', style: 'padding:12px 20px' }, p.autoError) : null,
  h('div', { class: 'tiles' }, run ? h('article', { class: 'tile busy' }, h('div', { class: 'art' }, art(p), h('span', { class: 'round' }, icon('clock'))), h('div', { class: 'tt' }, h('b', {}, run.step), h('small', {}, '만드는 중, 3분쯤 걸려요'))) : null, list.map((t) => tile(p, t)),
    !run && !list.length ? h('p', {}, live.length ? '앞 작업이 끝나면 여기에 곡이 하나씩 쌓여요.' : '아직 곡이 없어요. 더 만들기를 눌러 주세요.') : null),
  p.tracks.length ? h('footer', {}, h('p', {}, `안 고른 곡이 ${by(p, 'candidate').length}개 있어요`), link('듣고 고르기', at(p, 'pick'), 'go')) : null));
}

// ---- 듣고 고르기
const FILTERS = { all: ['전체', () => true], new: ['안 들은 곡', (t) => t.status !== 'rejected' && !heard.has(t.id)], good: ['좋아요', (t) => t.status === 'accepted'], out: ['뺀 곡', (t) => t.status === 'rejected'] };
function hero(p, locked) {
  const good = by(p, 'accepted').length, goal = p.targetMinutes * 60;
  return h('div', { class: 'heropl' }, h('img', { src: thumb(p), alt: '' }), h('div', {}, h('h1', {}, p.title),
    h('p', { class: 'meta' }, `${p.tracks.length}곡 중 ${good}곡 골랐어요. `, p.seconds >= goal ? `${mins(goal)}을 채웠어요` : `${mins(goal)}까지 ${Math.max(1, p.needed - good)}곡쯤 남았어요`),
    h('progress', { max: goal, value: p.seconds, 'aria-label': '고른 길이' }),
    h('div', { class: 'line' }, uploaded(p) ? h('a', { href: watch(uploaded(p).id), ...out }, badge(uploaded(p))) : null, btn(p.keep ? '보관함에서 꺼내기' : '보관', keepIt(p, !p.keep), 'plain', { disabled: locked }))));
}
function pick(p) {
  const wait = by(p, 'candidate'), gone = p.tracks.find((x) => x.id === lastOut);
  if (!p.tracks.length) return h('div', { class: 'wait' }, h('img', { src: 'art/basset-sit.png', alt: '' }), h('b', {}, '아직 들을 곡이 없어요'), h('p', {}, jobsOf(p.id).length ? engineOn ? '앞 곡이 끝나면 만들기 시작해요.' : '음악 엔진을 켜면 이어서 만들어요.' : '먼저 곡을 만들어 주세요.'), link('만들기로 가기', at(p, 'make'), 'go'));
  const list = p.tracks.filter((t) => FILTERS[filter][1](t) || filter === 'new' && t.id === playing?.id), ids = list.filter((t) => filter === 'out' || t.status !== 'rejected').map((t) => t.id);
  const start = (t) => playing?.id === t.id ? toggle() : play(t, p, ids.includes(t.id) ? ids : null, filter === 'out');
  const first = list.find((t) => ids.includes(t.id) && !heard.has(t.id)) ?? list.find((t) => ids.includes(t.id));
  const why = (w) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(!!gone.why?.includes(w)), onclick: act(async () => { const s = new Set(gone.why ?? []); s.has(w) ? s.delete(w) : s.add(w); await api('PATCH', `projects/${p.id}/tracks/${gone.id}`, { why: [...s] }); await draw(); }) }, w);
  const full = p.seconds >= p.targetMinutes * 60;
  return h('div', { class: 'pick' },
    h('div', { class: 'bar' },
      first ? h('button', { type: 'button', class: 'round solid big-play', 'data-list': p.id, 'aria-label': `${p.title} 이어 듣기`, title: '안 들은 곡부터 이어 들어요', onclick: act(() => playing && deck?.p.id === p.id ? toggle() : play(first, p, ids, filter === 'out')) }, icon('play')) : null,
      h('button', { type: 'button', class: 'switch', role: 'switch', 'data-sample': true, 'aria-checked': String(sample), title: '곡마다 가운데 30초만 듣고 넘어가요', onclick: () => setSample(!sample) }, '맛보기'),
      h('select', { class: 'pickview', 'aria-label': '보여 줄 곡', value: filter, onchange: (e) => { filter = e.target.value; const u = $('.songs'); if (u) u.scrollTop = 0; draw(); } }, Object.entries(FILTERS).map(([k, [label, f]]) => h('option', { value: k }, `${label} ${p.tracks.filter(f).length}`))),
      full ? link('순서 정하기', at(p, 'order'), 'go') : wait.length ? btn('나머지 알아서 채우기', act(async () => { await api('POST', `projects/${p.id}/autopick`); await draw(); toast('검사를 통과한 곡으로 채웠어요. 듣고 바꿔 주세요'); })) : null),
    gone?.status === 'rejected' ? h('div', { class: 'why' }, h('p', {}, `${gone.name}, 뭐가 별로였어요?`), state.why.map(why), h('button', { type: 'button', class: 'undo', onclick: act(() => vote(gone, 'rejected')) }, '되돌리기')) : null,
    list.length ? h('div', { class: 'cols', 'aria-hidden': 'true' }, h('span', {}, '#'), h('span', {}, '제목'), h('span', {}, '빠르기'), h('span', {}, '길이')) : null,
    list.length ? h('ul', { class: 'songs' }, list.map((t, i) => h('li', { 'data-track': t.id, class: t.status },
      h('button', { type: 'button', class: 'song', 'aria-label': `${t.name} 재생`, onclick: () => start(t) }, h('span', { class: 'no' }, String(i + 1)), h('span', { class: 'pic' }, art(p), h('i', { 'data-icon': t.id }, icon('play'))), h('span', { class: 'tt' }, h('b', {}, t.name, heard.has(t.id) ? null : h('span', { class: 'new', role: 'img', 'aria-label': '안 들은 곡', title: '안 들은 곡' })), h('small', { class: 'mini' }, about(t)), t.issues?.length ? h('small', { class: 'warn' }, t.issues.join(', ')) : null), h('span', { class: 'num' }, t.bpm ? `${t.bpm} BPM` : ''), h('span', { class: 'num' }, clock(t.duration))),
      round('heart', `${t.name} 좋아요`, act(() => vote(t, 'accepted')), t.status === 'accepted' ? 'loved' : '', { 'aria-pressed': String(t.status === 'accepted') }), round('x', `${t.name} 별로예요`, act(() => vote(t, 'rejected')), '', { 'aria-pressed': String(t.status === 'rejected') }), round('more', `${t.name} 정보`, () => trackModal(p, t))))) : h('p', { class: 'lead' }, '여기에는 곡이 없어요.'));
}

// ---- 순서
function order(p, locked) {
  const list = by(p, 'accepted'); let drag = null;
  if (!list.length) return h('div', {}, h('p', { class: 'lead' }, '아직 고른 곡이 없어요.'), link('듣고 고르기', at(p, 'pick'), 'go'));
  const save = async (ids) => { await api('PATCH', `projects/${p.id}`, { order: [...ids, ...p.tracks.filter((t) => t.status !== 'accepted').map((t) => t.id)] }); await draw(); };
  const move = (id, to) => { const ids = list.map((t) => t.id).filter((x) => x !== id); ids.splice(to, 0, id); return save(ids); };
  const flow = () => { const left = [...list], out = [left.shift()]; while (left.length) { const last = out.at(-1).bpm ?? 90; left.sort((a, b) => Math.abs((a.bpm ?? 90) - last) - Math.abs((b.bpm ?? 90) - last)); out.push(left.shift()); } return save(out.map((t) => t.id)); };
  return [h('p', { class: 'lead' }, `첫 곡이 제일 중요해요. 가장 좋은 곡을 맨 위로 올려 주세요. 지금 ${mins(p.seconds)}이에요.`),
    h('ol', { class: 'tracks' }, list.map((t, i) => h('li', { 'data-track': t.id, draggable: String(!locked), ondragstart: () => { drag = t.id; }, ondragover: (e) => { e.preventDefault(); e.currentTarget.classList.add('over'); }, ondragleave: (e) => e.currentTarget.classList.remove('over'), ondrop: act(async (e) => { e.preventDefault(); if (drag && drag !== t.id) await move(drag, i); }) },
      h('span', { class: 'n' }, String(i + 1)), h('button', { type: 'button', class: 'round', 'data-icon': t.id, 'aria-label': `${t.name} 재생`, onclick: () => (playing?.id === t.id ? toggle() : play(t)) }, icon('play')), h('div', {}, h('b', {}, t.name), h('small', {}, clock(t.duration))), h('small', {}, t.bpm ? `${t.bpm} BPM` : ''),
      h('span', { class: 'line', style: 'flex-wrap:nowrap;gap:0' }, round('up', `${t.name} 위로`, act(() => move(t.id, i - 1)), '', { disabled: locked || !i }), round('down', `${t.name} 아래로`, act(() => move(t.id, i + 1)), '', { disabled: locked || i === list.length - 1 })), round('more', `${t.name} 정보`, () => trackModal(p, t))))),
    h('div', { class: 'line gap' }, btn('빠르기가 이어지게 정렬', act(flow), '', { disabled: locked }), link('표지와 영상 만들기', at(p, 'publish'), 'go'))];
}

// ---- 올리기: 표지, 영상, 붙여 넣을 글을 한 화면에서 끝낸다
const PINNED = `What should the next playlist sound like? 🎧
Drop a genre, a mood or a moment below (rainy bus ride, late night coding, sunday cleaning...) and I'll pick from your comments.

다음 플리는 어떤 느낌이면 좋을까요? 듣고 싶은 장르나 분위기를 댓글로 남겨 주세요. 골라서 만들어 볼게요!`;
const coverUrl = (p) => `/files/${p.id}/${p.cover}?v=${stamp}`;
/** 표지를 바꾸면 영상을 다시 만들어야 한다. 만들어 둔 영상이 있으면 먼저 묻는다. */
const swapCover = (p, make) => act(async () => {
  const put = async () => { const blob = await make(); await api('POST', `projects/${p.id}/cover`, blob); stamp = Date.now(); await draw(); toast('표지를 바꿨어요'); };
  if (!p.rendered) return put();
  modal('표지를 바꿀까요?', h('p', {}, '만들어 둔 영상에는 지금 표지가 들어 있어서, 바꾸면 영상을 다시 만들어야 해요.'), end('바꾸기', async () => { close(); await put(); }));
});
function covers(p, locked) {
  if (designs?.id !== p.id) designs = { id: p.id, list: drawDesigns(6, p.title) };
  const file = h('input', { type: 'file', accept: '.png,.jpg,.jpeg,.webp', hidden: true, onchange: (e) => { const x = e.target.files[0]; if (x) swapCover(p, async () => x)(); } });
  return h('section', {}, h('div', { class: 'sect' }, h('h2', {}, '표지 바꾸기'), file, btn('다른 후보 보기', () => { designs = null; draw(); }, 'plain', { disabled: locked }), btn('내 그림 넣기', () => file.click(), 'plain', { disabled: locked })),
    h('div', { class: 'strip' }, designs.list.map((d, i) => { const c = h('canvas', {}); paintCover(c, d, p.title, 480).catch((x) => toast(x.message, true)); return h('button', { type: 'button', disabled: locked, 'aria-label': `표지 후보 ${i + 1}로 바꾸기`, onclick: swapCover(p, async () => { const blob = await coverFile(d, p.title); used(d.scene); return blob; }) }, c); })));
}
function shorts(p, locked) {
  const redo = act(async () => { await sendShortArt(p); await api('POST', `projects/${p.id}/shorts`); await poll(); await draw(); toast('쇼츠를 새 그림으로 만들고 있어요'); });
  return h('section', {}, h('div', { class: 'sect' }, h('h2', {}, '쇼츠'), btn('그림 새로 넣기', redo, 'plain', { disabled: locked })),
    h('div', { class: 'reels' }, p.rendered.shorts.map((x, i) => { const src = `/files/${p.id}/${x}`; return h('div', {}, h('video', { controls: true, preload: 'metadata', src: `${src}?v=${encodeURIComponent(p.rendered.at)}${stamp}`, 'aria-label': `쇼츠 ${i + 1}` }), h('a', { class: 'get', href: src, download: '' }, `쇼츠 ${i + 1} 받기`, icon('save'))); })));
}
/** 지금 할 일 하나만 크게 보여 준다. */
function nowDo(p, job, live) {
  const todo = p.checks.filter((c) => !c.ok && c.id !== 'render'), stop = todo.filter((c) => c.blocking), go = { length: 'pick', rights: 'pick', proof: 'order' };
  const say = (title, text, ...more) => h('section', { class: 'nowdo' }, h('h2', {}, title), h('p', {}, text), ...more, live ? null : todo.map((c) => h('p', { class: 'tip' }, c.fix, ' ', go[c.id] ? h('a', { href: at(p, go[c.id]) }, '고치러 가기') : c.id === 'cover' ? null : h('button', { type: 'button', class: 'undo', onclick: () => { const d = $('.do details'); d.open = true; d.querySelector(c.blocking ? 'input' : 'textarea').focus(); } }, '적기'))));
  if (job) return say(job.state === 'running' ? '영상을 만들고 있어요' : '곧 영상을 만들어요', job.state === 'running' ? job.step : '앞 영상이 끝나면 저절로 시작해요.', h('progress', { max: 100, value: job.pct }));
  if (live) return say('유튜브에 올라가 있어요', videoLine(live), h('div', { class: 'line' }, link('유튜브에서 보기', watch(live.id), 'go', out), p.rendered ? null : btn('영상 다시 만들기', () => renderModal(p), '', { disabled: !p.cover || !p.seconds })));
  if (p.rendered) return say(stop.length ? '올리기 전에 고칠 게 있어요' : '올릴 준비가 됐어요', `${mins(p.rendered.seconds)}짜리 영상과 쇼츠 ${p.rendered.shorts.length}개가 있어요. AI 사용은 예, 아동용은 아니요로 골라 주세요.`,
    h('div', { class: 'line' }, link('유튜브 스튜디오 열기', 'https://studio.youtube.com', 'go', out), btn('영상 다시 만들기', () => renderModal(p), 'plain')));
  return say('영상을 만들 차례예요', !p.seconds ? '좋아요를 누른 곡이 있어야 만들 수 있어요.' : !p.cover ? '먼저 아래에서 표지를 골라 주세요.' : `고른 ${by(p, 'accepted').length}곡, ${mins(p.seconds)}짜리 영상과 쇼츠를 만들어요.`,
    p.seconds ? btn('영상 만들기', () => renderModal(p), 'go', { disabled: !p.cover }) : link('곡 고르러 가기', at(p, 'pick'), 'go'));
}
function publish(p, locked) {
  const save = (key) => act(async (e) => { await api('PATCH', `projects/${p.id}`, { [key]: e.target.value }); await draw(); toast('저장했어요'); });
  const saveTitle = (k) => act(async (e) => { await api('PATCH', `projects/${p.id}`, { titles: { ...p.titles, [k]: e.target.value } }); await draw(); toast('저장했어요'); });
  const genre = (p.direction?.base ?? 'jazzhop').split(',')[0].trim(), { ko, en } = p.titles ?? { ko: p.title, en: p.title }, name = p.title.replace(/\W+/g, '-').replace(/-$/, '');
  const tags = [...new Set(['lofi', 'jazzhop', 'lofi jazz', genre, 'study music', 'work music', 'chill beats', 'instrumental', 'playlist', '로파이', '재즈힙합', '공부할 때 듣는 음악'])].join(', ');
  const paste = (label, text) => h('button', { type: 'button', class: 'give', 'aria-label': `${label} 복사`, onclick: copy(text) }, h('span', {}, label), h('b', {}, text.replace(/\s+/g, ' ')), icon('copy'));
  const take = (label, text, file, as) => h('a', { class: 'give', href: `/files/${p.id}/${file}`, download: as, 'aria-label': `${label} 받기` }, h('span', {}, label), h('b', {}, text), icon('save'));
  return h('div', { class: 'pub' }, h('div', { class: 'show' }, p.rendered ? h('video', { class: 'hero', controls: true, preload: 'none', poster: p.cover ? coverUrl(p) : null, src: `/files/${p.id}/${p.rendered.playlist}` }) : p.cover ? h('img', { class: 'hero', src: coverUrl(p), alt: '지금 표지' }) : h('div', { class: 'hero wait' }, '아래에서 표지를 골라 주세요'),
      h('div', { class: 'ytlook' }, face(), h('div', {}, h('b', {}, ko), ko === en ? null : h('small', { class: 'en2' }, en), h('small', {}, 'Woof Groove')))),
    h('div', { class: 'do' }, nowDo(p, rendering(p.id), uploaded(p)),
      h('section', {}, h('h2', {}, '유튜브에 넣을 것'), h('div', { class: 'gives' }, p.rendered ? take('영상', `${mins(p.rendered.seconds)}, mp4`, p.rendered.playlist, `${name}.mp4`) : null, p.cover ? take('썸네일', '표지 그림', p.cover, `${name}-cover${p.cover.slice(p.cover.lastIndexOf('.'))}`) : null, paste('제목', en), ko === en ? null : paste('한국어', ko), paste('설명', p.description), paste('태그', tags), paste('댓글', PINNED))),
      h('details', { class: 'box' }, h('summary', {}, '제목과 소개 고치기'), h('div', { class: 'stack' }, field('유튜브 제목(한국어)', h('input', { value: ko, maxlength: 100, disabled: locked, onchange: saveTitle('ko') })), field('유튜브 제목(영어)', h('input', { value: en, maxlength: 100, disabled: locked, onchange: saveTitle('en') })), p.direction ? btn('다른 제목 추천받기', act(async () => { toast('제목을 짓고 있어요. 10초쯤 걸려요'); await api('POST', `projects/${p.id}/titles`); await draw(); toast('새 제목으로 바꿨어요'); }), '', { disabled: locked }) : null, field('플리 이름', h('input', { value: p.title, maxlength: 60, disabled: locked, onchange: save('title') })), field('한 줄 소개(영어)', h('input', { value: p.line, maxlength: 200, disabled: locked, onchange: save('line') })),
        field('내가 한 작업', h('textarea', { rows: 3, value: p.humanNote, maxlength: 2000, disabled: locked, placeholder: '어떤 기준으로 골랐는지, 직접 연주한 부분이 있는지', onchange: save('humanNote') })), h('a', { href: `/files/${p.id}/rights.csv` }, '곡별 출처 기록 받기')))),
    h('div', { class: 'more' }, p.rendered ? shorts(p, locked) : null, covers(p, locked)));
}

// ---- 유튜브. 플리 제목으로 시작하는 긴 영상을 그 플리의 영상으로 본다.
const uploaded = (p) => yt?.videos.find((v) => !v.short && v.title.toLowerCase().includes(p.title.toLowerCase()));
const PRIVACY = { public: '공개', private: '비공개', unlisted: '일부 공개' };
const ago = (iso) => { const m = Math.max(0, Math.floor((Date.now() - new Date(iso)) / 60000)); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`; };
const n = (x) => x.toLocaleString(), watch = (id) => `https://youtu.be/${id}`, out = { target: '_blank', rel: 'noreferrer' };
const videoLine = (v) => `${PRIVACY[v.privacy] ?? v.privacy}, 조회 ${n(v.views)}회, 좋아요 ${n(v.likes)}, 댓글 ${n(v.comments)}`;
const badge = (v) => h('span', { class: `ytb ${v.privacy}`, title: videoLine(v) }, v.privacy === 'public' ? '✓ 유튜브' : `유튜브 ${PRIVACY[v.privacy] ?? ''}`);
/** 화면이 보일 때만 1분마다 맞춘다. 바뀐 게 있을 때만 다시 그린다. */
async function syncYoutube() {
  if (document.hidden) return;
  const r = await api('GET', 'youtube').catch(() => null); if (!r) return;
  const key = (c) => JSON.stringify(c && { ...c, at: 0 }), changed = key(r.channel) !== key(yt) || ytError !== (r.error ?? '');
  if (r.channel) yt = r.channel; ytError = r.error ?? '';
  const when = $('#synced'); if (when) when.textContent = ytError || `${ago(yt.at)} 맞췄어요`;
  if (changed && !busy() && state) await draw();
}
function channel() {
  if (!yt) return h('div', { class: 'wait' }, h('img', { src: 'art/basset-sit.png', alt: '' }), h('p', {}, ytError || '유튜브에서 가져오는 중이에요.'));
  const name = (id) => yt.videos.find((v) => v.id === id)?.title ?? '', theirs = yt.comments.filter((c) => !c.mine);
  return [h('div', { class: 'title' }, h('h1', {}, '내 채널'), link('유튜브 스튜디오', 'https://studio.youtube.com', '', out)),
    h('p', { class: 'lead' }, h('span', { id: 'synced' }, ytError || `${ago(yt.at)} 맞췄어요`), '. 이 화면을 켜 두면 1분마다 새로 가져와요. 스튜디오의 실시간 조회수보다 늦게 오를 수 있어요.'),
    h('dl', { class: 'stats' }, [['조회', yt.videos.reduce((a, v) => a + v.views, 0)], ['구독자', yt.subscribers], ['좋아요', yt.videos.reduce((a, v) => a + v.likes, 0)], ['받은 댓글', theirs.length]].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, n(v))))),
    h('div', { class: 'two' }, h('section', {}, h('h2', {}, '영상'), h('div', { class: 'soon' }, yt.videos.map((v) => h('a', { href: watch(v.id), ...out }, h('img', { src: v.thumb, alt: '', loading: 'lazy' }), h('span', {}, h('b', {}, v.title), h('small', {}, `${v.short ? '쇼츠, ' : ''}${videoLine(v)}`)))), yt.videos.length ? null : h('p', {}, '아직 영상이 없어요.'))),
      h('section', {}, h('h2', {}, '댓글'), h('div', { class: 'comments' }, theirs.map((c) => h('article', {}, h('b', {}, c.author), h('small', {}, ` ${ago(c.at)}${c.replies ? `, 답글 ${c.replies}` : ''}`), h('p', {}, c.text), h('a', { href: `https://www.youtube.com/watch?v=${c.videoId}&lc=${c.id}`, ...out }, `${name(c.videoId).slice(0, 40)}에서 답글 달기`))), theirs.length ? null : h('p', {}, '아직 받은 댓글이 없어요. 장르 신청이 달리면 여기에 보여요.'))))];
}

// ---- 플리 묶음. 접은 상태는 이 브라우저가 기억한다.
const GROUPS = { work: '작업 중', up: '유튜브에 올림', keep: '보관함', empty: '준비 중' };
/** 곡이 아직 없어도 만들 차례를 기다리거나 만드는 중이면 작업 중이다. */
const groupOf = (p) => p.keep ? 'keep' : uploaded(p) ? 'up' : p.count || jobsOf(p.id).length ? 'work' : 'empty';
const folds = { keep: false, ...store('folds') };
const fold = (k, where, list, ...kids) => list.length ? h('details', { class: 'fold', open: folds[where + k] ?? folds[k] ?? true, ontoggle: (e) => { folds[where + k] = e.target.open; store('folds', folds); } }, h('summary', {}, GROUPS[k], h('i', {}, String(list.length))), kids) : null;
const keepIt = (p, on) => act(async () => { await api('PATCH', `projects/${p.id}`, { keep: on }); await poll(); await draw(); toast(on ? '보관함에 넣었어요. 곡은 그대로 있어요' : '꺼냈어요. 이어서 작업할 수 있어요'); });

// ---- 피드, 참고 영상, 채널 키우기
const next = (p) => p.rendered ? ['올리기', 'publish'] : p.seconds >= p.targetMinutes * 60 ? ['영상 만들기', 'publish'] : p.count ? ['듣고 고르기', 'pick'] : ['만들기', 'make'];
const soon = () => '아직 곡이 없어요';
const thumb = (p) => p.cover ? `/files/${p.id}/${p.cover}?v=${stamp}` : 'art/basset-face.png';
function feed() {
  const p = state.projects.find((x) => groupOf(x) === 'work' && x.count) ?? state.projects.find((x) => groupOf(x) === 'work') ?? state.projects.find((x) => groupOf(x) === 'empty'), live = jobs.filter((j) => ['queued', 'running'].includes(j.state)), run = live.filter((j) => j.state === 'running');
  const steps = p ? [[`곡 ${p.count}개 만들기`, 'make', p.count >= p.needed], [`듣고 ${p.needed}곡 고르기`, 'pick', p.seconds >= p.targetMinutes * 60], ['표지 고르고 영상 만들기', 'publish', p.rendered], ['유튜브에 올리기', 'publish', false]] : [];
  const of = (k) => state.projects.filter((x) => groupOf(x) === k);
  const row = (x, text, action) => h('div', { class: 'rowp' }, h('a', { href: at(x, x.count ? 'pick' : 'make') }, h('img', { src: thumb(x), alt: '' }), h('span', {}, h('b', {}, x.title), h('small', {}, text), workBox(x.id))), x.count ? h('button', { type: 'button', class: 'round', 'data-list': x.id, 'aria-label': `${x.title} 바로 듣기`, onclick: act(() => playList(x.id)) }, icon('play')) : null, action);
  const fresh = yt?.comments.filter((c) => !c.mine).slice(0, 3) ?? [];
  return h('div', { class: 'feedcols' }, h('div', {}, h('a', { class: 'ask', href: '#/new' }, face(), h('span', {}, '오늘은 어떤 플리 만들까요?'), h('i', { class: 'send' }, icon('up'))),
    fold('work', 'f', of('work'), of('work').map((x) => { const [label, tab] = next(x); return h('article', { class: 'post' }, h('header', {}, face(), h('div', {}, h('b', {}, x.title), h('small', {}, x.count ? `${x.count}곡 중 ${x.picked}곡 골랐고, 안 고른 곡이 ${x.waiting}개 있어요` : soon(x)), workBox(x.id)), x.count ? h('button', { type: 'button', class: 'round solid', 'data-list': x.id, 'aria-label': `${x.title} 바로 듣기`, title: '바로 듣기', onclick: act(() => playList(x.id)) }, icon('play')) : null),
      h('a', { class: 'big', href: at(x, tab), 'aria-label': x.title }, x.cover ? h('img', { src: thumb(x), alt: `${x.title} 표지`, loading: 'lazy' }) : h('img', { class: 'dog', src: 'art/basset-sit.png', alt: '' })), h('footer', {}, link(x.count ? label : '만드는 과정 보기', at(x, tab), 'go'), tab === 'make' ? null : link('곡 더 만들기', at(x, 'make')), btn('보관', keepIt(x, true)))); })),
    fold('up', 'f', of('up'), h('div', { class: 'soon' }, of('up').map((x) => { const v = uploaded(x); return row(x, videoLine(v), link('유튜브에서 보기', watch(v.id), '', out)); }))),
    fold('empty', 'f', of('empty'), h('div', { class: 'soon' }, of('empty').map((x) => row(x, soon(x), btn('보관', keepIt(x, true)))))),
    fold('keep', 'f', of('keep'), h('div', { class: 'soon' }, of('keep').map((x) => row(x, `${x.count}곡 보관 중`, btn('꺼내기', keepIt(x, false)))))),
    state.projects.length ? null : h('p', { class: 'lead' }, '위에 느낌을 적으면 첫 플리가 만들어져요.')),
  h('aside', {}, yt ? h('a', { class: 'chan', href: '#/channel' }, h('h2', {}, '내 채널'), h('p', {}, `조회 ${n(yt.videos.reduce((a, v) => a + v.views, 0))}회, 구독자 ${n(yt.subscribers)}명`), fresh.length ? fresh.map((c) => h('p', { class: 'cm' }, h('b', {}, c.author), ' ', c.text.slice(0, 80))) : h('small', {}, '아직 받은 댓글이 없어요')) : null, p ? [h('h2', {}, `다음 할 일: ${p.title}`), h('ol', { class: 'steps' }, steps.map(([t, tab, done]) => h('li', { class: done ? 'done' : '' }, h('a', { href: at(p, tab) }, t))))] : null,
    live.length ? h('div', { class: 'gap' }, h('h2', {}, run.length ? '지금 만드는 중' : '기다리는 작업'), run.map((j) => h('div', { class: 'job' }, h('b', {}, j.title), workBox(j.projectId))), btn(`작업 ${live.length}개 보기`, jobsModal)) : null));
}
function refs() {
  return [h('div', { class: 'title' }, h('h1', {}, '참고 영상'), btn('영상 넣기', refModal, 'go')), h('p', { class: 'lead' }, '좋아하는 플리를 모아 두는 곳이에요. 장르와 분위기만 참고하고, 멜로디는 따라 만들지 않아요.'),
    h('div', { class: 'refs' }, state.references.map((r) => { const set = new Set(r.tags); return h('article', {}, h('a', { href: r.url, target: '_blank', rel: 'noreferrer' }, h('img', { src: `https://i.ytimg.com/vi/${r.videoId}/mqdefault.jpg`, alt: '', loading: 'lazy' })), h('b', {}, r.title), h('small', {}, r.author),
      h('details', {}, h('summary', {}, set.size ? state.tags.filter((t) => set.has(t.key)).map((t) => t.label).join(', ') : '특징 고르기'), h('div', { class: 'line gap' }, state.tags.map((t) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(set.has(t.key)), onclick: act(async (e) => { const b = e.currentTarget; set.has(t.key) ? set.delete(t.key) : set.add(t.key); b.setAttribute('aria-pressed', String(set.has(t.key))); await api('PATCH', `references/${r.id}`, { tags: [...set] }); }) }, t.label)))),
      btn('빼기', () => modal('이 영상을 뺄까요?', h('p', {}, r.title), end('빼기', async () => { await api('DELETE', `references/${r.id}`); close(); await draw(); })))); })), state.references.length ? null : h('p', {}, '아직 없어요. 유튜브 주소를 넣어 보세요.')];
}
function guide() {
  const out = h('p', { class: 'huge' }), won = h('input', { type: 'number', value: 3000000, min: 0 }), rpm = h('input', { type: 'number', value: 1.5, min: .1, step: .1 }), rate = h('input', { type: 'number', value: 1400, min: 1 });
  const calc = () => { const v = (won.value / rate.value / rpm.value) * 1000; out.textContent = Number.isFinite(v) ? `월 약 ${Math.round(v / 10000).toLocaleString()}만 조회` : '숫자를 적어 주세요'; };
  [won, rpm, rate].forEach((x) => x.addEventListener('input', calc)); calc();
  const ul = (...x) => h('ul', {}, x.map((t) => h('li', {}, t))), src = (t, u) => h('a', { href: u, target: '_blank', rel: 'noreferrer' }, t);
  return h('div', { class: 'guide' }, h('h1', {}, '채널 키우기'), h('p', { class: 'lead' }, '2026년 12월 29일에 확인한 내용이에요. 정책은 바뀌니 신청 전에 원문을 다시 봐 주세요.'),
    h('div', { class: 'goals' }, h('section', {}, h('h2', {}, '수익화 조건'), h('p', {}, '구독자 1,000명과 최근 1년 시청 8,000시간'), h('p', { class: 'lead' }, '2027년 2월 1일부터 새로 신청하는 채널 기준이에요. 한 명이 20분씩 들으면 약 24,000번 재생이에요. 쇼츠 피드 시청은 이 시간에 안 들어가요.'), src('유튜브 안내 보기', 'https://support.google.com/youtube/answer/12843009')),
      h('section', {}, h('h2', {}, '목표 수입 계산기'), h('div', { class: 'line' }, field('월 목표(원)', won), field('1,000회당(달러)', rpm), field('환율', rate)), out, h('small', {}, '1,000회당 수익은 vidIQ 추정(미국 0.9~2.4달러)을 넣은 값이에요. 수입을 보장하지 않아요.'))),
    h('div', { class: 'goals tips' }, h('section', {}, h('h2', {}, '수익화가 막히는 채널'), ul('틀에 찍은 듯 비슷한 영상을 많이 올리는 채널은 AI를 썼든 아니든 수익화에서 빠져요. 편마다 장면과 소리를 다르게 만들어 주세요.', 'AI 음악이 중심이면 올릴 때 AI 사용을 표시해요. 유튜브는 표시만으로 노출이나 수익 자격이 줄지 않는다고 설명해요.', '남의 곡을 모으거나 속도만 바꾼 곡은 허락을 받았어도 수익화가 안 될 수 있어요.', h('span', {}, src('채널 수익 창출 정책 보기', 'https://support.google.com/youtube/answer/1311392')))),
    h('section', {}, h('h2', {}, '내 저작권으로 등록하려면'), ul('프롬프트만 넣어 나온 곡은 내 저작권으로 등록하기 어려워요. 멜로디를 직접 만들거나 한 파트를 직접 연주해 주세요.', '고른 곡의 출처, 날짜, 내가 한 작업은 올리기 화면의 출처 기록에 남아요.', 'AI로만 만든 곡은 Content ID에 등록하지 마세요. 비슷한 곡과 분쟁이 생길 수 있어요.')),
    h('section', {}, h('h2', {}, '성장 운영 제안'), ul('같은 강아지, 같은 그림체를 유지해서 한눈에 알아보게 해요.', '비 오는 밤, 일요일 산책처럼 듣는 순간이 분명한 제목을 써요.', '첫 곡을 가장 좋은 곡으로 두고, 처음 30초에 얼마나 나가는지 봐요.', '플리 하나에서 쇼츠를 만들어 긴 영상으로 이어요.', '8편을 올린 뒤 클릭률과 시청 시간이 높은 장면 두 개를 시리즈로 늘려요.'))));
}

// ---- 그리기
const page = () => { const m = location.hash.match(/^#\/p\/[\w-]+\/?(\w*)$/); return m ? (TABS[m[1]] ? m[1] : 'pick') : { '#/new': 'new', '#/refs': 'refs', '#/guide': 'guide', '#/channel': 'channel' }[location.hash] ?? 'feed'; };
function side(tab, id) {
  const nav = [['#/', '피드', 'home', tab === 'feed'], ['#/new', '만들기', 'chat', tab === 'new'], ['#/refs', '참고 영상', 'star', tab === 'refs'], ['#/channel', '내 채널', 'play', tab === 'channel'], ['#/guide', '채널 키우기', 'chart', tab === 'guide']];
  $('#nav').replaceChildren(...nav.map(([href, t, i, on]) => h('a', { href, 'aria-current': on ? 'page' : null }, icon(i), t)));
  const item = (p) => h('a', { href: at(p, p.count ? next(p)[1] : 'make'), 'aria-current': p.id === id ? 'page' : null }, h('img', { src: thumb(p), alt: '' }), h('span', {}, h('b', {}, p.title), h('small', {}, p.count ? uploaded(p) ? `${PRIVACY[uploaded(p).privacy]}, 조회 ${n(uploaded(p).views)}회` : `${p.count}곡` : soon(p)), workBox(p.id)), uploaded(p) ? badge(uploaded(p)) : null);
  const mine = $('#mine'), at0 = mine.scrollTop;
  mine.replaceChildren(h('h2', {}, '내 플리'), ...Object.keys(GROUPS).map((k) => { const list = state.projects.filter((p) => groupOf(p) === k); return fold(k, 's', list, list.map((p) => h('div', { class: 'mineitem' }, item(p), p.count ? h('button', { type: 'button', class: 'round', 'data-list': p.id, 'aria-label': `${p.title} 바로 듣기`, title: '바로 듣기', onclick: act(() => playList(p.id)) }, icon('play')) : null))); }).filter(Boolean));
  mine.scrollTop = at0; showWork();
}
function showEngine() {
  const live = jobs.filter((j) => ['queued', 'running'].includes(j.state) && j.kind === 'generate'), el = $('#engine');
  el.className = `engine ${engineOn ? 'on' : ''}`;
  el.replaceChildren(h('b', {}, engineOn ? '음악 엔진 켜짐' : '음악 엔진 꺼짐'), h('small', {}, engineOn ? '게임할 땐 눌러서 꺼 주세요' : '곡을 만들 때 켜져요'));
  el.onclick = () => engineOn ? modal('음악 엔진을 끌까요?', h('p', {}, live.length ? `남은 작업 ${live.length}개는 그대로 있다가 다시 켜면 이어서 만들어요. PC나 앱을 끄면 사라져요.` : '그래픽카드 메모리를 게임에 돌려줘요.'), end('끄기', async () => { await api('POST', 'engine', { on: false }); close(); await poll(); await draw(); toast('엔진을 껐어요. 즐겜하세요!'); })) : act(async () => { await wakeEngine(); await poll(); toast('음악 엔진을 켰어요'); })();
}
/** 화면을 다시 그려도 보던 자리를 지킨다. 넓은 화면에서는 창이 아니라 이 칸들이 스크롤된다. */
const SCROLLERS = ['.page', '.songs', '.tracks', '.tiles', 'aside'];
async function draw() {
  const tab = page(), id = location.hash.match(/^#\/p\/([\w-]+)/)?.[1];
  const [s, p] = await Promise.all([api('GET', 'state'), id ? api('GET', `projects/${id}`) : null]);
  if (tab !== page() || id !== location.hash.match(/^#\/p\/([\w-]+)/)?.[1]) return;
  state = s; if (p) project = p; else project = null;
  if (p && deck?.p.id === p.id) { if (!deck.out) deck.ids.push(...p.tracks.filter((x) => !deck.p.tracks.some((y) => y.id === x.id)).map((x) => x.id)); deck.p = p; }
  const locked = !!(id && rendering(id)), y = scrollY, opened = [...$main.querySelectorAll('details')].map((d) => d.open), typed = $main.querySelector('.chat textarea')?.value, scrolls = SCROLLERS.map((q) => $main.querySelector(q)?.scrollTop ?? 0), old = $main.dataset.at === location.hash;
  document.body.dataset.p = ['new', 'make'].includes(tab) && !(tab === 'new' && !draft.busy && !draft.idea) ? 'make' : tab; document.body.classList.toggle('tabbed', !!id);
  const view = { feed, channel, new: fresh, refs, guide, make: () => make(p), pick: () => pick(p), order: () => order(p, locked), publish: () => publish(p, locked) }[tab]();
  $main.replaceChildren(...[id ? h('div', { class: 'plhead' }, tab === 'pick' && p.tracks.length ? hero(p, locked) : h('div', { class: 'line' }, h('h1', {}, p.title), uploaded(p) ? h('a', { href: watch(uploaded(p).id), ...out }, badge(uploaded(p))) : null, btn(p.keep ? '보관함에서 꺼내기' : '보관', keepIt(p, !p.keep), 'small', { disabled: locked })), h('nav', { class: 'tabs', 'aria-label': '플리 단계' }, Object.entries(TABS).map(([k, t]) => p.tracks.length || k === 'make' ? h('a', { href: at(p, k), 'aria-current': k === tab ? 'page' : null }, t) : h('span', { class: 'off', title: '곡이 생기면 열려요' }, t)))) : null, h('div', { class: 'page' }, view)].filter(Boolean));
  $main.dataset.at = location.hash;
  if (old) { $main.querySelectorAll('details').forEach((d, i) => { if (opened[i]) d.open = true; }); SCROLLERS.forEach((q, i) => { const e = $main.querySelector(q); if (e) e.scrollTop = scrolls[i]; }); const ta = $main.querySelector('.chat textarea'); if (ta && typed && tab === 'make' && !refining) ta.value = typed; }
  scrollTo(0, old ? y : 0);
  const log = $('.log'); if (log) log.scrollTop = log.scrollHeight;
  side(tab, id); mark();
}
/** 새 곡이나 영상이 나왔을 때만 화면을 다시 그린다. 글을 쓰거나 창이 열려 있으면 끝날 때까지 미룬다. */
const busy = () => !!(document.activeElement?.closest('#main input,#main textarea,#main select') || $layer.firstChild || [...document.querySelectorAll('video')].some((v) => !v.paused));
async function poll() {
  try {
    const r = await api('GET', 'jobs'), was = engineOn, groups = () => state?.projects.map(groupOf).join(), before = groups(); jobs = r.jobs; engineOn = r.engineOn; showEngine();
    if (groups() !== before) side(page(), location.hash.match(/^#\/p\/([\w-]+)/)?.[1]); else showWork(); // 글을 쓰는 중에도 왼쪽 목록은 바로 바뀐다
    const now = JSON.stringify(jobs.map((j) => [j.id, j.state, j.kind === 'render' ? Math.floor(j.pct / 2) : j.step]));
    if ((now !== seen || was === null) && !busy()) { seen = now; await draw(); }
  } catch { $('#engine').replaceChildren(h('b', {}, '연결이 끊겼어요'), h('small', {}, 'npm start로 다시 켜 주세요')); }
}
const show = () => draw().catch((x) => $main.replaceChildren(h('p', { class: 'lead' }, x.message), link('피드로 가기', '#/', 'go')));
addEventListener('hashchange', () => { close(); lastOut = null; filter = 'all'; show(); });
/** 새로고침해도 듣던 곡과 자리를 기억한다. 저절로 틀지는 않는다. */
async function resume() {
  const last = store('last'); if (!last || playing) return;
  const p = await api('GET', `projects/${last.pid}`).catch(() => null), t = p?.tracks.find((x) => x.id === last.id); if (!t || playing) return;
  deck = { p, out: false, ids: p.tracks.filter((x) => x.status !== 'rejected' || x.id === t.id).map((x) => x.id) }; playing = { ...t, pid: p.id }; startAt = last.t;
  audio.preload = 'metadata'; audio.src = `/files/${p.id}/${t.file}`; mark();
}
poll().then(() => { if (!state) show(); }).then(resume); setInterval(poll, 3000);
syncYoutube(); setInterval(syncYoutube, 60_000); addEventListener('visibilitychange', syncYoutube);
