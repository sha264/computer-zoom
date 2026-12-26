import { simulate, T_END, MAX } from './sim.js';
import { Camera } from './camera.js';
import { render } from './draw.js';
import { lang, ir, asm, code } from './levels-soft.js';
import { cpu, alu, adder, fa } from './levels-hard.js';
import { cmos, mos, phys } from './levels-phys.js';

const LEVELS = [lang, ir, asm, code, cpu, alu, adder, fa, cmos, mos, phys];
const DEF = Object.fromEntries(LEVELS.map(d => [d.id, d]));
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---- 共有する状態。どの階層もこれだけを見て描く ----
const env = { sim: simulate(3, 5), T: 0, hits: [] };
let sel = null, playing = false, stepTo = null, dirty = true, segs = [], railNodes = [];

const memo = new Map();
const childrenOf = n => {
  if (!memo.has(n.key)) memo.set(n.key, n.def.kids(n.p).map(k => ({ ...k, def: DEF[k.to], key: n.key + '/' + k.id })));
  return memo.get(n.key);
};
const root = { def: lang, p: {}, key: 'root' };
const cam = new Camera(root, childrenOf);

// 複数ある入口のうち、最後に入ったもの（初期値は変化が分かりやすいもの）を覚えておく
const lastChild = {}, FIRST = { adder: 'fa0', fa: 'and1', cmos: 'n1' };
const pickChild = n => {
  const ks = childrenOf(n), want = lastChild[n.def.id] ?? FIRST[n.def.id];
  return ks.find(k => k.id === want) ?? ks.find(k => k.id === FIRST[n.def.id]) ?? ks[0];
};
function fullPath() {
  const p = [...cam.path];
  for (let c; (c = pickChild(p[p.length - 1])); ) p.push(c);
  return p;
}
const infoOf = (n, id) => {
  if (n.def.infoOf) return n.def.infoOf(id, n.p, env.sim, env.T);
  const i = n.def.info[id];
  return i && [i[0], typeof i[1] === 'function' ? i[1](n.p, env.sim, env.T) : i[1]];
};
const kidOf = (n, id) => childrenOf(n).find(c => c.id === id);

// ---- 時間: 1ステップの細かさは、今いる階層で決まる ----
const posOf = T => { const i = segIndex(T); const s = segs[i]; return i + (T - s.t0) / (s.t1 - s.t0); };
const timeOf = q => { const i = Math.min(segs.length - 1, Math.floor(q)), s = segs[i]; return s.t0 + (s.t1 - s.t0) * Math.min(1, q - i); };
function segIndex(T) { const i = segs.findIndex(s => T < s.t1 - 1e-6); return i < 0 ? segs.length - 1 : i; }
function setPlaying(v) { if (v && env.T >= T_END - 1e-6) env.T = 0; playing = v; stepTo = null; dirty = true; }
function step(d) {
  playing = false;
  const q = posOf(env.T);
  stepTo = d > 0 ? Math.min(segs.length, Math.floor(q + 1 + 1e-6)) : Math.max(0, Math.ceil(q - 1 - 1e-6));
  dirty = true;
}
function advance(dt) {
  if (!playing && stepTo == null) return false;
  let q = posOf(env.T);
  if (stepTo != null) {
    const d = Math.sign(stepTo - q) || 1, v = d > 0 ? 1.1 : 5;
    q = calm.matches ? stepTo : d > 0 ? Math.min(stepTo, q + dt * v) : Math.max(stepTo, q - dt * v);
    if (Math.abs(q - stepTo) < 1e-6) { env.T = stepTo >= segs.length ? T_END : segs[stepTo].t0; stepTo = null; return true; }
  } else {
    q += dt / 1.5 * +$('speed').value;
    if (q >= segs.length) { env.T = T_END; playing = false; return true; }
  }
  env.T = timeOf(q);
  return true;
}

// ---- 移動 ----
function flyLevel(i) { cam.flyTo(fullPath().slice(0, i + 1), calm.matches); hideHint(); dirty = true; }
function flyNode(parent, child) {
  const i = cam.path.findIndex(n => n.key === parent.key);
  if (i < 0) { // 隣の要素の中を直接選んだ場合
    const up = cam.path.findIndex(n => childrenOf(n).some(c => c.key === parent.key));
    if (up < 0) return;
    cam.flyTo([...cam.path.slice(0, up + 1), parent, child], calm.matches);
  } else cam.flyTo([...cam.path.slice(0, i + 1), child], calm.matches);
  hideHint(); dirty = true;
}
const hideHint = () => $('hint').classList.add('off');

// ---- 画面の更新 ----
const put = (el, s) => { if (el.textContent !== s) el.textContent = s; };
const rail = $('rail'), railBtns = [];
{
  let group = '';
  LEVELS.forEach((d, i) => {
    if (d.group !== group) { group = d.group; rail.append(Object.assign(document.createElement('h3'), { textContent: group })); }
    const b = document.createElement('button'); b.type = 'button';
    b.append(Object.assign(document.createElement('b'), { textContent: d.name }), document.createElement('span'));
    b.onclick = () => { flyLevel(i); toggleLadder(false); };
    rail.append(b); railBtns.push(b);
  });
}
function toggleLadder(v) { rail.classList.toggle('open', v); $('ladderBtn').setAttribute('aria-expanded', v); $('ladderBtn').textContent = v ? '閉じる' : '全階層'; }

