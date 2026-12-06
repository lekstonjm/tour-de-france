import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSandMaterial } from './sand.js';
import { groundY } from './environment.js';

const plastic = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25 });

const COLORS = { red: 0xff3b4a, blue: 0x1e88ff, yellow: 0xffd21f, green: 0x2ed47a, pink: 0xff5fa2, teal: 0x22d3c5, orange: 0xff8a1f };

function shadows(obj, cast = true) {
  obj.traverse((o) => {
    if (o.isMesh) { o.castShadow = cast; o.receiveShadow = true; }
  });
  return obj;
}

// ---------- Outils de plage ----------

function bucket(color) {
  const g = new THREE.Group();
  const pts = [];
  pts.push(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(1.25, 0));
  for (let i = 0; i <= 10; i++) {
    const y = (i / 10) * 2.9;
    const r = 1.25 + (i / 10) * 0.55 + (i % 3 === 0 ? 0.05 : 0);
    pts.push(new THREE.Vector2(r, y));
  }
  pts.push(new THREE.Vector2(1.98, 2.9));
  pts.push(new THREE.Vector2(1.98, 3.1));
  pts.push(new THREE.Vector2(1.86, 3.1));
  pts.push(new THREE.Vector2(1.7, 2.85));
  pts.push(new THREE.Vector2(1.18, 0.12));
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), plastic(color));
  g.add(body);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.07, 8, 40, Math.PI), plastic(COLORS.yellow));
  handle.position.y = 2.6;
  handle.rotation.z = 0.35;
  g.add(handle);
  // sable au fond du seau
  const sand = new THREE.Mesh(new THREE.CircleGeometry(1.62, 32), createSandMaterial());
  sand.rotation.x = -Math.PI / 2;
  sand.position.y = 2.2;
  g.add(sand);
  return shadows(g);
}

function shovel(color) {
  const g = new THREE.Group();
  const mat = plastic(color);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 5.2, 12), mat);
  handle.position.y = 2.6;
  g.add(handle);
  const grip = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.11, 8, 20), mat);
  grip.position.y = 5.5;
  g.add(grip);
  const shape = new THREE.Shape();
  shape.moveTo(-0.9, 0);
  shape.lineTo(0.9, 0);
  shape.quadraticCurveTo(1.0, -1.5, 0, -2.4);
  shape.quadraticCurveTo(-1.0, -1.5, -0.9, 0);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 16 }), mat);
  const bp = blade.geometry.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i);
    bp.setZ(i, bp.getZ(i) + x * x * 0.18); // lame incurvée
  }
  blade.geometry.computeVertexNormals();
  blade.position.y = 0.15;
  g.add(blade);
  return shadows(g);
}

function rake(color) {
  const g = new THREE.Group();
  const mat = plastic(color);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5.4, 12), mat);
  handle.position.y = 2.7;
  g.add(handle);
  const head = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 0.3), mat);
  g.add(head);
  for (let i = 0; i < 9; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.6), mat);
    tooth.position.set(-1.2 + i * 0.3, 0, 0.42);
    g.add(tooth);
  }
  return shadows(g);
}

function sandCastle(scale = 1) {
  const g = new THREE.Group();
  const mat = createSandMaterial({ color: 0xe9c58f, ripple: 0 });
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const y = (i / 12) * 2.6;
    pts.push(new THREE.Vector2(1.75 - (i / 12) * 0.5 + (i % 3 === 0 ? 0.06 : 0), y));
  }
  pts.push(new THREE.Vector2(0, 2.6));
  const tower = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), mat);
  g.add(tower);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), mat);
    c.position.set(Math.cos(a) * 1.05, 2.75, Math.sin(a) * 1.05);
    c.rotation.y = -a;
    g.add(c);
  }
  // petit drapeau
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  pole.position.y = 3.3;
  g.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.38), new THREE.MeshStandardMaterial({ color: COLORS.pink, side: THREE.DoubleSide }));
  flag.position.set(0.3, 3.8, 0);
  g.add(flag);
  g.scale.setScalar(scale);
  return shadows(g);
}

function beachBall() {
  const tex = stripesTexture(['#ff3b4a', '#ffffff', '#1e88ff', '#ffffff', '#ffd21f', '#ffffff'], true);
  const m = new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 20), new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.3, clearcoat: 0.8 }));
  m.position.y = 2.05;
  return shadows(m);
}

