// The desk: a photoreal night workspace. Scroll drives the camera; nothing else in the room moves,
// so shadows and contact shading are drawn once and kept.
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { TexturePass } from 'three/addons/postprocessing/TexturePass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js';
import { rnd, vn, wood, noiseCanvas, glowCanvas, canvas, box, cyl, tube, slab } from './lib.js';

const ROOT = new URL('.', import.meta.url).href;      // this script's folder: models, covers and clips sit beside it, whatever the page's own address is
const SITE = window.__deskSite || null;      // set by the real site's page; a copy on a plain static host has none

const P = window.PROJECTS, G = window.GAMES, B = window.BOARD, HIST = window.HISTORY;
const MAIL = 'hello@boopathiraja.dev';      // where the contact form's message is addressed
const HACKS = B.filter((p) => p.group === 'hack'), ARTS = B.filter((p) => p.group === 'contest');      // the two groups on the pinboard
const CAPTURE = location.hash.startsWith('#capture');
if (location.hash === '#capture-clean') document.body.classList.add('clean');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s) => document.querySelector(s);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const fonts = Promise.all(['700 56px "Space Grotesk"', '600 29px "Space Grotesk"', '700 54px "JetBrains Mono"', '500 22px "JetBrains Mono"', '400 19px "JetBrains Mono"', '400 27px Inter'].map((f) => document.fonts.load(f))).catch(() => {});
const fontsLate = await Promise.race([fonts.then(() => false), new Promise((r) => setTimeout(() => r(true), 2500))]);
let exposures = 0;                        // how many exposures the picture on screen is made of (see "the long exposure")
const DY = 0.74, MAT = 0.004;            // desk top height and desk mat thickness, in metres
const WALL_Z = -0.43;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: !location.search.includes('noaa'), powerPreference: 'high-performance' });
} catch (e) { if (SITE) location.replace(SITE.classic); document.body.classList.add('nogl'); throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.6;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;      // blurred once when baked, so reading a shadow costs one lookup a pixel
renderer.shadowMap.autoUpdate = false;
RectAreaLightUniformsLib.init();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x040507);
scene.fog = new THREE.FogExp2(0x040507, 0.03);
scene.environmentIntensity = 2;          // the room's own light, turned up as a longer exposure of the shadows would
const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 30);

// ---------------------------------------------------------------- materials
const aniso = renderer.capabilities.getMaxAnisotropy();
const T = (c, srgb = true, rep) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
};
const std = (o) => new THREE.MeshStandardMaterial(o);
const [deskC, deskR] = wood(1536, 768, { tone: [158, 102, 62], planks: 8, bands: 9 });
const [floorC, floorR] = wood(512, 512, { tone: [96, 70, 52], planks: 6, bands: 5, len: 3 });
const deskRough = T(deskR, false);
const felt = T(noiseCanvas(256, 0.5, 1, 90, 2), false, [14, 7]);
const M = {
  walnut: std({ map: T(deskC), roughnessMap: deskRough, bumpMap: deskRough, bumpScale: 0.5, roughness: 0.92 }),
  floor: std({ map: T(floorC, true, [4, 4]), roughnessMap: T(floorR, false, [4, 4]), roughness: 0.8 }),
  wall: std({ color: 0x8a857e, roughness: 0.94 }),
  trim: std({ color: 0xd8d2c6, roughness: 0.6 }),
  steel: std({ color: 0x0d0e10, roughness: 0.48, metalness: 0.7 }),
  graphite: std({ color: 0x1a1b1f, roughness: 0.5, metalness: 0.15 }),
  alu: std({ color: 0xb4b7bc, roughness: 0.36, metalness: 1 }),
  spaceGrey: std({ color: 0x6f7279, roughness: 0.4, metalness: 1 }),
  mat: std({ color: 0x17181b, roughness: 1, bumpMap: felt, bumpScale: 0.6 }),
  cap: std({ color: 0xffffff, roughness: 0.62 }),
  brass: std({ color: 0xc9a25a, roughness: 0.32, metalness: 1 }),
};
// a screen: black glass that gives off the picture drawn on its canvas
const glass = (map) => std({ color: 0x000000, roughness: 0.16, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 1 });
const flat = (w, h, mat) => new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), mat);

// ---------------------------------------------------------------- room and desk
{
  const floor = flat(9, 9, M.floor); floor.position.z = 2; floor.receiveShadow = true;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.4), M.wall); wall.position.set(0, 1.7, WALL_Z); wall.receiveShadow = true;
  const side = wall.clone(); side.rotation.y = Math.PI / 2; side.position.set(-2.6, 1.7, 2);
  const skirt = box(9, 0.09, 0.014, M.trim, 0.003); skirt.position.set(0, 0.045, WALL_Z + 0.007);
  scene.add(floor, wall, side, skirt);
}
const desk = new THREE.Group(); scene.add(desk);
{
  const top = box(1.8, 0.032, 0.8, M.walnut, 0.004); top.position.y = DY - 0.016; desk.add(top);
  for (const x of [-0.84, 0.84]) {
    for (const z of [-0.33, 0.33]) { const leg = box(0.05, DY - 0.032, 0.05, M.steel); leg.position.set(x, (DY - 0.032) / 2, z); desk.add(leg); }
    const rail = box(0.05, 0.05, 0.61, M.steel); rail.position.set(x, DY - 0.057, 0); desk.add(rail);
  }
  const beam = box(1.63, 0.05, 0.03, M.steel); beam.position.set(0, DY - 0.057, -0.33); desk.add(beam);
}
const deskMat = slab(0.8, 0.4, 0.022, MAT, M.mat); deskMat.position.set(0.13, DY, 0.17); deskMat.castShadow = false; scene.add(deskMat);

// ---------------------------------------------------------------- monitor (34 inch, 21:9)
const SCR = { w: 0.797, h: 0.3363 };
const monitor = new THREE.Group(); monitor.position.set(0.05, DY + 0.30, -0.24); scene.add(monitor);
const head = new THREE.Group(); head.rotation.x = -0.06; monitor.add(head);
const ledgerScreen = new THREE.Mesh(new THREE.PlaneGeometry(SCR.w, SCR.h), glass(null)); ledgerScreen.position.z = 0.0083; ledgerScreen.name = 'screen';
{
  const back = box(0.5, 0.2, 0.03, M.graphite, 0.012); back.position.z = -0.018;
  head.add(box(0.815, 0.362, 0.016, M.graphite, 0.006), back, ledgerScreen);
  const neck = box(0.075, 0.27, 0.02, M.alu, 0.006); neck.position.set(0, -0.165, -0.05); neck.rotation.x = 0.1;
  const foot = box(0.28, 0.012, 0.2, M.alu, 0.005); foot.position.set(0, -0.294, -0.03);
  monitor.add(neck, foot);
}
const screenLight = new THREE.RectAreaLight(0xbcd0ff, 2.4, SCR.w, SCR.h);
screenLight.position.z = 0.02; screenLight.rotation.y = Math.PI; head.add(screenLight);

// ---------------------------------------------------------------- laptop (14 inch, open 108 degrees)
const laptop = new THREE.Group(); laptop.position.set(-0.60, DY, -0.06); laptop.rotation.y = 0.42; scene.add(laptop);
const aboutScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.298, 0.193).rotateX(Math.PI / 2), glass(null));
{
  const W = 0.3125, D = 0.2212;
  const kc = canvas(556, 216), g = kc.getContext('2d');
  g.fillStyle = '#0e0f11'; g.fillRect(0, 0, 556, 216);
  g.fillStyle = '#1d1e22';
  for (let r = 0; r < 6; r++) for (let c = 0; c < 14; c++) { g.beginPath(); g.roundRect(6 + c * 39, 6 + r * 35, 34, 30, 5); g.fill(); }
  const base = box(W, 0.0135, D, M.spaceGrey, 0.005); base.position.y = 0.00675;
  const keys = flat(0.278, 0.108, std({ map: T(kc), roughness: 0.7 })); keys.position.set(0, 0.0137, -0.03);
  const pad = flat(0.11, 0.068, std({ color: 0x61646b, roughness: 0.28, metalness: 1 })); pad.position.set(0, 0.0137, 0.067);
  const lid = new THREE.Group(); lid.position.set(0, 0.0138, -D / 2 + 0.003); lid.rotation.x = -1.88;
  const shell = box(W, 0.0052, D, M.spaceGrey, 0.0025); shell.position.set(0, 0.0026, D / 2 - 0.003);
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.006, D - 0.006).rotateX(Math.PI / 2), std({ color: 0x050506, roughness: 0.2 }));
  bezel.position.set(0, -0.0002, D / 2 - 0.003);
  aboutScreen.position.set(0, -0.0005, D / 2 - 0.003);
  lid.add(shell, bezel, aboutScreen);
  const glow = new THREE.RectAreaLight(0xbcd0ff, 1.6, 0.298, 0.193); glow.position.set(0, -0.003, D / 2 - 0.003); glow.rotation.x = -Math.PI / 2;
  lid.add(glow); laptop.add(base, keys, pad, lid);
}

// ---------------------------------------------------------------- keyboard: one drawn key, repeated
const keyboard = new THREE.Group(); keyboard.position.set(0.05, DY + MAT + 0.003, 0.17); keyboard.rotation.x = 0.05; scene.add(keyboard);
{
  const U = 0.01905, rows = [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
    [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
    [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25],
    [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75],
    [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25],
  ];
  const shell = box(15 * U + 0.012, 0.018, 5 * U + 0.012, M.graphite, 0.005); shell.position.y = 0.009; keyboard.add(shell);
  const keys = [];
  rows.forEach((row, r) => { let x = -7.5 * U; row.forEach((w, k) => {
    const accent = (r === 0 && k === 0) || (r === 2 && k === row.length - 1);
    keys.push({ x: x + w * U / 2, z: (r - 2) * U, w, tone: accent ? 0xf9af2f : w === 1 ? 0xcfcbc2 : 0x4b4d52 }); x += w * U;
  }); });
  const cap = box(U - 0.0018, 0.0085, U - 0.0018, M.cap, 0.0022);
  const caps = new THREE.InstancedMesh(cap.geometry, M.cap, keys.length), o = new THREE.Object3D(), c = new THREE.Color();
  keys.forEach((k, i) => {
    o.position.set(k.x, 0.018 + 0.0036, k.z); o.scale.set((k.w * U - 0.0018) / (U - 0.0018), 1, 1); o.updateMatrix();
    caps.setMatrixAt(i, o.matrix); caps.setColorAt(i, c.setHex(k.tone));
  });
  caps.castShadow = caps.receiveShadow = true; keyboard.add(caps);
}

// ---------------------------------------------------------------- task lamp
const LAMP = { base: V(0.80, DY, -0.30), elbow: V(0.77, DY + 0.36, -0.27), head: V(0.55, DY + 0.45, -0.09), aim: V(0.52, DY, 0.03) };
const lampDir = LAMP.aim.clone().sub(LAMP.head).normalize();
const bulbPos = LAMP.head.clone().addScaledVector(lampDir, 0.075);
{
  const g = new THREE.Group(); scene.add(g);
  const b = cyl(0.085, 0.09, 0.018, M.steel, 48); b.position.copy(LAMP.base); b.position.y += 0.009;
  const j0 = LAMP.base.clone().setY(DY + 0.02);
  g.add(b, tube(j0, LAMP.elbow, 0.0065, M.steel), tube(LAMP.elbow, LAMP.head, 0.0065, M.steel));
  for (const p of [j0, LAMP.elbow, LAMP.head]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 20, 14), M.steel); k.position.copy(p); k.castShadow = true; g.add(k); }
  // the shade opens along the beam; its inside glows
  const profile = [new THREE.Vector2(0.02, 0.105), new THREE.Vector2(0.028, 0.09), new THREE.Vector2(0.078, 0)];
  const lathe = new THREE.LatheGeometry(profile, 40);
  const shade = new THREE.Group(); shade.position.copy(LAMP.head); shade.quaternion.setFromUnitVectors(V(0, -1, 0), lampDir);
  const outer = new THREE.Mesh(lathe, M.steel.clone()); outer.material.side = THREE.DoubleSide; outer.position.y = -0.105;
  const inner = new THREE.Mesh(lathe, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc48a).multiplyScalar(1.6), side: THREE.BackSide }));
  inner.position.y = -0.105; inner.scale.setScalar(0.985);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.017, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe2bd).multiplyScalar(16) }));
  bulb.position.y = -0.07;
  shade.add(outer, inner, bulb); g.add(shade);
}

// ---------------------------------------------------------------- shelf with books, and the open slot
{
  const shelf = box(1.3, 0.028, 0.2, M.walnut, 0.004); shelf.position.set(0.05, 1.54, WALL_Z + 0.1); scene.add(shelf);
  for (const x of [-0.45, 0.55]) { const br = box(0.02, 0.1, 0.16, M.steel, 0.003); br.position.set(x, 1.48, WALL_Z + 0.08); scene.add(br); }
  const upper = box(0.8, 0.028, 0.2, M.walnut, 0.004); upper.position.set(0.2, 1.84, WALL_Z + 0.1); scene.add(upper);
  for (const x of [-0.08, 0.48]) { const br = box(0.02, 0.1, 0.16, M.steel, 0.003); br.position.set(x, 1.78, WALL_Z + 0.08); scene.add(br); }
  const tones = [0x2f4858, 0x7a3b2e, 0xd9c7a0, 0x1f2a36, 0x556b4e, 0xa9844f, 0x3b3340, 0xc4b8a8, 0x8a2f3c];
  let x = 0.55;      // at the right end of the lower shelf, past the cases: the left end stays bare behind the words of that stop
  tones.slice(0, 4).forEach((tone, i) => {
    const w = 0.022 + rnd() * 0.024, h = 0.19 + rnd() * 0.06;
    const book = box(w, h, 0.14 + rnd() * 0.02, std({ color: tone, roughness: 0.75 }), 0.003);
    book.position.set(x + w / 2, 1.554 + h / 2, WALL_Z + 0.095); if (i === 0) { book.rotation.z = -0.2; book.position.x -= 0.024; }      // the first one leans on the rest
    scene.add(book); x += w + 0.002;
  });
}
const card = canvas(280, 144), cardTex = T(card);
function drawCard() {
  const g = card.getContext('2d');
  g.fillStyle = '#c9b78f'; g.fillRect(0, 0, 280, 144); g.fillStyle = '#17140f'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 54px "JetBrains Mono", monospace'; g.fillText('05', 140, 56); g.font = '500 20px "JetBrains Mono", monospace'; g.fillText('OPEN SLOT', 140, 108);
  cardTex.needsUpdate = true; exposures = 0;
}
drawCard();
const tray = new THREE.Group(); tray.position.set(0.44, DY, -0.13); scene.add(tray);
{
  const dish = cyl(0.062, 0.058, 0.007, M.brass, 56); dish.position.y = 0.0035;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.0028, 12, 56).rotateX(Math.PI / 2), M.brass); rim.position.y = 0.007; rim.castShadow = true;
  tray.add(dish, rim);
  const paper = std({ map: cardTex, roughness: 0.9, side: THREE.DoubleSide });
  for (const side of [1, -1]) {
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.036), side > 0 ? paper : std({ color: 0xc9b78f, roughness: 0.9, side: THREE.DoubleSide }));
    leaf.position.set(-0.085, 0.0166, 0.03 + side * 0.006); leaf.rotation.x = -side * 0.34; leaf.castShadow = true; tray.add(leaf);
  }
  tray.rotation.y = 0.35;
}

