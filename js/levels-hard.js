// ハードウェアの4階層
import { C, sigColor } from './draw.js';
import { hex, bin, bitOf, valueAt, GATES, BITS } from './sim.js';

const PREP = { t0: 0, t1: 3, short: '準備', text: () => '命令を読み、レジスタから値を取り出す（CPUの階層で見える）' };
export const ev = (n, T) => valueAt(n, T);

export const cpu = {
  id: 'cpu', group: 'ハードウェア', name: 'CPUのデータパス', w: 640, h: 560,
  rel: '機械語を実行する回路',
  about: 'CPUの中で値が通る道すじ。命令を読み、解読し、レジスタの値を ALU（計算回路）に通して、結果を戻す。ここでは1命令を1周で行う最も単純な構成を描いている。',
  live: (p, s, T) => T >= 13 ? '完了' : ['命令を取得中', '命令を解読中', 'レジスタを読み出し中'][Math.floor(T)] ?? (T < 12 ? 'ALUで計算中' : 'a0 へ書き戻し中'),
  segs: () => [
    { t0: 0, t1: 1, short: '取得', text: () => 'PC が指す番地 0x1010 から命令を取り出す' },
    { t0: 1, t1: 2, short: '解読', text: () => 'デコーダが、読むレジスタの番号と演算の種類に分ける' },
    { t0: 2, t1: 3, short: '読み出し', text: s => `a0 の ${s.a} と a1 の ${s.b} を ALU に送る` },
    { t0: 3, t1: 12, short: '計算', text: s => `ALU が ${s.a} + ${s.b} を計算する` },
    { t0: 12, t1: 13, short: '書き戻し', text: s => `結果 ${s.sum} を a0 に書き、PC を次の命令へ進める` },
  ],
  kids: () => [{ id: 'alu', rect: { x: 235, y: 390, w: 160, h: 140 }, to: 'alu', p: {} }],
  info: {
    pc: ['PC（プログラムカウンタ）', '次に実行する命令の番地を持つレジスタ。1命令は4バイトなので、終わると4増える。'],
    imem: ['命令メモリ', 'PC の番地にある32ビットの機械語を出す。'],
    dec: ['デコーダ', '機械語の各ビットを配線で振り分け、「a0 と a1 を読む」「加算を選ぶ」「a0 に書く」という制御信号を作る。'],
    reg: ['レジスタファイル', '32本のレジスタの集まり。番号を2つ渡すと、2つの値が同時に出てくる。'],
    alu: ['ALU（算術論理演算装置）', '足し算や AND などの計算をまとめて受け持つ回路。どの計算をするかはデコーダが指示する。'],
  },
  draw(g) {
    const { sim: s, T } = g, done = T >= 12.7;
    g.flow([[130, 62], [180, 62]], C.ink, 0, .45, '0x1010'); g.flow([[375, 62], [430, 62]], C.ink, .55, 1, hex(s.word));
    g.flow([[470, 100], [470, 148], [315, 148], [315, 185]], C.ink, 1.5, 2, 'a0とa1');
    g.flow([[580, 100], [580, 460], [395, 460]], C.ink, 1.5, 2, '加算');
    g.flow([[275, 325], [275, 390]], C.a, 2, 3, s.a, { w: 3.5 }); g.flow([[355, 325], [355, 390]], C.b, 2, 3, s.b, { w: 3.5 });
    g.flow([[315, 530], [315, 546], [80, 546], [80, 240], [160, 240]], C.r, 12, 12.7, s.sum, { w: 3.5 });
    g.text('書き戻し', 90, 400, 16, { al: 'left', color: C.mute }); g.text('演算の種類', 512, 442, 15, { color: C.mute }); g.text('読む番号', 392, 134, 15, { color: C.mute });
    const box = (id, x, y, w, h, t, on, lines) => {
      g.box(x, y, w, h, on); g.text(t, x + w / 2, y + 17, 15, { color: C.mute });
      lines.forEach(([l, z, c], i) => g.mono(l, x + w / 2, y + 45 + i * 22, z, { bold: true, color: c })); g.item(id, x, y, w, h);
    };
    box('pc', 30, 28, 100, 68, 'PC', T < .5 || T >= 12.7 && T < 13, [[T >= 12.9 ? '0x1014' : '0x1010', 20]]);
    box('imem', 180, 28, 195, 68, '命令メモリ', T >= .3 && T < 1, [[hex(s.word), 22]]);
    box('dec', 430, 22, 185, 78, 'デコーダ', T >= 1 && T < 2, [[T >= 1.3 ? 'add a0,a0,a1' : '…', 17]]);
    g.box(160, 185, 310, 140, T >= 2 && T < 3 || T >= 12.6 && T < 13);
    g.text('レジスタファイル', 315, 203, 15, { color: C.mute });
    const row = (y, n, v, c, bg) => { g.rect(174, y, 282, 36, { fill: bg, stroke: c }); g.mono(n, 186, y + 18, 20, { al: 'left', color: c, bold: true }); g.mono(String(v), 286, y + 18, 24, { al: 'right', color: c, bold: true }); g.mono(bin(v), 446, y + 18, 18, { al: 'right', color: c }); };
    const v = done ? s.sum : s.a;
    row(218, 'a0', v, done ? C.r : C.a, done ? C.rBg : C.aBg); row(258, 'a1', s.b, C.b, C.bBg);
    g.text('ほか30本', 315, 310, 14, { color: C.mute }); g.item('reg', 160, 185, 310, 140);
    g.box(235, 390, 160, 140, T >= 3 && T < 12, { w: 2 });
    g.face('alu', () => { g.text('ALU', 315, 448, 36, { bold: true }); g.text(T >= 2 ? '加算' : '計算回路', 315, 484, 18, { color: C.mute }); });
    g.item('alu', 235, 390, 160, 140);
  },
};

