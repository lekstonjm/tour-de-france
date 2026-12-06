import { DIM } from './Track.js';

// Paramètres physiques (réglés pour une bille qui roule sur du sable tassé).
export const PHYS = {
  g: 9.8,
  roll: 5 / 7, // facteur d'inertie d'une sphère pleine qui roule
  muK: 0.15, // frottement de roulement dans le sable
  drag: 0.1, // frottement visqueux
  maxShot: 16, // vitesse max d'une pichenette
  wallE: 0.35, // restitution sur les bourrelets
  tunnelE: 0.5,
  escapeV: 4.3, // vitesse normale à partir de laquelle la bille saute le bourrelet
  wallGrip: 15, // accélération centripète max que le bourrelet peut fournir
  ballE: 0.85, // restitution bille / bille
  stopV: 0.06,
  dt: 1 / 120,
};

export function makeBall(x, z) {
  return {
    x, z, vx: 0, vz: 0,
    y: 0, s: 0, d: 0, hint: null,
    moving: false,
    out: false,
    finished: false,
    fly: null, // trajectoire 3D lors d'une sortie de piste
    // orientation visuelle (roulement)
    rollX: 0, rollZ: 0,
  };
}

/** Met à jour s, d, y à partir de la position. */
export function locate(track, b, q) {
  track.project(b.x, b.z, b.hint, q);
  b.hint = q.i;
  b.s = q.s;
  b.d = q.d;
  b.y = q.y + DIM.ballRadius;
  return q;
}

/**
 * Avance une bille d'un pas. `ev` reçoit les événements
 * (wall: intensité d'impact, out: true, finish: true).
 */
export function stepBall(track, b, dt, q, ev) {
  if (b.out) {
    if (b.fly) {
      const f = b.fly;
      f.vy -= PHYS.g * dt;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      f.t += dt;
      if (f.y < 0.3) { f.y = 0.3; f.vy *= -0.3; f.vx *= 0.6; f.vz *= 0.6; }
    }
    return;
  }
  if (!b.moving) return;
  const g = PHYS.g;
  locate(track, b, q);

  // Pente le long de la piste.
  const slopeA = -g * PHYS.roll * q.grad;
  let ax = q.tx * slopeA, az = q.tz * slopeA;
  const v = Math.hypot(b.vx, b.vz);
  const fric = PHYS.muK * g;
  if (v > 1e-5) {
    const fr = fric + PHYS.drag * v;
    ax -= (b.vx / v) * fr;
    az -= (b.vz / v) * fr;
  }
  const ovx = b.vx, ovz = b.vz;
  b.vx += ax * dt;
  b.vz += az * dt;
  // Le frottement ne doit pas inverser le mouvement.
  if (b.vx * ovx + b.vz * ovz < 0 && Math.abs(slopeA) < fric) {
    b.vx = 0; b.vz = 0;
  }
  b.x += b.vx * dt;
  b.z += b.vz * dt;

  locate(track, b, q);
  const lim = DIM.halfWidth - DIM.ballRadius;
  const tunnel = track.inTunnel(q.s);

  // Bourrelets latéraux.
  if (Math.abs(q.d) > lim) {
    const sg = Math.sign(q.d);
    const nx = q.nx * sg, nz = q.nz * sg; // normale sortante
    const vn = b.vx * nx + b.vz * nz;
    // Effort centripète demandé si la bille longe le bourrelet extérieur d'un virage.
    let grip = 0;
    if (q.d * q.curv < 0 && Math.abs(q.curv) > 1e-3) {
      const vt = b.vx * q.tx + b.vz * q.tz;
      grip = (vt * vt) / (1 / Math.abs(q.curv) + Math.abs(q.d));
    }
    if (!tunnel && (vn > PHYS.escapeV || grip > PHYS.wallGrip)) {
      b.out = true;
      b.moving = false;
      const sp = Math.hypot(b.vx, b.vz);
      b.fly = { x: b.x, y: b.y, z: b.z, vx: b.vx * 0.8, vy: 2.2 + sp * 0.25, vz: b.vz * 0.8, t: 0 };
      ev.out = true;
      return;
    }
    // Repousse et rebond.
    const pen = Math.abs(q.d) - lim;
    b.x -= nx * pen;
    b.z -= nz * pen;
    if (vn > 0) {
      const e = tunnel ? PHYS.tunnelE : PHYS.wallE;
      b.vx -= (1 + e) * vn * nx;
      b.vz -= (1 + e) * vn * nz;
      b.vx *= 0.985; b.vz *= 0.985;
      if (vn > 0.6) ev.wall = Math.max(ev.wall || 0, vn);
    }
  }

  // Murs de sable aux deux extrémités.
  const r = DIM.ballRadius;
  if (q.s < r || q.s > track.length - r) {
    const back = q.s < r;
    const pen = back ? r - q.s : q.s - (track.length - r);
    const dir = back ? 1 : -1; // vers l'intérieur
    b.x += q.tx * pen * dir;
    b.z += q.tz * pen * dir;
    const vt = b.vx * q.tx + b.vz * q.tz;
    if (vt * dir < 0) {
      b.vx -= 1.4 * vt * q.tx;
      b.vz -= 1.4 * vt * q.tz;
      if (Math.abs(vt) > 0.6) ev.wall = Math.max(ev.wall || 0, Math.abs(vt));
    }
  }

  locate(track, b, q);
  if (!b.finished && b.s >= track.finishS) {
    b.finished = true;
    ev.finish = true;
  }

  // Roulement visuel.
  b.rollX += b.vx * dt / DIM.ballRadius;
  b.rollZ += b.vz * dt / DIM.ballRadius;

  // Arrêt.
  const nv = Math.hypot(b.vx, b.vz);
  const sl = Math.abs(-g * PHYS.roll * q.grad);
  if (nv < PHYS.stopV && sl < fric * 1.05) {
    b.vx = 0; b.vz = 0;
    b.moving = false;
  }
}