// ---------------------------------------------------------------- wall clock: the time at this desk
// India keeps one time all year, UTC + 5:30, so the hands (and the words at the open slot) can be set from any visitor's clock.
const clockFace = canvas(512, 512), clockTex = T(clockFace), hands = {};
function drawClock() {
  const g = clockFace.getContext('2d'); g.fillStyle = '#e9e3d6'; g.fillRect(0, 0, 512, 512);
  g.translate(256, 256);
  for (let i = 0; i < 60; i++) {
    const hour = i % 5 === 0; g.save(); g.rotate(i / 60 * 2 * Math.PI);
    g.fillStyle = hour ? '#17140f' : '#8c877e'; g.fillRect(hour ? -5 : -1.5, -236, hour ? 10 : 3, hour ? 40 : 16); g.restore();
  }
  g.fillStyle = '#17140f'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '500 30px "JetBrains Mono"'; g.letterSpacing = '6px'; g.fillText('IST', 3, 98); g.letterSpacing = '0px';
  g.setTransform(1, 0, 0, 1, 0, 0);
  clockTex.needsUpdate = true; exposures = 0;
}
drawClock();
{
  const R = 0.13, clock = new THREE.Group(); clock.position.set(-0.92, 1.33, WALL_Z); scene.add(clock);
  const rim = cyl(R, R, 0.03, M.graphite, 64); rim.rotation.x = Math.PI / 2; rim.position.z = 0.015;
  const face = new THREE.Mesh(new THREE.CircleGeometry(R - 0.009, 64), std({ map: clockTex, roughness: 0.6 })); face.position.z = 0.0305;
  // a hand turns about a point near its tail; hands cast no shadow, because shadows are drawn once and the hands move
  const hand = (w, len, z) => { const h = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.002).translate(0, len / 2 - 0.014, 0), std({ color: 0x121316, roughness: 0.5 })); h.position.z = z; return h; };
  hands.hour = hand(0.008, 0.07, 0.033); hands.minute = hand(0.0052, 0.104, 0.0355);
  const cap = cyl(0.007, 0.007, 0.008, M.brass, 24); cap.rotation.x = Math.PI / 2; cap.position.z = 0.036; cap.castShadow = false;
  clock.add(rim, face, hands.hour, hands.minute, cap);
}
let minute = -1;
function setClock() {
  const now = Math.floor(Date.now() / 60000); if (now === minute) return; minute = now;
  const d = new Date(now * 60000 + 5.5 * 3600e3), h = d.getUTCHours(), m = d.getUTCMinutes();
  hands.minute.rotation.z = -m / 60 * 2 * Math.PI; hands.hour.rotation.z = -(h % 12 + m / 60) / 12 * 2 * Math.PI;
  $('#ist').textContent = `${two(h)}:${two(m)}`; exposures = 0;
}

// ---------------------------------------------------------------- props: stand-ins now, generated models when they exist
// `len` is the longest side on the desk, `h` the height; a model is scaled to that and set down at `at`.
const SLOTS = {
  steel:      { at: [0.70, DY, 0.29], rot: 0.22, len: 0.26 },
  garments:   { at: [0.72, DY, 0.04], rot: -0.15, len: 0.26 },
  cake:       { at: [-0.42, DY, 0.21], rot: 0.95, len: 0.19 },
  books:      { at: [-0.70, DY, 0.24], rot: 0.3, len: 0.27 },
  headphones: { at: [-0.27, DY, -0.17], rot: 0.35, len: 0.20 },
  mouse:      { at: [0.37, DY + MAT, 0.20], rot: -0.12, len: 0.118 },
  chair:      { at: [0.02, 0, 1.25], rot: 3.75, h: 1.2 },
  plant:      { at: [-1.32, 0, -0.08], rot: 0, h: 1.05 },
};
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
const STAND = {
  steel() {
    const g = new THREE.Group(), m = std({ color: 0x4a4d52, roughness: 0.42, metalness: 1 }), R = 0.008;
    for (const [a, b] of [[0, 0], [2, 0], [-2, 0], [1, 1.732], [-1, 1.732], [1, -1.732], [-1, -1.732]]) {
      const bar = cyl(R, R, 0.24 + rnd() * 0.02, m, 14); bar.rotation.z = Math.PI / 2; bar.position.set((rnd() - 0.5) * 0.012, R * (2.732 + b), a * R); g.add(bar);
    }
    for (const x of [-0.07, 0.07]) g.add(mesh(new THREE.TorusGeometry(R * 3.15, 0.0012, 8, 28).rotateY(Math.PI / 2), M.steel, x, R * 2.732, 0));
    return g;
  },
  garments() {
    const g = new THREE.Group();
    [0xa3262c, 0x157a55, 0xd09a1e, 0x23449a].forEach((tone, i) => {
      const f = box(0.28 - i * 0.008, 0.024, 0.2 - i * 0.006, std({ color: tone, roughness: 0.9 }), 0.01); f.position.y = 0.012 + i * 0.024; f.rotation.y = (rnd() - 0.5) * 0.12; g.add(f);
    });
    const tag = flat(0.05, 0.03, std({ color: 0xe9e2d0, roughness: 0.8 })); tag.position.set(0.05, 0.0965, 0.02); tag.rotation.y = 0.4; g.add(tag);
    return g;
  },
  cake() {
    const g = new THREE.Group(), choc = std({ color: 0x3a2116, roughness: 0.55 }), cream = std({ color: 0xf1e3cc, roughness: 0.6 });
    g.add(cyl(0.085, 0.05, 0.008, std({ color: 0xf2f0ea, roughness: 0.22 }), 48).translateY(0.004));
    const wedge = (h, y, m) => mesh(new THREE.CylinderGeometry(0.1, 0.1, h, 10, 1, false, 0, 0.7), m, -0.03, y, -0.045);
    g.add(wedge(0.022, 0.019, choc), wedge(0.006, 0.033, cream), wedge(0.022, 0.047, choc), wedge(0.004, 0.06, std({ color: 0x1d0f0a, roughness: 0.2 })));
    g.add(mesh(new THREE.SphereGeometry(0.011, 16, 12), cream, -0.005, 0.07, 0.02));
    return g;
  },
  books() {
    const g = new THREE.Group(), paper = std({ color: 0xe6dcc4, roughness: 0.9 });
    [[0x1f2f4f, 0.27, 0.2, 0.042], [0x6d2430, 0.25, 0.185, 0.036], [0x595c63, 0.235, 0.17, 0.03]].reduce((y, [tone, w, d, h], i) => {
      const cover = box(w, h, d, std({ color: tone, roughness: 0.8 }), 0.004), pages = box(w - 0.006, h - 0.008, d - 0.004, paper, 0.001);
      cover.position.y = pages.position.y = y + h / 2; pages.position.set(0.004, y + h / 2, 0.004); cover.rotation.y = pages.rotation.y = (i - 1) * 0.09; g.add(cover, pages);
      return y + h;
    }, 0);
    const pencil = cyl(0.0036, 0.0036, 0.17, std({ color: 0xe2b21c, roughness: 0.5 }), 6); pencil.rotation.z = Math.PI / 2; pencil.rotation.y = 0.5; pencil.position.y = 0.112; g.add(pencil);
    return g;
  },
  headphones() {
    const g = new THREE.Group(), m = std({ color: 0x121316, roughness: 0.6 });
    for (const x of [-0.075, 0.075]) g.add(cyl(0.042, 0.042, 0.034, m, 32).translateX(x).translateY(0.017));
    g.add(mesh(new THREE.TorusGeometry(0.075, 0.009, 12, 32, Math.PI).rotateX(-Math.PI / 2), m, 0, 0.012, 0));
    return g;
  },
  mouse() {
    const g = new THREE.Group(), s = mesh(new THREE.SphereGeometry(1, 32, 20), std({ color: 0x141518, roughness: 0.45 }), 0, 0.006, 0);
    s.scale.set(0.031, 0.02, 0.058); g.add(s); return g;
  },
  chair() {
    const g = new THREE.Group(), m = std({ color: 0x101114, roughness: 0.75 });
    const seat = box(0.5, 0.08, 0.48, m, 0.03); seat.position.y = 0.47;
    const backrest = box(0.46, 0.6, 0.06, m, 0.03); backrest.position.set(0, 0.86, -0.24); backrest.rotation.x = -0.12;
    const neck = box(0.3, 0.14, 0.05, m, 0.025); neck.position.set(0, 1.13, -0.3);
    g.add(seat, backrest, neck, cyl(0.03, 0.03, 0.36, M.alu, 20).translateY(0.25));
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * 6.2832, arm = box(0.32, 0.03, 0.045, M.alu, 0.01);
      arm.position.set(Math.cos(a) * 0.16, 0.075, Math.sin(a) * 0.16); arm.rotation.y = -a; g.add(arm);
      g.add(mesh(new THREE.SphereGeometry(0.03, 16, 12), m, Math.cos(a) * 0.31, 0.03, Math.sin(a) * 0.31));
    }
    for (const x of [-0.27, 0.27]) { const rest = box(0.06, 0.03, 0.26, m, 0.012); rest.position.set(x, 0.66, 0); g.add(rest, cyl(0.012, 0.012, 0.18, M.steel, 12).translateX(x).translateY(0.56)); }
    return g;
  },
  plant() {
    const g = new THREE.Group(), leaf = std({ color: 0x2f6b3a, roughness: 0.55, side: THREE.DoubleSide });
    g.add(cyl(0.15, 0.115, 0.26, std({ color: 0xe8e3d8, roughness: 0.5 }), 40).translateY(0.13), cyl(0.14, 0.14, 0.01, std({ color: 0x241a13, roughness: 1 }), 40).translateY(0.255));
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 0.1 + rnd() * 0.2, h = 0.5 + rnd() * 0.5, tip = V(Math.cos(a) * r, h, Math.sin(a) * r);
      g.add(tube(V(0, 0.25, 0), tip, 0.004, leaf, 8));
      const l = mesh(new THREE.SphereGeometry(1, 16, 10), leaf, tip.x, tip.y, tip.z); l.scale.set(0.12, 0.006, 0.09); l.rotation.set((rnd() - 0.5) * 0.9, a, (rnd() - 0.5) * 0.9); g.add(l);
    }
    return g;
  },
};
const props = {};
function setProp(key, object) {
  if (props[key]) scene.remove(props[key]);
  const s = SLOTS[key];
  object.position.set(...s.at); object.rotation.y = s.rot;
  object.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  props[key] = object; scene.add(object);
}
for (const key in SLOTS) setProp(key, STAND[key]());

// a generated model: scale it to its slot, centre it, stand it on its lowest point
function fit(key, model, tweak) {
  const s = SLOTS[key], holder = new THREE.Group();
  model.rotation.set(tweak.tip || 0, tweak.turn || 0, tweak.roll || 0, 'YXZ'); model.updateMatrixWorld(true);
  let b = new THREE.Box3().setFromObject(model), size = b.getSize(V(0, 0, 0));
  const k = (s.h ? s.h / size.y : s.len / Math.max(size.x, size.z)) * (tweak.scale || 1);
  model.scale.multiplyScalar(k); model.updateMatrixWorld(true);
  b = new THREE.Box3().setFromObject(model); const c = b.getCenter(V(0, 0, 0));
  model.position.x -= c.x; model.position.z -= c.z; model.position.y -= b.min.y - (tweak.lift || 0);
  model.traverse((o) => { if (o.isMesh && o.material.map) o.material.map.anisotropy = aniso; });
  holder.add(model);
  if (tweak.plate) { const plate = replacePlate(model); if (plate) holder.add(plate); }
  return holder;
}
// The generated cake came on a chipped plate, with a stray shard on its cut side. Both are separate pieces of its mesh,
// so they are cut out, and a cleanly turned plate goes under the slice instead. Returns the new plate.
function replacePlate(model) {
  let mesh; model.traverse((o) => { if (o.isMesh) mesh = o; });
  mesh.updateWorldMatrix(true, false);
  const g = mesh.geometry, idx = g.index.array, n = g.attributes.position.count, v = V(0, 0, 0);
  // weld the corners that sit at the same place (texture seams split them), then join whatever shares a triangle
  const at = new Map(), weld = new Int32Array(n), root = new Int32Array(n), place = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(mesh.matrixWorld).toArray(place, i * 3);
    const k = Math.round(v.x * 2e4) + '|' + Math.round(v.y * 2e4) + '|' + Math.round(v.z * 2e4);
    if (!at.has(k)) at.set(k, i); weld[i] = at.get(k); root[i] = i;
  }
  const find = (a) => { while (root[a] !== a) a = root[a] = root[root[a]]; return a; };
  for (let t = 0; t < idx.length; t += 3) { const a = find(weld[idx[t]]); root[find(weld[idx[t + 1]])] = a; root[find(weld[idx[t + 2]])] = a; }
  const pieces = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const r = find(weld[idx[t]]); let piece = pieces.get(r); if (!piece) pieces.set(r, piece = { r, tris: 0, box: new THREE.Box3() });
    piece.tris++; for (let k = 0; k < 3; k++) piece.box.expandByPoint(v.fromArray(place, idx[t + k] * 3));
  }
  // the plate is the flat piece that stands on the ground; a shard is anything of under a hundred triangles
  const all = [...pieces.values()], gone = new Set(all.filter((q) => q.tris < 100).map((q) => q.r));
  const old = all.filter((q) => q.box.min.y < 0.002 && q.box.max.y < 0.03).sort((a, b) => b.tris - a.tris)[0];
  if (!old) return null;
  gone.add(old.r);
  const keep = []; for (let t = 0; t < idx.length; t += 3) if (!gone.has(find(weld[idx[t]]))) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  g.setIndex(new THREE.BufferAttribute(new idx.constructor(keep), 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  // the new plate: as wide as the old one, its well just under whatever is left (the slice and the fork)
  const size = old.box.getSize(V(0, 0, 0)), centre = old.box.getCenter(V(0, 0, 0)), R = Math.max(size.x, size.z) / 2;
  const h = Math.min(...all.filter((q) => !gone.has(q.r)).map((q) => q.box.min.y)) - 0.0004;
  const profile = [[0, h], [0.55, h], [0.72, h + 0.0022], [0.9, h + 0.0072], [0.985, h + 0.0092], [1, h + 0.0086], [0.99, h + 0.007], [0.9, h + 0.004],
    [0.72, h - 0.001], [0.56, h - 0.0035], [0.5, 0.0012], [0.47, 0], [0.4, 0], [0.38, h - 0.0055], [0, h - 0.0055]].map(([r, y]) => new THREE.Vector2(r * R, y));
  const plate = new THREE.Mesh(new THREE.LatheGeometry(profile, 72), std({ color: 0xf1eee8, roughness: 0.2, side: THREE.DoubleSide }));
  plate.position.set(centre.x, 0, centre.z);
  return plate;
}
// While the room loads, the hint under the opening words counts the pieces in: eight models, the room's light, the
// contact shading and the two sets of shaders.
const hint = $('#how'); let pieces = 0;
const arrived = () => { hint.textContent = `Setting the desk · ${Math.round(++pieces / 12 * 100)}%`; };
async function loadModels() {
  const list = await fetch(ROOT + 'assets/manifest.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const loaded = await Promise.all(Object.entries(list).filter(([key]) => SLOTS[key]).map(([key, tweak]) =>
    loader.loadAsync(ROOT + 'assets/' + tweak.file).then((gltf) => { setProp(key, fit(key, gltf.scene, tweak)); return key; }).catch((e) => { console.warn('model not loaded:', key, e.message); return null; }).finally(arrived)));
  return loaded.filter(Boolean);
}

