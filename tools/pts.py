# Modèle 3D (GLB texturé) -> points de la poignée de main pour le site.
# Usage : python3 pts.py model.glb [N] ; sorties : hands.b64, apercu.png
import sys, json, struct, io, base64, os
import numpy as np
from PIL import Image

E = lambda k, d: float(os.environ.get(k, d))
path = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 9000
d = open(path, 'rb').read()
jl = struct.unpack('<I', d[12:16])[0]; J = json.loads(d[20:20 + jl]); bo = 20 + jl
bl = struct.unpack('<I', d[bo:bo + 4])[0]; BIN = d[bo + 8:bo + 8 + bl]
CT = {5126: np.float32, 5123: np.uint16, 5121: np.uint8, 5125: np.uint32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def acc(i):
    a = J['accessors'][i]; bv = J['bufferViews'][a['bufferView']]
    t = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride', 0) or n * t.itemsize
    raw = np.frombuffer(BIN, dtype=np.uint8, count=st * (a['count'] - 1) + n * t.itemsize, offset=off)
    out = np.lib.stride_tricks.as_strided(raw, shape=(a['count'], n * t.itemsize), strides=(st, 1)).copy()
    out = out.view(t).reshape(a['count'], n)
    if a.get('normalized'): out = out / float(np.iinfo(t).max)
    return out.astype(np.float64) if n > 1 else out[:, 0]

def nodemat(nd):
    if 'matrix' in nd: return np.array(nd['matrix']).reshape(4, 4).T
    t = nd.get('translation', [0, 0, 0]); x, y, z, w = nd.get('rotation', [0, 0, 0, 1]); s = nd.get('scale', [1, 1, 1])
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(s)
    M = np.eye(4); M[:3, :3] = R; M[:3, 3] = t; return M

def teximg(mat):
    pb = J['materials'][mat].get('pbrMetallicRoughness', {})
    if 'baseColorTexture' not in pb: return None
    im = J['images'][J['textures'][pb['baseColorTexture']['index']]['source']]; bv = J['bufferViews'][im['bufferView']]
    o = bv.get('byteOffset', 0); return np.asarray(Image.open(io.BytesIO(BIN[o:o + bv['byteLength']])).convert('RGB'), dtype=np.float64) / 255

# toutes les primitives, avec les transformations des nœuds
P, U, T, TX = [], [], [], []
def walk(ni, Mp):
    nd = J['nodes'][ni]; M = Mp @ nodemat(nd)
    if 'mesh' in nd:
        for pr in J['meshes'][nd['mesh']]['primitives']:
            p = acc(pr['attributes']['POSITION']); p = (np.c_[p, np.ones(len(p))] @ M.T)[:, :3]
            uv = acc(pr['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in pr['attributes'] else np.zeros((len(p), 2))
            ix = acc(pr['indices']).astype(np.int64).reshape(-1, 3) if 'indices' in pr else np.arange(len(p)).reshape(-1, 3)
            P.append(p); U.append(uv); T.append(ix); TX.append(teximg(pr['material']) if 'material' in pr else None)
    for c in nd.get('children', []): walk(c, M)
for r in J['scenes'][J.get('scene', 0)]['nodes']: walk(r, np.eye(4))
print('primitives', len(P), 'sommets', sum(len(p) for p in P), 'triangles', sum(len(t) for t in T))

# cadrage : centre, bras selon x, hauteur visée H
allp = np.vstack(P); lo, hi = allp.min(0), allp.max(0); c = (lo + hi) / 2
print('boite', lo.round(3), hi.round(3))
RY = E('RY', 0) * np.pi / 180; RX = E('RX', 0) * np.pi / 180
Ry = np.array([[np.cos(RY), 0, np.sin(RY)], [0, 1, 0], [-np.sin(RY), 0, np.cos(RY)]])
Rx = np.array([[1, 0, 0], [0, np.cos(RX), -np.sin(RX)], [0, np.sin(RX), np.cos(RX)]])
HW = E('HW', 2.35)  # demi-largeur finale des bras
sc = HW / ((hi - lo)[0] / 2)

rng = np.random.default_rng(7)
# échantillonnage dense de la surface (par aire)
S, Cc, Nn = [], [], []
for p, uv, ix, tx in zip(P, U, T, TX):
    p = ((p - c) * sc) @ (Rx @ Ry).T
    a, b, cc_ = p[ix[:, 0]], p[ix[:, 1]], p[ix[:, 2]]
    cr = np.cross(b - a, cc_ - a); ar = np.linalg.norm(cr, axis=1); nrm = cr / np.maximum(ar[:, None], 1e-12)
    K = int(E('DENS', 2.4e6) * ar.sum() / 40)
    t = rng.choice(len(ix), size=K, p=ar / ar.sum())
    r1, r2 = rng.random(K), rng.random(K); s1 = np.sqrt(r1); w0, w1, w2 = 1 - s1, s1 * (1 - r2), s1 * r2
    S.append(a[t] * w0[:, None] + b[t] * w1[:, None] + cc_[t] * w2[:, None]); Nn.append(nrm[t])
    if tx is not None:
        q = uv[ix[t, 0]] * w0[:, None] + uv[ix[t, 1]] * w1[:, None] + uv[ix[t, 2]] * w2[:, None]
        h, w_, _ = tx.shape; X = np.clip((q[:, 0] % 1) * w_, 0, w_ - 1).astype(int); Y = np.clip((q[:, 1] % 1) * h, 0, h - 1).astype(int)
        Cc.append(tx[Y, X])
    else: Cc.append(np.full((K, 3), .6))
S, Cc, Nn = np.vstack(S), np.vstack(Cc), np.vstack(Nn)
print('échantillons', len(S), 'étendue', S.min(0).round(2), S.max(0).round(2))

# visibilité depuis la caméra (regarde vers -z, en perspective légère)
CZ = E('CZ', 9.0); PX = E('PX', 380)
def proj(s):
    f = CZ / (CZ - s[:, 2]); return s[:, 0] * f, s[:, 1] * f, CZ - s[:, 2]
x, y, dz = proj(S); W_, H_ = int(2 * 3.2 * PX), int(2 * 1.8 * PX)
ix_ = np.clip((x * PX + W_ / 2).astype(int), 0, W_ - 1); iy_ = np.clip((H_ / 2 - y * PX).astype(int), 0, H_ - 1)
zb = np.full(W_ * H_, np.inf); lin = iy_ * W_ + ix_; np.minimum.at(zb, lin, dz)
vis = dz <= zb[lin] + E('EPS', .03)
# orientation des normales vers la caméra (maillage parfois à l'envers)
view = np.c_[-x * 0, -y * 0, np.ones(len(S))]
facing = np.einsum('ij,ij->i', Nn, view); Nn[facing < 0] *= -1
vis &= np.abs(facing) > .05
print('visibles', vis.sum())

lum = Cc @ np.array([.3, .55, .15])
# occlusion : creux entre les doigts plus sombres (profondeur comparée à la profondeur moyenne autour)
zi = zb.reshape(H_, W_).copy(); far = np.isinf(zi); zi[far] = np.nan
def boxblur(a, r):
    m = ~np.isnan(a); v = np.where(m, a, 0.)
    def cs(x):
        c = np.cumsum(np.cumsum(np.pad(x, ((r + 1, r), (r + 1, r))), 0), 1)
        return c[2 * r + 1:, 2 * r + 1:] - c[:-2 * r - 1, 2 * r + 1:] - c[2 * r + 1:, :-2 * r - 1] + c[:-2 * r - 1, :-2 * r - 1]
    return cs(v) / np.maximum(cs(m.astype(float)), 1)
RA = int(E('RA', 10)); zbl = boxblur(zi, RA).ravel()
ao = 1 - np.clip((dz - zbl[lin]) / E('AOD', .08), 0, 1) * E('AOK', .95)
L = np.array([E('LX', -.55), E('LY', .6), E('LZ', .6)]); L /= np.linalg.norm(L)
lam = np.clip(Nn @ L, 0, 1)
br = np.clip(E('KT', .95) * (lum / np.percentile(lum[vis], 97)) ** E('GAM', 1.1) * (E('AMB', .3) + (1 - E('AMB', .3)) * lam ** E('LP', 2)) * ao, 0, 1)
# bords des bras : fondu progressif
fx = 1 - np.clip((np.abs(S[:, 0]) - E('FX0', 1.4)) / (HW - E('FX0', 1.4) + 1e-6), 0, 1) ** 1.5
acc_ = (.04 + .96 * br ** E('AP', 2)) * fx * (E('WC', .3) + (1 - E('WC', .3)) * np.exp(-(S[:, 0] / E('WS', 1.15)) ** 2))
cand = np.where(vis)[0]; pr = acc_[cand]; pr /= pr.sum()
pick = rng.choice(cand, size=N, replace=False, p=pr)
Q = S[pick]; B = np.clip(br[pick] * (.35 + .65 * fx[pick]), 0, .999)
print('points', len(Q), 'x', Q[:, 0].min().round(2), Q[:, 0].max().round(2), 'y', Q[:, 1].min().round(2), Q[:, 1].max().round(2), 'z', Q[:, 2].min().round(2), Q[:, 2].max().round(2))
rec = np.c_[Q, Q, B]  # pose ouverte = pose serrée (main unique, type 7)
qq = np.round(rec * 8000).astype(np.int16)
open('hands.b64', 'w').write(base64.b64encode(qq.tobytes()).decode())

# aperçu : rendu des points comme sur le site (menthe sur fond nuit)
Wp, Hp = 1400, 700; im = np.zeros((Hp, Wp, 3)); xx, yy, _ = proj(Q); k = 230
u = (xx * k + Wp / 2).astype(int); v = (Hp / 2 - yy * k).astype(int)
col = np.array([.72, .96, .82])
for du in (-1, 0, 1):
    for dv in (-1, 0, 1):
        wgt = .55 if du == 0 and dv == 0 else .12
        uu, vv = np.clip(u + du, 0, Wp - 1), np.clip(v + dv, 0, Hp - 1)
        np.add.at(im, (vv, uu), (wgt * (.25 + 1.0 * B))[:, None] * col)
im[...] = np.clip(im, 0, 1) * 255
Image.fromarray(im.astype(np.uint8)).save('apercu.png')
print('ok', os.path.getsize('hands.b64'))