function stripesTexture(colors, vertical = false) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const n = colors.length;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[i];
    if (vertical) ctx.fillRect((i * 256) / n, 0, 256 / n + 1, 256);
    else ctx.fillRect(0, (i * 256) / n, 256, 256 / n + 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function umbrella() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 13, 10), new THREE.MeshStandardMaterial({ color: 0xf5f0e6, roughness: 0.5 }));
  pole.position.y = 6.5;
  g.add(pole);
  const n = 12;
  const tex = document.createElement('canvas');
  tex.width = 512; tex.height = 64;
  const ctx = tex.getContext('2d');
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : '#ff5f8f';
    ctx.fillRect((i * 512) / n, 0, 512 / n + 1, 64);
  }
  const t = new THREE.CanvasTexture(tex);
  t.colorSpace = THREE.SRGBColorSpace;
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(8, 2.6, n, 1, true), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 }));
  canopy.position.y = 12.4;
  g.add(canopy);
  return shadows(g);
}

function towel(colors) {
  const tex = stripesTexture(colors);
  const geo = new THREE.PlaneGeometry(7, 14, 10, 20);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, 0.05 + Math.sin(p.getX(i) * 1.3 + p.getZ(i) * 0.7) * 0.06);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  m.receiveShadow = true;
  return m;
}

function flipFlop(color) {
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, 0.55, 1.4, 0, Math.PI * 2);
  const sole = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: false }), plastic(color));
  sole.rotation.x = -Math.PI / 2;
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 6, 16, Math.PI), plastic(0xffffff));
  strap.rotation.x = -0.2;
  strap.position.set(0, 0.18, -0.3);
  const g = new THREE.Group();
  g.add(sole, strap);
  return shadows(g);
}

// ---------- Décor lointain ----------

function palmTree(height, lean, rng) {
  const g = new THREE.Group();
  const segs = 10;
  const trunkGeos = [];
  const bend = new THREE.Vector3(lean, 0, (rng() - 0.5) * lean);
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    pts.push(new THREE.Vector3(bend.x * t * t * height * 0.25, t * height, bend.z * t * t * height * 0.25));
  }
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = a.distanceTo(b);
    const r0 = 0.75 - (i / segs) * 0.35, r1 = 0.75 - ((i + 1) / segs) * 0.35;
    const cg = new THREE.CylinderGeometry(r1 * 1.05, r0, len * 1.02, 10);
    const dir = new THREE.Vector3().subVectors(b, a).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    cg.applyQuaternion(q);
    cg.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    trunkGeos.push(cg);
  }
  const trunk = new THREE.Mesh(mergeGeometries(trunkGeos), new THREE.MeshStandardMaterial({ color: 0x7a5638, roughness: 0.95 }));
  g.add(trunk);
  const top = pts[segs];
  const frondGeos = [];
  const nf = 9;
  for (let f = 0; f < nf; f++) {
    const L = height * (0.38 + rng() * 0.12);
    const W = L * 0.16;
    const n = 12;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const w = W * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - t * 0.3);
      const x = t * L;
      const y = Math.sin(t * Math.PI * 0.6) * L * 0.18 - t * t * L * 0.55;
      pos.push(x, y, -w, x, y + w * 0.35, 0, x, y, w);
      if (i < n) {
        const b = i * 3;
        idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b + 2, b + 4, b + 5);
      }
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    fg.setIndex(idx);
    fg.rotateZ((rng() - 0.3) * 0.4);
    fg.rotateY((f / nf) * Math.PI * 2 + rng() * 0.3);
    fg.translate(top.x, top.y, top.z);
    frondGeos.push(fg);
  }
  const fronds = mergeGeometries(frondGeos);
  fronds.computeVertexNormals();
  const leaves = new THREE.Mesh(fronds, new THREE.MeshStandardMaterial({ color: 0x2f7a45, roughness: 0.8, side: THREE.DoubleSide }));
  g.add(leaves);
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), new THREE.MeshStandardMaterial({ color: 0x5a3b1e }));
    const a = (i / 3) * Math.PI * 2;
    c.position.set(top.x + Math.cos(a) * 0.5, top.y - 0.5, top.z + Math.sin(a) * 0.5);
    g.add(c);
  }
  return shadows(g);
}

