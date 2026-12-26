// 物理層の3階層
import { C, sigColor, clamp01, smooth, mix } from './draw.js';
import { GATES, analog, valueAt, isOn, flows, constNet, RAMP } from './sim.js';
import { ev, eventSegs, GATE_NAME } from './levels-hard.js';

const HI = constNet(1), LO = constNet(0);
const INV = { ip: [500, 150], in: [500, 400] };
const LAYOUT = {
  AND: { bw: 96, bh: 84, tr: { p1: [160, 130], p2: [320, 130], n1: [240, 300], n2: [240, 420], ...INV } },
  OR: { bw: 96, bh: 84, tr: { p1: [240, 112], p2: [240, 222], n1: [160, 410], n2: [320, 410], ...INV } },
  XOR: {
    bw: 84, bh: 73.5, tr: {
      ixp: [95, 110], ixn: [95, 215], iyp: [95, 345], iyn: [95, 450],
      p1: [320, 110], p2: [320, 205], p3: [510, 110], p4: [510, 205], n1: [320, 345], n2: [320, 450], n3: [510, 345], n4: [510, 450],
    },
  },
};
const GATE_TEXT = {
  AND: '前半の4個で「両方1なら0」（NAND）を作り、後半の2個で反転して AND にする。M はその途中の信号。CMOSでは反転した形のほうが作りやすいため。',
  OR: '前半の4個で「どちらかが1なら0」（NOR）を作り、後半の2個で反転して OR にする。M はその途中の信号。',
  XOR: '左の4個で A′, B′（反転した値）を作り、右の8個で「違うときだけ電源につながる」道を作る。',
};
const flowNow = (gt, tr, T) => flows(gt, tr).find(e => T > e.t - RAMP && T < e.t);