// ---------------------------------------------------------------- light
const lamp = new THREE.SpotLight(0xffc38a, 8, 4, 0.98, 0.9, 2);      // the key light: warm, from the task lamp
lamp.position.copy(bulbPos); lamp.target.position.copy(LAMP.aim); lamp.castShadow = true;
lamp.shadow.mapSize.set(4096, 4096); lamp.shadow.camera.near = 0.08; lamp.shadow.camera.far = 4; lamp.shadow.bias = -0.0002; lamp.shadow.radius = 5; lamp.shadow.blurSamples = 12;
scene.add(lamp, lamp.target);

const cookie = canvas(512, 512);                                       // a window with slatted blinds, as a mask for the night light
{
  const g = cookie.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512);
  for (let y = 20; y < 492; y += 24) {
    const gr = g.createLinearGradient(0, y, 0, y + 24);
    gr.addColorStop(0, '#000'); gr.addColorStop(0.22, '#fff'); gr.addColorStop(0.6, '#fff'); gr.addColorStop(0.82, '#000');
    g.fillStyle = gr; g.fillRect(36, y, 440, 24);
  }
  g.fillStyle = '#000'; g.fillRect(250, 16, 12, 480);
}
const night = new THREE.SpotLight(0x9fbcff, 40, 14, 0.46, 0.3, 2);    // cool light through the blinds, from the front left
night.position.set(-3.2, 2.7, 2.6); night.target.position.set(0.1, 1.2, WALL_Z); night.map = T(cookie); night.castShadow = true;
night.shadow.mapSize.set(1024, 1024); night.shadow.camera.near = 1; night.shadow.camera.far = 10; night.shadow.bias = -0.002; night.shadow.normalBias = 0.03; night.shadow.radius = 3; night.shadow.blurSamples = 10;
scene.add(night, night.target);
// the window that light comes through: out of frame on the left wall, but the room's soft fill comes from its glow
const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.7), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6f95ff).multiplyScalar(3.2), fog: false }));
sky.position.set(-2.59, 1.75, 2.3); sky.rotation.y = Math.PI / 2; scene.add(sky);

const focus = new THREE.SpotLight(0xfff0dc, 0, 2.2, 0.3, 0.9, 2);     // follows whatever the words are about
scene.add(focus, focus.target);

// glow that a lens would add: round the bulb, and the wall wash behind the monitor
const glowTex = T(glowCanvas(256));
const bulbGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb877, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55, fog: false }));
bulbGlow.position.copy(bulbPos); bulbGlow.scale.setScalar(0.5); scene.add(bulbGlow);
const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.15), new THREE.MeshBasicMaterial({ map: T(glowCanvas(256, 0, [[0, 0.9], [0.4, 0.35], [1, 0]])), color: 0xf9a74a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55, fog: false }));
halo.position.set(0.05, DY + 0.3, WALL_Z + 0.004); scene.add(halo);

// dust in the lamp beam
const DUST = 150, dust = new Float32Array(DUST * 3), dustSeed = new Float32Array(DUST * 3);
{
  const side = V(1, 0, 0).cross(lampDir).normalize(), up = lampDir.clone().cross(side);
  for (let i = 0; i < DUST; i++) {
    const t = 0.12 + rnd() * 0.5, r = t * 0.75 * Math.sqrt(rnd()), a = rnd() * 6.2832;
    const p = bulbPos.clone().addScaledVector(lampDir, t).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
    dustSeed.set([p.x, p.y, p.z], i * 3);
  }
}
const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3));
const motes = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xffd3a1, size: 0.006, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
scene.add(motes);
function moveDust(t) {
  for (let i = 0; i < DUST; i++) {
    const j = i * 3, ph = i * 1.7;
    dust[j] = dustSeed[j] + Math.sin(t * 0.11 + ph) * 0.03; dust[j + 1] = dustSeed[j + 1] + Math.sin(t * 0.07 + ph * 2.3) * 0.04; dust[j + 2] = dustSeed[j + 2] + Math.cos(t * 0.09 + ph) * 0.03;
  }
  dustGeo.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- the room lights itself
// Every surface reflects the room and is softly lit by it, from one map of the room as seen from above the desk.
// three.js filters such a map carefully enough to take this PC's graphics chip 15 seconds, so it is worked out ahead
// of time by tools/bake_room_light.py and loaded from a file; lookAround() is that slow route, kept as the fallback.
// The file: five levels (128 px a side down to 8), six faces each, every texel as four bytes (colour and a shared exponent).
const LIGHT = { size: 128, file: ROOT + 'assets/room-light.bin' };
async function loadRoomLight() {
  const res = await fetch(LIGHT.file).catch(() => null);
  if (!res || !res.ok) return false;
  const bytes = new Uint8Array(await res.arrayBuffer()), size = LIGHT.size, levels = Math.log2(size) - 2;
  let want = 0; for (let l = 0; l < levels; l++) want += 6 * (size >> l) ** 2 * 4;
  if (bytes.length !== want) return false;
  // the same shape PMREMGenerator makes, marked as already filtered so the renderer uses it as it is
  const map = new THREE.WebGLCubeRenderTarget(size, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false });
  for (let l = 0; l < levels; l++) map.texture.mipmaps.push({ width: size >> l, height: size >> l });
  map.texture.isPMREMTexture = true;
  const face = new FullScreenQuad(new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, toneMapped: false }));
  for (let l = 0, at = 0; l < levels; l++) {
    const n = size >> l; map.viewport.set(0, 0, n, n);
    for (let f = 0; f < 6; f++) {
      const px = new Float32Array(n * n * 4);
      for (let i = 0; i < px.length; i += 4, at += 4) {
        const k = Math.pow(2, bytes[at + 3] - 136);
        px[i] = (bytes[at] + 0.5) * k; px[i + 1] = (bytes[at + 1] + 0.5) * k; px[i + 2] = (bytes[at + 2] + 0.5) * k; px[i + 3] = 1;
      }
      const tex = new THREE.DataTexture(px, n, n, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
      face.material.map = tex; renderer.setRenderTarget(map, f, l); face.render(renderer); tex.dispose();
    }
  }
  map.viewport.set(0, 0, size, size); renderer.setRenderTarget(null); face.dispose();
  scene.environment = map.texture;
  return true;
}
// The slow route: look around four times; each look already holds the bounce off the walls and the desk from the one before.
function lookAround() {
  const pm = new THREE.PMREMGenerator(renderer), from = V(0.1, 1.15, 0.45);
  bulbGlow.visible = motes.visible = false;            // those are what a lens adds, not part of the room
  scene.environment = null;
  let last = null;
  for (let pass = 0; pass < 4; pass++) {
    const map = pm.fromScene(scene, 0, 0.05, 20, { size: 256, position: from });
    scene.environment = map.texture; if (last) last.dispose(); last = map;
  }
  bulbGlow.visible = motes.visible = true;
  pm.dispose();
}

// ---------------------------------------------------------------- contact shading, drawn once
// Looks up from a surface at whatever stands on it: the closer a thing is to the surface, the darker it lands.
const nearMat = new THREE.ShaderMaterial({
  uniforms: { range: { value: 0.1 } },
  vertexShader: 'varying float vD;\nvoid main() {\n#include <begin_vertex>\n#include <project_vertex>\nvD = -mvPosition.z;\n}',
  fragmentShader: 'uniform float range; varying float vD;\nvoid main() { float k = 1.0 - clamp(vD / range, 0.0, 1.0); gl_FragColor = vec4(0.0, 0.0, 0.0, k * k); }',
  blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  depthTest: false, depthWrite: false, side: THREE.DoubleSide,
});
const blurH = new FullScreenQuad(new THREE.ShaderMaterial(HorizontalBlurShader)), blurV = new FullScreenQuad(new THREE.ShaderMaterial(VerticalBlurShader));
const contacts = [];
function contact(spec) {
  const { x, z, y, w, d, range, res = 512, blur = 2.4, dark = 0.8, lift = 0.0006 } = spec;
  const a = new THREE.WebGLRenderTarget(res, Math.round(res * d / w)), b = a.clone();
  const geo = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const plane = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: a.texture, transparent: true, opacity: dark, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  plane.position.set(x, y + lift, z); plane.renderOrder = 2; scene.add(plane);
  const cam = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 0, range);
  cam.position.set(x, y, z); cam.rotation.x = Math.PI / 2; cam.layers.set(1); cam.updateMatrixWorld();
  contacts.push({ ...spec, a, b, cam, blur });
}
function bakeContacts() {
  const bg = scene.background, fog = scene.fog;
  scene.background = null; scene.fog = null; scene.overrideMaterial = nearMat;
  renderer.setClearColor(0x000000, 0);
  for (const c of contacts) {
    const casters = c.casters();
    for (const o of casters) o.traverse((n) => n.layers.enable(1));
    nearMat.uniforms.range.value = c.range;
    renderer.setRenderTarget(c.a); renderer.clear(); renderer.render(scene, c.cam);
    for (const o of casters) o.traverse((n) => n.layers.disable(1));
    for (const amount of [c.blur, c.blur * 0.45]) {
      blurH.material.uniforms.tDiffuse.value = c.a.texture; blurH.material.uniforms.h.value = amount / 256; renderer.setRenderTarget(c.b); blurH.render(renderer);
      blurV.material.uniforms.tDiffuse.value = c.b.texture; blurV.material.uniforms.v.value = amount / 256; renderer.setRenderTarget(c.a); blurV.render(renderer);
    }
  }
  renderer.setRenderTarget(null);
  scene.overrideMaterial = null; scene.background = bg; scene.fog = fog;
  renderer.shadowMap.needsUpdate = true;
}
contact({ x: 0, z: 0, y: DY + MAT, w: 1.8, d: 0.8, range: 0.09, res: 1024, casters: () => [monitor, laptop, keyboard, tray, props.steel, props.garments, props.cake, props.books, props.headphones, props.mouse] });
contact({ x: -0.2, z: 0.55, y: 0, w: 3.4, d: 2.6, range: 0.3, res: 512, blur: 3.2, dark: 0.7, lift: 0.002, casters: () => [desk, props.chair, props.plant] });

// ---------------------------------------------------------------- what the screens show
const INK = '#f4f1ea', INK2 = '#c3beb4', INK3 = '#8c877e', AMBER = '#f9af2f';
const STATUS = { Production: '#2fc67f', MVP: '#35b7f3', Prototype: '#996de3' };
const OBJECT = { 'steel-flow': 'steel', 'womens-zone': 'garments', 'the-signature': 'cake', prepli: 'books' };
const BUILT_FOR = { 'steel-flow': 'a steel trading co.', 'womens-zone': 'a clothing retailer', 'the-signature': 'a cakes & pastries shop', prepli: 'govt-exam aspirants' };
// what the live address of each shows to a visitor who is not signed in, and the day the monitor's picture of it was taken
const LIVE = { 'steel-flow': 'sign-in screen', 'womens-zone': 'sign-in screen', 'the-signature': 'staff sign-in screen', prepli: 'home page' }, LIVE_ON = '12 Dec 2026';
const prod = P.filter((p) => p.status === 'Production');
const two = (n) => String(n).padStart(2, '0');

function wrap(g, text, x, y, width, lead, max) {
  let line = '', n = 0;
  for (const w of text.split(' ')) {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width > width && line) { g.fillText(line, x, y + n * lead); line = w; if (++n >= max) return n; } else line = test;
  }
  g.fillText(line, x, y + n * lead);
  return n + 1;
}

const LW = 2048, LH = 864, ledger = canvas(LW, LH), lg = ledger.getContext('2d');
const ledgerTex = T(ledger); ledgerScreen.material.emissiveMap = ledgerTex;
const rows = [], covers = {};
let hover = -1, picked = 0, turned = 0;
function drawLedger() {
  const g = lg; g.fillStyle = '#0b0c0f'; g.fillRect(0, 0, LW, LH); g.textBaseline = 'middle'; g.textAlign = 'left';
  g.font = '500 22px "JetBrains Mono"'; g.letterSpacing = '4px';
  g.fillStyle = AMBER; g.fillText('THE LEDGER', 48, 60);
  g.fillStyle = INK3; g.fillText(`${P.length} SYSTEMS  ·  ${prod.length} IN PRODUCTION`, 268, 60);
  g.textAlign = 'right'; g.fillText('BOOPATHIRAJA.DEV/WORK', LW - 48, 60); g.textAlign = 'left'; g.letterSpacing = '0px';
  g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(48, 96, LW - 96, 2);
  const colW = 640, rowH = 54, per = Math.ceil(P.length / 2);
  P.forEach((p, i) => {
    const x = 48 + Math.floor(i / per) * (colW + 24), y = 118 + (i % per) * rowH, mid = y + rowH / 2;
    rows[i] = [x, y, colW, rowH];
    if (i === hover || i === picked) { g.fillStyle = i === hover ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.05)'; g.fillRect(x, y + 2, colW, rowH - 4); }
    if (i === picked) { g.fillStyle = AMBER; g.fillRect(x, y + 2, 4, rowH - 4); }
    g.font = '400 19px "JetBrains Mono"'; g.fillStyle = INK3; g.fillText(two(i + 1), x + 18, mid + 1);
    g.font = '600 29px "Space Grotesk"'; g.fillStyle = i === hover ? AMBER : INK; g.fillText(p.name, x + 66, mid);
    g.fillStyle = STATUS[p.status]; g.beginPath(); g.arc(x + colW - 172, mid, 6, 0, 7); g.fill();
    g.font = '400 19px "JetBrains Mono"'; g.fillStyle = INK2; g.fillText(p.status.toLowerCase(), x + colW - 154, mid + 1);
  });
  // the picked entry, on the right
  const p = P[picked], x = 1400, w = LW - x - 48, ch = w * 0.3;
  g.fillStyle = '#15161a'; g.fillRect(x, 118, w, ch);
  // a cover is fetched the first time its entry is the picked one
  const cover = covers[p.slug] ||= Object.assign(new Image(), { onload: () => { if (P[picked] === p) drawLedger(); }, src: `${ROOT}covers/${p.slug}.png` });
  if (cover.naturalWidth) g.drawImage(cover, x, 118, w, ch);
  g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 2; g.strokeRect(x, 118, w, ch);
  let y = 118 + ch + 46;
  g.font = '500 19px "JetBrains Mono"'; g.letterSpacing = '3px'; g.fillStyle = STATUS[p.status];
  g.fillText(`${two(picked + 1)} / ${P.length}  ·  ${p.status.toUpperCase()}  ·  ${p.year}`, x, y); g.letterSpacing = '0px';
  let size = 56; do { g.font = `700 ${size}px "Space Grotesk"`; } while (g.measureText(p.name).width > w && (size -= 4) > 28);
  y += 64; g.fillStyle = INK; g.fillText(p.name, x, y);
  y += 62; g.font = '400 27px Inter'; g.fillStyle = INK2; const n = wrap(g, p.tagline, x, y, w, 38, 4);
  g.font = '500 19px "JetBrains Mono"'; g.letterSpacing = '3px'; g.fillStyle = INK3; g.fillText(p.category.toUpperCase(), x, y + n * 38 + 22);
  g.fillStyle = AMBER; g.fillText('PICK A ROW TO OPEN IT', x, LH - 52); g.letterSpacing = '0px';
  ledgerTex.needsUpdate = true; exposures = 0;
}