export const alu = {
  id: 'alu', group: 'ハードウェア', name: 'ALU', w: 640, h: 560,
  rel: 'CPU の ALU を拡大',
  about: '計算を担当する回路。複数の計算回路が同じ入力に対して同時に答えを出し、最後の選択回路が命令に合う1つだけを通す。',
  live: (p, s, T) => T < 3 ? '入力待ち' : T < 11 ? `加算器の出力 ${s.sumAt(T)}（途中）` : `加算器 ${s.sum} を選択`,
  segs: () => [PREP,
    { t0: 3, t1: 4, short: '一斉に計算', text: () => '4つの回路が同時に計算を始める。AND・OR・XOR はすぐに答えが出る' },
    { t0: 4, t1: 11, short: '桁上がり', text: () => '加算器だけは、桁上がりが上の桁へ順に伝わるのを待つ' },
    { t0: 11, t1: 12, short: '選択', text: s => `選択回路が加算器の答え ${s.sum} だけを出口へ通す` },
    { t0: 12, t1: 13, short: '書き戻し', text: () => '結果がレジスタ a0 に書き込まれる' }],
  kids: () => [{ id: 'adder', rect: { x: 325, y: 165, w: 260, h: 162.5 }, to: 'adder', p: {} }],
  info: {
    and: ['AND 回路', (p, s) => `両方が1の桁だけ1にする。${s.a} と ${s.b} なら ${s.a & s.b}。計算はするが、今回は選ばれない。`],
    or: ['OR 回路', (p, s) => `どちらかが1の桁を1にする。${s.a} と ${s.b} なら ${s.a | s.b}。今回は選ばれない。`],
    xor: ['XOR 回路', (p, s) => `値が異なる桁だけ1にする。${s.a} と ${s.b} なら ${s.a ^ s.b}。「桁上がりを無視した足し算」と同じ。`],
    adder: ['加算器', (p, s, T) => T < 11 ? '2進数の足し算をする回路。桁上がりが届くまで、出力は途中の値になる。' : `2進数の足し算をする回路。答えは ${s.sum}。`],
    mux: ['選択回路（マルチプレクサ）', 'デコーダから届いた「加算」の信号に従い、4つの答えから1つだけを通す。'],
    ctl: ['制御信号', '機械語の funct7 と funct3 から作られた「加算」の指示。'],
  },
  draw(g) {
    const { sim: s, T } = g;
    const xs = [[50, 90], [146, 186], [242, 282], [390, 520]], top = 165;
    g.flow([[160, 0], [160, 50]], C.a, 2.5, 2.8, s.a, { head: false, w: 3.5 }); g.flow([[480, 0], [480, 95]], C.b, 2.5, 2.8, s.b, { head: false, w: 3.5 });
    const ca = T >= 2.8 ? C.a : C.line, cb = T >= 2.8 ? C.b : C.line;
    g.line([[50, 50], [390, 50]], ca, 2.5); g.line([[90, 95], [520, 95]], cb, 2.5);
    for (const [x, y] of xs) { g.flow([[x, 50], [x, top]], C.a, 2.8, 3, ''); g.flow([[y, 95], [y, top]], C.b, 2.8, 3, ''); }
    g.text('A', 180, 20, 22, { color: C.a, bold: true, al: 'left' }); g.text('B', 500, 20, 22, { color: C.b, bold: true, al: 'left' });
    const outs = [s.a & s.b, s.a | s.b, s.a ^ s.b], ready = T >= 3.5;
    [['and', 'AND', 28], ['or', 'OR', 124], ['xor', 'XOR', 220]].forEach(([id, n, x], i) => {
      g.line([[x + 42, 265], [x + 42, 425]], ready ? C.zero : C.line, 2);
      g.box(x, top, 84, 100, T >= 3 && T < 3.5); g.mono(n, x + 42, top + 50, 24, { bold: true }); g.item(id, x, top, 84, 100);
      if (ready) g.tag(outs[i], x + 42, 345, C.zero, 19);
    });
    g.line([[455, 327], [455, 425]], T >= 11 ? C.r : C.line, T >= 11 ? 3.5 : 2);
    g.box(325, 165, 260, 162.5, T >= 3 && T < 11, { w: 2 });
    g.face('adder', () => { g.text('加算器', 455, 228, 32, { bold: true }); g.mono(`${bin(s.a)} + ${bin(s.b)}`, 455, 275, 18, { color: C.mute }); });
    g.item('adder', 325, 165, 260, 162.5);
    if (T >= 3.5) g.tag(s.sumAt(T), 455, 365, T >= 11 ? C.r : C.zero, 21);
    if (T >= 3.5 && T < 11) g.text('計算の途中', 490, 365, 15, { al: 'left', color: C.mute });
    g.flow([[640, 280], [618, 280], [618, 452], [578, 452]], C.ink, 1.8, 2, ''); g.item('ctl', 596, 270, 44, 190); g.text('加算', 606, 480, 17, { color: C.ink, bold: true });
    g.shape([['M', 30, 425], ['L', 600, 425], ['L', 430, 485], ['L', 210, 485], ['Z']], { fill: T >= 11 && T < 12 ? C.now : C.white, stroke: C.ink, w: 2 });
    if (T >= 2) g.line([[455, 428], [455, 455], [320, 455], [320, 483]], T >= 11 ? C.r : C.line, 5);
    g.text('選択回路', 180, 450, 18, { bold: true }); g.item('mux', 30, 425, 570, 60);
    g.flow([[320, 485], [320, 560]], C.r, 11.2, 12, s.sum, { w: 3.5 });
  },
};

