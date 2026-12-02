// Génère hors ligne les points de la poignée de main (deux poses), avec peau continue, ombres, occlusion.
// node gen.js N out.b64 [preview.json]
const fs = require('fs');
const NOUT = +process.argv[2] || 9000;
let seed = 777; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, TAU = Math.PI * 2;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  nz = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, rad = x => x * Math.PI / 180, Z = [0, 0, 1];
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const seg = (a, b, ru0, rv0, ru1, rv1, hu, o) => { const ax = sub(b, a), l = Math.hypot(...ax), d = mul(ax, 1 / l), u = nz(sub(hu, mul(d, dot(hu, d)))); return Object.assign({ a, b, l, d, u, v: cr(d, u), ru0, rv0, ru1, rv1, k: 1 }, o || {}); };
const sdS = (s, p) => { const q = sub(p, s.a); let t = dot(q, s.d) / s.l; t = t < 0 ? 0 : t > 1 ? 1 : t; const w = sub(q, mul(s.d, s.l * t)), ru = s.ru0 + (s.ru1 - s.ru0) * t, rv = s.rv0 + (s.rv1 - s.rv0) * t;
  const rm = (ru + rv) / 2, x = dot(w, s.u) / ru, y = dot(w, s.v) / rv, z = dot(w, s.d) / rm, L = Math.hypot(x, y, z) || 1e-9; return (L - 1) * L / Math.hypot(x / ru, y / rv, z / rm); };
const at = (s, t, an) => { const ru = s.ru0 + (s.ru1 - s.ru0) * t, rv = s.rv0 + (s.rv1 - s.rv0) * t; return add(add(add(s.a, mul(s.d, s.l * t)), mul(s.u, ru * Math.cos(an))), mul(s.v, rv * Math.sin(an))); };

// ---------- une main (droite), repère canonique : axe +x, paume vers +z, dos vers -z ----------
function hand(open) {
  const al = rad(open ? -6 : -24), ca = Math.cos(al), sa = Math.sin(al), Wr = open ? [-1.0, .14, -.02] : [-.8, .2, 0], rho = rad(open ? 22 : 0), cr_ = Math.cos(rho), sr = Math.sin(rho);
  const T = p => { const y = p[1] * cr_ - p[2] * sr, z = p[1] * sr + p[2] * cr_; return [p[0] * ca - y * sa + Wr[0], p[0] * sa + y * ca + Wr[1], z + Wr[2]]; };
  const TV = p => { const y = p[1] * cr_ - p[2] * sr, z = p[1] * sr + p[2] * cr_; return [p[0] * ca - y * sa, p[0] * sa + y * ca, z]; };
  const S = (a, b, ru0, rv0, ru1, rv1, hu, o) => seg(T(a), T(b), ru0, rv0, ru1, rv1, TV(hu), o);
  const H = { palm: [], F: [], cuff: null };
  // avant-bras (monde), il entre dans le poignet de chemise
  H.palm.push(seg([-2.7, -.2, -.1], [Wr[0] - .02, Wr[1] - .01, Wr[2] - .12], .23, .18, .25, .155, [0, 1, 0], { k: .7, arm: 1 }));
  H.cuff = seg([-1.95, -.15, -.1], [-1.66, -.11, -.1], .29, .26, .29, .26, [0, 1, 0], { k: .5 });
  // paume : talon, métacarpes, éminences
  H.palm.push(S([-.02, 0, -.12], [.84, -.01, -.13], .29, .115, .38, .11, [0, 1, 0]));
  H.palm.push(S([.1, .19, -.05], [.5, .3, -.05], .15, .1, .11, .075, [0, 1, 0]));
  H.palm.push(S([.12, -.22, -.07], [.66, -.28, -.08], .11, .08, .09, .065, [0, 1, 0]));
  // tendons sur le dos de la main, du poignet vers chaque jointure (petits reliefs)
  [[.27], [.09], [-.09], [-.26]].forEach(([y], i) => H.palm.push(S([.12, y * .35, -.205], [.84, y * .97, -.215], .026, .02, .03, .022, [0, 1, 0], { tendon: 1, k: .15 })));
  // doigts : index, majeur, annulaire, auriculaire
  const cl = open ? [[8, 12, 8], [7, 12, 8], [6, 13, 9], [5, 14, 10]] : [[22, 80, 55], [24, 82, 55], [26, 84, 55], [28, 86, 55]], fan = open ? [4, 1, -2, -6] : [0, -2, -4, -7];
  [[.9, .27, [.43, .27, .2], .085], [.95, .09, [.47, .3, .21], .088], [.92, -.09, [.44, .28, .2], .083], [.84, -.26, [.34, .21, .17], .072]].forEach(([x, y, len, r], i) => {
    const d0 = [Math.cos(rad(fan[i])), Math.sin(rad(fan[i])), 0]; let p = [x, y, -.13], Tt = 0; const G = [];
    // jointure (bosse sur le dos)
    G.push(S([x - .06, y, -.17], [x + .02, y, -.17], r * 1.05, r * .85, r * 1.0, r * .8, [0, 1, 0]));
    len.forEach((L, j) => { Tt += cl[i][j]; const dir = add(mul(d0, Math.cos(rad(Tt))), mul(Z, Math.sin(rad(Tt)))), q = add(p, mul(dir, L)), r0 = r * (1 - .07 * j), r1 = r * (1 - .07 * (j + 1)) * (j === 2 ? .92 : 1);
      const dors = sub(mul(d0, Math.sin(rad(Tt))), mul(Z, Math.cos(rad(Tt))));
      G.push(S(p, q, r0, r0 * .86, r1, r1 * .84, [0, 1, 0], { tip: j === 2, dors: TV(dors), j })); p = q; });
    H.F.push(G); });
  // pouce
  const TH = open ? [[.1, .3, -.08], [.42, .56, -.05], [.64, .74, -.01], [.83, .86, .01]] : [[.1, .3, -.08], [.44, .5, .02], [.72, .52, .24], [.96, .46, .32]];
  const G = []; [[.15, .12], [.12, .1], [.1, .085]].forEach(([r0, r1], j) => { const dd = nz(sub(TH[j + 1], TH[j])); G.push(S(TH[j], TH[j + 1], r0, r0 * .84, r1, r1 * .8, Z, { tip: j === 2, dors: TV(nz(cr(dd, [0, 1, 0]))), j })); }); H.F.push(G);
  return H;
}
const flipS = s => { const f = p => [-p[0], p[1], -p[2]]; return Object.assign({}, s, { a: f(s.a), b: f(s.b), d: f(s.d), u: f(s.u), v: f(s.v), dors: s.dors && f(s.dors) }); };
const flipH = H => ({ palm: H.palm.map(flipS), F: H.F.map(g => g.map(flipS)), cuff: flipS(H.cuff) });
const sdHand = (H, p) => { let g0 = 1e9; for (const s of H.palm) g0 = smin(g0, sdS(s, p), s.tendon ? .035 : .07); let m = g0;
  for (const g of H.F) { let f = 1e9; for (const s of g) f = smin(f, sdS(s, p), .03); m = Math.min(m, smin(g0, f, .05)); } return m; };