const about = canvas(1280, 829), aboutTex = T(about); aboutScreen.material.emissiveMap = aboutTex;
function drawAbout() {
  const g = about.getContext('2d'); g.textAlign = 'left';
  g.fillStyle = '#0b0c0f'; g.fillRect(0, 0, 1280, 829); g.textBaseline = 'middle';
  g.font = '500 20px "JetBrains Mono"'; g.letterSpacing = '4px'; g.fillStyle = AMBER; g.fillText('ABOUT', 64, 64); g.letterSpacing = '0px';
  g.font = '700 70px "Space Grotesk"'; g.fillStyle = INK; g.fillText('I ship, then I iterate.', 64, 148);
  g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(64, 212, 1152, 2);
  // left: what I do. right: the contract work, newest first
  [['Product engineering', 'Schema, API, UI, deploy.'], ['AI systems', 'Agents, RAG and LLM integration.'], ['Business tooling', 'POS, billing and inventory.'], ['Infrastructure', 'Inference runtimes, on-device models.']].forEach(([title, body], i) => {
    const y = 290 + i * 134;
    g.font = '600 34px "Space Grotesk"'; g.fillStyle = INK; g.fillText(title, 64, y);
    g.font = '400 24px Inter'; g.fillStyle = INK2; g.fillText(body, 64, y + 46);
  });
  g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(566, 250, 2, 530);
  g.font = '500 20px "JetBrains Mono"'; g.letterSpacing = '4px'; g.fillStyle = AMBER; g.fillText('WORK HISTORY', 612, 274); g.letterSpacing = '0px';
  let y = 334;
  for (const h of HIST) {
    g.font = '600 40px "Space Grotesk"'; g.fillStyle = INK; g.fillText(h.org, 612, y);
    g.font = '500 18px "JetBrains Mono"'; g.letterSpacing = '2px'; g.fillStyle = STATUS.Production; g.textAlign = 'right'; g.fillText(h.when.toUpperCase(), 1216, y + 2); g.textAlign = 'left'; g.letterSpacing = '0px';
    g.font = '400 24px Inter'; g.fillStyle = INK; y += 48; y += wrap(g, `${h.role} · ${h.terms}, ${h.status}`, 612, y, 604, 32, 2) * 32 + 8;
    g.font = '400 20px Inter'; g.fillStyle = INK3; y += wrap(g, h.line, 612, y, 604, 27, 5) * 27 + 28;
  }
  aboutTex.needsUpdate = true; exposures = 0;
}
drawAbout();

// ---------------------------------------------------------------- the jam shelf: one case per game, cover out
// Each case leans on the wall above the desk, the oldest games on the upper shelf. Its face is drawn here: the game's
// own cover, its name, how far it got.
const TONE = { Top: AMBER, Entered: STATUS.MVP, Review: STATUS.Prototype, Made: INK2 };
const how = (g) => (g.kind === 'film' ? 'Film · ' : '') + g.result;      // how far a piece got, as every label says it
const where = (g) => g.jam || g.event || g.made;      // what it was made for
const rowOf = (x) => (G.includes(x) ? G : HACKS.includes(x) ? HACKS : ARTS.includes(x) ? ARTS : null);      // the row a piece is one of: the shelf, or a group on the board; a client has none
const CASE = { w: 0.095, h: 0.132, d: 0.014, x0: -0.115, pitch: 0.105, lean: 0.13, per: 6, tops: [1.854, 1.554] };      // `tops`: the two shelf tops
const ROW = { w: (CASE.per - 1) * CASE.pitch + CASE.w, h: CASE.tops[0] + CASE.h - CASE.tops[1] + 0.03 };      // what the two rows take up on the wall
const SHELF = V(CASE.x0 + ROW.w / 2, CASE.tops[1] - 0.03 + ROW.h / 2, WALL_Z + 0.02);      // the middle of the two rows
const caseBody = std({ color: 0x15171c, roughness: 0.32 });
const cases = G.map((g, i) => {
  const face = canvas(512, 712), tex = T(face), art = new Image();
  const draw = () => {
    const k = face.getContext('2d'); k.fillStyle = '#0d0e12'; k.fillRect(0, 0, 512, 712);
    if (art.naturalWidth) k.drawImage(art, 0, 0, 512, 512);
    k.fillStyle = TONE[g.tone]; k.fillRect(0, 512, 512, 6); k.textBaseline = 'middle'; k.textAlign = 'left';
    const name = g.short || g.name; let size = 50; do { k.font = `700 ${size}px "Space Grotesk"`; } while (k.measureText(name).width > 456 && (size -= 2) > 26);
    k.fillStyle = INK; k.fillText(name, 28, 588);
    k.font = '500 25px "JetBrains Mono"'; k.letterSpacing = '2px'; k.fillStyle = TONE[g.tone]; k.fillText(how(g).toUpperCase(), 28, 652); k.letterSpacing = '0px';
    tex.needsUpdate = true; exposures = 0;
  };
  art.onload = draw; art.src = `${ROOT}assets/games/${g.slug}.jpg`; draw();
  const one = new THREE.Group(), cover = new THREE.Mesh(new THREE.PlaneGeometry(CASE.w - 0.005, CASE.h - 0.005), new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.55, clearcoat: 0.7, clearcoatRoughness: 0.2 }));
  cover.position.z = CASE.d / 2 + 0.0003; one.add(box(CASE.w, CASE.h, CASE.d, caseBody, 0.002), cover);
  // stood on its shelf and tipped back until its top edge meets the wall
  one.position.set(CASE.x0 + CASE.w / 2 + i % CASE.per * CASE.pitch, CASE.tops[Math.floor(i / CASE.per)] + CASE.h / 2 * Math.cos(CASE.lean) + CASE.d / 2 * Math.sin(CASE.lean), WALL_Z + CASE.d / 2 + CASE.h / 2 * Math.sin(CASE.lean));
  one.rotation.set(-CASE.lean, (rnd() - 0.5) * 0.06, 0, 'YXZ'); one.name = 'case:' + g.slug; scene.add(one);
  return { g, one, draw, art };
});

// ---------------------------------------------------------------- the pinboard: hackathon builds above, contest pieces below
// A cork board on the wall to the right of the shelves. Every piece is a print pinned to it (a typed index card where
// it has no picture). A print's face is drawn here: the piece's cover, its name, and how far it got in the colour of
// its pin. The prints' soft shadows are drawn into the cork itself, once.
const PINB = { x: 1.74, y: 1.5, w: 0.88, h: 1.08, z: WALL_Z + 0.022 };      // the board's middle on the wall, its size, and how far its cork stands off the wall
const PAPER = '#d9d2c1', INKY = { Top: '#9a6200', Entered: '#0a6aa0', Review: '#6a3fc0', Made: '#5f5a50' }, PINNED = { Top: 0xf9af2f, Entered: 0x35b7f3, Review: 0x996de3, Made: 0xe8e3d8 };
const printSize = (p) => {      // a print's width and height on the board, in metres
  if (p.card) return [0.15, 0.092];
  const w = p.big ? 0.205 : !p.small ? 0.168 : p.ar > 1.5 ? 0.128 : p.ar > 0.9 ? 0.092 : p.ar > 0.7 ? 0.08 : p.ar > 0.5 ? 0.066 : 0.06;
  return [w, w * 0.045 + w * 0.91 / p.ar + (p.small ? 0.022 : 0.028)];      // a white border, the picture, the caption under it
};
const inRows = (list, per) => { const rows = []; for (let i = 0; i < list.length; i += per) rows.push(list.slice(i, i + per)); return rows; };
const HUNG = {      // the rows each group hangs in: pictures first, typed cards last; the small template prints seven to a row
  hack: [...inRows(HACKS.filter((p) => !p.card), 3), ...inRows(HACKS.filter((p) => p.card), 3)],
  contest: [ARTS.filter((p) => !p.small), ...inRows(ARTS.filter((p) => p.small), 7)],
};
const ZONE = {}, pins = [], strips = [];      // where each group hangs (middle, width, height); the prints; the two paper labels
const cork = canvas(880, 1080), corkTex = T(cork);
{
  // cork: a warm ground with dark and light flecks
  const g = cork.getContext('2d'), im = g.createImageData(880, 1080), d = im.data;
  for (let y = 0, i = 0; y < 1080; y++) for (let x = 0; x < 880; x++, i += 4) {
    const k = 0.8 + 0.3 * vn(x * 0.021, y * 0.021) + 0.22 * (vn(x * 0.35, y * 0.35) - 0.5) - 0.5 * Math.pow(vn(x * 0.17 + 40, y * 0.17 + 9), 7);
    d[i] = 176 * k; d[i + 1] = 126 * k; d[i + 2] = 80 * k; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const px = (x, y) => [(x - PINB.x) / PINB.w * 880 + 440, (PINB.y - y) / PINB.h * 1080 + 540], S = 880 / PINB.w;
  const shade = (x, y, w, h, turn) => {      // the shadow a print leaves on the cork: drawn far off to the side, so that only the shadow lands on the board
    const [cx, cy] = px(x, y); g.save(); g.translate(cx - 3000, cy); g.rotate(-turn);
    g.shadowColor = 'rgba(0, 0, 0, .55)'; g.shadowBlur = 10; g.shadowOffsetX = 5 + 3000; g.shadowOffsetY = 7; g.fillStyle = '#000';
    g.fillRect(-w * S / 2, -h * S / 2, w * S, h * S); g.restore();
  };
  const frame = std({ color: 0x15161a, roughness: 0.5, metalness: 0.4 }), back = box(PINB.w + 0.012, PINB.h + 0.012, 0.014, std({ color: 0x3a2a1c, roughness: 0.9 }), 0.002);
  back.position.set(PINB.x, PINB.y, WALL_Z + 0.007); scene.add(back);
  for (const [w, h, x, y] of [[PINB.w + 0.044, 0.022, 0, PINB.h / 2 + 0.011], [PINB.w + 0.044, 0.022, 0, -PINB.h / 2 - 0.011], [0.022, PINB.h, -PINB.w / 2 - 0.011, 0], [0.022, PINB.h, PINB.w / 2 + 0.011, 0]]) {
    const bar = box(w, h, 0.03, frame, 0.003); bar.position.set(PINB.x + x, PINB.y + y, WALL_Z + 0.015); scene.add(bar);
  }
  const face = new THREE.Mesh(new THREE.PlaneGeometry(PINB.w, PINB.h), std({ map: corkTex, roughness: 0.96 })); face.position.set(PINB.x, PINB.y, PINB.z - 0.004); face.receiveShadow = true; scene.add(face);
  const head = new THREE.SphereGeometry(0.0048, 14, 10).scale(1, 1, 0.75), pinOf = {};
  const pin = (tone, x, y) => { const m = new THREE.Mesh(head, pinOf[tone] ||= std({ color: PINNED[tone], roughness: 0.3 })); m.position.set(x, y, 0.0042); return m; };

  // One print. It hangs from its pin: `one` sits at the pin, and the paper falls from there, its foot a few millimetres off the cork.
  const hang = (p, x, y, w, h) => {
    const cw = Math.max(256, Math.round(w * 3000)), ch = Math.round(cw * h / w);
    const face = canvas(cw, ch), tex = T(face), art = new Image(), ink = INKY[p.tone];
    const fitted = (g, text, weight, size, least, width, family = '"Space Grotesk"') => { do { g.font = `${weight} ${size}px ${family}`; } while (g.measureText(text).width > width && (size -= 1) > least); };
    const draw = () => {
      const g = face.getContext('2d'); g.fillStyle = PAPER; g.fillRect(0, 0, cw, ch); g.textBaseline = 'middle'; g.textAlign = 'left';
      if (p.card) {
        // a typed index card: the event over a red rule, then the name and how it ended on blue ones
        const m = Math.round(cw * 0.06);
        g.fillStyle = 'rgba(190, 60, 50, .75)'; g.fillRect(0, ch * 0.3, cw, 2); g.fillStyle = 'rgba(70, 110, 170, .32)'; for (let y = 0.52; y < 0.95; y += 0.21) g.fillRect(0, ch * y, cw, 1.5);
        g.fillStyle = '#5f5a50'; g.letterSpacing = '1.5px'; fitted(g, where(p).toUpperCase(), 500, 16, 10, cw - 2 * m, '"JetBrains Mono"'); g.fillText(where(p).toUpperCase(), m, ch * 0.17); g.letterSpacing = '0px';
        g.fillStyle = '#17140f'; fitted(g, p.name, 700, 36, 20, cw - 2 * m); g.fillText(p.name, m, ch * 0.43);
        g.fillStyle = ink; g.letterSpacing = '2px'; g.font = '700 22px "JetBrains Mono"'; g.fillText(how(p).toUpperCase(), m, ch * 0.645);
        g.fillStyle = '#5f5a50'; g.font = '500 16px "JetBrains Mono"'; g.fillText(p.when.toUpperCase(), m, ch * 0.855); g.letterSpacing = '0px';
      } else {
        const m = Math.round(cw * 0.045), pw = cw - 2 * m, ph = Math.round(pw / p.ar), cap = ch - m - ph, small = p.small;
        g.fillStyle = '#17181c'; g.fillRect(m, m, pw, ph);
        if (art.naturalWidth) g.drawImage(art, m, m, pw, ph);
        g.fillStyle = '#17140f'; fitted(g, p.name, 700, small ? 21 : 29, 11, pw); g.fillText(p.name, m, m + ph + cap * (small ? 0.36 : 0.37));
        const under = `${how(p)} · ${p.tag || p.set}`.toUpperCase();
        g.fillStyle = ink; g.letterSpacing = '1px'; fitted(g, under, 500, small ? 12.5 : 15, 8, pw - 4, '"JetBrains Mono"'); g.fillText(under, m, m + ph + cap * (small ? 0.74 : 0.75)); g.letterSpacing = '0px';
      }
      tex.needsUpdate = true; exposures = 0;
    };
    art.onload = draw; draw();
    const one = new THREE.Group(), sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, roughness: 0.84 })), turn = (rnd() - 0.5) * 0.1;
    const drop = p.card ? 0.0055 : 0.009;      // how far below the paper's top edge the pin goes in: on a card, clear of the typed line
    sheet.position.y = -h / 2 + drop; one.add(sheet, pin(p.tone, 0, 0));
    one.position.set(x, y + h / 2 - drop, PINB.z); one.rotation.set(-0.012 - rnd() * 0.022, 0, turn); one.name = 'print:' + p.slug; scene.add(one);
    shade(x, y, w, h, turn);
    pins[B.indexOf(p)] = { p, one, draw, art, load: () => { if (!p.card) art.src = `${ROOT}assets/board/${p.slug}.jpg`; } };
  };
  // a paper label over each group, held by two pins
  const strip = (text, x, y) => {
    const w = 0.34, h = 0.034, c = canvas(680, 68), tex = T(c);
    const draw = () => { const g = c.getContext('2d'); g.fillStyle = PAPER; g.fillRect(0, 0, 680, 68); g.fillStyle = '#17140f'; g.textBaseline = 'middle'; g.font = '700 27px "JetBrains Mono"'; g.letterSpacing = '5px'; g.fillText(text, 30, 36); g.letterSpacing = '0px'; tex.needsUpdate = true; exposures = 0; };
    draw();
    const one = new THREE.Group(), sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, roughness: 0.84 })), turn = (rnd() - 0.5) * 0.03;
    one.add(sheet, pin('Made', -w / 2 + 0.012, 0), pin('Made', w / 2 - 0.012, 0)); one.position.set(x + w / 2, y, PINB.z + 0.0012); one.rotation.z = turn; scene.add(one);
    shade(x + w / 2, y, w, h, turn); strips.push(draw);
  };
  const GAP = 0.02, LEAD = 0.024, LABEL = 0.052;
  let top = PINB.y + PINB.h / 2 - 0.03;
  for (const [group, title] of [['hack', `HACKATHONS  ·  ${HACKS.length}`], ['contest', `CONTESTS  ·  ${ARTS.length}`]]) {
    const rows = HUNG[group].map((row) => row.map((p) => [p, ...printSize(p)]));
    const widths = rows.map((row) => row.reduce((s, q) => s + q[1], 0) + GAP * (row.length - 1)), wide = Math.max(...widths);
    strip(title, PINB.x - wide / 2, top - 0.017);
    let y = top - LABEL;
    rows.forEach((row, r) => {
      const tall = Math.max(...row.map((q) => q[2])); let x = PINB.x - widths[r] / 2;
      for (const [p, w, h] of row) { hang(p, x + w / 2, y - h / 2 - (tall - h) * 0.5 + (rnd() - 0.5) * 0.008, w, h); x += w + GAP; }
      y -= tall + LEAD;
    });
    ZONE[group] = { at: V(PINB.x, (top + y + LEAD) / 2, PINB.z), w: wide, h: top - (y + LEAD) };
    top = y + LEAD - 0.038;
  }
  corkTex.needsUpdate = true;
}

