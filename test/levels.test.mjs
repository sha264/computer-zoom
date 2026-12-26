import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate, T_END } from '../js/sim.js';
import { Camera } from '../js/camera.js';
import { render } from '../js/draw.js';
import * as soft from '../js/levels-soft.js';
import * as hard from '../js/levels-hard.js';
import * as phys from '../js/levels-phys.js';

const DEF = Object.fromEntries([...Object.values(soft), ...Object.values(hard), ...Object.values(phys)].filter(d => d?.draw).map(d => [d.id, d]));
const memo = new Map();
const kids = n => memo.get(n.key) ?? memo.set(n.key, n.def.kids(n.p).map(k => ({ ...k, def: DEF[k.to], key: n.key + '/' + k.id }))).get(n.key);
const root = { def: DEF.lang, p: {}, key: 'root' };
const ctx = new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? () => ({ width: 600 }) : () => {}, set: (o, k, v) => (o[k] = v, true) });
const newCam = (w = 900, h = 600) => { const c = new Camera(root, kids); c.resize(w, h); c.set(c.fitOf(root)); return c; };

function* everyNode(n = root, path = [root]) {
  yield path;
  const ks = kids(n);
  // 桁は両端と中央だけ。ほかは全部
  for (const c of ks.length === 8 && n.def.id === 'adder' ? [ks[0], ks[2], ks[7]] : ks) yield* everyNode(c, [...path, c]);
}

test('全場面・複数時刻で描画でき、押せる要素にはすべて解説があり、ステップは途切れない', () => {
  let count = 0;
  for (const [a, b] of [[3, 5], [0, 0], [127, 127]]) {
    const env = { sim: simulate(a, b), T: 0, hits: [] };
    for (const path of everyNode()) {
      const n = path.at(-1), cam = newCam(); cam.path = path; cam.set(cam.fitOf(n));
      const segs = n.def.segs(n.p, env.sim);
      assert.equal(segs[0].t0, 0); assert.equal(segs.at(-1).t1, T_END);
      segs.forEach((s, i) => { assert.ok(s.t1 > s.t0); assert.ok(s.text(env.sim)); if (i) assert.equal(s.t0, segs[i - 1].t1); });
      for (const T of [0, 3.1, 3.3, 7, T_END]) {
        env.T = T; render(ctx, env, cam, null); count++;
        assert.ok(n.def.live(n.p, env.sim, T));
        for (const h of env.hits) {
          const d = h.node.def, i = d.infoOf ? d.infoOf(h.id, h.node.p, env.sim, T) : d.info[h.id];
          assert.ok(i?.[0] && i[1], `${d.id}/${h.id} の解説がない`);
          assert.ok(!/undefined|NaN/.test(typeof i[1] === 'function' ? i[1](h.node.p, env.sim, T) : i[1]), `${d.id}/${h.id}`);
        }
      }
    }
  }
  assert.ok(count > 1000);
});

test('どこを指して拡大しても最下層まで着き、縮小すると全体に戻る', () => {
  for (const [w, h] of [[1000, 640], [375, 380], [700, 200]]) for (const [x, y] of [[.5, .5], [.1, .1], [.9, .8], [.3, .6]]) {
    const cam = newCam(w, h), seen = new Set();
    for (let i = 0; i < 300; i++) { cam.zoom(1.3, w * x, h * y); seen.add(cam.node.def.id); }
    assert.equal(cam.node.def.id, 'phys', `${w}x${h} ${x},${y} は ${cam.node.def.id} で止まった`);
    assert.equal(seen.size, 11);
    for (let i = 0; i < 300; i++) cam.zoom(1 / 1.3, w * x, h * y);
    assert.equal(cam.path.length, 1);
    assert.ok(Math.abs(cam.x - 320) < 5 && Math.abs(cam.s / cam.fitScale(root) - 1) < .05);
  }
});

test('隣の桁へは、同じ深さのまま横に動いて移れる', () => {
  const cam = newCam(); let p = [root];
  while (p.at(-1).def.id !== 'adder') p = [...p, kids(p.at(-1))[0]];
  const all = kids(p.at(-1)); cam.path = [...p, all[1]]; cam.set(cam.fitOf(all[1]));
  for (let i = 0; i < 200 && cam.node.id !== 'fa2'; i++) cam.pan(20, 0);
  assert.equal(cam.node.id, 'fa2');
});

test('離れた階層への移動は、目的地の全体表示で終わる', () => {
  const cam = newCam(); let p = [root];
  while (kids(p.at(-1)).length) p = [...p, kids(p.at(-1)).at(-1)];
  cam.flyTo(p); while (cam.tick(.016));
  assert.equal(cam.node.key, p.at(-1).key); assert.ok(Math.abs(cam.x - 320) < 1);
  cam.flyTo([root]); while (cam.tick(.016));
  assert.equal(cam.path.length, 1);
});
