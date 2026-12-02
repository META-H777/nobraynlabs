# Deux modèles 3D (Higgsfield/Meshy) -> points : mains ouvertes qui s'approchent, puis poignée de main.
# Usage : python3 gen3.py serree.glb ouvertes.glb [N] ; sortie hands.b64
# par point (Int16, x8000) : position serrée (3), position ouverte (3), main + lumière serrée, lumière ouverte
import sys, os, base64, numpy as np
from PIL import Image
from scipy.optimize import linear_sum_assignment
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = open(os.path.join(HERE, 'pts.py')).read()
PRE = SRC.split("cand = np.where(vis)")[0]
def pool(path):
    ns = {}; sys.argv = ['pts.py', path]; exec(PRE, ns)
    k = np.where(ns['vis'])[0]
    return ns['S'][k], ns['acc_'][k], np.clip(ns['br'][k] * (.35 + .65 * ns['fx'][k]), 0, .999), ns['proj']
ARGS = list(sys.argv); N = int(ARGS[3]) if len(ARGS) > 3 else 9000
rng = np.random.default_rng(11)
S1, A1, B1, proj = pool(ARGS[1]); S2, A2, B2, _ = pool(ARGS[2])
def pick(S, A, n, mask):
    i = np.where(mask)[0]; p = A[i] / A[i].sum(); return i[rng.choice(len(i), size=n, replace=False, p=p)]
c = pick(S1, A1, N, np.ones(len(S1), bool))
from scipy.spatial import cKDTree
# 1. recalage rigide de chaque main ouverte sur la poignée de main (ICP) : on sait ainsi quelle partie
#    de la poignée appartient à quelle main, et quel endroit de la main ouverte devient quel endroit de la main serrée
X = S1[c]; hands = [S2[S2[:, 0] < 0], S2[S2[:, 0] >= 0]]
hands = [h[rng.choice(len(h), size=min(len(h), 30000), replace=False)] for h in hands]
Rt = [(np.eye(3), np.r_[X[X[:, 0] < 0].mean(0) - hands[0].mean(0)]), (np.eye(3), np.r_[X[X[:, 0] >= 0].mean(0) - hands[1].mean(0)])]
def kabsch(A, B):
    ca, cb = A.mean(0), B.mean(0); U, _, Vt = np.linalg.svd((A - ca).T @ (B - cb)); d = np.sign(np.linalg.det(Vt.T @ U.T))
    R = Vt.T @ np.diag([1, 1, d]) @ U.T; return R, cb - R @ ca
for it in range(25):
    al = [h @ R.T + t for h, (R, t) in zip(hands, Rt)]; tr = [cKDTree(a) for a in al]
    d = np.stack([t.query(X)[0] for t in tr]); own = np.argmin(d, 0)
    for s_ in (0, 1):
        Xs = X[own == s_]; j = tr[s_].query(Xs)[1]
        # correspondances : point de la poignée -> point le plus proche de la main ouverte recalée ; on recale l'original
        R, t = kabsch(hands[s_][j], Xs); Rt[s_] = (R, t)
    if it % 6 == 0: print('icp', it, d.min(0).mean().round(4), (own == 0).sum())
left = own == 0; nL = int(left.sum())
oL = pick(S2, A2, nL, S2[:, 0] < 0); oR = pick(S2, A2, N - nL, S2[:, 0] >= 0)
out = np.zeros((N, 8))
for side, cs, os_ in ((0, c[left], oL), (1, c[~left], oR)):
    P1, P2 = S1[cs], S2[os_]; R, t = Rt[side]; P2a = P2 @ R.T + t
    C = ((P1[:, None, :] - P2a[None, :, :]) ** 2).sum(-1)
    r, k = linear_sum_assignment(C)
    m = np.flatnonzero(left) if side == 0 else np.flatnonzero(~left)
    out[m[r], :3] = P1[r]; out[m[r], 3:6] = P2[k]
    out[m[r], 6] = side + B1[cs][r]; out[m[r], 7] = B2[os_][k]  # main (0 gauche, 1 droite) + lumière serrée ; lumière ouverte
    print('main', side, 'écart moyen après recalage', np.sqrt(C[r, k]).mean().round(3))
print('points', N, 'gauche', nL, 'x serrée', out[:, 0].min().round(2), out[:, 0].max().round(2), 'x ouverte', out[:, 3].min().round(2), out[:, 3].max().round(2))
open('hands.b64', 'w').write(base64.b64encode(np.round(out * 8000).astype(np.int16).tobytes()).decode())
np.save('hands.npy', out)
print('ok', os.path.getsize('hands.b64'))
