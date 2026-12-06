import { PHYS, simulateShot } from './physics.js';

// Niveaux d'IA : nombre d'essais simulés, dispersion à l'exécution, prudence.
export const AI_LEVELS = {
  easy: { label: 'IA Débutant', samples: 40, angleNoise: 0.13, powerNoise: 0.2, robust: 0, caution: 0.6 },
  medium: { label: 'IA Confirmé', samples: 110, angleNoise: 0.06, powerNoise: 0.09, robust: 3, caution: 0.85 },
  hard: { label: 'IA Champion', samples: 220, angleNoise: 0.022, powerNoise: 0.035, robust: 6, caution: 1 },
};

function gauss(rng) {
  const u = 1 - rng(), v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function score(track, ball, res) {
  if (res.out) return ball.s - 6; // une sortie fait perdre le tour
  let sc = res.s;
  if (res.finished) sc += 1000 - res.t; // franchir la ligne est prioritaire
  // Éviter de finir collé au bourrelet ou dans une pente.
  sc -= Math.max(0, 0.25 - res.minWall) * 2;
  return sc;
}

/**
 * Choisit un tir pour l'IA : renvoie { vx, vz } (vitesse initiale).
 */
export function planShot(track, ball, levelKey, rng = Math.random) {
  const L = AI_LEVELS[levelKey] || AI_LEVELS.medium;
  const q = track.sample(ball.s);
  const baseAngle = Math.atan2(q.tz, q.tx);
  // Direction vers un point plus loin sur la piste (couper les virages).
  const candidates = [];
  const maxV = PHYS.maxShot * L.caution;
  for (let k = 0; k < L.samples; k++) {
    const look = 2 + rng() * 16;
    const p = track.sample(Math.min(track.length - 0.5, ball.s + look));
    const lat = (rng() - 0.5) * 1.6;
    const tx = p.x + p.nx * lat - ball.x;
    const tz = p.z + p.nz * lat - ball.z;
    let ang = Math.atan2(tz, tx);
    if (k % 4 === 0) ang = baseAngle + (rng() - 0.5) * 0.5;
    const sp = 2 + rng() * (maxV - 2);
    candidates.push({ ang, sp });
  }
  const evalShot = (c) => {
    const res = simulateShot(track, ball, Math.cos(c.ang) * c.sp, Math.sin(c.ang) * c.sp);
    return score(track, ball, res);
  };
  for (const c of candidates) c.score = evalShot(c);
  candidates.sort((a, b) => b.score - a.score);

  // Raffinement local autour des meilleurs tirs.
  const top = candidates.slice(0, 6);
  for (const c of top) {
    for (let k = 0; k < 6; k++) {
      const n = { ang: c.ang + gauss(rng) * 0.04, sp: Math.min(PHYS.maxShot, Math.max(1.5, c.sp * (1 + gauss(rng) * 0.06))) };
      n.score = evalShot(n);
      candidates.push(n);
    }
  }
  candidates.sort((a, b) => b.score - a.score);

  // Robustesse : moyenne sur des tirs bruités (les meilleures IA évitent les tirs risqués).
  let pick = candidates[0];
  if (L.robust > 0) {
    let bestR = -Infinity;
    for (const c of candidates.slice(0, 10)) {
      let sum = c.score;
      for (let k = 0; k < L.robust; k++) {
        sum += evalShot({ ang: c.ang + gauss(rng) * L.angleNoise, sp: c.sp * (1 + gauss(rng) * L.powerNoise) });
      }
      const avg = sum / (L.robust + 1);
      if (avg > bestR) { bestR = avg; pick = c; }
    }
  }

  // Exécution imparfaite.
  const ang = pick.ang + gauss(rng) * L.angleNoise;
  const sp = Math.min(PHYS.maxShot, Math.max(1, pick.sp * (1 + gauss(rng) * L.powerNoise)));
  return { vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp };
}