function lifeguardTower() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.7 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x5ec6e8, roughness: 0.6 });
  const red = new THREE.MeshStandardMaterial({ color: 0xff4d5e, roughness: 0.6 });
  for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 10, 8), white);
    leg.position.set(x, 5, z);
    g.add(leg);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(12, 0.6, 11), white);
  deck.position.y = 10;
  g.add(deck);
  const hut = new THREE.Mesh(new THREE.BoxGeometry(9, 6, 8), blue);
  hut.position.y = 13.3;
  g.add(hut);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(7.5, 2.4, 4), red);
  roof.position.y = 17.5;
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  const win = new THREE.Mesh(new THREE.BoxGeometry(6, 2.2, 0.2), new THREE.MeshStandardMaterial({ color: 0x223355, roughness: 0.2, metalness: 0.3 }));
  win.position.set(0, 14, -4.05);
  g.add(win);
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(3, 0.4, 16), white);
  ramp.position.set(0, 5, 12);
  ramp.rotation.x = 0.68;
  g.add(ramp);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.4), new THREE.MeshStandardMaterial({ map: textTexture('LIFEGUARD 26', '#ff4d5e', '#ffffff') }));
  sign.position.set(0, 11.2, -5.55);
  sign.rotation.y = Math.PI;
  g.add(sign);
  return shadows(g);
}

function textTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 100;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 100);
  ctx.fillStyle = fg;
  ctx.font = '900 64px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 54);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function surfboard(colors) {
  const geo = new THREE.SphereGeometry(1, 24, 16);
  geo.scale(2.2, 9, 0.35);
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: stripesTexture(colors, true), roughness: 0.25, clearcoat: 1 }));
  m.position.y = 6;
  return shadows(m);
}

// ---------- Placement ----------

function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function trackDistance(track, x, z) {
  let best = Infinity;
  for (let i = 0; i < track.N; i += 3) {
    const d = Math.hypot(track.px[i] - x, track.pz[i] - z);
    if (d < best) best = d;
  }
  return best;
}

