const $ = (s) => document.querySelector(s), $main = $('#main'), $toast = $('#toast'), audio = $('#audio');
const SOURCE = { 'suno-paid': 'Suno 유료 플랜에서 다운로드', 'suno-free': 'Suno 무료(상업 사용 불가)', 'stable-audio': 'Stable Audio API', 'ace-step': 'ACE-Step(내 PC)', own: '직접 작곡·연주', licensed: '라이선스 구매', unknown: '모름' };
const CSS = getComputedStyle(document.documentElement), color = (n) => CSS.getPropertyValue(n).trim();
let state, project = null, playing = null, selected = null, open = new Set(), toastTimer, seen = '';

/** 글자는 모두 textContent로 들어간다. 영상 제목 같은 바깥 글자가 HTML로 해석되지 않는다. */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  if (tag === 'select' && props.value !== undefined) el.value = props.value;
  return el;
}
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
const mins = (s) => { const m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`; };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const field = (name, input) => h('label', {}, name, input);
const copy = (text) => act(async () => { await navigator.clipboard.writeText(text); toast('복사했다'); });

/** 초마다 잰 크기를 막대로 그린다. 재생한 만큼 주황으로 칠한다. */
function wave(canvas, levels, progress = 0, base = color('--mint')) {
  const dpr = devicePixelRatio || 1, W = canvas.clientWidth, H = canvas.clientHeight;
  if (!W || !H) return;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const c = canvas.getContext('2d'), n = Math.max(1, Math.floor(W / 4)); c.scale(dpr, dpr);
  for (let i = 0; i < n; i++) {
    const part = levels?.length ? levels.slice(Math.floor((i / n) * levels.length), Math.max(Math.floor((i / n) * levels.length) + 1, Math.floor(((i + 1) / n) * levels.length))) : [4];
    const v = Math.max(2, (Math.max(...part) / 100) * H);
    c.fillStyle = i / n < progress ? color('--cat') : base; c.fillRect(i * 4, (H - v) / 2, 2.6, v);
  }
}
const paint = () => document.querySelectorAll('canvas[data-id]').forEach((c) => {
  const t = project?.tracks.find((x) => x.id === c.dataset.id);
  if (t) wave(c, t.levels, playing?.id === t.id ? audio.currentTime / t.duration : 0, t.status === 'rejected' ? color('--soft') : undefined);
});

// ---- 아래 플레이어. 화면을 옮겨도 끊기지 않는다.
function play(t, at = 0) {
  if (playing?.id !== t.id) { playing = { ...t, pid: project.id }; audio.src = `/files/${project.id}/${t.file}`; }
  audio.currentTime = at * t.duration;
  audio.play().catch(() => toast('재생할 수 없는 곡이다', true));
  selected = t.id; mark();
}
function step(d) {
  if (!project || !playing) return;
  const list = project.tracks.filter((t) => t.status !== 'rejected'), i = list.findIndex((t) => t.id === playing.id);
  if (list[i + d]) play(list[i + d]);
}
const toggle = () => { if (playing) audio.paused ? audio.play() : audio.pause(); else if (project?.tracks.length) play(project.tracks.find((t) => t.id === selected) ?? project.tracks[0]); };
function mark() {
  document.querySelectorAll('[data-track]').forEach((el) => { el.classList.toggle('on', el.dataset.track === playing?.id); el.classList.toggle('sel', el.dataset.track === selected); });
  document.querySelectorAll('.lane .play').forEach((b) => { b.textContent = b.closest('.lane').dataset.track === playing?.id && !audio.paused ? '❚❚' : '▶'; });
  $('#play').textContent = audio.paused ? '▶' : '❚❚'; $('#play').setAttribute('aria-label', audio.paused ? '재생' : '멈춤');
  $('#nowName').textContent = playing?.name ?? '곡을 고르면 여기서 재생된다';
}
let frame = 0;
function tick() {
  if (playing) {
    const x = audio.currentTime / playing.duration;
    $('#nowTime').textContent = `${clock(audio.currentTime)} / ${clock(playing.duration)}${playing.bpm ? `, ${playing.bpm} BPM` : ''}`;
    $('#seek').value = x * 1000; wave($('#nowWave'), playing.levels, x);
    if (frame++ % 4 === 0) { const c = document.querySelector(`.lane canvas[data-id="${playing.id}"]`); if (c) wave(c, playing.levels, x); }
  }
}
setInterval(() => { if (!audio.paused) tick(); }, 250);
for (const ev of ['play', 'pause']) audio.addEventListener(ev, () => { mark(); tick(); });
audio.addEventListener('ended', () => step(1));
$('#play').onclick = toggle; $('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1);
$('#seek').oninput = (e) => { if (playing) { audio.currentTime = (e.target.value / 1000) * playing.duration; tick(); } };
audio.volume = .8; $('#vol').oninput = (e) => { audio.volume = e.target.value / 100; };

async function setStatus(t, status) { await api('PATCH', `projects/${project.id}/tracks/${t.id}`, { status: t.status === status ? 'candidate' : status }); await draw(); }
addEventListener('keydown', (e) => {
  if (e.target.closest('input,select,textarea') && e.target.type !== 'range' || e.ctrlKey || e.metaKey || e.altKey) return;
  const list = project?.tracks ?? [], i = list.findIndex((t) => t.id === selected), t = list[i], key = e.key.toLowerCase();
  if (e.code === 'Space' && !e.target.closest('button,a,summary')) { e.preventDefault(); toggle(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const n = list[i + (e.key === 'ArrowDown' ? 1 : -1)] ?? list[0]; if (n && e.target.type !== 'range') { e.preventDefault(); selected = n.id; mark(); document.querySelector(`.lane[data-track="${n.id}"]`)?.scrollIntoView({ block: 'nearest' }); } }
  else if (key === 'enter' && t && !e.target.closest('button,a,summary')) play(t);
  else if (key === 'a' && t) act(() => setStatus(t, 'accepted'))();
  else if (key === 'x' && t) act(() => setStatus(t, 'rejected'))();
});

function tagPicker(selectedTags, onchange, only) {
  const set = new Set(selectedTags);
  return h('div', { class: 'tags' }, state.tags.filter((t) => !only || t.group === only).map((t) => h('button', {
    type: 'button', class: 'mini', 'aria-pressed': String(set.has(t.key)),
    onclick: (e) => { set.has(t.key) ? set.delete(t.key) : set.add(t.key); e.currentTarget.setAttribute('aria-pressed', String(set.has(t.key))); onchange([...set]); },
  }, t.label)));
}
function soundPicker(current, onchange) {
  const set = new Set(current);
  return h('div', {}, state.sounds.map((s) => h('button', { type: 'button', class: 'sound', 'aria-pressed': String(set.has(s.key)), onclick: (e) => {
    if (set.has(s.key) && set.size === 1) return toast('소리 방향은 하나 이상 있어야 한다', true);
    set.has(s.key) ? set.delete(s.key) : set.add(s.key); e.currentTarget.setAttribute('aria-pressed', String(set.has(s.key))); onchange([...set]);
  } }, s.label, h('small', {}, `${s.about}, ${s.bpm[0]}~${s.bpm[1]} BPM`))));
}

function home() {
  let tags = ['cafe'], sounds = ['cafe', 'soul'];
  const title = h('input', { required: true, maxlength: 60, placeholder: 'groove counter.' }), theme = h('input', { required: true, minlength: 2, maxlength: 60, placeholder: 'sunny coffee shop' });
  const out = h('span', {}, '1시간 0분'), len = h('input', { type: 'range', min: 60, max: 180, step: 15, value: 60, oninput: () => { out.textContent = mins(len.value * 60); } });
  const form = h('form', { class: 'panel', onsubmit: async (e) => {
    e.preventDefault();
    try { const p = await api('POST', 'projects', { title: title.value, theme: theme.value, tags, sounds, targetMinutes: Number(len.value) }); location.hash = `#/p/${p.id}`; } catch (x) { toast(x.message, true); }
  } }, h('h2', {}, '새 플리'), field('제목', title), h('br'), field('장면(영어로 적는다)', theme), h('br'), field(h('span', {}, '길이 ', out), len),
  h('h3', {}, '소리 방향'), soundPicker(sounds, (s) => { sounds = s; }), h('h3', {}, '분위기'), tagPicker(tags, (t) => { tags = t; }, '분위기'), h('button', { class: 'main' }, '플리 만들기'));
  return [h('div', { class: 'head' }, h('h1', {}, '내 플리')), h('div', { class: 'cols' }, h('div', {}, state.projects.length ? state.projects.map((p) => h('a', { class: 'project', href: `#/p/${p.id}` },
    p.cover ? h('img', { src: `/files/${p.id}/${p.cover}`, alt: '' }) : h('span', { class: 'none' }),
    h('span', {}, h('b', {}, p.title), h('span', { class: 'muted small' }, `${mins(p.seconds)} 채택, 목표 ${mins(p.targetMinutes * 60)}`), h('div', { class: 'fill' }, h('i', { style: `width:${Math.min(100, p.seconds / p.targetMinutes / .6)}%` }))),
    h('span', { class: 'small' }, p.ready ? '공개 준비됨' : p.rendered ? '확인할 것 있음' : '만드는 중'))) : h('p', {}, '아직 플리가 없다. 오른쪽에서 첫 플리를 만든다.')), form)];
}

