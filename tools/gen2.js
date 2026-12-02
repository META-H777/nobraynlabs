// Poignée de main à partir d'un vrai modèle de main (WebXR generic-hand, licence W3C) :
// on plie le squelette (pose ouverte, pose serrée), on place deux mains, puis on garde les points vus par la caméra.
// node gen2.js N out.b64 [preview.json]
const fs = require('fs');
const { g, ID, J, toC, M, Q } = require('./pose.js');
const NOUT = +process.argv[2] || 9000, E = process.env;
let seed = 4242; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, TAU = Math.PI * 2;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  nz = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, rad = x => x * Math.PI / 180;
const tr = t => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, t[0], t[1], t[2], 1];
const rotAbout = (p, ax, ang) => M.mul(tr(p), M.mul(M.trs([0, 0, 0], Q.axis(ax, ang), [1, 1, 1]), tr(mul(p, -1))));
// ---------- maillage au repos, dans le repère canonique (axe +x vers les doigts, pouce +y, paume +z) ----------
const V = g.pos.map(toC), NV = g.nor.map(n => nz(sub(toC(add(g.pos[0], n)), toC(g.pos[0])))), TRI = []; for (let i = 0; i < g.idx.length; i += 3) TRI.push([g.idx[i], g.idx[i + 1], g.idx[i + 2]]);
const JP = {}; Object.keys(ID).forEach(k => { const n = g.nodes[ID[k]]; if (n.translation) JP[k] = toC(n.translation); });
const skinIdx = J.map(ni => g.nodes[ni].name);
// ---------- poses : angles de flexion par doigt [MCP, PIP, DIP] et pouce ----------
const fingers = ['index', 'middle', 'ring', 'pinky'];
function pose(open) {
  const al = rad(open ? -6 : -24), rho = rad(open ? 22 : 0), Wr = open ? [-1.0, .14, -.02 + (+E.DZ || -.22)] : [-.8, .2, +E.DZ || -.22];
  let Hm = M.mul(tr(Wr), M.mul(M.trs([0, 0, 0], Q.axis([0, 0, 1], al), [1, 1, 1]), M.trs([0, 0, 0], Q.axis([1, 0, 0], rho), [1, 1, 1])));
  const G = {}; skinIdx.forEach(n => G[n] = Hm);
  const fl = open ? [[8, 10, 6], [7, 10, 6], [6, 11, 7], [5, 12, 8]] : [[+E.F1 || 28, +E.F2 || 92, +E.F3 || 60], [30, 94, 60], [32, 96, 60], [34, 98, 60]];
  const cup = open ? [0, 0, 2, 4] : [0, 0, 4, 9];
  fingers.forEach((f, i) => {
    const mc = f + '-finger-metacarpal', pr = f + '-finger-phalanx-proximal', it = f + '-finger-phalanx-intermediate', di = f + '-finger-phalanx-distal', tp = f + '-finger-tip';
    const dir = nz(sub(JP[pr], JP[mc])), axis = nz(cr(dir, [0, 0, 1])); // tourner vers la paume
    let Gm = M.mul(Hm, rotAbout(JP[mc], [1, 0, 0], rad(cup[i]) * (i < 2 ? 0 : 1)));
    G[mc] = Gm;
    const ax2 = nz(cr(nz(sub(JP[it], JP[pr])), [0, 0, 1]));
    let Gp = M.mul(Gm, rotAbout(JP[pr], axis, rad(fl[i][0]))); G[pr] = Gp;
    let Gi = M.mul(Gp, rotAbout(JP[it], ax2, rad(fl[i][1]))); G[it] = Gi;
    let Gd = M.mul(Gi, rotAbout(JP[di], ax2, rad(fl[i][2]))); G[di] = Gd; G[tp] = Gd;
  });
  // pouce : écarté et relevé quand la main est ouverte ; serré, il se pose sur le dos de l'autre main
  const tm = 'thumb-metacarpal', tpp = 'thumb-phalanx-proximal', tdd = 'thumb-phalanx-distal', ttp = 'thumb-tip';
  const ta = open ? [+E.T0 || -28, 0, 5] : [+E.T1 || -8, +E.T2 || 10, +E.T3 || 18];
  const tdir = nz(sub(JP[tpp], JP[tm])), tax = nz(cr(tdir, [0, 0, 1]));
  let G1 = M.mul(Hm, rotAbout(JP[tm], [1, 0, 0], rad(ta[0]))); G[tm] = G1;
  let G2 = M.mul(G1, rotAbout(JP[tpp], tax, rad(ta[1]))); G[tpp] = G2;
  let G3 = M.mul(G2, rotAbout(JP[tdd], tax, rad(ta[2]))); G[tdd] = G3; G[ttp] = G3;
  return { G, Hm, Wr };
}
const skin = (P, flip) => { const out = [], on = [];
  for (let i = 0; i < V.length; i++) { let p = [0, 0, 0], n = [0, 0, 0]; for (let k = 0; k < 4; k++) { const wt = g.we[i][k]; if (!wt) continue; const m = P.G[skinIdx[g.jo[i][k]]];
      p = add(p, mul(M.ap(m, V[i]), wt)); n = add(n, mul(M.apv(m, NV[i]), wt)); }
    n = nz(n); if (flip) { p = [-p[0], p[1], -p[2]]; n = [-n[0], n[1], -n[2]]; } out.push(p); on.push(n); } return { p: out, n: on }; };