export const cmos = {
  id: 'cmos', group: '物理層', name: 'CMOS回路', w: 640, h: 560,
  rel: 'ゲート1個を拡大',
  about: '電気のスイッチ（トランジスタ）で、出力を電源（1）か GND（0）の一方だけにつなぐ。P型は入力0で、N型は入力1でONになる。',
  live(p, s, T) { const g = s.cmos(p.bit, p.gate), on = g.trs.filter(t => isOn(t, T)).length; return `${GATE_NAME[p.gate]}：${g.trs.length}個中${on}個がON、出力 ${ev(g.nets.out, T)}`; },
  segs(p, s) {
    const g = s.cmos(p.bit, p.gate), [x, y] = GATES[p.gate].ins, L = [{ net: g.nets.x, name: x, input: 1 }, { net: g.nets.y, name: y, input: 1 }];
    if (g.nets.mid) L.push({ net: g.nets.mid, name: 'M' }); else L.push({ net: g.nets.nx, name: x + '′' }, { net: g.nets.ny, name: y + '′' });
    return eventSegs([...L, { net: g.nets.out, name: '出力' }], '次の入力の変化を待つ', '出力は確定。残りの計算を待つ');
  },
  kids: p => { const L = LAYOUT[GATES[p.gate].kind]; return Object.entries(L.tr).map(([id, [x, y]]) => ({ id, rect: { x: x - L.bw / 2, y: y - L.bh / 2, w: L.bw, h: L.bh }, to: 'mos', p: { ...p, tr: id } })); },
  infoOf(id, p, s, T) {
    const g = s.cmos(p.bit, p.gate), t = g.tr[id];
    if (t) {
      const on = isOn(t, T);
      return [`${t.type === 'p' ? 'P' : 'N'}型トランジスタ（入力 ${t.gname}）`, `${t.type === 'p' ? '入力が0のとき' : '入力が1のとき'}つながるスイッチ。今は ${t.gname}=${ev(t.g, T)} なので ${on ? 'ON' : 'OFF'}。${t.type === 'p' ? '出力を電源（1）につなぐ側。' : '出力を GND（0）につなぐ側。'}`];
    }
    return { vdd: ['電源（VDD）', '1 に対応する高い電圧。現代のチップでは約0.7〜1V。'], gnd: ['GND', '0 に対応する、基準の0V。'], how: [`${g.kind} の作り方`, GATE_TEXT[g.kind]], out: ['出力', `この電圧が次のゲートの入力になる。今は ${ev(g.nets.out, T)}。切り替わる瞬間だけ電流が流れ、その後はほぼ流れない。CMOSが省電力な理由。`] }[id];
  },
  draw(g, p) {
    const { sim: s, T } = g, gt = s.cmos(p.bit, p.gate), { bw, bh, tr } = LAYOUT[gt.kind], N = gt.nets, on = id => isOn(gt.tr[id], T);
    const wire = (pts, net) => g.line(pts, sigColor(analog(net, T)), 2.5);
    // 直列の間の点: つながっている側と同じ電圧になる
    const midNet = (up, upNet, lo, loNet) => on(up) ? upNet : on(lo) ? loNet : LO;
    const h = bh / 2;
    g.line([[30, 40], [610, 40]], C.one, 4); g.line([[30, 520], [610, 520]], C.zero, 4);
    g.text('電源 = 1', 34, 22, 16, { al: 'left', color: C.one, bold: true }); g.item('vdd', 26, 8, 90, 38);
    g.text('GND = 0', 34, 541, 16, { al: 'left', color: C.mute, bold: true }); g.item('gnd', 26, 514, 90, 40);
    g.text(`${GATE_NAME[p.gate]}（桁${p.bit}）の中身`, 360, 20, 16, { color: C.mute }); g.item('how', 250, 6, 220, 28);
    const V = (x, y0, y1, net) => wire([[x, y0], [x, y1]], net);
    if (gt.kind === 'XOR') {
      for (const [pp, nn, net, lab] of [['ixp', 'ixn', N.nx, gt.names[0] + '′'], ['iyp', 'iyn', N.ny, gt.names[1] + '′']]) {
        const [x, y] = tr[pp], yb = tr[nn][1], m = (y + yb) / 2;
        if (pp === 'ixp') V(x, 40, y - h, HI); else { V(x, y - h - 14, y - h, HI); g.line([[x - 14, y - h - 14], [x + 14, y - h - 14]], C.one, 4); }
        if (nn === 'iyn') V(x, yb + h, 520, LO); else { V(x, yb + h, yb + h + 14, LO); g.line([[x - 14, yb + h + 14], [x + 14, yb + h + 14]], C.zero, 4); }
        V(x, y + h, yb - h, net); wire([[x, m], [160, m]], net); g.bit(174, m, net, 12); g.text(lab, 192, m, 17, { al: 'left', bold: true });
      }
      for (const [a, b, c, d] of [['p1', 'p2', 'n1', 'n2'], ['p3', 'p4', 'n3', 'n4']]) {
        const x = tr[a][0]; V(x, 40, tr[a][1] - h, HI); V(x, tr[a][1] + h, tr[b][1] - h, midNet(a, HI, b, N.out));
        V(x, tr[b][1] + h, tr[c][1] - h, N.out); V(x, tr[c][1] + h, tr[d][1] - h, midNet(d, LO, c, N.out)); V(x, tr[d][1] + h, 520, LO);
      }
      wire([[320, 275], [640, 275]], N.out); g.dot(320, 275, N.out); g.dot(510, 275, N.out);
    } else {
      if (gt.kind === 'AND') {
        V(160, 40, 130 - h, HI); V(320, 40, 130 - h, HI);
        wire([[160, 130 + h], [160, 215], [320, 215], [320, 130 + h]], N.mid); V(240, 215, 300 - h, N.mid); g.dot(240, 215, N.mid); g.dot(320, 215, N.mid);
        V(240, 300 + h, 420 - h, midNet('n2', LO, 'n1', N.mid)); V(240, 420 + h, 520, LO); wire([[320, 215], [405, 215]], N.mid);
      } else {
        V(240, 40, 112 - h, HI); V(240, 112 + h, 222 - h, midNet('p1', HI, 'p2', N.mid)); V(240, 222 + h, 310, N.mid);
        wire([[160, 410 - h], [160, 310], [405, 310]], N.mid); V(320, 310, 410 - h, N.mid); g.dot(240, 310, N.mid); g.dot(320, 310, N.mid);
        V(160, 410 + h, 520, LO); V(320, 410 + h, 520, LO);
      }
      wire([[500 - bw / 2, 150], [405, 150], [405, 400], [500 - bw / 2, 400]], N.mid); const my = gt.kind === 'AND' ? 215 : 310; g.dot(405, my, N.mid); g.bit(405, 270, N.mid, 13, { name: 'M' });
      V(500, 40, 150 - h, HI); V(500, 150 + h, 400 - h, N.out); V(500, 400 + h, 520, LO); wire([[500, 275], [640, 275]], N.out); g.dot(500, 275, N.out);
      g.text(gt.kind === 'AND' ? 'NAND' : 'NOR', 240, 541, 17, { bold: true }); g.text('反転（NOT）', 500, 541, 17, { bold: true });
    }
    for (const t of gt.trs) {
      const [x, y] = tr[t.id], f = flowNow(gt, t, T);
      const inv = !LAYOUT.XOR.tr[t.id] || (t.id[0] === 'i' && gt.kind !== 'XOR');
      if (!(t.id === 'ip' || t.id === 'in')) { g.bit(x - bw / 2 - 15, y, t.g, 12, { name: t.gname }); }
      g.box(x - bw / 2, y - h, bw, bh, isOn(t, T), { w: 1.5 });
      g.face(t.id, () => symbol(g, t, x, y, bw, bh, T));
      g.item(t.id, x - bw / 2, y - h, bw, bh);
      if (f) for (let i = 0; i < 4; i++) { // 充電・放電の瞬間だけ電流が動く
        const q = ((T - f.t + RAMP) / RAMP * 1.5 + i / 4) % 1; g.circle(x, y - h - 16 + q * (bh + 32), 5, { fill: C.nowLine, stroke: C.ink, w: 1 });
      }
    }
    g.bit(585, 275, N.out, 15); g.text('出力', 585, 246, 17, { bold: true }); g.item('out', 562, 232, 46, 62);
  },
};
function symbol(g, t, x, y, bw, bh, T) {
  const on = isOn(t, T), h = bh / 2, c = on ? C.ink : C.zero, z = bh / 84;
  g.line([[x, y - h], [x, y - 17 * z]], c, 2.5); g.line([[x, y + 17 * z], [x, y + h]], c, 2.5);
  if (on) g.line([[x, y - 17 * z], [x, y + 17 * z]], c, 5); else g.line([[x, y - 17 * z], [x + 13 * z, y + 13 * z]], c, 2.5);
  const gx = x - 12 * z; g.line([[gx, y - 17 * z], [gx, y + 17 * z]], c, 2.5);
  const b = t.type === 'p' ? 9 * z : 0; if (b) g.circle(gx - 5 * z, y, 4 * z, { stroke: c, w: 2, fill: C.white });
  g.line([[x - bw / 2, y], [gx - b, y]], c, 2.5);
  g.text(t.type === 'p' ? 'P型' : 'N型', x + 30 * z, y - 26 * z, 14 * z, { color: C.mute }); g.text(on ? 'ON' : 'OFF', x + 29 * z, y + 28 * z, 14.5 * z, { bold: true, color: on ? C.ink : C.zero });
}

