import * as THREE from 'three';
import { NOISE_GLSL, createSandMaterial } from './sand.js';

export const SHORE_START = -46; // début de la pente vers la mer
export const SEA_LEVEL = -0.55;
export const SUN_DIR = new THREE.Vector3(0.28, 0.075, -1).normalize();

/** Hauteur de la plage (hors circuit). */
export function groundY(x, z) {
  let y = 0;
  if (z < SHORE_START) y = -(SHORE_START - z) * 0.065;
  // dunes douces à l'arrière-plage, loin du circuit
  const back = smooth01((z - 55) / 30) + smooth01((Math.abs(x) - 70) / 30);
  if (back > 0) {
    y += Math.min(1, back) * (2.5 + 2.2 * Math.sin(x * 0.05) * Math.cos(z * 0.06) + 1.5 * Math.sin(x * 0.11 + z * 0.07));
  }
  return y;
}
function smooth01(t) {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}

const SKY_GLSL = /* glsl */ `
uniform vec3 uSunDir;
vec3 skyColor(vec3 d) {
  float h = d.y;
  vec3 horizon = vec3(1.0, 0.56, 0.26);
  vec3 low = vec3(1.0, 0.43, 0.42);
  vec3 mid = vec3(0.62, 0.33, 0.6);
  vec3 top = vec3(0.13, 0.14, 0.4);
  vec3 col = mix(horizon, low, smoothstep(0.0, 0.07, h));
  col = mix(col, mid, smoothstep(0.07, 0.28, h));
  col = mix(col, top, smoothstep(0.28, 0.95, h));
  col = mix(col, horizon * 0.85, smoothstep(0.0, -0.08, h));
  float sd = max(dot(d, uSunDir), 0.0);
  col += vec3(1.0, 0.55, 0.25) * pow(sd, 6.0) * 0.55;
  col += vec3(1.0, 0.8, 0.5) * pow(sd, 60.0) * 0.7;
  return col;
}
`;

