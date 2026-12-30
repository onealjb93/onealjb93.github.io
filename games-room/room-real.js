/* The Games Room — THE GREAT ROOM, REBUILT ON OPEN-SOURCE FOUNDATIONS
   (2026-12-19). Johnny's ruling: the hand-rolled low-poly room and its
   photograph-on-a-cylinder were the wrong track. This module keeps the
   proven interaction layer of room-great.js whole — the host contract,
   free-yaw turning with the centre-drag fix, hold-to-walk, every
   station, the snowboard and its proven return, the telescopes, the
   Disc's flight — and replaces the visual world underneath it:

   - LIGHT: a real golden-hour HDRI (Poly Haven qwantani_sunset_puresky,
     CC0) PMREM'd into scene.environment, so every material is lit by
     the sky it sits in; the three.js Sky atmosphere (MIT) overhead;
     one warm sun with real shadow maps raking through the glass.
   - GROUND: real terrain — a ridged simplex-fBm heightfield (the
     simplex-noise library, MIT) carving a true valley: the lawn shelf,
     walls rising on both sides, a hazy ridge across the far end.
     No photograph wrap, no bands, no horizon seam; warm fog blends
     ridge into sky. Instanced firs forest the slopes.
   - MATERIALS: photoscanned PBR (Poly Haven, CC0) — oak plank floor,
     rustic stone hearth, timber beams.
   - GLASS: near-frameless, per the approved mock — wide panes, thin
     bronze frames, the centre door gap, and glass returns wrapping
     both corners so the room opens sideways too.

   The contract (game-house-redesign-mock) is unchanged: seven metres
   of air, the Disc at life size as the main event filling the glass,
   the telescope five to eight feet from its rim. */

import * as THREE from 'three';
import { GLTFLoader } from './loaders/GLTFLoader.js';
import { DRACOLoader } from './loaders/DRACOLoader.js';
import { KTX2Loader } from './loaders/KTX2Loader.js';
import { makePorchTelescope } from './telescope.js';
import { Sky } from './loaders/Sky.js';
import { RGBELoader } from './loaders/RGBELoader.js';
import { createNoise2D } from './libs/simplex-noise.module.js';
import { mergeGeometries } from './utils/BufferGeometryUtils.js';

const params = new URLSearchParams(location.search);
const STILL = params.has('still');
const t0 = performance.now();
window.__roomStats = { loadMs: null, fps: 0, frames: 0, errors: [] };
window.addEventListener('error', e => window.__roomStats.errors.push(String(e.message || e.error)));

/* THE HOST HANDSHAKE (the contract the room has always honoured):
   readiness is signalled from the module's own load path, fire-once
   and independent of hostActive — the host answers with showRoom,
   which is where setHostActive(true) is granted. The timer is the
   never-trap guarantee: if anything stalls, the veil still lifts
   and the room renders whatever has arrived when it arrives. */
let readySignalled = false;
function signalReady() {
  if (readySignalled) return;
  readySignalled = true;
  window.__roomStats.loadMs = Math.round(performance.now() - t0);
  window.__roomReady = true;
  if (window.__roomHost && window.__roomHost.roomReady) window.__roomHost.roomReady();
  /* warm the space layer in the background once the room is up:
     its textures decode while the visitor looks around, not in
     the first seconds of the flight (it builds on demand anyway) */
  setTimeout(() => { try { buildSpaceLayer(); } catch (e) { /* on demand at the Disc */ } }, 5000);
}
setTimeout(signalReady, 8000);

/* PAGE SCROLL LOCK (the one-screen law): the host locks <html>
   (gr-lock) while the room is up, but the Build B gate measured
   the window still scrolling to y=600 on window.scrollTo — and a
   dedicated probe (probe-scroll2.js) proved overflow values do
   not bite on this document at all: hidden and even clip, on body
   and html together, all still landed at y=600. The lock that
   holds is the fixed body: while the room is seated the body is
   position:fixed at the current scroll offset (the document has
   nothing left to scroll; the room canvas stays exactly
   fullscreen — probed), and dispose hands the page its own
   styles and scroll position back. */
let savedBodyLock = null;
function lockPageScroll() {
  if (savedBodyLock !== null || !document.body) return;
  const b = document.body, s = b.style;
  savedBodyLock = {
    position: s.position, top: s.top, left: s.left, right: s.right, width: s.width,
    y: window.scrollY || 0,
  };
  s.position = 'fixed';
  s.top = (-savedBodyLock.y) + 'px';
  s.left = '0';
  s.right = '0';
  s.width = '100%';
}
function unlockPageScroll() {
  if (savedBodyLock === null) return;
  const b = document.body, s = b.style, saved = savedBodyLock;
  savedBodyLock = null;
  if (b) {
    s.position = saved.position; s.top = saved.top; s.left = saved.left;
    s.right = saved.right; s.width = saved.width;
  }
  window.scrollTo(0, saved.y);
}

/* canvas and renderer are `let` (the Slice 0 revive contract: a game
   that took the room's context returns to a fresh renderer over the
   retained scene — see reviveForReturn below). */
let canvas = document.getElementById('gr-canvas');
/* PHONE PROFILE (Phase A C1, 2026-12-30): the served build ran a
   DPR≤2 MSAA buffer (786×1704 on the iPhone 15 Pro) plus a 2K HDRI
   and 2K space textures, and WebKit killed the page repeatedly
   ("A problem repeatedly occurred"). The phone profile caps the
   pixel ratio at 1.5, turns MSAA off, and loads the 1K HDRI —
   the saved residency is spent protecting the Disc's env read
   (see the HDRI load below). Desktop keeps the settled profile. */
const PHONE_PROFILE = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || Math.min(innerWidth, innerHeight) <= 480;
let renderer = new THREE.WebGLRenderer({ canvas, antialias: !PHONE_PROFILE, powerPreference: 'high-performance' });
const MAX_ANISO = Math.min(4, renderer.capabilities.getMaxAnisotropy());
/* adaptive resolution (performance pass, 2026-12-24; gesture
   guard 2026-12-25): start at the settled cap of 2; if the frame
   rate stays under 26 for three straight seconds, step the render
   scale down toward 1.25 until the room runs smooth — but only
   while the visitor is not touching anything, because the resize
   reallocates the drawing buffer and glitched Johnny's walks.
   A device that holds the rate never steps down. The scene, the
   light and the layout do not change — only the raster scale
   the phone is asked to fill. */
let prLevel = Math.min(devicePixelRatio || 1, PHONE_PROFILE ? 1.5 : 2), lowFpsWindows = 0;
renderer.setPixelRatio(prLevel);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
/* the sun never moves and the only shadow-caster that ever moves
   is the Disc: the shadow map re-renders only when it can have
   changed — the loop sets needsUpdate on the first frames, while
   a glide or the flight is moving, and whenever a model lands
   (shadowDirty). Standing still, the room stops paying for a
   second full render of every caster on every frame. */
renderer.shadowMap.autoUpdate = false;

const scene = new THREE.Scene();
/* warm haze: the valley's air. The Sky dome is the background;
   fog blends the far ridges into its horizon colour. */
scene.fog = new THREE.Fog(0xdcc7a8, 55, 430);

/* FOV LAW (settled 2026-11-28, carried over whole): the camera holds
   the blueprint photograph's horizontal field (104.65°) at every
   aspect in 'home' mode; station close-ups keep their 43°. */
const PHOTO_HFOV = 2 * Math.atan(18 / 13.9);
const STATION_VFOV = 43;
let fovMode = 'home';
function vfovFor(mode) {
  const a = innerWidth / innerHeight;
  if (mode === 'station') return STATION_VFOV;
  return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(PHOTO_HFOV / 2) / a));
}
let fovGoal = vfovFor('home');
const camera = new THREE.PerspectiveCamera(fovGoal, innerWidth / innerHeight, 0.05, 2600);
let skyU = null; /* the Sky shader's uniforms, captured in buildSkyValley for the flight's day-to-night climb */
function fitFov() {
  camera.aspect = innerWidth / innerHeight;
  fovGoal = vfovFor(fovMode);
  camera.fov = fovGoal;
  camera.updateProjectionMatrix();
}
fitFov();

/* the room is a place, not a document: no callout, no selection */
{
  const roomEl = document.getElementById('gr-room') || canvas;
  const st = document.createElement('style');
  st.id = 'gr-injected-callout-style';
  st.textContent = '#gr-room, #gr-room * { -webkit-touch-callout: none !important; -webkit-user-select: none !important; user-select: none !important; }';
  document.head.appendChild(st);
  const swallow = e => e.preventDefault();
  roomEl.addEventListener('contextmenu', swallow);
  roomEl.addEventListener('selectstart', swallow);
  roomEl.addEventListener('dragstart', swallow);
}

/* ---------------- lights ----------------
   One warm sun low over the valley, raking through the glass with
   real shadows (the mock's long light pools on the oak); the HDRI
   below does the ambient work a painted fill used to fake. Small
   pools stay: the fire, the desk lamp, the snowboard's light. */
const SUN_DIR = new THREE.Vector3(38, 17, 52);
const hemiLight = new THREE.HemisphereLight(0xdfe9f2, 0x5a4632, 0.35);
scene.add(hemiLight);
const sunLight = new THREE.DirectionalLight(0xffbe78, 3.4);
sunLight.position.copy(SUN_DIR);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.left = -32; sunLight.shadow.camera.right = 32;
sunLight.shadow.camera.top = 32; sunLight.shadow.camera.bottom = -32;
sunLight.shadow.camera.near = 10; sunLight.shadow.camera.far = 180;
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.03;
sunLight.target.position.set(0, 0, 4);
scene.add(sunLight);
scene.add(sunLight.target);
const fillLight = new THREE.DirectionalLight(0xcfdce8, 0.25);
fillLight.position.set(10, 14, -18);
scene.add(fillLight);
const fireLight = new THREE.PointLight(0xff7a26, 12, 8, 1.8);
fireLight.position.set(-6.9, 0.9, 0.6);
scene.add(fireLight);
const boardLight = new THREE.PointLight(0xffd9a0, 7, 6.5, 1.8);
boardLight.position.set(-6.2, 2.3, 3.35);
scene.add(boardLight);
const deskLight = new THREE.PointLight(0xffd9a8, 5, 5.5, 1.8);
deskLight.position.set(6.6, 1.7, -1.0);
scene.add(deskLight);

/* the environment every material reflects and is lit by: a real
   golden-hour sky, photographed (Poly Haven, CC0), PMREM'd once at
   load. The painted equirect below stays as the fallback if the
   HDRI cannot load — the room never waits on it either way. */
function envTexture() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const g = cv.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 150);
  sky.addColorStop(0, '#5d8abd'); sky.addColorStop(0.62, '#a9c0d5'); sky.addColorStop(1, '#dde2e4');
  g.fillStyle = sky; g.fillRect(0, 0, 512, 150);
  const sun = g.createRadialGradient(302, 90, 2, 302, 90, 46);
  sun.addColorStop(0, 'rgba(255,246,218,0.98)'); sun.addColorStop(0.35, 'rgba(255,240,200,0.55)'); sun.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = sun; g.fillRect(0, 0, 512, 200);
  g.fillStyle = 'rgba(242,245,240,0.55)'; g.fillRect(0, 143, 512, 12);
  const gnd = g.createLinearGradient(0, 150, 0, 256);
  gnd.addColorStop(0, '#67754f'); gnd.addColorStop(0.4, '#43513b'); gnd.addColorStop(1, '#2b3423');
  g.fillStyle = gnd; g.fillRect(0, 150, 512, 106);
  const tex = new THREE.CanvasTexture(cv);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const ENV = envTexture();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromEquirectangular(ENV).texture;
/* the Disc's own environment target: the PMREM texture is assigned
   DIRECTLY as the hull material's envMap, so the Disc keeps its
   polished-stainless mirror read from the loaded HDRI itself and
   never depends on scene.environment alone. No extra residency —
   it is the same PMREM target the scene uses. */
let discEnvTex = null;
new RGBELoader().load(new URL(PHONE_PROFILE ? './assets-real/qwantani_sunset_puresky_1k.hdr' : './assets-real/qwantani_sunset_puresky_2k.hdr', import.meta.url).href,
  tex => {
    const rt = pmrem.fromEquirectangular(tex);
    scene.environment = rt.texture;
    discEnvTex = rt.texture;
    try { if (discGroup && discGroup.userData.hullMat) discGroup.userData.hullMat.envMap = discEnvTex; } catch (e) { /* hull picks discEnvTex up at build */ }
    tex.dispose();
  }, undefined, () => { /* fallback already in place */ });


/* the standard loader factory (Draco + KTX2), as the room's
   pipeline settled it — the furniture and firs are real PBR models
   from the repo's own furniture library (Poly Haven, CC0) */
function makeGLTFLoader() {
  const draco = new DRACOLoader();
  draco.setDecoderPath(new URL('./loaders/draco/', import.meta.url).href);
  const ktx2 = new KTX2Loader();
  ktx2.setTranscoderPath(new URL('./loaders/basis/', import.meta.url).href);
  ktx2.detectSupport(renderer);
  const l = new GLTFLoader();
  l.setDRACOLoader(draco);
  l.setKTX2Loader(ktx2);
  return l;
}
const modelCache = new Map();
function loadModel(file) {
  if (!modelCache.has(file)) {
    modelCache.set(file, new Promise(res => {
      makeGLTFLoader().load(new URL('./furniture/' + file, import.meta.url).href,
        g => res(g.scene), undefined, () => res(null));
    }));
  }
  /* one fetch and one parse per file, however many stands plant
     it: every caller receives its own clone over shared geometry
     and textures (the fir was being fetched and parsed 3 times) */
  return modelCache.get(file).then(s => (s ? s.clone() : null));
}

/* soft radial contact shadow (the room's convention) */
function radialTex(inner, outer) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}
const BLOB_TEX = radialTex('rgba(24,16,7,0.9)', 'rgba(24,16,7,0)');
/* ground decals (the contact shadows) live in their own group so
   the space climb can hide the whole ground dressing together —
   a shadow blob hanging in space is the same defect as the
   terrain slab it sits on (2026-12-28) */
const decalGroup = new THREE.Group();
scene.add(decalGroup);
function blob(r, x, y, z, op) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2),
    new THREE.MeshBasicMaterial({ map: BLOB_TEX, transparent: true, opacity: op == null ? 0.85 : op, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.renderOrder = 1;
  decalGroup.add(m);
  return m;
}

/* ---------------- generated skins (canvas textures) ---------------- */
function canvasTex(w, h, draw, rx, ry) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (rx) tex.repeat.set(rx, ry || rx);
  tex.anisotropy = MAX_ANISO;
  return tex;
}
let seed = 1234567;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/* oak planks — the floor: long boards, grain streaks, butt joints */
const oakFloorTex = canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#a97d50'; g.fillRect(0, 0, w, h);
  const rows = 8, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const tone = 0.92 + rnd() * 0.16;
    g.fillStyle = `rgb(${169 * tone | 0},${125 * tone | 0},${80 * tone | 0})`;
    g.fillRect(0, r * rh, w, rh - 2);
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = `rgba(90,58,28,${0.05 + rnd() * 0.10})`;
      g.lineWidth = 1 + rnd() * 1.6;
      g.beginPath();
      const y = r * rh + rnd() * rh;
      g.moveTo(0, y);
      g.bezierCurveTo(w * 0.3, y + (rnd() - 0.5) * 5, w * 0.7, y + (rnd() - 0.5) * 5, w, y);
      g.stroke();
    }
    const jx = rnd() * w;
    g.fillStyle = 'rgba(70,44,20,0.55)'; g.fillRect(jx, r * rh, 2, rh - 2);
    g.fillStyle = 'rgba(60,38,18,0.8)'; g.fillRect(0, r * rh + rh - 2, w, 2);
  }
}, 3, 3);
/* oak joinery panels — the Desk wall: framed panels in the same oak */
const oakPanelTex = canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#b08254'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) {
    g.strokeStyle = `rgba(96,62,30,${0.04 + rnd() * 0.07})`;
    g.lineWidth = 1 + rnd() * 1.5;
    const x = rnd() * w;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (rnd() - 0.5) * 14, h); g.stroke();
  }
  const cols = 3, rows = 3, cw = w / cols, ch = h / rows;
  for (let cx = 0; cx < cols; cx++) for (let cy = 0; cy < rows; cy++) {
    const x = cx * cw, y = cy * ch, m = 20;
    g.strokeStyle = 'rgba(74,46,20,0.85)'; g.lineWidth = 5;
    g.strokeRect(x + m, y + m, cw - 2 * m, ch - 2 * m);
    g.strokeStyle = 'rgba(226,186,138,0.5)'; g.lineWidth = 2;
    g.strokeRect(x + m + 6, y + m + 6, cw - 2 * m - 12, ch - 2 * m - 12);
  }
}, 2, 1);
/* matte stone — hearth, terrace, piers: big soft blocks */
const stoneTex = canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#9a917f'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = `rgba(${60 + rnd() * 60 | 0},${55 + rnd() * 55 | 0},${45 + rnd() * 45 | 0},${0.05 + rnd() * 0.08})`;
    g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 4 + rnd() * 30, 3 + rnd() * 18, rnd() * 3, 0, 7); g.fill();
  }
  g.strokeStyle = 'rgba(52,46,36,0.55)'; g.lineWidth = 4;
  const rows = 3, rh = h / rows;
  for (let r = 0; r <= rows; r++) { g.beginPath(); g.moveTo(0, r * rh); g.lineTo(w, r * rh); g.stroke(); }
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * w / 4;
    for (let cx = 0; cx < 3; cx++) { g.beginPath(); g.moveTo(off + cx * w / 2, r * rh); g.lineTo(off + cx * w / 2, (r + 1) * rh); g.stroke(); }
  }
}, 2, 2);
/* pale gravel — the garden path's own skin (YARD PASS, 2026-12-19):
   dense small stones and soft wear, with the edges shaded so the
   ribbon reads as a path underfoot, not a strip of the wall stone
   it used to borrow. The ribbon's u runs across its width. */
const gravelTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#b3a68c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    g.fillStyle = `rgba(${120 + rnd() * 60 | 0},${108 + rnd() * 52 | 0},${84 + rnd() * 40 | 0},${0.04 + rnd() * 0.07})`;
    g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 6 + rnd() * 26, 4 + rnd() * 18, rnd() * 3, 0, 7); g.fill();
  }
  const STONE = ['#9a8d74', '#c9bda2', '#8a7c64', '#d6cbb2', '#6f6350', '#bfb198'];
  for (let i = 0; i < 11000; i++) {
    g.fillStyle = STONE[(rnd() * STONE.length) | 0];
    g.globalAlpha = 0.25 + rnd() * 0.4;
    g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 0.6 + rnd() * 1.9, 0.5 + rnd() * 1.4, rnd() * 3, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
  const edge = g.createLinearGradient(0, 0, w, 0);
  edge.addColorStop(0, 'rgba(74,64,44,0.38)'); edge.addColorStop(0.07, 'rgba(74,64,44,0)');
  edge.addColorStop(0.93, 'rgba(74,64,44,0)'); edge.addColorStop(1, 'rgba(74,64,44,0.38)');
  g.fillStyle = edge; g.fillRect(0, 0, w, h);
});
/* grass blades — the tuft card (YARD PASS): strokes fanned from a
   root point, alpha everywhere else; the tuft material cuts on
   alpha so a crossed pair of cards reads as a grass clump. */