function refs() {
  const box = h('textarea', { placeholder: 'https://www.youtube.com/watch?v=...\n한 줄에 하나씩, 10~15개', rows: 6 });
  return [h('h1', {}, '좋아하는 플리를 모은다'), h('p', { class: 'muted' }, '제목에서 장르, 분위기, 악기를 추측한다. 소리는 분석하지 않으니 듣고 느낀 특징으로 고쳐 준다. 멜로디나 곡을 따라 만들지 않는다.'),
    h('div', { class: 'cols' }, h('section', {}, state.references.length ? state.references.map((r) => h('div', { class: 'panel' },
      h('div', { class: 'row' }, h('a', { href: r.url, target: '_blank', rel: 'noreferrer' }, r.title), h('span', { class: 'muted small' }, r.author),
        h('button', { class: 'mini', onclick: act(async () => { await api('DELETE', `references/${r.id}`); await draw(); }) }, '빼기')),
      tagPicker(r.tags, (tags) => api('PATCH', `references/${r.id}`, { tags }).then(() => toast('저장했다'), (x) => toast(x.message, true))))) : h('p', {}, '오른쪽에 유튜브 영상 주소를 붙여 넣는다.')),
    h('div', { class: 'panel' }, h('h2', {}, '영상 넣기'), field('유튜브 영상 주소', box), h('br'), h('button', { class: 'main', onclick: act(async () => {
      const urls = box.value.split(/\s+/).filter(Boolean), fails = [];
      for (const url of urls) try { await api('POST', 'references', { url }); } catch (x) { fails.push(`${url}: ${x.message}`); }
      await draw(); toast(fails.length ? fails.join(' / ') : `${urls.length}개를 넣었다`, fails.length > 0);
    }) }, '참고 영상 넣기')))];
}