function createSky() {
  const geo = new THREE.SphereGeometry(900, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uSunDir: { value: SUN_DIR }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * p;
        gl_Position.z = gl_Position.w * 0.99999; // toujours au fond
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vDir;
      ${SKY_GLSL}
      ${NOISE_GLSL}
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = skyColor(d);
        float sd = dot(d, uSunDir);
        // disque solaire avec bandes rétro façon affiche californienne
        float disc = smoothstep(0.9982, 0.9986, sd);
        float yb = (d.y - uSunDir.y) * 60.0;
        float bands = step(0.0, sin(yb * 6.0 + 1.5)) + step(0.4, yb + 1.0);
        bands = clamp(bands, 0.0, 1.0);
        vec3 sunCol = mix(vec3(1.0, 0.45, 0.35), vec3(1.0, 0.93, 0.6), smoothstep(-1.0, 1.0, yb));
        col = mix(col, sunCol, disc * bands);
        // nuages étirés éclairés par en dessous
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.12);
          float c = sFbm(uv * vec2(0.9, 3.2) + vec2(uTime * 0.01, 0.0));
          c = smoothstep(0.52, 0.78, c) * smoothstep(0.02, 0.1, d.y) * (1.0 - smoothstep(0.35, 0.6, d.y));
          vec3 cloud = mix(vec3(0.95, 0.42, 0.55), vec3(1.0, 0.78, 0.5), pow(max(sd, 0.0), 4.0));
          col = mix(col, cloud, c * 0.75);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

function createSea() {
  const geo = new THREE.PlaneGeometry(2000, 1000, 1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, SHORE_START - 500 + 20);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: SUN_DIR },
      uTime: { value: 0 },
      uShore: { value: SHORE_START },
      uLevel: { value: SEA_LEVEL },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uLevel;
      varying vec3 vW;
      void main() {
        vec3 p = position;
        p.y = uLevel + sin(uTime * 0.55) * 0.07 + sin(uTime * 0.23 + 1.0) * 0.04;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uShore;
      varying vec3 vW;
      ${SKY_GLSL}
      ${NOISE_GLSL}
      void main() {
        vec2 p = vW.xz;
        float t = uTime;
        // vagues : somme de sinus + bruit
        float dx = 0.0, dz = 0.0;
        dx += cos(p.x * 0.11 + p.y * 0.05 + t * 0.9) * 0.05;
        dz += cos(p.y * 0.17 - t * 1.1 + p.x * 0.02) * 0.07;
        dx += cos(p.x * 0.5 - p.y * 0.3 + t * 1.7) * 0.025;
        dz += cos(p.y * 0.6 + p.x * 0.25 + t * 1.5) * 0.025;
        float n1 = sNoise(p * 0.8 + t * 0.3) - 0.5;
        float n2 = sNoise(p * 0.8 + vec2(5.2, 1.3) - t * 0.25) - 0.5;
        float dist = length(cameraPosition - vW);
        float detail = 1.0 - smoothstep(30.0, 250.0, dist);
        dx += n1 * 0.12 * detail; dz += n2 * 0.12 * detail;
        vec3 n = normalize(vec3(-dx, 1.0, -dz));
        vec3 v = normalize(cameraPosition - vW);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n);
        r.y = abs(r.y);
        vec3 refl = skyColor(r);
        vec3 deep = vec3(0.06, 0.13, 0.27);
        vec3 shallow = vec3(0.16, 0.42, 0.45);
        // profondeur approximative (pente de la plage)
        float groundY = -(uShore - vW.z) * 0.065;
        float depth = vW.y - groundY;
        vec3 water = mix(shallow, deep, smoothstep(0.0, 2.5, depth));
        vec3 col = mix(water, refl, clamp(fres + 0.15, 0.0, 1.0));
        // chemin de lumière du soleil
        float sp = max(dot(r, uSunDir), 0.0);
        col += vec3(1.0, 0.75, 0.45) * (pow(sp, 400.0) * 6.0 + pow(sp, 40.0) * 0.35);
        // écume du rivage
        float foamLine = smoothstep(0.18, 0.0, depth);
        float foamTex = sNoise(p * vec2(1.5, 4.0) + vec2(t * 0.2, 0.0));
        float foamWave = smoothstep(0.55, 0.9, sin(depth * 18.0 - t * 2.0) * 0.5 + 0.5) * smoothstep(0.9, 0.1, depth);
        float foam = clamp(foamLine * 0.9 + foamWave * foamTex, 0.0, 1.0);
        col = mix(col, vec3(1.0, 0.92, 0.85), foam * 0.85);
        // fondu vers l'horizon
        vec3 hz = skyColor(normalize(vec3(v.x, 0.001, v.z) * -1.0));
        col = mix(col, hz, smoothstep(150.0, 850.0, dist));
        float alpha = smoothstep(0.0, 0.12, depth) * 0.85 + 0.15 * smoothstep(0.0, 0.6, depth);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  return mesh;
}

function createGround(track) {
  const size = 520, seg = 160;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, groundY(x, z));
  }
  geo.computeVertexNormals();
  const mat = createSandMaterial({ shoreZ: SHORE_START - 8 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

export function createEnvironment(scene, renderer) {
  const horizon = new THREE.Color(1.0, 0.6, 0.42);
  scene.fog = new THREE.Fog(horizon, 90, 420);

  const sky = createSky();
  scene.add(sky);
  const sea = createSea();
  scene.add(sea);
  const ground = createGround();
  scene.add(ground);

  const hemi = new THREE.HemisphereLight(0xffc2d0, 0x8a6a58, 0.8);
  scene.add(hemi);
  const amb = new THREE.AmbientLight(0x6a5a9a, 0.35);
  scene.add(amb);

  // Soleil : plus haut que le disque visible pour garder des ombres lisibles.
  const sun = new THREE.DirectionalLight(0xffd6b0, 3.0);
  const lightDir = new THREE.Vector3(SUN_DIR.x, 0.55, SUN_DIR.z).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const sc = sun.shadow.camera;
  sc.left = -75; sc.right = 75; sc.top = 75; sc.bottom = -75; sc.near = 1; sc.far = 260;
  sun.position.copy(lightDir).multiplyScalar(120);
  sun.target.position.set(0, 0, 0);
  scene.add(sun);
  scene.add(sun.target);

  // Lumière de contre-jour rosée côté terre.
  const rim = new THREE.DirectionalLight(0xff7fa8, 0.45);
  rim.position.set(-30, 25, 60);
  scene.add(rim);

  const timed = [sky.material.uniforms, sea.material.uniforms];
  return {
    sky, sea, ground, sun,
    update(t, camera) {
      for (const u of timed) u.uTime.value = t;
      sky.position.copy(camera.position);
    },
  };
}