export const FA = i => ({ x: 558 - 74 * i, y: 205, w: 52, h: 45.5 });
const carryIn = (s, i, T) => ev(s.bits[i].C, T);
export const adder = {
  id: 'adder', group: 'ハードウェア', name: '加算器', w: 640, h: 400,
  rel: 'ALU の加算器を拡大',
  about: '2進数の筆算をそのまま回路にしたもの。1桁につき1つの「全加算器」が並び、桁上がりを左の桁へ渡していく。どの桁にも入れる。',
  live(p, s, T) { const i = Math.min(7, Math.floor(T - 3)); return T < 3 ? '入力待ち' : T < 11 ? `桁${i}を計算、出力 ${bin(s.sumAt(T))}` : `${bin(s.sum)} = ${s.sum}`; },
  segs: () => [PREP, ...Array.from({ length: BITS }, (_, i) => ({
    t0: 3 + i, t1: 4 + i, short: `桁${i}`, text: s => {
      const n = s.bits[i], [a, b, c, S, o] = ['A', 'B', 'C', 'S', 'Co'].map(k => ev(n[k], 13));
      return `桁${i}：${a} + ${b} + 桁上がり${c} = ${a + b + c} → 和 ${S}${o ? '、左の桁へ1を渡す' : '、桁上がりなし'}`;
    },
  })), { t0: 11, t1: 13, short: '出力', text: s => `全桁が確定。${bin(s.sum)} = ${s.sum} を出力し、書き戻す` }],
  kids: p => Array.from({ length: BITS }, (_, i) => ({ id: 'fa' + i, rect: FA(i), to: 'fa', p: { bit: i } })),
  info: {
    rowA: ['入力 A', (p, s) => `${s.a} を2進数にしたもの。右端が1の位（桁0）、左へ行くほど2倍になる。`],
    rowB: ['入力 B', (p, s) => `${s.b} を2進数にしたもの。`],
    rowS: ['出力 S', (p, s, T) => T >= 11 ? `全桁が確定し、${s.sum} になった。` : '各桁の和。点線の桁はまだ確定していない。下の桁から桁上がりが届くと、値が変わることがある。'],
    up: ['上位の24桁', '本物は32桁ぶん並んでいる。この例では上位24桁がすべて0なので、描くのを省いた。'],
    ...Object.fromEntries(Array.from({ length: BITS }, (_, i) => ['fa' + i, [`桁${i} の全加算器`, (p, s, T) => {
      const n = s.bits[i]; return `その桁の A・B と、右から来た桁上がりの3つを足す回路（${2 ** i}の位）。今の入力は ${ev(n.A, T)}, ${ev(n.B, T)}, ${ev(n.C, T)}、出力は和 ${ev(n.S, T)}、桁上がり ${ev(n.Co, T)}。`;
    }]])),
  },
  draw(g) {
    const { sim: s, T } = g;
    g.rect(8, 72, 624, 42, { fill: C.aBg, r: 8 }); g.rect(8, 126, 624, 42, { fill: C.bBg, r: 8 }); g.rect(8, 300, 624, 46, { fill: C.rBg, r: 8 });
    g.flow([[160, 0], [160, 72]], C.a, 2.8, 3, s.a, { w: 3.5 }); g.flow([[480, 0], [480, 126]], C.b, 2.8, 3, s.b, { w: 3.5 });
    g.item('rowA', 8, 72, 624, 42); g.item('rowB', 8, 126, 624, 42); g.item('rowS', 8, 300, 624, 46);
    g.text('A', 19, 93, 18, { color: C.a, bold: true }); g.text('B', 19, 147, 18, { color: C.b, bold: true }); g.text('S', 19, 323, 18, { color: C.r, bold: true });
    const cy = 205 + 45.5 * 250 / 560;
    for (let i = 0; i < BITS; i++) {
      const r = FA(i), n = s.bits[i], xa = r.x + r.w * .3, xb = r.x + r.w * .7, xs = r.x + r.w / 2;
      const now = T >= 3 + i && T < 4 + i, fixed = T >= 4 + i;
      g.sig([[xa, 107], [xa, 205]], n.A); g.sig([[xb, 161], [xb, 205]], n.B);
      g.sig([[xs, 250.5], [xs, 306]], n.S);
      g.sig([[r.x, cy], [i === 7 ? 0 : r.x - 22, cy]], n.Co);
      if (!i) g.sig([[640, cy], [r.x + r.w, cy]], n.C);
      g.mono(String(bitOf(s.a, i)), xa, 93, 28, { color: C.a, bold: true, halo: false }); g.mono(String(bitOf(s.b, i)), xb, 147, 28, { color: C.b, bold: true });
      g.box(r.x, r.y, r.w, r.h, now, { w: 2 }); g.face('fa' + i, () => g.text('＋', xs, r.y + r.h / 2, 28, { bold: true, color: fixed || now ? C.ink : C.zero }));
      g.item('fa' + i, r.x, r.y, r.w, r.h);
      const v = ev(n.S, T);
      if (!fixed) g.rect(xs - 15, 305, 30, 36, { stroke: C.zero, dash: [4, 3], w: 1.2 });
      g.mono(String(v), xs, 324, 28, { color: fixed ? C.r : C.zero, bold: fixed });
      const co = ev(n.Co, T); if (i < 7) g.mono(String(co), r.x - 11, cy - 17, 19, { color: co ? C.one : C.zero, bold: true });
      g.text(String(2 ** i), xs, 362, 14, { color: C.mute });
    }
    g.text('← 桁上がり', 547, 276, 14, { halo: true, color: C.mute }); g.text('位', 19, 362, 14, { color: C.mute });
    g.text('この左にさらに24桁（すべて0）', 320, 48, 14, { color: C.mute }); g.item('up', 210, 34, 220, 28);
    g.flow([[320, 370], [320, 400]], C.r, 11, 11.3, s.sum, { w: 3.5 });
  },
};

