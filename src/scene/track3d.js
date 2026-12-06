import * as THREE from 'three';
import { DIM } from '../game/Track.js';
import { createSandMaterial } from './sand.js';

/** Profil transversal (de gauche à droite) : [d, y, tassé]. */
function crossProfile(yc) {
  const hw = DIM.halfWidth, H = DIM.bermHeight;
  const top = yc + H;
  const foot = top * 1.25 + 0.7;
  const right = [
    [0, yc, 1],
    [hw * 0.5, yc, 1],
    [hw - 0.03, yc, 1],
    [hw + 0.06, yc + H * 0.25, 0.6],
    [hw + 0.17, yc + H * 0.68, 0.25],
    [hw + 0.32, top + 0.02, 0],
    [hw + 0.52, top, 0],
    [hw + 0.52 + foot * 0.33, top * (1 - Math.pow(0.33, 1.7)), 0],
    [hw + 0.52 + foot * 0.68, top * (1 - Math.pow(0.68, 1.7)), 0],
    [hw + 0.52 + foot, -0.12, 0],
  ];
  const left = right.slice(1).reverse().map(([d, y, p]) => [-d, y, p]);
  return left.concat(right);
}

function sweep(track, s0, s1, profileFn, closed = false) {
  const ds = track.ds;
  const i0 = Math.max(0, Math.floor(s0 / ds));
  const i1 = Math.min(track.N - 1, Math.ceil(s1 / ds));
  const rings = [];
  for (let i = i0; i <= i1; i++) rings.push(i);
  const prof0 = profileFn(track.py[i0]);
  const P = prof0.length;
  const pos = new Float32Array(rings.length * P * 3);
  const packed = new Float32Array(rings.length * P);
  let k = 0;
  for (const i of rings) {
    const x = track.px[i], z = track.pz[i], nx = -track.tz[i], nz = track.tx[i];
    const prof = profileFn(track.py[i]);
    for (let j = 0; j < P; j++) {
      const [d, y, p] = prof[j];
      pos[k * 3] = x + nx * d;
      pos[k * 3 + 1] = y;
      pos[k * 3 + 2] = z + nz * d;
      packed[k] = p ?? 0;
      k++;
    }
  }
  const idx = [];
  const segs = closed ? P : P - 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let j = 0; j < segs; j++) {
      const j2 = (j + 1) % P;
      const a = r * P + j, b = r * P + j2, c = (r + 1) * P + j, d = (r + 1) * P + j2;
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPacked', new THREE.BufferAttribute(packed, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return { geo, rings, P };
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function lineMesh(track, s, tex, width = 0.32) {
  const q = track.sample(s);
  const hw = DIM.halfWidth + 0.05;
  const y = q.y + 0.012;
  const geo = new THREE.BufferGeometry();
  const p = (d, a) => [q.x + q.nx * d + q.tx * a, y, q.z + q.nz * d + q.tz * a];
  const v = [...p(-hw, -width / 2), ...p(hw, -width / 2), ...p(-hw, width / 2), ...p(hw, width / 2)];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  geo.setIndex([0, 2, 1, 1, 2, 3]);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.receiveShadow = true;
  return m;
}

function bannerArch(track, s, text, colors) {
  const q = track.sample(s);
  const g = new THREE.Group();
  const span = DIM.halfWidth + 0.75;
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const poleGeo = new THREE.CylinderGeometry(0.07, 0.07, 5.2, 10);
  for (const sg of [-1, 1]) {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(sg * span, 2.6, 0);
    pole.castShadow = true;
    g.add(pole);
  }
  const tex = canvasTexture(1024, 160, (ctx, w, h) => {
    const grd = ctx.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, colors[0]);
    grd.addColorStop(1, colors[1]);
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    // damier sur les bords
    const cs = 20;
    for (let y = 0; y < h; y += cs) for (let x = 0; x < 80; x += cs) {
      ctx.fillStyle = ((x + y) / cs) % 2 ? '#111' : '#fff';
      ctx.fillRect(x, y, cs, cs);
      ctx.fillRect(w - 80 + x, y, cs, cs);
    }
    ctx.fillStyle = '#fff';
    ctx.font = '900 96px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowOffsetY = 5;
    ctx.fillText(text, w / 2, h / 2 + 4);
  });
  const side = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  const banner = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.2, 0.5, 0.05), [side, side, side, side, face, face]);
  banner.position.y = 4.95;
  banner.castShadow = true;
  g.add(banner);
  g.position.set(q.x, q.y, q.z);
  g.rotation.y = Math.atan2(q.tx, q.tz);
  return g;
}

function komFlag(track, s) {
  const q = track.sample(s);
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.6, 8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  pole.position.y = 0.8;
  pole.castShadow = true;
  g.add(pole);
  const tex = canvasTexture(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e8112d';
    for (let y = 16; y < h; y += 36) for (let x = 16 + ((y / 36) % 2) * 18; x < w; x += 36) {
      ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
    }
  });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.56, 8, 1), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide }));
  const fp = flag.geometry.attributes.position;
  for (let i = 0; i < fp.count; i++) fp.setZ(i, Math.sin(fp.getX(i) * 5) * 0.06);
  flag.position.set(0.45, 1.3, 0);
  flag.castShadow = true;
  g.add(flag);
  const d = DIM.halfWidth + 0.45;
  g.position.set(q.x + q.nx * d, q.y + DIM.bermHeight, q.z + q.nz * d);
  g.rotation.y = Math.atan2(q.tx, q.tz) + Math.PI / 2;
  return g;
}

