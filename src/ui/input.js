import * as THREE from 'three';

/**
 * Geste « pichenette » : un doigt glisse dans la direction du tir.
 *  - mode 'flick' : la puissance dépend de la vitesse du geste au relâchement ;
 *  - mode 'drag'  : la puissance dépend de la longueur du glissé (plus précis) ;
 *  - mode 'spring' : flipper — on tire un ressort invisible vers l'arrière,
 *    la bille part à l'opposé, la puissance dépend de la tension.
 * Deux doigts : pincer pour zoomer, tourner pour pivoter la caméra.
 */
export class FlickInput {
  constructor(el, camera, opts) {
    this.el = el;
    this.camera = camera;
    this.opts = opts; // { canAim(), ballPos(), onAim(dir, power), onShoot(dir, power), onCancel(), onZoom(f), onRotate(a), mode }
    this.pointers = new Map();
    this.gesture = null;
    this.pinch = null;
    this.ray = new THREE.Raycaster();
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.cancel(e));
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.opts.onZoom(e.deltaY > 0 ? 1.1 : 0.9);
    }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get mode() {
    return this.opts.mode();
  }

  down(e) {
    this.el.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      // passage en pincement : on annule le tir en cours
      if (this.gesture) { this.gesture = null; this.opts.onCancel(); }
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x) };
      return;
    }
    if (this.pointers.size > 2) return;
    if (e.button === 2) {
      this.orbit = { x: e.clientX };
      return;
    }
    if (!this.opts.canAim()) return;
    const t = e.timeStamp || performance.now();
    this.gesture = { start: { x: e.clientX, y: e.clientY, t }, samples: [{ x: e.clientX, y: e.clientY, t }] };
  }

  move(e) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      if (d > 10) this.opts.onZoom(this.pinch.d / d);
      let da = ang - this.pinch.a;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      this.opts.onRotate(-da);
      this.pinch = { d, a: ang };
      return;
    }
    if (this.orbit) {
      this.opts.onRotate((e.clientX - this.orbit.x) * 0.008);
      this.orbit.x = e.clientX;
      return;
    }
    if (!this.gesture) return;
    const t = e.timeStamp || performance.now();
    const g = this.gesture;
    g.samples.push({ x: e.clientX, y: e.clientY, t });
    while (g.samples.length > 2 && t - g.samples[0].t > 160) g.samples.shift();
    const r = this.evaluate(e.clientX, e.clientY, t);
    if (r) this.opts.onAim(r.dir, r.power, r.screen);
  }

  up(e) {
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size < 2) this.pinch = null;
      return;
    }
    if (this.orbit) { this.orbit = null; return; }
    if (!this.gesture) return;
    const t = e.timeStamp || performance.now();
    const r = this.evaluate(e.clientX, e.clientY, t, true);
    this.gesture = null;
    if (!r || r.power < 0.025) { this.opts.onCancel(); return; }
    this.opts.onShoot(r.dir, r.power);
  }

  cancel(e) {
    this.pointers.delete(e.pointerId);
    this.pinch = null;
    this.orbit = null;
    if (this.gesture) { this.gesture = null; this.opts.onCancel(); }
  }

  /** Point écran -> plan horizontal à la hauteur de la bille. */
  toGround(x, y, h) {
    const rect = this.el.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -h);
    const p = new THREE.Vector3();
    return this.ray.ray.intersectPlane(plane, p) ? p : null;
  }

  evaluate(x, y, t, final = false) {
    const g = this.gesture;
    const s = g.start;
    const dxs = x - s.x, dys = y - s.y;
    const len = Math.hypot(dxs, dys);
    const H = this.el.clientHeight || window.innerHeight;
    if (len < 12) return null;
    // Direction monde.
    const ball = this.opts.ballPos();
    let dir = null;
    const a = this.toGround(s.x, s.y, ball.y), b = this.toGround(x, y, ball.y);
    if (a && b && a.distanceTo(b) > 1e-3 && a.distanceTo(this.camera.position) < 120 && b.distanceTo(this.camera.position) < 120) {
      dir = new THREE.Vector2(b.x - a.x, b.z - a.z).normalize();
    } else {
      const fwd = new THREE.Vector3();
      this.camera.getWorldDirection(fwd);
      const f = new THREE.Vector2(fwd.x, fwd.z).normalize();
      const r = new THREE.Vector2(-f.y, f.x);
      dir = new THREE.Vector2(r.x * dxs - f.x * dys, r.y * dxs - f.y * dys).normalize();
    }
    let power;
    if (this.mode === 'spring') {
      dir.negate(); // on tire vers l'arrière : la bille part dans l'autre sens
      power = Math.min(1, (len - 12) / (H * 0.3));
    } else if (this.mode === 'drag') {
      power = Math.min(1, len / (H * 0.32));
    } else {
      // vitesse sur les ~100 dernières ms (en hauteurs d'écran par seconde)
      const sm = g.samples;
      let i0 = 0;
      while (i0 < sm.length - 2 && t - sm[i0].t > 110) i0++;
      const p0 = sm[i0];
      const dt = Math.max(16, t - p0.t) / 1000;
      const v = Math.hypot(x - p0.x, y - p0.y) / H / dt;
      power = Math.min(1, Math.pow(Math.max(0, v - 0.1) / 2.6, 0.9));
      if (final && t - sm[sm.length - 1].t > 140) power = 0; // doigt arrêté avant de relâcher
    }
    return { dir, power, screen: { x0: s.x, y0: s.y, x, y } };
  }
}
