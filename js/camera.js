// カメラ = { path:[node...], x, y, s }。x,y は path 末尾の場面の座標、s は px/単位。
// 階層ごとに座標系を取り直すので、何段拡大しても桁落ちしない。
const FIT = 0.96, ENTER = 0.62, LEAVE = 0.5;

export class Camera {
  constructor(root, childrenOf) {
    this.childrenOf = childrenOf;
    this.vw = 800; this.vh = 600;
    this.path = [root];
    Object.assign(this, this.fitOf(root));
    this.anim = null;
  }
  get node() { return this.path[this.path.length - 1]; }
  fitScale(n) { return Math.min(this.vw / n.def.w, this.vh / n.def.h) * FIT; }
  fitOf(n) { return { x: n.def.w / 2, y: n.def.h / 2, s: this.fitScale(n) }; }
  up(c, n) { const k = n.rect.w / n.def.w; return { x: n.rect.x + c.x * k, y: n.rect.y + c.y * k, s: c.s / k }; }
  down(c, n) { const k = n.rect.w / n.def.w; return { x: (c.x - n.rect.x) / k, y: (c.y - n.rect.y) / k, s: c.s * k }; }

  resize(w, h) {
    const rel = this.s / this.fitScale(this.node);
    this.vw = w; this.vh = h;
    this.s = this.fitScale(this.node) * rel;
  }
  set(c) { this.x = c.x; this.y = c.y; this.s = c.s; }
  normalize() {
    for (let guard = 0; guard < 24; guard++) {
      const n = this.node, m = 0.13;
      const out = this.x < -n.def.w * m || this.x > n.def.w * (1 + m) || this.y < -n.def.h * m || this.y > n.def.h * (1 + m);
      if (this.path.length > 1 && (out || this.s < this.fitScale(n) * LEAVE)) {
        this.set(this.up(this, n)); this.path = this.path.slice(0, -1);
        if (!out) return;
        continue;
      }
      const c = this.childrenOf(n).find(c => {
        const d = this.down(this, c);
        return d.s >= this.fitScale(c) * ENTER && d.x > -c.def.w * .12 && d.x < c.def.w * 1.12 && d.y > -c.def.h * .12 && d.y < c.def.h * 1.12;
      });
      if (!c) break;
      this.set(this.down(this, c)); this.path = [...this.path, c];
    }
    if (this.path.length === 1) {
      const n = this.node;
      this.s = Math.max(this.s, this.fitScale(n) * 0.9);
      this.x = Math.min(n.def.w, Math.max(0, this.x)); this.y = Math.min(n.def.h, Math.max(0, this.y));
    }
    if (!this.childrenOf(this.node).length) this.s = Math.min(this.s, this.fitScale(this.node) * 3);
  }
  toWorld(px, py) { return { x: this.x + (px - this.vw / 2) / this.s, y: this.y + (py - this.vh / 2) / this.s }; }

  pan(dx, dy) { this.anim = null; this.x -= dx / this.s; this.y -= dy / this.s; this.normalize(); }

  /** 連続ズーム。拡大は指した先に一番近い「中身のある要素」へ、縮小は一つ上の全体図へ導く */
  zoom(f, px, py) {
    this.anim = null;
    const n = this.node, w = this.toWorld(px, py);
    let target = null;
    if (f > 1) {
      let best = Infinity;
      for (const c of this.childrenOf(n)) {
        const r = c.rect;
        const d = Math.hypot(Math.max(r.x - w.x, 0, w.x - r.x - r.w), Math.max(r.y - w.y, 0, w.y - r.y - r.h));
        if (d < best) { best = d; target = this.up(this.fitOf(c), c); }
      }
    } else if (this.s > this.fitScale(n) * 1.08) target = this.fitOf(n);
    else if (n.rect) target = this.down(this.fitOf(this.path[this.path.length - 2]), n);
    else target = this.fitOf(n);

    const ratio = target ? target.s / this.s : 1;
    if (target && (f > 1 ? ratio > 1.1 : ratio < 0.92)) {
      const s = f > 1 ? Math.min(this.s * f, target.s) : Math.max(this.s * f, target.s);
      this.set(lerpCam(this, target, Math.log(s / this.s) / Math.log(ratio)));
    } else if (f < 1 && !n.rect) {
      this.set(lerpCam(this, target, 0.3));
    } else {
      const leaf = !this.childrenOf(n).length, max = this.fitScale(n) * 3;
      this.s = leaf ? Math.min(this.s * f, max) : this.s * f;
      this.x = w.x - (px - this.vw / 2) / this.s; this.y = w.y - (py - this.vh / 2) / this.s;
      if (leaf) { // 最下層では、端を拡大し続けても図の外へ出ない
        this.x = Math.min(n.def.w, Math.max(0, this.x)); this.y = Math.min(n.def.h, Math.max(0, this.y));
      }
    }
    this.normalize();
  }

  /** 経路 to へ、途中の階層をすべて通って移動する */
  flyTo(to, instant) {
    const segs = [];
    let m = 0;
    while (m < to.length && m < this.path.length && to[m].key === this.path[m].key) m++;
    let cur = { x: this.x, y: this.y, s: this.s }, p = this.path;
    for (; p.length > m; p = p.slice(0, -1)) {
      const parent = p[p.length - 2];
      segs.push({ path: p.slice(0, -1), a: this.up(cur, p[p.length - 1]), b: this.fitOf(parent) });
      cur = this.fitOf(parent);
    }
    if (to.length === m && !segs.length) segs.push({ path: p, a: cur, b: this.fitOf(this.node) });
    for (let i = m; i < to.length; i++) {
      segs.push({ path: to.slice(0, i), a: cur, b: this.up(this.fitOf(to[i]), to[i]) });
      cur = this.fitOf(to[i]);
    }
    this.anim = { segs, t: 0, dur: instant ? 0.001 : Math.min(0.35 + segs.length * 0.45, 3) };
  }
  tick(dt) {
    const an = this.anim;
    if (!an) return false;
    an.t = Math.min(an.dur, an.t + dt);
    const q = an.t / an.dur, e = q < .5 ? 2 * q * q : 1 - 2 * (1 - q) * (1 - q);
    const u = e * an.segs.length, i = Math.min(an.segs.length - 1, Math.floor(u)), g = an.segs[i];
    this.path = g.path; this.set(lerpCam(g.a, g.b, u - i));
    this.normalize();
    if (q >= 1) this.anim = null;
    return true;
  }
}

/** 2つの視野を結ぶ不動点を中心に拡大縮小する(まっすぐ寄る動き) */
function lerpCam(a, b, u) {
  u = Math.min(1, Math.max(0, u));
  const s = a.s * Math.pow(b.s / a.s, u);
  const k = Math.abs(b.s / a.s - 1) < 1e-3 ? u : (1 / s - 1 / a.s) / (1 / b.s - 1 / a.s);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, s };
}