let shownKey = '', segSig = '', railCur = -1;
function onLevel() {
  const n = cam.node;
  for (let i = 1; i < cam.path.length; i++) lastChild[cam.path[i - 1].def.id] = cam.path[i].id;
  if (n.key !== shownKey) {
    if (stepTo != null) { env.T = stepTo >= segs.length ? T_END : segs[stepTo].t0; stepTo = null; }
    shownKey = n.key; if (sel && sel.key !== n.key) sel = null;
    railNodes = fullPath();
  }
  segs = n.def.segs(n.p, env.sim);
}
function updateDom() {
  const n = cam.node, { sim, T } = env, i = LEVELS.indexOf(n.def);
  railNodes.forEach((m, j) => put(railBtns[j].lastChild, m.def.live(m.p, sim, T)));
  if (i !== railCur) {
    railCur = i;
    railBtns.forEach((b, j) => j === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
    if (!rail.classList.contains('open')) { const b = railBtns[i]; rail.scrollTo({ left: b.offsetLeft - rail.clientWidth / 2 + b.offsetWidth / 2, top: b.offsetTop - rail.offsetTop - rail.clientHeight / 2 }); }
  }
  const selInfo = sel && infoOf(sel.node, sel.id);
  put($('it'), selInfo ? selInfo[0] : n.def.name);
  put($('rel'), selInfo ? '' : n.def.rel ?? '');
  put($('ip'), selInfo ? selInfo[1] : n.def.about);
  $('enter').hidden = !(sel && kidOf(sel.node, sel.id));
  put($('r'), T >= T_END ? String(sim.sum) : '?');

  const sig = shownKey + segs.map(s => s.short).join();
  if (sig !== segSig) {
    segSig = sig;
    $('segs').replaceChildren(...segs.map(s => Object.assign(document.createElement('i'), { textContent: s.short, title: s.short })));
    $('seek').max = segs.length;
    buildA11y();
  }
  const q = posOf(T), k = segIndex(T);
  [...$('segs').children].forEach((e, j) => { e.style.setProperty('--p', Math.max(0, Math.min(1, q - j)) * 100 + '%'); e.classList.toggle('cur', j === k && T > 0 && T < T_END); });
  if (document.activeElement !== $('seek') || playing || stepTo != null) $('seek').value = q;
  // ステップの切れ目で止まっているときは、終わったばかりのステップを説明する
  const atEnd = !playing && stepTo == null && k > 0 && T < T_END && T - segs[k].t0 < 1e-6;
  const cur = segs[atEnd ? k - 1 : k];
  put($('now'), T <= 0 ? `準備完了。再生か ▷ で ${sim.a} + ${sim.b} を実行する` : T >= T_END ? `完了。${sim.a} + ${sim.b} = ${sim.sum}` : cur.text(sim));
  $('play').setAttribute('aria-label', playing ? '停止' : '再生');
  $('playIcon').setAttribute('d', playing ? 'M7 5h3v14H7zM14 5h3v14h-3z' : 'M7 4v16l13-8z');
  $('next').disabled = T >= T_END; $('prev').disabled = $('reset').disabled = T <= 0;
  $('out').disabled = cam.path.length === 1; $('in').disabled = i === LEVELS.length - 1;
}
let a11yDue = false;
function buildA11y() { a11yDue = true; }
function fillA11y() {
  a11yDue = false;
  const n = cam.node, ids = [...new Set(env.hits.filter(h => h.node.key === n.key).map(h => h.id))];
  $('a11y').replaceChildren(...ids.map(id => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = infoOf(n, id)?.[0] ?? id;
    b.onfocus = () => { sel = { node: n, key: n.key, id }; dirty = true; };
    b.onclick = () => { const c = kidOf(n, id); if (c) flyNode(n, c); };
    const li = document.createElement('li'); li.append(b); return li;
  }));
}

const cv = $('cv'), ctx = cv.getContext('2d');
let last = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  const moved = cam.tick(dt);
  if (moved || dirty) onLevel();
  const ran = advance(dt);
  if (moved || ran || dirty) {
    dirty = false;
    render(ctx, env, cam, sel);
    updateDom();
    if (a11yDue && !cam.anim) fillA11y();
  }
  requestAnimationFrame(frame);
}
new ResizeObserver(() => {
  const r = cv.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1);
  if (!r.width || !r.height) return;
  cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); ctx.setTransform(d, 0, 0, d, 0, 0);
  cam.resize(r.width, r.height); dirty = true;
  render(ctx, env, cam, sel);
}).observe(cv);

