import { World, makeBall, locate, PHYS } from './physics.js';
import { planShot } from './ai.js';

/**
 * Déroulement d'une course : tours de jeu, tirs, sorties de piste,
 * arrivée et classement. Indépendant du rendu (événements via `on`).
 *
 * players : [{ name, type: 'human' | 'easy' | 'medium' | 'hard', jersey }]
 * rules   : { extraPenalty: bool } — une sortie fait en plus sauter le tour suivant.
 */
export class Game {
  constructor(track, players, rules = {}) {
    this.track = track;
    this.rules = rules;
    this.listeners = {};
    const grid = [[-0.48, 2.4], [0.48, 2.4], [-0.48, 1.4], [0.48, 1.4]];
    this.players = players.map((p, i) => {
      const [d, s] = grid[i % 4];
      const q = track.sample(s);
      const ball = makeBall(q.x + q.nx * d, q.z + q.nz * d);
      locate(track, ball, {});
      return { ...p, index: i, ball, skip: 0, shots: 0, outs: 0, place: 0 };
    });
    this.world = new World(track, this.players.map((p) => p.ball));
    this.current = -1;
    this.phase = 'idle';
    this.acc = 0;
    this.finishOrder = [];
    this.turnCount = 0;
    this.ended = false;
  }

  on(name, fn) {
    (this.listeners[name] ||= []).push(fn);
  }

  emit(name, ...args) {
    for (const fn of this.listeners[name] || []) fn(...args);
  }

  get player() {
    return this.players[this.current];
  }

  get racing() {
    return this.players.filter((p) => !p.ball.finished);
  }

  start() {
    this.nextTurn();
  }

  nextTurn() {
    if (this.ended) return;
    const racing = this.racing;
    if (racing.length === 0 || (racing.length === 1 && this.players.length > 1 && this.finishOrder.length > 0 && this.continueAfterWin)) {
      return this.end();
    }
    // Joueur suivant encore en course.
    for (let k = 0; k < this.players.length; k++) {
      this.current = (this.current + 1) % this.players.length;
      if (!this.player.ball.finished) break;
    }
    const p = this.player;
    if (p.skip > 0) {
      p.skip--;
      this.phase = 'skip';
      this.emit('skip', p);
      return;
    }
    this.turnCount++;
    this.phase = p.type === 'human' ? 'aim' : 'ai';
    this.emit('turn', p);
  }

  /** Calcule le tir d'une IA (synchrone, ~20-100 ms). */
  computeAiShot() {
    const p = this.player;
    return planShot(this.track, p.ball, p.type);
  }

  /** Lance la bille du joueur courant avec la vitesse (vx, vz). */
  shoot(vx, vz) {
    if (this.phase !== 'aim' && this.phase !== 'ai') return;
    const sp = Math.hypot(vx, vz);
    if (sp > PHYS.maxShot) { vx *= PHYS.maxShot / sp; vz *= PHYS.maxShot / sp; }
    this.snapshot = this.players.map((p) => ({ x: p.ball.x, z: p.ball.z, hint: p.ball.hint }));
    const b = this.player.ball;
    b.vx = vx; b.vz = vz; b.moving = true;
    this.player.shots++;
    this.phase = 'rolling';
    this.acc = 0;
    this.rollTime = 0;
    this.emit('shot', this.player, Math.hypot(vx, vz) / PHYS.maxShot);
  }

  update(dt, speed = 1) {
    if (this.phase !== 'rolling') return;
    this.acc += Math.min(dt, 0.05) * speed;
    this.rollTime += dt;
    const ev = {};
    let steps = 0;
    while (this.acc >= PHYS.dt && steps < 40) {
      this.world.step(PHYS.dt, ev);
      this.acc -= PHYS.dt;
      steps++;
      if (ev.out && !this._outEmitted) {
        this._outEmitted = true;
      }
    }
    if (ev.clack) this.emit('clack', ev.clack);
    if (ev.wall) this.emit('wall', ev.wall);
    if (ev.out) this.emit('out-flight');
    if (ev.finish) {
      for (const p of this.players) {
        if (p.ball.finished && !p.place) {
          this.finishOrder.push(p);
          p.place = this.finishOrder.length;
          this.emit('finish', p, p.place);
        }
      }
    }
    // Sécurité : arrêt forcé après 25 s.
    if (this.rollTime > 25) for (const b of this.world.balls) { b.moving = false; b.vx = b.vz = 0; }
    if (!this.world.busy) this.resolve();
  }

  resolve() {
    this._outEmitted = false;
    const shooter = this.player;
    const outs = [];
    this.players.forEach((p, i) => {
      const b = p.ball;
      if (b.out) {
        const snap = this.snapshot[i];
        b.out = false; b.fly = null; b.moving = false;
        b.vx = b.vz = 0;
        b.x = snap.x; b.z = snap.z; b.hint = snap.hint;
        locate(this.track, b, {});
        outs.push(p);
        if (p === shooter) {
          p.outs++;
          if (this.rules.extraPenalty) p.skip++;
        }
      }
    });
    this.phase = 'resolved';
    this.emit('resolved', { shooter, outs });
  }

  /** Classement : arrivés dans l'ordre, puis par distance parcourue. */
  standings() {
    const arrived = [...this.finishOrder];
    const rest = this.players.filter((p) => !p.ball.finished).sort((a, b) => b.ball.s - a.ball.s);
    return arrived.concat(rest);
  }

  end() {
    this.ended = true;
    this.phase = 'over';
    this.emit('over', this.standings());
  }
}