/** ゲートの図記号。中心 cx,cy、下向きに出力 */
export function glyph(g, kind, cx, cy, z, o = {}) {
  const P = (x, y) => [cx + x * z, cy + y * z], st = { stroke: C.ink, w: 2, fill: C.white, ...o };
  if (kind === 'AND') g.shape([['M', ...P(-.5, -.5)], ['L', ...P(.5, -.5)], ['L', ...P(.5, 0)], ['C', ...P(.5, .67), ...P(-.5, .67), ...P(-.5, 0)], ['Z']], st);
  else {
    g.shape([['M', ...P(-.5, -.5)], ['Q', ...P(0, -.25), ...P(.5, -.5)], ['C', ...P(.5, 0), ...P(.3, .3), ...P(0, .5)], ['C', ...P(-.3, .3), ...P(-.5, 0), ...P(-.5, -.5)], ['Z']], st);
    if (kind === 'XOR') g.shape([['M', ...P(-.5, -.65)], ['Q', ...P(0, -.4), ...P(.5, -.65)]], { stroke: C.ink, w: 2 });
  }
}
export const GATE_NAME = { xor1: 'XOR①', and1: 'AND①', xor2: 'XOR②', and2: 'AND②', or: 'OR' };
const GPOS = { xor1: [400, 130], and1: [90, 330], xor2: [400, 330], and2: [230, 330], or: [160, 460] };
const GW = 96, GH = 84;
export const NET_NAME = { A: 'A', B: 'B', C: '桁上がり入力 C', P: 'XOR①の出力 P', G: 'AND①の出力 G', H: 'AND②の出力 H', S: '和 S', Co: '桁上がり出力' };

