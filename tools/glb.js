// Lecture minimale d'un .glb avec peau (squelette) + petites maths de matrices/quaternions
const fs = require('fs');
function readGLB(path) {
  const d = fs.readFileSync(path); const jl = d.readUInt32LE(12); const j = JSON.parse(d.slice(20, 20 + jl).toString());
  const bo = 20 + jl + 8, bin = d.slice(bo);
  const acc = i => { const a = j.accessors[i], bv = j.bufferViews[a.bufferView], off = (bv.byteOffset || 0) + (a.byteOffset || 0);
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type], T = { 5126: Float32Array, 5123: Uint16Array, 5121: Uint8Array, 5125: Uint32Array }[a.componentType];
    const stride = bv.byteStride || n * T.BYTES_PER_ELEMENT, out = [];
    for (let k = 0; k < a.count; k++) { const row = []; for (let c = 0; c < n; c++) { const o = off + k * stride + c * T.BYTES_PER_ELEMENT;
      row.push(T === Float32Array ? bin.readFloatLE(o) : T === Uint16Array ? bin.readUInt16LE(o) : T === Uint8Array ? bin.readUInt8(o) : bin.readUInt32LE(o)); }
      out.push(n === 1 ? row[0] : row); } return out; };
  const prim = j.meshes[0].primitives[0];
  return { j, pos: acc(prim.attributes.POSITION), nor: acc(prim.attributes.NORMAL), jo: acc(prim.attributes.JOINTS_0), we: acc(prim.attributes.WEIGHTS_0), idx: acc(prim.indices),
    skin: j.skins[0], ibm: acc(j.skins[0].inverseBindMatrices), nodes: j.nodes };
}
// matrices 4x4 en colonnes (comme glTF)
const M = {
  id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul: (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  trs: (t, q, s) => { const [x, y, z, w] = q, [sx, sy, sz] = s;
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
      2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
      2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, t[0], t[1], t[2], 1]; },
  ap: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]],
  apv: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]],
};
const Q = {
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  axis: (ax, ang) => { const l = Math.hypot(...ax), s = Math.sin(ang / 2) / l; return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; },
};
module.exports = { readGLB, M, Q };