const tuftTex = canvasTex(256, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  const BLADE = ['#44603a', '#55703f', '#688550', '#3a5530', '#77955c'];
  for (let i = 0; i < 110; i++) {
    const bx = w * 0.5 + (rnd() - 0.5) * w * 0.36;
    const tipX = bx + (rnd() - 0.5) * w * 0.55;
    const tipY = h * (0.02 + rnd() * 0.38);
    const wd = 2.2 + rnd() * 3.2;
    g.fillStyle = BLADE[(rnd() * BLADE.length) | 0];
    g.globalAlpha = 0.75 + rnd() * 0.25;
    g.beginPath();
    g.moveTo(bx - wd / 2, h);
    g.quadraticCurveTo(bx + (tipX - bx) * 0.3, h * 0.55, tipX, tipY);
    g.quadraticCurveTo(bx + (tipX - bx) * 0.3 + wd * 0.4, h * 0.55, bx + wd / 2, h);
    g.fill();
  }
  g.globalAlpha = 1;
});
/* cream plaster — the quiet walls */
const plasterTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#e9e0cd'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(${170 + rnd() * 50 | 0},${155 + rnd() * 45 | 0},${125 + rnd() * 40 | 0},${0.05 + rnd() * 0.06})`;
    g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 3 + rnd() * 16, 2 + rnd() * 10, rnd() * 3, 0, 7); g.fill();
  }
}, 3, 2);
/* lawn ground cover — blotched greens in the valley photograph's palette.
   One painted canvas, two texture views (the lawn and the far apron
   read the same skin at different scales). */
const groundCanvas = (() => {
  /* 2048 since the placement pass, with two finer scales of
     blotching under the broad patches: at the lawn seats the
     ground is a metre or two away, and the old 1024 canvas read
     as flat mottle there. Same palette, same character. */
  const S = 2048;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#52624a'; g.fillRect(0, 0, S, S);
  const PALETTE = ['#42503a', '#66754e', '#71806a', '#6b5b43', '#7c8464', '#4d5c3e'];
  const blotch = (n, rMin, rMax, aMin, aMax) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = PALETTE[(rnd() * PALETTE.length) | 0];
      g.globalAlpha = aMin + rnd() * (aMax - aMin);
      const r = rMin + rnd() * (rMax - rMin);
      g.beginPath();
      g.ellipse(rnd() * S, rnd() * S, r, r * (0.4 + rnd() * 0.6), rnd() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
  };
  blotch(2800, 10, 120, 0.05, 0.16);   /* the broad patches (the old scale) */
  blotch(5200, 2.5, 16, 0.05, 0.19);   /* mid grain */
  blotch(11000, 0.7, 2.6, 0.05, 0.21); /* speckle */
  /* YARD PASS (2026-12-19, Johnny's amendment 2): the ground at
     your feet — thousands of short blade strokes in the palette's
     darks and lights, so the lawn carries grass-scale variation
     at standing distance, not just mottle. At the lawn's repeat
     (10 over 96 m) a 3–6 px stroke is a 1.5–3 cm blade clump. */
  const BLADE = ['#3a4a30', '#5d7046', '#7d9160', '#2f4028', '#687a4e'];
  for (let i = 0; i < 15000; i++) {
    g.strokeStyle = BLADE[(rnd() * BLADE.length) | 0];
    g.globalAlpha = 0.14 + rnd() * 0.20;
    g.lineWidth = 1 + rnd() * 1.4;
    const x = rnd() * S, y = rnd() * S, len = 2.5 + rnd() * 4, tilt = (rnd() - 0.5) * 2.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + tilt, y - len); g.stroke();
  }
  g.globalAlpha = 1;
  return cv;
})();
function groundTexture(rep) {
  const t = new THREE.CanvasTexture(groundCanvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
  t.repeat.set(rep, rep);
  t.anisotropy = MAX_ANISO;
  return t;
}
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* simplex terrain noise (simplex-noise by Jonas Wagner, MIT):
   fBm for rolling detail, ridged fBm for the crests. One seeded
   field, so the mesh, the walker's feet and the fir scatter all
   read the same mountain. */
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const noise2D = createNoise2D(mulberry32(20261219));
function fbm2(x, z, oct) {
  let a = 0.5, f = 1, s = 0, norm = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2D(x * f, z * f); norm += a; a *= 0.5; f *= 2.03; }
  return s / norm;
}
function ridge2(x, z, oct) {
  let a = 0.55, f = 1, s = 0, norm = 0;
  for (let i = 0; i < oct; i++) { const n = 1 - Math.abs(noise2D(x * f, z * f)); s += a * n * n; norm += a; a *= 0.5; f *= 2.11; }
  return s / norm;
}

/* the ground's own height function — the mesh and the walker's feet
   read the same numbers, so the ground you see is the ground you
   stand on. The lawn shelf and its gentle fall south are the room's
   settled ground (every seat, the path, the Disc read them); beyond
   them the valley itself rises: ridged walls on both sides, a high
   ridge across the far end, a gentler rise behind the house. */
function terrainY(x, z) {
  let y = -0.9 * sstep(12, 22, z) - 2.3 * sstep(26, 48, z);
  const und = Math.sin(x * 0.16 + z * 0.05) * 0.28 + Math.cos(z * 0.11 - x * 0.05) * 0.20;
  y += und * sstep(16, 30, z);
  y += 1.5 * sstep(15, 32, Math.abs(x)) * sstep(15, 28, z);
  const side = sstep(46, 155, Math.abs(x));
  const end = sstep(75, 215, z);
  const back = sstep(60, 170, -z);
  const mask = Math.max(side, end, back * 0.6);
  if (mask > 0.001) {
    const wx = x + 10 * fbm2(x * 0.008 + 7.3, z * 0.008, 2);
    const wz = z + 10 * fbm2(x * 0.008, z * 0.008 + 3.1, 2);
    const r = ridge2(wx * 0.0045, wz * 0.0045, 4);
    const roll = fbm2(wx * 0.006 + 31.7, wz * 0.006, 3) * 0.5 + 0.5;
    const shape = 0.45 * Math.pow(r, 1.6) + 0.55 * roll;
    y += mask * mask * (24 + 52 * shape) + mask * 4 * fbm2(x * 0.035, z * 0.035, 3);
  }
  return y;
}

/* the valley's ground dressing — lawn, terrain, forest, path,
   lamps, tufts — gathered in one group so the climb can fade the
   whole ground away as the world becomes space (2026-12-28: from
   the high hold the terrain plane read as a green square slab
   floating over the Earth in Johnny's recording). applyEnv owns
   the fade; valleyMat registers a material for it. */
let valleyGroup = null;
const valleyFadeMats = [];
function valleyMat(m) { m.userData.baseOp = m.opacity; m.userData.baseTransparent = m.transparent; valleyFadeMats.push(m); return m; }

/* ---------------- the environment ----------------
   A real sky and a real valley. The Sky atmosphere (three.js, MIT)
   carries the sun the light rig uses; the ground is one heightfield
   — the near lawn the room already walked, running out into ridged
   terrain that rises on both sides and across the far end, coloured
   by height, slope and forest noise, and hazed by the fog into the
   horizon. Firs forest the slopes. Nothing out there is a picture. */
{
  const sky = new Sky();
  sky.scale.setScalar(1400);
  const su = sky.material.uniforms;
  skyU = su;
  su.turbidity.value = 6.5;
  su.rayleigh.value = 1.8;
  su.mieCoefficient.value = 0.007;
  su.mieDirectionalG.value = 0.8;
  su.sunPosition.value.copy(SUN_DIR).normalize();
  scene.add(sky);
  valleyGroup = new THREE.Group();
  scene.add(valleyGroup);

  /* the near lawn: shaped ground, walkable, the path's home.
     It starts at the terrace's edge — never under the room. */
  const lawnGeo = new THREE.PlaneGeometry(96, 59, 96, 59);
  lawnGeo.rotateX(-Math.PI / 2);
  {
    const p = lawnGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i) + 37.4;
      p.setXYZ(i, x, terrainY(x, z), z);
    }
    lawnGeo.computeVertexNormals();
  }
  const lawn = new THREE.Mesh(lawnGeo, valleyMat(new THREE.MeshStandardMaterial({ map: groundTexture(10), color: 0x93b374, roughness: 1, metalness: 0 })));
  lawn.position.z = 0;
  valleyGroup.add(lawn);
  lawn.receiveShadow = true;

  /* the far terrain: the same heightfield, one mesh to the fog.
     Under the near lawn it dips a hand's breadth so the two skins
     never fight; everywhere else it IS the ground — valley walls,
     the far ridge, the rise behind the house. */
  const terGeo = new THREE.PlaneGeometry(760, 760, 150, 150);
  terGeo.rotateX(-Math.PI / 2);
  {
    const p = terGeo.attributes.position;
    const xs = new Float32Array(p.count), ys = new Float32Array(p.count), zs = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i) + 40;
      let y = terrainY(x, z);
      if (Math.abs(x) < 52 && z > -14 && z < 70) y = Math.min(y, -0.35);
      xs[i] = x; ys[i] = y; zs[i] = z;
      p.setXYZ(i, x, y, z);
    }
    terGeo.computeVertexNormals();
    const nrm = terGeo.attributes.normal;
    const cGrass = new THREE.Color(0x5f7a3e), cMeadow = new THREE.Color(0x77894c),
      cForest = new THREE.Color(0x39512c), cRock = new THREE.Color(0x776c5e), cHigh = new THREE.Color(0x93a48f);
    const cols = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = xs[i], y = ys[i], z = zs[i];
      c.copy(cGrass).lerp(cMeadow, Math.max(0, Math.min(1, fbm2(x * 0.05, z * 0.05, 2) * 0.5 + 0.5)));
      const forest = fbm2(x * 0.02 + 11.7, z * 0.02 + 4.2, 3);
      if (forest > 0.10) c.lerp(cForest, Math.min(1, (forest - 0.10) * 2.4) * sstep(1.5, 9, y + 3.2));
      const slope = 1 - nrm.getY(i);
      if (slope > 0.30) c.lerp(cRock, Math.min(1, (slope - 0.30) * 1.8));
      if (y > 55) c.lerp(cHigh, sstep(55, 90, y) * 0.45);
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    terGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
  const terrain = new THREE.Mesh(terGeo, valleyMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 })));
  terrain.frustumCulled = false;
  valleyGroup.add(terrain);

  /* the forest: one cheap fir (~150 tris, vertex-coloured) instanced
     across the slopes — the detailed GLB firs stay in the near field
     where the eye can judge them. */
  {
    const paint = (geo, hex) => {
      const col = new THREE.Color(hex), n = geo.attributes.position.count, arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return geo;
    };
    const trunk = new THREE.CylinderGeometry(0.09, 0.15, 1.3, 6); trunk.translate(0, 0.65, 0);
    const tiers = [[2.7, 2.7, 1.4, 0x2c4423], [2.05, 2.4, 3.0, 0x31491f], [1.4, 2.1, 4.5, 0x2c4423], [0.72, 1.7, 5.9, 0x374d24]];
    const parts = [paint(trunk, 0x4a3826)];
    for (const [r, h, yb, hex] of tiers) { const cone = new THREE.ConeGeometry(r, h, 8); cone.translate(0, yb + h / 2, 0); parts.push(paint(cone, hex)); }
    const firGeo = mergeGeometries(parts);
    const firMat = valleyMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
    const spots = [];
    let tries = 0;
    while (spots.length < 240 && tries < 8000) {
      tries++;
      const x = (rnd() * 2 - 1) * 300, z = rnd() * 340 - 70;
      const y = terrainY(x, z);
      if (y < 3 || y > 58) continue;
      if (Math.abs(x) < 27 && z > -12 && z < 62) continue;
      if (Math.hypot(x - 0.8, z - 12) < 12) continue;
      const sl = Math.max(Math.abs(terrainY(x + 2.5, z) - y), Math.abs(terrainY(x, z + 2.5) - y)) / 2.5;
      if (sl > 1.05) continue;
      spots.push([x, y, z]);
    }
    const firs = new THREE.InstancedMesh(firGeo, firMat, spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const tint = new THREE.Color();
    spots.forEach(([x, y, z], i) => {
      const s = 1.15 + rnd() * 1.05;
      e.set(0, rnd() * Math.PI * 2, 0); q.setFromEuler(e);
      v.set(x, y - 0.3, z); sc.set(s, s * (0.9 + rnd() * 0.25), s);
      m4.compose(v, q, sc);
      firs.setMatrixAt(i, m4);
      tint.setScalar(0.82 + rnd() * 0.36);
      firs.setColorAt(i, tint);
    });
    firs.frustumCulled = false;
    valleyGroup.add(firs);
  }

  /* the pale-stone path: terrace door → the pair on the lawn. A
     ribbon laid on the terrain along a gentle curve — the route is
     a material, not a sign (the mock's garden: a lit stone path). */
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0, 8.3), new THREE.Vector3(-2.4, 0, 9.4), new THREE.Vector3(-4.5, 0, 9.4));
  const pts = curve.getPoints(26);
  const posArr = [], uvArr = [], idxArr = [];
  pts.forEach((p, i) => {
    const tan = curve.getTangent(i / 26);
    const nx = -tan.z, nz = tan.x;
    const wHalf = 0.85;
    for (const s of [-1, 1]) {
      const x = p.x + nx * wHalf * s, z = p.z + nz * wHalf * s;
      posArr.push(x, terrainY(x, z) + 0.025, z);
      uvArr.push(s * 0.5 + 0.5, i / 26 * 8);
    }
    if (i < 26) { const a = i * 2; idxArr.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const pathGeo = new THREE.BufferGeometry();
  pathGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  pathGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  pathGeo.setIndex(idxArr);
  pathGeo.computeVertexNormals();
  const path = new THREE.Mesh(pathGeo, valleyMat(new THREE.MeshStandardMaterial({ map: gravelTex, roughness: 0.95 })));
  valleyGroup.add(path);
  /* low path lights — small warm points of light along the route */
  const lampMat = valleyMat(new THREE.MeshBasicMaterial({ color: 0xffc37a }));
  const lampPost = valleyMat(new THREE.MeshStandardMaterial({ color: 0x2c2c2e, roughness: 0.6, metalness: 0.6 }));
  for (let i = 2; i < 26; i += 4) {
    const p = pts[i], tan = curve.getTangent(i / 26);
    const x = p.x - tan.z * 1.15, z = p.z + tan.x * 1.15;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 8), lampPost);
    post.position.set(x, terrainY(x, z) + 0.17, z);
    valleyGroup.add(post);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), lampMat);
    lamp.position.set(x, terrainY(x, z) + 0.37, z);
    valleyGroup.add(lamp);
  }

  /* YARD PASS (2026-12-19, Johnny's amendment 2) — the yard as a
     place, not a backdrop. Three additions, all in the near field
     where a standing visitor actually judges the ground:
       · grass tufts — 3,400 instanced blade cards across the lawn
         shelf, thickest along the path, so the ground has
         grass-scale life at your feet;
       · hero firs — one branching fir (six whorls of five drooping
         boughs, not the far forest's cone stack) instanced at
         eight spots around the yard, so trees read as trees at
         2–5 m on the walk out;
       · the path's own gravel skin (above, with the textures).
     The vista is untouched: the far terrain, the instanced forest
     and the haze carry it exactly as before, and the hero firs
     stand clear of the entry sightline's Disc window. */
  {
    const tuftA = new THREE.PlaneGeometry(0.62, 0.44); tuftA.translate(0, 0.21, 0);
    const tuftB = tuftA.clone(); tuftB.rotateY(Math.PI / 2);
    const tuftGeo = mergeGeometries([tuftA, tuftB]);
    const tuftMat = valleyMat(new THREE.MeshStandardMaterial({ map: tuftTex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1, metalness: 0 }));
    const nearPath = (x, z, d) => pts.some(p => Math.hypot(p.x - x, p.z - z) < d);
    const tuftSpots = [];
    let guard = 0;
    while (tuftSpots.length < 3400 && guard++ < 90000) {
      const x = (rnd() * 2 - 1) * 23, z = 8.2 + rnd() * 23;
      if (Math.hypot(x - 0.8, z - 12) < 6.4) continue;          /* the Disc's worn ring */
      if (Math.hypot(x - 4.3, z - 7.3) < 1.1) continue;        /* the porch scope */
      if (Math.hypot(x + 5.8, z - 11.4) < 1.3) continue;       /* the lawn scope */
      if (Math.hypot(x + 5.1, z - 19.0) < 1.3) continue;       /* the Universe seat */
      if (nearPath(x, z, 1.12)) continue;                      /* the path itself */
      if (rnd() > (nearPath(x, z, 3.6) ? 0.78 : 0.42)) continue;
      tuftSpots.push([x, terrainY(x, z) - 0.02, z]);
    }
    const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftSpots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const tint = new THREE.Color();
    tuftSpots.forEach(([x, y, z], i) => {
      e.set(0, rnd() * Math.PI, 0); q.setFromEuler(e);
      v.set(x, y, z); sc.set(0.7 + rnd() * 0.9, 0.8 + rnd() * 0.55, 0.7 + rnd() * 0.9);
      m4.compose(v, q, sc);
      tufts.setMatrixAt(i, m4);
      tint.setHSL(0.25 + rnd() * 0.03, 0.32, 0.30 + rnd() * 0.13);
      tufts.setColorAt(i, tint);
    });
    tufts.frustumCulled = false;
    valleyGroup.add(tufts);
  }
  {
    const paintH = (geo, hex) => {
      const col = new THREE.Color(hex), n = geo.attributes.position.count, arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return geo;
    };
    const partsH = [];
    const trunkH = new THREE.CylinderGeometry(0.13, 0.24, 2.4, 7); trunkH.translate(0, 1.2, 0);
    partsH.push(paintH(trunkH, 0x4a3826));
    const tiersH = [[1.7, 2.35], [2.7, 2.05], [3.7, 1.75], [4.7, 1.45], [5.6, 1.15], [6.4, 0.85]];
    tiersH.forEach(([ty, reach], ti) => {
      for (let b = 0; b < 5; b++) {
        const a = (b / 5) * Math.PI * 2 + ti * 0.63;
        const len = reach * (0.92 + ((b * 7 + ti * 3) % 5) * 0.04);
        const bough = new THREE.ConeGeometry(len * 0.52, len * 1.02, 7);
        bough.scale(1, 1, 0.5);
        bough.rotateZ(-Math.PI / 2 - 0.38);
        bough.translate(len * 0.44, 0, 0);
        bough.rotateY(a);
        bough.translate(0, ty, 0);
        partsH.push(paintH(bough, ti % 2 ? 0x31491f : 0x2c4423));
      }
    });
    const leaderH = new THREE.ConeGeometry(0.62, 1.9, 7); leaderH.translate(0, 7.55, 0);
    partsH.push(paintH(leaderH, 0x374d24));
    const heroGeo = mergeGeometries(partsH);
    const heroMat = valleyMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
    const heroSpots = [
      [-10.5, 13.5, 1.15], [11.5, 14.5, 1.0], [-8.6, 21.5, 1.3], [9.8, 23.5, 1.2],
      [-13.5, 27.5, 1.05], [14.8, 29.5, 1.35], [-6.2, 28.5, 0.9], [6.9, 32.0, 1.1],
    ];
    const heroes = new THREE.InstancedMesh(heroGeo, heroMat, heroSpots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const tint = new THREE.Color();
    heroSpots.forEach(([x, z, s], i) => {
      const y = terrainY(x, z);
      e.set(0, rnd() * Math.PI * 2, 0); q.setFromEuler(e);
      v.set(x, y - 0.15, z); sc.set(s, s * (0.92 + rnd() * 0.2), s);
      m4.compose(v, q, sc);
      heroes.setMatrixAt(i, m4);
      tint.setScalar(0.85 + rnd() * 0.25);
      heroes.setColorAt(i, tint);
      blob(2.7 * s, x, y + 0.03, z, 0.40);
    });
    heroes.castShadow = true;
    heroes.frustumCulled = false;
    valleyGroup.add(heroes);
  }
}

/* ---------------- the shell ----------------
   The great room itself: oak floor, seven metres of air, beam
   coffers, the glass wall, zones at the edges, the middle empty.
   The shell's skins are photoscanned now (Poly Haven, CC0): oak
   planks underfoot, rustic stone at the hearth and terrace, timber
   in the beams. The glass follows the mock: wide panes, thin bronze
   frames, and returns wrapping both corners. */
