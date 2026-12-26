// ソフトウェアの4階層。色は全階層共通: 青=a, 紫=b, 緑=結果, 黒=演算
import { C } from './draw.js';
import { PROGRAM, hex, bin } from './sim.js';

const RUN = [
  { t0: 0, t1: 3, short: '値を読む', text: s => `a の値 ${s.a} と b の値 ${s.b} を用意する` },
  { t0: 3, t1: 12, short: '足す', text: s => `${s.a} + ${s.b} を計算する。この間、下の階層では多くのことが起きている` },
  { t0: 12, t1: 13, short: '結果を渡す', text: s => `計算結果 ${s.sum} を渡す` },
];
const chip = (g, x, y, v, color, bg, w = 62) => {
  g.rect(x - w / 2, y - 17, w, 34, { fill: bg, stroke: color, r: 8 });
  g.mono(String(v), x, y, 22, { color, bold: true });
};

export const lang = {
  id: 'lang', group: 'ソフトウェア', name: '高級言語', w: 640, h: 500,
  about: '人が読み書きするためのプログラム（C言語）。どの回路をどう使うかは書かない。枠の a + b を拡大していくと、電子の動きまでたどれる。',
  live: (p, s, T) => T >= 13 ? `a + b → ${s.sum}` : `a + b（a=${s.a}, b=${s.b}）`,
  segs: () => RUN,
  kids: () => [{ id: 'expr', rect: { x: 196, y: 250, w: 160, h: 140 }, to: 'ir', p: {} }],
  info: {
    call: ['呼び出し', (p, s) => `関数 add に ${s.a} と ${s.b} を渡し、結果を受け取る。`],
    params: ['引数 a, b', (p, s) => `渡された値につけた名前。今は a=${s.a}、b=${s.b}。int は32ビットの整数を表す。`],
    expr: ['式 a + b', '「a と b を足した値」。これをコンパイラ（プログラムを機械向けに翻訳するソフト）が、次の階層の形に書き換える。'],
    ret: ['戻り値', (p, s, T) => T >= 13 ? `計算結果 ${s.sum} が呼び出した側に返った。` : 'まだ計算が終わっていないので、値は決まっていない。'],
  },
  draw(g) {
    const { sim: s, T } = g, cw = g.charW(28);
    const sa = String(s.a), sb = String(s.b);
    const m = g.code([['add('], [sa, C.a, 1], [', '], [sb, C.b, 1], [')']], 60, 50, 28);
    g.item('call', 52, 26, cw * (7 + sa.length + sb.length) + 16, 48);
    const q = g.code([['int', C.mute], [' add('], ['int ', C.mute], ['a', C.a, 1], [', '], ['int ', C.mute], ['b', C.b, 1], [') {']], 60, 180, 28);
    g.item('params', 60 + cw * 8, 156, cw * 13, 48);
    g.line([[m[1], 70], [m[1], 108], [q[3], 108], [q[3], 156]], C.a, 2); g.arrow(q[3], 158, 'd', C.a);
    g.line([[m[3], 70], [m[3], 90], [q[6], 90], [q[6], 156]], C.b, 2); g.arrow(q[6], 158, 'd', C.b);
    g.code([['return']], 80, 300, 28);
    g.box(196, 250, 160, 140, T > 0 && T < 13, { w: 2 });
    g.face('expr', () => {
      g.mono('a', 236, 300, 38, { color: C.a, bold: true }); g.mono('+', 276, 300, 38); g.mono('b', 316, 300, 38, { color: C.b, bold: true });
      chip(g, 232, 352, s.a, C.a, C.aBg, 56); chip(g, 320, 352, s.b, C.b, C.bBg, 56);
    });
    g.item('expr', 196, 250, 160, 140);
    g.mono(';', 370, 300, 28); g.mono('}', 60, 440, 28, { al: 'left' });
    g.flow([[356, 330], [580, 330], [580, 50], [548, 50]], C.r, 12, 13, s.sum);
    const done = T >= 13;
    g.text('結果', 400, 50, 18, { color: C.mute });
    chip(g, 498, 50, done ? s.sum : '?', done ? C.r : C.zero, done ? C.rBg : C.white, 88);
    g.item('ret', 370, 28, 178, 44);
  },
};