function lane(p, t, i, locked) {
  const tp = `projects/${p.id}/tracks/${t.id}`, saveT = (key) => act(async (e) => { await api('PATCH', tp, { [key]: e.target.value }); await draw(); toast('저장했다'); });
  const move = (d) => act(async () => { const o = p.tracks.map((x) => x.id); [o[i], o[i + d]] = [o[i + d], o[i]]; await api('PATCH', `projects/${p.id}`, { order: o }); await draw(); });
  return h('div', { class: `lane ${t.status}`, 'data-track': t.id, onclick: () => { selected = t.id; mark(); } },
    h('button', { class: 'play', 'aria-label': `${t.name} 재생`, onclick: () => (playing?.id === t.id ? toggle() : play(t)) }, '▶'),
    h('div', { style: 'min-width:0' }, h('b', { title: t.name }, t.name), h('span', { class: 'muted small' }, [clock(t.duration), t.bpm && `${t.bpm} BPM`, t.key].filter(Boolean).join(', ')), t.issues?.length ? h('div', { class: 'warn small' }, t.issues.join(', ')) : null),
    h('canvas', { 'data-id': t.id, title: '누른 곳부터 재생', onclick: (e) => play(t, e.offsetX / e.currentTarget.clientWidth) }),
    h('div', { class: 'row' },
      h('button', { class: 'mini', 'aria-pressed': String(t.status === 'accepted'), disabled: locked, onclick: act(() => setStatus(t, 'accepted')) }, '채택'),
      h('button', { class: 'mini no', 'aria-pressed': String(t.status === 'rejected'), disabled: locked, onclick: act(() => setStatus(t, 'rejected')) }, '제외'),
      h('button', { class: 'mini', 'aria-expanded': String(open.has(t.id)), onclick: () => { open.has(t.id) ? open.delete(t.id) : open.add(t.id); draw(); } }, '정보')),
    open.has(t.id) ? h('div', { class: 'more' }, field('곡 이름', h('input', { value: t.name, maxlength: 80, onchange: saveT('name') })),
      field('출처', h('select', { value: t.source, onchange: saveT('source') }, state.sources.map((s) => h('option', { value: s }, SOURCE[s])))),
      field('증빙이나 내가 한 작업', h('input', { value: t.note, maxlength: 500, placeholder: '베이스 직접 연주 등', onchange: saveT('note') })),
      h('p', { class: 'small muted' }, t.prompt || '프롬프트 기록이 없다'),
      h('div', { class: 'row' }, h('button', { class: 'mini', disabled: locked || i === 0, onclick: move(-1) }, '위로'), h('button', { class: 'mini', disabled: locked || i === p.tracks.length - 1, onclick: move(1) }, '아래로'))) : null);
}