const texLoader = new THREE.TextureLoader();
function loadTex(file, srgb, rx, ry) {
  const t = texLoader.load(new URL('./assets-real/' + file, import.meta.url).href);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = MAX_ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const OAK = new THREE.MeshStandardMaterial({ map: oakFloorTex, roughness: 0.72, metalness: 0.02 });
const OAK_PANEL = new THREE.MeshStandardMaterial({ map: oakPanelTex, roughness: 0.78, metalness: 0.02 });
const FLOOR = new THREE.MeshStandardMaterial({
  map: loadTex('oak_wood_planks_diff_2k.jpg', true, 5, 4),
  normalMap: loadTex('oak_wood_planks_nor_gl_1k.jpg', false, 5, 4),
  roughnessMap: loadTex('oak_wood_planks_rough_1k.jpg', false, 5, 4),
  roughness: 1, metalness: 0.0,
});
const STONE = new THREE.MeshStandardMaterial({
  map: loadTex('rustic_stone_wall_diff_2k.jpg', true, 3, 2),
  normalMap: loadTex('rustic_stone_wall_nor_gl_1k.jpg', false, 3, 2),
  roughnessMap: loadTex('rustic_stone_wall_rough_1k.jpg', false, 3, 2),
  roughness: 1, metalness: 0,
});
const PLASTER = new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.94, metalness: 0 });
const BEAM = new THREE.MeshStandardMaterial({
  color: 0xd9b98f,
  map: loadTex('brown_planks_03_diff_1k.jpg', true, 3, 1),
  normalMap: loadTex('brown_planks_03_nor_gl_1k.jpg', false, 3, 1),
  roughnessMap: loadTex('brown_planks_03_rough_1k.jpg', false, 3, 1),
  roughness: 1, metalness: 0,
});
const BRONZE = new THREE.MeshStandardMaterial({ color: 0x35302a, roughness: 0.5, metalness: 0.65 });
function box(w, h, d, mat, x, y, z, ry) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (ry) m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
{
  /* floor + ceiling */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 12.4), FLOOR);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 0);
  floor.receiveShadow = true;
  scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 12.4),
    new THREE.MeshStandardMaterial({ color: 0xf4eee1, roughness: 0.95 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 7, 0);
  ceil.receiveShadow = true;
  scene.add(ceil);
  /* the beam coffers (the mock entry's ceiling): the heavy beams run
     front-to-back, the battens cross them — flat, warm, timber */
  for (let x = -6; x <= 6.1; x += 3.0) box(0.34, 0.56, 12.4, BEAM, x, 6.7, 0);
  for (let z = -5; z <= 5.1; z += 2.5) box(15.4, 0.26, 0.2, BEAM, 0, 6.86, z);

  /* north wall — the Play Wall (cream, tall, quiet) */
  const north = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 7), PLASTER);
  north.position.set(0, 3.5, -6.2); north.receiveShadow = true; scene.add(north);
  /* west wall — plaster with the stone hearth breast; it stops where
     the corner glass begins */
  const west = new THREE.Mesh(new THREE.PlaneGeometry(8.9, 7), PLASTER);
  west.rotation.y = Math.PI / 2; west.position.set(-7.7, 3.5, -1.75); west.receiveShadow = true; scene.add(west);
  /* east wall — full-height oak joinery (the Desk wall), likewise */
  const east = new THREE.Mesh(new THREE.PlaneGeometry(8.9, 7), OAK_PANEL);
  east.rotation.y = -Math.PI / 2; east.position.set(7.7, 3.5, -1.75); east.receiveShadow = true; scene.add(east);
  /* the header carries the structure at the glass line (the
     plaster band above), so the glass itself needs no posts —
     OPEN GLASS PASS (2026-12-19, Johnny's amendment): the white
     plaster piers that chopped the glass into bays are gone,
     replaced by bronze hairlines at the corners only. */
  box(15.4, 0.5, 0.35, PLASTER, 0, 6.75, 6.1);
  /* slim bronze corner posts where the glass meets the side walls */
  box(0.07, 6.5, 0.34, BRONZE, -7.6, 3.25, 6.1);
  box(0.07, 6.5, 0.34, BRONZE, 7.6, 3.25, 6.1);
  /* hairline posts where the side walls hand over to the returns */
  box(0.06, 6.5, 0.06, BRONZE, -7.68, 3.25, 4.5);
  box(0.06, 6.5, 0.06, BRONZE, 7.68, 3.25, 2.7);

  /* THE GLASS — one open aperture, per the mock and Johnny's
     amendment: two panes over six metres wide, a sliding door gap
     at the centre, hairline bronze frames (0.035), and returns
     wrapping both corners with no mid-posts, so the room opens
     sideways too. The glass itself is a whisper, so the lawn
     reads through it and the eye goes straight to the Disc. */
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdfe9ec, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.08,
    envMapIntensity: 1.2, depthWrite: false, side: THREE.DoubleSide,
  });
  for (const seg of [[-7.5, -1.3], [1.3, 7.5]]) {
    const wSeg = seg[1] - seg[0];
    const gp = new THREE.Mesh(new THREE.PlaneGeometry(wSeg, 6.5), glassMat);
    gp.position.set((seg[0] + seg[1]) / 2, 3.25, 6.1);
    gp.renderOrder = 4;
    scene.add(gp);
  }
  for (const x of [-7.5, -1.3, 1.3, 7.5]) box(0.035, 6.5, 0.035, BRONZE, x, 3.25, 6.1);
  box(15.4, 0.08, 0.12, BRONZE, 0, 6.52, 6.1);
  box(15.4, 0.08, 0.14, BRONZE, 0, 0.05, 6.1);
  /* the corner returns: east, a long run past the desk's end... */
  const retE = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6.5), glassMat);
  retE.rotation.y = -Math.PI / 2; retE.position.set(7.7, 3.25, 4.4); retE.renderOrder = 4; scene.add(retE);
  box(0.08, 0.08, 3.4, BRONZE, 7.7, 6.52, 4.4);
  box(0.08, 0.08, 3.4, BRONZE, 7.7, 0.05, 4.4);
  /* ...and west, the short run past the snowboard's wall */
  const retW = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 6.5), glassMat);
  retW.rotation.y = Math.PI / 2; retW.position.set(-7.7, 3.25, 5.3); retW.renderOrder = 4; scene.add(retW);
  box(0.08, 0.08, 1.6, BRONZE, -7.7, 6.52, 5.3);
  box(0.08, 0.08, 1.6, BRONZE, -7.7, 0.05, 5.3);

  /* the terrace: stone slabs outside the glass, a step to the lawn.
     The mock's garden is a narrow stone strip, then grass, then the
     Disc — the floor flows out to it. */
  const terrace = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 1.9), STONE);
  terrace.rotation.x = -Math.PI / 2; terrace.position.set(0, 0.012, 7.05);
  terrace.receiveShadow = true;
  scene.add(terrace);
  box(15.4, 0.16, 0.3, STONE, 0, -0.06, 8.1);
}

/* ---------------- animated station screens ----------------
   Every station's screen shows its game in motion, never a label
   (the mock's Peach's-Castle rule). Small canvases, redrawn on a
   slow cadence in the main loop. */
function makeScreen(w, h) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { cv, g: cv.getContext('2d'), tex, mat: new THREE.MeshBasicMaterial({ map: tex }) };
}
function chartDraw(scr, tt, hue, label) {
  const g = scr.g, w = scr.cv.width, h = scr.cv.height;
  g.fillStyle = '#0d1117'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120,140,160,0.16)'; g.lineWidth = 1;
  for (let y = 24; y < h; y += 30) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  for (let x = 30; x < w; x += 44) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  g.strokeStyle = hue; g.lineWidth = 2.4; g.beginPath();
  const n = 46;
  for (let i = 0; i <= n; i++) {
    const x = 12 + (w - 24) * i / n;
    const y = h * 0.62 - Math.sin(i * 0.42 + tt * 0.7) * h * 0.13 - Math.sin(i * 0.13 + tt * 0.23) * h * 0.16 - i * h * 0.004;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.stroke();
  g.fillStyle = hue;
  for (let i = 0; i <= n; i += 3) {
    const x = 12 + (w - 24) * i / n;
    const y = h * 0.62 - Math.sin(i * 0.42 + tt * 0.7) * h * 0.13 - Math.sin(i * 0.13 + tt * 0.23) * h * 0.16 - i * h * 0.004;
    g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(230,238,245,0.85)'; g.font = '600 15px system-ui';
  g.fillText(label, 14, 24);
  scr.tex.needsUpdate = true;
}
const finScr = makeScreen(512, 300), btcScr = makeScreen(512, 300);
function drawFIN(tt) { chartDraw(finScr, tt, '#7ee2a0', 'Finance — the market, live'); }
function drawBTC(tt) { chartDraw(btcScr, tt + 40, '#f5b04c', 'Bitcoin — Johnny\u2019s Indicator'); }
/* the living painting: woven light threads, drifting (Threads) */
const thrScr = makeScreen(1024, 576);
function drawTH(tt) {
  const g = thrScr.g, w = 1024, h = 576;
  g.fillStyle = '#0a0c12'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 42; i++) {
    const ph = i * 1.71 + tt * (0.10 + (i % 5) * 0.013);
    const hue = [46, 190, 265, 320, 130][i % 5];
    g.strokeStyle = `hsla(${hue},85%,66%,0.5)`;
    g.lineWidth = 1.4 + (i % 3) * 0.7;
    g.beginPath();
    for (let x = 0; x <= w; x += 16) {
      const y = h * 0.5 + Math.sin(x * 0.006 + ph) * h * 0.20 + Math.sin(x * 0.017 - ph * 1.7) * h * 0.07;
      x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
  }
  thrScr.tex.needsUpdate = true;
}
/* the iPad's drawn track (Line Rider) */
const lrScr = makeScreen(512, 384);
function drawLR(tt) {
  const g = lrScr.g, w = 512, h = 384;
  g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#28418c'; g.lineWidth = 4; g.beginPath();
  for (let x = 0; x <= w; x += 8) {
    const y = 120 + Math.sin(x * 0.011) * 55 + x * 0.16;
    x ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.stroke();
  const rx = ((tt * 60) % (w + 80)) - 40;
  const ry = 120 + Math.sin(rx * 0.011) * 55 + rx * 0.16;
  g.fillStyle = '#c22f2f';
  g.beginPath(); g.arc(rx, ry - 12, 9, 0, 7); g.fill();
  g.strokeStyle = '#222'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(rx - 12, ry - 2); g.lineTo(rx + 12, ry - 2); g.stroke();
  lrScr.tex.needsUpdate = true;
}
/* the Frequency Generator's glowing face */
const fqScr = makeScreen(256, 192);
function drawFQ(tt) {
  const g = fqScr.g, w = 256, h = 192;
  g.fillStyle = '#101410'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#8dff9a'; g.lineWidth = 2.4; g.beginPath();
  for (let x = 0; x <= w; x += 3) {
    const y = h / 2 + Math.sin(x * 0.11 + tt * 2.2) * Math.sin(x * 0.013 + tt * 0.4) * h * 0.30;
    x ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.stroke();
  fqScr.tex.needsUpdate = true;
}
/* View the World: a framed vista that changes its view */
const vwScr = makeScreen(512, 340);
let vwSeed = 3, vwLast = -1;
function drawVW(tt) {
  if (tt - vwLast < 6 && vwLast > 0) return;
  vwLast = tt; vwSeed = (vwSeed * 16807) % 2147483647;
  const g = vwScr.g, w = 512, h = 340, r = vwSeed / 2147483647;
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, ['#8fb6d9', '#e8b98a', '#a8c6b8', '#93a7cc'][vwSeed % 4]);
  sky.addColorStop(1, '#e9e2cc');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,246,214,0.9)';
  g.beginPath(); g.arc(w * (0.2 + r * 0.6), h * 0.3, 26, 0, 7); g.fill();
  for (let band = 0; band < 3; band++) {
    g.fillStyle = ['#5d7355', '#47593f', '#33422e'][band];
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 32) {
      const y = h * (0.52 + band * 0.15) + Math.sin(x * 0.01 + vwSeed + band * 2.4) * 16 - band * 6;
      g.lineTo(x, y);
    }
    g.lineTo(w, h); g.fill();
  }
  vwScr.tex.needsUpdate = true;
}

/* ---------------- zones ---------------- */
const byName = {};
function reg(name, obj) { byName[name] = obj; return obj; }

/* THE DESK — one long oak table in the joinery wall, two live
   screens, one chair, a brass lamp (the mock's Desk zone) */
let finMonMat, btcMonMat;
{
  box(0.7, 0.06, 5.6, OAK_PANEL, 7.28, 0.78, -1.0);            /* the desk slab */
  box(0.55, 0.78, 5.6, OAK_PANEL, 7.4, 0.39, -1.0);           /* its body */
  const monFrame = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.4, metalness: 0.4 });
  function monitor(scr, z) {
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 1.06), monFrame);
    grp.add(body);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.54), scr.mat);
    face.rotation.y = -Math.PI / 2; face.position.x = -0.028;
    grp.add(face);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.3), monFrame);
    stand.position.set(0.02, -0.38, 0);
    grp.add(stand);
    grp.position.set(7.32, 1.22, z);
    grp.rotation.y = 0.10;
    scene.add(grp);
    return grp;
  }
  const finMon = monitor(finScr, -2.35); reg('ScrDeskFin', finMon);
  const btcMon = monitor(btcScr, 0.35); reg('ScrDeskBtc', btcMon);
  finMonMat = finScr.mat; btcMonMat = btcScr.mat;
  /* the brass lamp */
  const brass = new THREE.MeshStandardMaterial({ color: 0xa87f2e, roughness: 0.3, metalness: 0.9, envMapIntensity: 1.1 });
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.03, 20), brass);
  lampBase.position.set(7.3, 0.83, -1.05); scene.add(lampBase);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 10), brass);
  lampStem.position.set(7.3, 1.0, -1.05); scene.add(lampStem);
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.12, 20, 1, true), brass);
  lampShade.position.set(7.3, 1.2, -1.05); scene.add(lampShade);
}

/* THE HEARTH — matte stone breast, a real fire, the quiet seat */
const flameMats = [];
{
  box(0.55, 4.4, 3.6, STONE, -7.42, 2.2, 0.6);                 /* the breast */
  box(0.3, 0.18, 3.9, BEAM, -7.28, 2.62, 0.6);                 /* the mantel beam */
  const dark = new THREE.MeshStandardMaterial({ color: 0x17110b, roughness: 1 });
  box(0.4, 1.05, 1.7, dark, -7.35, 0.55, 0.6);                 /* the firebox */
  box(1.1, 0.07, 2.6, STONE, -7.0, 0.035, 0.6);                /* the hearth stone */
  const logMat = new THREE.MeshStandardMaterial({ color: 0x4a3018, roughness: 0.95 });
  for (const [ly, lz, lr] of [[0.16, 0.35, 0.4], [0.16, 0.85, -0.3], [0.3, 0.6, 0.1]]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.95, 10), logMat);
    log.rotation.z = Math.PI / 2; log.rotation.y = lr;
    log.position.set(-7.3, ly, lz);
    scene.add(log);
  }
  const coalMat = new THREE.MeshBasicMaterial({ color: 0xff5a14 });
  const coals = new THREE.Mesh(new THREE.SphereGeometry(0.30, 12, 8), coalMat);
  coals.scale.set(1.4, 0.35, 2.4); coals.position.set(-7.3, 0.08, 0.6);
  scene.add(coals);
  /* the fire itself: two crossed shader planes, procedural flame */
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'varying vec2 vUv; uniform float uTime;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
      'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
      '  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }',
      'void main(){',
      '  vec2 p = vec2(vUv.x * 3.0, vUv.y * 2.2 - uTime * 1.35);',
      '  float n = noise(p) * 0.65 + noise(p * 2.7 + 5.0) * 0.35;',
      '  float body = (1.0 - vUv.y) * (0.75 + 0.45 * n) - abs(vUv.x - 0.5) * 1.15;',
      '  float a = smoothstep(0.18, 0.55, body);',
      '  vec3 col = mix(vec3(0.85, 0.22, 0.02), vec3(1.0, 0.62, 0.10), clamp(body * 1.4, 0.0, 1.0));',
      '  col = mix(col, vec3(1.0, 0.88, 0.55), smoothstep(0.62, 0.95, body));',
      '  gl_FragColor = vec4(col, a * 0.92);',
      '}',
    ].join('\n'),
  });
  flameMats.push(flameMat);
  for (const ry of [0, Math.PI / 2]) {
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.85), flameMat);
    fl.position.set(-7.28, 0.52, 0.6);
    fl.rotation.y = ry + Math.PI / 2;
    fl.renderOrder = 3;
    scene.add(fl);
  }
  /* the rug under the fire seat */
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.2),
    new THREE.MeshStandardMaterial({ color: 0xd9cdb4, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.rotation.z = Math.PI / 2;
  rug.position.set(-5.85, 0.012, 0.6);
  scene.add(rug);
}

/* THE PLAY WALL — the living painting high, the bench with the
   iPad's drawn track, the Frequency Generator as a brass-and-glass
   instrument (the mock's Play Wall zone) */
let thrScreenMat, ipadScreenMat, fqGlowMat;
{
  /* the painting */
  const frame = box(4.9, 2.85, 0.09, new THREE.MeshStandardMaterial({ color: 0x3a3128, roughness: 0.5, metalness: 0.3 }), 0, 3.85, -6.12);
  reg('PaintingCanvas', frame);
  const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.58), thrScr.mat);
  canvasMesh.position.set(0, 3.85, -6.06);
  scene.add(canvasMesh);
  thrScreenMat = thrScr.mat;
  /* a picture light above it */
  box(2.2, 0.05, 0.08, new THREE.MeshStandardMaterial({ color: 0xa87f2e, roughness: 0.3, metalness: 0.9 }), 0, 5.36, -6.08);
  /* the bench + the iPad */
  box(2.6, 0.09, 0.62, OAK, 0, 0.5, -4.55);
  box(0.12, 0.5, 0.5, OAK, -1.15, 0.25, -4.55);
  box(0.12, 0.5, 0.5, OAK, 1.15, 0.25, -4.55);
  const ipad = new THREE.Group();
  const ipadBody = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.015, 0.25),
    new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.35, metalness: 0.5 }));
  ipad.add(ipadBody);
  const ipadFace = new THREE.Mesh(new THREE.PlaneGeometry(0.315, 0.225), lrScr.mat);
  ipadFace.rotation.x = -Math.PI / 2; ipadFace.position.y = 0.009;
  ipad.add(ipadFace);
  ipad.position.set(0.15, 0.56, -4.55);
  ipad.rotation.x = 0.5; ipad.rotation.y = -0.15;
  scene.add(ipad);
  reg('StIPad', ipad);
  ipadScreenMat = lrScr.mat;
  /* the Frequency Generator: a brass cabinet of dials and glow */
  const fq = new THREE.Group();
  const brassC = new THREE.MeshStandardMaterial({ color: 0x9c7c30, roughness: 0.34, metalness: 0.9, envMapIntensity: 1.0 });
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.5, 0.5), brassC);
  cabinet.position.y = 0.75; fq.add(cabinet);
  const fqFace = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), fqScr.mat);
  fqFace.position.set(0, 1.12, 0.256); fq.add(fqFace);
  fqGlowMat = fqScr.mat;
  const dialMat = new THREE.MeshStandardMaterial({ color: 0xf0e6cc, roughness: 0.4 });
  for (const [dx, dy] of [[-0.22, 1.32], [0, 1.32], [0.22, 1.32]]) {
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 20), dialMat);
    dial.rotation.x = Math.PI / 2; dial.position.set(dx, dy, 0.256); fq.add(dial);
  }
  for (const [dx, dy] of [[-0.2, 0.82], [0.05, 0.82], [0.24, 0.62], [-0.12, 0.5]]) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.035, 14), brassC);
    knob.rotation.x = Math.PI / 2; knob.position.set(dx, dy, 0.26); fq.add(knob);
  }
  for (const lx of [-0.33, 0.33]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.44), brassC);
    leg.position.set(lx, 0.05, 0); fq.add(leg);
  }
  fq.position.set(6.15, 0, -4.5);
  fq.rotation.y = -0.5;
  scene.add(fq);
  reg('StFreqBody', fq);
}

/* VIEW THE WORLD — a framed living vista on the west wall */
let vwMat;
{
  box(1.66, 1.24, 0.07, new THREE.MeshStandardMaterial({ color: 0x3a3128, roughness: 0.5, metalness: 0.3 }), -7.6, 2.3, -3.4);
  const vw = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.08), vwScr.mat);
  vw.rotation.y = Math.PI / 2;
  vw.position.set(-7.55, 2.3, -3.4);
  scene.add(vw);
  reg('VWorldCanvas', vw);
  vwMat = vwScr.mat;
}