export const ir = {
  id: 'ir', group: 'ソフトウェア', name: '中間表現', w: 640, h: 560,
  rel: '式 a + b をコンパイラが翻訳',
  about: 'コンパイラが内部で使う形（LLVM IR）。式を「1つの演算 = 1行」に分解し、型と値の流れをはっきりさせる。特定のCPUにはまだ依存しない。',
  live: (p, s, T) => `%sum = add i32 ${s.a}, ${s.b}`,
  segs: () => RUN,
  kids: () => [{ id: 'add', rect: { x: 240, y: 270, w: 160, h: 115 }, to: 'asm', p: {} }],
  info: {
    code: ['LLVM IR のコード', '上の関数を翻訳したもの。下の図は、このコードの値の流れを描いたもの。'],
    a: ['%a', (p, s) => `引数 a。i32 は「32ビットの整数」という型。今の値は ${s.a}。`],
    b: ['%b', (p, s) => `引数 b。今の値は ${s.b}。`],
    add: ['add i32', '32ビット整数の足し算を1つ行う命令。元の「+」に対応する。次の階層で、実際のCPUが持つ命令に置き換わる。'],
    sum: ['%sum', (p, s, T) => T >= 12 ? `add の結果 ${s.sum}。` : 'add の結果につけた名前。まだ計算中。'],
  },
  draw(g) {
    const { sim: s, T } = g, k = C.mute, run = T >= 0 && T < 12, done = T >= 12;
    g.rect(34, 54, 400, 32, { fill: run ? C.now : C.white });
    g.rect(34, 86, 400, 32, { fill: done && T < 13 ? C.now : C.white });
    g.code([['define i32 @', k], ['add'], ['(i32 ', k], ['%a', C.a, 1], [', i32 ', k], ['%b', C.b, 1], [') {', k]], 44, 38, 20);
    g.code([['  '], ['%sum', C.r, 1], [' = '], ['add', C.ink, 1], [' i32 ', k], ['%a', C.a, 1], [', '], ['%b', C.b, 1]], 44, 70, 20);
    g.code([['  ret i32 ', k], ['%sum', C.r, 1]], 44, 102, 20); g.mono('}', 44, 130, 20, { al: 'left', color: k });
    g.item('code', 34, 20, 440, 126);
    const node = (id, x, y, name, v, c, bg) => {
      g.rect(x, y, 170, 56, { fill: bg, stroke: c });
      g.mono(name, x + 16, y + 28, 22, { al: 'left', color: c, bold: true }); g.mono(String(v), x + 150, y + 28, 24, { al: 'right', color: c, bold: true });
      g.item(id, x, y, 170, 56);
    };
    g.flow([[180, 226], [180, 248], [280, 248], [280, 270]], C.a, 0, 3, s.a); g.flow([[460, 226], [460, 248], [360, 248], [360, 270]], C.b, 0, 3, s.b);
    node('a', 95, 170, '%a', s.a, C.a, C.aBg); node('b', 375, 170, '%b', s.b, C.b, C.bBg);
    g.box(240, 270, 160, 115, T >= 3 && T < 12, { w: 2 });
    g.face('add', () => { g.mono('add', 320, 318, 38, { bold: true }); g.mono('i32', 320, 355, 20, { color: k }); });
    g.item('add', 240, 270, 160, 115);
    g.flow([[320, 385], [320, 450]], C.r, 11, 12, s.sum);
    node('sum', 235, 450, '%sum', done ? s.sum : '?', done ? C.r : C.zero, done ? C.rBg : C.white);
    g.flow([[405, 478], [520, 478]], C.r, 12, 13, s.sum); g.mono('ret', 552, 478, 22, { color: T >= 13 ? C.r : k });
  },
};