/** トランジスタ1個の今の状態。k=チャネルのでき具合, vd=ドレイン電圧, q=流れの進み(流れていなければ null) */
function mosState(p, s, T) {
  const gt = s.cmos(p.bit, p.gate), t = gt.tr[p.tr], n = t.type === 'n', vg = analog(t.g, T), f = flowNow(gt, t, T);
  return { gt, t, n, vg, k: n ? vg : 1 - vg, vs: n ? 0 : 1, vd: analog(t.out, T), on: isOn(t, T), q: f ? (T - f.t + RAMP) / RAMP : null, car: n ? '電子' : '正孔', col: n ? C.elec : C.hole };
}
const mosSegs = (p, s) => {
  const gt = s.cmos(p.bit, p.gate), t = gt.tr[p.tr], what = t.type === 'n' ? '放電' : '充電';
  const list = [{ net: t.g, name: `ゲート電圧（${t.gname}）`, input: 1 }, { net: { init: 0, evs: flows(gt, t) }, name: `電流が流れて${t.outName}が${what}される` }];
  return eventSegs(list, '次の電圧の変化を待つ', '状態は安定。残りの計算を待つ');
};
const mosLive = m => m.q != null ? `${m.car}が流れている` : m.on ? 'ON（道ができている）' : 'OFF（道がない）';