/* THE SNOWBOARD — leaning against the hearth wall in its own pool
   of light, on the entry's main sightline (Johnny, 2026-12-18
   17:01: "you see it and you're like oh I could put the snowboard
   on"). A shaped board, teal topsheet, two bindings — walk up and
   the pill says Ride. */
let boardGroup, boardGlowMat;
{
  boardGroup = new THREE.Group();
  const shape = new THREE.Shape();
  const L = 0.85, Wd = 0.145;
  shape.moveTo(-L + 0.16, -Wd);
  shape.quadraticCurveTo(-L - 0.05, 0, -L + 0.16, Wd);
  shape.lineTo(L - 0.16, Wd);
  shape.quadraticCurveTo(L + 0.05, 0, L - 0.16, -Wd);
  shape.lineTo(-L + 0.16, -Wd);
  const boardGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.006, bevelSegments: 1 });
  boardGeo.rotateX(-Math.PI / 2);   /* flat: length along X, topsheet up */
  boardGeo.rotateZ(-Math.PI / 2);   /* standing: length vertical, topsheet facing +X (into the room) */
  const topTex = canvasTex(512, 128, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#0e5f6b'); grad.addColorStop(0.5, '#15919b'); grad.addColorStop(1, '#0e5f6b');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.beginPath(); g.moveTo(0, h * 0.62); g.lineTo(w * 0.4, h * 0.3); g.lineTo(w * 0.55, h * 0.55); g.lineTo(w * 0.72, h * 0.22); g.lineTo(w, h * 0.5); g.lineTo(w, h * 0.72); g.lineTo(0, h * 0.85); g.fill();
    g.fillStyle = '#e2572b'; g.fillRect(0, h * 0.88, w, h * 0.12);
  });
  topTex.wrapS = topTex.wrapT = THREE.ClampToEdgeWrapping;
  const board = new THREE.Mesh(boardGeo, [
    new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.38, metalness: 0.08 }),
    new THREE.MeshStandardMaterial({ color: 0x0b4a54, roughness: 0.5, metalness: 0.05 }),
  ]);
  board.position.y = 0.92;
  boardGroup.add(board);
  const bindMat = new THREE.MeshStandardMaterial({ color: 0x191b1f, roughness: 0.55, metalness: 0.3 });
  for (const by of [0.55, 1.2]) {
    const bind = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.16, 0.24), bindMat);
    bind.position.set(0.05, by, 0);
    boardGroup.add(bind);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 8, 18, Math.PI), bindMat);
    strap.position.set(0.05, by + 0.05, 0);
    strap.rotation.z = Math.PI / 2; strap.rotation.y = Math.PI / 2;
    boardGroup.add(strap);
  }
  /* its pool of light on the wall behind it */
  boardGlowMat = new THREE.MeshBasicMaterial({
    map: radialTex('rgba(255,205,130,0.55)', 'rgba(255,205,130,0)'),
    transparent: true, opacity: 0.3, depthWrite: false,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.2), boardGlowMat);
  glow.rotation.y = Math.PI / 2;
  glow.position.set(-7.62, 1.35, 3.35);
  glow.renderOrder = 1;
  scene.add(glow);
  boardGroup.position.set(-7.42, 0, 3.35);
  boardGroup.rotation.z = 0.13;                /* the lean: its top rests on the wall */
  scene.add(boardGroup);
  reg('StSnowboard', boardGroup);
  blob(0.55, -7.3, 0.014, 3.35, 0.5);
}

/* furniture that streams in (real PBR models, true scale): the
   fire seat group and the desk chair; the firs for the valley */
function placeModel(root, x, y, z, rotY) {
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  shadowDirty = true;
  root.position.set(x, y, z);
  if (rotY) root.rotation.y = rotY;
  scene.add(root);
  return root;
}
loadModel('sofa_03.glb').then(m => { if (m) placeModel(m, -5.15, 0, 0.6, -Math.PI / 2); });
loadModel('armchair_01.glb').then(m => { if (m) placeModel(m, -5.3, 0, 3.1, 2.2); });
loadModel('coffee_table_01.glb').then(m => { if (m) placeModel(m, -6.35, -0.023, 0.6, Math.PI / 2); });
loadModel('dining_chair_02.glb').then(m => { if (m) placeModel(m, 6.55, 0, -1.0, Math.PI / 2); });
loadModel('potted_plant_02.glb').then(m => {
  if (!m) return;
  placeModel(m, -6.9, 0, 8.1, 0.4);
  placeModel(m.clone(), 6.9, 0, 8.1, 2.2);
});
{
  const stands = [
    { file: 'tree-fir.glb', x: 14.5, z: 15.5, rot: 0.5, s: 0.62 },
    { file: 'tree-fir.glb', x: -15.5, z: 19.0, rot: 1.9, s: 0.55 },
    { file: 'tree-fir-far.glb', x: 21.0, z: 30.0, rot: -0.6, s: 0.75 },
    { file: 'tree-fir-far.glb', x: -20.0, z: 34.0, rot: 2.65, s: 0.66 },
    { file: 'tree-fir.glb', x: 11.0, z: 38.0, rot: 1.1, s: 0.58 },
  ];
  for (const st of stands) {
    loadModel(st.file).then(m => {
      if (!m) return;
      m.position.set(st.x, terrainY(st.x, st.z) - 0.3, st.z);
      m.rotation.y = st.rot;
      m.scale.setScalar(st.s);
      scene.add(m);
      shadowDirty = true;
    });
  }
}

/* ---------------- the Disc and the lawn pair ----------------
   The Disc at life size — ten metres across, parked on the lawn
   with the garden path at its rim. Its hull is Johnny's own
   design: a broad shallow dish of seamless stainless steel,
   amber rim lights, a keel fin — no dome, no canopy, nothing
   breaking the crown (his ruling, 2026-12-28), and it hovers.
   The
   telescope stands five to eight feet from its rim — the pair the
   glass wall frames from inside (the mock's garden view). */
let discGroup = null, craft = 'disc';
/* PLACEMENT PASS (2026-12-19): the Disc moved from (2.5, 23.5) to
   (0.8, 13.0) — 27.5 m from the entry seat down to 16.9 m — so it
   fills the glass the way the mock's does: 32.9° of the 104.65°
   home field (31% of frame width, 45% of the glass's own span,
   against the mock's 46%). The terrace shallowed and the lawn
   layout (path, scopes, seats) moved with it; the Disc itself —
   life size, Johnny's hull — did not change. */
/* SCALE + FRAMING PASS (2026-12-19, Johnny's ruling): the Disc
   steps one metre closer — (0.8, 12.0), 15.9 m from the entry
   seat, its rim 0.9 m beyond the glass with its feet on the lawn
   past the terrace step — and the entry aim rises to the Disc's
   upper body (HOME.t below), so the craft sits at the centre of
   the portrait frame instead of on its horizon. The porch
   telescope pair shifts 0.9 m east along the terrace to keep its
   seat clear of the Disc's ground circle; the path re-routes to
   the rim's west side; the lawn pair and the Universe seat keep
   their settled distances (lawn scope rim gap 1.63 m ≈ 5.3 ft). */
const DISC_POS = new THREE.Vector3(0.8, 0, 12.0);
const DISC_R = 5;
const DISC_H = 3.5;
/* the parked Disc HOVERS this far above the lawn (Johnny,
   2026-12-28: no legs, no stand — it floats, the way it flies).
   The flight path's dome point is written at terrain + 2.6, so
   craftYOff() below is 2.6 − DISC_HOVER: the path meets the
   hovering craft exactly, and lift-off has no jump. */
const DISC_HOVER = 1.05;
function parkY() { return terrainY(DISC_POS.x, DISC_POS.z) + DISC_HOVER; }
const STAR_SEAT = new THREE.Vector3(-5.1, 0, 19.0);
const rimLights = [];
function buildDiscCraft() {
  const g = new THREE.Group();
  /* SEAMLESS POLISHED PASS (v201d, 2026-12-28 — Johnny rejected
     BOTH prior directions: the v201b thin wafer AND the v201c
     restored Dec-10 lentil, "that still looks like a plastic
     clunky toy". His spec, verbatim, is the whole brief:
     "ultra slick seamless stainless shiny like the coolest UFO
     but so basic at the same time. No seams, no bubbles like
     plastic, no stands. Just hovering above the ground as a
     perfectly slick stainless UFO."
     So the craft is now ONE form and ONE material, nothing else:
       - ONE smooth unbroken lens: a lathe swept from a single
         ellipse outline — a long, gentle crown sweep tapering
         continuously to a fine smooth rim roll, and a shallower
         underside, all one continuous curve
         with no step, no edge break and no flat machined turn.
         10 m across, 1.65 m deep (≈6:1) in the settled 10 m
         envelope: slicker than the plump lentil (3.5:1,
         rejected as a toy), softer than the wafer (8:1,
         rejected as sharp-edged).
       - ONE polished-stainless material: full metal, roughness
         0.08, NO maps of any kind (no brushed texture, no bump,
         no roughness variation), neutral stainless colour.
         The reflections and the form carry the whole read.
       - NOTHING applied: no crown seam rings, no window band,
         no rim studs or lamps, no glowing ring, no rim channel,
         no keel fin, no belly dome, no panel lines, no cap,
         no plate, no dome, no cockpit. Nothing sits on the
         surface and nothing hangs below it.
       - NO LEGS, NO STAND: the parked craft HOVERS at
         DISC_HOVER (1.05 m) with the render loop's quiet bob,
         exactly as before.
     Every system around the craft is untouched: boarding path,
     free flight, valley fade / Earth blend, walk behaviour.
     The render loop's ring driver finds no ringMat on this
     craft and simply has nothing to pulse — deliberate. */
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe9edf0, metalness: 1.0, roughness: 0.08,
    envMapIntensity: 1.4,
  });
  if (discEnvTex) hullMat.envMap = discEnvTex;
  g.userData.hullMat = hullMat;
  /* the outline, generated as one closed ellipse sweep:
     phi runs from the underside pole (-90°) through the rim
     (0°) to the crown pole (+90°); r = a·cos(phi),
     y = CY + b·sin(phi), with b shallower below the rim than
     above it. Both halves meet at the rim with the same
     vertical tangent, so the rim is a smooth roll, not a
     corner, and the silhouette tapers continuously — the
     first (superellipse) draft held its depth too long at
     the sides and read as a chrome capsule in the parked
     frame; the ellipse is the basic lens. Centre y 2.00,
     top +0.95, underside -0.70: the hull runs 1.30 → 2.95. */
  const A = 5.0, BT = 0.95, BB = 0.70, CY = 2.00, EXP = 1, N = 64;
  const prof = [];
  for (let i = 0; i <= N; i++) {
    const phi = -Math.PI / 2 + (i / N) * Math.PI;
    const c = Math.cos(phi), sn = Math.sin(phi);
    const r = A * Math.sign(c) * Math.pow(Math.abs(c), EXP);
    const b = sn >= 0 ? BT : BB;
    const y = CY + b * Math.sign(sn) * Math.pow(Math.abs(sn), EXP);
    prof.push(new THREE.Vector2(i === 0 || i === N ? 0.0 : Math.max(r, 0.0001), y));
  }
  const hull = new THREE.Mesh(new THREE.LatheGeometry(prof, 160), hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);
  /* gate evidence: the hull's finish, readable from the state */
  g.userData.hullInfo = { color: hullMat.color.getHex(), metalness: hullMat.metalness, roughness: hullMat.roughness };
  return g;
}
function buildStarmanCraft() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c8, metalness: 0.35, roughness: 0.5, envMapIntensity: 0.7 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1d2126, metalness: 0.4, roughness: 0.5 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9973f, metalness: 0.95, roughness: 0.25, envMapIntensity: 1.3 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.30, 0.55, 6, 14), bodyMat);
  body.position.y = 1.05;
  g.add(body);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.20), darkMat);
  pack.position.set(0, 1.12, -0.30);
  g.add(pack);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 14), bodyMat);
  helm.position.y = 1.72;
  g.add(helm);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.235, 20, 14, -0.7, 1.4, 1.1, 1.1), goldMat);
  visor.position.y = 1.72;
  g.add(visor);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.42, 4, 10), bodyMat);
    arm.position.set(s * 0.42, 1.12, 0);
    arm.rotation.z = s * 0.25;
    g.add(arm);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.5, 4, 10), bodyMat);
    leg.position.set(s * 0.16, 0.42, 0);
    g.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.30), darkMat);
    boot.position.set(s * 0.16, 0.05, 0.05);
    g.add(boot);
  }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.07, 24), darkMat);
  base.position.y = 0.035;
  g.add(base);
  return g;
}
discGroup = buildDiscCraft();
discGroup.position.copy(DISC_POS);
discGroup.position.y = parkY();
scene.add(discGroup);
const discParkBlob = blob(DISC_R * 0.95, DISC_POS.x, terrainY(DISC_POS.x, DISC_POS.z) + 0.03, DISC_POS.z, 0.55);
function setParked(c) {
  craft = c;
  const keep = discGroup;
  const next = c === 'starman' ? buildStarmanCraft() : buildDiscCraft();
  if (c === 'starman') {
    next.position.copy(STAR_SEAT);
    next.position.y = terrainY(STAR_SEAT.x, STAR_SEAT.z);
    next.rotation.y = 2.6;
  } else {
    next.position.copy(DISC_POS);
    next.position.y = parkY();
  }
  scene.add(next);
  scene.remove(keep);
  discGroup = next;
  collectEnvMats();
  rimLights.length = 0;
  discGroup.traverse(o => { if (o.geometry && o.geometry.type === 'SphereGeometry' && o.material && o.material.color && o.material.color.getHex() === 0xffc37a) rimLights.push(o); });
}
if (params.get('craft') === 'starman') setParked('starman');

/* ---------------- the world above (2026-12-23 restructure) -------
   The universe is this same world, extended upward. There is no
   second scene and no handover: a Milky Way sky and two star fields
   live on shells around the valley, and the Earth hangs below the
   flight's high hold point, buried under the terrain from anywhere
   on the ground. Everything the climb changes — sky, sun, fog,
   starlight — is a pure function of altitude (applyEnv), so the way
   up and the way down are the same world at the same heights, and a
   white or black transition frame is impossible by construction. */
let spaceGroup = null, panoMat = null, starsMatA = null, starsMatB = null,
  earthSpin = null, cloudSpin = null, envK = -1;
const spaceSpin = [];
const ENV_BASE = { rayleigh: 1.8, turbidity: 6.5, sun: 3.4, hemi: 0.35, fill: 0.25, exposure: 0.92 };
const FOG_DAY = new THREE.Color(0xdcc7a8), FOG_NIGHT = new THREE.Color(0x030509);
const envStep = (a, b, x) => { const t = clampN((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function spaceTex(url, w, srgb) {
  const cv = document.createElement('canvas'); cv.width = 2; cv.height = 1;
  const tex = new THREE.CanvasTexture(cv);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = MAX_ANISO;
  new THREE.TextureLoader().load(url, t => {
    const img = t.image;
    if (!img) return;
    cv.width = w; cv.height = w / 2;
    cv.getContext('2d').drawImage(img, 0, 0, w, w / 2);
    tex.needsUpdate = true;
  });
  return tex;
}
function buildSpaceLayer() {
  if (spaceGroup) return;
  spaceGroup = new THREE.Group();
  /* the Milky Way, on a shell inside the day sky's box */
  panoMat = new THREE.MeshBasicMaterial({
    map: spaceTex(new URL('../milkyway-pano.jpg', import.meta.url).href, 1024, true),
    transparent: true, opacity: 0, side: THREE.BackSide, fog: false, depthWrite: false,
  });
  const pano = new THREE.Mesh(new THREE.SphereGeometry(1240, 40, 24), panoMat);
  pano.renderOrder = -8;
  spaceGroup.add(pano);
  spaceSpin.push(pano);
  /* two star fields: a dim multitude and a bright few, biased to
     the galactic band so the sky has structure, not a sprinkle */
  const mkStars = (n, size, band) => {
    const posA = new Float32Array(n * 3), colA = new Float32Array(n * 3);
    const nrm = new THREE.Vector3(0.38, 1, 0.30).normalize();
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      do { v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1); } while (v.lengthSq() > 1 || v.lengthSq() < 0.05);
      v.normalize();
      if (Math.random() < band) { const d = v.dot(nrm); v.addScaledVector(nrm, -d * (0.55 + Math.random() * 0.35)).normalize(); }
      const r = 1150 + Math.random() * 70;
      posA.set([v.x * r, v.y * r, v.z * r], i * 3);
      const c = 0.75 + Math.random() * 0.25, warm = Math.random();
      colA.set([c, c * (0.92 + warm * 0.08), c * (0.85 + (1 - warm) * 0.15)], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posA, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colA, 3));
    const mat = new THREE.PointsMaterial({
      size, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0,
      fog: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = -7;
    spaceGroup.add(pts);
    spaceSpin.push(pts);
    return mat;
  };
  starsMatA = mkStars(2400, 1.6, 0.55);
  starsMatB = mkStars(160, 3.2, 0.3);
  /* the Earth: day side lit by the same sun, city lights on the
     night side, its own weather — centred far below the hold point
     so the climb never touches it and the ground never sees it */
  const earthGroup = new THREE.Group();
  earthGroup.position.set(30, -420, 300);
  const earthMat = new THREE.MeshStandardMaterial({
    map: spaceTex(new URL('../planets/earth-day.jpg', import.meta.url).href, 1024, true),
    normalMap: spaceTex(new URL('../planets/earth-normal.jpg', import.meta.url).href, 1024, false),
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: spaceTex(new URL('../planets/earth-spec.jpg', import.meta.url).href, 1024, false),
    roughness: 1.0, metalness: 0.02,
    emissiveMap: spaceTex(new URL('../planets/earth-night.jpg', import.meta.url).href, 1024, true),
    emissive: new THREE.Color(0xffc98a), emissiveIntensity: 0.55,
    fog: false,
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(420, 48, 32), earthMat);
  earthGroup.add(earth);
  earthSpin = earth;
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, alphaMap: spaceTex(new URL('../planets/earth-clouds.jpg', import.meta.url).href, 1024, false),
    transparent: true, opacity: 0.5, depthWrite: false, fog: false,
  });
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(426.5, 40, 28), cloudMat);
  earthGroup.add(clouds);
  cloudSpin = clouds;
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(0x4d9fff) } },
    vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(normalMatrix * normal); vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: 'uniform vec3 c; varying vec3 vN; varying vec3 vW; void main(){ vec3 vdir = normalize(cameraPosition - vW); float f = pow(1.0 - abs(dot(vdir, normalize(vN))), 3.0); gl_FragColor = vec4(c, 1.0) * f * 1.4; }',
    side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(438, 40, 28), atmoMat);
  earthGroup.add(atmo);
  earthGroup.visible = false;
  spaceGroup.add(earthGroup);
  spaceGroup.userData.earthGroup = earthGroup;
  spaceGroup.visible = false;
  scene.add(spaceGroup);
  collectEnvMats();
}
const envMats = new Map();
/* Phase A U1: applyEnv's materials are collected ONCE, here, after
   the whole room (shell, valley, Disc, space layer shell) exists —
   the old code re-traversed the entire scene twice a second while
   k moved, a main-thread spike train riding the climb. A craft
   swapped in later re-registers through collectEnvMats() called
   from setParked. */