// ---------------------------------------------------------------- the big screen: a picked game plays on the monitor
// What the monitor shows for a game: its cover and labels on the left, and a well on the right for its clip. The clip
// is a texture on a rectangle that sits exactly on the well; showClip() draws it over the finished picture of the
// room, so the room itself is not drawn again while the clip runs.
const WELL = { x: 548, y: 14, w: 1486, h: 836 };      // the well on the screen's canvas, 16:9
const stage = canvas(LW, LH), stageTex = T(stage), soft = canvas(24, 24);
const PLAY = { pos: V(0, 0, 0), far: 1, lift: 0 };      // the seat in front of the monitor; framePlay() sets it for the window
let playing = null, playK = 0, playAt = 0, rolling = false, rolledAt = 0, clipDrawn = 0;      // the game on the monitor; how far the camera has come over to it; where the page was scrolled then; whether its clip has pictures, since when, and when one was last drawn
scene.updateMatrixWorld(true);
const screenMid = ledgerScreen.getWorldPosition(V(0, 0, 0)), screenOut = V(0, 0, 1).applyQuaternion(ledgerScreen.getWorldQuaternion(new THREE.Quaternion()));
const clip = $('#clip'), clipTex = new THREE.VideoTexture(clip), clipScene = new THREE.Scene();      // a video texture: a plain one takes its size from the element's empty width and stays black
clipTex.colorSpace = THREE.SRGBColorSpace;
// The real site's host answers a request for part of a file with the whole file, and Safari on an iPhone will not play a
// video from an address that does that; so each clip is fetched whole, once, and played from that copy in memory.
const clipCopies = {}, inMemory = (at) => (clipCopies[at] ||= fetch(at).then((r) => (r.ok ? r.blob() : Promise.reject(r.status))).then((b) => URL.createObjectURL(b))
  .catch(() => { delete clipCopies[at]; return at; }));      // if the fetch fails, the address itself, as before
let clipFile = '', clipTurn = 0;      // the clip on the monitor by file name (for the checks), and which pick may still give it one
const clipFace = new THREE.Mesh(new THREE.PlaneGeometry(WELL.w / LW * SCR.w, WELL.h / LH * SCR.h), new THREE.MeshBasicMaterial({ map: clipTex, toneMapped: false, depthTest: false, depthWrite: false, transparent: true }));
{
  const onScreen = new THREE.Group(); ledgerScreen.matrixWorld.decompose(onScreen.position, onScreen.quaternion, onScreen.scale);
  clipFace.position.set(((WELL.x + WELL.w / 2) / LW - 0.5) * SCR.w, (0.5 - (WELL.y + WELL.h / 2) / LH) * SCR.h, 0); onScreen.add(clipFace); clipScene.add(onScreen);
}
const showing = () => !!playing && playK === 1 && rolling;      // a clip is running and the camera is seated
// the clip's current picture over whatever the canvas holds; it fades in over its first third of a second
function showClip(now) {
  clipTex.needsUpdate = true; clipFace.material.opacity = Math.min(1, (now - rolledAt) / 300);
  renderer.autoClear = false; renderer.render(clipScene, camera); renderer.autoClear = true; clipDrawn = now;
}
const screens = {};      // pictures of the clients' live screens, fetched when first asked for
const artOf = (x) => (G.includes(x) ? cases[G.indexOf(x)] : pins[B.indexOf(x)]).art;      // a piece's cover: the one on its case or on its print
function drawStage() {
  const g = stage.getContext('2d'), p = playing;
  g.fillStyle = '#0b0c0f'; g.fillRect(0, 0, LW, LH); g.textBaseline = 'middle'; g.textAlign = 'left';
  const head = (label, colour, count) => {
    g.font = '500 22px "JetBrains Mono"'; g.letterSpacing = '4px'; g.fillStyle = colour; g.fillText(label, 48, 60);
    g.textAlign = 'right'; g.fillStyle = INK3; g.fillText(count, 500, 60); g.textAlign = 'left'; g.letterSpacing = '0px';
  };
  g.fillStyle = '#050506'; g.fillRect(WELL.x, WELL.y, WELL.w, WELL.h);
  const row = rowOf(p);
  if (row) {
    // a game from the shelf or a piece from the board: its cover and labels on the left, the well for its clip
    const n = row.indexOf(p), art = artOf(p), tone = TONE[p.tone], ar = art.naturalWidth ? art.naturalWidth / art.naturalHeight : 1, name = p.short || p.name;
    head(row === G ? 'NOW SHOWING' : row === HACKS ? 'HACKATHON BUILD' : 'CONTEST PIECE', AMBER, `${two(n + 1)} / ${two(row.length)}`);
    let y = 96;
    if (!p.card) {      // the cover whole: a square frame, or a low one for a wide picture
      const fh = ar > 1.3 ? 254 : 452, k = art.naturalWidth ? Math.min(452 / art.naturalWidth, fh / art.naturalHeight) : 0;
      g.fillStyle = '#15161a'; g.fillRect(48, y, 452, fh);
      if (k) g.drawImage(art, 48 + (452 - art.naturalWidth * k) / 2, y + (fh - art.naturalHeight * k) / 2, art.naturalWidth * k, art.naturalHeight * k);
      y += fh;
    }
    g.fillStyle = tone; g.fillRect(48, y, 452, 6);
    let size = 56; do { g.font = `700 ${size}px "Space Grotesk"`; } while (g.measureText(name).width > 452 && (size -= 2) > 30);
    g.fillStyle = INK; g.fillText(name, 48, y + 62);
    let small = 21; do { g.font = `400 ${small}px "JetBrains Mono"`; } while (g.measureText(where(p)).width > 452 && (small -= 1) > 13);
    g.fillStyle = INK2; g.fillText(where(p), 48, y + 114);
    g.font = '500 21px "JetBrains Mono"'; g.letterSpacing = '3px'; g.fillStyle = tone; g.fillText(how(p).toUpperCase(), 48, y + 156); g.letterSpacing = '0px';
    if (y < 420 && !p.card) { g.font = '400 25px Inter'; g.fillStyle = INK2; wrap(g, p.line, 48, y + 222, 452, 35, Math.floor((LH - y - 240) / 35)); }      // room left under a low cover: what the piece is (a card says it in the well)
    // the well: until the clip has pictures, and where there is none, the cover (a wide one fills it; another sits on a soft copy of itself)
    if (art.naturalWidth && ar > 1.6) g.drawImage(art, WELL.x, WELL.y, WELL.w, WELL.h);
    else if (art.naturalWidth) {
      soft.getContext('2d').drawImage(art, 0, 0, 24, 24);
      g.globalAlpha = 0.4; g.drawImage(soft, WELL.x, WELL.y, WELL.w, WELL.h); g.globalAlpha = 1;
      const h = row === G ? 520 : 720, w = h * ar; g.drawImage(art, WELL.x + (WELL.w - w) / 2, WELL.y + (WELL.h - h) / 2, w, h);
    } else if (p.card) {      // no picture at all: the result, large
      const cx = WELL.x + WELL.w / 2, cy = WELL.y + WELL.h / 2; g.textAlign = 'center';
      g.font = '500 24px "JetBrains Mono"'; g.letterSpacing = '5px'; g.fillStyle = INK3; g.fillText(where(p).toUpperCase(), cx, cy - 190); g.letterSpacing = '0px';
      let big = 190; do { g.font = `700 ${big}px "Space Grotesk"`; } while (g.measureText(p.result).width > WELL.w - 240 && (big -= 6) > 60);
      g.fillStyle = tone; g.fillText(p.result, cx, cy - 40);
      g.font = '400 31px Inter'; g.fillStyle = INK2; wrap(g, p.line, cx, cy + 120, 980, 44, 4); g.textAlign = 'left';
    }
  } else {
    // a client: what the system does on the left, and its live screen as a visitor finds it in the well (with its address,
    // unless it is a private client's system: those carry no address anywhere on the page)
    const shot = screens[p.slug], host = p.liveUrl ? p.liveUrl.replace('https://', '').toUpperCase() : 'PRIVATE CLIENT SYSTEM';
    head('IN PRODUCTION', STATUS.Production, `${two(prod.indexOf(p) + 1)} / ${two(prod.length)}`);
    g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(48, 96, 452, 2);
    let size = 64; do { g.font = `700 ${size}px "Space Grotesk"`; } while (g.measureText(p.name).width > 452 && (size -= 2) > 34);
    g.fillStyle = INK; g.fillText(p.name, 48, 160);
    g.font = '400 21px "JetBrains Mono"'; g.fillStyle = INK2; g.fillText(`Built for ${BUILT_FOR[p.slug]}`, 48, 214);
    g.font = '500 19px "JetBrains Mono"'; g.letterSpacing = '3px'; g.fillStyle = AMBER; g.fillText('WHAT IT DOES', 48, 286); g.letterSpacing = '0px';
    let y = 338; g.font = '400 26px Inter';
    for (const f of p.features) { g.fillStyle = STATUS.Production; g.fillRect(48, y - 5, 9, 9); g.fillStyle = INK; y += wrap(g, f, 74, y, 426, 34, 2) * 34 + 18; }
    if (shot) g.drawImage(shot, WELL.x, WELL.y, WELL.w, WELL.h);
    g.fillStyle = 'rgba(8,9,11,.88)'; g.fillRect(WELL.x, WELL.y + WELL.h - 60, WELL.w, 60);
    g.font = '500 19px "JetBrains Mono"'; g.letterSpacing = '3px'; g.fillStyle = STATUS.Production; g.fillText('LIVE', WELL.x + 30, WELL.y + WELL.h - 29);
    g.fillStyle = INK2; g.fillText(`${host}  ·  ${LIVE[p.slug].toUpperCase()}  ·  AS IT WAS ON ${LIVE_ON.toUpperCase()}`, WELL.x + 110, WELL.y + WELL.h - 29); g.letterSpacing = '0px';
  }
  g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 2; g.strokeRect(WELL.x + 1, WELL.y + 1, WELL.w - 2, WELL.h - 2);
  stageTex.needsUpdate = true; exposures = 0;
}

