import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate, valueAt, isOn, GATES, T_END, BITS, MAX, encodeAdd, encodeLi, hex } from '../js/sim.js';

test('全入力で加算結果が正しく、各桁は決めた時刻までに確定する', () => {
  for (let a = 0; a <= MAX; a++) for (let b = 0; b <= MAX; b++) {
    const s = simulate(a, b);
    assert.equal(s.sumAt(T_END), a + b);
    s.bits.forEach((n, i) => {
      for (const k of ['S', 'Co']) for (const e of n[k].evs)
        assert.ok(e.t <= 4 + i + 1e-9, `${a}+${b} 桁${i} ${k} が ${e.t}`);
    });
  }
});

test('CMOSの導通がゲートの出力と一致し、電源とGNDは短絡しない', () => {
  for (const [a, b] of [[3, 5], [0, 0], [127, 1], [85, 42], [127, 127], [6, 7]]) {
    const s = simulate(a, b);
    for (let i = 0; i < BITS; i++) for (const id of Object.keys(GATES)) {
      const g = s.cmos(i, id);
      assert.deepEqual(g.nets.out.init, s.bits[i][GATES[id].out].init);
      g.nets.out.evs.forEach((e, k) => assert.ok(Math.abs(e.t - s.bits[i][GATES[id].out].evs[k].t) < 1e-9));
      for (const T of [0, T_END]) for (const out of new Set(g.trs.map(t => t.out))) {
        const on = type => g.trs.some(t => t.out === out && t.type === type && t.branch.every(b => isOn(g.tr[b], T)));
        assert.notEqual(on('p'), on('n'));
        assert.equal(on('p') ? 1 : 0, valueAt(out, T));
      }
    }
  }
});

test('RISC-V の機械語', () => {
  assert.equal(hex(encodeAdd(10, 10, 11)), '00B50533');
  assert.equal(hex(encodeLi(10, 3)), '00300513');
  assert.equal(hex(encodeLi(11, 5)), '00500593');
});