function collectEnvMats() {
  scene.traverse(o => {
    if (!o.material) return;
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
      if (m && 'envMapIntensity' in m && !envMats.has(m)) envMats.set(m, m.envMapIntensity);
    }
  });
}
function applyEnv(k) {
  envK = k;
  if (skyU) {
    skyU.rayleigh.value = ENV_BASE.rayleigh + (3.4 - ENV_BASE.rayleigh) * k;
    skyU.turbidity.value = ENV_BASE.turbidity + (1.5 - ENV_BASE.turbidity) * k;
  }
  sunLight.intensity = ENV_BASE.sun + (1.6 - ENV_BASE.sun) * k;
  hemiLight.intensity = ENV_BASE.hemi + (0.10 - ENV_BASE.hemi) * k;
  fillLight.intensity = ENV_BASE.fill + (0.06 - ENV_BASE.fill) * k;
  /* the valley's ambient light is the room's HDRI environment,
     which the light lerps alone cannot dim — scale every standard
     material's envMapIntensity with the same k (bases recorded on
     first sight, restored exactly at k = 0). The Disc's own lamps
     and screens are unlit materials and stay bright: the craft
     carries its own light into the dark. */
  if (k > 0.0005 || envMats.size) {
    for (const [m, base] of envMats) m.envMapIntensity = base * (1 - 0.88 * k);
  }
  renderer.toneMappingExposure = ENV_BASE.exposure + (0.86 - ENV_BASE.exposure) * k;
  scene.fog.color.copy(FOG_DAY).lerp(FOG_NIGHT, k);
  scene.fog.near = 55 + (700 - 55) * k;
  scene.fog.far = 430 + (3600 - 430) * k;
  if (spaceGroup) {
    spaceGroup.visible = k > 0.002;
    spaceGroup.userData.earthGroup.visible = k > 0.02;
    /* Phase A U1 re-time: the starfield LEADS the dimming — pano
       and stars begin at k=0 and are well up while the world dims
       behind them, so no frame of the entry is near-black. */
    panoMat.opacity = 0.97 * envStep(0.0, 0.42, k);
    starsMatA.opacity = envStep(0.0, 0.55, k);
    starsMatB.opacity = envStep(0.05, 0.65, k);
  }
  /* the ground dressing fades as the world becomes space: by the
     time the Earth is the view below, the valley is GONE — a
     terrain plane hanging over a planet read as a green square
     slab in Johnny's recording (2026-12-28). The fade keys off
     the same altitude function as everything else in this
     function, so the descent restores the valley at the same
     heights it left, exactly. */
  if (valleyGroup) {
    const vf = 1 - envStep(0.30, 0.60, k);
    valleyGroup.visible = vf > 0.02;
    decalGroup.visible = valleyGroup.visible;
    if (vf < 0.995 && !valleyGroup._fading) {
      valleyGroup._fading = true;
      for (const m of valleyFadeMats) m.transparent = true;
    }
    if (valleyGroup._fading) {
      for (const m of valleyFadeMats) m.opacity = m.userData.baseOp * vf;
      if (vf >= 0.995) {
        valleyGroup._fading = false;
        for (const m of valleyFadeMats) { m.opacity = m.userData.baseOp; m.transparent = m.userData.baseTransparent; }
      }
    }
  }
  if (discParkBlob && discGroup) {
    const h = Math.max(0, discGroup.position.y - terrainY(DISC_POS.x, DISC_POS.z));
    discParkBlob.material.opacity = 0.55 * (1 - envStep(0.5, 5, h));
  }
}
function updateEnv(dt) {
  /* the day-to-night climb keys off the CRAFT's altitude while
     it flies or holds — the watch camera trails below it, and
     the sky should turn with the Disc, not with the camera */
  const altY = (flight || spaceHold) && discGroup ? discGroup.position.y + 2.0 : pos.y;
  const target = envStep(20, 220, altY);
  if (envK < 0) applyEnv(target);
  else if (Math.abs(target - envK) > 0.0004) {
    const step = Math.sign(target - envK) * Math.min(Math.abs(target - envK), dt * 0.8);
    applyEnv(clampN(envK + step, 0, 1));
  }
  if (spaceGroup && spaceGroup.visible) {
    if (earthSpin) earthSpin.rotation.y += dt * 0.004;
    if (cloudSpin) cloudSpin.rotation.y += dt * 0.0055;
    for (const s of spaceSpin) s.rotation.y += dt * 0.0012;
  }
}

/* THE TELESCOPES — the same real instrument twice: on the porch,
   where the room's visitors have always found it, and on the lawn
   beside the Disc, its pier set in the grass (the mock's pair). */
let porchScope = null, lawnScope = null;
{
  const pg = makePorchTelescope(renderer);
  porchScope = { root: pg, api: pg.userData.api };
  porchScope.root.position.set(4.3, 0.012, 7.3);
  porchScope.root.rotation.y = Math.PI;
  scene.add(porchScope.root);
  blob(0.62, 4.3, 0.03, 7.3, 0.5);
  const lg = makePorchTelescope(renderer);
  lawnScope = { root: lg, api: lg.userData.api };
  lawnScope.root.position.set(-5.8, terrainY(-5.8, 11.4), 11.4);
  lawnScope.root.rotation.y = 0.6;
  scene.add(lawnScope.root);
  blob(0.62, -5.8, terrainY(-5.8, 11.4) + 0.03, 11.4, 0.5);
}

/* ---------------- stations ----------------
   The same choreography the room has always run: tap a thing and
   the camera centres it and the pill names it; tap the pill (or the
   thing again) and you walk over; the pill's button plays. Each
   station carries its seat, its composed frame, and its walk-over
   stand point. */
const DISC_EYE = new THREE.Vector3(DISC_POS.x, terrainY(DISC_POS.x, DISC_POS.z) + DISC_HOVER + 1.35, DISC_POS.z);
const HOME = { p: new THREE.Vector3(0, 1.62, -3.9), t: new THREE.Vector3(0.8, 2.0, 12.0) };
const STATIONS = {
  universe:   { seat: { p: new THREE.Vector3(-4.7, 0, 8.4), t: DISC_EYE }, name: 'Explore the Known Universe', sub: 'Board the Disc — fly out', anchor: () => discGroup, stand: new THREE.Vector3(-4.7, 0, 8.4), standT: DISC_EYE },
  telescope:  { seat: { p: new THREE.Vector3(5.3, 0, 8.7), t: new THREE.Vector3(4.05, 1.35, 7.1) }, name: 'The Telescope', sub: 'Step to the eyepiece', anchor: () => porchScope && porchScope.root, stand: new THREE.Vector3(5.3, 0, 8.7), standT: new THREE.Vector3(4.05, 1.35, 7.1) },
  lawnscope:  { seat: { p: new THREE.Vector3(-4.95, 0, 9.95), t: new THREE.Vector3(-5.85, terrainY(-5.8, 11.4) + 1.3, 11.4) }, name: 'The Telescope', sub: 'On the lawn, beside the Disc', anchor: () => lawnScope && lawnScope.root, stand: new THREE.Vector3(-4.95, 0, 9.95), standT: new THREE.Vector3(-5.85, terrainY(-5.8, 11.4) + 1.3, 11.4) },
  snowboard:  { seat: { p: new THREE.Vector3(-5.45, 0, 3.35), t: new THREE.Vector3(-7.45, 1.15, 3.35) }, name: 'Snowboard', sub: 'Being rebuilt in HD — back soon', anchor: () => boardGroup, stand: new THREE.Vector3(-5.45, 0, 3.35), standT: new THREE.Vector3(-7.45, 1.15, 3.35) },
  /* lookY: the look model pitches only on the visitor's drag —
     a seat's target steers yaw alone — so a station whose subject
     hangs above eye height must carry its arrival pitch itself.
     The painting's canvas centre (y 3.85) stands 2.23 m above the
     seat's eye over 4.76 m: atan(2.23/4.76) = 0.438 rad. Without
     it the canvas read in the top sliver of the frame (the Build B
     gate's painting gap); with it the canvas centres. */
  painting:   { seat: { p: new THREE.Vector3(0, 0, -1.3), t: new THREE.Vector3(0, 3.85, -6.06) }, name: 'The Living Painting', sub: 'Step into AR World', anchor: () => byName.PaintingCanvas, stand: new THREE.Vector3(0, 0, -1.3), standT: new THREE.Vector3(0, 3.85, -6.06), lookY: 0.438 },
  threads:    { seat: { p: new THREE.Vector3(0, 0, -1.3), t: new THREE.Vector3(0, 3.85, -6.06) }, name: 'Threads', sub: 'Woven light — step in', anchor: () => byName.PaintingCanvas, stand: new THREE.Vector3(0, 0, -1.3), standT: new THREE.Vector3(0, 3.85, -6.06), lookY: 0.438 },
  linerider:  { seat: { p: new THREE.Vector3(0.15, 0, -3.35), t: new THREE.Vector3(0.15, 0.62, -4.55) }, name: 'Line Rider', sub: 'Draw a track — ride it', anchor: () => byName.StIPad, stand: new THREE.Vector3(0.15, 0, -3.35), standT: new THREE.Vector3(0.15, 0.62, -4.55) },
  frequency:  { seat: { p: new THREE.Vector3(4.9, 0, -3.15), t: new THREE.Vector3(6.15, 0.95, -4.5) }, name: 'Frequency Generator', sub: 'Play it by ear', anchor: () => byName.StFreqBody, stand: new THREE.Vector3(4.9, 0, -3.15), standT: new THREE.Vector3(6.15, 0.95, -4.5) },
  deskfin:    { seat: { p: new THREE.Vector3(5.55, 0, -2.35), t: new THREE.Vector3(7.35, 1.2, -2.35) }, name: 'Finance', sub: 'The market, on the desk', anchor: () => byName.ScrDeskFin, stand: new THREE.Vector3(5.55, 0, -2.35), standT: new THREE.Vector3(7.35, 1.2, -2.35) },
  deskbtc:    { seat: { p: new THREE.Vector3(5.55, 0, 0.35), t: new THREE.Vector3(7.35, 1.2, 0.35) }, name: 'Bitcoin', sub: 'The indicator, on the desk', anchor: () => byName.ScrDeskBtc, stand: new THREE.Vector3(5.55, 0, 0.35), standT: new THREE.Vector3(7.35, 1.2, 0.35) },
  viewworld:  { seat: { p: new THREE.Vector3(-5.6, 0, -3.4), t: new THREE.Vector3(-7.6, 2.2, -3.4) }, name: 'View the World', sub: 'Scroll with care', anchor: () => byName.VWorldCanvas, stand: new THREE.Vector3(-5.6, 0, -3.4), standT: new THREE.Vector3(-7.6, 2.2, -3.4) },
};
const TAP_TARGETS = [];
for (const id of Object.keys(STATIONS)) {
  const a = STATIONS[id].anchor();
  if (a) { a.traverse(o => { o.userData.station = id; }); TAP_TARGETS.push(a); }
}

/* ---------------- camera, look, walk ----------------
   THE TURN, rebuilt: `axis` is where the seat or the walk faces;
   the visitor's drag accumulates FREE YAW on top of it — unbounded,
   both directions, standing or walking — so a full turn is always
   possible. Glides reset the offset: an arrival is composed. */
const AXIS0 = Math.atan2(HOME.t.x - HOME.p.x, HOME.t.z - HOME.p.z);
let pos = HOME.p.clone();
let axis = AXIS0;
const look = { x: 0, y: 0 };
let glide = null, flight = null, stPush = null, scopeMode = false;
let centredId = null, arrivedId = null, hostActive = true;
let lastInteract = performance.now();
const easeIO = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
function floorYAt(x, z) { return (z > 6.25 && z < 8.0 && Math.abs(x) < 7.7) ? 0.012 : terrainY(x, z); }
function eyeY(x, z) { return floorYAt(x, z) + 1.62; }
function applyLook(dt) {
  const yaw = axis + look.x;
  const pitch = look.y;
  const cp = Math.cos(pitch);
  const dir = new THREE.Vector3(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp);
  camera.position.copy(pos);
  camera.lookAt(pos.clone().add(dir));
  if (dt != null && Math.abs(fovGoal - camera.fov) > 0.01) {
    camera.fov += (fovGoal - camera.fov) * Math.min(1, dt * 7);
    camera.updateProjectionMatrix();
  }
}
applyLook();
/* seats carry a FLOOR point (y=0 indoors, terrain on the lawn);
   the eye rides 1.62 above it */
function seatPos(s) { const p = s.p.clone(); p.y = eyeY(p.x, p.z); return p; }
function glideTo(p2, t2, dur, done, ly1) {
  /* Phase A P1: glideTo RETARGETS. pos/axis/look are the loop's
     live interpolated state, so a glide built mid-glide starts
     from exactly where the camera is now — a tap during a running
     glide is honoured by steering the glide to the new target,
     never overwritten-and-lost (the v203 tap-tour failure: a tap
     landing inside another move had no reliable effect). The old
     glide's done callback dies with it, which is the visitor's
     intent: they changed their mind. */
  const a2 = Math.atan2(t2.x - p2.x, t2.z - p2.z);
  let da = a2 - axis;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  glide = {
    p0: pos.clone(), p1: p2.clone(), a0: axis, a1: axis + da,
    lx0: look.x, ly0: look.y, ly1: ly1 || 0, t: 0, dur: dur || 1.15, done: done || null,
  };
}
function centre(id) {
  const st = STATIONS[id];
  if (!st || flight || stPush || spaceHold) return;
  if (id === 'universe') buildSpaceLayer();
  lastInteract = performance.now();
  centredId = id;
  arrivedId = null;
  glideTo(seatPos(st.seat), st.seat.t, 1.15, null, st.lookY || 0);
  if (glide) glide.forId = id;
  fovMode = 'station'; fovGoal = vfovFor('station');
  showPill(id, false);
}
function approach(id) {
  const st = STATIONS[id];
  if (!st || flight || stPush || spaceHold) return;
  /* Phase A U1 (Johnny's change order, 2026-12-30): the Universe
     station has NO approach-to-the-stand move. The pill tap starts
     the takeoff directly — from the home seat / centred seat, in
     the flight camera's settled watch framing from the first
     frame. No seat blend, no close-up, no stand glide. */
  if (id === 'universe') { startFlight(); return; }
  lastInteract = performance.now();
  arrivedId = id;
  glideTo(seatPos({ p: st.stand }), st.standT, 1.25, () => openGame(id), st.lookY || 0);
  showPill(id, true);
}
function back() {
  if (flight || stPush) return;
  if (spaceHold) { startFlightBack(); return; }
  lastInteract = performance.now();
  centredId = null; arrivedId = null;
  glideTo(seatPos(HOME), HOME.t, 1.25);
  fovMode = 'home'; fovGoal = vfovFor('home');
  hidePill();
}
function openGame(id) {
  const host = window.__roomHost;
  if (id === 'universe') { if (spaceHold) startFlightBack(); else startFlight(); return; }
  if (id === 'telescope' || id === 'lawnscope') {
    const scope = id === 'telescope' ? porchScope : lawnScope;
    if (scope) { startScopePush(scope); return; }
  }
  if (id === 'snowboard') {
    try { sessionStorage.setItem('games-room-snowboard-return-v1', 'snowboard'); } catch (e) { /* private mode */ }
    location.href = 'snowboard.html';
    return;
  }
  if (host && host.enterGame) host.enterGame(id);
}
/* the eyepiece push: one continuous move from standing at the
   scope to looking through it — then the host swaps in the sky */
function startScopePush(scope) {
  const host = window.__roomHost;
  if (host && host.preEnter) host.preEnter('telescope');
  /* read the anchors' WORLD positions from the scopes themselves
     (2026-12-28 telescope fix): the old code copied the anchors
     into detached Object3Ds and read getWorldPosition off the
     copies — a detached copy's "world" position is just its
     local offset, so the push aimed at a point near the room's
     origin instead of the eyepiece in front of the visitor.
     telescope.js reads its own anchors exactly this way. */
  scope.root.updateWorldMatrix(true, true);
  const ep = new THREE.Vector3(), op = new THREE.Vector3();
  scope.api.eyepiece.getWorldPosition(ep);
  scope.api.objective.getWorldPosition(op);
  const dir = op.clone().sub(ep).normalize();
  stPush = { p0: pos.clone(), ep, dir, t: 0, dur: 1.6, fired: false, scope };
  scopeMode = true;
}
function updateScopePush(dt) {
  stPush.t += dt / stPush.dur;
  const k = easeIO(clampN(stPush.t, 0, 1));
  const target = stPush.ep.clone().addScaledVector(stPush.dir, -0.02);
  pos.lerpVectors(stPush.p0, target, k);
  axis = Math.atan2(stPush.dir.x, stPush.dir.z);
  look.x = 0;
  look.y = Math.asin(clampN(stPush.dir.y, -1, 1));
  if (stPush.t >= 0.86 && !stPush.fired) {
    stPush.fired = true;
    const host = window.__roomHost;
    if (host && host.enterGame) host.enterGame('telescope');
  }
  if (stPush.t >= 1) stPush = null;
}
/* flight (2026-12-23 restructure; camera rebuilt 2026-12-25):
   ONE unbroken motion in ONE world — no second scene, no
   handover, no fade, no cut anywhere in the path. The Disc flies
   one Catmull-Rom path — off its struts, down the valley, through
   the mountains, and up to a high hold where the Earth fills the
   view below and the Milky Way is out — while the sky, sun and
   fog become night as a pure function of altitude (applyEnv).
   The return flies the same path backwards and parks the Disc
   on its struts; the seat state is restored exactly.

   THE CAMERA (Johnny, 2026-12-25, from his phone recording of
   v199): "the transition view flying away is not good at all…
   should be far away like 50 ft back watching the UFO fly like
   we had a month ago." The restructure had put the camera IN
   the dome riding the path: the hull filled the screen as a flat
   blue surface, the view tumbled through terrain bands on the
   way down, and the universe was unplayable. The month-ago room
   (room-photo.js, 2026-12-10) flew the craft while the camera
   stayed outside and settled back to watch the climb — that is
   the flight restored here, at this world's scale: the camera
   pulls back off the seat as the Disc lifts, then holds roughly
   50 ft (15 m) off — behind, above and to the side — watching
   the Disc fly the whole way, Disc in frame throughout. At the
   hold the camera ORBITS the hovering Disc: drag swings the
   view around the craft, the Earth and the stars around it.
   A terrain floor under the camera makes the under-ground
   frames of the old descent impossible. */
let flightCurve = null, flightU1 = 0, spaceHold = false;
let orbit = null; /* retired: the old hold's camera orbit — free flight replaced it */
/* FREE FLIGHT (2026-12-28 — Johnny: "I can't explore the
   universe, can't play the actual game"). The path flight now
   ENDS in the player's hands: at the path's end the craft is
   his — drag steers (yaw/pitch, banked turns), holding Walk
   (or W) is thrust, S brakes to a drift. The watch camera keeps
   the path flight's pose, flown by his heading instead of the
   curve's tangent. Nothing times out; the pill's "Fly home" is
   the only way back, and it rejoins the return path smoothly
   from wherever he has flown to. */
let freeFlight = false;
const ff = {
  yaw: 0, pitch: 0, speed: 0, bank: 0, yawVel: 0, lastYaw: 0,
  steered: false, t: 0, camFrom: null, camTgtFrom: null,
};
const _ffSide = new THREE.Vector3(1, 0, 0);
function buildFlightCurve() {
  if (flightCurve) return;
  const seat = seatPos(STATIONS.universe.seat);
  const dome = new THREE.Vector3(DISC_POS.x, terrainY(DISC_POS.x, DISC_POS.z) + 2.6, DISC_POS.z);
  const pts = [
    seat, dome,
    new THREE.Vector3(4, 9, 30),
    new THREE.Vector3(10, 16, 55),
    new THREE.Vector3(16, 38, 95),
    new THREE.Vector3(10, 70, 155),
    new THREE.Vector3(-15, 190, 215),
    new THREE.Vector3(0, 300, 265),
    new THREE.Vector3(10, 370, 320),
    new THREE.Vector3(30, 430, 360),
  ];
  flightCurve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
  flightCurve.arcLengthDivisions = 400;
  let best = 0, bd = Infinity;
  for (let i = 0; i <= 400; i++) {
    const u = i / 400;
    const d = flightCurve.getPointAt(u).distanceToSquared(dome);
    if (d < bd) { bd = d; best = u; }
  }
  flightU1 = best;
}
function parkDisc() {
  if (!discGroup) return;
  discGroup.position.copy(DISC_POS);
  discGroup.position.y = parkY();
  discGroup.rotation.set(0, 0, 0);
}
/* the parked craft's offsets on the flight path: the curve runs
   at dome height, so the group's origin rides this far under the
   curve point, and its visual centre this far above its origin */