/** Collision élastique entre deux billes (en 2D, si à la même hauteur). */
export function collide(a, b) {
  if (a.out || b.out) return 0;
  const dx = b.x - a.x, dz = b.z - a.z;
  const R = DIM.ballRadius * 2;
  const d2 = dx * dx + dz * dz;
  if (d2 >= R * R || d2 < 1e-12) return 0;
  if (Math.abs(a.y - b.y) > DIM.ballRadius) return 0;
  const d = Math.sqrt(d2);
  const nx = dx / d, nz = dz / d;
  const pen = R - d;
  a.x -= nx * pen * 0.5; a.z -= nz * pen * 0.5;
  b.x += nx * pen * 0.5; b.z += nz * pen * 0.5;
  const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
  if (rv >= 0) return 0;
  const j = -(1 + PHYS.ballE) * rv * 0.5;
  a.vx -= j * nx; a.vz -= j * nz;
  b.vx += j * nx; b.vz += j * nz;
  a.moving = true;
  b.moving = true;
  return -rv;
}

/** Monde : toutes les billes d'une course. */
export class World {
  constructor(track, balls) {
    this.track = track;
    this.balls = balls;
    this.q = {};
  }

  step(dt, ev) {
    for (const b of this.balls) stepBall(this.track, b, dt, this.q, ev);
    const bs = this.balls;
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        if (!bs[i].moving && !bs[j].moving) continue;
        const hit = collide(bs[i], bs[j]);
        if (hit > 0.3) ev.clack = Math.max(ev.clack || 0, hit);
      }
    }
  }

  get busy() {
    return this.balls.some((b) => b.moving || (b.out && b.fly && b.fly.t < 1.3));
  }
}

/**
 * Simule un tir isolé (utilisé par l'IA). Renvoie l'état final.
 */
const _simBall = makeBall(0, 0);
const _q = {};
export function simulateShot(track, from, vx, vz, maxT = 14) {
  const b = _simBall;
  b.x = from.x; b.z = from.z; b.hint = from.hint;
  b.vx = vx; b.vz = vz;
  b.out = false; b.finished = from.finished; b.fly = null; b.moving = true;
  locate(track, b, _q);
  const ev = {};
  const dt = PHYS.dt;
  let t = 0;
  let minWall = Infinity;
  while (b.moving && t < maxT) {
    stepBall(track, b, dt, _q, ev);
    t += dt;
    const margin = DIM.halfWidth - DIM.ballRadius - Math.abs(b.d);
    if (margin < minWall) minWall = margin;
  }
  return { x: b.x, z: b.z, s: b.s, d: b.d, out: b.out, finished: b.finished, t, hint: b.hint, minWall };
}