// ---------- avant-bras et poignet de chemise : tubes maillés ----------
function tube(a, b, ra, rb, seg, ring, flip) { const P = [], Nn = [], T = []; const d = nz(sub(b, a)), u = nz(cr(d, [0, 0, 1])), v = cr(d, u);
  for (let i = 0; i <= seg; i++) for (let j = 0; j < ring; j++) { const t = i / seg, r = ra + (rb - ra) * t, an = j / ring * TAU, c = Math.cos(an), s = Math.sin(an);
    let n = add(mul(u, c), mul(v, s * .8)), p = add(add(a, mul(sub(b, a), t)), add(mul(u, c * r), mul(v, s * r * .8))); n = nz(n);
    if (flip) { p = [-p[0], p[1], -p[2]]; n = [-n[0], n[1], -n[2]]; } P.push(p); Nn.push(n); }
  for (let i = 0; i < seg; i++) for (let j = 0; j < ring; j++) { const a0 = i * ring + j, a1 = i * ring + (j + 1) % ring, b0 = a0 + ring, b1 = a1 + ring; T.push([a0, b0, a1], [a1, b0, b1]); }
  return { p: P, n: Nn, t: T }; }
function world(open) {
  const P = pose(open), parts = [];
  // poignet du modèle : centre du bord d'ouverture
  const wr = M.ap(P.Hm, [0, 0, .02]);
  [0, 1].forEach(h => {
    const S = skin(P, h); parts.push({ h, kind: 'skin', p: S.p, n: S.n, t: TRI });
    const fa = tube([-2.7, -.25, wr[2]], [wr[0] + .05, wr[1], wr[2] - .02], .25, .23, 14, 28, h); parts.push({ h, kind: 'arm', ...fa });
    const cf = tube([-1.98, -.22, wr[2]], [-1.72, -.18, wr[2]], .31, .31, 2, 36, h); parts.push({ h, kind: 'cuff', ...cf });
  });
  return parts;
}
const CL = world(0), OP = world(1);
// ---------- vue : trois-quarts et légère plongée ----------
const tau = +E.TAU || .2, phi = +(E.PHI || .3), ct = Math.cos(tau), st = Math.sin(tau), cp = Math.cos(phi), sp = Math.sin(phi);
const toView = p => { const x = p[0] * cp + p[2] * sp, z = -p[0] * sp + p[2] * cp; return [x, p[1] * ct - z * st, p[1] * st + z * ct]; };
const camZ = 8.4, PX = 420, BW = 2800, BH = 1500;
const proj = v => { const f = camZ / (camZ - v[2]); return [BW / 2 + v[0] * f * PX, BH / 2 - v[1] * f * PX, v[2]]; };
const Lv = nz([+E.LX || -.7, +E.LY || .55, +E.LZ || .45]), Lf = nz([.6, -.35, .7]);
const lu = nz(cr(Lv, [0, 1, 0])), lv = cr(Lv, lu), SPX = 300, SW = 2400;
const lproj = v => [SW / 2 + dot(v, lu) * SPX, SW / 2 - dot(v, lv) * SPX, dot(v, Lv)];
function raster(parts, P, W, H) { const Z = new Float32Array(W * H).fill(-1e9);
  for (const pt of parts) { const Pv = pt.p.map(v => P(toView(v)));
    for (const [a, b, c] of pt.t) { const A = Pv[a], B = Pv[b], C = Pv[c];
      const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0]))), y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
      const den = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]); if (Math.abs(den) < 1e-9) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const w0 = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / den, w1 = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / den, w2 = 1 - w0 - w1;
        if (w0 < -.01 || w1 < -.01 || w2 < -.01) continue; const z = w0 * A[2] + w1 * B[2] + w2 * C[2], k = y * W + x; if (z > Z[k]) Z[k] = z; } } }
  return Z; }
const sceneC = { parts: CL, Z: raster(CL, proj, BW, BH), S: raster(CL, lproj, SW, SW) }, sceneO = { parts: OP, Z: raster(OP, proj, BW, BH), S: raster(OP, lproj, SW, SW) };
const zAt = (Z, W, H, x, y) => { x = Math.round(x); y = Math.round(y); return x < 0 || y < 0 || x >= W || y >= H ? -1e9 : Z[y * W + x]; };
// point lissé sur un triangle (Phong tessellation)
function surf(pt, tri, b) { const [i, j, k] = tri, P = pt.p, Nn = pt.n; let p = add(add(mul(P[i], b[0]), mul(P[j], b[1])), mul(P[k], b[2]));
  const n = nz(add(add(mul(Nn[i], b[0]), mul(Nn[j], b[1])), mul(Nn[k], b[2])));
  if (pt.kind === 'skin') { let q = [0, 0, 0]; [i, j, k].forEach((v, m) => { const d = dot(sub(p, P[v]), Nn[v]); q = add(q, mul(sub(p, mul(Nn[v], d)), b[m])); }); p = add(mul(p, .35), mul(q, .65)); }
  return { p, n }; }