function craftYOff() { return craft === 'disc' ? 2.6 - DISC_HOVER : 1.0; }
function craftCLift() { return craft === 'disc' ? 1.55 : 1.0; }
function startFlight() {
  if (flight || spaceHold) return;
  buildSpaceLayer();
  buildFlightCurve();
  /* Phase A U1: the flight STARTS in its settled watch pose —
     ~50 ft off the Disc, behind/above/to the side, exactly the
     offset updateFlight holds for the whole climb — computed at
     the path's dome point. The head blend therefore begins at
     the watch pose itself: no blend out of any seat, no close-up
     frame anywhere in the entry. */
  const _fp0 = flightCurve.getPointAt(flightU1), _ft0 = flightCurve.getTangentAt(flightU1);
  const _fc0 = _fp0.clone(); _fc0.y = _fp0.y - craftYOff() + craftCLift();
  const _fs0 = new THREE.Vector3().crossVectors(_ft0, UP_Y);
  if (_fs0.lengthSq() > 0.04) _fs0.normalize(); else _fs0.set(1, 0, 0);
  const _fu0 = UP_Y.clone().addScaledVector(_ft0, -_ft0.y);
  if (_fu0.lengthSq() > 0.04) _fu0.normalize(); else _fu0.set(0, 1, 0);
  const watchPos = _fc0.clone().addScaledVector(_ft0, -12.5).addScaledVector(_fs0, 3.0).addScaledVector(_fu0, 4.6);
  const watchTgt = _fc0.clone().addScaledVector(_ft0, 3.5);
  flight = {
    t: 0, dur: 17, back: false,
    camFrom: watchPos, camTgtFrom: watchTgt,
    side: _fs0.clone(),
  };
  /* the flight is watched at the room's wide home field, as the
     month-ago flight was — the station close-up field is for
     seats, and at 15 m it would crop the Disc out of frame */
  fovMode = 'home'; fovGoal = vfovFor('home');
  centredId = 'universe'; arrivedId = null;
  hidePill();
}
function startFlightBack() {
  if (!flight && !spaceHold) return;
  if (flight && flight.back) return;
  buildFlightCurve();
  const uNow = flight ? easeIO(clampN(flight.t, 0, 1)) : 1;
  /* the way home starts from wherever the camera is — in free
     flight, from the player's own position — and blends into
     the watch framing instead of snapping to it */
  const tgt = discGroup
    ? discGroup.position.clone().add(new THREE.Vector3(0, craftCLift(), 0))
    : DISC_EYE.clone();
  flight = {
    t: clampN(1 - uNow, 0.001, 1), dur: 15, back: true,
    camFrom: pos.clone(), camTgtFrom: tgt,
    side: new THREE.Vector3(1, 0, 0),
  };
  /* free flight can end anywhere in a wide sky, but the return
     path starts at the old hold point: the craft REJOINS it —
     a smooth blend from wherever it is to the path's end over
     the first seconds of the way home, never a teleport */
  if (freeFlight && discGroup) {
    flight.rejoin = {
      p0: discGroup.position.clone(), yaw0: ff.yaw, pitch0: ff.pitch,
      t: 0, dur: 3.2,
    };
  }
  freeFlight = false;
  orbit = null;
  spaceHold = false;
  hidePill();
}
const _fp = new THREE.Vector3(), _ft = new THREE.Vector3();
const _fc = new THREE.Vector3(), _fs = new THREE.Vector3(),
  _fd = new THREE.Vector3(), _fl = new THREE.Vector3(), _fv = new THREE.Vector3(),
  _fu = new THREE.Vector3();
const UP_Y = new THREE.Vector3(0, 1, 0);
function updateFlight(dt) {
  flight.t += dt / flight.dur;
  const t = clampN(flight.t, 0, 1);
  const u = flight.back ? 1 - easeIO(t) : easeIO(t);
  flightCurve.getPointAt(u, _fp);
  flightCurve.getTangentAt(u, _ft);
  if (flight.back) _ft.multiplyScalar(-1);
  const yOff = craftYOff(), cLift = craftCLift();
  /* the craft flies the path once the path reaches the dome
     point; before that it waits on its struts */
  const airborne = u >= flightU1;
  if (discGroup) {
    if (airborne) {
      discGroup.position.set(_fp.x, _fp.y - yOff, _fp.z);
      discGroup.rotation.order = 'YXZ';
      discGroup.rotation.y = Math.atan2(_ft.x, _ft.z);
      discGroup.rotation.x = craft === 'disc' ? -Math.asin(clampN(_ft.y, -1, 1)) * 0.55 : 0;
      discGroup.rotation.z = 0;
    } else {
      parkDisc();
    }
  }
  /* the rejoin: on the way home from free flight, the craft
     blends from wherever the player left it onto the path —
     position and heading together, eased, over ~3 s */
  let rejoined = false;
  if (flight.rejoin && discGroup) {
    const rj = flight.rejoin;
    rj.t += dt / rj.dur;
    const rk = easeIO(clampN(rj.t, 0, 1));
    discGroup.position.lerpVectors(rj.p0, discGroup.position, rk);
    let dyaw = discGroup.rotation.y - rj.yaw0;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    discGroup.rotation.y = rj.yaw0 + dyaw * rk;
    discGroup.rotation.x = (-Math.sin(rj.pitch0) * 0.55) * (1 - rk) + discGroup.rotation.x * rk;
    discGroup.rotation.z = (craft === 'disc' ? ff.bank : 0) * (1 - rk);
    rejoined = true;
    if (rj.t >= 1) flight.rejoin = null;
  }
  _fc.set(_fp.x, _fp.y - yOff + cLift, _fp.z);
  if (!airborne) _fc.set(DISC_POS.x, parkY() + cLift, DISC_POS.z);
  if (rejoined && discGroup) _fc.set(discGroup.position.x, discGroup.position.y + cLift, discGroup.position.z);
  /* the watch position: ~50 ft off the craft — behind the line
     of flight, above it, a little to the side — so the Disc sits
     in frame with the valley (then the sky) around it */
  _fs.crossVectors(_ft, UP_Y);
  if (_fs.lengthSq() > 0.04) { _fs.normalize(); flight.side.copy(_fs); }
  _fd.copy(_fc).addScaledVector(_ft, -12.5).addScaledVector(flight.side, 3.0);
  /* the lift is measured perpendicular to the line of flight,
     not against world-up: a world-up lift cancels against the
     backward offset on the steep climb and pulls the camera in
     to ~9 m (second watch gate), where the brief wants a steady
     ~50 ft. Perpendicular, the offset's length is constant. */
  _fu.copy(UP_Y).addScaledVector(_ft, -_ft.y);
  if (_fu.lengthSq() > 0.04) { _fu.normalize(); _fd.addScaledVector(_fu, 4.6); }
  else _fd.y += 4.6;
  _fl.copy(_fc).addScaledVector(_ft, 3.5);
  /* head blend: out of the seat (or out of the player's orbit)
     and into the watch framing; tail blend on the way home:
     back down to the seat as the craft parks */
  const hb = flight.back ? 1 - envStep(0, 0.10, t) : 1 - envStep(flightU1, flightU1 + 0.10, u);
  if (hb > 0) {
    _fd.lerp(flight.camFrom, hb);
    _fl.lerp(flight.camTgtFrom, hb);
  }
  if (flight.back) {
    const tb = envStep(0.86, 1.0, t);
    if (tb > 0) {
      /* Phase A U1: the return lands at the HOME seat — the
         Universe stand seat no longer exists in the choreography */
      _fd.lerp(seatPos(HOME), tb);
      _fl.lerp(HOME.t, tb);
    }
  }
  /* the pose is deterministic, as the month-ago flight's was:
     the path and both blends are smooth by construction, and a
     damped follow lags metres behind its target at flight
     speed (the first watch gate measured the camera drifting
     to 28 m on the steep climb). Posed directly, the watch
     distance is the offset's own length the whole way. */
  pos.copy(_fd);
  /* the camera never goes under the ground it flies over */
  if (hb < 0.5) {
    const gy = terrainY(pos.x, pos.z) + 1.7;
    if (pos.y < gy) pos.y = gy;
  }
  _fv.copy(_fl).sub(pos);
  const flLen = _fv.length() || 1;
  axis = Math.atan2(_fv.x, _fv.z);
  look.x = 0;
  look.y = Math.asin(clampN(_fv.y / flLen, -1, 1));
  if (!flight.back && flight.t >= 1) {
    /* the path ends — the flight becomes the PLAYER'S. The
       craft keeps the path's arrival heading and a gentle
       cruise; from here the drag steers it and Walk is thrust
       (updateFreeFlight). The camera blends out of the arrival
       framing into the same watch pose, now flown by his
       heading. The pill offers the flight home; nothing here
       times out, ever. */
    flight = null;
    spaceHold = true;
    freeFlight = true;
    centredId = 'universe'; arrivedId = 'universe';
    ff.yaw = Math.atan2(_ft.x, _ft.z);
    ff.pitch = Math.asin(clampN(_ft.y, -1, 1)) * 0.6;
    ff.speed = 9; ff.bank = 0; ff.yawVel = 0; ff.lastYaw = ff.yaw;
    ff.steered = false; ff.t = 0;
    ff.camFrom = pos.clone();
    ff.camTgtFrom = _fc.clone();
    refreshChrome();
    return;
  }
  if (flight.back && flight.t >= 1) {
    flight = null;
    spaceHold = false;
    orbit = null;
    parkDisc();
    /* Phase A U1: land back at the HOME seat, pill hidden —
       the entry's mirror image, no stand seat anywhere */
    pos.copy(seatPos(HOME));
    axis = Math.atan2(HOME.t.x - pos.x, HOME.t.z - pos.z);
    look.x = 0; look.y = 0;
    centredId = null; arrivedId = null;
    fovMode = 'home'; fovGoal = vfovFor('home');
    hidePill();
    applyLook();
  }
}
/* FREE FLIGHT: the player flies the Disc. Runs before applyLook
   in the loop while freeFlight stands; the drag handler owns
   ff.yaw / ff.pitch, the Walk hold (or W/S keys) owns ff.speed.
   The camera is the path flight's watch pose — ~50 ft off,
   behind, above, to the side — with the craft's own heading in
   place of the curve's tangent, so the Disc stays framed exactly
   as it was all the way up. The bounds never stop the player:
   the sky's far edge curves his heading gently home, and the
   floor is the terrain itself, ridden 12 m above its surface. */
const _fh = new THREE.Vector3();
function updateFreeFlight(dt) {
  if (!discGroup) return;
  ff.t += dt;
  const thrust = walking || keysDown.has('w') || keysDown.has('arrowup');
  const brake = keysDown.has('s') || keysDown.has('arrowdown');
  const target = thrust ? 30 : brake ? 2.5 : 8;
  ff.speed += (target - ff.speed) * Math.min(1, dt * (thrust ? 0.9 : 0.45));
  const cp = Math.cos(ff.pitch);
  _fh.set(Math.sin(ff.yaw) * cp, Math.sin(ff.pitch), Math.cos(ff.yaw) * cp);
  discGroup.position.addScaledVector(_fh, ff.speed * dt);
  const p = discGroup.position;
  /* the far edge: past ~900 m out, the heading bends home at a
     rate that grows with the overshoot — a curve, not a wall */
  const rr = Math.hypot(p.x, p.z - 60);
  if (rr > 900) {
    let dyaw = Math.atan2(-p.x, 60 - p.z) - ff.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    ff.yaw += dyaw * Math.min(1, dt * 0.25 * (1 + (rr - 900) / 300));
  }
  if (p.y > 640) { p.y = 640; ff.pitch = Math.min(ff.pitch, 0); }
  const floorHere = terrainY(p.x, p.z) + 12;
  if (p.y < floorHere) { p.y = floorHere; ff.pitch = Math.max(ff.pitch, 0); }
  /* banked turns: the hull rolls into the turn at the rate the
     player's own steering sets, and levels as he centres */
  const yv = dt > 0.0001 ? (() => { let d = ff.yaw - ff.lastYaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d / dt; })() : 0;
  ff.lastYaw = ff.yaw;
  ff.yawVel += (yv - ff.yawVel) * Math.min(1, dt * 5);
  ff.bank += (clampN(-ff.yawVel * 0.22, -0.5, 0.5) - ff.bank) * Math.min(1, dt * 3.5);
  discGroup.rotation.order = 'YXZ';
  discGroup.rotation.y = ff.yaw;
  discGroup.rotation.x = -Math.sin(ff.pitch) * 0.55;
  discGroup.rotation.z = craft === 'disc' ? ff.bank : 0;
  /* the watch pose, flown by the player's heading */
  const cLift = craftCLift();
  _fc.set(p.x, p.y + cLift, p.z);
  _fs.crossVectors(_fh, UP_Y);
  if (_fs.lengthSq() > 0.04) { _fs.normalize(); _ffSide.copy(_fs); }
  _fd.copy(_fc).addScaledVector(_fh, -12.5).addScaledVector(_ffSide, 3.0);
  _fu.copy(UP_Y).addScaledVector(_fh, -_fh.y);
  if (_fu.lengthSq() > 0.04) { _fu.normalize(); _fd.addScaledVector(_fu, 4.6); }
  else _fd.y += 4.6;
  _fl.copy(_fc).addScaledVector(_fh, 3.5);
  /* head blend: out of the arrival framing and into the watch
     pose over the first ~1.4 s, exactly as the climb blended
     out of the seat */
  const hb = 1 - envStep(0, 1.4, ff.t);
  if (hb > 0 && ff.camFrom) {
    _fd.lerp(ff.camFrom, hb);
    _fl.lerp(ff.camTgtFrom, hb);
  }
  pos.copy(_fd);
  const gy = terrainY(pos.x, pos.z) + 1.7;
  if (pos.y < gy) pos.y = gy;
  _fv.copy(_fl).sub(pos);
  const flLen = _fv.length() || 1;
  axis = Math.atan2(_fv.x, _fv.z);
  look.x = 0;
  look.y = Math.asin(clampN(_fv.y / flLen, -1, 1));
}
function updateHoldCamera(tt, dt) {
  if (freeFlight) { updateFreeFlight(dt || 0.016); return; }
  if (!spaceHold || !orbit || !discGroup) return;
  discGroup.position.y = orbit.cy - craftCLift() + Math.sin(tt * 0.5) * 0.18;
  const ce = Math.cos(orbit.el);
  pos.set(
    discGroup.position.x + Math.sin(orbit.az) * ce * orbit.r,
    orbit.cy + Math.sin(orbit.el) * orbit.r,
    discGroup.position.z + Math.cos(orbit.az) * ce * orbit.r,
  );
  _fv.set(discGroup.position.x - pos.x, orbit.cy - pos.y, discGroup.position.z - pos.z);
  axis = Math.atan2(_fv.x, _fv.z);
  look.x = 0;
  look.y = Math.asin(clampN(_fv.y / (orbit.r || 1), -1, 1));
}

/* ---------------- the pill, the walk button, the hint ----------------
   The host page's chrome contract, exactly as the room it replaces
   honoured it: #gr-pill is an EMPTY shell in games.html — the
   module writes the name and the sub into their own elements (the
   sub a <small>, which the page's CSS already styles) and reveals
   the pill with the .on class AND display, each host honouring its
   own mechanism. The Walk button and the move hint are the settled
   originals, restored verbatim: same seat, same size, same glass,
   same words. */
const pillEl = document.getElementById('gr-pill');
let pillName = document.getElementById('gr-pill-name');
let pillSub = document.getElementById('gr-pill-sub');
if (pillEl && !pillName) {
  pillName = document.createElement('span');
  pillName.id = 'gr-pill-name';
  pillEl.appendChild(pillName);
}
if (pillEl && !pillSub) {
  pillSub = document.createElement('small');
  pillSub.id = 'gr-pill-sub';
  pillEl.appendChild(pillSub);
}
const swapEl = document.getElementById('gr-swap');
const backEl = document.getElementById('gr-back');
let hasWalked = false;
function showPill(id, arrived) { refreshChrome(); }
function hidePill() { refreshChrome(); }
function moveHintTick() {
  if (!moveHintEl) return;
  /* in free flight the hint teaches the flight controls until
     the player's first steer, then gets out of the way */
  if (freeFlight) {
    moveHintEl.textContent = 'Drag to steer \u00b7 hold Walk for speed';
    moveHintEl.classList.toggle('on', !ff.steered);
    return;
  }
  moveHintEl.textContent = 'Hold Walk to walk \u00b7 drag to look';
  const show = !hasWalked && hostActive && !centredId && !flight && !stPush && !scopeMode;
  moveHintEl.classList.toggle('on', !!show);
}
function refreshChrome() {
  if (pillEl) {
    const show = !!centredId && !flight && !scopeMode && hostActive;
    pillEl.style.display = show ? '' : 'none';
    pillEl.classList.toggle('on', show);
    if (show && pillName && pillSub) {
      if (spaceHold) {
        pillName.textContent = 'The Known Universe';
        pillSub.textContent = 'Fly home';
      } else {
        pillName.textContent = STATIONS[centredId].name;
        pillSub.textContent = STATIONS[centredId].sub;
      }
    }
  }
  if (swapEl) {
    const showSwap = centredId === 'universe' && !flight && !spaceHold;
    swapEl.style.display = showSwap ? '' : 'none';
    swapEl.classList.toggle('on', showSwap);
    swapEl.textContent = craft === 'disc' ? '⇄ Starman' : '⇄ Disc';
  }
  if (backEl) backEl.style.display = centredId ? '' : 'none';
  moveHintTick();
}

let walkBtn = document.getElementById('gr-walk');
if (!walkBtn) {
  const st = document.createElement('style');
  st.textContent = '#gr-walk { position:absolute; right:14px; bottom:calc(18px + env(safe-area-inset-bottom)); z-index:29;'
    + ' min-width:78px; min-height:56px; padding:8px 14px; border-radius:999px; border:1px solid rgba(255,255,255,.22);'
    + ' background:rgba(20,16,10,.45); color:#fff; backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px);'
    + ' font:600 14px -apple-system,"SF Pro Text",sans-serif; text-align:center; touch-action:none;'
    + ' -webkit-touch-callout:none; -webkit-user-select:none; user-select:none; cursor:pointer; }'
    + ' #gr-walk small { display:block; font-weight:400; font-size:11px; opacity:.75; letter-spacing:.04em; margin-top:1px; }'
    + ' #gr-walk.gr-pressed { background:rgba(255,217,138,.45); }'
    + ' #gr-walk.on { background:rgba(47,111,208,.55); }';
  document.head.appendChild(st);
  walkBtn = document.createElement('button');
  walkBtn.id = 'gr-walk';
  walkBtn.type = 'button';
  walkBtn.setAttribute('aria-label', 'Hold to walk');
  walkBtn.innerHTML = 'Walk<small>hold</small>';
  (document.getElementById('gr-room') || document.body).appendChild(walkBtn);
}
/* the one-line teacher: shown on arrival until the visitor's first
   real walk input, then never again this visit */
