// 描画の共通部品。座標は場面の座標、線幅と文字は画面上の大きさに応じて自動で調整・消滅する。
import { analog, valueAt } from './sim.js';

export const C = {
  ink: '#1d2733', mute: '#6b7785', line: '#b9c2cc', pale: '#f3f5f7', white: '#ffffff',
  a: '#2563eb', b: '#8b2fc9', r: '#13803c', one: '#d9480f', zero: '#94a0ad', now: '#fff3bf', nowLine: '#e0a800',
  elec: '#0e7490', hole: '#be185d', aBg: '#eaf1ff', bBg: '#f6ecfd', rBg: '#e6f5eb', oneBg: '#ffeee5',
};
const MONO = 'ui-monospace,"SF Mono",Menlo,Consolas,"Roboto Mono",monospace';
const SANS = '"Hiragino Sans","Noto Sans JP","Yu Gothic UI",Meiryo,system-ui,sans-serif';
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const clamp01 = x => Math.min(1, Math.max(0, x));
export const mix = (c1, c2, t) => {
  const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const a = p(c1), b = p(c2);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`;
};
export const sigColor = v => mix(C.zero, C.one, v);

export class Pen {
  constructor(ctx, env, node, ox, oy, s, alpha) { Object.assign(this, { ctx, env, node, ox, oy, s, alpha, faces: {} }); }
  get T() { return this.env.T; }
  get sim() { return this.env.sim; }
  X(x) { return this.ox + x * this.s; }
  Y(y) { return this.oy + y * this.s; }
  lw(w) { return Math.min(Math.max(w * this.s, 0.8), w * 1.7); }
  fade(a, fn) { const k = this.alpha; this.alpha *= a; if (this.alpha > .01) fn(); this.alpha = k; }
  /** 中身が見えてくるにつれて消える、拡大前の顔 */
  face(id, fn) { this.fade(this.faces[id] ?? 1, fn); }

  shape(cmds, { fill, stroke, w = 2, dash, a = 1 } = {}) {
    const c = this.ctx; c.beginPath();
    for (const [k, ...p] of cmds) {
      const q = p.map((v, i) => i % 2 ? this.Y(v) : this.X(v));
      k === 'M' ? c.moveTo(...q) : k === 'L' ? c.lineTo(...q) : k === 'C' ? c.bezierCurveTo(...q) : k === 'Q' ? c.quadraticCurveTo(...q) : c.closePath();
    }
    this.paint(fill, stroke, w, dash, a);
  }
  paint(fill, stroke, w, dash, a = 1) {
    const c = this.ctx; c.globalAlpha = this.alpha * a;
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) {
      c.strokeStyle = stroke; c.lineWidth = this.lw(w); c.lineJoin = 'round'; c.lineCap = dash ? 'butt' : 'round';
      c.setLineDash(dash ? dash.map(d => d * Math.min(this.s, 2)) : []); c.stroke();
    }
  }
  rect(x, y, w, h, o = {}) {
    const c = this.ctx, r = Math.min((o.r ?? 6) * this.s, 14);
    c.beginPath(); c.roundRect(this.X(x), this.Y(y), w * this.s, h * this.s, Math.min(r, w * this.s / 2, h * this.s / 2));
    this.paint(o.fill, o.stroke, o.w ?? 1.5, o.dash, o.a);
  }
  box(x, y, w, h, on, o = {}) { this.rect(x, y, w, h, { fill: on ? C.now : C.white, stroke: on ? C.nowLine : C.line, ...o }); }
  circle(x, y, r, o = {}) { const c = this.ctx; c.beginPath(); c.arc(this.X(x), this.Y(y), Math.max(r * this.s, .1), 0, 7); this.paint(o.fill, o.stroke, o.w ?? 1.5, null, o.a); }
  line(pts, stroke = C.line, w = 2, o = {}) { this.shape(pts.map((p, i) => [i ? 'L' : 'M', ...p]), { stroke, w, ...o }); }
  arrow(x, y, dir, color, z = 6) {
    z = Math.min(z, 11 / this.s);
    const [dx, dy] = { d: [0, 1], u: [0, -1], l: [-1, 0], r: [1, 0] }[dir];
    this.shape([['M', x, y], ['L', x - dx * z * 1.4 + dy * z * .8, y - dy * z * 1.4 + dx * z * .8], ['L', x - dx * z * 1.4 - dy * z * .8, y - dy * z * 1.4 - dx * z * .8], ['Z']], { fill: color });
  }
  text(s, x, y, size = 18, o = {}) {
    const px = size * this.s;
    const vis = smooth(3.5, 6, px) * (1 - smooth(this.env.big, this.env.big * 1.6, px));
    if (vis <= 0) return;
    const c = this.ctx; c.globalAlpha = this.alpha * vis * (o.a ?? 1);
    c.font = `${o.bold ? 700 : 400} ${px}px ${o.mono ? MONO : SANS}`;
    c.textAlign = o.al ?? 'center'; c.textBaseline = 'middle';
    if (o.halo) { c.strokeStyle = C.white; c.lineWidth = Math.max(3, px * .3); c.lineJoin = 'round'; c.setLineDash([]); c.strokeText(s, this.X(x), this.Y(y)); }
    c.fillStyle = o.color ?? C.ink; c.fillText(s, this.X(x), this.Y(y));
  }
  mono(s, x, y, size, o = {}) { this.text(s, x, y, size, { mono: true, ...o }); }
  charW(size) {
    if (!this.env.cw) { this.ctx.font = `400 100px ${MONO}`; this.env.cw = this.ctx.measureText('MMMMMMMMMM').width / 1000; }
    return this.env.cw * size;
  }
  /** 色分けしたコード。[文字, 色, 太字] の並び。各片の中心xを返す */
  code(parts, x, y, size) {
    const cw = this.charW(size); const mid = [];
    for (const [t, color, bold] of parts) {
      this.mono(t, x, y, size, { color, bold, al: 'left' });
      mid.push(x + cw * t.length / 2); x += cw * t.length;
    }
    return mid;
  }

  partial(pts, p) {
    let len = 0; const L = pts.slice(1).map((q, i) => { const l = Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]); len += l; return l; });
    let left = len * p; const out = [pts[0]];
    for (let i = 0; i < L.length; i++) {
      if (left >= L[i]) { out.push(pts[i + 1]); left -= L[i]; continue; }
      const k = left / L[i]; out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]); break;
    }
    return out;
  }
  /** 値が t0→t1 に流れる配線。流れている間は値の札が動く */
  flow(pts, color, t0, t1, label, o = {}) {
    const p = clamp01((this.T - t0) / (t1 - t0)), w = o.w ?? 2.5;
    this.line(pts, C.line, w * .7);
    if (p > 0) { const q = this.partial(pts, p); this.line(q, color, w); if (p < 1) this.tag(label, ...q[q.length - 1], color); }
    if (o.head !== false) {
      const [a, b] = pts.slice(-2);
      this.arrow(...b, b[0] > a[0] ? 'r' : b[0] < a[0] ? 'l' : b[1] > a[1] ? 'd' : 'u', p >= 1 ? color : C.line);
    }
  }
  tag(s, x, y, color, size = 17) {
    s = String(s ?? ''); const w = Math.max(size * 1.3, s.length * size * (/[^\x00-\x7f]/.test(s) ? 1 : .62) + 12);
    this.rect(x - w / 2, y - size * .72, w, size * 1.44, { fill: color, r: 8 });
    this.text(s, x, y, size, { color: C.white, bold: true, mono: !/[^\x00-\x7f]/.test(s) });
  }
  /** 0/1 の信号線。変化したときだけ新しい値の波面が進む */
  sig(pts, net, w = 2.5) {
    const W = .2; let e = null;
    for (const x of net.evs) if (this.T > x.t - W) e = x;
    const now = e ? e.v : net.init;
    const p = e ? clamp01((this.T - (e.t - W)) / W) : 1;
    const ww = v => v ? w * 1.35 : w;
    if (p >= 1) return this.line(pts, sigColor(now), ww(now));
    this.line(pts, sigColor(1 - now), ww(1 - now));
    const q = this.partial(pts, p); this.line(q, sigColor(now), ww(now));
    this.circle(...q[q.length - 1], 6, { fill: sigColor(now) });
  }
  /** 0/1 の札 */
  bit(x, y, net, r = 13, o = {}) {
    const big = smooth(this.env.big * .6, this.env.big * .9, r * this.s);
    if (big > 0) return big < 1 && this.fade(1 - big, () => this.chip(x, y, net, r, o));
    this.chip(x, y, net, r, o);
  }
  chip(x, y, net, r, o) {
    const v = typeof net === 'number' ? net : valueAt(net, this.T), on = v === 1;
    this.circle(x, y, r, { fill: on ? C.oneBg : C.white, stroke: on ? C.one : C.zero, w: 1.5 });
    this.mono(String(v), x, y + r * .06, r * 1.35, { bold: true, color: on ? C.one : C.mute });
    if (o.name) this.text(o.name, x - r - 5, y, r * 1.25, { al: 'right', color: o.color ?? C.ink, bold: true, halo: true });
  }
  dot(x, y, net) { this.circle(x, y, 4, { fill: net ? sigColor(analog(net, this.T)) : C.mute }); }

  /** 選べる要素として登録する */
  item(id, x, y, w, h) {
    if (this.alpha < .5) return;
    const H = { node: this.node, id, x: this.X(x), y: this.Y(y), w: w * this.s, h: h * this.s };
    if (H.x > this.env.vw || H.y > this.env.vh || H.x + H.w < 0 || H.y + H.h < 0) return;
    this.env.hits.push(H);
  }
}

/** 場面を描き、十分に拡大された要素の中身を再帰的に描く */
function drawNode(ctx, env, cam, node, ox, oy, s, alpha) {
  const pen = new Pen(ctx, env, node, ox, oy, s, alpha);
  const kids = cam.childrenOf(node).map(c => {
    const r = c.rect, x = pen.X(r.x), y = pen.Y(r.y), cs = r.w * s / c.def.w;
    const seen = x < cam.vw && y < cam.vh && x + r.w * s > 0 && y + r.h * s > 0;
    const a = seen ? smooth(.44, .68, cs / cam.fitScale(c)) : 0;
    pen.faces[c.id] = 1 - a;
    return { c, x, y, cs, a };
  });
  // 中に入ったら、周囲(一つ上の階層)は薄くして文脈だけ残す
  pen.fade(1 - .72 * Math.max(0, ...kids.map(k => k.a)), () => node.def.draw(pen, node.p));
  for (const { c, x, y, cs, a } of kids) if (a > 0) {
    ctx.globalAlpha = alpha * a; ctx.fillStyle = C.white;
    ctx.fillRect(x, y, c.def.w * cs, c.def.h * cs);
    drawNode(ctx, env, cam, c, x, y, cs, alpha * a);
  }
}

export function render(ctx, env, cam, sel) {
  env.hits = []; env.vw = cam.vw; env.vh = cam.vh; env.big = Math.max(40, Math.min(cam.vw, cam.vh) * .085);
  ctx.clearRect(0, 0, cam.vw, cam.vh);
  // 今の場面から、画面を覆う祖先までさかのぼって描き始める
  let c = { x: cam.x, y: cam.y, s: cam.s }, i = cam.path.length - 1;
  const covers = () => { const d = cam.path[i].def, l = cam.vw / 2 - c.x * c.s, t = cam.vh / 2 - c.y * c.s; return l <= 0 && t <= 0 && l + d.w * c.s >= cam.vw && t + d.h * c.s >= cam.vh; };
  for (let k = 0; k < 3 && i > 0 && !covers(); k++) { c = cam.up(c, cam.path[i]); i--; }
  drawNode(ctx, env, cam, cam.path[i], cam.vw / 2 - c.x * c.s, cam.vh / 2 - c.y * c.s, c.s, 1);
  if (sel) {
    const h = env.hits.find(h => h.node.key === sel.key && h.id === sel.id);
    if (h) {
      ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(h.x - 4, h.y - 4, h.w + 8, h.h + 8, 8); ctx.stroke();
    }
  }
}