/** 指定した信号の変化を、1ステップずつの区切りに変える */
export function eventSegs(list, waitText, endText) {
  const evs = list.flatMap(({ net, name, input }) => net.evs.map(e => ({ ...e, name, input }))).sort((x, y) => x.t - y.t);
  if (!evs.length) return [PREP, { t0: 3, t1: 13, short: '変化なし', text: () => '入力も出力も 0 のまま。電圧が動かないので、ここでは何も起きない' }];
  const cuts = new Set([3, 13]);
  for (const e of evs) { cuts.add(+e.t.toFixed(3)); if (e.input) cuts.add(+(e.t - .2).toFixed(3)); }
  const ts = [...cuts].sort((x, y) => x - y).filter((t, i, a) => !i || t - a[i - 1] > .02);
  return [PREP, ...ts.slice(1).map((t1, i) => {
    const t0 = ts[i], hit = evs.filter(e => e.t > t0 + .01 && e.t <= t1 + .01);
    const text = hit.length ? hit.map(e => `${e.name}：${1 - e.v}→${e.v}`).join('、') : evs.some(e => e.t > t1) ? waitText : endText;
    return { t0, t1, short: hit.length ? hit.map(e => e.name.replace(/の出力 .$/, '').replace('桁上がり入力 C', 'C').replace('桁上がり出力', '左の桁へ')).join('・') : t1 === 13 ? '完了待ち' : '待ち', text: () => text };
  })];
}