// ---- 図の操作 ----
const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const hitAt = (x, y) => {
  for (const m of [0, 8]) for (let i = env.hits.length - 1; i >= 0; i--) {
    const h = env.hits[i];
    if (x >= h.x - m && x <= h.x + h.w + m && y >= h.y - m && y <= h.y + h.h + m) return h;
  }
};
const ptr = new Map(); let moved = 0, pinched = false;
cv.addEventListener('pointerdown', e => {
  try { cv.setPointerCapture(e.pointerId); } catch {}
  if (!ptr.size) { moved = 0; pinched = false; }
  ptr.set(e.pointerId, at(e)); if (ptr.size > 1) pinched = true;
});
cv.addEventListener('pointermove', e => {
  const p = at(e), o = ptr.get(e.pointerId);
  if (!o) { cv.classList.toggle('on', !!hitAt(...p)); return; }
  if (ptr.size === 1) {
    moved += Math.hypot(p[0] - o[0], p[1] - o[1]);
    if (moved > 6 && !pinched) { cam.pan(p[0] - o[0], p[1] - o[1]); cv.classList.add('drag'); hideHint(); }
  } else {
    const other = [...ptr].find(([id]) => id !== e.pointerId)[1];
    const d0 = Math.hypot(o[0] - other[0], o[1] - other[1]), d1 = Math.hypot(p[0] - other[0], p[1] - other[1]);
    cam.pan((p[0] - o[0]) / 2, (p[1] - o[1]) / 2);
    if (d0 > 10 && d1 > 10) cam.zoom((d1 / d0) ** 1.5, (p[0] + other[0]) / 2, (p[1] + other[1]) / 2);
    hideHint();
  }
  ptr.set(e.pointerId, p); dirty = true;
});
const lift = e => {
  if (!ptr.delete(e.pointerId)) return;
  cv.classList.remove('drag');
  if (e.type === 'pointerup' && !pinched && moved <= 6) {
    const h = hitAt(...at(e));
    if (h && sel && sel.key === h.node.key && sel.id === h.id) { const c = kidOf(h.node, h.id); if (c) flyNode(h.node, c); }
    else sel = h ? { node: h.node, key: h.node.key, id: h.id } : null;
  }
  dirty = true;
};
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const dy = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
  cam.zoom(Math.exp(-Math.max(-120, Math.min(120, dy)) * (e.ctrlKey ? .012 : .0028)), ...at(e));
  hideHint(); dirty = true;
}, { passive: false });

const deeper = () => {
  const n = cam.node, c = (sel && kidOf(sel.node, sel.id));
  if (c) flyNode(sel.node, c); else flyLevel(Math.min(LEVELS.length - 1, LEVELS.indexOf(n.def) + 1));
};
const shallower = () => flyLevel(Math.max(0, cam.path.length - 2));
$('in').onclick = deeper; $('out').onclick = shallower; $('enter').onclick = deeper;
$('play').onclick = () => setPlaying(!playing);
$('next').onclick = () => step(1); $('prev').onclick = () => step(-1);
$('reset').onclick = () => { setPlaying(false); env.T = 0; };
$('seek').oninput = e => { playing = false; stepTo = null; env.T = +e.target.value >= segs.length ? T_END : timeOf(+e.target.value); dirty = true; };
$('ladderBtn').onclick = () => toggleLadder(!rail.classList.contains('open'));
addEventListener('keydown', e => {
  if (e.key === 'Escape') { toggleLadder(false); sel = null; dirty = true; return; }
  if (e.target.closest('input,select') || e.metaKey || e.ctrlKey || e.altKey) return;
  const f = { ArrowRight: () => step(1), ArrowLeft: () => step(-1), ArrowDown: deeper, ArrowUp: shallower, '+': deeper, '-': shallower }[e.key]
    ?? (e.key === ' ' && !e.target.closest('button') ? $('play').onclick : null);
  if (f) { e.preventDefault(); f(); }
});

// 入力を変えても、見ている階層と時刻はそのまま
function readInputs(commit) {
  const v = ['a', 'b'].map(id => {
    const el = $(id); let x = parseInt(el.value, 10);
    if (Number.isNaN(x)) x = commit ? 0 : null; else x = Math.min(MAX, Math.max(0, x));
    if (x != null && (commit || String(x) !== el.value && +el.value !== x)) el.value = x;
    return x;
  });
  if (v.some(x => x == null)) return;
  stepTo = null; env.sim = simulate(...v); dirty = true;
}
for (const id of ['a', 'b']) { $(id).oninput = () => readInputs(false); $(id).onchange = () => readInputs(true); $(id).onfocus = e => e.target.select(); }
readInputs(true);
requestAnimationFrame(frame);

// 確認用: コンソールから zoomTo('adder', 6.5) のように、階層と時刻を指定して開く
window.zoomTo = (id, T = env.T, picks = {}) => {
  Object.assign(lastChild, picks);
  const base = [root]; for (let c; (c = pickChild(base[base.length - 1])); ) base.push(c);
  cam.path = base.slice(0, LEVELS.indexOf(DEF[id]) + 1); cam.set(cam.fitOf(cam.node)); cam.anim = null;
  playing = false; stepTo = null; env.T = T; hideHint(); onLevel(); render(ctx, env, cam, sel); updateDom();
};