const sdCuff = (H, p) => { const s = H.cuff; const q = sub(p, s.a), t = dot(q, s.d) / s.l; const dd = Math.abs(sdS(s, p)) - .012; const cap = Math.max(-t * s.l, (t - 1) * s.l); return Math.max(dd, cap); };

function build(open) { const A = hand(open), B = flipH(A); return { A, B, H: [A, B] }; }
const CL = build(0), OP = build(1);
const sdScene = (W, p) => Math.min(sdHand(W.A, p), sdHand(W.B, p), sdCuff(W.A, p), sdCuff(W.B, p));
const grad = (f, p) => { const e = .0015; return nz([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]); };
const project = (f, p) => { for (let i = 0; i < 6; i++) { const d = f(p); if (Math.abs(d) < 2e-4) break; p = sub(p, mul(grad(f, p), d)); } return p; };

// vue légèrement plongeante : la caméra et la lumière sont exprimées dans le repère du modèle
const tau = .2, phi = +(process.env.PHI || .3), ct = Math.cos(tau), st = Math.sin(tau), cp = Math.cos(phi), sp = Math.sin(phi);
/* modèle -> vue : rotation autour de y (trois-quarts), puis autour de x (légère plongée) */
const toView = p => { const x = p[0] * cp + p[2] * sp, z = -p[0] * sp + p[2] * cp; return [x, p[1] * ct - z * st, p[1] * st + z * ct]; };
const toModel = p => { const y = p[1] * ct + p[2] * st, z = -p[1] * st + p[2] * ct; return [p[0] * cp - z * sp, y, p[0] * sp + z * cp]; };
const camM = toModel([0, 0, 8.4]);
const Lk = nz(toModel(nz([-.45, .5, .74]))), Lf = nz(toModel(nz([.6, -.35, .7])));

// liste des segments échantillonnables, avec leur poids d'aire
const list = []; [0, 1].forEach(h => { const Hc = CL.H[h], Ho = OP.H[h];
  Hc.palm.forEach((s, i) => list.push({ h, s, so: Ho.palm[i], kind: s.tendon ? 'tendon' : s.arm ? 'arm' : 'skin' }));
  Hc.F.forEach((g, fi) => g.forEach((s, i) => list.push({ h, s, so: Ho.F[fi][i], kind: 'skin' })));
  list.push({ h, s: Hc.cuff, so: Ho.cuff, kind: 'cuff' }); });
list.forEach(e => { const s = e.s; e.w = (s.k || 1) * Math.PI * (s.ru0 + s.rv0 + s.ru1 + s.rv1) / 2 * s.l * (e.kind === 'tendon' ? .3 : 1); });
const Wt = list.reduce((a, e) => a + e.w, 0);

