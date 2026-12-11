/* The Games Room — THE ROOM, MODELLED (full 3D build, 2026-11-28).
   Johnny's ruling, restated 17:58 the same day: the house photo is the
   BLUEPRINT — "It has to be identical. Just 3D instead of 2D." — so this
   room is a dimensional reconstruction of the photograph itself: Blender
   model camera-matched to the photo (anchor-projection solver, dominant
   anchors within ~0.02-0.07 of frame), scanned CC0 materials, Cycles GI
   baked into lightmaps, served as one GLB. The photo build's interaction
   semantics carry over whole: the seamless frame, look-to-reveal hints at
   the device-retuned numbers, tap centres / pill walks over, the Disc and
   Starman swap on the porch, flight out over the terrace and back Δ=0,
   Leave to the homepage, room as first paint. Stations sit at TRUE SCALE
   in their natural places (Johnny 18:15/18:27/18:35): iPad-sized iPad
   lying on the island's open right stretch with the headset-sized Vision
   Pro beside it, the Frequency Generator a tabletop instrument on the
   coffee table, the compact Disc and the one-hand toy kart at the porch
   edge, noses to the lake, ready for liftoff. */
import * as THREE from 'three';
import { GLTFLoader } from './loaders/GLTFLoader.js';
import { DRACOLoader } from './loaders/DRACOLoader.js';
import { KTX2Loader } from './loaders/KTX2Loader.js';
import { makePorchTelescope } from './telescope.js';

const params = new URLSearchParams(location.search);
const STILL = params.has('still');
const t0 = performance.now();
window.__roomStats = { loadMs: null, fps: 0, frames: 0, errors: [] };
window.addEventListener('error', e => window.__roomStats.errors.push(String(e.message || e.error)));

/* canvas and renderer are `let`, not `const` (Slice 0, 2026-12-09):
   the return from a game that took the room's context revives THIS
   instance on a fresh canvas + renderer over the retained scene —
   see reviveForReturn in the host contract below. */
let canvas = document.getElementById('gr-canvas');
let renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
/* REPAIR 2026-12-01: the floor bake is one 1024² texture over 12.4 m —
   sampled at standing glancing angles with anisotropy 1 it smears into
   giant streaks (Johnny's "the floor is distorted"). Max anisotropy is
   the correct sampling for a floor plane. */
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
/* REPAIR 2026-12-01: the background was near-black (0x141210), so any
   sight line past the scenery — over the porch roof line, above the
   vista plane — read as a black void in a daylight world. The
   background is now the fog's own haze colour: a gap past the scenery
   reads as sky, never as a hole. */
scene.background = new THREE.Color(0xC3D0DA);
/* warm haze — bites past ~26 m. Fidelity 1 (2026-12-10): the far
   reach extends to 230 m now that a real environment stands out
   there (sky dome, photo cylinder, far ground — see
   buildEnvironment below); at room distances (<10 m) the change is
   nil, and the terrain hazes gradually into the horizon colour
   instead of ending against it. */
scene.fog = new THREE.Fog(0xC3D0DA, 26, 230);

/* FOV LAW (framing fix, 2026-11-28 — Johnny's device verdict: the entry
   was "way too far zoomed in… I can't see anything well, including the
   games"). The blueprint photo was shot on a 13.9 mm lens, horizontal
   fit on a 36 mm sensor: a 104.65° horizontal field. A fixed VERTICAL
   fov collapses that field as the canvas narrows — at 393x852 the old
   43° vertical left a 20.6° horizontal slit (island, iPad, Vision Pro
   and Frequency Generator all out of frame). So in 'home' mode the
   camera now holds the PHOTO'S HORIZONTAL FIELD at every aspect and
   lets the vertical field float: 140.8° at 393x852, 81.6° at 1280x852,
   54.8° at the photo's own 2.5. Station close-ups keep the 43° they
   were composed at ('station' mode); glideTo lerps the fov with the
   glide, tick eases it when no glide is running, fitFov snaps it
   (boot, resize, the host's refit). */
const PHOTO_HFOV = 2 * Math.atan(18 / 13.9);
const STATION_VFOV = 43;
let fovMode = 'home';
function vfovFor(mode) {
  const a = innerWidth / innerHeight;
  if (mode === 'station') return STATION_VFOV;
  return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(PHOTO_HFOV / 2) / a));
}
let fovGoal = vfovFor('home');
const camera = new THREE.PerspectiveCamera(fovGoal, innerWidth / innerHeight, 0.05, 260);
function fitFov() {
  camera.aspect = innerWidth / innerHeight;
  fovGoal = vfovFor(fovMode);
  camera.fov = fovGoal;
  camera.updateProjectionMatrix();
}
fitFov();

/* the room is a place, not a document (framing fix, 2026-11-28): a
   long press on it raised the browser's Copy / Search-with-Google
   callout on Johnny's phone. Suppress text selection, the touch
   callout and the context menu across the whole room surface — the
   host's own CSS already sets user-select on #gr-room, but the
   -webkit-touch-callout is the piece iOS Chrome honours, and it was
   missing. Module-injected so the host page needs no edit. */
{
  const roomEl = document.getElementById('gr-room') || canvas;
  const st = document.createElement('style');
  st.textContent = '#gr-room, #gr-room * { -webkit-touch-callout: none !important; -webkit-user-select: none !important; user-select: none !important; }';
  document.head.appendChild(st);
  canvas.style.webkitTouchCallout = 'none';
  canvas.style.webkitUserSelect = 'none';
  canvas.style.userSelect = 'none';
  const swallow = e => e.preventDefault();
  roomEl.addEventListener('contextmenu', swallow);
  roomEl.addEventListener('selectstart', swallow);
  roomEl.addEventListener('dragstart', swallow);
}

/* lights for the UNBAKED objects only (craft, stations' metal/glass):
   the room itself carries its light in the baked lightmaps */
scene.add(new THREE.HemisphereLight(0xdfe9f2, 0x5a4632, 0.85));
const sunLight = new THREE.DirectionalLight(0xffe3b8, 1.6);
sunLight.position.set(14, 9, -2);
scene.add(sunLight);
const fireLight = new THREE.PointLight(0xff7a26, 12, 7.5, 1.8);
scene.add(fireLight);

/* ---------------- the standard pipeline (2026-12-11) ----------------
   Johnny's direction: "copy what the best software does and do it."
   The room's furniture and trees are no longer built from code
   primitives — they are real PBR models (Poly Haven, CC0), shipped
   as glTF with Draco geometry compression and KTX2 textures, lit by
   the room's baked light plus an image-based environment derived
   from the valley photograph itself, so every standard material in
   the scene reflects and shades from the world it stands in.
   One loader factory wires both decoders for every model load. */
function makeGLTFLoader() {
  const l = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath(new URL('./loaders/draco/', import.meta.url).href);
  draco.setDecoderConfig({ type: 'wasm' });
  l.setDRACOLoader(draco);
  const ktx2 = new KTX2Loader();
  ktx2.setTranscoderPath(new URL('./loaders/basis/', import.meta.url).href);
  ktx2.detectSupport(renderer);
  l.setKTX2Loader(ktx2);
  return l;
}
/* image-based light from the hero photograph: a PMREM environment
   generated from valley-vista.jpg itself (a second texture instance
   with the standard orientation PMREM expects — the vista cards
   keep their own byte-exact copy). Ambient and reflections on every
   PBR surface now come from the place the room actually overlooks. */
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  new THREE.TextureLoader().load(new URL('./valley-vista.jpg', import.meta.url).href, tex => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.mapping = THREE.EquirectangularReflectionMapping;
    const rt = pmrem.fromEquirectangular(tex);
    if (rt) scene.environment = rt.texture;
    tex.dispose();
    pmrem.dispose();
  }, undefined, () => { /* no env map: the lights above still carry the un-baked objects */ });
}

/* ---------------- the environment (Fidelity 1, 2026-12-10) ----------------
   Johnny's verdict on Slices 0–3, from his own walked recording:
   the photograph read as a floating billboard, and past its edges
   the world ENDED — flat green wedge, flat colour sky. The two
   vista cards were the whole world past the porch, and a plane
   always has an edge. The cards stay (from the porch they carry
   the near outlook at the right parallax), but they are no longer
   the world's boundary. Around the scene now stands an environment:
   - a SKY DOME: a gradient sky with the sun's glow, so every
     upward sight line lands on sky, never on flat background;
   - a PHOTO CYLINDER: the hero photograph itself (the same
     byte-exact valley-vista.jpg the cards wear), wrapped 360°
     around the scene at 148 m, mirrored panel to panel so no join
     shows, its horizon seated at the eye's horizon — the photo's
     world continued in every direction, so a sight line past a
     card's edge lands on the same valley, farther away;
   - a FAR GROUND apron (built with the terrain, below): the
     terrain's own height function rolled out to the cylinder's
     foot, so the ground runs to a hazed horizon instead of
     stopping at the near mesh's straight edge.
   Nothing here fetches a new file: the cylinder wears the vista's
   own image (the browser cache serves the second read), the dome
   and apron are generated. The boot diet stands. */
const ENV_CENTRE = new THREE.Vector3(10, 0, -5);
{
  /* The dome wears a PAINTED equirectangular canvas, not a custom
     shader: a vertical gradient (zenith -> mid -> horizon -> the
     low haze below the eye line) with the sun's glow painted at
     the sun's own azimuth and elevation. A ShaderMaterial dome
     was tried first and rendered perfectly — but in the gate's
     SwiftShader Chromium its program was the one program in the
     scene whose info log three's own shader-error checker read
     as null during the departure's recompile, throwing a
     TypeError inside getUniforms and failing the zero-page-error
     gate on both themes. The painted dome compiles as the plain
     MeshBasicMaterial every other surface uses, and the gate
     runs clean. Canvas layout: SphereGeometry uv u sweeps the
     azimuth (u = phi/2pi, direction (-cos phi, ·, sin phi) at the
     equator) and v runs 1 at the zenith to 0 at the nadir; with
     flipY the canvas top is the zenith. The sun (14, 9, -2)
     normalised is (0.83, 0.53, -0.12): phi = 3.283 -> u 0.523,
     elevation v = 0.679 -> canvas y 0.321 of the height. */
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 512;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.00, 'rgb(107,153,202)');
  grad.addColorStop(0.30, 'rgb(148,176,204)');
  grad.addColorStop(0.47, 'rgb(178,194,209)');
  grad.addColorStop(0.52, 'rgb(199,208,217)');
  grad.addColorStop(0.58, 'rgb(205,213,221)');
  grad.addColorStop(1.00, 'rgb(199,208,217)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 512);
  const sunX = 0.523 * 1024, sunY = 0.321 * 512;
  let glow = g.createRadialGradient(sunX, sunY, 0, sunX, sunY, 150);
  glow.addColorStop(0, 'rgba(255,224,178,0.55)');
  glow.addColorStop(0.25, 'rgba(255,224,178,0.18)');
  glow.addColorStop(1, 'rgba(255,224,178,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 1024, 512);
  glow = g.createRadialGradient(sunX, sunY, 0, sunX, sunY, 34);
  glow.addColorStop(0, 'rgba(255,236,200,0.85)');
  glow.addColorStop(1, 'rgba(255,236,200,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 1024, 512);
  const skyTex = new THREE.CanvasTexture(cv);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(205, 32, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.position.copy(ENV_CENTRE);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
}
let envCyl = null;
new THREE.TextureLoader().load(new URL('./valley-vista.jpg', import.meta.url).href, base => {
  /* The cylinder's texture is a CANVAS holding only the landscape
     window of the photograph — cols 190..350, rows 88..235 of the
     680x260 crop: the big pine, the peaks, the forest, the river's
     head. Nothing else may ever reach the cylinder, and a UV
     sub-window cannot promise that: repeat/offset sampling sweeps
     the whole image around the circle (the walked gate's strips
     caught the terrace's columns as streaks, then the figure
     himself as a brown ghost in the east panel — at that azimuth
     the sampling stood at cols ~480, whatever the window said).
     Drawing the window into its own canvas makes the promise
     structural: the terrace, its columns, its table and the figure
     are not in the texture, in any direction, at any repeat. The
     photograph file itself is untouched — this is a runtime crop
     of the same bytes the cards wear. Six mirrored panels of the
     canvas wrap the full circle, peaks over forest over floor in
     every direction. */
  const cv = document.createElement('canvas');
  cv.width = 448; cv.height = 412;
  cv.getContext('2d').drawImage(base.image, 190, 88, 160, 147, 0, 0, 448, 412);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = MAX_ANISO;
  t.wrapS = THREE.MirroredRepeatWrapping;
  t.wrapT = THREE.MirroredRepeatWrapping;
  t.repeat.set(6, -1);
  t.offset.set(0, 1);
  const geo = new THREE.CylinderGeometry(148, 148, 170, 64, 1, true);
  /* the cylinder's rim must never read as a rim: a generated
     alpha gradient fades its top quarter into the dome's sky and
     its foot into the ground haze, so the photograph's world
     dissolves into the sky instead of ending at an edge — the
     walked gate's first strip caught the hard rim arcing across
     the valley views, and this is the fix it named. */
  const acv = document.createElement('canvas');
  acv.width = 1; acv.height = 256;
  const ag = acv.getContext('2d');
  const grad = ag.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#000');
  grad.addColorStop(0.22, '#fff');
  grad.addColorStop(0.80, '#fff');
  grad.addColorStop(1.0, '#666');
  ag.fillStyle = grad;
  ag.fillRect(0, 0, 1, 256);
  const alphaTex = new THREE.CanvasTexture(acv);
  envCyl = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: t, fog: false, side: THREE.DoubleSide,
    transparent: true, alphaMap: alphaTex, depthWrite: false,
  }));
  envCyl.position.set(ENV_CENTRE.x, 26, ENV_CENTRE.z);
  envCyl.frustumCulled = false;
  envCyl.renderOrder = -9;
  scene.add(envCyl);
}, undefined, () => { /* no image, no cylinder — the dome and the cards remain */ });

/* Fidelity 1: the GLB's valley vegetation was placeholder form —
   five low-poly pines east of the deck (cone canopies on dark
   trunks, one merged cluster per tree in Auto_LeafGreen /
   Auto_Bark, with two far lawn blobs in Auto_LeafGreen2) that read
   at walking distance as plastic cones, one with a black band at
   its base. They are removed from view here — bare ground under a
   real sky outranks placeholders; real-form vegetation is
   Fidelity 2's whole brief. The surgery is by triangle, in world
   space, and its boundary is the deck's east edge (x 11.5): every
   triangle of those three merged meshes whose centroid stands
   east of it collapses to a point far below ground. The porch
   topiary and the interior tree (x <= 10) are untouched, as is
   every other mesh. Walk areas never referenced the trees, so
   walk integrity is unchanged. */
function sinkWhere(o, test) {
  const geo = o.geometry;
  if (!geo || !geo.attributes.position) return;
  const pos = geo.attributes.position;
  const idx = geo.index;
  const inv = new THREE.Matrix4().copy(o.matrixWorld).invert();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), cen = new THREE.Vector3();
  const sinkLocal = new THREE.Vector3();
  let killed = 0;
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const getI = k => idx ? idx.getX(k) : k;
  for (let t = 0; t < triCount; t++) {
    a.fromBufferAttribute(pos, getI(t * 3)).applyMatrix4(o.matrixWorld);
    b.fromBufferAttribute(pos, getI(t * 3 + 1)).applyMatrix4(o.matrixWorld);
    c.fromBufferAttribute(pos, getI(t * 3 + 2)).applyMatrix4(o.matrixWorld);
    cen.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    if (!test(cen)) continue;
    sinkLocal.set(cen.x, -9, cen.z).applyMatrix4(inv);
    for (let k = 0; k < 3; k++) pos.setXYZ(getI(t * 3 + k), sinkLocal.x, sinkLocal.y, sinkLocal.z);
    killed++;
  }
  if (killed) { pos.needsUpdate = true; geo.computeBoundingSphere(); }
}
function killValleyPlaceholders(o) { sinkWhere(o, cen => cen.x > 11.5); }

/* Fidelity 2 (2026-12-10): the terrace and garden placeholders go
   the same way — the four dining chairs were flat IronAll slabs
   (a seat plate and a back plate, no legs: at walking distance
   they read as black wedges, gap D4), the two porch topiary were
   faceted blobs in stone planters, and the table's centrepiece
   was a green blob in a ceramic pot. The sinks are tight and
   local (the four chair spots, two spheres at the topiary, one
   small sphere at the centrepiece); the planters and the pot
   stay. Real forms are built in code below (buildTerrace). */
const CHAIR_SPOTS = [
  { x: 7.30, z: -4.45, f: 1 }, { x: 8.50, z: -4.45, f: 1 },
  { x: 7.30, z: -2.95, f: -1 }, { x: 8.50, z: -2.95, f: -1 },
];
function sinkChairSlabs(o) {
  sinkWhere(o, cen => {
    if (cen.y < 0.35 || cen.y > 1.05) return false;
    for (const s of CHAIR_SPOTS) if (Math.abs(cen.x - s.x) < 0.36 && Math.abs(cen.z - s.z) < 0.36) return true;
    return false;
  });
}
function sinkGardenBlobs(o) {
  sinkWhere(o, cen => {
    const d1 = (cen.x - 10) ** 2 + (cen.y - 0.74) ** 2 + (cen.z + 5.90) ** 2;
    const d2 = (cen.x - 10) ** 2 + (cen.y - 0.74) ** 2 + (cen.z + 3.40) ** 2;
    const d3 = (cen.x - 7.90) ** 2 + (cen.y - 0.94) ** 2 + (cen.z + 3.70) ** 2;
    return d1 < 0.13 || d2 < 0.13 || d3 < 0.029;
  });
}

/* Pipeline rebuild (2026-12-11): the GLB's own upholstered seating
   cluster — the merged FabricAll sofa-and-chairs mass on the rug,
   its throw and its pillow — is sunk the same way, and the low wood
   slab that served as the coffee table with it. Both are replaced
   by real PBR models at true scale (buildFurniture below), zoned
   to the fire end of the rug with the room's middle left open, per
   Johnny's layout ruling of 2026-12-11 08:30. The rug, the books
   and the Frequency Generator that stood on the slab stay — the
   real coffee table's top is seated at the slab's own height, so
   everything that rested on it rests unchanged. The boxes are
   tight: nothing outside the cluster's measured bounds is touched. */