export function buildProps(track) {
  const group = new THREE.Group();
  const rng = mulberry(track.def.id.length * 977 + 13);
  const placed = [];
  const free = (x, z, r) => trackDistance(track, x, z) > r + 4.5 && placed.every((p) => Math.hypot(p[0] - x, p[1] - z) > p[2] + r + 1);

  const put = (obj, x, z, r, rotY = rng() * Math.PI * 2) => {
    obj.position.x = x; obj.position.z = z;
    obj.position.y += groundY(x, z);
    obj.rotation.y = rotY;
    obj.userData.occluder = r + 0.6;
    group.add(obj);
    placed.push([x, z, r]);
    return obj;
  };
  // Cherche une place libre près d'un point souhaité.
  const near = (x, z, r, tries = 40) => {
    for (let k = 0; k < tries; k++) {
      const a = rng() * Math.PI * 2, d = k * 0.8;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (free(px, pz, r)) return [px, pz];
    }
    return null;
  };

  // Outils de plage géants (à l'échelle d'une bille).
  const toolSpots = [[-26, 14], [22, -10], [28, 18], [-40, -24], [-4, -8], [12, 40], [-56, 6], [58, -2]];
  const toolColors = [COLORS.red, COLORS.blue, COLORS.yellow, COLORS.green, COLORS.pink, COLORS.teal, COLORS.orange];
  let ci = 0;
  toolSpots.forEach(([x, z], k) => {
    const kind = k % 4;
    let p;
    if (kind === 0 && (p = near(x, z, 3.5))) {
      put(bucket(toolColors[ci++ % 7]), p[0], p[1], 2.2);
      const c = near(p[0] + 4, p[1], 2.2);
      if (c) put(sandCastle(0.9 + rng() * 0.3), c[0], c[1], 2.2);
    } else if (kind === 1 && (p = near(x, z, 3.5))) {
      // pelle plantée dans le sable, de biais
      const s = shovel(toolColors[ci++ % 7]);
      s.rotation.x = 0.35;
      s.position.y = -0.8;
      const wrap = new THREE.Group();
      wrap.add(s);
      put(wrap, p[0], p[1], 3);
    } else if (kind === 2 && (p = near(x, z, 3.5))) {
      // râteau couché
      const r = rake(toolColors[ci++ % 7]);
      r.rotation.x = Math.PI / 2;
      r.position.y = 0.68;
      const wrap = new THREE.Group();
      wrap.add(r);
      put(wrap, p[0], p[1], 3.2);
    } else if (kind === 3 && (p = near(x, z, 3))) {
      // seau renversé
      const b = bucket(toolColors[ci++ % 7]);
      b.rotation.z = Math.PI / 2 - 0.1;
      b.position.y = 1.8;
      const wrap = new THREE.Group();
      wrap.add(b);
      put(wrap, p[0], p[1], 3.2);
    }
  });
  let p;
  if ((p = near(-6, 46, 3))) put(beachBall(), p[0], p[1], 2.4);
  if ((p = near(30, -38, 3))) put(beachBall(), p[0], p[1], 2.4);
  for (let k = 0; k < 6; k++) {
    const c = near(-60 + rng() * 120, -36 + rng() * 80, 2.2, 20);
    if (c) put(sandCastle(0.7 + rng() * 0.5), c[0], c[1], 2);
  }

  // Parasol, serviettes et tongs : un coin « plage » côté terre.
  if ((p = near(-24, 46, 8, 60))) {
    put(umbrella(), p[0], p[1], 3);
    const t1 = towel(['#ff5f8f', '#ffd166', '#22d3c5', '#ffffff']);
    put(t1, p[0] + 6, p[1] + 2, 1, 0.3);
    const t2 = towel(['#7a5cff', '#ffffff', '#ff8a1f']);
    put(t2, p[0] - 7, p[1] + 3, 1, -0.4);
    put(flipFlop(COLORS.pink), p[0] + 10.5, p[1] - 3, 0.5, 0.4);
    put(flipFlop(COLORS.pink), p[0] + 11.8, p[1] - 2.6, 0.5, 0.2);
  }

  // Palmiers en arrière-plage et sur les côtés.
  const palmSpots = [];
  for (let k = 0; k < 16; k++) palmSpots.push([-140 + k * 18 + rng() * 8, 72 + rng() * 40]);
  for (let k = 0; k < 5; k++) palmSpots.push([-95 - rng() * 30, -20 + k * 18]);
  for (let k = 0; k < 5; k++) palmSpots.push([95 + rng() * 30, -20 + k * 18]);
  for (const [x, z] of palmSpots) {
    const tree = palmTree(18 + rng() * 14, 0.6 + rng() * 0.9, rng);
    tree.position.set(x, groundY(x, z) - 0.3, z);
    tree.rotation.y = rng() * Math.PI * 2;
    group.add(tree);
  }

  // Poste de secours et planches de surf.
  const tower = lifeguardTower();
  tower.position.set(-105, groundY(-105, -28), -28);
  tower.rotation.y = 0.35;
  group.add(tower);
  const boards = [['#ff5f8f', '#ffffff', '#ff5f8f'], ['#22d3c5', '#ffd166', '#22d3c5'], ['#ffffff', '#1e88ff', '#ffffff']];
  boards.forEach((c, k) => {
    const b = surfboard(c);
    b.position.set(-86 + k * 5, groundY(-86, -40) + 6, -40 - k * 1.5);
    b.rotation.set(0.1 - k * 0.05, k * 0.5, 0.15 * (k - 1));
    b.position.y -= 1;
    group.add(b);
  });

  // Coquillages et galets éparpillés autour de la piste.
  const shellGeo = new THREE.SphereGeometry(0.16, 7, 5);
  shellGeo.scale(1.3, 0.45, 1);
  const shells = new THREE.InstancedMesh(shellGeo, new THREE.MeshStandardMaterial({ roughness: 0.5 }), 260);
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  const palette = [0xfff5ee, 0xffd1dc, 0xffe7c2, 0xb8b0a8, 0x8fd9d0, 0xffffff];
  let n = 0;
  for (let k = 0; k < 1200 && n < 260; k++) {
    const x = -70 + rng() * 140, z = -44 + rng() * 100;
    const d = trackDistance(track, x, z);
    if (d < 3.2 || d > 14) continue;
    const s = 0.6 + rng() * 1.2;
    m4.compose(new THREE.Vector3(x, groundY(x, z) + 0.03, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rng() * 0.3, rng() * 6.28, 0)), new THREE.Vector3(s, s, s));
    shells.setMatrixAt(n, m4);
    shells.setColorAt(n, col.set(palette[n % palette.length]));
    n++;
  }
  shells.count = n;
  shells.receiveShadow = true;
  group.add(shells);

  return group;
}