function timeline(p, locked) {
  const chosen = p.tracks.filter((t) => t.status === 'accepted'), target = p.targetMinutes * 60, span = Math.max(target, p.seconds);
  let drag = null;
  const drop = (to) => act(async () => { if (!drag || drag === to) return; const o = p.tracks.map((x) => x.id).filter((x) => x !== drag); o.splice(o.indexOf(to), 0, drag); await api('PATCH', `projects/${p.id}`, { order: o }); await draw(); })();
  return h('div', { class: 'time' }, h('div', { class: 'clips', 'aria-label': '채택한 곡 순서' }, chosen.map((t) => h('button', {
    class: 'clip', 'data-track': t.id, draggable: String(!locked), title: `${t.name}. 끌어서 순서를 바꾼다`, style: `width:${(t.duration / span) * 100}%`, onclick: () => play(t),
    ondragstart: () => { drag = t.id; }, ondragover: (e) => { e.preventDefault(); e.currentTarget.classList.add('over'); }, ondragleave: (e) => e.currentTarget.classList.remove('over'), ondrop: (e) => { e.preventDefault(); drop(t.id); },
  }, h('span', {}, t.name), h('canvas', { 'data-id': t.id })))), h('div', { class: 'marks' }, [0, .25, .5, .75, 1].map((x) => h('span', {}, mins(span * x)))));
}

