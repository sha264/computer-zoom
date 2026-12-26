// 演算の実行状態。すべて (a, b, T) だけで決まる純粋な計算で、画面には依存しない。
// T は全階層で共有する時刻。0-1 取得 / 1-2 解読 / 2-3 読み出し / 3-11 加算(1桁=1) / 11-12 選択 / 12-13 書き戻し
export const BITS = 8, MAX = 127, T_END = 13;
export const RAMP = 0.14; // 電圧が切り替わるのにかける時間
const T_IN = 3.2;         // A,B が加算器に届く時刻

export const constNet = v => ({ init: v, evs: [] });
export function valueAt(net, T) {
  let v = net.init;
  for (const e of net.evs) if (e.t <= T + 1e-9) v = e.v;
  return v;
}
/** 0..1 の電圧。変化は [t-width, t] で起こり、t で完了する */
export function analog(net, T, width = RAMP) {
  let v = net.init;
  for (const e of net.evs) {
    const p = Math.min(1, Math.max(0, (T - (e.t - width)) / width));
    v += (e.v - v) * p;
  }
  return v;
}
export function gate(fn, ins, delay) {
  const times = [...new Set(ins.flatMap(n => n.evs.map(e => e.t)))].sort((x, y) => x - y);
  const init = fn(...ins.map(n => n.init));
  const evs = [];
  let cur = init;
  for (const t of times) {
    const v = fn(...ins.map(n => valueAt(n, t)));
    if (v !== cur) { evs.push({ t: t + delay, v }); cur = v; }
  }
  return { init, evs };
}
const XOR = (x, y) => x ^ y, AND = (x, y) => x & y, OR = (x, y) => x | y;
const NAND = (x, y) => 1 - (x & y), NOR = (x, y) => 1 - (x | y), NOT = x => 1 - x;

export const bitOf = (n, i) => (n >> i) & 1;
export const bin = (n, w = BITS) => (n >>> 0).toString(2).padStart(w, '0');
export const hex = n => (n >>> 0).toString(16).toUpperCase().padStart(8, '0');

// 1桁ぶん(全加算器)のゲート構成
export const GATES = {
  xor1: { kind: 'XOR', ins: ['A', 'B'], out: 'P', d: 0.3 },
  and1: { kind: 'AND', ins: ['A', 'B'], out: 'G', d: 0.3 },
  xor2: { kind: 'XOR', ins: ['P', 'C'], out: 'S', d: 0.5 },
  and2: { kind: 'AND', ins: ['P', 'C'], out: 'H', d: 0.5 },
  or: { kind: 'OR', ins: ['G', 'H'], out: 'Co', d: 0.5 },
};

export function simulate(a, b) {
  const input = v => ({ init: 0, evs: v ? [{ t: T_IN, v: 1 }] : [] });
  const bits = [];
  let C = constNet(0);
  for (let i = 0; i < BITS; i++) {
    const n = { A: input(bitOf(a, i)), B: input(bitOf(b, i)), C };
    for (const g of [GATES.xor1, GATES.and1, GATES.xor2, GATES.and2])
      n[g.out] = gate(g.kind === 'XOR' ? XOR : AND, g.ins.map(k => n[k]), g.d);
    n.Co = gate(OR, [n.G, n.H], GATES.or.d);
    bits.push(n);
    C = n.Co;
  }
  const sumAt = T => bits.reduce((s, n, i) => s + (valueAt(n.S, T) << i), 0);
  return { a, b, sum: a + b, bits, sumAt, word: encodeAdd(10, 10, 11), cmos: cmosCache(bits) };
}

function cmosCache(bits) {
  const memo = new Map();
  return (bit, id) => {
    const k = bit + id;
    if (!memo.has(k)) memo.set(k, buildGate(id, bits[bit]));
    return memo.get(k);
  };
}

/** ゲートをCMOSのトランジスタに展開する。branch = 直列につながる組(全部ONで導通) */
export function buildGate(id, n) {
  const { kind, ins, d } = GATES[id];
  const [x, y] = ins.map(k => n[k]), [X, Y] = ins;
  const trs = [];
  const add = (tid, type, g, gname, out, outName, branch) =>
    trs.push({ id: tid, type, g, gname, out, outName, branch });
  const nets = { x, y };
  if (kind === 'XOR') {
    nets.nx = gate(NOT, [x], d * 0.45); nets.ny = gate(NOT, [y], d * 0.45);
    nets.out = gate(XOR, [x, y], d);
    add('ixp', 'p', x, X, nets.nx, X + '′', ['ixp']); add('ixn', 'n', x, X, nets.nx, X + '′', ['ixn']);
    add('iyp', 'p', y, Y, nets.ny, Y + '′', ['iyp']); add('iyn', 'n', y, Y, nets.ny, Y + '′', ['iyn']);
    const o = (tid, t, g, nm, br) => add(tid, t, g, nm, nets.out, '出力', br);
    o('p1', 'p', nets.nx, X + '′', ['p1', 'p2']); o('p2', 'p', y, Y, ['p1', 'p2']);
    o('p3', 'p', x, X, ['p3', 'p4']); o('p4', 'p', nets.ny, Y + '′', ['p3', 'p4']);
    o('n1', 'n', x, X, ['n1', 'n2']); o('n2', 'n', y, Y, ['n1', 'n2']);
    o('n3', 'n', nets.nx, X + '′', ['n3', 'n4']); o('n4', 'n', nets.ny, Y + '′', ['n3', 'n4']);
  } else {
    const and = kind === 'AND';
    nets.mid = gate(and ? NAND : NOR, [x, y], d / 2);
    nets.out = gate(NOT, [nets.mid], d / 2);
    const m = (tid, t, g, nm, br) => add(tid, t, g, nm, nets.mid, 'M', br);
    m('p1', 'p', x, X, and ? ['p1'] : ['p1', 'p2']); m('p2', 'p', y, Y, and ? ['p2'] : ['p1', 'p2']);
    m('n1', 'n', x, X, and ? ['n1', 'n2'] : ['n1']); m('n2', 'n', y, Y, and ? ['n1', 'n2'] : ['n2']);
    add('ip', 'p', nets.mid, 'M', nets.out, '出力', ['ip']); add('in', 'n', nets.mid, 'M', nets.out, '出力', ['in']);
  }
  return { kind, nets, trs, tr: Object.fromEntries(trs.map(t => [t.id, t])), names: [X, Y] };
}
export const isOn = (tr, T) => valueAt(tr.g, T) === (tr.type === 'n' ? 1 : 0);
/** このトランジスタを通って出力が充電・放電される区間の一覧 */
export function flows(g, tr) {
  return tr.out.evs.filter(e => (e.v === 1) === (tr.type === 'p') &&
    tr.branch.every(id => isOn(g.tr[id], e.t)));
}

// --- RISC-V (RV32I) の本物の符号化 ---
export const encodeAdd = (rd, rs1, rs2) => ((rs2 << 20) | (rs1 << 15) | (rd << 7) | 0x33) >>> 0;
export const encodeLi = (rd, imm) => ((imm << 20) | (rd << 7) | 0x13) >>> 0;
export const PROGRAM = (a, b) => [
  { addr: 0x1000, word: encodeLi(10, a), asm: `li a0, ${a}` },
  { addr: 0x1004, word: encodeLi(11, b), asm: `li a1, ${b}` },
  { addr: 0x1008, word: 0x008000ef, asm: 'call add' },
  { addr: 0x1010, word: encodeAdd(10, 10, 11), asm: 'add a0, a0, a1' },
  { addr: 0x1014, word: 0x00008067, asm: 'ret' },
];