export const asm = {
  id: 'asm', group: 'ソフトウェア', name: 'アセンブリ', w: 640, h: 460,
  rel: 'add i32 をCPUの命令に置き換え',
  about: 'CPUが実際に持つ命令を、人が読める文字で書いたもの（RISC-V）。名前つきの変数は消え、CPU内の小さな記憶場所「レジスタ」の番号で値を指す。',
  live: () => 'add a0, a0, a1',
  segs: () => RUN,
  kids: () => [{ id: 'add', rect: { x: 50, y: 190, w: 250, h: 213 }, to: 'code', p: {} }],
  info: {
    caller: ['呼び出し側', (p, s) => `li は「値をレジスタに入れる」命令。${s.a} を a0 に、${s.b} を a1 に入れてから add へ移る。`],
    add: ['add a0, a0, a1', 'a0 と a1 を足して a0 に書く、という1つの命令。IR の %a が a0、%b が a1 に割り当てられ、%sum は a0 を再利用する。'],
    ret: ['ret', '呼び出した場所に戻る命令。結果は a0 に入れておく約束になっている。'],
    a0: ['レジスタ a0', (p, s, T) => T >= 13 ? `結果の ${s.sum} で上書きされた。元の ${s.a} はもう残っていない。` : `CPU内の32ビットの記憶場所。今は a の値 ${s.a} が入っている。`],
    a1: ['レジスタ a1', (p, s) => `b の値 ${s.b} が入っている。add は読むだけなので変わらない。`],
  },
  draw(g) {
    const { sim: s, T } = g, k = C.mute, done = T >= 12.9;
    g.text('呼び出し側', 50, 22, 17, { al: 'left', color: k });
    g.code([['li   '], ['a0', C.a, 1], [', '], [String(s.a), C.a, 1]], 50, 52, 23);
    g.code([['li   '], ['a1', C.b, 1], [', '], [String(s.b), C.b, 1]], 50, 84, 23);
    g.code([['call add']], 50, 116, 23); g.item('caller', 42, 34, 230, 98);
    g.mono('add:', 50, 166, 23, { al: 'left', color: k });
    g.box(50, 190, 250, 213, T > 0 && T < 13, { w: 2 });
    g.face('add', () => {
      g.code([['add ', C.ink, 1], ['a0', C.r, 1], [', '], ['a0', C.a, 1], [', '], ['a1', C.b, 1]], 68, 222, 24);
      [['add', '足す', C.ink], ['a0', '書き込み先', C.r], ['a0', '読む値 1', C.a], ['a1', '読む値 2', C.b]].forEach(([m, t, c], i) => {
        g.mono(m, 72, 268 + i * 34, 20, { al: 'left', color: c, bold: true }); g.text(t, 130, 268 + i * 34, 18, { al: 'left', color: c });
      });
    });
    g.item('add', 50, 190, 250, 213);
    g.mono('ret', 50, 432, 23, { al: 'left' }); g.item('ret', 42, 414, 70, 36);
    g.text('レジスタ（CPU内の記憶場所）', 510, 175, 15, { color: k });
    const reg = (id, y, v, c, bg) => { g.rect(420, y, 180, 66, { fill: bg, stroke: c, w: 2 }); g.mono(id, 438, y + 33, 24, { al: 'left', color: c, bold: true }); g.mono(String(v), 584, y + 33, 30, { al: 'right', color: c, bold: true }); g.item(id, 420, y, 180, 66); };
    g.flow([[420, 218], [300, 218]], C.a, 0, 3, s.a);
    g.flow([[300, 252], [420, 252]], C.r, 12, 12.9, s.sum);
    g.flow([[420, 333], [300, 333]], C.b, 0, 3, s.b);
    reg('a0', 200, done ? s.sum : s.a, done ? C.r : C.a, done ? C.rBg : C.aBg); reg('a1', 300, s.b, C.b, C.bBg);
  },
};