let moveHintEl = document.getElementById('gr-movehint');
if (!moveHintEl) {
  const st = document.createElement('style');
  st.textContent = '#gr-movehint { position:absolute; left:50%; transform:translateX(-50%); z-index:29;'
    + ' bottom:calc(20px + env(safe-area-inset-bottom)); padding:7px 14px; border-radius:999px;'
    + ' border:1px solid rgba(255,255,255,.18); background:rgba(20,16,10,.42); color:rgba(255,255,255,.85);'
    + ' backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px); pointer-events:none;'
    + ' font:400 12px -apple-system,"SF Pro Text",sans-serif; letter-spacing:.02em; white-space:nowrap;'
    + ' opacity:0; transition:opacity .4s ease; }'
    + ' #gr-movehint.on { opacity:1; }';
  document.head.appendChild(st);
  moveHintEl = document.createElement('div');
  moveHintEl.id = 'gr-movehint';
  moveHintEl.textContent = 'Hold Walk to walk \u00b7 drag to look';
  (document.getElementById('gr-room') || document.body).appendChild(moveHintEl);
}
/* DOM wiring (once; games.html owns the elements) */
if (!window.__roomWired) {
  window.__roomWired = true;
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
  on('gr-leave', 'click', () => { if (window.__roomHost && window.__roomHost.leave) window.__roomHost.leave(); else location.href = 'index.html'; });
  on('gr-pill', 'click', () => { if (spaceHold) { startFlightBack(); return; } if (centredId) (arrivedId === centredId ? openGame(centredId) : approach(centredId)); });
  on('gr-swap', 'click', () => { api.swap(craft === 'disc' ? 'starman' : 'disc'); refreshChrome(); });
  on('gr-back', 'click', () => back());
  /* Phase A P1: pressed-state feedback in the SAME event turn the
     finger lifts — capture phase on the room, before the click,
     before any glide starts. The .gr-pressed style is standing
     CSS in games.html (and in the dot/walk injected styles), so
     the feedback never waits on the render loop: when frames are
     seconds apart the visitor still sees the tap land. */
  const pressMark = e => {
    const t = e.target && e.target.closest ? e.target.closest('#gr-leave, #gr-pill, #gr-swap, #gr-back, #gr-walk, .gr-dot') : null;
    if (!t) return;
    t.classList.add('gr-pressed');
    if (window.__roomStats) window.__roomStats.lastPress = { t: performance.now(), id: t.id || 'gr-dot' };
    setTimeout(() => t.classList.remove('gr-pressed'), 400);
  };
  const roomHostEl = document.getElementById('gr-room');
  if (roomHostEl) {
    roomHostEl.addEventListener('pointerup', pressMark, true);
    roomHostEl.addEventListener('touchend', pressMark, true);
  }
}

/* ---------------- input: taps, drags, keys ----------------
   The tap law, carried over whole: a press that BARELY moves is a
   tap (8px circle, inside 500 ms); anything past the circle is a
   look-drag and can never fire. The drag accumulates free yaw —
   about 320° across one full screen width — and pitch within
   ±66°, so the visitor can always turn all the way around. */
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function stationAt(cx, cy) {
  ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(TAP_TARGETS, true);
  for (const h of hits) {
    let o = h.object;
    while (o) { if (o.userData.station) return o.userData.station; o = o.parent; }
  }
  /* nearest-dot fallback (2026-12-28 telescope fix): a tap that
     lands just off a station's 3D tap target — most often on or
     beside its gaze dot — should still centre THAT station, not
     whichever big target the ray happens to cross behind it
     (a tap beside the porch telescope's dot raycast straight
     into the Disc and centred the Universe). If the raycast
     found nothing, centre the station whose projected dot sits
     within ~28 px of the tap, nearest first. Only dots the
     visitor can actually see count (projected on-screen and
     not display-hidden). */
  let bestId = null, bestD = 28;
  for (const id of Object.keys(DOT_POINTS)) {
    const el = dotEls[id];
    if (el && el.style.display === 'none') continue;
    const r = stationRect(id);
    if (!r || !r.visible) continue;
    const d = Math.hypot(r.x - cx, r.y - cy);
    if (d < bestD) { bestD = d; bestId = id; }
  }
  return bestId;
}
let drag = null, walking = false;
const keysDown = new Set();
let roomWired = false;
function wireCanvas(c) {
  /* Drags are wired on the ROOM, as candidate drags. The Build B
     gate proved the failure this fixes: at HOME the named
     Universe dot sits at screen centre, and a press landing on it
     never reaches the canvas — the canvas saw 0 pointerdowns
     while the document saw every move, so no look-drag ever
     started. That is Johnny's "can't turn around", reproduced.
     Every press inside the room is therefore a CANDIDATE drag:
     it becomes a look-drag only once it moves past the tap
     circle, and only then is pointer capture taken (capture
     retargets the release, so a press that stays a tap still
     delivers its click to the dot or button it landed on, and a
     press that becomes a drag never fires that click). The Walk
     button stops its own pointerdown propagating, so holding to
     walk never candidates. Binding the room container also
     survives the revive contract: the host reseats the canvas
     inside the same room element. */
  const room = document.getElementById('gr-room') || c;
  if (roomWired || !room) return;
  roomWired = true;
  room.addEventListener('pointerdown', e => {
    lastInteract = performance.now();
    /* ONE drag at a time, owned by its pointer. The Walk button
       is a child of this room: while the visitor holds it with
       one thumb and drags to look with another, the holding
       thumb's own pointermove/pointerup events bubble up here.
       Before this guard, any of them rewrote or ended the look
       drag — the view jumped, the drag died mid-turn, and a
       stray release could land as a tap that centred a station:
       Johnny's "walking keeps glitching and losing my view and
       place" (2026-12-25). A second press now never hijacks or
       replaces the drag in progress. */
    if (drag) return;
    drag = {
      x: e.clientX, y: e.clientY, lx: look.x, ly: look.y, t: performance.now(),
      moved: false, onCanvas: e.target === canvas, pointerId: e.pointerId,
      oaz: orbit ? orbit.az : 0, oel: orbit ? orbit.el : 0,
      fyaw: ff.yaw, fpitch: ff.pitch,
    };
  });
  room.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      drag.moved = true;
      try { room.setPointerCapture(e.pointerId); } catch (err) { /* not critical */ }
    }
    if (!drag.moved || flight || stPush || scopeMode) return;
    if (freeFlight) {
      /* the drag STEERS the craft: sideways drag turns it (the
         same sign the hold's orbit used — drag right and the
         world swings the way your hand went), vertical drag
         pitches it — pull down to climb, push up to descend */
      ff.yaw = drag.fyaw - dx * 0.0045;
      ff.pitch = clampN(drag.fpitch + dy * 0.0032, -0.8, 0.8);
      if (!ff.steered) { ff.steered = true; moveHintTick(); }
      return;
    }
    if (spaceHold && orbit) {
      /* at the hold the drag orbits the camera around the Disc */
      orbit.az = drag.oaz - dx * 0.0052;
      orbit.el = clampN(drag.oel + dy * 0.0042, -1.15, 1.30);
      return;
    }
    look.x = drag.lx + dx / innerWidth * (Math.PI * 16 / 9);
    look.y = clampN(drag.ly - dy / innerHeight * 2.4, -1.15, 1.15);
  });
  room.addEventListener('pointerup', e => endDrag(e, false));
  room.addEventListener('pointercancel', e => endDrag(e, true));
  room.addEventListener('touchmove', e => { if (drag && drag.moved) e.preventDefault(); }, { passive: false });
}
function endDrag(e, cancelled) {
  if (!drag) return;
  /* only the drag's own pointer ends it — another finger's
     release (the Walk thumb coming up) must not */
  if (e && e.pointerId !== undefined && e.pointerId !== drag.pointerId) return;
  const wasTap = !cancelled && !drag.moved && performance.now() - drag.t < 500;
  const sx = drag.x, sy = drag.y, onCanvas = drag.onCanvas;
  drag = null;
  /* a tap that landed on a dot or a button belongs to that
     control's own click — the raycast tap path is only for
     presses that landed on the canvas itself. And a tap never
     centres a station while the visitor is walking or holding
     at the universe: a second finger's quick touch mid-walk
     yanked the camera to a station and lost the visitor's
     place; at the hold, the flight home is the pill's job. */
  if (!wasTap || !onCanvas || flight || stPush || scopeMode || spaceHold || walking || !hostActive) return;
  const id = stationAt(sx, sy);
  if (id) (centredId === id && arrivedId !== id) ? approach(id) : (arrivedId === id ? openGame(id) : centre(id));
}
wireCanvas(canvas);
{
  const walkOn = e => {
    if (e && e.preventDefault) e.preventDefault();
    e.stopPropagation();
    walking = true;
    walkBtn.classList.add('on');
    if (!hasWalked) { hasWalked = true; moveHintTick(); }
    lastInteract = performance.now();
  };
  const walkOff = () => { walking = false; walkBtn.classList.remove('on'); };
  walkBtn.addEventListener('pointerdown', walkOn);
  walkBtn.addEventListener('pointerup', walkOff);
  walkBtn.addEventListener('pointercancel', walkOff);
  walkBtn.addEventListener('lostpointercapture', walkOff);
  walkBtn.addEventListener('touchstart', walkOn, { passive: false });
  walkBtn.addEventListener('touchend', walkOff);
  walkBtn.addEventListener('touchcancel', walkOff);
}
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') { back(); return; }
  keysDown.add(e.key.toLowerCase());
});
window.addEventListener('keyup', e => keysDown.delete(e.key.toLowerCase()));

/* walking: hold Walk (or WASD / arrows) and you move the way you
   face — yaw included, so you can walk and turn together. The
   room's bounds and furniture are the same settled set, re-surveyed
   for the great room. */
const WALK_AREAS = [
  { x0: -7.35, x1: 7.35, z0: -5.85, z1: 5.95 },        /* the room */
  { x0: -7.35, x1: 7.35, z0: 5.95, z1: 9.9 },          /* the terrace */
  { x0: -16, x1: 16, z0: 9.9, z1: 44 },               /* the lawn and valley */
];
const WALK_BLOCKS = [
  { x0: -7.7, x1: -7.05, z0: -1.35, z1: 2.55 },       /* hearth breast */
  { x0: 6.85, x1: 7.7, z0: -3.9, z1: 1.9 },           /* the desk */
  { x0: 5.6, x1: 6.7, z0: -5.15, z1: -3.85 },         /* the Frequency Generator */
  { x0: -1.5, x1: 1.5, z0: -4.95, z1: -4.15 },        /* the bench */
  { x0: -5.85, x1: -4.45, z0: -0.9, z1: 2.1 },        /* the sofa */
  { x0: -6.9, x1: -5.8, z0: -0.25, z1: 1.45 },        /* the coffee table */
  { x0: 5.95, x1: 7.15, z0: -1.6, z1: -0.4 },         /* the desk chair */
];
const WALK_CIRCLES = [
  { x: DISC_POS.x, z: DISC_POS.z, r: DISC_R + 0.35 }, /* the Disc */
  { x: 4.3, z: 7.3, r: 0.62 },                        /* the porch telescope */
  { x: -5.8, z: 11.4, r: 0.62 },                      /* the lawn telescope */
  { x: -5.3, z: 3.1, r: 0.55 },                       /* the armchair */
];
const EYE_R = 0.26;
function walkStep(dt) {
  const kb = (keysDown.has('w') || keysDown.has('arrowup')) ? 1 : (keysDown.has('s') || keysDown.has('arrowdown')) ? -1 : 0;
  const fwd = (walking ? 1 : 0) + kb;
  const strafe = (keysDown.has('d') || keysDown.has('arrowright')) ? 1 : (keysDown.has('a') || keysDown.has('arrowleft')) ? -1 : 0;
  if (!fwd && !strafe) return;
  if (glide || flight || stPush || scopeMode || spaceHold) return;
  if (!hasWalked) { hasWalked = true; moveHintTick(); }
  centredId = null; arrivedId = null;
  hidePill();
  fovMode = 'home'; fovGoal = vfovFor('home');
  const yaw = axis + look.x;
  const sp = 1.6 * dt;
  let mx = (Math.sin(yaw) * fwd + Math.cos(yaw) * strafe) * sp;
  let mz = (Math.cos(yaw) * fwd - Math.sin(yaw) * strafe) * sp;
  const tryMove = (dx, dz) => {
    const nx = pos.x + dx, nz = pos.z + dz;
    const inArea = WALK_AREAS.some(a => nx > a.x0 + EYE_R && nx < a.x1 - EYE_R && nz > a.z0 + EYE_R && nz < a.z1 - EYE_R);
    if (!inArea) return false;
    if (WALK_BLOCKS.some(b => nx > b.x0 - EYE_R && nx < b.x1 + EYE_R && nz > b.z0 - EYE_R && nz < b.z1 + EYE_R)) return false;
    if (WALK_CIRCLES.some(c => Math.hypot(nx - c.x, nz - c.z) < c.r + EYE_R)) return false;
    pos.x = nx; pos.z = nz;
    return true;
  };
  if (!tryMove(mx, mz)) { tryMove(mx, 0) || tryMove(0, mz); }
  pos.y = eyeY(pos.x, pos.z);
  lastInteract = performance.now();
}

/* ---------------- gaze dots ----------------
   Each station wears a small dot; look at one and it opens with
   its name; tap it and you centre there. The room stays quiet —
   the dots are how it speaks. */
const DOT_POINTS = {
  universe: () => new THREE.Vector3(DISC_POS.x, terrainY(DISC_POS.x, DISC_POS.z) + DISC_HOVER + 1.65, DISC_POS.z),
  /* on the instrument itself (2026-12-28 telescope fix): the old
     point (3.4, 1.55, 7.5) floated ~0.95 m off the porch scope
     toward the room, so the pip — and the name chip Johnny
     tapped — rendered over the Disc behind it. The point now
     rides the scope's root at eyepiece height (+1.35 m). */
  telescope: () => porchScope
    ? new THREE.Vector3(porchScope.root.position.x, porchScope.root.position.y + 1.35, porchScope.root.position.z)
    : new THREE.Vector3(4.3, 1.36, 7.3),
  lawnscope: () => new THREE.Vector3(-5.8, terrainY(-5.8, 11.4) + 1.55, 11.4),
  snowboard: () => new THREE.Vector3(-7.3, 1.25, 3.35),
  painting: () => new THREE.Vector3(0, 3.85, -6.05),
  linerider: () => new THREE.Vector3(0.15, 0.66, -4.55),
  frequency: () => new THREE.Vector3(6.15, 1.05, -4.5),
  deskfin: () => new THREE.Vector3(7.3, 1.25, -2.35),
  deskbtc: () => new THREE.Vector3(7.3, 1.25, 0.35),
  viewworld: () => new THREE.Vector3(-7.5, 2.3, -3.4),
};
const dotEls = {};
{
  const dst = document.createElement('style');
  dst.textContent = '.gr-dot { position:absolute; z-index:28; transform:translate(-50%,-50%); display:flex; align-items:center; gap:7px;'
    + ' background:none; border:none; padding:10px; margin:0; cursor:pointer; -webkit-tap-highlight-color:transparent;'
    + ' -webkit-touch-callout:none; -webkit-user-select:none; user-select:none; touch-action:manipulation; }'
    + ' .gr-dot.gr-pressed .gr-dot-pip { background:#ffd98a; box-shadow:0 0 0 8px rgba(255,217,138,.35), 0 1px 6px rgba(10,10,20,.45); }'
    + ' .gr-dot-pip { width:11px; height:11px; border-radius:50%; background:rgba(255,255,255,.92); flex:none;'
    + ' box-shadow:0 0 0 5px rgba(255,255,255,.22), 0 1px 6px rgba(10,10,20,.45); }'
    + ' .gr-dot-name { position:absolute; left:calc(100% - 3px); top:50%; opacity:0; transform:translate(-3px,-50%); transition:opacity .3s ease, transform .3s ease;'
    + ' background:rgba(18,15,10,.55); color:#fff; border:1px solid rgba(255,255,255,.20); border-radius:999px;'
    + ' padding:5px 11px; font:500 12px -apple-system,"SF Pro Text",sans-serif; letter-spacing:.02em; white-space:nowrap;'
    + ' backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px); pointer-events:none; }'
    /* the name chip is part of the tap target (2026-12-28
       telescope fix): the chip renders OUTSIDE the dot button's
       box, and with pointer-events:none a tap on the visible
       words fell through to the canvas — where the raycast
       centred whatever stood behind the words (for the porch
       telescope, the Disc). While a dot is gaze-named its chip
       takes pointer events, and as the button's child its tap
       fires the button's own click. Unnamed chips (invisible)
       keep pointer-events:none from the base rule above, so
       they can never steal a tap. */
    + ' .gr-dot.named .gr-dot-name { opacity:1; transform:translate(0,-50%); pointer-events:auto; }';
  document.head.appendChild(dst);
  const host = document.getElementById('gr-room') || document.body;
  for (const id of Object.keys(DOT_POINTS)) {
    const d = document.createElement('button');
    d.className = 'gr-dot';
    d.dataset.station = id;
    d.setAttribute('aria-label', STATIONS[id].name);
    d.innerHTML = '<span class="gr-dot-pip"></span><span class="gr-dot-name">' + STATIONS[id].name + '</span>';
    /* Phase A P1 (root cause found by gate diag-race, 2026-12-30):
       a dot acts on POINTERUP, not click. The click event is
       dispatched only after the next rendered frame; if that
       frame's updateDots has hidden the dot (the camera is already
       turning — e.g. a tap during a running glide), the browser
       retargets the click to the canvas and the tap is silently
       lost: the exact "tap during a glide gets overwritten" bug.
       Pointerup is delivered to the element the finger actually
       lifted on, in the same turn, so the retarget always lands.
       The click that follows is swallowed per-dot for 800 ms so
       the glide is never started twice. */
    let dotUpAt = 0;
    d.addEventListener('pointerup', () => { dotUpAt = performance.now(); centre(id); });
    d.addEventListener('click', () => { if (performance.now() - dotUpAt < 800) return; centre(id); });
    host.appendChild(d);
    dotEls[id] = d;
  }
}
const _pv = new THREE.Vector3();
let gazeId = null, gazeSince = 0;
function updateDots(now) {
  const camDir = new THREE.Vector3();
  camera.getWorldDirection(camDir);
  let best = null, bestScore = 0.90;
  for (const id of Object.keys(DOT_POINTS)) {
    const el = dotEls[id];
    if (centredId === id || flight || stPush || scopeMode || spaceHold || !hostActive) { el.style.display = 'none'; continue; }
    _pv.copy(DOT_POINTS[id]());
    const toIt = _pv.clone().sub(camera.position);
    const dist = toIt.length();
    const facing = toIt.normalize().dot(camDir);
    _pv.project(camera);
    const behind = _pv.z > 1 || _pv.z < -1;
    if (behind || facing < 0.25 || dist > 60) { el.style.display = 'none'; continue; }
    el.style.display = '';
    el.style.left = ((_pv.x * 0.5 + 0.5) * innerWidth) + 'px';
    el.style.top = ((-_pv.y * 0.5 + 0.5) * innerHeight) + 'px';
    if (facing > bestScore) { bestScore = facing; best = id; }
  }
  if (best !== gazeId) { gazeId = best; gazeSince = now; }
  for (const id of Object.keys(dotEls)) {
    dotEls[id].classList.toggle('named', id === gazeId && now - gazeSince > 380);
  }
}

/* a station's screen position, for the gate harness */
function stationRect(id) {
  const pt = DOT_POINTS[id];
  if (!pt) return null;
  _pv.copy(pt());
  const dist = _pv.distanceTo(camera.position);
  _pv.project(camera);
  return {
    x: (_pv.x * 0.5 + 0.5) * innerWidth,
    y: (-_pv.y * 0.5 + 0.5) * innerHeight,
    visible: _pv.z < 1 && _pv.z > -1 && Math.abs(_pv.x) < 1.15 && Math.abs(_pv.y) < 1.15,
    dist,
  };
}