// ---------------------------------------------------------------- the scroll story
// Each stop holds a camera and an aim. `off` slides the picture sideways so the subject clears the words.
const SHOT = {
  steel:    { pos: [1.02, 0.96, 0.64], tgt: [0.70, 0.765, 0.29] },
  garments: { pos: [0.30, 1.03, 0.44], tgt: [0.72, 0.80, 0.04] },
  cake:     { pos: [-0.20, 0.99, 0.66], tgt: [-0.42, 0.775, 0.21] },
  books:    { pos: [-0.44, 1.04, 0.72], tgt: [-0.70, 0.80, 0.24] },
};
const BEATS = [
  { id: 'hero', label: 'Desk', block: 'hero', travel: 0, hold: 1, pos: [1.15, 1.85, 2.75], tgt: [0.05, 0.85, 0.00], off: 0.13, shade: 0.6 },
  { id: 'ledger', label: 'Ledger', block: 'ledger', early: true, travel: 1.1, hold: 1.3, pos: [0.05, 1.065, 0.64], tgt: [0.05, 1.035, -0.24], off: 0, shade: 0 },
  ...prod.filter((p) => OBJECT[p.slug]).map((p, i) => ({ id: p.slug, label: two(i + 1), block: 'client', client: p, n: i, travel: i ? 0.8 : 1, hold: 0.7, ...SHOT[OBJECT[p.slug]], off: 0.13, shade: 0.8, lit: OBJECT[p.slug], glow: OBJECT[p.slug] === 'books' ? 4.5 : OBJECT[p.slug] === 'cake' ? 2.4 : 1.6 })),
  { id: 'jams', label: 'Games', block: 'jams', travel: 1, hold: 0.9, pos: [SHELF.x + 0.23, SHELF.y + 0.2, WALL_Z + 1.13], tgt: [SHELF.x, SHELF.y, WALL_Z + 0.03], off: 0.16, shade: 0.8, lit: 'shelf', glow: 8, from: [-0.25, 0.85, 0.75], wide: 0.5, offTall: 0.3, fit: ROW, rise: 0.32 },
  ...[['hacks', 'Hackathons', 'hack', 1.1], ['contests', 'Contests', 'contest', 0.7]].map(([id, label, group, travel]) => ({ id, label, block: id, travel, hold: 0.9,
    pos: [ZONE[group].at.x - 0.14, ZONE[group].at.y + 0.03, WALL_Z + 1.1], tgt: [ZONE[group].at.x, ZONE[group].at.y, WALL_Z + 0.02], off: 0.16, shade: 0.8, lit: group, glow: 2.4, from: [-0.32, 0.55, 0.95], wide: 0.56, offTall: 0.3, shadeTall: 1, fit: ZONE[group] })),
  { id: 'about', label: 'About', block: 'about', travel: 1.3, hold: 0.8, pos: [-0.34, 1.01, 0.42], tgt: [-0.62, 0.865, -0.08], off: 0.15, offTall: 0.25, shade: 0.8 },
  { id: 'end', label: 'Open slot', block: 'end', travel: 1.2, hold: 1, pos: [0.66, 1.06, 0.50], tgt: [0.41, 0.775, -0.11], off: 0.14, offTall: 0.27, shade: 0.8, lit: 'tray' },
];
let total = 0;
for (const b of BEATS) {
  b.a = total + b.travel; b.b = b.a + b.hold; total = b.b; b.P = V(...b.pos); b.T = V(...b.tgt); b.P2 = b.P.clone().lerp(b.T, 0.05);
  b.far = b.P.distanceTo(b.id === 'about' ? aboutScreen.getWorldPosition(V(0, 0, 0)) : b.T);      // focus distance
}
const beat = (id) => BEATS.find((b) => b.id === id);
const goTo = (b) => scrollTo({ top: (b.a + b.hold * 0.5) * innerHeight, behavior: reduced ? 'auto' : 'smooth' });

const blocks = {}; document.querySelectorAll('.block').forEach((el) => { blocks[el.dataset.beat] = el; el.inert = true; });
for (const b of BEATS) {
  b.dot = document.createElement('button'); b.dot.innerHTML = `<span>${b.label}</span>`;
  b.dot.setAttribute('aria-label', 'Go to ' + (b.client ? b.client.name : b.label)); b.dot.onclick = () => goTo(b); $('#rail').append(b.dot);
}
$('#stamp').textContent = `In production ×${prod.length}`;
$('#ledgerTitle').textContent = `All ${P.length} projects on record.`;
$('#slotEyebrow').textContent = `${two(prod.length + 1)} · Open slot`;
function fillClient(b) {
  const p = b.client;
  $('#cEyebrow').innerHTML = `${two(b.n + 1)} / ${two(prod.length)} · <b>In production</b> · Built for ${BUILT_FOR[p.slug].replace('&', '&amp;')}`;
  $('#cName').textContent = p.name; $('#cLine').textContent = p.tagline;
  $('#cLink').href = `#work/${p.slug}`; $('#cLink').textContent = `Read the ${p.name.replace(/^The /, '')} case study`;
}

const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (6 * x - 15) + 10); };
const pose = { pos: V(0, 0, 0), tgt: V(0, 0, 0), off: 0, shade: 0, far: 1 };
const offOf = (b) => (innerWidth / innerHeight > 1.05 ? b.off : b.offTall || b.off);      // upright screens: the words sit below, and a long list needs more room
const shadeOf = (b) => (innerWidth / innerHeight > 1.05 ? b.shade : b.shadeTall || b.shade);      // and where the bright board runs on behind them, a deeper shade
function at(s) {
  let i = 0; while (i < BEATS.length - 1 && s > BEATS[i].b) i++;
  const b = BEATS[i];
  if (i === 0 || s >= b.a) {
    const k = Math.min(1, Math.max(0, (s - b.a) / b.hold));
    pose.pos.lerpVectors(b.P, b.P2, k); pose.tgt.copy(b.T); pose.off = offOf(b); pose.shade = shadeOf(b); pose.far = b.far * (1 - 0.05 * k); return;
  }
  const a = BEATS[i - 1], k = smooth((s - a.b) / b.travel);
  pose.pos.lerpVectors(a.P2, b.P, k); pose.pos.y += Math.sin(k * Math.PI) * 0.05 * Math.min(1, a.P2.distanceTo(b.P));
  pose.tgt.lerpVectors(a.T, b.T, k); pose.off = offOf(a) + (offOf(b) - offOf(a)) * k; pose.shade = shadeOf(a) + (shadeOf(b) - shadeOf(a)) * k; pose.far = a.far * 0.95 + (b.far - a.far * 0.95) * k;
}
// how much of a stop's words show: in over the last of the approach, out as the camera leaves
function vis(b, i, s) {
  const next = BEATS[i + 1];
  const fadeIn = b.travel ? (s - (b.a - b.travel * (b.early ? 0.75 : 0.4))) / (b.travel * 0.3) : 1;
  const early = b.early && innerWidth / innerHeight > 1.05;
  const fadeOut = early ? 1 - (s - (b.a - b.travel * 0.12)) / (b.travel * 0.1) : next ? 1 - (s - b.b) / (next.travel * 0.25) : 1;
  return Math.min(1, Math.max(0, Math.min(fadeIn, fadeOut)));
}
let shown = null;
const lens = $('.lens'), was = {};
function story(s, mx, my) {
  at(s);
  const W = innerWidth, H = innerHeight, wideView = W / H > 1.05, pk = smooth(playK);
  // a game on the monitor: the camera leaves the story's path for the seat in front of the screen
  if (pk > 0) { pose.pos.lerp(PLAY.pos, pk); pose.tgt.lerp(screenMid, pk); pose.off *= 1 - pk; pose.far += (PLAY.far - pose.far) * pk; pose.shade += ((wideView ? 0 : 0.95) - pose.shade) * pk; }
  camera.position.copy(pose.pos); camera.lookAt(pose.tgt);
  const reach = Math.min(2.5, camera.position.distanceTo(pose.tgt));
  camera.translateX(mx * 0.035 * reach); camera.translateY(-my * 0.022 * reach); camera.lookAt(pose.tgt);
  camera.setViewOffset(W, H, wideView ? -pose.off * W : 0, (wideView ? 0 : pose.off * H) + PLAY.lift * pk * H, W, H);

  const opacity = {}; let live = null;
  BEATS.forEach((b, i) => { const v = vis(b, i, s); if (v > (opacity[b.block] || 0)) opacity[b.block] = v; if (v > 0 && (!live || v >= live.v)) live = { b, v }; });
  if (pk > 0) { for (const name in opacity) opacity[name] *= 1 - pk; opacity.play = pk; }      // the stop's words make way for the game's
  for (const name in blocks) {
    const v = Math.round((opacity[name] || 0) * 100) / 100;
    if (was[name] !== v) { was[name] = v; blocks[name].style.opacity = v; if (name !== 'play') blocks[name].inert = v < 0.5; }
  }
  const shade = pose.shade.toFixed(2); if (was.shade !== shade) { was.shade = shade; lens.style.setProperty('--shade', shade); }
  const floor = (wideView ? pk * 0.9 : 0).toFixed(2); if (was.floor !== floor) { was.floor = floor; lens.style.setProperty('--floor', floor); }
  // The ledger's words leave before the camera settles, so at that stop no words are live. Reached from above it was
  // already the current stop; reached from below (the rail, a click on the monitor) it has to be made the current one here.
  if (!live) { const here = BEATS.find((b) => s > b.a - b.travel * 0.12 && s <= b.b); if (here) live = { b: here, v: 0 }; }
  if (live && live.b !== shown) {
    shown = live.b; if (shown.client) fillClient(shown);
    for (const b of BEATS) b.dot.setAttribute('aria-current', b === shown);
  }
  if (live && live.b.lit) {
    const p = live.b.lit === 'tray' ? tray.position : live.b.lit === 'shelf' ? SHELF : ZONE[live.b.lit] ? ZONE[live.b.lit].at : props[live.b.lit].position, from = live.b.from || [0.12, 0.55, 0.4];
    focus.target.position.copy(p); focus.position.set(p.x + from[0], p.y + from[1], p.z + from[2]); focus.intensity = live.v * (live.b.glow || 1.6); focus.angle = live.b.wide || 0.3;
  } else focus.intensity = 0;
}