/* un point de surface d'une pose : projection sur la peau, visibilité, lumière. null si caché */
function light(W, e, seg_, t, an, H) {
  let p = at(seg_, t, an), n;
  if (e.kind === 'cuff') { n = nz(sub(p, add(seg_.a, mul(seg_.d, seg_.l * t)))); p = add(p, mul(n, .012)); }
  else { const f = q => sdHand(H, q); p = project(f, p); if (Math.abs(f(p)) > .004) return null; n = grad(f, p); }
  return { p, n };
}
function visible(W, p, n) {
  if (sdScene(W, add(p, mul(n, -.0005))) < -.003) return 0;
  const vd = nz(sub(camM, p)), nv = dot(n, vd); if (nv < .03) return 0;
  for (let s = .025; s < 3;) { const d = sdScene(W, add(p, mul(vd, s))); if (d < .0008) return 0; s += Math.max(d, .008); }
  return nv;
}
function shade(W, e, t, p, n, nv) {
  const vd = nz(sub(camM, p));
  let sh = 1; for (let s = .03; s < 2;) { const d = sdScene(W, add(p, mul(Lk, s))); if (d < .0008) { sh = 0; break; } sh = Math.min(sh, 10 * d / s); s += Math.min(Math.max(d, .01), .12); }
  let ao = 0; for (let i = 1; i <= 5; i++) { const d = .03 * i; ao += (d - Math.max(0, sdScene(W, add(p, mul(n, d))))) / d / i; } ao = Math.max(0, 1 - .9 * ao);
  const dif = Math.max(0, (dot(n, Lk) + .25) / 1.25), fil = Math.max(0, dot(n, Lf)), rim = Math.pow(1 - nv, 3);
  let lum = (.07 + .78 * dif * (.25 + .75 * sh) + .22 * fil + .32 * rim) * (.35 + .65 * ao);
  if (e.s.tip && t > .42 && e.s.dors && dot(n, e.s.dors) > .55) { const hv = nz(add(Lk, vd)); lum = lum * 1.2 + .5 * Math.pow(Math.max(0, dot(n, hv)), 24); }
  if (e.kind === 'cuff') lum = .55 + .45 * lum;
  return Math.min(1, Math.pow(lum, .72));
}
const out = []; let tries = 0;
while (out.length < NOUT && tries++ < NOUT * 120) {
  let x = R() * Wt, j = 0; while (x > list[j].w && j < list.length - 1) { x -= list[j].w; j++; }
  const e = list[j], t = R(), an = R() * TAU;
  if (e.kind === 'cuff' && t < .82) continue;
  /* 78 % des points : surfaces vues une fois les mains serrées ; 22 % : surfaces vues seulement mains ouvertes (elles s'effacent à la prise) */
  const openOnly = R() < .22, Wm = openOnly ? OP : CL, Wo = openOnly ? CL : OP, sm = openOnly ? e.so : e.s, so = openOnly ? e.s : e.so;
  const A = light(Wm, e, sm, t, an, Wm.H[e.h]); if (!A) continue;
  const nv = visible(Wm, A.p, A.n); if (!nv) continue;
  const B = light(Wo, e, so, t, an, Wo.H[e.h]); if (!B) continue;
  if (openOnly && visible(CL, B.p, B.n)) continue;
  const lum = shade(Wm, e, t, A.p, A.n, nv);
  const fx = Math.abs(toView(A.p)[0]), fade = fx < 1.1 ? 1 : Math.max(0, 1 - (fx - 1.1) / 1.0);
  if (R() > (.12 + .88 * lum) * (e.kind === 'cuff' ? .8 : (.06 + .94 * fade * fade))) continue;
  const pc = toView(openOnly ? B.p : A.p), po = toView(openOnly ? A.p : B.p);
  out.push([pc[0], pc[1], pc[2], po[0], po[1], po[2], e.h + (openOnly ? 2 : 0), Math.min(.99, lum * (.45 + .55 * fade))]);
}
console.error('points', out.length, 'tries', tries);
for (let i = out.length - 1; i > 0; i--) { const k = Math.floor(R() * (i + 1)); [out[i], out[k]] = [out[k], out[i]]; }
// centrage vertical de la prise
let cx = 0, cy = 0, cn = 0; out.forEach(q => { if (q[6] < 2 && Math.abs(q[0]) < 1.1) { cx += q[0]; cy += q[1]; cn++; } }); cx /= cn; cy /= cn; out.forEach(q => { q[0] -= cx; q[3] -= cx; q[1] -= cy; q[4] -= cy; }); console.error('centre', cx.toFixed(3), cy.toFixed(3));
const buf = Buffer.alloc(out.length * 14); out.forEach((q, i) => { for (let k = 0; k < 6; k++) buf.writeInt16LE(Math.round(q[k] * 8000), i * 14 + k * 2); buf.writeInt16LE(Math.round((q[6] + q[7]) * 8000), i * 14 + 12); });
fs.writeFileSync(process.argv[3], buf.toString('base64'));
if (process.argv[4]) fs.writeFileSync(process.argv[4], JSON.stringify({ a: out.flatMap(q => [q[0], q[1], q[2], 7 + q[6] + q[7]]), b: out.flatMap(q => [q[3], q[4], q[5], 0]) }));