/* ---------------- the main loop ---------------- */
let raf = null, lastT = performance.now(), screenClock = 0, fpsClock = 0, disposed = false;
let frameNo = 0, shadowDirty = true;
const tapLog = [];
function loop(now) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016);
  lastT = now;
  const tt = now / 1000;
  if (glide) {
    glide.t += dt / glide.dur;
    const k = easeIO(clampN(glide.t, 0, 1));
    pos.lerpVectors(glide.p0, glide.p1, k);
    axis = glide.a0 + (glide.a1 - glide.a0) * k;
    look.x = glide.lx0 * (1 - k);
    look.y = glide.ly0 + ((glide.ly1 || 0) - glide.ly0) * k;
    if (glide.t >= 1) { const d = glide.done; glide = null; if (d) d(); }
  }
  if (flight) { updateFlight(dt); heroSweepTick(dt); }   /* a light sweep begun at centring finishes across the hull as she lifts */
  updateEnv(dt);
  if (stPush) updateScopePush(dt);
  walkStep(dt);
  updateHoldCamera(tt, dt);
  /* the parked Disc is the hero ceremony's: one spring carries
     its arrival, hover, notice, gather and departure stance —
     no legs, no stand, the way it flies (module at file's end) */
  if (discGroup && !flight && !spaceHold && craft === 'disc') {
    heroPark(tt, dt);
  }
  applyLook(dt);
  /* the fire breathes; the board's light breathes with attention */
  for (const fm of flameMats) fm.uniforms.uTime.value = tt;
  fireLight.intensity = 12 + Math.sin(tt * 9.3) * 1.6 + Math.sin(tt * 23.7) * 1.1;
  if (boardGlowMat) boardGlowMat.opacity = centredId === 'snowboard' ? 0.5 + Math.sin(tt * 2.2) * 0.08 : 0.3;
  const ringMat = discGroup && discGroup.userData.ringMat;
  if (ringMat) ringMat.emissiveIntensity = centredId === 'universe' ? 0.95 + Math.sin(tt * 2.4) * 0.3 : 0.5;
  if (porchScope) porchScope.api.update(tt);
  if (lawnScope) lawnScope.api.update(tt);
  /* station screens on their own slow cadence */
  screenClock += dt;
  if (screenClock > 0.16) {
    screenClock = 0;
    drawTH(tt); drawFQ(tt); drawLR(tt);
    if ((tt * 2 | 0) % 3 === 0) { drawFIN(tt); drawBTC(tt); }
    drawVW(tt);
  }
  updateDots(now);
  renderer.render(scene, camera);
  const st = window.__roomStats;
  st.calls = renderer.info.render.calls;
  st.tris = renderer.info.render.triangles;
  /* Phase A C1 residency evidence: GPU texture/geometry counts,
     readable by the boot probe and the soak gate */
  st.tex = renderer.info.memory.textures;
  st.geo = renderer.info.memory.geometries;
  st.frames++;
  fpsClock += dt;
  if (fpsClock >= 1) {
    st.fps = Math.round(st.frames / fpsClock); st.frames = 0; fpsClock = 0;
    /* adaptive resolution: three straight seconds under 26 fps
       and the render scale steps down a notch (floor 1.25) —
       but NEVER mid-gesture: setSize reallocates the drawing
       buffer, and on Johnny's phone that landed as a glitch in
       the middle of walks and drags (2026-12-25). A step waits
       for a quiet moment — no drag, no walk, no flight, no
       glide — where its hitch is invisible. */
    if (st.fps > 0 && st.fps < 26) lowFpsWindows++; else lowFpsWindows = 0;
    const interacting = drag || walking || flight || glide || stPush || scopeMode;
    if (lowFpsWindows >= 3 && prLevel > 1.25 && !interacting) {
      prLevel = Math.max(1.25, prLevel - 0.25); lowFpsWindows = 0;
      renderer.setPixelRatio(prLevel); renderer.setSize(innerWidth, innerHeight);
    }
  }
  /* shadow map refresh: only when it can have changed — the
     first frames, a glide or the flight moving the Disc, or a
     model just placed (shadowDirty, set by every placement) */
  frameNo++;
  if (frameNo < 5 || flight || glide || shadowDirty) {
    renderer.shadowMap.needsUpdate = true; shadowDirty = false;
  }
}

/* ---------------- host contract ---------------- */
let lastScopeId = 'telescope';
const api = {
  get state() {
    return {
      centred: centredId, arrived: arrivedId,
      glidingTo: glide ? (glide.forId || null) : null,
      pos: camera.position.toArray(), look: { x: look.x, y: look.y }, axis,
      scope: scopeMode, craft,
      /* gate evidence: the craft's live position and the flight
         state, so a checker can verify the Disc stays framed
         and the walk never teleports — not just trust a report */
      disc: discGroup ? discGroup.position.toArray() : null,
      hold: spaceHold, flying: !!flight, walking,
      orbit: orbit ? { az: orbit.az, el: orbit.el, r: orbit.r } : null,
      /* v201 gate evidence: free-flight state and heading, the
         parked hover height, the hull's finish, and the space
         blend's ground state — so a checker can verify the
         steering, the float, the stainless and the missing
         green square from numbers, not just from a report */
      free: freeFlight,
      heading: freeFlight ? { yaw: +ff.yaw.toFixed(3), pitch: +ff.pitch.toFixed(3), speed: +ff.speed.toFixed(1) } : null,
      hover: discGroup ? +(discGroup.position.y - terrainY(DISC_POS.x, DISC_POS.z)).toFixed(2) : null,
      hull: discGroup && discGroup.userData.hullInfo ? discGroup.userData.hullInfo : null,
      env: {
        k: +envK.toFixed(3),
        valley: valleyGroup ? valleyGroup.visible : null,
        earth: spaceGroup && spaceGroup.userData.earthGroup ? spaceGroup.userData.earthGroup.visible : null,
      },
    };
  },
  setView(name) { if (name === 'home') back(); else if (STATIONS[name]) centre(name); },
  centre, approach, back,
  setHostActive(b) { hostActive = !!b; if (hostActive) lockPageScroll(); else { unlockPageScroll(); hidePill(); } },
  refit() { renderer.setSize(innerWidth, innerHeight); fitFov(); },
  onNextFrame(cb) { requestAnimationFrame(() => cb()); },
  hostReturn() {
    scopeMode = false; stPush = null;
    if (STATIONS[lastScopeId] && (lastScopeId === 'telescope' || lastScopeId === 'lawnscope')) {
      centredId = lastScopeId; arrivedId = lastScopeId;
      glideTo(seatPos(STATIONS[lastScopeId].seat), STATIONS[lastScopeId].seat.t, 1.1);
      fovMode = 'station'; fovGoal = vfovFor('station');
      showPill(lastScopeId, true);
    } else back();
  },
  hostReset() {
    scopeMode = false; stPush = null; flight = null; glide = null;
    spaceHold = false; freeFlight = false; orbit = null; parkDisc(); applyEnv(0);
    centredId = null; arrivedId = null;
    pos.copy(seatPos(HOME)); axis = AXIS0; look.x = 0; look.y = 0;
    fovMode = 'home'; fovGoal = vfovFor('home');
    hidePill(); applyLook();
  },
  flyHome(id) {
    if (id && id !== 'universe') return false;
    startFlightBack();
    return true;
  },
  resumeAtStation(id) {
    const st = STATIONS[id];
    if (!st) return;
    scopeMode = false;
    pos.copy(seatPos(st.seat));
    axis = Math.atan2(st.seat.t.x - pos.x, st.seat.t.z - pos.z);
    look.x = 0; look.y = st.lookY || 0;
    centredId = id; arrivedId = id;
    fovMode = 'station'; fovGoal = vfovFor('station');
    showPill(id, true);
    applyLook();
  },
  disposeForGame() {
    /* Phase A C1: the context is NO LONGER force-lost. The v203
       contract disposed the renderer, force-lost the context and
       removed the canvas on every game entry, then re-created a
       renderer and re-uploaded the ENTIRE retained scene (every
       texture, every geometry) on every return — a full GPU
       re-allocation per cycle on a page already at WebKit's
       memory edge. The safer option, taken here: the renderer
       stays ALIVE and PAUSED. Nothing is disposed, nothing is
       re-uploaded; the loop simply stops while a game owns the
       frame, and revive restarts it. The canvas stays seated in
       #gr-room throughout (the host's frame layers cover it). */
    if (disposed) return;
    disposed = true;
    spaceHold = false;
    freeFlight = false;
    hostActive = false;
    unlockPageScroll();
    if (raf) cancelAnimationFrame(raf);
    raf = null;
  },
  /* The prompt return, Phase A form: same renderer, same canvas,
     same GPU residency — the parked scene restored and the loop
     restarted. Returns false only if the canvas itself is gone —
     the host then rebuilds by re-import. */
  reviveForReturn() {
    if (!disposed) return true;
    const c = document.getElementById('gr-canvas');
    if (!c) return false;
    try {
      canvas = c;
      wireCanvas(c);
      renderer.setPixelRatio(prLevel);
      renderer.setSize(innerWidth, innerHeight);
      shadowDirty = true;
      disposed = false;
      flight = null; glide = null; stPush = null; scopeMode = false;
      if (discGroup) {
        discGroup.position.copy(DISC_POS);
        discGroup.position.y = parkY();
        discGroup.rotation.set(0, 0, 0);
      }
      hostActive = true;
      lockPageScroll();
      lastT = performance.now();
      if (!raf) raf = requestAnimationFrame(loop);
      return true;
    } catch (e) { return false; }
  },
  _backTap() { back(); },
  _pillTap() {
    if (spaceHold) { startFlightBack(); return; }
    if (centredId && arrivedId !== centredId) approach(centredId);
  },
  _swapTap() { api.swap(craft === 'starman' ? 'disc' : 'starman'); },
  tapAudit(id) { return id ? stationRect(id) : tapLog.slice(); },
  swap(c) { if (flight || spaceHold) return; setParked(c === 'starman' ? 'starman' : 'disc'); },
  look(x, p) {
    if (x != null) look.x = x;
    if (p != null) look.y = clampN(p, -1.15, 1.15);
    applyLook();
  },
  spin(dyaw, dpitch) {
    look.x += dyaw || 0;
    look.y = clampN(look.y + (dpitch || 0), -1.15, 1.15);
    applyLook();
  },
  project(id) { return stationRect(id); },
};
window.__room = api;
/* record the choreography for the gate's tap audit */
for (const fn of ['centre', 'approach']) {
  const orig = api[fn];
  api[fn] = id => { tapLog.push({ fn, id, t: Date.now() }); orig(id); };
}

/* resize */
window.addEventListener('resize', () => api.refit());

/* ---------------- reveal ----------------
   First frames on screen, then the veil lifts and the host is
   told. A visitor returning from the snowboard slope sits back
   down in front of the board they rode from. The return key is
   this module's own ('games-room-snowboard-return-v1'): the
   host's boot reads AND removes its 'games-room-return-v1' on
   every fresh load (it is the Threads key), so the snowboard
   key the module first used was eaten before reveal() ever saw
   it — the placement pass found and fixed that collision. */
function reveal() {
  collectEnvMats();
  lockPageScroll();
  signalReady();
  const veil = document.getElementById('gr-veil');
  if (veil) { veil.style.opacity = '0'; setTimeout(() => { veil.style.display = 'none'; }, 650); }
  refreshChrome();
  let resumed = false;
  try {
    const ret = sessionStorage.getItem('games-room-snowboard-return-v1');
    if (ret === 'snowboard') {
      sessionStorage.removeItem('games-room-snowboard-return-v1');
      api.resumeAtStation('snowboard');
      resumed = true;
    }
  } catch (e) { /* private mode */ }
  const centreParam = params.get('centre');
  if (centreParam && STATIONS[centreParam]) { centre(centreParam); resumed = true; }
  if (params.has('look')) {
    const [lx, ly] = params.get('look').split(',').map(Number);
    if (isFinite(lx)) look.x = lx;
    if (isFinite(ly)) look.y = clampN(ly, -1.15, 1.15);
    applyLook();
  }
  if (params.has('pitch')) { look.y = clampN(parseFloat(params.get('pitch')) || 0, -1.15, 1.15); applyLook(); }
  if (STILL && !resumed) { /* the gate composes its own frames */ }
}
/* track the scope station for hostReturn */
const _openGame = openGame;
openGame = function (id) {
  if (id === 'telescope' || id === 'lawnscope') lastScopeId = id;
  _openGame(id);
};
drawFIN(0); drawBTC(0); drawTH(0); drawLR(0); drawFQ(0); drawVW(0);
renderer.render(scene, camera);
if (STILL) {
  /* frozen frame for the gate's stills: a few warm-up renders, no loop */
  for (let i = 0; i < 3; i++) renderer.render(scene, camera);
  reveal();
} else {
  raf = requestAnimationFrame(loop);
  requestAnimationFrame(() => requestAnimationFrame(reveal));
}

/* ================================================================
   THE DISC AS THE HERO — the parked craft's ceremony (approved
   round-2 direction A, 2026-12-29). One idea, carried through
   the whole arrival: the Disc has mass. Everything below is
   spring physics, not keyframes — a heavy craft on a soft
   field, settling the way mass settles.

   - ARRIVAL: the room opens with the craft 12.5 m up. A slow
     spring (ω ≈ 1.35 rad/s, ζ ≈ 0.75) brings it down: fast far
     away, gentle on approach, one shallow dip below park height
     as it catches itself, then stillness. The ground shadow is
     the room's own blob, which already keys off height — it
     gathers under the hull as the craft lands.
   - HOVER: the parked bob stops being a sine glued to the hull.
     The target wanders slowly; the same spring follows it with
     lag, so the craft breathes like something holding itself up.
   - NOTICE: walk within ~7.5 m and the craft responds — it
     rises a hand's breadth and leans, a few degrees, toward you.
     Attention, expressed in the only language it has: position.
   - BOARDING: centre the Disc and it gathers itself — a small
     sink, weight loading — while a light sweeps once around the
     hull (a real spotlight travelling the rim) as you glide to
     it. Arrive at the stand and the craft rises to its departure
     stance. Then the room's own flight takes it, and this module
     lets go — the flight code owns the craft until it parks
     again, when the spring quietly re-settles it.
   ================================================================ */
const hero = {
  t: 0,
  off: 12.5, vel: 0,               /* the arrival spring */
  settled: false,
  tiltX: 0, tiltZ: 0, tiltVX: 0, tiltVZ: 0,
  noticed: 0,
  board: 0,                        /* 0 rest · 1 centred-gather · 2 departure stance */
  landed: false,                   /* a flight behind her: the stance stays released
                                      until the visitor leaves the stand */
  calm: 0,                         /* sustained tracking-error calm — the settle latch */
  sweepT: -1,                      /* seconds since the light sweep began; -1 idle */
  wasCentred: false, wasArrived: false,
};
let heroSweepLight = null, heroSweepTarget = null;

function heroSpring(state, velKey, target, omega, zeta, dt) {
  /* semi-implicit spring, substepped so the loop's clamped dt
     (0.05 s) can never make it ring */
  const steps = 3, h = dt / steps;
  const c = 2 * zeta * omega;
  for (let i = 0; i < steps; i++) {
    const acc = omega * omega * (target - state.v) - c * state.vel;
    state.vel += acc * h;
    state.v += state.vel * h;
  }
  return state;
}
const _heroOff = { v: 12.5, vel: 0 };
const _heroTX = { v: 0, vel: 0 }, _heroTZ = { v: 0, vel: 0 };

function heroPark(tt, dt) {
  hero.t += dt;
  /* --- targets --- */
  const wander = Math.sin(tt * 0.50) * 0.05 + Math.sin(tt * 0.83 + 1.7) * 0.03;
  /* the visitor: how close, and in which direction */
  const dx = pos.x - DISC_POS.x, dz = pos.z - DISC_POS.z;
  const dist = Math.hypot(dx, dz);
  const nearK = clampN((8.0 - dist) / 2.5, 0, 1);
  hero.noticed += (nearK - hero.noticed) * Math.min(1, dt * (nearK > hero.noticed ? 1.1 : 0.45));
  /* boarding phases from the room's own choreography state */
  const centred = centredId === 'universe';
  const arrived = arrivedId === 'universe';
  /* the landing: while the flight code owns her this module
     does not run, and the flight code parks her at park height
     in its own hand — so if the hull rests somewhere the spring
     did not put it, a flight has come and gone since the last
     parked frame. The departure is spent: release the stance,
     and hold it released while the visitor stays at the stand,
     so on landing she settles at park hover instead of rising
     back to departure height until he leaves and comes again */
  if (hero.settled && Math.abs(discGroup.position.y - parkY() - _heroOff.v) > 0.05) {
    hero.board = 0;
    if (arrived) hero.landed = true;
  }
  if (centred && hero.settled && hero.board === 0 && !hero.landed) {
    hero.board = 1;
    hero.sweepT = 0;               /* the light goes around her as you come to her —
                                      it begins here, at centring, not at arrival:
                                      begun at arrival it was stillborn, because
                                      the room's flight follows within a fraction
                                      of a second and froze the pass */
  } else if (arrived && hero.settled && !hero.landed) {
    hero.board = 2;                /* departure stance */
  } else if (!centred && !arrived) {
    hero.board = 0;
    hero.landed = false;
  }
  hero.wasCentred = centred; hero.wasArrived = arrived;

  let target = wander;
  if (hero.board === 1) target -= 0.13;                    /* gathering its weight */
  if (hero.board === 2) target += 0.55;                    /* departure stance */
  target += hero.noticed * 0.30;                           /* it rises to meet you */

  /* --- the vertical spring --- */
  heroSpring(_heroOff, 'vel', target, 1.35, 0.75, dt);
  /* Physical bounds: in the gate sandbox's load phase the
     spring was twice observed in states its own dynamics
     cannot produce (velocity +15.7 m/s at the dip floor; an
     apparent start near 57 m) — some load-order interaction
     pumps it before the page is readable. The designed motion
     never exceeds 7.4 m/s or 12.5 m, so the bounds absorb the
     kick without touching the design. */
  if (_heroOff.vel > 9) _heroOff.vel = 9;
  if (_heroOff.vel < -9) _heroOff.vel = -9;
  if (_heroOff.v > 12.5) _heroOff.v = 12.5;
  if (_heroOff.v < -0.38) { _heroOff.v = -0.38; _heroOff.vel = Math.max(0, _heroOff.vel) * 0.25; }
  hero.off = _heroOff.v; hero.vel = _heroOff.vel;
  if (!hero.settled) {
    /* The latch judges the spring's TRACKING ERROR, not the
       absolute offset: the target itself wanders ±0.08 m and
       lifts with notice, so an absolute band starves the latch
       and the ceremony would never arm. Arrival is done when
       the spring tracks its moving
       target closely, sustained for a beat. */
    const err = _heroOff.v - target;
    if (Math.abs(err) < 0.06 && Math.abs(_heroOff.vel) < 0.08) {
      hero.calm += dt;
      if (hero.calm > 0.6) hero.settled = true;
    } else hero.calm = 0;
  }
  discGroup.position.y = parkY() + _heroOff.v;

  /* --- the lean: attention, in degrees, on its own softer spring --- */
  let leanX = 0, leanZ = 0;
  if (dist > 0.001 && hero.noticed > 0.02) {
    const s = 0.055 * hero.noticed;
    leanX = (dz / dist) * s;       /* rotation.x tips the top toward ±z… */
    leanZ = -(dx / dist) * s;      /* …rotation.z tips it toward ±x */
  }
  heroSpring(_heroTX, 'vel', leanX, 2.1, 0.72, dt);
  heroSpring(_heroTZ, 'vel', leanZ, 2.1, 0.72, dt);
  hero.tiltX = _heroTX.v; hero.tiltZ = _heroTZ.v;
  discGroup.rotation.x = _heroTX.v;
  discGroup.rotation.z = _heroTZ.v;

  heroSweepTick(dt);

  /* the sun's shadow map is on-demand in this room; a moving
     craft has to ask for it, or its shadow would stand still */
  if (!hero.settled || Math.abs(_heroOff.vel) > 0.004 || hero.sweepT >= 0 ||
      Math.abs(_heroTX.vel) > 0.002 || Math.abs(_heroTZ.vel) > 0.002) {
    shadowDirty = true;
  }
}

/* --- the light sweep: one pass around the rim, begun at
   centring. It lives outside heroPark so the loop can keep it
   turning if the flight starts mid-pass — the light finishes
   its circle across the hull as she lifts. --- */
function heroSweepTick(dt) {
  if (hero.sweepT >= 0) {
    hero.sweepT += dt;
    const st = hero.sweepT / 2.8;
    if (st >= 1) {
      hero.sweepT = -1;
      if (heroSweepLight) heroSweepLight.intensity = 0;
    } else {
      if (!heroSweepLight) {
        heroSweepLight = new THREE.SpotLight(0xd8e9ff, 0, 40, 0.5, 0.55, 1.2);
        heroSweepTarget = new THREE.Object3D();
        scene.add(heroSweepTarget);
        heroSweepLight.target = heroSweepTarget;
        scene.add(heroSweepLight);
      }
      const az = -2.2 + st * 2.6;                       /* ~150° of travel */
      const cx = DISC_POS.x + Math.sin(az) * 8.2;
      const cz = DISC_POS.z + Math.cos(az) * 8.2;
      heroSweepLight.position.set(cx, parkY() + 2.4, cz);
      heroSweepTarget.position.copy(discGroup.position);
      heroSweepLight.intensity = 900 * Math.sin(st * Math.PI);  /* in, across, out */
    }
  }
}