async function studio(id) {
  const p = project = await api('GET', `projects/${id}`), url = `projects/${id}`;
  const locked = state.jobs.some((j) => j.projectId === id && j.kind === 'render' && ['queued', 'running'].includes(j.state));
  const save = (key) => act(async (e) => { await api('PATCH', url, { [key]: e.target.value }); await draw(); toast('저장했다'); });
  const source = h('select', { value: 'unknown' }, state.sources.map((s) => h('option', { value: s }, SOURCE[s]))), files = h('input', { type: 'file', multiple: true, accept: '.mp3,.wav,.flac,.m4a' });
  const engine = h('select', {}, state.engines.map((e) => h('option', { value: e.key }, `${e.label}, ${e.costPerTrack ? `곡당 약 $${e.costPerTrack}` : '무료'}`))), count = h('input', { type: 'number', min: 1, max: 60, value: 3 });
  const waiting = p.tracks.filter((t) => t.status === 'candidate').length;
  return [h('div', { class: 'head' }, h('div', {}, h('h1', {}, p.title), h('span', { class: 'muted' }, `${mins(p.seconds)} 채택, 목표 ${mins(p.targetMinutes * 60)}. 들어 볼 곡 ${waiting}개`)),
    h('div', { class: 'row' }, h('button', { 'aria-pressed': String(!!p.auto), onclick: act(async () => { await api('PATCH', url, { auto: !p.auto }); await draw(); toast(p.auto ? '자동 작업을 껐다' : '목표 길이의 2배까지 곡을 채운다'); }) }, p.auto ? '자동 작업 켜짐' : '자동 작업'),
      h('button', { disabled: locked || !waiting, onclick: act(async () => { await api('POST', `${url}/autopick`); await draw(); toast('검사를 통과한 곡으로 채웠다. 듣고 바꾼다'); }) }, '빈 자리 자동 채우기'),
      h('button', { class: 'main', disabled: locked, onclick: act(async () => { await api('POST', `${url}/render`); await draw(); }) }, '영상 만들기'))),
    p.autoError ? h('p', { class: 'warn' }, p.autoError) : null, timeline(p, locked),
    h('div', { class: 'cols' }, h('div', {}, h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', {}, '곡'), h('span', { class: 'muted small' }, '스페이스 재생, ↑↓ 이동, 엔터 듣기, A 채택, X 제외')),
      p.tracks.length ? p.tracks.map((t, i) => lane(p, t, i, locked)) : h('p', {}, '곡이 없다. 자동 작업을 켜거나 오른쪽에서 곡을 만든다.'),
      h('details', {}, h('summary', {}, `남은 프롬프트 ${Math.max(0, p.prompts.length - p.nextPrompt)}개`), p.prompts.slice(p.nextPrompt).map((x) => h('div', { class: 'prompt' }, h('div', { class: 'small' }, h('b', {}, x.name), h('div', {}, x.prompt)), h('button', { class: 'mini', onclick: copy(x.prompt) }, '복사'))))),
    h('aside', {}, h('div', { class: 'panel' }, h('h2', {}, '소리'), soundPicker(p.sounds ?? ['cafe'], (sounds) => api('PATCH', url, { sounds }).then(() => toast('다음 곡부터 반영한다'), (x) => toast(x.message, true))),
      h('h3', {}, '곡 만들기'), field('엔진', engine), h('div', { class: 'row', style: 'align-items:flex-end;margin-top:8px' }, h('div', { style: 'width:80px' }, field('곡 수', count)), h('button', { onclick: act(async () => {
        const e = state.engines.find((x) => x.key === engine.value), n = Number(count.value);
        if (e.costPerTrack && !confirm(`${n}곡에 약 $${(n * e.costPerTrack).toFixed(2)}의 크레딧을 쓴다. 만들까?`)) return;
        await api('POST', `${url}/generate`, { engine: e.key, count: n }); await draw();
      }) }, '대기열에 넣기')),
      h('details', {}, h('summary', {}, '가진 파일 넣기'), field('출처', source), field('음악 파일', files), h('br'), h('button', { onclick: act(async () => {
        if (!files.files.length) throw new Error('음악 파일을 고른다');
        const fails = [];
        for (const f of files.files) try { toast(`${f.name} 분석 중`); await api('POST', `${url}/tracks?source=${source.value}&name=${encodeURIComponent(f.name)}`, f); } catch (x) { fails.push(x.message); }
        await draw(); fails.length ? toast(fails.join(' / '), true) : toast('곡을 넣었다');
      }) }, '파일 넣기'), h('p', { class: 'small muted' }, `이번 달 Suno 유료 곡 ${state.sunoThisMonth}개. 상업용 다운로드는 월 Pro 20곡, Premier 60곡이다.`))),
    h('div', { class: 'panel' }, h('h2', {}, '표지와 소개'), p.cover ? h('img', { class: 'cover', src: `/files/${id}/${p.cover}`, alt: '현재 표지' }) : null,
      field('표지 이미지(가로 16:9)', h('input', { type: 'file', accept: '.png,.jpg,.jpeg,.webp', disabled: locked, onchange: act(async (e) => { await api('POST', `${url}/cover`, e.target.files[0]); await draw(); }) })), h('br'),
      field('제목', h('input', { value: p.title, maxlength: 60, onchange: save('title') })), h('br'), field('한 줄 소개', h('input', { value: p.line, maxlength: 200, onchange: save('line') })), h('br'),
      field('내가 한 창작 작업', h('textarea', { value: p.humanNote, maxlength: 2000, placeholder: '선곡 기준, 편곡, 직접 연주한 부분', onchange: save('humanNote') }))),
    h('div', { class: 'panel' }, h('h2', {}, '공개 준비'), p.rendered ? h('div', {}, h('video', { controls: true, preload: 'metadata', style: 'width:100%;border-radius:5px', src: `/files/${id}/${p.rendered.playlist}` }),
      h('div', { class: 'row' }, h('a', { class: 'btn', href: `/files/${id}/${p.rendered.playlist}`, download: '' }, '긴 영상'), p.rendered.shorts.map((s, i) => h('a', { class: 'btn', href: `/files/${id}/${s}`, download: '' }, `쇼츠 ${i + 1}`)))) : null,
      h('ul', { class: 'list checks' }, p.checks.map((c) => h('li', { class: c.ok ? '' : c.blocking ? 'no' : 'tip' }, c.label, c.ok ? null : h('small', {}, c.fix)))),
      h('h3', {}, '유튜브 설명문'), h('pre', {}, p.description), h('div', { class: 'row' }, h('button', { class: 'mini', onclick: copy(p.description) }, '설명문 복사'), h('a', { class: 'btn', href: `/files/${id}/rights.csv` }, '권리 장부')))))];
}