export const mos = {
  id: 'mos', group: '物理層', name: 'トランジスタ', w: 640, h: 560,
  rel: 'トランジスタ1個を拡大',
  about: 'スイッチ1個の断面。ゲートに電圧をかけると、左右の電極の間に電気の通り道「チャネル」ができる。動く部品のないスイッチで、幅は数十ナノメートルほど。',
  live: (p, s, T) => { const m = mosState(p, s, T); return `${m.n ? 'N' : 'P'}型 ${m.t.gname}=${ev(m.t.g, T)}：${mosLive(m)}`; },
  segs: mosSegs,
  kids: p => [{ id: 'chan', rect: { x: 240, y: 205, w: 160, h: 140 }, to: 'phys', p }],
  infoOf(id, p, s, T) {
    const m = mosState(p, s, T), N = m.n;
    return {
      gate: ['ゲート電極', `入力 ${m.t.gname} の電圧がかかる場所。今は ${ev(m.t.g, T)}。下とは絶縁されているので電流は流れず、電気の力だけが届く。`],
      ox: ['絶縁膜', '厚さ数ナノメートルの、電気を通さない膜。ゲートの電圧による力だけを下のシリコンへ伝える。'],
      src: ['ソース', `${m.car}の供給元。${N ? 'GND（0）' : '電源（1）'}側につながる。`],
      drn: ['ドレイン', `${m.car}の行き先。${m.t.outName}の側につながる。`],
      sub: [`${N ? 'P' : 'N'}型シリコン`, `不純物をわずかに混ぜたシリコン。普段は${N ? '正孔（電子の抜けた穴）' : '電子'}が多く、${m.car}の通り道にならない。`],
      chan: ['チャネル', m.on ? `ゲートに引き寄せられた${m.car}が薄い層になり、左右をつないでいる。` : `今は${m.car}が集まっていないので、左右はつながっていない。`],
      sw: ['スイッチとして見ると', `ゲートが${N ? '1' : '0'}のとき閉じるスイッチ。今は ${m.on ? 'ON' : 'OFF'}。`],
    }[id];
  },
  draw(g, p) {
    const T = g.T, m = mosState(p, g.sim, T), N = m.n;
    const sub = N ? '#fdf0f5' : '#e9f5f7', el = N ? '#cfe8ec' : '#f8d5e3';
    const vS = N ? LO : HI, metal = v => mix('#dfe4e9', '#ffc9a8', v);
    g.line([[320, 0], [320, 70]], sigColor(m.vg), 4); g.line([[155, 40], [155, 150]], sigColor(m.vs), 4); g.line([[485, 40], [485, 150]], sigColor(m.vd), 4);
    g.rect(40, 240, 560, 230, { fill: sub, stroke: C.line, r: 2 }); g.item('sub', 40, 350, 560, 120);
    for (const [x, id, t] of [[70, 'src', 'ソース'], [400, 'drn', 'ドレイン']]) {
      g.rect(x, 240, 170, 85, { fill: el, stroke: m.col, r: 12 }); g.rect(x + 45, 140, 80, 100, { fill: metal(id === 'src' ? m.vs : m.vd), stroke: C.mute, r: 2 }); g.item(id, x, 140, 170, 185);
      g.text(t, x + 85, 303, 20, { bold: true });
      for (let i = 0; i < 10; i++) g.circle(x + 18 + (i % 5) * 33, 256 + Math.floor(i / 5) * 24, 5, { fill: m.col });
    }
    g.rect(230, 70, 180, 152, { fill: metal(m.vg), stroke: C.mute, r: 2 }); g.text('ゲート', 320, 115, 22, { bold: true }); g.bit(320, 155, m.t.g, 16);
    g.item('gate', 230, 70, 180, 132);
    g.rect(222, 222, 196, 18, { fill: '#f6e3a8', stroke: C.nowLine, r: 1 }); g.item('ox', 222, 218, 196, 24);
    g.face('chan', () => {
      if (m.k > 0) for (let i = 0; i < 11; i++) {
        let x = 245 + i * 15 + (m.q ?? 0) * 60; if (x > 402) x -= 165; g.circle(x, 249, 5 * m.k, { fill: m.col });
      }
      g.text(m.on ? 'チャネル' : '道がない', 320, 275, 17, { bold: true, color: m.on ? m.col : C.mute });
    });
    g.rect(240, 205, 160, 140, { stroke: C.ink, w: 1.2, dash: [5, 4], r: 4 }); g.item('chan', 240, 240, 160, 105);
    g.text(`${N ? 'P' : 'N'}型シリコン`, 320, 430, 18, { color: C.mute }); g.text('絶縁膜', 424, 208, 15, { al: 'left', color: C.mute });
    g.text(N ? 'GND側' : '電源側', 155, 22, 17, { color: C.mute }); g.text(m.t.outName + '側', 485, 22, 17, { color: C.mute }); g.text(m.t.gname, 342, 20, 20, { al: 'left', bold: true });
    g.bit(155, 190, vS, 15); g.bit(485, 190, m.t.out, 15);
    if (m.q != null) g.text(`${m.car}が流れている →`, 320, 375, 20, { bold: true, color: m.col });
    // 同じ状態をスイッチとして描く
    const cy = 515, c = m.on ? C.ink : C.zero;
    g.line([[190, cy], [275, cy]], c, 3); g.line([[365, cy], [450, cy]], c, 3); g.circle(275, cy, 5, { fill: c }); g.circle(365, cy, 5, { fill: c });
    g.line([[275, cy], m.on ? [365, cy] : [355, cy - 32]], c, 4); g.text('スイッチでいうと', 180, cy, 16, { al: 'right', color: C.mute }); g.text(m.on ? 'ON' : 'OFF', 470, cy, 24, { al: 'left', bold: true, color: c }); g.item('sw', 40, 480, 500, 70);
  },
};