const FIELDS = [
  ['funct7', 25, 7, C.ink, '足し算（引き算は 0100000）', 'f7'], ['rs2', 20, 5, C.b, '11番 = a1 を読む', 'rs2'], ['rs1', 15, 5, C.a, '10番 = a0 を読む', 'rs1'],
  ['funct3', 12, 3, C.ink, '加減算', 'f3'], ['rd', 7, 5, C.r, '10番 = a0 に書く', 'rd'], ['opcode', 0, 7, C.ink, 'レジスタ同士の演算', 'op'],
];
export const code = {
  id: 'code', group: 'ソフトウェア', name: '機械語', w: 640, h: 545,
  rel: '1つの命令を0と1に符号化',
  about: '命令を32個の0と1で表したもの。メモリに置かれ、CPUが直接読む唯一の形。ビットの位置ごとに役割が決まっていて、アセンブリの文字と1対1で対応する。',
  live: (p, s) => '0x' + hex(s.word),
  segs: () => [
    { t0: 0, t1: 1, short: '取得', text: () => 'CPUがメモリから 0x00B50533 を読み込む' },
    { t0: 1, t1: 2, short: '解読', text: () => 'ビットの並びを区切り、「a0 と a1 を足して a0 に書く」と解釈する' },
    { t0: 2, t1: 12, short: '実行', text: s => `CPUの回路が ${s.a} + ${s.b} を計算する` },
    { t0: 12, t1: 13, short: '書き戻し', text: s => `結果 ${s.sum} を a0 に書く` },
  ],
  kids: () => [{ id: 'cpu', rect: { x: 240, y: 392, w: 160, h: 140 }, to: 'cpu', p: {} }],
  info: {
    mem: ['メモリ上のプログラム', '1命令は4バイト。入力値を変えると、li 命令に埋め込まれた数も変わる。add 命令は値ではなくレジスタ番号を持つので、変わらない。'],
    f7: ['funct7', '演算の種類を細かく分ける7ビット。0000000 なら足し算、0100000 なら引き算になる。'],
    rs2: ['rs2（読む値 2）', '01011 は 11。11番のレジスタ a1 を指す。'],
    rs1: ['rs1（読む値 1）', '01010 は 10。10番のレジスタ a0 を指す。'],
    f3: ['funct3', '演算の大分類。000 は加減算、111 なら AND。'],
    rd: ['rd（書き込み先）', '01010 は 10。結果を a0 に書く。'],
    op: ['opcode', '命令の形式。0110011 は「レジスタ同士の演算」。CPUはまずここを見る。'],
    cpu: ['CPU', 'この32ビットを電気信号として受け取り、実行する回路。ここから先はハードウェアになる。'],
  },
  draw(g) {
    const { sim: s, T } = g;
    PROGRAM(s.a, s.b).forEach((r, i) => {
      const y = 22 + i * 27, me = i === 3;
      if (me) g.rect(70, y - 13, 500, 27, { fill: C.now, stroke: C.nowLine });
      const c = me ? C.ink : C.mute;
      g.mono('0x' + r.addr.toString(16).toUpperCase(), 85, y, 18, { al: 'left', color: C.mute }); g.mono(hex(r.word), 195, y, 18, { al: 'left', color: c, bold: me }); g.mono(r.asm, 370, y, 18, { al: 'left', color: c, bold: me });
    });
    g.item('mem', 70, 6, 500, 138);
    const bits = bin(s.word, 32); let x = 55;
    FIELDS.forEach(([name, lo, n, c, mean, id], i) => {
      if (i === 3) x = 85;
      const y = i < 3 ? 172 : 282, w = n * 30, on = T >= 1 && T < 2;
      g.rect(x, y, w, 36, { fill: on ? C.now : C.white, stroke: c, w: 2, r: 5 });
      for (let j = 0; j < n; j++) g.mono(bits[31 - lo - n + 1 + j], x + 15 + j * 30, y + 19, 22, { color: c, bold: true });
      g.mono(name, x + w / 2, y + 50, 16, { color: C.mute });
      const long = mean.length > 9 && n < 7;
      g.text(mean, x + w / 2, y + 71, long || n === 7 ? 14.5 : 16, { color: c });
      g.item(id, x, y, w, 82); x += w + 10;
    });
    g.line([[55, 263], [585, 263]], C.line, 1);
    g.flow([[320, 364], [320, 392]], C.ink, 0, 1, '32ビット', {});
    g.box(240, 392, 160, 140, T > 1 && T < 13, { w: 2 });
    g.face('cpu', () => {
      g.rect(275, 425, 90, 74, { stroke: C.ink, w: 2 }); g.text('CPU', 320, 462, 28, { bold: true });
      for (let i = 0; i < 5; i++) { const q = 287 + i * 16.5; g.line([[q, 415], [q, 425]], C.ink, 2); g.line([[q, 499], [q, 509]], C.ink, 2); }
    });
    g.item('cpu', 240, 392, 160, 140);
  },
};