function evalPoint(sc, pt, tri, b) { const { p, n } = surf(pt, tri, b), v = toView(p), nv0 = toView(n), nvw = nz(nv0);
  const cam = nz(sub([0, 0, camZ], v)), nv = dot(nvw, cam); if (nv < .04) return null;
  const pr = proj(v); if (v[2] < zAt(sc.Z, BW, BH, pr[0], pr[1]) - .02) return null;
  // ombre (filtrée)
  const lp = lproj(v); let lit = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) lit += v === v && lp[2] >= zAt(sc.S, SW, SW, lp[0] + dx * 1.5, lp[1] + dy * 1.5) - .025 ? 1 : 0; lit /= 25;
  // occlusion ambiante dans l'image de profondeur
  let occ = 0; const K = 20; for (let s = 0; s < K; s++) { const a = s / K * TAU + .7, r = (.03 + .1 * ((s * 7) % K) / K) * PX; const zz = zAt(sc.Z, BW, BH, pr[0] + Math.cos(a) * r, pr[1] + Math.sin(a) * r);
    const dz = zz - v[2]; if (dz > .015 && dz < .35) occ += 1; } const ao = 1 - .75 * occ / K;
  const dif = Math.max(0, (dot(nvw, Lv) + .25) / 1.25), fil = Math.max(0, dot(nvw, Lf)), rim = Math.pow(1 - nv, 3);
  let lum = (.04 + .85 * dif * (.15 + .85 * lit) + .12 * fil + .35 * rim) * (.2 + .8 * ao);
  if (pt.kind === 'cuff') lum = .55 + .45 * lum;
  return { p, v, lum: Math.min(1, Math.pow(lum, +E.GAM || 1)), nv }; }
// échantillonnage par aire
const list = []; CL.forEach((pt, pi) => pt.t.forEach((tri, ti) => { const [a, b, c] = tri.map(k => pt.p[k]); const ar = Math.hypot(...cr(sub(b, a), sub(c, a))) / 2; list.push({ pi, ti, w: ar * (pt.kind === 'cuff' ? .5 : 1) }); }));
const cum = []; let tot = 0; list.forEach(e => { tot += e.w; cum.push(tot); });
const pick = () => { const x = R() * tot; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < x) lo = m + 1; else hi = m; } return list[lo]; };
const out = []; let tries = 0;
while (out.length < NOUT && tries++ < NOUT * 200) {
  const e = pick(), ptC = CL[e.pi], ptO = OP[e.pi], tri = ptC.t[e.ti]; let u = R(), w = R(); if (u + w > 1) { u = 1 - u; w = 1 - w; } const b = [1 - u - w, u, w];
  if (ptC.kind === 'cuff') continue;
  const openOnly = R() < .22;
  const A = evalPoint(openOnly ? sceneO : sceneC, openOnly ? ptO : ptC, tri, b); if (!A) continue;
  const Bq = surf(openOnly ? ptC : ptO, tri, b);
  if (openOnly && evalPoint(sceneC, ptC, tri, b)) continue;
  const fx = Math.abs(A.v[0]), fade = fx < 1.1 ? 1 : Math.max(0, 1 - (fx - 1.1) / 1.0);
  if (R() > (.06 + .94 * Math.pow(A.lum, 1.2)) * (ptC.kind === 'cuff' ? .8 : (.06 + .94 * fade * fade))) continue;
  const pc = openOnly ? toView(Bq.p) : A.v, po = openOnly ? A.v : toView(Bq.p);
  out.push([pc[0], pc[1], pc[2], po[0], po[1], po[2], ptC.h + (openOnly ? 2 : 0), Math.min(.99, A.lum * (.45 + .55 * fade))]);
}
console.error('points', out.length, 'tries', tries);
for (let i = out.length - 1; i > 0; i--) { const k = Math.floor(R() * (i + 1)); [out[i], out[k]] = [out[k], out[i]]; }
let cx = 0, cy = 0, cn = 0; out.forEach(q => { if (q[6] < 2 && Math.abs(q[0]) < 1.1) { cx += q[0]; cy += q[1]; cn++; } }); cx /= cn; cy /= cn; out.forEach(q => { q[0] -= cx; q[3] -= cx; q[1] -= cy; q[4] -= cy; });
const buf = Buffer.alloc(out.length * 14); out.forEach((q, i) => { for (let k = 0; k < 6; k++) buf.writeInt16LE(Math.round(Math.max(-4, Math.min(4, q[k])) * 8000), i * 14 + k * 2); buf.writeInt16LE(Math.round((q[6] + q[7]) * 8000), i * 14 + 12); });
fs.writeFileSync(process.argv[3], buf.toString('base64'));
if (process.argv[4]) fs.writeFileSync(process.argv[4], JSON.stringify({ a: out.flatMap(q => [q[0], q[1], q[2], 7 + q[6] + q[7]]), b: out.flatMap(q => [q[3], q[4], q[5], 0]) }));