function sinkSeatingCluster(o) {
  sinkWhere(o, cen => cen.x > -3.75 && cen.x < -0.80 && cen.y > 0.02 && cen.y < 1.12 && cen.z > -4.45 && cen.z < -3.00);
}
function sinkCoffeeSlab(o) {
  sinkWhere(o, cen => cen.x > -2.20 && cen.x < -0.90 && cen.y > 0.02 && cen.y < 0.52 && cen.z > -5.00 && cen.z < -4.25);
}
/* The GLB's own terrace set — a baked wood-and-iron table with a
   ceramic pot and a leaf centrepiece, merged into the material
   meshes at the terrace spot — is sunk the same way (probed in
   the geometry 2026-12-11: WoodDarkAll, IronAll, Auto_Ceramic and
   Auto_LeafGreen2 all carry triangles in this box and nowhere
   else on the terrace). The real PBR café set (round_table_02,
   dining_chair_02, potted_plant_04) stands there instead. */
function sinkTerraceSet(o) {
  sinkWhere(o, cen => cen.x > 6.85 && cen.x < 8.95 && cen.y > 0.02 && cen.y < 0.95 && cen.z > -4.95 && cen.z < -2.95);
}
/* The GLB's dressing topiary at the coffee table — a faceted
   green ball in a ribbed ceramic pot, standing at the table's
   south edge (seen in the gate-pipe4 Frequency frame, 2026-12-11)
   — is sunk with its pot: blob vegetation is a named ship-blocker
   in the pipeline brief. The box is tight around the pair; the
   Frequency Generator, its books and the table itself are other
   meshes and stay. */
function sinkCoffeeDressing(o) {
  sinkWhere(o, cen => cen.x > -1.78 && cen.x < -1.02 && cen.y > 0.02 && cen.y < 1.05 && cen.z > -4.90 && cen.z < -4.00);
}

/* ---------------- the room ---------------- */
const A = {};            // anchors (three-space positions from the GLB)
const byName = {};
let discGroup, starGroup, kartGroup, ringMat, kartGlowMats = [], ledMat;
let scopeGroup = null, scopeApi = null;
let vpGlassMat, ipadScreenMat, freqScreenMat, thrScreenMat;
let flameMats = [], washMat, shimmerMat, discShadow, kartShadow, starShadow;
let roomReadyFired = false;

/* THE HOST HANDSHAKE (restored 2026-11-28, swap incident): the host's
   contract — the one the photo build honoured — is that the module
   signals readiness from its OWN load path; the host answers with
   showRoom, which is the only place setHostActive(true) is granted.
   This build first moved the signal inside tick(), below the
   hostActive gate: the host waited for ready, the module waited for
   active — a circular wait that left the live room black on every
   engine (the gates never saw it: with no __roomHost present the
   module activates itself, so the harness always ran the ungated
   path). signalReady is fire-once and independent of hostActive;
   the timer is the photo build's never-trap guarantee — if the GLB
   stalls, the veil still lifts and the host activates the module,
   which renders whatever has arrived when it arrives. */
let readySignalled = false;
function signalReady() {
  if (readySignalled) return;
  readySignalled = true;
  window.__roomReady = true;
  if (window.__roomHost && window.__roomHost.roomReady) window.__roomHost.roomReady();
}
setTimeout(signalReady, 8000);

