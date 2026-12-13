// Small helpers for the desk scene: seeded noise, drawn textures, geometry shortcuts.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mulberry32(a) {
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export const rnd = mulberry32(11);

// value noise on a 256 x 256 lattice
const G = Float32Array.from({ length: 65536 }, rnd);
export function vn(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
  const a = G[x0 + y0], b = G[x1 + y0], c = G[x0 + y1], d = G[x1 + y1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, o) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < o; i++) { s += a * vn(x * f, y * f); a *= 0.5; f *= 2; }
  return s;
}

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// Wood as two canvases: colour and roughness. x runs along the grain; the board is glued up from `planks` staves.
export function wood(w, h, { tone, planks = 8, bands = 9, len = 4 }) {
  const col = canvas(w, h), rough = canvas(w, h);
  const gc = col.getContext('2d'), gr = rough.getContext('2d');
  const ic = gc.createImageData(w, h), ir = gr.createImageData(w, h), dc = ic.data, dr = ir.data;
  for (let y = 0, i = 0; y < h; y++) {
    const pv = y / h * planks, pl = Math.floor(pv), seam = pv - pl;
    const po = G[(pl * 97 + 13) & 65535], pt = 0.93 + 0.14 * G[(pl * 31 + 7) & 65535];
    for (let x = 0; x < w; x++, i += 4) {
      const u = x / w * len + po * 9.7, v = y / h * 2 + po * 5.3;
      const warp = fbm(u * 0.7, v * 1.4, 3);
      const ring = 0.5 + 0.5 * Math.sin((v * bands + warp * 5.5) * 6.2832);
      const fibre = fbm(u * 1.3, v * 95, 3);
      const pore = Math.pow(vn(u * 34, v * 720), 8);
      let k = (0.62 + 0.11 * ring * ring + 0.3 * (fibre - 0.47) - 0.45 * pore) * pt;
      if (seam < 0.012 || seam > 0.988) k *= 0.72;
      k = Math.max(0.1, Math.min(1.15, k));
      dc[i] = tone[0] * k; dc[i + 1] = tone[1] * k; dc[i + 2] = tone[2] * k; dc[i + 3] = 255;
      const r = 255 * Math.min(1, 0.42 + 0.2 * (1 - ring) + 0.3 * pore + 0.16 * (fibre - 0.5));
      dr[i] = dr[i + 1] = dr[i + 2] = r; dr[i + 3] = 255;
    }
  }
  gc.putImageData(ic, 0, 0); gr.putImageData(ir, 0, 0);
  return [col, rough];
}

// grey noise for bump and roughness maps
export function noiseCanvas(size, lo, hi, freq, oct = 3) {
  const c = canvas(size, size), g = c.getContext('2d'), im = g.createImageData(size, size), d = im.data;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    // sample on a torus so the tile repeats without a seam
    const n = fbm(x / size * freq, y / size * freq, oct) * 0.5 + fbm((size - x) / size * freq + 31, (size - y) / size * freq + 17, oct) * 0.5;
    d[i] = d[i + 1] = d[i + 2] = 255 * (lo + (hi - lo) * n); d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}

// soft round glow, white to clear
export function glowCanvas(size, inner = 0, stops = [[0, 1], [0.25, 0.5], [1, 0]]) {
  const c = canvas(size, size), g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, inner * size / 2, size / 2, size / 2, size / 2);
  for (const [t, a] of stops) gr.addColorStop(t, `rgba(255,255,255,${a})`);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return c;
}

const shadowed = (m) => { m.castShadow = m.receiveShadow = true; return m; };
export function box(w, h, d, mat, r = 0.004, seg = 3) {
  const rr = Math.max(0.0002, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  return shadowed(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, rr), mat));
}
export function cyl(rt, rb, h, mat, seg = 32, open = false) {
  return shadowed(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), mat));
}
const UP = new THREE.Vector3(0, 1, 0);
export function tube(a, b, r, mat, seg = 16) {
  const d = new THREE.Vector3().subVectors(b, a), m = cyl(r, r, d.length(), mat, seg);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  return m;
}
export function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
// flat slab with rounded corners, lying on the ground plane (y up)
export function slab(w, d, r, t, mat) {
  const g = new THREE.ExtrudeGeometry(roundedRect(w, d, r), { depth: t, bevelEnabled: false, curveSegments: 8 });
  g.rotateX(-Math.PI / 2);
  return shadowed(new THREE.Mesh(g, mat));
}