// ---------------------------------------------------------------- pointer: rows on the ledger, things on the desk
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), tip = $('#tip');
const mouse = { x: 0, y: 0, sx: 0, sy: 0, cx: 0, cy: 0, dirty: false };
const hot = [], unseen = new THREE.MeshBasicMaterial({ visible: false });
function buildHot() {
  for (const h of hot) scene.remove(h); hot.length = 0;
  const add = (object, label, b, game) => {
    const bb = new THREE.Box3().setFromObject(object), m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), unseen);
    bb.getCenter(m.position); bb.getSize(m.scale); m.scale.z = Math.max(m.scale.z, 0.012); m.userData = { label, beat: b, game }; scene.add(m); hot.push(m);
  };
  for (const c of cases) add(c.one, `${c.g.name} · ${how(c.g).toLowerCase()}`, beat('jams'), c.g);
  for (const q of pins) add(q.one, `${q.p.name} · ${how(q.p).toLowerCase()}`, beat(q.p.group === 'hack' ? 'hacks' : 'contests'), q.p);
  for (const b of BEATS) if (b.client) add(props[b.lit], `${b.client.name} · in production`, b);
  add(monitor, `The ledger · ${P.length} projects`, beat('ledger')); add(laptop, 'About', beat('about')); add(tray, 'Open slot', beat('end'));
}
let over = null;
function pick() {
  mouse.dirty = false;
  if (playing || mouse.ui) { over = null; document.body.style.cursor = ''; tip.style.opacity = 0; if (hover >= 0) { hover = -1; drawLedger(); } return; }
  ptr.set(mouse.x, -mouse.y); ray.setFromCamera(ptr, camera);
  let next = null;
  if (shown && shown.id === 'ledger') {
    const hit = ray.intersectObject(ledgerScreen)[0];
    if (hit) { const x = hit.uv.x * LW, y = (1 - hit.uv.y) * LH, row = rows.findIndex((r) => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3]); if (row >= 0) next = { row }; }
  } else { const hit = ray.intersectObjects(hot)[0], u = hit && hit.object.userData; if (hit && (u.beat !== shown || u.game || u.beat.client)) next = { box: hit.object }; }
  const row = next && next.row != null ? next.row : -1;
  if (row !== hover) { hover = row; if (row >= 0) picked = row; drawLedger(); }
  over = next;
  document.body.style.cursor = next ? 'pointer' : '';
  tip.style.opacity = next && next.box ? 1 : 0;
  if (next && next.box) { tip.textContent = next.box.userData.label; tip.style.left = mouse.cx + 'px'; tip.style.top = mouse.cy + 'px'; }
}
const UI = 'a, button, aside, form, .sent';      // the page's own controls: the room behind them does not answer the pointer
const point = (e) => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; mouse.cx = e.clientX; mouse.cy = e.clientY; mouse.ui = !!(e.target && e.target.closest && e.target.closest(UI)); mouse.dirty = true; };
addEventListener('pointermove', point);
addEventListener('pointerdown', (e) => { point(e); if (!mouse.ui) pick(); });
addEventListener('click', (e) => {
  if (e.target.closest(UI)) return;
  if (over && over.row != null) openSheet(P[over.row]);
  else if (over && over.box) { const u = over.box.userData; if (u.beat !== shown) goTo(u.beat); else play(u.game || u.beat.client); }
});

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const panel = (el, open) => { el.classList.toggle('open', open); el.setAttribute('aria-hidden', !open); if (open) el.querySelector('.x').focus({ preventScroll: true }); };
// The reader. A project's whole case study opens on the sheet beside the desk, with every part the record holds: the
// problem, what it does, how it is built, the evidence, what is not done, the numbers and the stack.
const sect = (title, body) => (body ? `<section><h3>${title}</h3>${body}</section>` : '');
const bullets = (items, kind = '') => (items && items.length ? `<ul class="${kind}">${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
const address = (to) => { if (!CAPTURE && location.hash !== to) history.replaceState(null, '', to); };
let reading = null;      // the project whose case study is open
function openSheet(p) {
  const i = P.indexOf(p), m = p.metrics || {}, before = P[i - 1], after = P[i + 1];
  const nums = [['Lines', m.loc], ['Files', m.files], ['Test files', m.tests], ['Commits', m.commits]].filter((n) => n[1] != null);
  $('#sStatus').hidden = $('#sCover').hidden = $('#sMeta').hidden = false; $('#sheet').classList.remove('plain');
  $('#sStatus').className = 'chip ' + p.status; $('#sStatus span').textContent = p.status;
  $('#sCover').src = `${ROOT}covers/${p.slug}.png`; $('#sCover').alt = `${p.name} cover`;
  $('#sName').textContent = p.name; $('#sLine').textContent = p.tagline;
  $('#sMeta').textContent = `${p.category} · ${p.year} · ${two(i + 1)} of ${P.length}`;
  $('#sBody').innerHTML = sect('The problem', `<p>${esc(p.problem)}</p>`) + sect('What it does', bullets(p.features))
    + sect("How it's built", p.architecture && `<p>${esc(p.architecture)}</p>`) + sect('Evidence it works', bullets(p.evidence, 'proof'))
    + sect('Worth noting', p.highlight && `<blockquote>${esc(p.highlight)}</blockquote>`) + sect("What's not done", bullets(p.gaps, 'dim'))
    + sect('Status', `<p><b>${p.status}</b>${p.statusReason ? ': ' + esc(p.statusReason) : ''}</p>`)
    + sect('By the numbers', nums.length && `<dl class="nums">${nums.map(([k, v]) => `<div><dt>${k}</dt><dd>${v.toLocaleString('en-US')}</dd></div>`).join('')}</dl>`)
    + sect('Stack', `<p class="stack">${p.stack.map((s) => `<span>${esc(s)}</span>`).join('')}</p>`);
  $('#sLinks').innerHTML = (p.liveUrl ? `<a class="go primary" href="${p.liveUrl}" target="_blank" rel="noopener">Open the live site</a>` : '')
    + (p.repoUrl ? `<a class="go" href="${p.repoUrl}" target="_blank" rel="noopener">View the source</a>` : '') + (OBJECT[p.slug] ? '<button class="go" data-screen>See it on the monitor</button>' : '');
  $('#sPager').innerHTML = (before ? `<button data-to="${i - 1}"><small>&larr; Before it</small>${esc(before.name)}</button>` : '<span></span>') + (after ? `<button data-to="${i + 1}"><small>Next &rarr;</small>${esc(after.name)}</button>` : '');
  reading = p; picked = i; hover = -1; drawLedger();      // the monitor shows the same entry
  $('#sheet').setAttribute('aria-label', `${p.name}: case study`); $('#sheet').scrollTop = 0;
  panel($('#list'), false); $('#openList').setAttribute('aria-expanded', false); panel($('#sheet'), true); address('#work/' + p.slug);
}
// The same sheet holds the full About: the three paragraphs and the four kinds of work as the site words them, then the work history.
const ABOUT = {
  text: ["Most of my work starts the same way: someone is running a real operation on spreadsheets and WhatsApp, and it's costing them time they can't bill for.",
    "I build the thing that replaces it, put it in front of the people who'll actually use it, and keep tightening it until it fits how they work. The interesting problems are rarely the technical ones.",
    'Alongside client work I build AI infrastructure — inference runtimes, on-device model frameworks, fine-tuning pipelines — because understanding the layer underneath makes the layer above better.'],
  does: [['Product engineering', 'End-to-end builds — schema, API, UI, deploy. React, TypeScript, Next.js, TanStack, Supabase, Postgres.'],
    ['AI systems', 'Agents, RAG, and LLM integration that survive contact with real users — plus the eval and guardrail work that keeps them honest.'],
    ['Business tooling', 'POS, billing, and inventory systems for shops that were running on paper. Built for the counter, not the demo.'],
    ['Infrastructure', 'Inference runtimes, on-device model work, and fine-tuning pipelines — the layer under the product.']],
};
const histHtml = () => HIST.map((h) => `<li><b>${esc(h.org)}</b><i>${esc(h.when)}</i><span>${esc(h.role)} · ${esc(h.terms)}, ${esc(h.status)}</span><p>${esc(h.line)}</p></li>`).join('');
function openAbout() {
  $('#sStatus').hidden = $('#sCover').hidden = $('#sMeta').hidden = true; $('#sheet').classList.add('plain');
  $('#sName').textContent = 'I ship, then I iterate.'; $('#sLine').textContent = 'Boopathi Raja, full-stack and AI engineer. India, IST (UTC+05:30).';
  $('#sBody').innerHTML = sect('About', ABOUT.text.map((x) => `<p>${esc(x)}</p>`).join('')) + sect('What I do', `<dl class="does">${ABOUT.does.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`)
    + sect('Work history', `<ol class="hist">${histHtml()}</ol>`);
  $('#sLinks').innerHTML = '<a class="go primary" href="#contact">Start a project</a><a class="go" href="#work">See the work</a>';
  $('#sPager').innerHTML = ''; reading = null;
  $('#sheet').setAttribute('aria-label', 'About'); $('#sheet').scrollTop = 0;
  panel($('#list'), false); $('#openList').setAttribute('aria-expanded', false); panel($('#sheet'), true); address('#about/more');
}
function shutSheet() {
  panel($('#sheet'), false); reading = null;
  if (/^#(work|about)\//.test(location.hash)) address(location.hash.split('/')[0]);
}
$('#sheet').addEventListener('click', (e) => {
  const to = e.target.closest('[data-to]'), screen = e.target.closest('[data-screen]');
  if (to) openSheet(P[+to.dataset.to]);
  if (screen) { const p = reading; shutSheet(); play(p); }
});
// A game picked at the shelf, or a client's system asked for at its stop, goes on the monitor: the camera comes over
// to it, and its words take the bottom of the window.
function play(x) {
  if (!playing) { playAt = scrollY; play.from = document.activeElement; }
  shutSheet(); panel($('#list'), false); $('#openList').setAttribute('aria-expanded', false);
  playing = x; rolling = false; over = null; tip.style.opacity = 0; document.body.style.cursor = '';
  const row = rowOf(x);
  if (row) {
    $('#pStatus').className = 'chip ' + x.tone; $('#pStatus span').textContent = how(x);
    $('#pMeta').textContent = `${where(x)} · ${x.when} · ${two(row.indexOf(x) + 1)} of ${row.length}`;
    $('#pLine').textContent = x.line;
    $('#pLink').hidden = !x.url; if (x.url) { $('#pLink').href = x.url; $('#pLink').textContent = x.cta; }
    clip.pause(); clip.removeAttribute('src'); clip.load();      // the well keeps the cover until this piece's clip is in, and for good if it has none
    if (x.clip !== false) {
      const mine = ++clipTurn; $('#pToggle').textContent = reduced ? 'Play the clip' : 'Pause';
      inMemory(`${ROOT}assets/clips/${x.slug}.mp4`).then((src) => {
        if (mine !== clipTurn || playing !== x) return;      // another piece was picked meanwhile, or the player was shut
        clip.src = src; clipFile = `${x.slug}.mp4`;
        if (!reduced) clip.play().catch((e) => { if (e.name === 'NotAllowedError') $('#pToggle').textContent = 'Play the clip'; });      // not started unasked, e.g. by a phone saving power
      });
    }
  } else {
    if (!screens[x.slug]) { const im = new Image(); im.onload = () => { screens[x.slug] = im; if (playing === x) drawStage(); }; im.src = `${ROOT}assets/screens/${x.slug}.jpg`; }
    $('#pStatus').className = 'chip Production'; $('#pStatus span').textContent = 'In production';
    $('#pMeta').textContent = `Built for ${BUILT_FOR[x.slug]} · ${x.year} · ${two(prod.indexOf(x) + 1)} of ${two(prod.length)}`;
    $('#pLine').textContent = x.statusReason;
    $('#pLink').hidden = false; $('#pLink').href = `#work/${x.slug}`; $('#pLink').textContent = 'Read the case study';
    $('#pLive').href = x.liveUrl || '#work';
    clip.pause(); clip.removeAttribute('src'); clip.load();
  }
  $('#pLink').target = row ? '_blank' : '_self';      // a game's link leaves the page; a case study opens here
  $('#pName').textContent = x.name; $('#pLive').hidden = !!row || !x.liveUrl; $('#pClose').textContent = row === G ? 'Back to the shelf' : row ? 'Back to the board' : 'Back to the desk';
  $('#pPrev').hidden = $('#pNext').hidden = !row; $('#pToggle').hidden = !row || x.clip === false;
  ledgerScreen.material.emissiveMap = stageTex; drawStage();
  blocks.play.inert = false; framePlay(innerWidth, innerHeight);
  $('#pClose').focus({ preventScroll: true });
}
function stop() {
  if (!playing) return;
  playing = null; rolling = false; clip.pause(); blocks.play.inert = true;
  ledgerScreen.material.emissiveMap = ledgerTex; exposures = 0;
  const from = play.from; if (from && from.isConnected) setTimeout(() => { if (!playing) from.focus({ preventScroll: true }); }, 1000);
}
clip.addEventListener('playing', () => { if (!rolling) { rolling = true; rolledAt = performance.now(); } });
clip.addEventListener('error', () => { rolling = false; });
const games = G.filter((g) => g.kind !== 'film'), films = G.filter((g) => g.kind === 'film'), jamGames = games.filter((g) => g.jam), numeral = (k) => ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'][k] || String(k);
$('#jTitle').textContent = `${games.length} games${films.length ? `, ${films.length} film${films.length > 1 ? 's' : ''}` : ''}.`;
$('#jCount').textContent = `${numeral(jamGames.length)} of the games came out of ${numeral(new Set(jamGames.map((g) => g.jam)).size).toLowerCase()} game jams${films.length === 1 ? `; the film is entered in ${numeral(films[0].contests.length).toLowerCase()} AI film contests` : ''}.`;
$('#jamItems').innerHTML = G.map((g, i) => `<li><button data-g="${i}"><b>${esc(g.short || g.name)}</b><span>${esc(where(g))}</span><i class="${g.tone}">${how(g)}</i></button></li>`).join('');
$('#jamItems').onclick = (e) => { const b = e.target.closest('button'); if (b) play(G[b.dataset.g]); };
const turn = (by) => { const row = rowOf(playing); play(row[(row.indexOf(playing) + by + row.length) % row.length]); };      // the one before or after it in its own row
$('#cScreen').onclick = () => play(shown.client);
$('#pPrev').onclick = () => turn(-1); $('#pNext').onclick = () => turn(1); $('#pClose').onclick = stop;
$('#pToggle').onclick = () => { if (clip.paused) clip.play().catch(() => {}); else clip.pause(); $('#pToggle').textContent = clip.paused ? 'Play the clip' : 'Pause'; };
$('#gameItems').innerHTML = G.map((g, i) => `<li><a${g.url ? ` href="${g.url}"` : ''}><span>${two(i + 1)}</span><b>${esc(g.name)}</b><span>${how(g).toLowerCase()}</span></a></li>`).join('');
$('#legend').innerHTML = Object.keys(STATUS).map((s) => `<span class="chip ${s}"><i></i><span>${s} ×${P.filter((p) => p.status === s).length}</span></span>`).join('');
$('#listItems').innerHTML = [...new Set(P.map((p) => p.category))].map((c) => `<h3 class="cat">${esc(c)}</h3><ol>${P.filter((p) => p.category === c).map((p) =>
  `<li><a href="#work/${p.slug}"><span>${two(P.indexOf(p) + 1)}</span><b>${esc(p.name)}</b><span>${p.status.toLowerCase()}</span></a></li>`).join('')}</ol>`).join('');
// the board's two stops: a row a piece; the thirteen templates share one row, and the arrows on the monitor walk through them
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const months = (list) => { const m = [...new Set(list.map((p) => p.when))].sort((a, b) => MONTHS.indexOf(a.slice(0, 3)) - MONTHS.indexOf(b.slice(0, 3))); return `${m[0].split(' ')[0]} to ${m[m.length - 1]}`; };      // the first and last month of a group, as "Jul to Dec 2026"
const rowHtml = (p, name = p.short || p.name, mark = how(p), tone = p.tone) => `<li><button data-s="${p.slug}"><b>${esc(name)}</b><span>${esc(where(p))}</span><i class="${tone}">${esc(mark)}</i></button></li>`;
const sets = ARTS.filter((p) => p.small), solo = ARTS.filter((p) => !p.small), filmed = ARTS.filter((p) => p.kind === 'film');
$('#hWhen').textContent = months(HACKS); $('#aWhen').textContent = months(ARTS);
$('#hTitle').textContent = `${HACKS.length} hackathon builds.`;
// how far they got, said plainly: the one that won, the ones that ended as a placing, the ones sent in, the ones built and kept
const won = HACKS.find((p) => p.won), sentIn = HACKS.filter((p) => p.result === 'Submitted').length, placed = HACKS.filter((p) => p.tone === 'Top' && !p.won).length;
$('#hCount').textContent = `${numeral(HACKS.length)} builds for ${numeral(new Set(HACKS.map((p) => p.event)).size).toLowerCase()} hackathons and challenges. ${won.name} won ${won.result}. ${numeral(placed)} more ended as placings on a leaderboard, ${numeral(sentIn).toLowerCase()} ${sentIn === 1 ? 'was' : 'were'} submitted, and ${numeral(HACKS.length - sentIn - placed - 1).toLowerCase()} were built to the brief and not sent in.`;
$('#aTitle').textContent = `${ARTS.length} contest pieces.`;
const entered = ARTS.filter((p) => p.result === 'Entered').length;
$('#aCount').textContent = `For three contests on Contra: a concept shop on Squarespace, ${numeral(filmed.length).toLowerCase()} clay films made in Figma Weave, and ${sets.length} animated templates made in SVGator. ${numeral(entered)} were entered (the shop, the films and one template); the other ${numeral(ARTS.length - entered).toLowerCase()} templates were built and not sent in.`;
$('#hackItems').innerHTML = HACKS.map((p) => rowHtml(p)).join('');
$('#artItems').innerHTML = solo.map((p) => rowHtml(p)).join('') + rowHtml(sets[0], `${numeral(sets.length)} animated templates`, 'SVGator', 'Made');
for (const id of ['#hackItems', '#artItems']) $(id).onclick = (e) => { const b = e.target.closest('button'); if (b) play(B.find((p) => p.slug === b.dataset.s)); };
$('#histItems').innerHTML = histHtml();
const listed = (list) => list.map((p, i) => `<li><a${p.url ? ` href="${p.url}"` : ''}><span>${two(i + 1)}</span><b>${esc(p.name)}</b><span>${how(p).toLowerCase()}</span></a></li>`).join('');
$('#hackList').innerHTML = listed(HACKS); $('#artList').innerHTML = listed(ARTS);
$('#histList').innerHTML = HIST.map((h, i) => `<li><a href="#about"><span>${two(i + 1)}</span><b>${esc(h.org)}</b><span>${esc(h.when.toLowerCase())}</span></a></li>`).join('');
$('#ledgerList').onclick = () => $('#openList').click();
$('#openList').onclick = () => { const open = !$('#list').classList.contains('open'); shutSheet(); panel($('#list'), open); $('#openList').setAttribute('aria-expanded', open); };
$('#closeList').onclick = () => { panel($('#list'), false); $('#openList').setAttribute('aria-expanded', false); $('#openList').focus(); };
$('#closeSheet').onclick = shutSheet;
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { shutSheet(); panel($('#list'), false); $('#openList').setAttribute('aria-expanded', false); stop(); }
  if (playing && rowOf(playing) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { turn(e.key === 'ArrowLeft' ? -1 : 1); e.preventDefault(); }
});

// ---------------------------------------------------------------- places: the header's links stay at the desk
// Work is the monitor's ledger, About the laptop, Contact the open slot; "#work/<slug>" opens that project's case study
// and "#about/more" the full About. The same names work as addresses, so a case study can be linked to.
const PLACES = { top: 'hero', work: 'ledger', games: 'jams', hackathons: 'hacks', contests: 'contests', about: 'about', contact: 'end' };
function route(hash, jump) {
  const [name, rest] = hash.replace(/^#\/?/, '').split('/'), b = beat(PLACES[name]);
  if (!b) return;
  const p = name === 'work' && rest ? P.find((x) => x.slug === rest) : null;
  panel($('#list'), false); $('#openList').setAttribute('aria-expanded', false); stop();      // a piece on the monitor makes way
  if (jump) scrollTo(0, (b.a + b.hold * 0.5) * innerHeight); else goTo(b);
  if (p) openSheet(p); else if (name === 'about' && rest === 'more') openAbout(); else shutSheet();
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  e.preventDefault(); const to = a.getAttribute('href');
  if (to !== location.hash) history.pushState(null, '', to);
  route(to);
});
// On the real site the text pages can sit in this tab's history as entries of the same document (a visitor who came
// from one by its menu): Back to such an entry changes the address and loads nothing, so load what the address names.
const HOME = location.pathname;
addEventListener('popstate', () => { if (location.pathname !== HOME) location.reload(); else route(location.hash); });