function guide() {
  const out = h('p', {}), won = h('input', { type: 'number', value: 3000000, min: 0 }), rpm = h('input', { type: 'number', value: 1.5, min: .1, step: .1 }), rate = h('input', { type: 'number', value: 1400, min: 1 });
  const calc = () => { const v = (won.value / rate.value / rpm.value) * 1000; out.textContent = Number.isFinite(v) ? `월 약 ${Math.round(v / 10000).toLocaleString()}만 조회가 필요하다. 하루 약 ${Math.round(v / 30000) ? (v / 300000).toFixed(1) : 0}만 조회다.` : '숫자를 적는다.'; };
  [won, rpm, rate].forEach((x) => x.addEventListener('input', calc)); calc();
  const ul = (...x) => h('ul', {}, x.map((t) => h('li', {}, t))), link = (t, u) => h('a', { href: u, target: '_blank', rel: 'noreferrer' }, t);
  return h('div', { class: 'guide' }, h('h1', {}, '오래 가는 채널을 만드는 법'), h('p', { class: 'muted' }, '2026년 12월 26일에 확인한 내용이다. 정책은 바뀌니 신청 전에 원문을 다시 본다.'),
    h('h2', {}, '월 300만 원에 필요한 조회 수'), h('div', { class: 'panel' }, h('div', { class: 'row' }, field('월 목표(원)', won), field('1,000회당 수익(달러)', rpm), field('환율(가정)', rate)), h('br'), h('strong', {}, out),
      h('p', { class: 'small muted' }, 'vidIQ의 추정으로는 로파이의 1,000회당 수익이 미국 기준 0.9~2.4달러다. 추정치이며 수입을 보장하지 않는다. 첫 수익이 나면 내 스튜디오 숫자로 바꾼다.')),
    h('h2', {}, '수익화 조건'), ul('2027년 2월 1일부터 새로 신청하는 채널은 구독자 1,000명과 최근 365일 유효 시청 8,000시간이 필요하다. 지금 기준인 4,000시간의 두 배다.', '평균 20분을 듣는다면 8,000시간은 약 24,000회 재생이다. 긴 플리가 유리한 이유다.', '팬 후원과 쇼핑은 구독자 500명과 3,000시간부터 열린다.'), h('p', {}, link('유튜브 파트너 프로그램 변경 안내', 'https://support.google.com/youtube/answer/12843009')),
    h('h2', {}, '수익화가 막히는 채널'), ul('틀에 찍은 듯한 대량 생산, 반복 콘텐츠는 AI를 썼든 아니든 수익화에서 빠진다. 매일 자동으로 올리는 것보다 매주 한두 편을 제대로 만든다.', 'AI 음악이 영상의 중심이면 업로드할 때 AI 사용을 표시한다. 유튜브는 표시만으로 노출이나 수익 자격이 줄지 않는다고 설명한다.', '전부 AI로 만든 곡은 YouTube Music과 Premium 구독 수익 배분에서 빠지고 있다고 보도됐다. 일반 광고 수익에 미치는 영향은 확인되지 않았다.', '남의 곡을 모으거나 속도와 음정만 바꾼 곡은 허락을 받았어도 수익화가 안 될 수 있다.'), h('p', {}, link('유튜브 채널 수익 창출 정책', 'https://support.google.com/youtube/answer/1311392')),
    h('h2', {}, '내 저작권으로 등록하려면'), ul('프롬프트만 넣어 나온 곡은 내 저작권으로 등록하기 어렵다. 한국의 등록 기준은 사람의 창작적 기여다.', '등록을 노리는 곡은 멜로디나 코드를 직접 만들거나, 한 파트를 직접 연주하고 편곡한다. 등록할 때는 내가 만든 부분을 밝힌다.', 'Suno 유료 플랜도 저작권이 생긴다고 보증하지 않는다. 상업 사용 허락과 저작권은 다르다.', '채택한 곡의 출처, 날짜, 작업 내용은 권리 장부에 남는다. DAW 프로젝트 파일과 녹음 원본도 보관한다.', 'AI로만 만든 곡은 Content ID에 등록하지 않는다. 비슷한 곡과 분쟁이 생길 수 있다.'),
    h('h2', {}, '성장 운영'), h('p', { class: 'muted' }, '여기부터는 공식 규칙이 아니라 운영 제안이다. 내 채널 숫자로 확인하며 바꾼다.'), ul('한 채널에는 한 세계만 둔다. 같은 고양이, 같은 그림체, 한 단어 제목처럼 바로 알아볼 표지를 유지한다.', '검색되는 상황을 고른다. 비 오는 날 카페, 새벽 작업, 일요일 아침처럼 듣는 순간이 분명해야 한다.', '첫 곡을 가장 좋은 곡으로 둔다. 처음 30초의 이탈을 보고 다음 편의 첫 곡을 고른다.', '플리 하나에서 쇼츠 세 개를 만들어 긴 영상으로 연결한다.', '8편을 올린 뒤 클릭률과 평균 시청 시간이 높은 장면 두 개를 골라 시리즈로 늘린다.', '광고만 기다리지 말고 배경 그림 판매, 매장용 음악, 멤버십처럼 조회 수에 덜 기대는 수입을 함께 시험한다.'));
}

