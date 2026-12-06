import * as THREE from 'three';
import { DIM } from '../game/Track.js';

// Maillots des billes.
export const JERSEYS = [
  { id: 'jaune', label: 'Maillot jaune', color: '#ffd21f', accent: '#1d1d1d' },
  { id: 'pois', label: 'Maillot à pois', color: '#ffffff', accent: '#e8112d', dots: true },
  { id: 'vert', label: 'Maillot vert', color: '#2ed47a', accent: '#ffffff' },
  { id: 'surf', label: 'Maillot surf', color: '#22c3e6', accent: '#ff5f8f' },
];

function marbleTexture(j, number) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = j.color;
  ctx.fillRect(0, 0, 512, 256);
  if (j.dots) {
    ctx.fillStyle = j.accent;
    for (let y = 12; y < 256; y += 30) for (let x = 10 + ((y / 30) % 2) * 15; x < 512; x += 30) {
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // bandes du maillot
    ctx.fillStyle = j.accent;
    ctx.fillRect(0, 40, 512, 14);
    ctx.fillRect(0, 202, 512, 14);
  }
  // bandeau central avec dossard
  for (const cx of [128, 384]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.roundRect(cx - 52, 88, 104, 80, 14); ctx.fill();
    ctx.strokeStyle = '#111'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.font = '900 64px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(number), cx, 131);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createMarble(jersey, number) {
  const mat = new THREE.MeshPhysicalMaterial({
    map: marbleTexture(jersey, number),
    roughness: 0.18,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(DIM.ballRadius, 32, 20), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Indicateur du joueur actif : flèche qui flotte et anneau au sol. */
export function createMarker() {
  const g = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.35, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  cone.rotation.x = Math.PI;
  cone.position.y = 0.95;
  g.add(cone);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.48, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -DIM.ballRadius + 0.02;
  ring.renderOrder = 5;
  g.add(ring);
  g.userData = { cone, ring };
  return g;
}

/** Flèche de visée posée au sol. */
export function createAimArrow() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.08, 0);
  shape.lineTo(0.08, 0);
  shape.lineTo(0.08, 0.78);
  shape.lineTo(0.22, 0.78);
  shape.lineTo(0, 1);
  shape.lineTo(-0.22, 0.78);
  shape.lineTo(-0.08, 0.78);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2); // pointe vers -z
  geo.rotateY(Math.PI); // pointe vers +z
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 10;
  mesh.visible = false;
  return mesh;
}

/** Ressort (mode flipper) : zigzag tiré derrière la bille, de longueur unitaire selon +z. */
export function createSpring() {
  const pts = [];
  const turns = 9;
  for (let i = 0; i <= turns * 2; i++) {
    const z = i / (turns * 2);
    const x = i === 0 || i === turns * 2 ? 0 : (i % 2 ? 0.16 : -0.16);
    pts.push(new THREE.Vector3(x, 0, z));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false }));
  line.renderOrder = 11;
  line.visible = false;
  return line;
}