/** Tunnel de sable : arche balayée le long de la piste, avec portails décorés. */
function tunnelMesh(track, s0, s1, mat) {
  const hw = DIM.halfWidth;
  const ri = hw + 0.33, ro = hw + 0.95;
  const n = 14;
  const prof = (yc) => {
    const base = yc + DIM.bermHeight * 0.85;
    const out = [];
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI;
      out.push([Math.cos(a) * ro, base - 0.15 + Math.sin(a) * ro * 0.92, 0]);
    }
    for (let k = n; k >= 0; k--) {
      const a = (k / n) * Math.PI;
      out.push([Math.cos(a) * ri, base + Math.sin(a) * ri * 0.88, 0]);
    }
    return out;
  };
  const { geo, rings, P } = sweep(track, s0 - 0.4, s1 + 0.4, prof, true);
  // Bouchons aux deux portails (couronne entre l'arc extérieur et l'arc intérieur).
  const idx = Array.from(geo.index.array);
  const last = (rings.length - 1) * P;
  for (let k = 0; k < n; k++) {
    const o1 = k, o2 = k + 1, i1 = 2 * n + 1 - k, i2 = 2 * n - k;
    idx.push(o1, i1, o2, o2, i1, i2);
    idx.push(last + o1, last + o2, last + i1, last + o2, last + i2, last + i1);
  }
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  // Coquillages autour des portails.
  const group = new THREE.Group();
  group.add(mesh);
  const shellGeo = new THREE.SphereGeometry(0.1, 8, 6);
  shellGeo.scale(1, 0.6, 1.3);
  const colors = [0xffe4ec, 0xffffff, 0xffb3c6, 0xfff0d0, 0x9be7e0];
  for (const s of [s0 - 0.4, s1 + 0.4]) {
    const q = track.sample(s);
    const base = q.y + DIM.bermHeight * 0.85;
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12) * Math.PI;
      const r = (ri + ro) / 2;
      const m = new THREE.Mesh(shellGeo, new THREE.MeshStandardMaterial({ color: colors[k % colors.length], roughness: 0.4 }));
      const d = Math.cos(a) * r;
      m.position.set(q.x + q.nx * d, base + Math.sin(a) * r * 0.9, q.z + q.nz * d);
      m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      group.add(m);
    }
  }
  return { group, mesh };
}

export function buildTrack3D(track) {
  const group = new THREE.Group();
  const sandMat = createSandMaterial({ packedAttr: true, color: 0xf6e0b8 });
  const { geo } = sweep(track, 0, track.length, crossProfile);
  const channel = new THREE.Mesh(geo, sandMat);
  channel.receiveShadow = true;
  channel.castShadow = true;
  group.add(channel);

  // Murs de sable aux extrémités.
  for (const s of [0, track.length]) {
    const q = track.sample(s);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(DIM.halfWidth + 0.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), sandMat);
    dome.scale.y = 0.55;
    const sg = s === 0 ? -1 : 1;
    dome.position.set(q.x + q.tx * sg * 0.9, q.y - 0.05, q.z + q.tz * sg * 0.9);
    dome.receiveShadow = true;
    group.add(dome);
  }

  // Tunnels.
  const tunnels = [];
  for (const [a, b] of track.tunnels) {
    const mat = createSandMaterial({ color: 0xe9c892 });
    mat.transparent = true;
    mat.side = THREE.DoubleSide;
    const t = tunnelMesh(track, a, b, mat);
    t.s0 = a; t.s1 = b; t.mat = mat;
    tunnels.push(t);
    group.add(t.group);
  }

  // Ligne de départ et d'arrivée.
  const startTex = canvasTexture(256, 32, (ctx, w, h) => {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  });
  group.add(lineMesh(track, track.startS, startTex, 0.12));
  const finishTex = canvasTexture(256, 32, (ctx, w, h) => {
    const cs = 16;
    for (let y = 0; y < h; y += cs) for (let x = 0; x < w; x += cs) {
      ctx.fillStyle = ((x + y) / cs) % 2 ? '#111' : '#fff';
      ctx.fillRect(x, y, cs, cs);
    }
  });
  finishTex.magFilter = THREE.NearestFilter;
  group.add(lineMesh(track, track.finishS, finishTex, 0.36));
  group.add(bannerArch(track, track.startS, 'DÉPART', ['#ff5f8f', '#ff9a4a']));
  group.add(bannerArch(track, track.finishS, 'ARRIVÉE', ['#1fb5d6', '#7a5cff']));
  for (const s of track.summits) group.add(komFlag(track, s));

  return {
    group,
    tunnels,
    update(focusS) {
      for (const t of tunnels) {
        const near = focusS > t.s0 - 3 && focusS < t.s1 + 2;
        const target = near ? 0.22 : 1;
        t.mat.opacity += (target - t.mat.opacity) * 0.12;
        t.mat.depthWrite = t.mat.opacity > 0.95;
        t.mesh.castShadow = true;
      }
    },
  };
}