// ---------------------------------------------------------------- contact: the form at the open slot
// On the real site the message is saved: the site's own script sets window.__deskSend, which writes it to the table
// the old contact form wrote to. A copy of this page on a plain static host has no such call, so there Send writes a
// mail and opens the visitor's mail app.
{
  const ask = $('#ask'), done = $('#askDone'), fail = $('#askFail'), button = ask.querySelector('[type=submit]');
  const field = { name: $('#askName'), email: $('#askEmail'), message: $('#askMessage') }, STORE = !!(SITE && SITE.store);
  if (STORE) {
    $('#askHelp').textContent = 'A rough scope or a link to what exists is plenty.';
    $('#askSaid').innerHTML = '<b>Message received.</b> I\'ll get back to you within a day. Urgent? Write to <span class="to"></span> directly.';
  }
  for (const el of document.querySelectorAll('.to')) el.textContent = MAIL;
  const wrong = (k) => { const v = field[k].value.trim(); return k === 'name' ? (v ? '' : 'Please tell me your name.') : k === 'email' ? (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : "That email doesn't look right.") : v.length >= 10 ? '' : 'A sentence or two helps me reply usefully: at least 10 characters.'; };
  const check = (k) => { const say = wrong(k), err = $(`#${field[k].id}Err`); err.textContent = say; err.hidden = !say; if (say) field[k].setAttribute('aria-invalid', 'true'); else field[k].removeAttribute('aria-invalid'); return !say; };
  for (const k in field) field[k].addEventListener('blur', () => { if (field[k].value) check(k); });      // on leaving a field, not on every key
  const show = (sent) => { ask.hidden = sent; done.hidden = !sent; };
  ask.addEventListener('submit', async (e) => {
    e.preventDefault();
    const bad = Object.keys(field).filter((k) => !check(k));
    if (bad.length) { field[bad[0]].focus(); return; }
    fail.hidden = true;
    if (!$('#askCompany').value.trim()) {      // a filled trap field is a bot: it sees success and nothing is written
      const name = field.name.value.trim(), email = field.email.value.trim(), message = field.message.value.trim();
      if (STORE) {
        button.disabled = true; button.textContent = 'Sending…';
        const saved = await Promise.resolve().then(() => window.__deskSend({ name, email, message })).then(() => true, () => false);
        button.disabled = false; button.textContent = 'Send message';
        if (!saved) { fail.hidden = false; return; }
      } else {
        const mail = `mailto:${MAIL}?subject=${encodeURIComponent('Project enquiry from ' + name)}&body=${encodeURIComponent(`${message}\n\n${name}\n${email}`)}`;
        ask.dataset.mail = mail; location.href = mail;
      }
    }
    show(true); $('#askCopy').focus({ preventScroll: true });
  });
  $('#askCopy').onclick = () => navigator.clipboard.writeText(MAIL).then(() => { $('#askCopy').textContent = 'Copied'; }, () => { $('#askCopy').textContent = MAIL; });
  $('#askAgain').onclick = () => { ask.reset(); $('#askCopy').textContent = 'Copy the address'; show(false); field.name.focus({ preventScroll: true }); };
}

// ---------------------------------------------------------------- the long exposure
// While the camera travels, the scene is drawn once a frame, straight to the screen. Once it rests the page does what a
// camera on a tripod does: it keeps exposing. Each exposure looks through a different point of the lens and lands a
// fraction of a pixel aside, so their mean has real depth of field and clean edges. Glow is added to the mean.
const LENS = 0.009, FIRST = 12;      // lens radius in metres; exposures before the picture is shown
// exposures in a finished picture; none where the graphics chip cannot draw into high-range buffers
const EXPOSURES = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') ? 64 : 0;
const shot = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
const film = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
const lay = new FullScreenQuad(new THREE.MeshBasicMaterial({ map: shot.texture, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, depthTest: false, depthWrite: false, toneMapped: false }));
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.55, 10);      // only the bulb and the hottest glints are bright enough to glow
composer.addPass(new TexturePass(film.texture)); composer.addPass(bloom); composer.addPass(new OutputPass());
const eye = V(0, 0, 0), bufferSize = new THREE.Vector2();
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
function expose() {
  // the lens opens up over the first 28 exposures, so the first picture shown is sharp all over and focus then pulls in
  const n = exposures + 1, turn = halton(n, 2) * 6.2832, out = Math.sqrt(halton(n, 3)) * LENS * Math.min(1, n / 28);
  const ox = Math.cos(turn) * out, oy = Math.sin(turn) * out, focus = pose.far;
  camera.position.copy(eye); camera.translateX(ox); camera.translateY(oy); camera.updateMatrixWorld();
  // slide the picture back so that whatever is at the focus distance stays put, plus the sub-pixel step
  const e = camera.projectionMatrix.elements;
  e[8] += (halton(n, 5) - 0.5) * 2 / bufferSize.x - e[0] * ox / focus;
  e[9] += (halton(n, 7) - 0.5) * 2 / bufferSize.y - e[5] * oy / focus;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  renderer.setRenderTarget(shot); renderer.render(scene, camera);
  lay.material.blendAlpha = 1 / n;                    // the running mean: the new exposure counts for one part in n
  renderer.autoClear = false; renderer.setRenderTarget(film); lay.render(renderer); renderer.autoClear = true;
  renderer.setRenderTarget(null);
  camera.position.copy(eye); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  exposures = n;
}

// ---------------------------------------------------------------- draw
let base = 1, motion = 1;        // two cuts to the pixel count: one that stays, one only while the camera moves
let plain = false;               // true while the screen holds a plain frame of the current size
function resize() {
  const W = innerWidth, H = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * base * motion); renderer.setSize(W, H, false);
  renderer.getDrawingBufferSize(bufferSize);
  shot.setSize(bufferSize.x, bufferSize.y); film.setSize(bufferSize.x, bufferSize.y); composer.setSize(bufferSize.x, bufferSize.y);
  camera.aspect = W / H;
  beat('ledger').shade = W / H > 1.05 ? 0 : 0.8;      // on a tall screen the ledger's words stay, so they need the shade
  // never narrower than 46 degrees across, so the desk still fits on a tall phone
  camera.fov = Math.min(70, Math.max(35, 2 * Math.atan(Math.tan(23 * Math.PI / 180) / camera.aspect) * 180 / Math.PI));
  camera.updateProjectionMatrix();
  for (const b of BEATS) if (b.fit) frameWall(b, W, H);
  if (playing) framePlay(W, H);
  exposures = 0; plain = false;
}
// A stop at the wall (the shelf, or a group on the board) shows rows of small things beside a long block of words. On a
// wide window its camera backs off until the rows fit the part the words leave free, and the picture slides until they
// sit in the middle of that part. On an upright one the words are below, so the rows get the strip between the header
// and the words instead. `fit` is the width and height the rows take up on the wall.
function frameWall(b, W, H) {
  const tall = 2 * Math.tan(camera.fov * Math.PI / 360), across = tall * W / H;
  b.dir ||= b.P.clone().sub(b.T).normalize(); b.aim ||= b.T.y;
  let dist;
  if (W / H > 1.05) {
    const left = (Math.min(52, Math.max(18, 0.04 * W)) + Math.min(500, W) + 24) / W, free = 1 - left - 92 / W;      // where the words end; what is left, less the rail
    dist = Math.max((b.fit.w + 0.03) / free / across, b.fit.h / 0.72 / tall); b.off = left + free / 2 - 0.5;
  } else {
    const head = 76, strip = Math.max(110, blocks[b.block].getBoundingClientRect().top - head - 14);
    dist = Math.max((b.fit.w + 0.05) / across, b.fit.h / (strip / H) / tall); b.offTall = (H / 2 - head - strip / 2) / H;
  }
  dist = Math.min(2.8, dist);
  b.T.y = b.aim + (W / H > 1.05 && b.rise ? Math.max(0, dist - 1.3) * b.rise : 0);      // the shelf from far back: aim higher, so the monitor below stays out of the words
  b.P.copy(b.T).addScaledVector(b.dir, dist); b.P2.copy(b.P).lerp(b.T, 0.05); b.far = dist;
}
// The seat in front of the monitor: as near as the window allows, with the screen in the room between the header and
// the game's words at the bottom.
function framePlay(W, H) {
  const tall = 2 * Math.tan(camera.fov * Math.PI / 360), across = tall * W / H;
  const head = 76, strip = Math.max(120, blocks.play.getBoundingClientRect().top - head - 22);
  // never further back than 1.25 m: the chair stands behind that; a narrow phone then shows the screen from edge to edge
  const dist = Math.min(1.25, Math.max((SCR.w + 0.06) / Math.min(0.94, 1 - (W > 760 ? 110 : 16) / W) / across, (SCR.h + 0.05) / (strip / H) / tall));
  PLAY.pos.copy(screenMid).addScaledVector(screenOut, dist); PLAY.far = dist; PLAY.lift = (H / 2 - head - strip / 2) / H;
}
// everything but the drawing: the camera and the words for this point of the story, the ledger's turning page, the pointer
function step(t, s, mx, my) {
  setClock(); story(s, mx, my); eye.copy(camera.position);
  if (!playing && !reading && hover < 0 && t - turned > 5) { turned = t; picked = (picked + 1) % P.length; drawLedger(); }
  if (mouse.dirty) pick();
}
function drawPlain(t) { moveDust(t); renderer.render(scene, camera); exposures = 0; plain = true; }
let seen = false, began = 0;      // whether the opening picture has made way for the live one; when the room was ready
let last = performance.now(), sSmooth = 0, slow = 0, pace = 16, switched = 0, was3 = [NaN, NaN, NaN, NaN];
function tick(now) {
  const gap = now - last, dt = Math.min(0.05, gap / 1000), t = now / 1000; last = now;
  const s = scrollY / innerHeight;
  sSmooth += (s - sSmooth) * (reduced ? 1 : 1 - Math.exp(-dt * 6)); if (Math.abs(s - sSmooth) < 0.0005) sSmooth = s;
  for (const [k, sk] of [['x', 'sx'], ['y', 'sy']]) { mouse[sk] += (mouse[k] - mouse[sk]) * (1 - Math.exp(-dt * 4)); if (Math.abs(mouse[k] - mouse[sk]) < 0.003) mouse[sk] = mouse[k]; }
  if (playing && Math.abs(scrollY - playAt) > innerHeight * 0.05) stop();      // scrolling on leaves the game
  const goal = playing ? 1 : 0; if (playK !== goal) playK = reduced ? goal : Math.min(1, Math.max(0, playK + Math.sign(goal - playK) * dt / 0.95));
  const calm = 1 - smooth(playK), mx = reduced ? 0 : mouse.sx * calm, my = reduced ? 0 : mouse.sy * calm;      // in front of the monitor the picture holds still
  const still = sSmooth === was3[0] && mx === was3[1] && my === was3[2] && playK === was3[3];
  was3 = [sSmooth, mx, my, playK];
  step(t, sSmooth, mx, my);
  if (!still) {
    // travelling: one plain frame; a slow graphics chip draws two thirds of the pixels until the camera rests
    if (motion === 1) pace += (Math.min(gap, 100) - pace) * 0.05;
    if (motion === 1 && pace > 24 && now - switched > 300) { motion = 0.66; switched = now; resize(); }
    drawPlain(t);
    // one that can't hold 20 frames a second even so gets fewer pixels for good
    slow = gap > 50 ? slow + 1 : 0;
    if (slow > 40 && base > 0.6) { slow = 0; base *= 0.8; resize(); drawPlain(t); }      // a resize empties the canvas, so draw at once
  } else if (motion !== 1) { motion = 1; switched = now; resize(); drawPlain(t); }      // at rest: every pixel again
  else if (!plain) { drawPlain(t); if (showing()) showClip(now); }
  else if (exposures < EXPOSURES) { expose(); if (exposures >= FIRST) { composer.render(); if (showing()) showClip(now); } }
  // the picture is finished and a clip is running: its next frame, 30 times a second, over that picture
  else if (showing() && !clip.paused && now - clipDrawn > 32) { if (EXPOSURES) composer.render(); else { moveDust(t); renderer.render(scene, camera); } showClip(now); }
  // the opening picture goes once the live one is as good, or the visitor has moved on, or it has waited long enough
  if (!seen && (exposures >= FIRST || !EXPOSURES || sSmooth > 0.02 || now - began > 4000)) { seen = true; document.body.classList.add('seen'); setTimeout(() => $('#first').remove(), 900); }
  requestAnimationFrame(tick);
}

drawLedger(); resize(); addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (!document.hidden) plain = false; });      // a tab coming back may have lost its picture: draw it again
if (fontsLate) fonts.then(() => { drawCard(); drawAbout(); drawLedger(); drawClock(); for (const c of cases) c.draw(); for (const q of pins) q.draw(); for (const draw of strips) draw(); });
const generated = await loadModels();
for (const q of pins) q.load();      // the board's covers come after the models: the board is out of the opening shot
if (generated.length) $('#tag').textContent = (SITE ? '' : 'Mockup. ') + (generated.length === Object.keys(SLOTS).length ? 'Props generated with Tripo.' : `${generated.length} of ${Object.keys(SLOTS).length} props are generated models.`);
bakeContacts(); arrived();
if (location.hash === '#bake') {         // tools/bake_room_light.py asks for the room's light map through this
  const { bakeRoomLight } = await import('./bake.js');
  window.__bakeRoomLight = () => bakeRoomLight({ THREE, FullScreenQuad, renderer, scene, lookAround, size: LIGHT.size });
} else if (!(await loadRoomLight())) lookAround();
arrived(); buildHot();
window.__desk = { THREE, scene, camera, renderer, props, BEATS, total, bloom, get exposures() { return exposures; }, get clipOn() { return showing(); }, get clipFile() { return clip.getAttribute('src') ? clipFile : ''; },
  show(slug) { const g = G.find((x) => x.slug === slug) || B.find((x) => x.slug === slug) || prod.find((x) => x.slug === slug); if (g) play(g); else stop(); playK = g ? 1 : 0; } };      // for stills: a game on the monitor, camera already there
// The recorder's hook: one frame of the story at a time. With `n` exposures it is the picture the page builds at rest;
// with n below zero nothing is drawn. It answers with what the ledger shows, so the recorder can tell when that changes.
if (CAPTURE) window.__frame = (t, p, mx = 0, my = 0, at = null, n = 0) => {
  if (at) point({ clientX: at[0] * innerWidth, clientY: at[1] * innerHeight });
  step(t, p * total, mx, my);
  if (n > 1 && EXPOSURES) {
    if (exposures === 0 || exposures > n) { moveDust(t); exposures = 0; }      // a picture already under way just gets the exposures it lacks
    while (exposures < n) expose();
    composer.render();
  } else if (n >= 0) drawPlain(t);
  if (n >= 0 && showing()) showClip(rolledAt + 1000);
  return picked + '|' + hover;
};
step(0, CAPTURE ? 0 : scrollY / innerHeight, 0, 0);
// Build the shaders off the main thread (several seconds saved on this PC): once as the plain frames need them,
// once as the exposures do, which draw into a buffer and so use different ones.
await renderer.compileAsync(scene, camera); arrived();
if (EXPOSURES) { renderer.setRenderTarget(shot); await renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); }
drawPlain(0);
// The room is in. Until now the visitor has been looking at a finished picture of this same opening shot (index.html
// lays it out to match this camera for any window), with the page held at the top; the track gives the page its length.
$('#track').style.height = (total + 1) * 100 + 'vh';
hint.textContent = 'Scroll to sit down at the desk.';
document.body.classList.add('ready');
if (CAPTURE) document.body.classList.add('seen'); else { began = performance.now(); requestAnimationFrame(tick); route(location.hash, true); }