export const fa = {
  id: 'fa', group: 'ハードウェア', name: '論理ゲート', w: 640, h: 560,
  rel: '全加算器1桁を拡大',
  about: '全加算器の中身。0と1から0か1を決める「論理ゲート」を5つ組み合わせると、1桁の足し算になる。XOR が和を、AND と OR が桁上がりを作る。',
  live: (p, s, T) => { const n = s.bits[p.bit]; return `桁${p.bit}：${ev(n.A, T)}+${ev(n.B, T)}+${ev(n.C, T)} → 和${ev(n.S, T)} 桁上がり${ev(n.Co, T)}`; },
  segs: (p, s) => { const n = s.bits[p.bit]; return eventSegs(['A', 'B', 'C', 'P', 'G', 'H', 'S', 'Co'].map(k => ({ net: n[k], name: NET_NAME[k], input: 'ABC'.includes(k) })), '右の桁から桁上がりが届くのを待つ', 'この桁は確定。残りの桁の計算と書き戻しを待つ'); },
  kids: p => Object.entries(GPOS).map(([id, [x, y]]) => ({ id, rect: { x: x - GW / 2, y: y - GH / 2, w: GW, h: GH }, to: 'cmos', p: { ...p, gate: id } })),
  info: {
    xor1: ['XOR①', gi('xor1', '2つの入力が違うときだけ1。A と B の「桁上がりを除いた和」になる。')],
    and1: ['AND①', gi('and1', '両方1のときだけ1。1+1 で必ず起きる桁上がりを見つける。')],
    xor2: ['XOR②', gi('xor2', 'さらに右からの桁上がりを足して、この桁の和 S を決める。')],
    and2: ['AND②', gi('and2', 'A と B の片方だけが1で、さらに桁上がりが来た場合の桁上がりを見つける。')],
    or: ['OR', gi('or', 'どちらかの AND が1なら、左の桁へ1を渡す。')],
    sum: ['この桁の足し算', '3つの入力の1の個数を数えると0〜3。それを2桁の2進数で表したものが「桁上がり・和」になる。'],
  },
  draw(g, p) {
    const { sim: s, T } = g, n = s.bits[p.bit];
    g.sig([[192, 0], [192, 50], [378, 50], [378, 80]], n.A); g.sig([[192, 50], [75, 50], [75, 288]], n.A);
    g.sig([[448, 0], [448, 70], [422, 70], [422, 80]], n.B); g.sig([[422, 70], [105, 70], [105, 288]], n.B);
    g.sig([[400, 172], [400, 212], [378, 212], [378, 280]], n.P); g.sig([[378, 212], [208, 212], [208, 288]], n.P);
    g.sig([[640, 250], [422, 250], [422, 280]], n.C); g.sig([[422, 250], [252, 250], [252, 288]], n.C);
    g.sig([[400, 372], [400, 505], [320, 505], [320, 560]], n.S);
    g.sig([[90, 372], [90, 398], [138, 398], [138, 424]], n.G); g.sig([[230, 372], [230, 398], [182, 398], [182, 424]], n.H);
    g.sig([[160, 502], [160, 530], [25, 530], [25, 250], [0, 250]], n.Co);
    g.dot(192, 50, n.A); g.dot(422, 70, n.B); g.dot(378, 212, n.P); g.dot(422, 250, n.C);
    for (const [id, [x, y]] of Object.entries(GPOS)) {
      const d = GATES[id], out = n[d.out], busy = out.evs.some(e => T > e.t - d.d && T < e.t);
      g.box(x - GW / 2, y - GH / 2, GW, GH, busy, { w: 1.5 });
      g.face(id, () => { glyph(g, d.kind, x, y, 66); g.text(GATE_NAME[id], x, y - 4, 15.5, { bold: true }); });
      g.item(id, x - GW / 2, y - GH / 2, GW, GH);
    }
    g.bit(192, 22, n.A, 14, { name: 'A', color: C.a }); g.bit(448, 22, n.B, 14, { name: 'B', color: C.b });
    g.bit(575, 250, n.C, 14, { name: 'C' }); g.text('右の桁から', 575, 224, 15, { color: C.mute });
    g.bit(400, 194, n.P, 12, { name: 'P' }); g.bit(90, 392, n.G, 12, { name: 'G' }); g.bit(230, 392, n.H, 12, { name: 'H' });
    g.bit(400, 420, n.S, 14, { name: '和 S', color: C.r }); g.bit(25, 300, n.Co, 14); g.text('← 左の桁へ', 2, 230, 13, { al: 'left', color: C.mute });
    const [a, b, c, S, o] = ['A', 'B', 'C', 'S', 'Co'].map(k => ev(n[k], T));
    g.rect(450, 410, 176, 116, { fill: C.pale, r: 8 }); g.text(`桁${p.bit}（${2 ** p.bit}の位）`, 538, 430, 15, { color: C.mute });
    g.mono(`${a}+${b}+${c} = ${a + b + c}`, 538, 460, 22, { bold: true });
    g.text(`桁上がり ${o}　和 ${S}`, 538, 494, 16); g.item('sum', 450, 410, 176, 116);
  },
};
function gi(id, text) {
  return (p, s, T) => { const n = s.bits[p.bit], d = GATES[id]; const [x, y] = d.ins.map(k => ev(n[k], T)); return `${text} 今は 入力 ${x}, ${y} → 出力 ${ev(n[d.out], T)}。`; };
}
