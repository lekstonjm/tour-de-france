import { CatmullRomCurve3, Vector3 } from 'three';

// Dimensions communes (unités monde).
export const DIM = {
  halfWidth: 1.15, // demi-largeur du fond de piste
  bermHeight: 0.5, // hauteur des bourrelets de sable
  ballRadius: 0.3,
  ds: 0.2, // pas d'échantillonnage le long de la piste
};

/**
 * Représentation échantillonnée d'un circuit : ligne médiane (x, z),
 * hauteur, tangente, normale, courbure et pente. Fournit la projection
 * d'un point sur la piste (abscisse curviligne s, écart latéral d).
 */
export class Track {
  constructor(def) {
    this.def = def;
    const ctrl = def.points.map(([x, z, y]) => new Vector3(x, y ?? 0.15, z));
    const curve = new CatmullRomCurve3(ctrl, false, 'centripetal');

    // Échantillonnage dense puis ré-échantillonnage à pas horizontal constant.
    const M = 8000;
    const dense = new Array(M + 1);
    const cum = new Float64Array(M + 1);
    for (let i = 0; i <= M; i++) {
      dense[i] = curve.getPoint(i / M);
      if (i > 0) {
        const a = dense[i - 1], b = dense[i];
        cum[i] = cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z);
      }
    }
    const total = cum[M];
    const ds = DIM.ds;
    const N = Math.floor(total / ds) + 1;
    this.N = N;
    this.ds = ds;
    this.length = (N - 1) * ds;
    this.px = new Float32Array(N);
    this.pz = new Float32Array(N);
    this.py = new Float32Array(N);
    let j = 0;
    for (let i = 0; i < N; i++) {
      const s = i * ds;
      while (j < M - 1 && cum[j + 1] < s) j++;
      const seg = cum[j + 1] - cum[j] || 1;
      const t = Math.min(1, Math.max(0, (s - cum[j]) / seg));
      const a = dense[j], b = dense[j + 1];
      this.px[i] = a.x + (b.x - a.x) * t;
      this.pz[i] = a.z + (b.z - a.z) * t;
      this.py[i] = a.y + (b.y - a.y) * t;
    }
    // Lissage léger de la hauteur pour éviter les cassures.
    this.py = smooth(this.py, 6);