function showJobs(jobs, engineOn) {
  $('#engine').textContent = engineOn === null ? '' : engineOn ? '음악 엔진 켜짐' : '음악 엔진 꺼짐. npm run engine으로 켠다';
  $('#engine').className = engineOn ? 'small muted' : 'small warn';
  const live = jobs.filter((j) => ['running', 'queued'].includes(j.state)), last = jobs.filter((j) => ['done', 'failed'].includes(j.state)).slice(-3).reverse();
  $('#jobs').replaceChildren(...(live.length || last.length ? [...live, ...last] : []).map((j) => h('div', { class: `job ${j.state}` }, h('b', {}, j.title), h('span', {}, { queued: '기다리는 중', running: j.step, done: `끝남: ${j.kind === 'render' ? '영상' : j.step}`, failed: `실패: ${j.error}` }[j.state]),
    j.state === 'running' ? h('progress', { max: 100, value: j.pct }) : null, live.includes(j) && !(j.kind === 'render' && j.state === 'running') ? h('div', {}, h('button', { class: 'mini', onclick: act(async () => { await api('DELETE', `jobs/${j.id}`); await poll(); }) }, '멈추기')) : null)));
  if (!live.length && !last.length) $('#jobs').replaceChildren(h('p', { class: 'small muted' }, '기다리는 작업이 없다.'));
}
/** 새 곡이나 영상이 나왔을 때만 화면을 다시 그린다. 글을 쓰는 중이면 끝날 때까지 미룬다. */
async function poll() {
  try {
    const { jobs, engineOn } = await api('GET', 'jobs'); showJobs(jobs, engineOn);
    const now = JSON.stringify(jobs.map((j) => [j.id, j.state, j.kind === 'generate' ? j.step : '']));
    const typing = document.activeElement?.closest('#main input,#main textarea,#main select');
    if (now !== seen && !typing) { const first = !seen; seen = now; if (!first) await draw(); }
  } catch { $('#engine').textContent = '스튜디오 서버와 연결이 끊겼다. npm start로 다시 켠다'; $('#engine').className = 'small warn'; }
}

async function draw() {
  state = await api('GET', 'state');
  const hash = location.hash || '#/', id = hash.match(/^#\/p\/([\w-]+)$/)?.[1], y = $main.scrollTop, opened = [...$main.querySelectorAll('details')].map((d) => d.open);
  if (!id) project = null;
  const view = id ? await studio(id) : hash === '#/refs' ? refs() : hash === '#/guide' ? guide() : home();
  $main.replaceChildren(...[view].flat().filter(Boolean));
  $main.querySelectorAll('details').forEach((d, i) => { if (opened[i]) d.open = true; });
  document.querySelectorAll('.side>a:not(.brand)').forEach((a) => a.getAttribute('href') === (id ? '#/' : hash) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $main.scrollTop = y; paint(); mark();
}
const go = () => draw().catch((x) => $main.replaceChildren(h('p', {}, x.message), h('a', { href: '#/' }, '내 플리로 가기')));
addEventListener('hashchange', () => { open.clear(); $main.replaceChildren(); go(); });
addEventListener('resize', () => { paint(); tick(); });
go(); poll(); setInterval(poll, 3000);