function radialTex(inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const FLAME_VERT = `
varying vec2 vUv;
uniform float uTime;
void main() {
  vUv = uv;
  vec3 p = position;
  float sway = sin(uTime * 7.0 + uv.y * 9.0) * 0.018 * uv.y;
  p.x += sway;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FLAME_FRAG = `
varying vec2 vUv;
uniform float uTime;
uniform float uSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.1; a *= 0.5; }
  return v;
}
void main() {
  vec2 uv = vUv;
  float rise = fbm(vec2(uv.x * 3.0 + uSeed, uv.y * 2.2 - uTime * 1.35 + uSeed));
  float body = fbm(vec2(uv.x * 5.0 - uSeed, uv.y * 3.5 - uTime * 2.1));
  float cx = abs(uv.x - 0.5) * (1.6 + uv.y * 1.5);
  float shape = smoothstep(0.62, 0.05, cx + (rise - 0.5) * 0.55) * smoothstep(0.0, 0.16, uv.y) * smoothstep(1.0, 0.55, uv.y + (body - 0.5) * 0.4);
  float core = smoothstep(0.45, 0.0, cx + (rise - 0.5) * 0.4) * smoothstep(0.75, 0.1, uv.y);
  vec3 col = mix(vec3(0.85, 0.22, 0.02), vec3(1.0, 0.55, 0.08), body);
  col = mix(col, vec3(1.0, 0.85, 0.45), core);
  float a = clamp(shape * (0.55 + body * 0.7), 0.0, 1.0);
  gl_FragColor = vec4(col * (1.2 + core * 1.6), a);
}`;

/* animated station screens, drawn in JS (the GLB textures are placeholders) */
function makeScreen(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { c, g: c.getContext('2d'), tex };
}
const lrScr = makeScreen(512, 368), fqScr = makeScreen(512, 192), thScr = makeScreen(256, 192);
function drawLR(tt) {
  const { g, c } = lrScr;
  g.fillStyle = '#0b0e14'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(120,150,190,0.16)'; g.lineWidth = 1;
  for (let x = 0; x < c.width; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, c.height); g.stroke(); }
  for (let y = 0; y < c.height; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke(); }
  const px = u => 20 + u * (c.width - 40);
  const py = u => c.height * (0.52 + 0.30 * Math.sin(u * 5.2) * Math.exp(-u * 0.7) - u * 0.12);
  g.strokeStyle = '#7cc4ff'; g.lineWidth = 5; g.lineCap = 'round';
  g.shadowColor = '#3d9bff'; g.shadowBlur = 10;
  g.beginPath();
  for (let i = 0; i <= 60; i++) { const u = i / 60; i ? g.lineTo(px(u), py(u)) : g.moveTo(px(u), py(u)); }
  g.stroke();
  g.shadowBlur = 0;
  const u = (tt * 0.07) % 1;
  g.fillStyle = '#ff5347';
  g.beginPath(); g.arc(px(u), py(u) - 7, 8, 0, 6.3); g.fill();
  g.fillStyle = '#ffd9d4';
  g.beginPath(); g.arc(px(u) - 2, py(u) - 9, 3, 0, 6.3); g.fill();
  lrScr.tex.needsUpdate = true;
}
function drawFQ(tt) {
  const { g, c } = fqScr;
  g.fillStyle = '#070708'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(255,190,80,0.13)';
  for (let x = 0; x < c.width; x += 42) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, c.height); g.stroke(); }
  g.strokeStyle = '#ffbe50'; g.lineWidth = 4; g.shadowColor = '#ff9d2e'; g.shadowBlur = 12;
  g.beginPath();
  for (let i = 0; i <= 90; i++) {
    const u = i / 90, y = c.height * (0.5 + 0.31 * Math.sin(u * 6.28 + tt * 1.7) * Math.exp(-u * 1.1));
    i ? g.lineTo(u * c.width, y) : g.moveTo(u * c.width, y);
  }
  g.stroke();
  fqScr.tex.needsUpdate = true;
}
function drawTH(tt) {
  const { g, c } = thScr;
  g.fillStyle = '#0a0c10'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 5; i++) {
    const ph = tt * 0.35 + i * 1.37;
    g.strokeStyle = `hsla(${190 + i * 26}, 85%, ${62 + 10 * Math.sin(ph)}%, 0.85)`;
    g.lineWidth = 2.4; g.shadowColor = 'rgba(140,200,255,0.8)'; g.shadowBlur = 7;
    g.beginPath();
    g.moveTo(-6, 24 + i * 36);
    g.bezierCurveTo(c.width * 0.3, 8 + i * 36 + 16 * Math.sin(ph), c.width * 0.7, 40 + i * 36 - 16 * Math.sin(ph), c.width + 6, 22 + i * 36);
    g.stroke();
  }
  thScr.tex.needsUpdate = true;
}
drawLR(0); drawFQ(0); drawTH(0);

/* ---------------- the desk (spec item 8, built 2026-12-01) ----------------
   A desk in the great room where a desk belongs — along the glass at the
   room's east edge, facing the valley — with two monitors: Finance (left)
   and Bitcoin (right), live as the real pages one tap in. The GLB carries
   no desk, so the desk is built here in JS, the way this module already
   builds the craft, the shadows and the screens. The monitor screens are
   drawn motifs in the iPad's register — no numbers, no invented figures;
   the real pages themselves are what you step into. Selecting a monitor
   hands over through the host contract exactly like a game station:
   __roomHost.enterGame('deskfin' | 'deskbtc'). */
const finScr = makeScreen(512, 288), btcScr = makeScreen(512, 288);
function drawFIN(tt) {
  const { g, c } = finScr;
  g.fillStyle = '#f7f1e3'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#2a2118'; g.font = '600 25px Georgia, serif';
  g.fillText('Finance', 22, 38);
  g.fillStyle = 'rgba(42,33,24,0.55)'; g.font = '15px -apple-system, sans-serif';
  g.fillText('The Chart', 22, 62);
  g.fillStyle = '#fffdf7'; g.strokeStyle = 'rgba(42,33,24,0.18)'; g.lineWidth = 1.5;
  g.beginPath(); g.roundRect(18, 76, c.width - 36, 158, 10); g.fill(); g.stroke();
  const px = u => 34 + u * (c.width - 68);
  const py = u => 196 - 62 * (0.5 + 0.30 * Math.sin(u * 4.6 + 0.6) + 0.18 * Math.sin(u * 11.0)) - u * 22;
  g.strokeStyle = 'rgba(42,33,24,0.10)';
  for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(34, 76 + i * 39.5); g.lineTo(c.width - 34, 76 + i * 39.5); g.stroke(); }
  g.strokeStyle = '#2f6fd0'; g.lineWidth = 3.5; g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i <= 72; i++) { const u = i / 72; i ? g.lineTo(px(u), py(u)) : g.moveTo(px(u), py(u)); }
  g.stroke();
  for (const u of [0.16, 0.47, 0.78]) {
    g.fillStyle = u === 0.47 ? '#d64541' : '#2e9e5b';
    g.beginPath(); g.arc(px(u), py(u), 6, 0, 6.3); g.fill();
    g.fillStyle = '#fffdf7'; g.beginPath(); g.arc(px(u), py(u), 2.4, 0, 6.3); g.fill();
  }
  const cx = 34 + ((tt * 0.05) % 1) * (c.width - 68);
  g.strokeStyle = 'rgba(42,33,24,0.35)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(cx, 82); g.lineTo(cx, 228); g.stroke();
  g.fillStyle = 'rgba(42,33,24,0.30)';
  for (let i = 0; i <= 8; i++) g.fillRect(34 + i * (c.width - 68) / 8 - 1, 248, 2, 9);
  g.fillStyle = '#2f6fd0'; g.beginPath(); g.arc(34 + ((tt * 0.05) % 1) * (c.width - 68), 252, 5, 0, 6.3); g.fill();
  finScr.tex.needsUpdate = true;
}
function drawBTC(tt) {
  const { g, c } = btcScr;
  g.fillStyle = '#171310'; g.fillRect(0, 0, c.width, c.height);
  const bands = [['rgba(46,158,91,0.20)', 0.66], ['rgba(217,164,65,0.16)', 0.36], ['rgba(214,69,65,0.18)', 0.0]];
  for (const [col, top] of bands) { g.fillStyle = col; g.fillRect(150, 66 + top * 168, c.width - 168, 168 * 0.30); }
  g.fillStyle = '#f7931a'; g.font = '700 92px Georgia, serif';
  g.fillText('₿', 34, 158);
  g.fillStyle = '#f3ead8'; g.font = '600 25px Georgia, serif';
  g.fillText('Bitcoin', 30, 206);
  g.fillStyle = 'rgba(243,234,216,0.5)'; g.font = '15px -apple-system, sans-serif';
  g.fillText('The ₿ Indicator', 30, 232);
  const px = u => 158 + u * (c.width - 176);
  const py = u => 190 - 66 * (0.5 + 0.34 * Math.sin(u * 5.1 + 2.0) + 0.16 * Math.sin(u * 12.7)) - u * 14;
  g.strokeStyle = '#f7931a'; g.lineWidth = 3.5; g.lineCap = 'round';
  g.shadowColor = 'rgba(247,147,26,0.55)'; g.shadowBlur = 8;
  g.beginPath();
  for (let i = 0; i <= 72; i++) { const u = i / 72; i ? g.lineTo(px(u), py(u)) : g.moveTo(px(u), py(u)); }
  g.stroke();
  g.shadowBlur = 0;
  const u = 0.3 + 0.05 * Math.sin(tt * 0.7);
  g.fillStyle = '#f7f1e3'; g.beginPath(); g.arc(px(u), py(u), 6.5, 0, 6.3); g.fill();
  g.fillStyle = '#f7931a'; g.beginPath(); g.arc(px(u), py(u), 3.4, 0, 6.3); g.fill();
  btcScr.tex.needsUpdate = true;
}
drawFIN(0); drawBTC(0);
let finMonMat, btcMonMat;
{
  const timber = new THREE.MeshStandardMaterial({ color: 0x8a6844, roughness: 0.65, metalness: 0.02 });
  const timberDark = new THREE.MeshStandardMaterial({ color: 0x6e5233, roughness: 0.7, metalness: 0.02 });
  const bezelMat = new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.42, metalness: 0.25 });
  const standMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.5, metalness: 0.4 });
  function addMesh(name, geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.name = name;
    scene.add(m);
    byName[name] = m;
    return m;
  }
  addMesh('DeskTop', new THREE.BoxGeometry(1.9, 0.05, 0.68), timber, 6.15, 0.735, -6.02);
  addMesh('DeskLegL', new THREE.BoxGeometry(0.05, 0.71, 0.6), timberDark, 5.26, 0.355, -6.02);
  addMesh('DeskLegR', new THREE.BoxGeometry(0.05, 0.71, 0.6), timberDark, 7.04, 0.355, -6.02);
  addMesh('DeskShelf', new THREE.BoxGeometry(1.7, 0.03, 0.5), timberDark, 6.15, 0.18, -6.02);
  function monitor(name, scrTex, x, toe) {
    const grp = new THREE.Group();
    grp.position.set(x, 1.14, -6.08);
    grp.rotation.set(-0.10, toe, 0);
    scene.add(grp);
    const bez = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.40, 0.03), bezelMat);
    bez.name = name + 'Bezel';
    grp.add(bez); byName[bez.name] = bez;
    const smat = new THREE.MeshBasicMaterial({ map: scrTex });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.615, 0.355), smat);
    scr.position.z = 0.017;
    scr.name = 'Scr' + name;
    grp.add(scr); byName[scr.name] = scr;
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.30, 0.03), standMat);
    neck.position.set(0, -0.30, -0.02);
    grp.add(neck);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.11, 0.02, 20), standMat);
    foot.position.set(0, -0.435, 0.02);
    grp.add(foot);
    return smat;
  }
  finMonMat = monitor('DeskFin', finScr.tex, 5.83, 0.08);
  btcMonMat = monitor('DeskBtc', btcScr.tex, 6.47, -0.08);
  A.AnchorDeskFin = new THREE.Vector3(5.83, 1.14, -6.02);
  A.AnchorDeskBtc = new THREE.Vector3(6.47, 1.14, -6.02);
}

/* REPAIR 2026-12-01: the valley re-skin. valley-vista.jpg is a crop of
   Johnny's own house photograph (the exterior region, (600,40)-
   (1280,300) of the 1280×512 reference): snowy peaks, forested slopes,
   the tall pines, and the river winding through the valley bottom.
   Each vista plane frames a man-free region of it (the photograph's
   terrace figure stands in the full crop's lower right): Vista (east,
   the desk/porch view) frames src x[615..985], y[75..268] — peaks,
   pines, the river's distant reach; VistaN (north) originally framed
   x[880..1270], y[48..190] — superseded in Slice 3 (2026-12-10):
   it is now mapped continuously with Vista around their corner
   (see skinVista). Framing is texture offset/repeat on clones; if
   the image fails to load, the GLB's own vista stays (never blank).
   The file itself was restored to the repo in Slice 3 — it had been
   missing, and every re-skin since had silently 404'd into the
   fallback, leaving the GLB's peaks-only crop on both cards. */
const vistaMeshes = [];
let valleyBase = null;
function skinVista(o) {
  if (!valleyBase) return;
  const t = valleyBase.clone();
  t.needsUpdate = true;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  if (o.name === 'Vista') {
    /* Slice 3 (2026-12-10): offset.x 0.022 -> -0.05 — a 0.072 west
       shift of the window. The settled framing was claimed
       man-free in 2026-12-01, but the terrace figure's outstretched
       arm crosses the river reach at photo y 205..250, its hand
       pointing to photo x ~945 (u 0.507): inside the old window
       (u -> 0.566) all along, invisible only while the file 404'd.
       On the restored frames it read as a small floating shape
       over the valley at the Disc station (diag11/12/13, attributed
       by elimination: the vista-blocked frame is clean). A first
       shift of 0.025 still left the hand inside VistaN's corner
       band; 0.072 puts the window at photo x 566..936 — same peaks,
       pines and river reach, the whole arm outside the frame, and
       VistaN's corner sample shifts with it (below). */
    t.repeat.set(0.544, 0.58); t.offset.set(-0.05, 0.42);
  }
  else {
    /* Slice 3 (2026-12-10) — THE CORNER SEAM, closed. VistaN used to
       wear its own independent framing (repeat 0.573/0.623, offset
       0.412/0.231): a different metres-per-texel scale than Vista's
       (0.0130 vs 0.0181 per metre), a horizon at a different height,
       and — the GLB's own UVs run v UP on VistaN but DOWN on Vista —
       a vertical flip relative to its neighbour. Where the two cards
       cross (44.5, -56.6 after the 3x growth) the photograph tore:
       peaks met forest at the wrong height, the named seam in the
       Slice 1 report. VistaN is now mapped CONTINUOUSLY with Vista,
       as one photograph wrapped around the corner: the same
       du-per-metre (44 m of card x Vista's 0.544-per-30 m), u
       continuous at the corner (Vista's north edge samples u 0.4759
       there, after Slice 3's arm-avoiding shift; VistaN's offset
       puts its own corner sample on the same texel), and v a mirror
       of Vista's (repeat -0.58 about offset 1.0) so both cards
       sample the same image row at every height. wrapS mirrors so
       the card's far-west metres past the crop's edge fold back on
       the photograph instead of smearing one clamped column. */
    t.wrapS = THREE.MirroredRepeatWrapping;
    t.repeat.set(0.7979, -0.58); t.offset.set(-0.1316, 1.0);
  }
  o.material = new THREE.MeshBasicMaterial({ map: t, fog: false });
  /* Fidelity 1 (2026-12-10): the cards' tops end at a world height
     of ~24 m, and from out in the valley that top edge still drew a
     straight line against the sky (the walked gate's edge-east
     frame) — tone-matched, but a line. The cards now fade out over
     their top metres into the environment behind them, so the
     photograph's sky hands over to the dome's sky with no cut.
     A world-space fade; the settled framing, mapping and the arm
     window are untouched. */
  /* The fade runs 18 -> 22 m and is complete by 22 m: full
     strength through every height the settled station views reach
     (their frame tops touch ~17 m at the cards), so the porch
     outlook is untouched, and the handover is finished before the
     cards' top edge. (Two earlier theories about a brown ghost in
     the valley views were tried against this fade and disproven —
     the ghost was the photo cylinder's own sampling, fixed at the
     cylinder. The fade's job is only the top-edge handover.) */
  o.material.transparent = true;
  o.material.onBeforeCompile = sh => {
    sh.vertexShader = 'varying float vWY;\n' + sh.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\n  vWY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = 'varying float vWY;\n' + sh.fragmentShader.replace(
      '#include <dithering_fragment>',
      '#include <dithering_fragment>\n  gl_FragColor.a *= smoothstep(22.0, 18.0, vWY);');
  };
}
new THREE.TextureLoader().load(new URL('./valley-vista.jpg', import.meta.url).href, base => {
  base.colorSpace = THREE.SRGBColorSpace;
  base.flipY = false;
  base.anisotropy = MAX_ANISO;
  valleyBase = base;
  for (const o of vistaMeshes) skinVista(o);
}, undefined, () => { /* keep the GLB vista — never blank */ });

/* the furniture downloads start now, in parallel with the room
   shell, so the room is furnished when it first stands */
buildFurniture();
makeGLTFLoader().load(new URL('./room.glb', import.meta.url).href, gltf => {
  const root = gltf.scene;
  scene.add(root);
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (o.name) byName[o.name] = o;
    if (o.name && (o.name.startsWith('Anchor') || o.name === 'FireAnchor')) A[o.name] = o.position.clone();
    if (!o.isMesh) return;
    const n = o.name, m = o.material;
    if (n === 'Auto_LeafGreen' || n === 'Auto_LeafGreen2' || n === 'Auto_Bark') {
      killValleyPlaceholders(o);
      if (n !== 'Auto_Bark') sinkGardenBlobs(o);
      if (n === 'Auto_LeafGreen2') sinkTerraceSet(o);
      if (n !== 'Auto_Bark') sinkCoffeeDressing(o);
    }
    if (n === 'IronAll') { sinkChairSlabs(o); sinkTerraceSet(o); }
    if (n === 'FabricAll' || n === 'SofaThrow' || n === 'SofaPillow') sinkSeatingCluster(o);
    if (n === 'WoodDarkAll') { sinkCoffeeSlab(o); sinkTerraceSet(o); }
    if (n === 'Auto_Ceramic') { sinkTerraceSet(o); sinkCoffeeDressing(o); }
    if (!m) return;
    if (n === 'DiscPad') {
      o.visible = false;   /* the porch landing pad: retired with the yard move (staging ruling, 2026-12-11) — the craft rests on the grass now */
    } else if (n === 'TreeRidge') {
      o.visible = false;   /* the vista's own treeline carries it — the box read as a floating beam */
    } else if (n === 'ValleyFloor') {
      /* Slice 1 (2026-12-10): retired. The flat green sheet WAS the
         "flat green void" of Johnny's recording — the valley is now
         real terrain (see buildValley below), shaped ground you can
         walk down into and stand in. */
      o.visible = false;
    } else if (m.name && m.name.startsWith('Baked_')) {
      o.material = new THREE.MeshBasicMaterial({ map: m.map });
      /* REPAIR 2026-12-01: floor + deck bakes get max anisotropy (see
         MAX_ANISO) — the smear fix. Materials only; geometry untouched. */
      if ((n === 'Floor' || n === 'Deck') && o.material.map) { o.material.map.anisotropy = MAX_ANISO; o.material.map.needsUpdate = true; }
    } else if (n === 'PaintingCanvas') {
      o.material = new THREE.MeshBasicMaterial({ map: m.map, fog: true });
    } else if (n === 'Vista' || n === 'VistaN') {
      /* REPAIR 2026-12-01: the GLB vista is a peaks-only crop — no river,
         no trees (Johnny: "I can't see the river. I can't see the
         trees."). The meshes are collected and re-skinned with HIS
         valley (valley-vista.jpg, from his own house photograph) once
         it loads; until then the GLB map stays — never blank. */
      o.material = new THREE.MeshBasicMaterial({ map: m.map, fog: false });
      /* REPAIR 2026-12-04 — Johnny's recording: the Disc's fly-out
         crossed this backdrop (a flat card at x=17.5, 30 m wide) and
         the camera ended up BEHIND it, staring at its edges in the
         pale scene void; its top edge also cut the porch view. The
         backdrop is grown 3x about the entry eye, so its angular
         size from the room is unchanged, no legal camera position
         (room, porch, or the flight corridor) can reach or edge it,
         and its material is fog-exempt so the move costs it none of
         its colour — a photograph carries its own haze. */
      const VISTA_EYE = new THREE.Vector3(4.00, 1.56, -0.20);
      const vistaOff = o.position.clone().sub(VISTA_EYE).multiplyScalar(3);
      o.position.copy(VISTA_EYE).add(vistaOff);
      o.scale.multiplyScalar(3);
      vistaMeshes.push(o);
      skinVista(o);   /* no-op unless the valley image beat the GLB here */
    } else if (n === 'ScrIPad') {
      ipadScreenMat = new THREE.MeshBasicMaterial({ map: lrScr.tex });
      o.material = ipadScreenMat;
    } else if (n === 'ScrFreq') {
      freqScreenMat = new THREE.MeshBasicMaterial({ map: fqScr.tex });
      o.material = freqScreenMat;
    } else if (n === 'ScrThreads') {
      thrScreenMat = new THREE.MeshBasicMaterial({ map: thScr.tex });
      o.material = thrScreenMat;
    } else if (n === 'StVPGlass') {
      vpGlassMat = m;
      vpGlassMat.roughness = 0.32; vpGlassMat.metalness = 0.05;
    } else if (n.startsWith('Flame')) {
      const fm = new THREE.ShaderMaterial({
        vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG,
        uniforms: { uTime: { value: 0 }, uSeed: { value: Math.random() * 10 } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      flameMats.push(fm);
      o.material = fm;
    } else if (n === 'DiscRing') {
      ringMat = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.9 });
      o.material = ringMat;
    } else if (n.startsWith('KartGlow')) {
      const km = new THREE.MeshBasicMaterial({ color: 0x59c8ff, transparent: true, opacity: 0.85 });
      kartGlowMats.push(km);
      o.material = km;
    } else if (n === 'StFreqLED') {
      ledMat = new THREE.MeshBasicMaterial({ color: 0xffa63d });
      o.material = ledMat;
    } else if (n.startsWith('GlassPanel')) {
      o.material = new THREE.MeshStandardMaterial({
        color: 0x9fb6bd, roughness: 0.08, metalness: 0.1,
        transparent: true, opacity: 0.32, depthWrite: false,
      });
    }
  });
  /* The station empties were created via bpy.data (never evaluated), so
     the build's mirror pass read stale identity matrices and the GLB
     carries them all at (0,0,-7). Their true positions are constants of
     the build (seat-solved layout + island swing + mirror) — restore
     them here. FireAnchor came through bpy.ops and is correct. */
  Object.assign(A, {
    /* Slice 1 (2026-12-10): the Disc is LIFE-SIZE now (see the scale
       at groupAt below) — its seat rises so the scaled hull's belly
       clears the deck by ~0.45 m. The kart moves to the deck's
       south-east, clear of the big craft's footprint: at its old
       seat it would have sat inside the Disc. */
    /* STAGING RULING (Johnny, 2026-12-11 12:14 ET): the Disc does
       NOT stand on the porch. It sits OUT IN THE YARD, on the grass
       — a UFO landed in the lawn, visible from the room and the
       porch as the thing you walk out to and get in. The spot is
       on the arrival sight-line extended, clear of the house and
       the lanes, at the lawn's upper level before the fall. The
       anchor's y is the hull centre: the belly rests ~0.30 m over
       the grass (terrain -0.22 there), a landed craft's stance.
       Every consumer (group, flight base, station, shadow, hover)
       reads this anchor, so the move is this one line. */
    AnchorDisc: new THREE.Vector3(14.60, 0.59, -6.60),
    AnchorKart: new THREE.Vector3(6.6, 0.02, -6.9),
    AnchorIPad: new THREE.Vector3(2.77, 0.975, -5.45),
    AnchorVP: new THREE.Vector3(2.60, 1.04, -5.78),
    AnchorFreq: new THREE.Vector3(-1.52, 0.595, -4.84),
    AnchorThreads: new THREE.Vector3(0.42, 0.40, -5.38),
    AnchorPainting: new THREE.Vector3(-1.55, 2.42, -6.45),
  });
  /* craft groups: pivot at the anchor, children keep their world pose */
  function groupAt(anchorName, names) {
    const g = new THREE.Group();
    g.position.copy(A[anchorName] || new THREE.Vector3());
    scene.add(g);
    for (const nm of names) if (byName[nm]) g.attach(byName[nm]);
    return g;
  }
  discGroup = groupAt('AnchorDisc', ['StDiscHull', 'StDiscDome', 'StDiscBelly', 'DiscRing']);
  /* Slice 1 (2026-12-10) — the Disc at LIFE SIZE. As modelled the
     craft is a 0.81 m tabletop piece on a stand; Johnny's words:
     "I walk up get into the UFO then feels life size." Scaled x4.22
     the hull is 3.4 m across and 0.93 m deep, its dome cresting at
     ~1.64 m — a vehicle you board, standing next to a 1.56 m eye.
     The group scales about its anchor; every consumer of the group
     (flight base, station rect, the hover bob) reads the group, so
     nothing else needs the number.
     REBASE FIRST (gate-proven defect): attach() kept the children's
     world pose, so the hull hangs ~0.64 m BELOW the anchor origin —
     scaling about the anchor multiplied that offset and sank the
     craft under the deck (at the station its projected box centred
     below the frame while its collision circle still wedged the
     walker perfectly). Shift the children so the hull's own centre
     sits ON the group origin; then the scale grows the craft in
     place, and the origin stays the hull centre every consumer
     already assumes. */
  if (discGroup) {
    const db = new THREE.Box3().setFromObject(discGroup);
    const dc = db.getCenter(new THREE.Vector3());
    const dOff = discGroup.position.clone().sub(dc);
    for (const ch of discGroup.children) ch.position.add(dOff);
    discGroup.scale.setScalar(4.22);
    /* Fidelity DISC (2026-12-10): the GLB's shells are retired in
       favour of a craft built in code at the same measured boxes —
       see buildDiscCraft below. The group, its scale, its anchor
       and every consumer (flight, station rect, swap, hover) are
       untouched; only the surfaces change. */
    buildDiscCraft();
  }
  /* the valley fir stands stream in (buildFurniture, the room's
     real PBR furniture, was started in parallel with this load) */
  buildTerrace();
  /* The porch telescope (room phase, 2026-12-10): the prep
     lane's brass refractor (games-room/telescope.js), seated on
     the deck's north-east reach in its rest pose — tube east,
     up 44°, over the valley. Its station anchor rides at the
     tube's heart height. */
  scopeGroup = makePorchTelescope(renderer);
  scopeGroup.position.set(10.55, 0, -2.15);
  scene.add(scopeGroup);
  scopeApi = scopeGroup.userData.api;
  A.AnchorScope = new THREE.Vector3(10.55, 0.95, -2.15);
  starGroup = groupAt('AnchorDisc', ['StStarHelmet', 'StStarVisor', 'StStarTorso', 'StStarPack',
    'StStarArm-1', 'StStarArm1', 'StStarLeg-1', 'StStarLeg1', 'StStarBoot-1', 'StStarBoot1', 'StStarBelt']);
  /* the Starman keeps his own deck-level seat (STAR_SEAT), beside
     the craft. Same rebase as the Disc, to his feet: his children
     hang below the Disc's anchor origin he was grouped at, so
     without it he would stand sunk through the deck to his waist. */
  if (starGroup) {
    const sb = new THREE.Box3().setFromObject(starGroup);
    const sOff = new THREE.Vector3(
      starGroup.position.x - (sb.min.x + sb.max.x) / 2,
      starGroup.position.y - sb.min.y,
      starGroup.position.z - (sb.min.z + sb.max.z) / 2);
    for (const ch of starGroup.children) ch.position.add(sOff);
    starGroup.position.copy(STAR_SEAT);
  }
  kartGroup = groupAt('AnchorKart', ['StKartBody', 'StKartNose', 'StKartSeat', 'StKartWing',
    'StKartWheel0', 'StKartWheel1', 'StKartWheel2', 'StKartWheel3',
    'KartGlow0', 'KartGlow1', 'KartGlow2', 'KartGlow3']);
  /* the kart's rebase (Slice 1, same gate-proven family as the
     Disc's): groupAt's pivot sits at the anchor but attach() left
     the kart at its modelled spot beside the old Disc berth — so
     moving the anchor alone never moved the kart, and it sat
     hidden under the life-size hull. Shift its children so the
     kart's own centre-bottom sits ON the group origin; then the
     anchor places the kart, and its flight base is its true
     position. */
  if (kartGroup) {
    const kb = new THREE.Box3().setFromObject(kartGroup);
    const kOff = new THREE.Vector3(
      kartGroup.position.x - (kb.min.x + kb.max.x) / 2,
      kartGroup.position.y - kb.min.y,
      kartGroup.position.z - (kb.min.z + kb.max.z) / 2);
    for (const ch of kartGroup.children) ch.position.add(kOff);
    /* Slice 3 (2026-12-10) — the kart at LIFE SIZE, the Disc's own
       treatment. As modelled it is a 0.42 m one-hand toy (the room
       header's own words); a real kart is ~1.8 m long. Scaled x4.3
       about the rebased origin — centre-bottom, the point every
       consumer (flight base, station rect, walk circle) already
       reads — it stands 1.81 m long, 1.12 m wide, 0.90 m at the
       wing: a vehicle you climb into, berthed on the deck with its
       nose 0.24 m clear of the Disc's hull and its north edge 2 cm
       clear of the desk leg. The scale is applied AFTER the rebase,
       the order Slice 1's underground-Disc defect made law. */
    kartGroup.scale.setScalar(4.3);
  }
  /* soft contact shadows that fade as the craft lift */
  function blob(r, x, y, z) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2),
      new THREE.MeshBasicMaterial({ map: radialTex('rgba(0,0,0,0.42)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false }));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, y, z);
    scene.add(p);
    return p;
  }
  if (A.AnchorDisc) discShadow = blob(2.0, A.AnchorDisc.x, terrainY(A.AnchorDisc.x, A.AnchorDisc.z) + 0.03, A.AnchorDisc.z);
  if (A.AnchorKart) kartShadow = blob(1.15, A.AnchorKart.x, 0.068, A.AnchorKart.z);   /* Slice 3: the life-size kart's contact shadow, grown with it */
  starShadow = blob(0.30, STAR_SEAT.x, STAR_SEAT.y + 0.03, STAR_SEAT.z);
  /* the painting's picture-light wash (warmth layer for the hint) */
  if (A.AnchorPainting) {
    washMat = new THREE.MeshBasicMaterial({
      map: radialTex('rgba(255,190,110,0.55)', 'rgba(255,190,110,0)'),
      transparent: true, opacity: 0.10, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const w = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.5), washMat);
    w.position.copy(A.AnchorPainting).add(new THREE.Vector3(0, 0, 0.07));
    scene.add(w);
  }
  /* the Frequency Generator's plate shimmer */
  if (A.AnchorFreq) {
    shimmerMat = new THREE.MeshBasicMaterial({
      map: radialTex('rgba(255,205,110,0.8)', 'rgba(255,205,110,0)'),
      transparent: true, opacity: 0.10, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.38), shimmerMat);
    s.rotation.x = -Math.PI / 2;
    s.position.copy(A.AnchorFreq).add(new THREE.Vector3(0, 0.10, 0));
    scene.add(s);
  }
  if (fireLight && A.FireAnchor) fireLight.position.copy(A.FireAnchor).add(new THREE.Vector3(0, 0.3, 0.4));
  /* REPAIR 2026-12-01 — the black chasm and the void above the glass.
     (a) THE CHASM IS IN THE BAKE, not the geometry. The floor's
     lightmap UVs (TEXCOORD_1, affine: u = 0.472 + 0.0653z,
     v = 0.606 - 0.0653x over the top face) put the floor's whole
     EAST STRIP (x ≳ 2.2, z 0.35..-6.7) on a black island of
     bake_Floor — texels the bake render never lit. Furniture hides
     most of the strip; the visible void is the part east of the
     island running to the desk, across the spawn→desk path. The GLB
     is a baked artifact and is not rebuilt here; repainting the bake
     in image space was tried and rejected (the bake's black is
     mostly real shading — a threshold fill darkened good floor, A/B
     near-black share 2.4% → 8.9%). The surgical fix: a wood apron
     over the strip, 2 cm up (one floorboard thickness), textured
     from bake_Floor's own clean plank island at the bake's own
     texel density (67 px/m) with the planks running north-south as
     the room's do; and a stone threshold apron at the glass line
     (z -5.38..-4.72, over the model's own threshold strip, whose
     bake is likewise black) in bake_Deck's own tile stone. The
     praised meshes (Ceiling, bookshelves, painting) are untouched.
     (b) The porch has no ceiling in the model — looking up over the
     deck showed scene background, a black wedge above the vista. A
     cream soffit at the ceiling's own height (4.27) plus a timber
     header beam on its west rim close the porch the way the house
     photograph's terrace roof does. */
  {
    const apron = (mesh, ox, oy, rx, ry, w, d, cx, cz, y, turn) => {
      if (!mesh || !mesh.material || !mesh.material.map) return;
      const t = mesh.material.map.clone();
      t.needsUpdate = true;
      /* the GLB's bake maps ride TEXCOORD_1 (channel 1); the apron
         geometry carries only channel 0 — without this the clone
         samples a single texel (a black one, in bake_Deck's case:
         the first cover attempt rendered invisibly black this way) */
      t.channel = 0;
      /* mirrored repeat: the stone aprons' offsets push their sample
         past the tile island's edge — plain repeat wraps into
         bake_Deck's black half and the apron itself grows black
         tiles; mirroring keeps every repeat inside the stone */
      t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
      t.repeat.set(rx, ry);
      t.offset.set(ox, oy);
      t.anisotropy = MAX_ANISO;
      const geo = new THREE.PlaneGeometry(w, d);
      geo.rotateX(-Math.PI / 2);
      if (turn) geo.rotateY(Math.PI / 2);
      const p = new THREE.Mesh(geo,
        new THREE.MeshBasicMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -1, color: turn ? 0xdccbb4 : 0xffffff }));
      p.position.set(cx, y, cz);
      scene.add(p);
    };
    /* wood: bake_Floor's clean plank island (image cols 20..460, rows 480..1010),
       turned so the planks run north-south like the room's own floor */
    apron(byName['Floor'], 0.02, 0.469, 0.462, 0.283, 7.05, 4.35, 4.275, -3.175, 0.02, true);
    /* stone threshold: bake_Deck's clean tile island (image cols 540..790, rows 440..627) */
    apron(byName['Deck'], 0.527, 0.430, 1.22, 0.105, 5.95, 0.66, 4.825, -5.05, 0.055, false);
    /* the deck apron: the deck's own bake is black across its west
       half too (the desktop frame exposes the stretch under and
       behind the desk that the phone frame hides) — same stone,
       abutting the threshold band at z = -5.36 */
    apron(byName['Deck'], 0.527, 0.430, 0.70, 0.357, 3.30, 2.24, 6.95, -6.48, 0.055, false);
    /* the paving sheet: one StoneLightAll quad (a thin diagonal
       paving strip, (2.36,-6.48) to (6.17,-3.45), flat at y=0) wears
       a DEGENERATE lightmap UV — the whole sheet samples a single
       texel column of bake_StoneLightAll (u = 0.506, v 0.274..0.359)
       and that column is black, so the strip renders as a black
       slash across the floor (bisected live: hiding StoneLightAll
       removes exactly it). Repaint just that column band of the
       texture (cols 512..524, rows 270..380) with the bake's own
       mean lit-stone tone — nothing else in the mesh samples there
       at a size that matters, and stone is what the sheet is. */
    {
      const sm = byName['StoneLightAll'];
      if (sm && sm.material && sm.material.map && sm.material.map.image) {
        const img = sm.material.map.image, W = img.width, H = img.height;
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0);
        const data = g.getImageData(0, 0, W, H);
        const px = data.data;
        let sr = 0, sg = 0, sb = 0, sn = 0;
        for (let i = 0; i < px.length; i += 16) {
          const lum = px[i] + px[i + 1] + px[i + 2];
          if (lum > 150 && lum < 660) { sr += px[i]; sg += px[i + 1]; sb += px[i + 2]; sn++; }
        }
        if (sn > 100) {
          const mr = sr / sn, mg = sg / sn, mb = sb / sn;
          for (let y = 178; y <= 378; y++) for (let x = 506; x <= 526; x++) {
            const j = (y * W + x) * 4;
            if (px[j] + px[j + 1] + px[j + 2] < 120) {
              const grain = 0.92 + 0.16 * ((x * 31 + y * 17) % 10) / 10;
              px[j] = Math.min(255, mr * grain);
              px[j + 1] = Math.min(255, mg * grain);
              px[j + 2] = Math.min(255, mb * grain);
            }
          }
          g.putImageData(data, 0, 0);
          const tex = new THREE.CanvasTexture(cv);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.flipY = false;
          tex.wrapS = sm.material.map.wrapS;
          tex.wrapT = sm.material.map.wrapT;
          tex.channel = sm.material.map.channel;
          tex.anisotropy = MAX_ANISO;
          sm.material.map = tex;
          sm.material.needsUpdate = true;
        }
      }
    }
    /* REPAIR 2026-12-04: the soffit is fitted to the deck's own
       footprint (x 3.87..11.93, z -8.93..-0.87). As built it ran
       7.2 x 9.3 m centred (9.0, -4.05): its north edge reached
       z +0.6, a beige slab floating over the room's own north-east
       corner instead of over the porch — the beige plane cutting
       across the porch view in Johnny's recording — and the flight
       camera climbed straight through it. The header beam is
       centred on the same span. */
    /* PIPELINE REBUILD (2026-12-11): the soffit was a flat beige
       plane — with the phone's wide field it filled the top of
       every porch view as a blank void (the beige upper void of
       Johnny's 2026-12-11 recording). It now wears the porch's
       real material: wood planks, painted at true scale on a
       canvas (the plane is 8.06 m; the planks are drawn 0.145 m
       wide, tongue-and-groove, grain and knots in the paint) and
       lit as a standard material by the sun and the photograph's
       environment. The header beam takes the same wood. */
    const soffitTex = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 1024;
      const g = cv.getContext('2d');
      const rows = 56, rh = 1024 / rows;
      let seed = 7;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let r = 0; r < rows; r++) {
        const l = 0.86 + rnd() * 0.28;
        g.fillStyle = `rgb(${Math.round(138 * l)},${Math.round(104 * l)},${Math.round(66 * l)})`;
        g.fillRect(0, r * rh, 1024, rh);
        for (let s = 0; s < 46; s++) {
          g.strokeStyle = `rgba(${rnd() > 0.5 ? '60,38,18' : '196,158,110'},${0.05 + rnd() * 0.09})`;
          g.lineWidth = 0.6 + rnd() * 1.1;
          const y = r * rh + rnd() * rh;
          g.beginPath(); g.moveTo(0, y);
          g.bezierCurveTo(300, y + (rnd() - 0.5) * 3, 700, y + (rnd() - 0.5) * 3, 1024, y);
          g.stroke();
        }
        if (rnd() > 0.55) {
          const kx = rnd() * 1024, ky = r * rh + rh * (0.3 + rnd() * 0.4);
          const kr = 2.5 + rnd() * 3.5;
          const rad = g.createRadialGradient(kx, ky, 0.5, kx, ky, kr);
          rad.addColorStop(0, 'rgba(52,32,14,0.55)'); rad.addColorStop(1, 'rgba(52,32,14,0)');
          g.fillStyle = rad; g.beginPath(); g.arc(kx, ky, kr, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = 'rgba(30,18,8,0.85)';
        g.fillRect(0, r * rh - 1, 1024, 2);
        /* butt joints, staggered per row */
        const jx = ((r * 397) % 1024);
        g.fillRect(jx, r * rh, 2, rh);
      }
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = MAX_ANISO;
      return t;
    })();
    const soffit = new THREE.Mesh(new THREE.PlaneGeometry(8.06, 8.06),
      new THREE.MeshStandardMaterial({ map: soffitTex, bumpMap: soffitTex, bumpScale: 0.6, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }));
    soffit.rotation.x = Math.PI / 2;
    soffit.position.set(7.90, 4.27, -4.90);
    scene.add(soffit);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.30, 8.06),
      new THREE.MeshStandardMaterial({ map: soffitTex, color: 0x9a7a54, roughness: 0.85, metalness: 0, fog: true }));
    beam.position.set(5.42, 4.12, -4.90);
    scene.add(beam);
  }
  setParked(parkedCraft);
  window.__roomStats.loadMs = Math.round(performance.now() - t0);
  /* signal from the load path, not from tick (see THE HOST HANDSHAKE
     above): render the first frame here so the host's veil lifts off
     the finished room, exactly as the host's boot comment promises */
  /* REPAIR 2026-12-04 (found by this repair's own return-leg gate):
     a return from a game seats the room at its station the moment
     the module loads — before this model arrives — so the station's
     focus (an anchor) is still the origin and the returned view
     stares at the floor. Now the anchors exist: re-seat the centred
     station before the first frame is rendered. */
  if (centred && STATIONS[centred] && view.state === 'room' && !view.glide && !flight) {
    view.pos.copy(stCamPos(centred));
    view.focus.copy(stFocus(centred));
    fovMode = 'station';
    fitFov();
  }
  applyLook();
  renderer.render(scene, camera);
  signalReady();
}, undefined, err => window.__roomStats.errors.push('GLB: ' + String(err && err.message || err)));

/* ---------------- view, stations, look ---------------- */
const HOME = {
  /* THE ARRIVAL (Johnny, 2026-12-10 17:43): "when you go into the
     game room, I don't want to stand in the back corner and not
     see any games. I want to be standing with a beautiful view —
     see the UFO hovering straight ahead like you're supposed to
     go up and get in it — but also to your sides you can see some
     other games that you're kind of tempted to go play."
     The old seat (4.00, 1.56, -0.20) could not serve this at any
     aim: its sightline to the Disc crosses the room's solid east
     wall — proven by a yaw sweep from the seat (2026-12-10): at
     the Disc's own bearing the frame is wall, at every yaw the
     craft never appears. A west-end seat (-0.60, -1.80) put every
     rect in frame but the craft itself a far sliver behind the
     desk line — measured and rejected the same day. The seat
     that serves it stands in the room's south walkway, in the
     gap between the island's east end and the desk's west end,
     ~5 m from the craft, AIMED AT THE CRAFT: the Disc dead
     ahead, big, hovering over the porch; the kart and the desk
     monitors ~20-28° to the left; the terrace and the valley
     opening to the right. The island games (iPad, Vision Pro)
     and the west-end games are behind the arrival — a turn or a
     short walk reaches them; the arrival sells the Disc first,
     exactly as briefed. The seat stands on open floor inside
     WALK_MAIN, clear of every block. The 2026-12-01 aim this
     replaces (down the room from the north seat, every station
     in frame, the Disc at the edge) is superseded by Johnny's
     word above. The FOV LAW is untouched.
     THE 19:10 SHARPENING (Johnny, 2026-12-10): the arrival
     should also hold the kitchen and the fire, like the
     Healthy Living hero photograph. Measured the same evening:
     a north seat (-1.50, 0.00, aimed 30° south) puts all nine
     station rects in frame — but the frame is empty floor in
     the foreground, the Disc a 110x54 px shape lost against
     the desk line 12.5 m away, and the hearth hidden behind
     the sofa's back from every north seat. The fire (west
     wall) and the Disc (east porch) stand ~11 m apart on the
     same wall line; from every seat where the Disc is close
     enough to invite, the two are more than a frame apart
     (opposite directions from this seat). No seat composes
     the whole shed with the Disc inviting, so this seat
     keeps the headline — the UFO ahead, games at its sides —
     and the kitchen and fire are a half-turn behind the
     arrival, one drag away. The trade-off is recorded in
     REPORT-FIDELITY-DISC.md §4. */
  pos: new THREE.Vector3(4.30, 1.56, -5.20),
  /* the aim follows the craft to the yard (staging ruling,
     2026-12-11 12:14): the seat is unchanged — the room's south
     walkway — and the UFO still stands dead ahead, now across
     the porch on the grass, ~10 m out: smaller in frame than its
     porch berth but the clear hero of the view, with the terrace
     and valley opening around it. */
  focus: new THREE.Vector3(14.60, 0.75, -6.60),
};
const view = { pos: HOME.pos.clone(), focus: HOME.focus.clone(), state: 'room', glide: null };
let centred = null, atStation = null, hostActive = false, disposed = false;
const REDUCED = params.has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;

const STATIONS = {
  universe:   { name: 'Explore the Known Universe', anchor: 'AnchorDisc', objs: [], off: null },
  thumbdrive: { name: 'Thumb Drive', anchor: 'AnchorKart', objs: ['StKartBody', 'StKartNose', 'StKartWing'] },
  linerider:  { name: 'Line Rider', anchor: 'AnchorIPad', objs: ['StIPad'] },
  visionpro:  { name: 'AR World', anchor: 'AnchorVP', objs: ['StVPGlass', 'StVPTop'] },
  frequency:  { name: 'Frequency Generator', anchor: 'AnchorFreq', objs: ['StFreqBody'] },
  threads:    { name: 'Threads', anchor: 'AnchorThreads', objs: ['ScrThreads'] },
  painting:   { name: "View the World", anchor: 'AnchorPainting', objs: ['PaintingCanvas'] },
  deskfin:    { name: 'Finance', anchor: 'AnchorDeskFin', objs: ['ScrDeskFin'] },
  deskbtc:    { name: 'Bitcoin', anchor: 'AnchorDeskBtc', objs: ['ScrDeskBtc'] },
  /* the porch telescope (room phase, 2026-12-10): a procedural
     brass refractor (games-room/telescope.js, the prep lane's
     build) standing on the deck's north-east reach. Its anchor
     is set in code at placement; its tap rect comes from the
     group's own box (see stationRect). */
  telescope:  { name: 'Porch Telescope', anchor: 'AnchorScope', objs: [] },
};
function stFocus(id) {
  const a = A[STATIONS[id].anchor];
  return a ? a.clone() : new THREE.Vector3();
}
function stCamPos(id) {
  const f = stFocus(id);
  switch (id) {
    case 'painting': return new THREE.Vector3(-1.30, 1.60, -3.55);
    case 'linerider': return f.clone().add(new THREE.Vector3(-0.95, 0.95, 1.15));
    case 'visionpro': return f.clone().add(new THREE.Vector3(-0.70, 0.70, 1.40));
    case 'frequency': return f.clone().add(new THREE.Vector3(0.15, 0.95, 1.60));
    case 'threads': return f.clone().add(new THREE.Vector3(-0.30, 0.95, 1.80));
    /* The station eye stands ON THE LAWN, south-west of the
       craft, on the walk out from the house (staging ruling,
       2026-12-11: the Disc sits in the yard now, not on the
       porch). Eye height is the terrain's own there (-0.25) plus
       a standing eye; the craft fills the station frame at the
       same ~4.5 m the porch seat kept, with the valley falling
       away behind it. (History: the Slice 1 deck seat at
       (6.55, 1.62, -2.45) served the porch berth.) */
    case 'universe': return new THREE.Vector3(11.30, 1.31, -4.20);
    /* the kart's seat (Slice 1): west of the kart at its own
       latitude, on the deck's west end — the old relative offset
       put the eye over the island with the desk squarely between
       it and the kart's new berth.
       Slice 3 (2026-12-10): the kart is LIFE-SIZE now — at the
       Slice 1 seat its projected rect ran -235..459 px on a 393 px
       frame (a point-blank black mass, gate diag11). First
       replacement seat (deck south-east, 5.1 m) failed on the
       viewed frame too: the desk and its monitors stand on that
       sight line, squarely between the eye and the kart (diag12).
       A due-north seat failed the same way (diag13): the berth
       sits south of the desk, so every northern sight line crosses
       it — the desk guards the kart from the whole room side. The
       settled seat is off the deck's south-east, over the valley
       edge at 6.3 m: the open side. The kart reads whole across
       the frame, nose east, the desk and monitors as its backdrop,
       the Disc's hull 2.8 m clear of the sight line. */
    case 'thumbdrive': return f.clone().add(new THREE.Vector3(3.9, 1.88, -4.9));
    case 'deskfin': return f.clone().add(new THREE.Vector3(-0.18, 0.22, 1.50));
    case 'deskbtc': return f.clone().add(new THREE.Vector3(0.18, 0.22, 1.50));
    /* the telescope's station eye: standing west of the
       instrument at a natural height, the scope whole in frame
       against the valley it aims at */
    case 'telescope': return new THREE.Vector3(9.30, 1.50, -2.30);
  }
  return HOME.pos.clone();
}
function stPush(id) {
  if (id === 'telescope') {
    /* THE EYEPIECE PUSH (TELESCOPE-PORCH.md, Johnny 2026-12-10
       19:03): the press glides the camera from the station eye
       INTO the eyepiece's own viewing point, looking through
       the tube out of the objective at the sky — one continuous
       rendered move, no cover of any kind; the host swaps to
       telescope.html only when this push lands (openGame), with
       the page preloaded since the press (preEnter). */
    if (!scopeApi) return null;
    const ep = scopeApi.eyepiece.getWorldPosition(new THREE.Vector3());
    const ob = scopeApi.objective.getWorldPosition(new THREE.Vector3());
    const through = ep.clone().sub(ob).normalize();   /* objective -> eyepiece, extended = where the eye sits */
    return { pos: ep.clone().add(through.multiplyScalar(0.02)), focus: ob.clone().add(ob.clone().sub(ep).multiplyScalar(4)) };
  }
  if (id !== 'linerider') return null;
  const f = stFocus(id);
  return { pos: f.clone().add(new THREE.Vector3(-0.30, 0.38, 0.55)), focus: f };
}

const look = { x: 0, pitch: 0 };
/* look bounds (framing fix, 2026-11-28): yaw was ±1.85 rad — a 106°
   head-turn that carried the eye past the room's composed edge into
   the south wall at point-blank, the vista's raw edge and under the
   island (Johnny's recording). ±1.20 rad (66° after the soft curve)
   is the room's real span from the entry axis: left centres the
   fireplace wall, right centres the Disc on the porch. Pitch keeps
   ceiling beams up top and island-top/floor below, never under
   furniture. One law at every aspect. */
const LIM = () => ({ yaw: 1.20, up: 0.40, down: 0.36 });
function softLook(v, lim) {
  const s = Math.sign(v), a = Math.abs(v);
  if (a <= 0.7) return v;
  const t = Math.min(1, (a - 0.7) / 0.6);
  return s * lim * (0.7 + 0.3 * (1 - Math.pow(1 - t, 3)));
}
function clampLook() {
  look.x = Math.max(-1, Math.min(1, look.x));
  look.pitch = Math.max(-1, Math.min(1, look.pitch));
}
const _fwd = new THREE.Vector3(), _rgt = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function applyLook() {
  /* THE FLIGHT OWNS THE CAMERA (restored 2026-12-10, Fidelity
     DISC — the regression Johnny named at 17:45). In the room's
     first live build (room.js, eb5c45eb, 2026-11-26) the flight
     pose wrote the camera directly and applyLook stood down in
     every state but the seat: drag-look existed only at the home
     seat, so a boarded flight COULD NOT inherit a yaw — the
     screen stayed locked on the craft by construction. The
     modelled-room rewrite (365dd5eb, 2026-11-28) rebuilt the
     camera as view.pos/view.focus + a universal applyLook, and
     Slice-era station drag-look let a visitor's yaw at the
     station persist into the flight — the view that "looked
     away" in Johnny's 2026-12-10 video. The guard restores the
     original construction in today's terms: while a flight runs,
     the camera takes the flight pose exactly, unrotated. */
  if (flight) { camera.position.copy(view.pos); camera.lookAt(view.focus); return; }
  const L = LIM();
  _fwd.subVectors(view.focus, view.pos).normalize();
  _rgt.crossVectors(_fwd, _up).normalize();
  const q = new THREE.Quaternion()
    .setFromAxisAngle(_up, -softLook(look.x, 1) * L.yaw)
    .multiply(new THREE.Quaternion().setFromAxisAngle(_rgt, softLook(look.pitch, 1) * (look.pitch >= 0 ? L.up : L.down)));
  const d = _fwd.clone().applyQuaternion(q);
  camera.position.copy(view.pos);
  camera.lookAt(view.pos.clone().add(d));
}

/* ---------------- glides ---------------- */
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function glideTo(pos, focus, dur, onDone, stateName) {
  if (REDUCED || STILL) {
    view.pos.copy(pos); view.focus.copy(focus);
    view.glide = null;
    camera.fov = vfovFor(fovMode);
    camera.updateProjectionMatrix();
    if (onDone) onDone();
    return;
  }
  view.glide = {
    p0: view.pos.clone(), p1: pos.clone(), f0: view.focus.clone(), f1: focus.clone(),
    v0: camera.fov, v1: vfovFor(fovMode),
    t: 0, dur: Math.max(60, dur), onDone: onDone || null,
  };
  if (stateName) view.state = stateName;
}
function stepGlide(dt) {
  const g = view.glide;
  if (!g) return;
  g.t += dt / g.dur;
  const k = ease(Math.min(1, g.t));
  view.pos.lerpVectors(g.p0, g.p1, k);
  view.focus.lerpVectors(g.f0, g.f1, k);
  camera.fov = g.v0 + (g.v1 - g.v0) * k;
  camera.updateProjectionMatrix();
  if (g.t >= 1) {
    view.glide = null;
    if (g.onDone) g.onDone();
  }
}

/* ---------------- DOM: pill / swap / back / hint ---------------- */
const pillEl = document.getElementById('gr-pill');
/* the live page's pill is an empty shell (the photo build filled it
   with a bare text node + a <small>); this build writes the name and
   the sub into their own elements, so create them when the host page
   doesn't provide them — the sub as a <small>, which the page's own
   CSS already styles. In the build harness both exist and nothing
   here runs. */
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
const fadeEl = document.getElementById('gr-fade');
const hintEl = document.getElementById('gr-hint');
let parkedCraft = params.get('craft') === 'starman' ? 'starman' : 'disc';
function setParked(c) {
  parkedCraft = c;
  if (discGroup) discGroup.visible = c === 'disc';
  if (starGroup) starGroup.visible = c === 'starman';
  if (discShadow) discShadow.visible = c === 'disc';
  if (starShadow) starShadow.visible = c === 'starman';
}
const PILL_SUB = {
  universe: () => parkedCraft === 'disc' ? 'Board the Disc — fly out' : 'Board Starman — fly out',
  thumbdrive: () => 'Ride the kart — out over the valley',
  linerider: () => 'Play',
  visionpro: () => 'Enter',
  frequency: () => 'Open',
  threads: () => 'Open',
  painting: () => 'Open',
  deskfin: () => 'Step in',
  deskbtc: () => 'Step in',
  telescope: () => 'Look through',
};
/* the move hint's state lives up here (refreshChrome runs long
   before the stick block below); its element is found lazily */
let hasWalked = false, moveHintElCache = null;
function moveHintTick() {
  if (!moveHintElCache) moveHintElCache = document.getElementById('gr-movehint');
  if (!moveHintElCache) return;
  const show = !hasWalked && hostActive && view.state === 'room' && !flight && !centred && !atStation;
  moveHintElCache.classList.toggle('on', !!show);
}
function refreshChrome() {
  moveHintTick();
  const showPill = !!centred && (view.state === 'room' || view.state === 'station');
  if (pillEl) {
    pillEl.style.display = showPill ? '' : 'none';
    /* the live page reveals its chrome with the .on class (it gates
       opacity AND pointer-events); the harness reveals by display
       alone. Toggle both — each host honours its own mechanism and
       neither is disturbed by the other. */
    pillEl.classList.toggle('on', showPill);
    if (showPill) {
      pillName.textContent = STATIONS[centred].name;
      pillSub.textContent = PILL_SUB[centred]();
    }
  }
  if (swapEl) {
    const showSwap = centred === 'universe' && view.state === 'room';
    swapEl.style.display = showSwap ? '' : 'none';
    swapEl.classList.toggle('on', showSwap);
    swapEl.textContent = parkedCraft === 'disc' ? '⇄ Starman' : '⇄ Disc';
  }
  if (backEl) backEl.style.display = centred || view.state === 'station' ? '' : 'none';
}
function centre(id) {
  if (!A.AnchorDisc) return;
  hideHint();
  centred = id;
  view.state = 'room';
  fovMode = 'station';
  glideTo(stCamPos(id), stFocus(id), 750, null, 'room');
  refreshChrome();
}
function uncentre() {
  centred = null;
  fovMode = 'home';
  glideTo(HOME.pos, HOME.focus, 700, null, 'room');
  refreshChrome();
}
function approach(id) {
  if (!A.AnchorDisc) return;
  hideHint();
  centred = id;
  /* the telescope's page preloads from the press, so its load
     rides under the walk-up and the eyepiece push — by the time
     the push lands, the eyepiece view is already built (the
     no-seam rule: nothing loads at the moment of the swap) */
  if (id === 'telescope' && window.__roomHost && window.__roomHost.preEnter) window.__roomHost.preEnter('telescope');
  if (id === 'universe' || id === 'thumbdrive') { startFlight(id); refreshChrome(); return; }
  const push = stPush(id);
  view.state = 'glide';
  fovMode = 'station';
  glideTo(stCamPos(id), stFocus(id), 1050, () => {
    if (push && !REDUCED) {
      glideTo(push.pos, push.focus, 650, () => openGame(id), 'glide');
    } else openGame(id);
  }, 'glide');
  refreshChrome();
}
function openGame(id) {
  view.state = 'open';
  atStation = id;
  refreshChrome();
  if (window.__roomHost) window.__roomHost.enterGame(id === 'universe' ? 'universe' : id, id === 'universe' ? parkedCraft : undefined);
}
function exitStation() {
  const id = atStation || centred;
  atStation = null;
  if (id) {
    centred = id;
    fovMode = 'station';
    glideTo(stCamPos(id), stFocus(id), 800, () => { view.state = 'room'; refreshChrome(); }, 'back');
  } else uncentre();
  refreshChrome();
}
function hostReturn() {
  if (atStation === 'universe' || atStation === 'thumbdrive') { startFlightBack(); return; }
  if (view.state === 'open' || atStation) exitStation();
}
function hostReset() {
  atStation = null;
  centred = null;
  awayPose = null;
  view.pos.copy(HOME.pos);
  view.focus.copy(HOME.focus);
  view.glide = null;
  view.state = 'room';
  fovMode = 'home';
  fitFov();
  setParked('disc');
  refreshChrome();
}

/* ---------------- flight: board, fly out, land back Δ=0 ---------------- */
/* the Starman's deck-level seat (Slice 1): beside the life-size
   Disc, on the deck — at model scale he stood inside the tabletop
   craft's footprint; at life size he stands clear of the hull,
   2.1 m from its centre, where a visitor can walk up to him. */
/* the Starman's parked seat: on the grass between the house and
   the Disc (staging ruling, 2026-12-11) — he waits by the ship in
   the yard. y is the terrain's own height there. */
const STAR_SEAT = new THREE.Vector3(12.60, -0.12, -4.60);
const FLIGHT_DUR = 5600;
let flight = null;
/* the away hold (Fidelity DISC): after the Universe flight ends,
   the host dissolves the Universe in over the still-rendering
   room; until it disposes this instance, the craft holds here —
   drifting on, away and up, the camera riding its final chase
   offset — so no frame of the handover is a frozen room or a
   covered switch. Set at the flight's completion, cleared by
   hostReset / reviveForReturn. */
let awayPose = null;
const _awayUp = new THREE.Vector3(0, 0.05, 0);
/* the camera's focus lead for a flight: a short step ahead of the
   craft along its own line of travel — the craft stays centred in
   the frame instead of drifting toward its edge (the old fixed
   +1.5 m x-offset presumed one departure direction and one craft) */
function flightLead(P) {
  const lead = P.out.clone();
  if (P.out2) lead.add(P.out2);
  lead.y *= 0.35;
  return lead.normalize();
}
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function flightPath(id, craft) {
  if (id === 'universe') {
    return {
      group: craft === 'starman' ? starGroup : discGroup,
      shadow: craft === 'starman' ? starShadow : discShadow,
      out: new THREE.Vector3(14, 8.5, -1.0), chase: new THREE.Vector3(-4.6, 2.1, 3.4),
      /* the departure's second leg (Johnny, 2026-12-09): past the
         house the flight keeps going — out over the valley and the
         river in his photograph, climbing all the while — until the
         craft is a small shape high in the sky, where the Universe's
         own climb takes over. The longer duration is the
         departure's: one flown motion, porch to sky. */
      out2: new THREE.Vector3(13, 9.5, -0.8), dur: 8200,
      spin: craft === 'starman' ? 0 : 0.6,
    };
  }
  return {
    group: kartGroup, shadow: kartShadow,
    out: new THREE.Vector3(11, 1.1, -0.5), chase: new THREE.Vector3(-3.4, 1.3, 2.6), spin: 0,
  };
}
function startFlight(id) {
  const craft = id === 'universe' ? parkedCraft : 'kart';
  const P = flightPath(id, craft);
  if (!P.group) return;
  centred = id;
  if (REDUCED) {
    if (fadeEl) fadeEl.style.opacity = '1';
    setTimeout(() => { openGame(id); if (fadeEl) fadeEl.style.opacity = '0'; }, 420);
    return;
  }
  /* the press takes the screen back: any look the visitor
     dragged up at the station is cleared as the flight begins —
     the original build's guarantee (no look state existed at a
     station to inherit), kept as an explicit reset because
     station drag-look is a feature now. With applyLook standing
     down for the whole flight, the craft is never lost. */
  look.x = 0; look.pitch = 0;
  flight = { id, craft, t: 0, dir: 1, ...P, base: P.group.position.clone(), camFrom: view.pos.clone(),
    lead: flightLead(P) };
  view.state = 'flight';
  fovMode = 'home';   /* the flight camera is the room camera (tick eases the fov) */
  refreshChrome();
}
function applyFlightPose() {
  const F = flight;
  if (!F) return;
  const t = F.dir > 0 ? F.t : 1 - F.t;
  const lift = sstep(0.02, 0.30, t);
  const outK = sstep(0.10, 0.97, t);
  const pos = F.base.clone()
    .addScaledVector(F.out, outK);
  /* departure leg 2 (universe only — the kart carries no out2 and
     flies exactly as before): the climb out over the valley */
  if (F.out2) pos.addScaledVector(F.out2, sstep(0.52, 1.0, t));
  pos.add(new THREE.Vector3(0, lift * 0.55 + Math.sin(t * Math.PI) * 0.35, 0));
  F.group.position.copy(pos);
  F.group.rotation.y = F.spin * outK;
  /* saucer character, restored from the first build (room.js,
     eb5c45eb): the craft rises flat, then TILTS into the
     departure and zips — the modelled-room rewrite kept only
     the yaw spin, and the takeoff read as a slide. The tilt
     runs off the pose t, so the homecoming runs it backwards
     and lands flat. The kart keeps its own level dart. */
  F.group.rotation.x = F.id === 'universe' ? -0.30 * sstep(0.25, 0.80, t) : 0;
  if (F.shadow) F.shadow.material.opacity = 0.42 * (1 - lift * 0.9);
  const camHome = 1 - sstep(0, 0.22, t);
  /* REPAIR 2026-12-04 — the flight corridor. The old chase offset
     (-4.6, +2.1, +3.4) put the camera over the room's north-east
     corner and climbing from the first frame: it threaded the porch
     posts at point-blank (the solid brown frames in Johnny's
     recording), punched through the porch soffit at t~0.28, and
     crossed the valley backdrop at t~0.80, ending behind it. Now:
     the camera leaves from where it actually sits (camFrom, not a
     snap to HOME), rides low over the deck (offset +1.15 up, +1.15
     south of the craft) until the craft is past the deck's east
     edge, then eases to the full chase offset for the climb; and a
     hard ceiling keeps it under the soffit (y 4.27) while it is
     over the deck. The return flight runs the same pose backwards,
     so the corridor holds in both directions. */
  let chaseOff = F.chase;
  if (F.id === 'universe') {
    const climb = sstep(0.35, 0.80, t);
    chaseOff = F.chase.clone();
    chaseOff.y = 1.15 + (F.chase.y - 1.15) * climb;
    chaseOff.z = 1.15 + (F.chase.z - 1.15) * climb;
    /* the camera also closes up mid-flight (a 1.9 m bump, in and
       back out) so it slips past the porch roof's east edge while
       the craft climbs, instead of trailing underneath it staring
       at its underside; both ends of the flight keep the settled
       chase framing exactly. */
    const bump = sstep(0.30, 0.50, t) * (1 - sstep(0.70, 0.90, t));
    chaseOff.x = F.chase.x + 1.9 * bump;
    /* late in the departure the camera settles below and behind the
       craft, so the last of the climb is watched from underneath:
       the valley drops away beneath it and the craft pulls up into
       the sky. The return flight runs the same pose backwards, so
       the descent is met by the same camera rising to greet it. */
    const watch = sstep(0.58, 0.96, t);
    chaseOff.y -= 2.6 * watch;
    chaseOff.x -= 1.9 * watch;
  }
  const chasePos = pos.clone().add(chaseOff);
  view.pos.lerpVectors(chasePos, F.id === 'universe' && F.camFrom ? F.camFrom : HOME.pos, camHome);
  if (F.id === 'universe' && view.pos.x < 12.2 && view.pos.y > 3.0) view.pos.y = 3.0;
  /* Ground clearance (Johnny's phone video, 2026-12-10 19:08:
     walking out onto the falling lawn east of the deck and pressing
     Board from there let the flight's opening seconds skim the
     grass — two seconds of lawn filling the screen). The flight
     camera never rides lower than 1.05 m above the ground under
     it: the deck top inside the deck box, the terrain elsewhere.
     The station departure never comes near the floor; a press from
     low ground rises smoothly over the slope instead of through
     it, in both directions (this pose runs the homecoming too). */
  const gY = Math.max(terrainY(view.pos.x, view.pos.z),
    (view.pos.x >= 5.6 && view.pos.x <= 11.55 && view.pos.z >= -7.9 && view.pos.z <= -1.6) ? 0 : -Infinity);
  if (view.pos.y < gY + 1.05) view.pos.y = gY + 1.05;
  view.focus.lerpVectors(pos.clone().addScaledVector(F.lead || new THREE.Vector3(1, 0.1, 0), 0.55).add(new THREE.Vector3(0, 0.05, 0)), F.id === 'universe' && F.camFrom ? stFocus(F.id) : HOME.focus, camHome);
  /* NO FADE on the Universe path (Johnny, 2026-12-10 15:58: "no
     white out, blackout or anything — we just fly away"). The old
     line brightened the last climb into the sky's glare (t
     0.93–1.0) and the host's frame fade carried the switch; both
     are gone. The flight stays visible to its end, the craft
     holds in the away drift, and the host dissolves the Universe
     in over the live room once its own climb is running. The
     kart's fade is its own game's, untouched. */
  if (fadeEl) fadeEl.style.opacity = String(F.id === 'universe' ? 0 : sstep(0.55, 0.85, t));
}
function stepFlight(dt) {
  const F = flight;
  if (!F) return;
  F.t += dt / (F.dur || FLIGHT_DUR);
  if (F.t >= 1) {
    if (F.dir > 0) {
      const id = F.id;
      /* the away hold: the craft's final pose + the camera's
         actual final offset from it, held and drifted in tick
         until the host's dissolve lands (Universe only) */
      if (id === 'universe') {
        awayPose = {
          group: F.group, lead: F.lead || new THREE.Vector3(1, 0.1, 0),
          chaseOff: view.pos.clone().sub(F.group.position), driftMs: 0
        };
      }
      flight = null;
      if (fadeEl) fadeEl.style.opacity = '0';
      openGame(id);
    } else {
      F.group.position.copy(F.base);
      F.group.rotation.y = 0;
      F.group.rotation.x = 0;
      if (F.shadow) F.shadow.material.opacity = 0.42;
      flight = null;
      view.state = 'room';
      centred = F.id;
      fovMode = 'station';
      glideTo(stCamPos(F.id), stFocus(F.id), 500, null, 'room');
      refreshChrome();
    }
    return;
  }
  applyFlightPose();
}
function startFlightBack() {
  const id = atStation;
  if (!id || (id !== 'universe' && id !== 'thumbdrive')) { hostReturn(); return; }
  const craft = id === 'universe' ? parkedCraft : 'kart';
  const P = flightPath(id, craft);
  atStation = null;
  if (REDUCED) { view.state = 'room'; centred = id; fovMode = 'station'; fitFov(); refreshChrome(); return; }
  look.x = 0; look.pitch = 0;
  flight = { id, craft, t: 0, dir: -1, ...P, base: (id === 'universe' ? (craft === 'starman' ? STAR_SEAT : A.AnchorDisc) : A.AnchorKart).clone(), camFrom: view.pos.clone(),
    lead: flightLead(P) };
  applyFlightPose();   /* dir -1 at t 0 poses the craft at the far end */
  view.state = 'flightback';
  refreshChrome();
}

/* ---------------- taps (projected model boxes) ---------------- */
const _box = new THREE.Box3(), _v = new THREE.Vector3();
function stationRect(id) {
  const st = STATIONS[id];
  let objs = st.objs.map(n => byName[n]).filter(Boolean);
  if (id === 'universe') objs = [parkedCraft === 'disc' ? discGroup : starGroup].filter(Boolean);
  if (id === 'thumbdrive') objs = [kartGroup].filter(Boolean);
  if (id === 'telescope') objs = [scopeGroup].filter(Boolean);
  if (!objs.length) return null;
  _box.makeEmpty();
  for (const o of objs) _box.expandByObject(o);
  if (_box.isEmpty()) return null;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, used = 0;
  for (const cx of [_box.min.x, _box.max.x]) for (const cy of [_box.min.y, _box.max.y]) for (const cz of [_box.min.z, _box.max.z]) {
    _v.set(cx, cy, cz).project(camera);
    if (_v.z > 1) continue;
    used++;
    const sx = (_v.x * 0.5 + 0.5) * innerWidth, sy = (-_v.y * 0.5 + 0.5) * innerHeight;
    x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy);
  }
  if (used < 3) return null;
  const pad = id === 'painting' ? 6 : 16;
  return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
function stationAtPoint(x, y) {
  let best = null, bd = 1e9;
  for (const id of Object.keys(STATIONS)) {
    const r = stationRect(id);
    if (!r) continue;
    if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) {
      const d = Math.hypot(x - r.cx, y - r.cy);
      if (d < bd) { bd = d; best = id; }
    }
  }
  return best;
}
function tapStation(id) {
  if (!id) { if (centred) uncentre(); return; }
  if (id === centred && view.state === 'room') approach(id);
  else centre(id);
}

/* ---------------- hints: light signatures + look-to-reveal ----------------
   The device-retuned numbers (Johnny's iPhone recordings, 2026-11-28):
   dwell 380 ms · stillness < 0.006 per frame with slow drift PAUSING the
   beat (never zeroing) · gaze ellipse 0.25 x 0.31 of screen, grown to
   0.30 x 0.36 for the held check · gaze-centre yaw eases from 65% of yaw
   travel up to 85% of the gaze radius · pitch eases past 60% of pitch
   travel up to 55% of gaze height · the chip carries ONLY the official
   name, beside the station, never over it · furniture never answers. */
const HINT_DWELL_MS = 380;
const hintWarm = {};
for (const id of Object.keys(STATIONS)) hintWarm[id] = 0;
let hintCandidate = null, hintBeat = 0, hintShownFor = null, hintLastX = 0, hintLastP = 0, hintLastT = 0;
function hintCandidateNow() {
  const gx = innerWidth / 2, gy = innerHeight * 0.44;
  const ex = innerWidth * 0.25, ey = innerHeight * 0.31;
  const exG = innerWidth * 0.30, eyG = innerHeight * 0.36;
  let best = null, bd = 1e9;
  for (const id of Object.keys(STATIONS)) {
    const r = stationRect(id);
    if (!r) continue;
    const held = hintShownFor === id;
    const EX = held ? exG : ex, EY = held ? eyG : ey;
    const pad = held ? 34 : 0;
    const qx = (r.cx - gx) / (EX + pad), qy = (r.cy - gy) / (EY + pad);
    if (qx * qx + qy * qy > 1) continue;
    const d = Math.hypot(r.cx - gx, r.cy - gy);
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}
function placeHint(id) {
  if (!hintEl) return;
  const r = stationRect(id);
  if (!r) return;
  hintEl.textContent = STATIONS[id].name;
  hintEl.style.display = '';
  const hw = hintEl.offsetWidth || 120, hh = hintEl.offsetHeight || 30;
  let x = Math.max(8, Math.min(innerWidth - hw - 8, r.cx - hw / 2));
  let y = r.y0 - hh - 10;
  if (y < 8) y = Math.min(innerHeight - hh - 8, r.y1 + 10);
  hintEl.style.left = x + 'px';
  hintEl.style.top = y + 'px';
}
function showHint(id) {
  hintShownFor = id;
  placeHint(id);
  requestAnimationFrame(() => { if (hintEl) { hintEl.style.opacity = '1'; hintEl.classList.add('on'); } });
}
function hideHint() {
  hintShownFor = null;
  hintCandidate = null;
  hintBeat = 0;
  if (hintEl) { hintEl.style.opacity = '0'; hintEl.style.display = 'none'; hintEl.classList.remove('on'); }
}
function stepHints(now) {
  const active = hostActive && view.state === 'room' && !view.glide && !centred && A.AnchorDisc && !REDUCED;
  const dx = Math.abs(look.x - hintLastX) + Math.abs(look.pitch - hintLastP);
  hintLastX = look.x; hintLastP = look.pitch;
  if (!active) {
    if (hintShownFor) hideHint();
    hintCandidate = null; hintBeat = 0;
  } else {
    const cand = hintCandidateNow();
    if (cand !== hintCandidate) {
      if (hintShownFor && hintShownFor !== cand) hideHint();
      hintCandidate = cand;
      hintBeat = 0;
    }
    if (cand) {
      if (dx < 0.006) hintBeat += now - hintLastT;
      /* 0.006..0.02 drift: pause (neither gain nor reset) */
      else if (dx >= 0.02) hintBeat = 0;
      if (hintBeat >= HINT_DWELL_MS && hintShownFor !== cand) showHint(cand);
      if (hintShownFor === cand) placeHint(cand);
    } else if (hintShownFor) hideHint();
  }
  hintLastT = now;
  /* warmth easing ~400 ms toward the shown station */
  for (const id of Object.keys(STATIONS)) {
    const target = hintShownFor === id ? 1 : 0;
    hintWarm[id] += (target - hintWarm[id]) * 0.09;
    applyWarm(id, hintWarm[id]);
  }
}
function applyWarm(id, w) {
  if (w < 0.01 && !applyWarm['_' + id]) return;
  applyWarm['_' + id] = w >= 0.01;
  switch (id) {
    case 'universe':
      if (ringMat) { ringMat.opacity = 0.55 + 0.45 * w; }
      break;
    case 'thumbdrive':
      for (const m of kartGlowMats) m.opacity = 0.5 + 0.5 * w;
      break;
    case 'linerider':
      if (ipadScreenMat) ipadScreenMat.color.setScalar(0.82 + 0.33 * w);
      break;
    case 'visionpro':
      if (vpGlassMat) vpGlassMat.emissive.setRGB(0.40 * w, 0.24 * w, 0.06 * w);
      break;
    case 'frequency':
      if (shimmerMat) shimmerMat.opacity = 0.10 + 0.45 * w;
      break;
    case 'threads':
      if (thrScreenMat) thrScreenMat.color.setScalar(0.82 + 0.33 * w);
      break;
    case 'painting':
      if (washMat) washMat.opacity = 0.10 + 0.22 * w;
      break;
    case 'deskfin':
      if (finMonMat) finMonMat.color.setScalar(0.82 + 0.33 * w);
      break;
    case 'deskbtc':
      if (btcMonMat) btcMonMat.color.setScalar(0.82 + 0.33 * w);
      break;
  }
}

/* ---------------- swap (Disc <-> Starman) ---------------- */
let swapAnim = null;
function swap() {
  if (centred !== 'universe' || view.state !== 'room') return;
  const target = parkedCraft === 'disc' ? 'starman' : 'disc';
  if (REDUCED) { setParked(target); refreshChrome(); return; }
  swapAnim = { t: 0, target, from: parkedCraft };
}
function stepSwap(dt) {
  if (!swapAnim) return;
  swapAnim.t += dt / 620;
  const t = swapAnim.t;
  const g = swapAnim.from === 'disc' ? discGroup : starGroup;
  const lift = Math.sin(Math.min(1, t) * Math.PI) * 0.16;
  /* each craft returns to its OWN seat height (Slice 1: the Disc
     hovers at its raised anchor, the Starman stands on the deck) */
  const seatY = swapAnim.from === 'disc' ? (A.AnchorDisc ? A.AnchorDisc.y : 0) : STAR_SEAT.y;
  if (g) { g.position.y = seatY + lift; g.rotation.y = t * 1.4; }
  if (t >= 0.5 && parkedCraft !== swapAnim.target) { setParked(swapAnim.target); refreshChrome(); }
  if (t >= 1) {
    if (discGroup) { discGroup.position.y = A.AnchorDisc.y; discGroup.rotation.y = 0; }
    if (starGroup) { starGroup.position.y = STAR_SEAT.y; starGroup.rotation.y = 0; }
    swapAnim = null;
  }
}

/* ---------------- input: drag look, taps ----------------
   The pointer wiring lives in wireCanvas so reviveForReturn can
   re-wire the fresh canvas the host seats on a return (Slice 0,
   2026-12-09): the listeners belong to the element, not the module,
   and a revived room on an unwired canvas would take no input. */
let drag = null;
let stick = null;
function wireCanvas(c) {
  c.style.webkitTouchCallout = 'none';
  c.style.webkitUserSelect = 'none';
  c.style.userSelect = 'none';
  c.addEventListener('pointerdown', e => {
    /* TWO-THUMB NAVIGATION (Johnny's pick, 2026-12-11 08:57 ET):
       the screen splits by thumb, the way the big mobile games
       do it. A touch in the LEFT half becomes the floating walk
       stick — its base is wherever the left thumb lands, and the
       drag vector from there is the walk velocity (camera-relative;
       the stick never turns the player). A touch in the RIGHT half
       is a look drag. The two are tracked by pointer id and run
       SIMULTANEOUSLY: walk with the left thumb while the right
       thumb pivots the view — that combined motion is the point
       of the scheme. Supersedes the same morning's one-finger
       routing (lower-half stick / upper-area look) and its
       steering-stick semantics, neither of which reached a phone. */
    if (view.state === 'room' && !flight && !stick && e.clientX < innerWidth * 0.5) {
      stick = { id: e.pointerId, bx: e.clientX, by: e.clientY, moved: 0, t: performance.now() };
      stickShow(e.clientX, e.clientY);
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* older engines */ }
      return;
    }
    if (!drag) {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: look.x, lp: look.pitch, moved: 0, t: performance.now() };
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* older engines */ }
    }
  });
  c.addEventListener('pointermove', e => {
    if (stick && e.pointerId === stick.id) {
      const dx = e.clientX - stick.bx, dy = e.clientY - stick.by;
      stick.moved = Math.max(stick.moved, Math.hypot(dx, dy));
      stickSet(dx, dy);
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
    if (view.state === 'room' && !flight) {
      look.x = drag.lx - dx / innerWidth * 1.9;
      look.pitch = drag.lp + dy / innerHeight * 1.9;
      clampLook();
    }
  });
  c.addEventListener('pointerup', e => {
    if (stick && e.pointerId === stick.id) {
      const wasTap = stick.moved < 9 && performance.now() - stick.t < 450;
      stick = null;
      stickEnd();
      if (!wasTap || !hostActive) return;
      if (view.state === 'flight' && flight) { flight.t = Math.max(flight.t, 0.999); return; }
      if (view.state !== 'room') return;
      tapStation(stationAtPoint(e.clientX, e.clientY));
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const wasTap = drag.moved < 9 && performance.now() - drag.t < 450;
    drag = null;
    if (!wasTap || !hostActive) return;
    if (view.state === 'flight' && flight) { flight.t = Math.max(flight.t, 0.999); return; }
    if (view.state !== 'room') return;
    tapStation(stationAtPoint(e.clientX, e.clientY));
  });
  c.addEventListener('pointercancel', e => {
    if (stick && e.pointerId === stick.id) { stick = null; stickEnd(); }
    if (drag && e.pointerId === drag.id) drag = null;
  });
}
wireCanvas(canvas);

/* ---------------- real furniture (pipeline rebuild, 2026-12-11) --
   The procedural furniture era is closed (Johnny, 2026-12-11
   08:31: "copy what the best software does and do it"). Every
   chair, table, sofa and plant in the room is now a real PBR
   model from Poly Haven (CC0 — credited on the site's credits
   page), shipped as glTF with Draco geometry compression and
   KTX2 textures, at TRUE human scale — nothing is rescaled:
     sofa_03          2.73 x 0.93 x 1.12 m   (the fire seat)
     ArmChair_01      0.85 x 0.77 x 1.07 m   (west of the rug)
     GreenChair_01    0.67 x 0.66 x 1.06 m   (east of the rug)
     CoffeeTable_01   1.54 x 0.97 x 0.52 m   (rug centre)
     bar_chair        0.48 x 0.49 x 0.75 m   (island stools x2)
     dining_chair_02  0.43 x 0.58 x 0.97 m   (terrace pair)
     round table 02   0.80 dia x 0.75 m      (terrace)
     potted plant 02  0.70 x 0.66 x 0.84 m   (porch pair)
     potted plant 04  0.17 x 0.10 x 0.27 m   (table centrepiece)
   The layout is Johnny's ruling of 2026-12-11 08:30: a big room,
   furniture zoned at the edges — the fire seating group on the
   rug, the kitchen along its wall, the stations at their posts —
   and the middle OPEN. Walk blocks below match these footprints. */
function loadModel(file) {
  return new Promise(res => {
    makeGLTFLoader().load(new URL('./furniture/' + file, import.meta.url).href,
      g => res(g.scene), undefined, () => res(null));
  });
}
function placeModel(root, x, y, z, rotY) {
  root.position.set(x, y, z);
  if (rotY) root.rotation.y = rotY;
  scene.add(root);
  return root;
}
/* a soft contact shadow under each piece — the same radial-blob
   language the Disc and kart ground themselves with */
function furnShadow(w, d, x, z, y, op) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: radialTex('rgba(24,16,7,0.9)', 'rgba(24,16,7,0)'), transparent: true, opacity: op || 0.32, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y || 0.012, z);
  m.renderOrder = 1;
  scene.add(m);
}
function buildFurniture() {
  /* the fire seating group, on the rug, facing the hearth */
  loadModel('sofa_03.glb').then(m => { if (m) placeModel(m, -1.60, 0, -3.60, Math.PI); });
  loadModel('armchair_01.glb').then(m => { if (m) placeModel(m, -3.90, 0, -4.62, 2.61); });
  loadModel('greenchair_01.glb').then(m => { if (m) placeModel(m, 0.55, 0, -4.62, -2.61); });
  /* the coffee table's top is seated at the old slab's height
     (0.50 m), so the books and the Frequency Generator that stood
     on the slab rest on it unchanged */
  loadModel('coffee_table_01.glb').then(m => { if (m) placeModel(m, -1.60, -0.023, -4.95, 0); });
  /* two stools at the island's south face */
  loadModel('bar_chair_01.glb').then(m => {
    if (!m) return;
    placeModel(m, 2.15, 0, -3.35, Math.PI);
    placeModel(m.clone(), 2.95, 0, -3.35, Math.PI);
  });
  /* the terrace café pair and the round table between them */
  loadModel('round_table_02.glb').then(m => { if (m) placeModel(m, 7.90, 0, -3.95, 0); });
  loadModel('dining_chair_02.glb').then(m => {
    if (!m) return;
    placeModel(m, 7.90, 0, -4.92, 0);
    placeModel(m.clone(), 7.90, 0, -2.98, Math.PI);
  });
  loadModel('potted_plant_04.glb').then(m => { if (m) placeModel(m, 7.90, 0.746, -3.95, 0.7); });
  /* the porch plants, where the topiary blobs stood */
  loadModel('potted_plant_02.glb').then(m => {
    if (!m) return;
    placeModel(m, 10.00, 0, -5.90, 0.4);
    placeModel(m.clone(), 10.00, 0, -3.40, 2.2);
  });
  furnShadow(3.15, 1.35, -1.60, -3.60, 0.034);
  furnShadow(1.25, 1.15, -3.90, -4.62, 0.034);
  furnShadow(1.05, 1.05, 0.55, -4.62, 0.034);
  furnShadow(1.85, 1.30, -1.60, -4.95, 0.034);
  furnShadow(0.66, 0.66, 2.15, -3.35);
  furnShadow(0.66, 0.66, 2.95, -3.35);
  furnShadow(1.10, 1.10, 7.90, -3.95);
  furnShadow(0.62, 0.72, 7.90, -4.92);
  furnShadow(0.62, 0.72, 7.90, -2.98);
  furnShadow(0.85, 0.85, 10.00, -5.90);
  furnShadow(0.85, 0.85, 10.00, -3.40);
}
/* the valley firs: Poly Haven's fir_tree_01 photogrammetry stand
   (three real firs in a row, 18.8 m tall as scanned), decimated
   to phone weight. Instances vary in scale and heading the way a
   real stand varies — the model's own proportions never change.
   They stream in after the room is walkable: the first frame
   looks at the porch, not the far lawn. */
function buildFirs() {
  const stands = [
    { file: 'tree-fir.glb', x: 13.6, z: -10.4, rot: 0.50, s: 0.58 },
    { file: 'tree-fir.glb', x: 17.2, z: 3.4, rot: 1.90, s: 0.48 },
    { file: 'tree-fir-far.glb', x: 23.5, z: -12.0, rot: -0.60, s: 0.70 },
    { file: 'tree-fir-far.glb', x: 27.0, z: 2.0, rot: 2.65, s: 0.55 },
  ];
  for (const st of stands) {
    loadModel(st.file).then(m => {
      if (!m) return;
      m.position.set(st.x, terrainY(st.x, st.z) - 0.30, st.z);
      m.rotation.y = st.rot;
      m.scale.setScalar(st.s);
      scene.add(m);
      /* ground every tree of the stand on its OWN ground: the
         scan is a row of three firs and the lawn falls away to
         the east — a row set at one height would bury the near
         tree and float the far one */
      m.updateMatrixWorld(true);
      const gy = terrainY(st.x, st.z);
      for (const ch of m.children) {
        const wp = ch.getWorldPosition(new THREE.Vector3());
        const dy = (terrainY(wp.x, wp.z) - gy) / st.s;
        if (Math.abs(dy) > 0.01) ch.position.y += dy;
      }
    });
  }
}
function buildTerrace() {
  /* the fir stands stream in once the room stands (they are the
     far lawn, not the first frame) */
  buildFirs();
}

/* ---------------- the valley (Slice 1, 2026-12-10) ----------------
   The porch used to end at a flat green sheet floating in the void
   (the GLB's ValleyFloor, now retired above). The valley is real
   ground now: a shaped terrain that leaves the deck's east edge,
   steps down off the terrace and falls away to the valley floor the
   photograph shows — and it is WALKABLE: the same height function
   shapes the mesh and carries the walker's eye (floorY, below), so
   the ground you see is the ground you stand on. Its skin is ground
   cover generated in the hero photograph's own ground palette. */
/* ---------------- the Disc, rebuilt in code (Fidelity DISC) --------
   The GLB's Disc is a 16-segment lathe: at its parked ×4.22 scale
   the facets ARE the surface (gap D5 — "the size landed; the object
   did not"). Johnny: "a real big UFO sitting on the porch ready to
   go." So the three shells and the ring are rebuilt procedurally at
   the GLB's own measured boxes — same centre, same extents, same
   group, same scale — with a 96-segment lathe hull (panel grooves
   in the profile, a two-tone vertex-colour break at the rim), a
   glass dome over a ribbed inner structure with seats and a lit
   console, a domed belly with an engine glow, and a porthole band
   whose material takes over the ring's pulse (ringMat). A small
   painted equirect environment gives the metal something real to
   reflect — the module's flat lightmap traverse left standard
   materials with nothing to reflect, which read as plastic. The
   GLB shells are hidden, never deleted: the swap, the hover, the
   station rect and the flight all drive discGroup as before. */
function discEnvTexture() {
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
function latheFromProfile(profile, rScale, yScale, segments) {
  const pts = profile.map(p => new THREE.Vector2(Math.max(0.0008, p[0] * rScale), p[1] * yScale));
  return new THREE.LatheGeometry(pts, segments || 96);
}
function buildDiscCraft() {
  const hull = byName['StDiscHull'], dome = byName['StDiscDome'],
        belly = byName['StDiscBelly'], ring = byName['DiscRing'];
  if (!discGroup || !hull || !dome || !belly) return;
  discGroup.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(discGroup.matrixWorld).invert();
  const localBox = o => {
    const b = new THREE.Box3().setFromObject(o);
    b.min.applyMatrix4(inv); b.max.applyMatrix4(inv);
    return { c: b.getCenter(new THREE.Vector3()), s: b.getSize(new THREE.Vector3()) };
  };
  const hb = localBox(hull), db = localBox(dome), bb = localBox(belly), rb = localBox(ring);
  const env = discEnvTexture();
  const craft = new THREE.Group();
  /* hull: a lathe with two panel grooves pressed into the upper
     shell and a two-tone break at the rim line */
  const R = hb.s.x / 2, hh = hb.s.y / 2;
  const hullProfile = [
    [0.004, -0.97], [0.21, -0.95], [0.36, -0.90], [0.51, -0.81], [0.67, -0.67],
    [0.81, -0.49], [0.92, -0.28], [0.99, -0.06], [1.008, 0.05], [0.998, 0.16],
    [0.945, 0.33], [0.856, 0.46], [0.838, 0.51], [0.856, 0.56], [0.728, 0.67],
    [0.598, 0.755], [0.581, 0.80], [0.598, 0.845], [0.487, 0.90], [0.440, 0.96], [0.436, 0.99]
  ];
  const hullGeo = latheFromProfile(hullProfile, R, hh);
  {
    const pos = hullGeo.attributes.position, colors = new Float32Array(pos.count * 3);
    const top = [0.82, 0.78, 0.70], band = [0.30, 0.315, 0.345];
    for (let i = 0; i < pos.count; i++) {
      const k = THREE.MathUtils.clamp((pos.getY(i) / hh + 0.02) / 0.10, 0, 1);
      colors[i * 3] = band[0] + (top[0] - band[0]) * k;
      colors[i * 3 + 1] = band[1] + (top[1] - band[1]) * k;
      colors[i * 3 + 2] = band[2] + (top[2] - band[2]) * k;
    }
    hullGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  const hullMesh = new THREE.Mesh(hullGeo, new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 0.82, roughness: 0.36, envMap: env, envMapIntensity: 0.9
  }));
  hullMesh.position.copy(hb.c); hullMesh.castShadow = true;
  craft.add(hullMesh);
  /* belly: a shallow dome under the hull, with the engine glow */
  const Rb = bb.s.x / 2, bellyDepth = bb.s.y * 0.92;
  const bellyMesh = new THREE.Mesh(
    new THREE.SphereGeometry(Rb, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x2c2f34, metalness: 0.75, roughness: 0.42, envMap: env, envMapIntensity: 0.7 }));
  bellyMesh.rotation.x = Math.PI;
  bellyMesh.scale.y = bellyDepth / Rb;
  bellyMesh.position.set(bb.c.x, bb.c.y + bb.s.y / 2 - 0.004, bb.c.z);
  bellyMesh.castShadow = true;
  craft.add(bellyMesh);
  /* the engine emitter: a short puck mounted into the belly's
     pole, its underside lit — hardware, not a floating decal */
  const poleY = bb.c.y + bb.s.y / 2 - 0.004 - bellyDepth;
  const puck = new THREE.Mesh(new THREE.CylinderGeometry(Rb * 0.30, Rb * 0.35, 0.016, 32),
    new THREE.MeshStandardMaterial({ color: 0x22252a, metalness: 0.8, roughness: 0.35, envMap: env, envMapIntensity: 0.7 }));
  puck.position.set(bb.c.x, poleY + 0.004, bb.c.z);
  craft.add(puck);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(Rb * 0.30, 32),
    new THREE.MeshBasicMaterial({ color: 0xcfeaff }));
  glow.rotation.x = Math.PI / 2;
  glow.position.set(bb.c.x, poleY - 0.0042, bb.c.z);
  craft.add(glow);
  /* the dome: glass over a ribbed inner structure — seats, a hub
     and a lit console read through it as silhouettes */
  const Rd = db.s.x / 2, Hd = db.s.y, domeBaseY = db.c.y - Hd / 2;
  const domeProfile = [
    [1.0, 0.0], [0.985, 0.12], [0.955, 0.26], [0.90, 0.42], [0.815, 0.58],
    [0.70, 0.72], [0.555, 0.84], [0.39, 0.93], [0.20, 0.985], [0.004, 1.0]
  ];
  const innerShell = new THREE.Mesh(
    latheFromProfile(domeProfile, Rd * 0.88, Hd * 0.94, 64),
    new THREE.MeshStandardMaterial({ color: 0x222931, metalness: 0.25, roughness: 0.88 }));
  innerShell.position.set(db.c.x, domeBaseY, db.c.z);
  craft.add(innerShell);
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x3b424b, metalness: 0.8, roughness: 0.4, envMap: env, envMapIntensity: 0.8 });
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(Rd * 0.90, 0.0075, 8, 48, Math.PI), ribMat);
    rib.position.set(db.c.x, domeBaseY + 0.002, db.c.z);
    rib.rotation.y = i * Math.PI / 3;
    craft.add(rib);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.023, 0.03, 24),
    new THREE.MeshStandardMaterial({ color: 0x30363e, metalness: 0.7, roughness: 0.45 }));
  hub.position.set(db.c.x, domeBaseY + Hd * 0.80, db.c.z);
  craft.add(hub);
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x14171c, metalness: 0.05, roughness: 0.95 });
  for (const dz of [-0.048, 0.048]) {
    const seat = new THREE.Mesh(new THREE.SphereGeometry(0.034, 24, 18), seatMat);
    seat.scale.set(1, 1.3, 0.85);
    seat.position.set(db.c.x - 0.045, domeBaseY + 0.032, db.c.z + dz);
    craft.add(seat);
  }
  const console_ = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.078),
    new THREE.MeshStandardMaterial({ color: 0x1b2026, metalness: 0.4, roughness: 0.6 }));
  console_.position.set(db.c.x + 0.052, domeBaseY + 0.016, db.c.z);
  craft.add(console_);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.055, 0.016),
    new THREE.MeshBasicMaterial({ color: 0x5f9ec4 }));
  screen.rotation.x = -Math.PI / 2 + 0.35;
  screen.position.set(db.c.x + 0.049, domeBaseY + 0.0285, db.c.z);
  craft.add(screen);
  const glass = new THREE.Mesh(
    latheFromProfile(domeProfile, Rd, Hd, 96),
    new THREE.MeshStandardMaterial({
      color: 0x151b22, metalness: 0.85, roughness: 0.07, transparent: true, opacity: 0.58,
      envMap: env, envMapIntensity: 1.6, depthWrite: false
    }));
  glass.position.set(db.c.x, domeBaseY, db.c.z);
  glass.renderOrder = 3;
  craft.add(glass);
  /* the rim band: a dark strip with a row of lit portholes; its
     material becomes ringMat, so the hint pulse and the Universe
     warm light play on it exactly as they did on the GLB ring */
  const bandCv = document.createElement('canvas'); bandCv.width = 1024; bandCv.height = 64;
  {
    const g = bandCv.getContext('2d');
    g.fillStyle = '#10151c'; g.fillRect(0, 0, 1024, 64);
    g.fillStyle = 'rgba(159,216,255,0.5)'; g.fillRect(0, 7, 1024, 3); g.fillRect(0, 54, 1024, 3);
    g.shadowColor = '#9fd8ff'; g.shadowBlur = 10; g.fillStyle = '#e2f3ff';
    for (let i = 0; i < 28; i++) {
      g.beginPath(); g.arc((i + 0.5) * (1024 / 28), 32, 6.5, 0, Math.PI * 2); g.fill();
    }
  }
  const bandTex = new THREE.CanvasTexture(bandCv);
  bandTex.colorSpace = THREE.SRGBColorSpace;
  bandTex.anisotropy = 4;
  const bandMat = new THREE.MeshBasicMaterial({ map: bandTex, transparent: true });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(rb.s.x / 2, rb.s.x / 2, rb.s.y, 96, 1, true), bandMat);
  band.position.copy(rb.c);
  craft.add(band);
  discGroup.add(craft);
  for (const o of [hull, dome, belly, ring]) if (o) o.visible = false;
  ringMat = bandMat;
}

function terrainY(x, z) {
  const fall = sstep(12.4, 27.0, x);
  let y = -0.25 * (1 - sstep(11.9, 13.2, x)) - 3.55 * fall;
  const und = Math.sin(x * 0.14 + z * 0.06) * 0.30 + Math.cos(z * 0.10 - x * 0.04) * 0.22;
  y += und * sstep(15.0, 30.0, x);
  return y;
}
{
  const geo = new THREE.PlaneGeometry(54, 54, 108, 108);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    /* Slice 3 (2026-12-10): the mesh's centre rides 5 m west
       (35 -> 30). From the kart's settled seat, off the deck's
       south-east, the frame's lower corner used to fall into the
       void strip between the deck's south edge and the terrain's
       west edge (x 8) — a flat wedge of scene background cutting
       the composition (diag14). The ground now runs to x 3, under
       the deck and out past its south edge; terrainY is unchanged,
       so the walkable valley (x >= 8.3) keeps the exact surface
       Slice 1 gated. */
    const x = pos.getX(i) + 30, z = pos.getZ(i) - 5;
    pos.setXYZ(i, x, terrainY(x, z), z);
  }
  geo.computeVertexNormals();
  /* the skin: ground cover generated in the photograph's own ground
     palette (forest floor, meadow, dry grass, earth, stone — read
     off health-committee-morning.webp). The first attempt pasted a
     crop of the photo itself and read as a smeared print at grazing
     angles, river and all; blotched cover at several scales reads
     as ground from every height and never as a picture. */
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1024;
  const g = cv.getContext('2d');
  /* Slice 3 (2026-12-10): the base and palette cooled a step toward
     the photograph's own valley greens — the Slice 1 skin read
     yellow-green and bright against the restored vista's blue-green
     forest in the side-by-side frames (diag12). One palette member
     (the dry-grass yellow) is replaced by the photo's grey-green. */
  g.fillStyle = '#52624a';
  g.fillRect(0, 0, 1024, 1024);
  const PALETTE = ['#42503a', '#66754e', '#71806a', '#6b5b43', '#7c8464', '#4d5c3e'];
  for (let i = 0; i < 2800; i++) {
    g.fillStyle = PALETTE[(Math.random() * PALETTE.length) | 0];
    g.globalAlpha = 0.05 + Math.random() * 0.11;
    const r = 5 + Math.random() * 55;
    g.beginPath();
    g.ellipse(Math.random() * 1024, Math.random() * 1024, r, r * (0.4 + Math.random() * 0.6),
      Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  const id = g.getImageData(0, 0, 1024, 1024), px = id.data;
  for (let i = 0; i < px.length; i += 4) {
    const nse = (Math.random() - 0.5) * 26;
    px[i] += nse; px[i + 1] += nse; px[i + 2] += nse;
  }
  g.putImageData(id, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = MAX_ANISO;
  const ground = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, fog: true }));
  scene.add(ground);

  /* Fidelity 1 (2026-12-10) — the FAR GROUND. The near terrain is
     54 m across; from out in the valley its straight far edge was
     the end of the world (Johnny's recording, 0:09–0:15: the green
     rolls to a hard line against flat colour). This apron carries
     the same ground to the photo cylinder's foot, 148 m out: inside
     the near mesh's footprint it underlaps at the terrain's own
     heights (a hair lower, so the two never z-fight and the seam
     cannot show), and past the footprint it rolls on — the valley
     floor easing into broad far undulation eastward, a quiet
     plateau behind the house westward — all of it under the scene
     fog, so distance hazes it into the horizon colour the dome and
     the photograph share. Same generated skin as the near ground,
     stretched wider; no new fetch. */
  const farGeo = new THREE.PlaneGeometry(320, 320, 72, 72);
  farGeo.rotateX(-Math.PI / 2);
  {
    const fp = farGeo.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const x = fp.getX(i) + ENV_CENTRE.x, z = fp.getZ(i) + ENV_CENTRE.z;
      const dx = Math.max(3 - x, 0, x - 57), dz = Math.max(-32 - z, 0, z - 22);
      const d = Math.hypot(dx, dz);
      let y = terrainY(x, z) - 0.05;
      if (d > 0) {
        const roll = -3.35 + Math.sin(x * 0.021 + z * 0.013) * 1.15 + Math.cos(z * 0.017 - x * 0.009) * 0.85;
        const behind = -0.40 + Math.sin(z * 0.03) * 0.30 + Math.cos(x * 0.05) * 0.15;
        const target = x < 3 ? behind : roll;
        const t = Math.min(1, d / 55);
        y = y * (1 - t) + target * t;
      }
      fp.setXYZ(i, x, y, z);
    }
    farGeo.computeVertexNormals();
    const farTex = tex.clone();
    farTex.needsUpdate = true;
    farTex.repeat.set(15, 15);
    const far = new THREE.Mesh(farGeo, new THREE.MeshBasicMaterial({ map: farTex, fog: true }));
    far.frustumCulled = false;
    scene.add(far);
  }
}

/* ---------------- walking (REPAIR 2026-12-01) ----------------
   Johnny's verdict: "I can't walk." Root cause, named precisely: the
   settled model (2026-11-28 — drag to look, PRESS AND HOLD to walk)
   was never implemented in this module at all: the canvas carries
   drag-look, tap-to-centre glides, pill approaches and flights, and
   nothing that translates the camera under a held touch. On his phone
   the view rotated and the position never changed because no code
   path could change it.
   The fix is touch-first and keeps the canvas single-purpose (drag =
   look; tap = centre) so look and walk can never fight over one
   touch: a dedicated walk control in the room's own chrome language
   (the pill's glass), bottom-right under the thumb. It began as
   hold-to-walk (2026-12-01) and became a one-thumb TOUCHPAD on
   Johnny's ruling of 2026-12-09 — drag direction and distance from
   the touch point are the velocity, reverse as easy as forward.
   Drag the canvas with another finger to steer while you walk.
   Desktop: the pad takes a mouse; WASD / arrows remain.
   Tap-a-station glides are untouched. */
let walkHeld = false;
const walkKeys = {};
const WALK_MAIN = { x0: -5.2, x1: 6.2, z0: -6.3, z1: 0.1 };
const WALK_DECK = { x0: 5.6, x1: 11.55, z0: -7.9, z1: -1.6 };
/* Slice 1: the valley is walkable ground — off the deck's east edge,
   down the slope, out to a standing field above the river view. The
   vista card stands at x ~44; the walk stops at 30, well clear. The
   west edge runs to the terrain mesh's own west edge (x 8) plus a
   margin, so the apron north of the deck is standable too — a
   walker who strays there is in a corner, not a trap. */
const WALK_VALLEY = { x0: 8.3, x1: 30, z0: -9.5, z1: 1.5 };
const WALK_BLOCKS = [
  { x0: 1.80, x1: 3.30, z0: -5.32, z1: -3.78 },   /* the island (its real body — the old block ate 3.5 m of floor) */
  { x0: -3.00, x1: -0.20, z0: -4.10, z1: -3.10 }, /* the sofa, at its true footprint */
  { x0: -4.42, x1: -3.38, z0: -5.14, z1: -4.10 }, /* the west armchair */
  { x0: 0.08, x1: 1.02, z0: -5.09, z1: -4.15 },   /* the east armchair */
  { x0: -2.40, x1: -0.80, z0: -5.47, z1: -4.43 }, /* the coffee table */
  { x0: -2.30, x1: -0.80, z0: -6.30, z1: -5.95 }, /* fireplace breast */
  { x0: 5.05, x1: 7.25, z0: -6.50, z1: -5.55 },   /* the desk */
  { x0: -5.60, x1: -3.90, z0: -6.30, z1: -6.20 }, /* bookshelf wall, west */
  { x0: -0.60, x1: 0.60, z0: -6.30, z1: -6.20 },  /* bookshelf wall, east */
];
/* round obstacles: the life-size Disc and the kart (Slice 1) */
const WALK_CIRCLES = [
  { x: 14.60, z: -6.60, r: 1.78 },   /* the Disc in the yard (staging ruling, 2026-12-11): hull radius + a hand's breadth */
  { x: 6.6, z: -6.9, r: 1.02 },   /* the kart (Slice 3: life-size — the circle is its footprint's half-diagonal) */
  { x: 10.55, z: -2.15, r: 0.62 },   /* the porch telescope (room phase): its tripod footprint + a hand's breadth */
  { x: 2.15, z: -3.35, r: 0.30 },   /* island stool */
  { x: 2.95, z: -3.35, r: 0.30 },   /* island stool */
  { x: 7.90, z: -3.95, r: 0.48 },   /* the terrace round table */
  { x: 7.90, z: -4.92, r: 0.30 },   /* terrace chair */
  { x: 7.90, z: -2.98, r: 0.30 },   /* terrace chair */
  { x: 10.00, z: -5.90, r: 0.38 },  /* porch plant */
  { x: 10.00, z: -3.40, r: 0.38 },  /* porch plant */
];
/* the walker's own radius (Slice 1): until now the collision test
   was the camera POINT, so the eye could press flat against a sofa
   or a wall and clip into it — the dissolve-through-furniture of
   Johnny's recording. Every test now keeps the eye a body's width
   off the surface: areas shrink by it, blocks and circles grow. */
const EYE_R = 0.26;
function inArea(a, x, z) {
  return x >= a.x0 + EYE_R && x <= a.x1 - EYE_R && z >= a.z0 + EYE_R && z <= a.z1 - EYE_R;
}
function walkFree(x, z) {
  if (!inArea(WALK_MAIN, x, z) && !inArea(WALK_DECK, x, z) && !inArea(WALK_VALLEY, x, z)) return false;
  for (const b of WALK_BLOCKS) {
    if (x > b.x0 - EYE_R && x < b.x1 + EYE_R && z > b.z0 - EYE_R && z < b.z1 + EYE_R) return false;
  }
  for (const c of WALK_CIRCLES) {
    const dx = x - c.x, dz = z - c.z, rr = c.r + EYE_R;
    if (dx * dx + dz * dz < rr * rr) return false;
  }
  return true;
}
/* the floor under a point: the house and the deck mesh are the y=0
   datum; everywhere else in the valley the terrain mesh itself
   carries the walker — including the apron north of the deck, so
   the eye never floats over ground it can see. The deck footprint
   is the GLB deck mesh's own plan extent (x 3.87–11.93, z
   −8.93..−0.87, top y=0). */
function floorY(x, z) {
  const inValley = x >= WALK_VALLEY.x0 && x <= WALK_VALLEY.x1 && z >= WALK_VALLEY.z0 && z <= WALK_VALLEY.z1;
  const onDeck = x <= 11.93 && z >= -8.93 && z <= -0.87;
  if (inValley && !onDeck) return terrainY(x, z);
  return 0;
}
function stepWalk(dt) {
  if (view.state !== 'room' || view.glide || flight || atStation) return;
  let f = 0, r = 0;
  /* TWO-THUMB NAVIGATION (Johnny's pick, 2026-12-11 08:57 ET —
     the classic scheme of the big mobile games): the LEFT thumb's
     stick is pure movement, camera-relative — push up walks where
     you are looking, push down walks back (the reverse that
     unsticks you), sides sidestep. The stick never turns the
     player; turning is the RIGHT thumb's drag-look, and the two
     run simultaneously, so a visitor walks and pivots in one
     motion. (This restores the stick's original semantics: a
     one-thumb steering variant shipped the same morning was
     superseded by this ruling before it ever reached a phone.)
     Magnitude keeps the fine-control curve — "just barely"
     creeps, a full push walks at full pace. */
  const pm = Math.hypot(padVec.x, padVec.y);
  if (pm > 0.001) {
    const curved = Math.pow(Math.min(1, pm), 1.4) / pm;
    f += -padVec.y * curved;
    r += padVec.x * curved;
  }
  if (walkKeys.w || walkKeys.arrowup) f += 1;
  if (walkKeys.s || walkKeys.arrowdown) f -= 1;
  if (walkKeys.d || walkKeys.arrowright) r += 1;
  if (walkKeys.a || walkKeys.arrowleft) r -= 1;
  if (!f && !r) return;
  if (centred) { uncentre(); return; }   /* walking away from a station steps back first */
  /* the current facing, through the same look math applyLook uses */
  const L = LIM();
  _fwd.subVectors(view.focus, view.pos).normalize();
  _rgt.crossVectors(_fwd, _up).normalize();
  const q = new THREE.Quaternion()
    .setFromAxisAngle(_up, -softLook(look.x, 1) * L.yaw)
    .multiply(new THREE.Quaternion().setFromAxisAngle(_rgt, softLook(look.pitch, 1) * (look.pitch >= 0 ? L.up : L.down)));
  const d = _fwd.clone().applyQuaternion(q);
  d.y = 0;
  if (d.lengthSq() < 1e-6) return;
  d.normalize();
  const right = new THREE.Vector3().crossVectors(d, _up);
  let mx = d.x * f + right.x * r, mz = d.z * f + right.z * r;
  const ml = Math.hypot(mx, mz);
  if (ml < 1e-6) return;
  /* speed follows the input magnitude (capped at full pace):
     the old code normalised every input to full speed, which is
     what made small movements lurch */
  const sp = 1.6 * dt / 1000 * Math.min(1, ml);
  mx = mx / ml * sp; mz = mz / ml * sp;
  const nx = view.pos.x + mx, nz = view.pos.z + mz;
  /* axis-separated slide: a blocked axis never traps the other */
  if (walkFree(nx, view.pos.z)) { view.focus.x += mx; view.pos.x = nx; }
  if (walkFree(view.pos.x, nz)) { view.focus.z += mz; view.pos.z = nz; }
  /* the ground carries the eye: down the valley slope and back up,
     eased so the step off the terrace reads as a step, not a drop */
  const gy = floorY(view.pos.x, view.pos.z) + 1.56;
  const dy = (gy - view.pos.y) * Math.min(1, dt / 170);
  if (Math.abs(dy) > 0.0004) { view.pos.y += dy; view.focus.y += dy; }
}
/* the control itself — module-created (like the pill children), so
   games.html needs no new markup; it lives inside #gr-room and hides
   with it. The canvas carries touch-action:none, so the room never
   scrolls or zooms off a stick touch. History: the control began
   as hold-to-walk (2026-12-01), became a fixed bottom-right
   touchpad (Slice 1, Johnny 2026-12-09), and is now the floating
   one-finger stick (Johnny 2026-12-10 19:24) — the fixed pad is
   retired; a mouse drives the stick the same way; WASD/arrows
   stay as the desktop secondary path. */
const padVec = { x: 0, y: 0 };   /* the walk velocity the stick feeds (stepWalk's input) */
/* THE FLOATING STICK (one-finger navigation, Johnny 2026-12-10
   19:24): no fixed pad to find or hold — the stick's base is
   wherever the thumb lands in the floor area (wireCanvas makes
   the call), drawn there in the room's glass language while the
   touch lasts: a ring for the base, a nub that follows the drag
   at a reduced throw so the hand sees its own input. Release
   stops the walk. The vector math is the retired pad's own:
   dead zone first (a resting thumb is not an input), then the
   leftover travel renormalised — push further, walk faster. */
let stickEl = document.getElementById('gr-stick');
if (!stickEl) {
  const st = document.createElement('style');
  st.textContent = '#gr-stick { position:absolute; z-index:29; width:112px; height:112px; margin:-56px 0 0 -56px;'
    + ' border-radius:50%; border:1px solid rgba(255,255,255,.22); background:rgba(20,16,10,.38);'
    + ' backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px); pointer-events:none;'
    + ' opacity:0; transition:opacity .18s ease; }'
    + ' #gr-stick.on { opacity:1; background:rgba(47,111,208,.38); }'
    + ' #gr-stick .nub { position:absolute; left:50%; top:50%; width:36px; height:36px; margin:-18px 0 0 -18px;'
    + ' border-radius:50%; background:rgba(255,255,255,.20); border:1px solid rgba(255,255,255,.35); pointer-events:none; }'
    + ' #gr-movehint { position:absolute; left:50%; transform:translateX(-50%); z-index:29;'
    + ' bottom:calc(20px + env(safe-area-inset-bottom)); padding:7px 14px; border-radius:999px;'
    + ' border:1px solid rgba(255,255,255,.18); background:rgba(20,16,10,.42); color:rgba(255,255,255,.85);'
    + ' backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px); pointer-events:none;'
    + ' font:400 12px -apple-system,"SF Pro Text",sans-serif; letter-spacing:.02em; white-space:nowrap;'
    + ' opacity:0; transition:opacity .4s ease; }'
    + ' #gr-movehint.on { opacity:1; }';
  document.head.appendChild(st);
  stickEl = document.createElement('div');
  stickEl.id = 'gr-stick';
  stickEl.innerHTML = '<div class="nub"></div>';
  (document.getElementById('gr-room') || document.body).appendChild(stickEl);
}
const stickNub = stickEl.querySelector('.nub');
/* the one-line teacher, in place of the retired pad's caption:
   shown on arrival until the visitor's first real walk input,
   then never again this visit */
let moveHintEl = document.getElementById('gr-movehint');
if (!moveHintEl) {
  moveHintEl = document.createElement('div');
  moveHintEl.id = 'gr-movehint';
  moveHintEl.textContent = 'Left thumb walks · right thumb looks';
  (document.getElementById('gr-room') || document.body).appendChild(moveHintEl);
}
function stickShow(x, y) {
  const host = document.getElementById('gr-room');
  if (!host) return;
  const rc = host.getBoundingClientRect();
  stickEl.style.left = (x - rc.left) + 'px';
  stickEl.style.top = (y - rc.top) + 'px';
  stickEl.classList.add('on');
  walkHeld = true;
}
function stickSet(dx, dy) {
  const R = 46, DEAD = 5;
  const len = Math.hypot(dx, dy);
  if (len <= DEAD) { padVec.x = 0; padVec.y = 0; }
  else {
    const mag = Math.min(1, (len - DEAD) / (R - DEAD));
    padVec.x = dx / len * mag;
    padVec.y = dy / len * mag;
    if (!hasWalked) { hasWalked = true; moveHintTick(); }
  }
  const nx = Math.max(-R, Math.min(R, dx)) * 0.55, ny = Math.max(-R, Math.min(R, dy)) * 0.55;
  if (stickNub) stickNub.style.transform = 'translate(' + nx.toFixed(1) + 'px,' + ny.toFixed(1) + 'px)';
}
function stickEnd() {
  padVec.x = 0; padVec.y = 0;
  walkHeld = false;
  stickEl.classList.remove('on');
  if (stickNub) stickNub.style.transform = '';
}
addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  walkKeys[e.key.toLowerCase()] = true;
});
addEventListener('keyup', e => { walkKeys[e.key.toLowerCase()] = false; });

/* ---------------- DOM wiring (once; games.html owns the elements) ---------------- */
if (!window.__roomWired) {
  window.__roomWired = true;
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
  on('gr-leave', 'click', () => { if (window.__roomHost) window.__roomHost.leave(); });
  on('gr-pill', 'click', () => { if (centred) approach(centred); });
  on('gr-swap', 'click', () => swap());
  on('gr-back', 'click', () => {
    if (view.state === 'station' || atStation) exitStation();
    else if (centred) uncentre();
  });
}

/* ---------------- main loop ---------------- */
let lastT = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0, screenAcc = 0;
function tick(now) {
  requestAnimationFrame(tick);
  if (disposed) return;
  const dt = Math.min(50, now - lastT);
  lastT = now;
  if (!hostActive && !params.has('harness')) return;
  stepGlide(dt);
  stepFlight(dt);
  stepSwap(dt);
  stepWalk(dt);
  if (scopeApi) scopeApi.update(now / 1000);   /* the objective's idle gleam */
  /* fov follows the mode when no glide is carrying it (flights, and
     any mode change that didn't come with a glide) */
  if (!view.glide) {
    const fg = vfovFor(fovMode);
    if (Math.abs(camera.fov - fg) > 0.01) {
      camera.fov += (fg - camera.fov) * Math.min(1, dt / 140);
      camera.updateProjectionMatrix();
    }
  }
  /* idle life: Disc hover bob, ring pulse, fire flicker, screens */
  const tt = now / 1000;
  /* the away hold: the departed craft keeps flying — a slow climb
     on its own line of travel, the camera riding the flight's
     final offset — for as long as this instance lives under the
     host's dissolve (capped: the host resolves or times out long
     before the cap) */
  if (awayPose && view.state === 'open' && awayPose.group) {
    const ap = awayPose;
    ap.driftMs += dt;
    if (ap.driftMs < 9000) {
      ap.group.position.addScaledVector(ap.lead, dt / 1000 * 0.55);
      ap.group.position.y += dt / 1000 * 0.30;
    }
    view.focus.copy(ap.group.position).addScaledVector(ap.lead, 0.55).add(_awayUp);
    view.pos.copy(ap.group.position).add(ap.chaseOff);
    if (ringMat && !applyWarm._universe) ringMat.opacity = 0.62 + 0.18 * Math.sin(tt * 1.7);
  }
  if (discGroup && !flight && parkedCraft === 'disc' && !awayPose) {
    /* the hover, restored to the first build's measure (room.js,
       eb5c45eb): a slow 5 cm float on an ~8.7 s breath, with the
       ground shadow breathing against it — the craft sinks, the
       shadow deepens; the craft rises, the shadow thins. The
       modelled-room rewrite shrank the float to 1.8 cm and froze
       the shadow, and the parked craft read as sitting, not
       hovering (Johnny, 2026-12-10 17:45: "hovering so nicely
       on the porch"). */
    const bob = REDUCED || STILL ? 0 : Math.sin(tt * 0.72) * 0.05;
    discGroup.position.y = (A.AnchorDisc ? A.AnchorDisc.y : 0) + bob + hintWarm.universe * 0.05;
    if (discShadow) discShadow.material.opacity = THREE.MathUtils.clamp(0.96 - bob * 0.8, 0.88, 1);
    if (ringMat && !applyWarm._universe) ringMat.opacity = 0.62 + 0.18 * Math.sin(tt * 1.7);
  }
  if (fireLight && A.FireAnchor) {
    fireLight.intensity = 11 + Math.sin(tt * 11) * 1.6 + Math.sin(tt * 23 + 1.7) * 1.2 + Math.sin(tt * 5.3) * 0.9;
  }
  for (const fm of flameMats) fm.uniforms.uTime.value = tt;
  screenAcc += dt;
  if (screenAcc > 90 && !STILL) {
    screenAcc = 0;
    drawLR(tt); drawFQ(tt); drawTH(tt); drawFIN(tt); drawBTC(tt);
  }
  applyLook();
  stepHints(now);
  renderer.render(scene, camera);
  window.__roomStats.frames++;
  fpsAcc += dt; fpsN++; fpsT += dt;
  if (fpsT > 1000) { window.__roomStats.fps = Math.round(1000 / (fpsAcc / fpsN)); fpsAcc = 0; fpsN = 0; fpsT = 0; }
  if (!roomReadyFired && A.AnchorDisc) {
    roomReadyFired = true;
    signalReady();
    /* harness params for the gates */
    if (params.get('craft') === 'starman') setParked('starman');
    if (params.has('look')) look.x = parseFloat(params.get('look')) || 0;
    if (params.has('pitch')) look.pitch = parseFloat(params.get('pitch')) || 0;
    clampLook();
    const c = params.get('centre');
    if (c && STATIONS[c]) { centred = c; view.pos.copy(stCamPos(c)); view.focus.copy(stFocus(c)); refreshChrome(); }
    const f = params.get('flight');
    if (f && STATIONS[f]) { centred = f; startFlight(f); }
  }
}
requestAnimationFrame(tick);

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  fitFov();
});

/* ---------------- host contract ---------------- */
window.__room = {
  state: () => ({
    view: view.state, centred, atStation, parkedCraft, walking: walkHeld,
    lookX: look.x, lookPitch: look.pitch, hint: hintShownFor,
    fov: Math.round(camera.fov * 10) / 10, fovMode,
    pos: view.pos.toArray(), focus: view.focus.toArray(),
  }),
  setView(name) {
    if (name === 'home') { hostReset(); return; }
    if (STATIONS[name]) {
      centred = name;
      view.pos.copy(stCamPos(name));
      view.focus.copy(stFocus(name));
      view.state = 'room';
      fovMode = 'station';
      fitFov();
      refreshChrome();
    }
  },
  centre, approach, back: () => { if (atStation) exitStation(); else if (centred) uncentre(); },
  setHostActive(b) { hostActive = !!b; if (b) lastT = performance.now(); },
  refit: fitFov,
  onNextFrame(cb) { requestAnimationFrame(() => requestAnimationFrame(cb)); },
  hostReturn, hostReset,
  /* the flown homecoming's room half (Slice 2, 2026-12-10): the
     reverse flight, started directly — resumeAtStation clears
     atStation, which is why hostReturn alone never flew it. The
     flight poses the craft at its far point and lands it on the
     porch, ending standing at the station. */
  flyHome(id) {
    if (id !== 'universe' && id !== 'thumbdrive') return false;
    atStation = id;
    centred = id;
    /* the reverse flight's camera eases back to wherever it sits
       when the flight starts (its camFrom): on the frame-return
       path that is the departure's end, high over the valley, so
       the camera would sail back out to the sky before the
       landing glide — a yo-yo, not a homecoming. Seat the camera
       at the station first (the flight's first frame poses it at
       the far chase point either way, so nothing snaps) and the
       flight home ends with the camera already home. */
    view.pos.copy(stCamPos(id));
    view.focus.copy(stFocus(id));
    startFlightBack();
    return view.state === 'flightback';
  },
  resumeAtStation(id) {
    atStation = null;
    if (STATIONS[id]) {
      centred = id;
      view.pos.copy(stCamPos(id));
      view.focus.copy(stFocus(id));
      view.state = 'room';
      fovMode = 'station';
      fitFov();
      refreshChrome();
    }
  },
  disposeForGame() {
    disposed = true;
    try {
      renderer.dispose();
      renderer.forceContextLoss();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    } catch (e) { /* already gone */ }
  },
  /* Slice 0 (2026-12-09) — the prompt return. disposeForGame kills
     only the CONTEXT: the scene, its geometries and its decoded
     texture images stay in this instance's memory (they always did —
     a disposed instance was orphaned, never unloaded). So the way
     back needs no module re-import, no GLB re-parse and no texture
     re-decode: a fresh renderer on the canvas the host seated, its
     textures re-uploading from the retained CPU-side data on the
     first frames. The room is back in well under a second where the full
     rebuild took many seconds of white on Johnny's phone — the long
     white hang he read, correctly, as a broken exit. The host keeps
     the rebuild as the fallback if this returns false. */
  reviveForReturn() {
    if (!disposed) return true;
    const c = document.getElementById('gr-canvas');
    if (!c) return false;
    try {
      canvas = c;
      wireCanvas(c);
      renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(innerWidth, innerHeight);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      disposed = false;
      lastT = performance.now();
      /* the rebuild this replaces always booted with the craft
         parked; the retained instance still holds the departure's
         final pose — flown out past the valley, turned, its shadow
         faded to nothing — so the returned room stood at an empty
         stand (the state checks passed; the filmstrip caught it).
         Restore the parked scene the station view expects. */
      flight = null;
      awayPose = null;
      if (discGroup && A.AnchorDisc) { discGroup.position.copy(A.AnchorDisc); discGroup.rotation.set(0, 0, 0); }
      if (starGroup) { starGroup.position.copy(STAR_SEAT); starGroup.rotation.set(0, 0, 0); }
      if (kartGroup && A.AnchorKart) { kartGroup.position.copy(A.AnchorKart); kartGroup.rotation.set(0, 0, 0); }
      for (const s of [discShadow, starShadow, kartShadow]) if (s) s.material.opacity = 1;
      setParked(parkedCraft);
      if (fadeEl) fadeEl.style.opacity = '0';
      return true;
    } catch (e) { return false; }
  },
  _backTap: () => { if (atStation) exitStation(); else if (centred) uncentre(); },
  _pillTap: () => { if (centred) approach(centred); },
  _swapTap: () => swap(),
  tapAudit: id => stationRect(id),
  swap,
  look: (x, p) => { look.x = x; look.pitch = p; clampLook(); },
  spin: (dyaw, dpitch) => { look.x += dyaw; look.pitch += dpitch; clampLook(); },
  project: id => stationRect(id),
};
if (!window.__roomHost) hostActive = true;   /* standalone harness */
refreshChrome();