    this.tx = new Float32Array(N);
    this.tz = new Float32Array(N);
    this.grad = new Float32Array(N);
    const theta = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(N - 1, i + 1);
      const dx = this.px[i1] - this.px[i0], dz = this.pz[i1] - this.pz[i0];
      const l = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / l;
      this.tz[i] = dz / l;
      this.grad[i] = (this.py[i1] - this.py[i0]) / ((i1 - i0) * ds);
      theta[i] = Math.atan2(this.tz[i], this.tx[i]);
    }
    // Normale : n = (-tz, tx). Courbure signée κ = dθ/ds (κ>0 : virage côté +n).
    let curv = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const i0 = Math.max(0, i - 2), i1 = Math.min(N - 1, i + 2);
      let dth = theta[i1] - theta[i0];
      while (dth > Math.PI) dth -= 2 * Math.PI;
      while (dth < -Math.PI) dth += 2 * Math.PI;
      curv[i] = dth / ((i1 - i0) * ds);
    }
    this.curv = smooth(curv, 4);

    // Repères : points de contrôle -> abscisse s.
    const nCtrl = ctrl.length;
    const ctrlS = (k) => cum[Math.round((k / (nCtrl - 1)) * M)];
    this.ctrlS = ctrlS;
    this.tunnels = (def.tunnels || []).map(([a, b]) => [ctrlS(a), ctrlS(b)]);
    this.finishS = ctrlS(def.finish);
    this.startS = 3.0;

    // Bornes pour la caméra « vue d'ensemble ».
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < N; i++) {
      minX = Math.min(minX, this.px[i]); maxX = Math.max(maxX, this.px[i]);
      minZ = Math.min(minZ, this.pz[i]); maxZ = Math.max(maxZ, this.pz[i]);
    }
    this.bounds = { minX, maxX, minZ, maxZ };

    // Sommets (cols) pour les drapeaux « Grand Prix de la Montagne ».
    this.summits = [];
    for (let i = 10; i < N - 10; i++) {
      if (this.py[i] > 1.5 && this.py[i] >= this.py[i - 1] && this.py[i] > this.py[i + 1]) {
        if (!this.summits.length || i * ds - this.summits[this.summits.length - 1] > 10) {
          this.summits.push(i * ds);
        }
      }
    }
  }

  inTunnel(s) {
    for (const [a, b] of this.tunnels) if (s >= a && s <= b) return true;
    return false;
  }

  /** Point de la ligne médiane à l'abscisse s (interpolé). */
  sample(s, out = {}) {
    const f = Math.min(this.N - 1.0001, Math.max(0, s / this.ds));
    const i = Math.floor(f), t = f - i;
    const lerp = (a) => a[i] + (a[i + 1] - a[i]) * t;
    out.x = lerp(this.px);
    out.z = lerp(this.pz);
    out.y = lerp(this.py);
    let tx = lerp(this.tx), tz = lerp(this.tz);
    const l = Math.hypot(tx, tz) || 1;
    out.tx = tx / l;
    out.tz = tz / l;
    out.nx = -out.tz;
    out.nz = out.tx;
    out.grad = lerp(this.grad);
    out.curv = lerp(this.curv);
    out.i = i;
    out.s = s;
    return out;
  }

  /**
   * Projette (x, z) sur la piste. `hint` = index d'échantillon précédent
   * (recherche locale) ou null (recherche globale).
   */
  project(x, z, hint, out) {
    const N = this.N, px = this.px, pz = this.pz;
    let lo = 0, hi = N - 2;
    if (hint != null) {
      lo = Math.max(0, hint - 12);
      hi = Math.min(N - 2, hint + 12);
    }
    let best = Infinity, bi = 0, bt = 0;
    for (let i = lo; i <= hi; i++) {
      const ax = px[i], az = pz[i];
      const ex = px[i + 1] - ax, ez = pz[i + 1] - az;
      const ll = ex * ex + ez * ez || 1e-9;
      let t = ((x - ax) * ex + (z - az) * ez) / ll;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + ex * t - x, qz = az + ez * t - z;
      const d2 = qx * qx + qz * qz;
      if (d2 < best) { best = d2; bi = i; bt = t; }
    }
    const i = bi, t = bt;
    const cx = px[i] + (px[i + 1] - px[i]) * t;
    const cz = pz[i] + (pz[i + 1] - pz[i]) * t;
    let tx = this.tx[i] + (this.tx[i + 1] - this.tx[i]) * t;
    let tz = this.tz[i] + (this.tz[i + 1] - this.tz[i]) * t;
    const l = Math.hypot(tx, tz) || 1;
    tx /= l; tz /= l;
    out.i = i;
    out.s = (i + t) * this.ds;
    out.tx = tx;
    out.tz = tz;
    out.nx = -tz;
    out.nz = tx;
    out.d = (x - cx) * out.nx + (z - cz) * out.nz;
    out.y = this.py[i] + (this.py[i + 1] - this.py[i]) * t;
    out.grad = this.grad[i] + (this.grad[i + 1] - this.grad[i]) * t;
    out.curv = this.curv[i] + (this.curv[i + 1] - this.curv[i]) * t;
    return out;
  }
}

function smooth(arr, radius) {
  const N = arr.length;
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let sum = 0, w = 0;
    for (let k = -radius; k <= radius; k++) {
      const j = Math.min(N - 1, Math.max(0, i + k));
      const wk = radius + 1 - Math.abs(k);
      sum += arr[j] * wk;
      w += wk;
    }
    out[i] = sum / w;
  }
  return out;
}