export const phys = {
  id: 'phys', group: '物理層', name: '半導体の物理', w: 640, h: 560,
  rel: 'チャネルを拡大',
  about: '「0と1」の正体。ゲートの電圧が電子や正孔（電子の抜けた穴）を引き寄せ、通り道のエネルギーの壁を下げる。壁が低ければ流れ、高ければ止まる。',
  live: (p, s, T) => { const m = mosState(p, s, T); return m.q != null ? `${m.car}が流れている` : m.k > .5 ? '壁が低い（流れられる）' : '壁が高い（流れない）'; },
  segs: mosSegs, kids: () => [],
  infoOf(id, p, s, T) {
    const m = mosState(p, s, T), N = m.n;
    return {
      gate: ['ゲートの電荷', N ? '電圧が1になると、ゲートにプラスの電荷がたまる。' : '電圧が0になると、ゲートは下のシリコンに対してマイナスになる。'],
      ox: ['絶縁膜と電界', `電荷は通れないが、電界（電気の力の場）は通り抜け、下の${m.car}を引き寄せる。`],
      car: [N ? '電子' : '正孔', N ? 'マイナスの電気を運ぶ粒。プラスのゲートに引き寄せられ、表面に薄い層を作る。' : '電子が抜けた穴。プラスの粒のようにふるまい、マイナス側のゲートに引き寄せられる。'],
      lat: ['シリコンの結晶', `原子が規則正しく並んだ土台。${N ? 'ホウ素' : 'リン'}をわずかに混ぜてあり、普段は${N ? '正孔' : '電子'}が動き回る。ゲートの力で${N ? '正孔' : '電子'}が押しのけられると、動けないイオン（四角の${N ? '−' : '＋'}）が残る。`],
      bar: ['エネルギーの壁', m.k > .5 ? (m.q != null ? `壁が下がり、両端の電圧に差があるので、${m.car}が低い側へ流れている。` : `壁は下がっている。両端の電圧が等しくなると流れは止まる。`) : `壁が高く、${m.car}はほとんど越えられない。これが OFF の状態。`],
    }[id];
  },
  draw(g, p) {
    const T = g.T, m = mosState(p, g.sim, T), N = m.n, k = m.k, maj = N ? C.hole : C.elec, sgn = N ? '−' : '+', opp = N ? '+' : '−';
    g.rect(0, 0, 640, 70, { fill: mix('#dfe4e9', '#ffc9a8', m.vg), r: 0 }); g.text(`ゲート電極　${m.t.gname} = ${ev(m.t.g, T)}`, 20, 22, 18, { al: 'left', bold: true }); g.item('gate', 0, 0, 640, 68);
    if (k > 0) for (let i = 0; i < 10; i++) g.text(opp, 50 + i * 60, 53, 24, { bold: true, a: k });
    g.rect(0, 70, 640, 70, { fill: '#f6e3a8', r: 0 }); g.text('絶縁膜', 20, 105, 18, { al: 'left' }); g.item('ox', 0, 71, 640, 66);
    for (let i = 0; i < 8; i++) { const x = 110 + i * 65, up = !N; g.fade(k, () => { g.line([[x, 82], [x, 128]], C.mute, 2); g.arrow(x, up ? 80 : 130, up ? 'u' : 'd', C.mute); }); }
    g.rect(0, 140, 640, 230, { fill: N ? '#fdf0f5' : '#e9f5f7', r: 0 }); g.item('lat', 0, 185, 640, 185);
    for (let y = 0; y < 5; y++) g.line([[0, 190 + y * 40], [640, 190 + y * 40]], C.line, 1);
    for (let x = 0; x < 13; x++) g.line([[32 + x * 48, 165], [32 + x * 48, 370]], C.line, 1);
    const ions = [[2, 0], [6, 1], [10, 0], [4, 2], [8, 3], [1, 3], [11, 2]];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 13; x++) {
      const X = 32 + x * 48, Y = 190 + y * 40;
      if (ions.some(q => q[0] === x && q[1] === y)) {
        const bare = clamp01(k * 1.2 - y * .22); g.rect(X - 11, Y - 11, 22, 22, { fill: C.white, stroke: C.mute, r: 3 }); g.text(sgn, X, Y, 20, { bold: true, a: .35 + .65 * bare });
      } else g.circle(X, Y, 7, { fill: C.white, stroke: C.zero, w: 1.2 });
    }
    // 多数派の粒は、ゲートの力で下へ押しのけられる
    [[60, 175], [150, 215], [260, 180], [340, 235], [430, 172], [530, 212], [590, 260], [200, 270], [480, 290], [100, 320], [380, 325]].forEach(([x, y0]) => {
      const y = y0 + (355 - y0) * k * clamp01((330 - y0) / 110); g.circle(x + 8, y, 9, { fill: C.white, stroke: maj, w: 2 }); g.text(opp, x + 8, y, 15, { bold: true, color: maj });
    });
    // 通り道を作る粒は、左右の電極から入ってくる
    const cnt = 14;
    for (let i = 0; i < cnt; i++) {
      const home = 28 + i * 45, left = i < cnt / 2, start = left ? -30 : 670, q = smooth(0, 1, clamp01(k * 1.6 - (left ? i : cnt - 1 - i) * .09));
      let x = start + (home - start) * q; if (m.q != null) { x += m.q * 270; if (x > 650) x -= 630; }
      if (x > 4 && x < 636) { g.circle(x, 158, 11, { fill: m.col }); g.text(sgn, x, 158, 18, { color: C.white, bold: true }); }
    }
    g.item('car', 0, 140, 640, 38);
    g.tag(m.car + (k > .5 ? '：引き寄せられて層になった' : '：まだ集まっていない'), 320, 352, m.col, 16);
    // エネルギーの壁
    const base = 520, H = 80 * (1 - k * .9), drop = 34 * Math.abs(m.vd - m.vs) , yb = base - 30 - H - 4, ys = base - 30, yd = ys + drop;
    g.rect(0, 370, 640, 190, { fill: C.white, r: 0 });
    g.shape([['M', 0, ys], ['L', 130, ys], ['C', 180, ys, 170, yb, 220, yb], ['L', 420, yb + drop * .15], ['C', 470, yb + drop * .15, 460, yd, 510, yd], ['L', 640, yd], ['L', 640, 560], ['L', 0, 560], ['Z']], { fill: C.pale, stroke: C.ink, w: 2.5 });
    const seaR = 13 - Math.min(5, drop / 6);
    for (let i = 0; i < 5; i++) { g.circle(18 + i * 25, ys - 11, 9, { fill: m.col }); if (i < 3 + seaR / 8) g.circle(528 + i * 25, yd - 11, 9, { fill: m.col }); }
    if (m.q != null) for (let i = 0; i < 6; i++) {
      const u = (m.q * 2 + i / 6) % 1, x = 120 + u * 400, a = smooth(130, 220, x), b = smooth(420, 510, x), y = ys + (yb - ys) * a + (yd - yb) * b; g.circle(x, y - 11, 9, { fill: m.col });
    } else if (k <= .5) { g.line([[136, ys - 13], [160, ys - 13]], C.mute, 2.5); g.line([[166, ys - 26], [166, ys]], C.one, 4); }
    g.text('ソース', 60, 540, 17, { bold: true }); g.text('ドレイン', 580, 545, 17, { bold: true });
    g.text(k > .5 ? (m.q != null ? '壁が下がり、流れている' : '壁は低いが、電圧の差がなく流れない') : '壁が高く、越えられない', 320, 540, 17, { color: C.ink });
    g.text(`${m.car}から見たエネルギーの高さ`, 14, 386, 15, { al: 'left', color: C.mute }); g.item('bar', 0, 372, 640, 188);
  },
};
