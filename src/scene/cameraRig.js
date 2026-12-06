import * as THREE from 'three';

/** Caméra de poursuite derrière la bille, ou vue d'ensemble du circuit. */
export class CameraRig {
  constructor(camera, track) {
    this.camera = camera;
    this.track = track;
    this.mode = 'follow';
    this.yaw = 0;
    this.zoom = 1;
    this.focus = null; // { x, y, z, s }
    this.pos = new THREE.Vector3(0, 30, 40);
    this.look = new THREE.Vector3();
    this.heading = 0;
    this._initialized = false;
  }

  setFocus(f) {
    this.focus = f;
  }

  rotate(delta) {
    this.yaw += delta;
  }

  zoomBy(f) {
    this.zoom = Math.min(2.6, Math.max(0.45, this.zoom * f));
  }

  toggleOverview() {
    this.mode = this.mode === 'overview' ? 'follow' : 'overview';
  }

  resetView() {
    this.yaw = 0;
    this.mode = 'follow';
  }

  update(dt) {
    const cam = this.camera;
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();
    if (this.mode === 'overview' || !this.focus) {
      const b = this.track.bounds;
      const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
      const ex = (b.maxX - b.minX) / 2 + 8, ez = (b.maxZ - b.minZ) / 2 + 8;
      const vfov = (cam.fov * Math.PI) / 180;
      const hfov = 2 * Math.atan(Math.tan(vfov / 2) * cam.aspect);
      const h = Math.max(ex / Math.tan(hfov / 2), ez / Math.tan(vfov / 2)) * 0.95;
      desiredPos.set(cx, h, cz + h * 0.42);
      desiredLook.set(cx, 0, cz + 2);
    } else {
      const f = this.focus;
      const ahead = this.track.sample(Math.min(this.track.length, f.s + 5));
      let dx = ahead.x - f.x, dz = ahead.z - f.z;
      if (Math.hypot(dx, dz) < 1) { const q = this.track.sample(f.s); dx = q.tx; dz = q.tz; }
      let target = Math.atan2(dz, dx) + this.yaw;
      if (!this._initialized) this.heading = target;
      let diff = target - this.heading;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      this.heading += diff * (1 - Math.exp(-dt * 3));
      const ux = Math.cos(this.heading), uz = Math.sin(this.heading);
      const portrait = cam.aspect < 1;
      const dist = (portrait ? 8.6 : 6.2) * this.zoom, height = dist * (portrait ? 0.8 : 0.68);
      desiredPos.set(f.x - ux * dist, f.y + height, f.z - uz * dist);
      desiredLook.set(f.x + ux * 3.5, f.y, f.z + uz * 3.5);
    }
    const k = this._initialized ? 1 - Math.exp(-dt * 4.5) : 1;
    this.pos.lerp(desiredPos, k);
    this.look.lerp(desiredLook, k);
    this._initialized = true;
    cam.position.copy(this.pos);
    cam.lookAt(this.look);
  }

  snap() {
    this._initialized = false;
  }
}
