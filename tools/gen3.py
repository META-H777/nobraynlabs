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
left = S1[c, 0] < 0; nL = int(left.sum())
oL = pick(S2, A2, nL, S2[:, 0] < 0); oR = pick(S2, A2, N - nL, S2[:, 0] >= 0)
out = np.zeros((N, 8))
for side, cs, os_ in ((0, c[left], oL), (1, c[~left], oR)):
    P1, P2 = S1[cs], S2[os_]
    # appariement : chaque point de la main ouverte va vers un point proche (formes recentrées)
    q1 = (P1 - P1.mean(0)) / P1.std(0); q2 = (P2 - P2.mean(0)) / P2.std(0)
    C = ((q1[:, None, :2] - q2[None, :, :2]) ** 2).sum(-1) + .3 * (q1[:, None, 2] - q2[None, :, 2]) ** 2
    r, k = linear_sum_assignment(C)
    m = np.flatnonzero(left) if side == 0 else np.flatnonzero(~left)
    out[m[r], :3] = P1[r]; out[m[r], 3:6] = P2[k]
    out[m[r], 6] = side + B1[cs][r]; out[m[r], 7] = B2[os_][k]  # main (0 gauche, 1 droite) + lumière serrée ; lumière ouverte
print('points', N, 'gauche', nL, 'x serrée', out[:, 0].min().round(2), out[:, 0].max().round(2), 'x ouverte', out[:, 3].min().round(2), out[:, 3].max().round(2))
open('hands.b64', 'w').write(base64.b64encode(np.round(out * 8000).astype(np.int16).tobytes()).decode())
np.save('hands.npy', out)
print('ok', os.path.getsize('hands.b64'))
