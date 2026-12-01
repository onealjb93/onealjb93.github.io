/* The Finance Room — Stage 1 (built 2026-12-01, on the approved plan).
   The far side of the great-room desk's Finance monitor: a calm, sunlit
   room in the same house, where the Finance page's seven sections stand
   as stations around the walls. The chart station is the room's hearth —
   the real chart, presented by the host in the seamless frame (the
   page's own chart, code and data, at full depth); the other six are
   doors in the same frame to their flat sections. Placement is DATA:
   the STATIONS table below is the only place a station's wall, spot and
   stand point live — re-arranging the room is editing this table.
   Movement is the house's settled model: drag to look, press and hold
   to walk where you face, release stops; WASD on desktop; select from
   anywhere (the station bar, or tap a panel) and the room walks you
   there. Never trapped: the desk is one tap back out through the entry
   screen, the chrome Back, or Escape; Leave goes to the flat page. */
import * as THREE from 'three';

const params = new URLSearchParams(location.search);
const STILL = params.has('still');
const REDUCED = params.has('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const LIGHT = document.documentElement.classList.contains('light-mode');
const t0 = performance.now();
window.__finRoomStats = { loadMs: null, fps: 0, frames: 0, errors: [] };
window.addEventListener('error', e => window.__finRoomStats.errors.push(String(e.message || e.error)));

const bridge = window.__finBridge || null;

/* ---------------- THE STATIONS TABLE (placement is data, D8) ----------------
   wall: 'main' (north, z=-4.5) · 'left' (x=-6) · 'right' (x=+6) ·
   'entry' (south, z=+4.5). along = the panel centre's coordinate on its
   wall (x for main/entry, z for left/right). stand = how far off the
   wall the visitor stands. frame = the finance.html section the door
   opens (the page's own data-section id). */
const STATIONS = [
  { id: 'chart',       name: 'Chart',              wall: 'main',  along: 0,    stand: 1.6, frame: 'chart',
    fact: 'The live chart — futures band, marks, slider and key' },
  { id: 'backtest',    name: 'Backtest',           wall: 'left',  along: -2.2, stand: 1.4, frame: 'backtest',
    fact: 'The basket first; the detailed backtest one tap deeper' },
  { id: 'committee',   name: 'Investor Committee', wall: 'left',  along: 1.6,  stand: 1.4, frame: 'committee',
    fact: 'The investor roster and holdings, read live' },
  { id: 'stock-review', name: 'Stock Review',      wall: 'right', along: -2.2, stand: 1.4, frame: 'stockreview',
    fact: "Johnny's Stock Checklist and the Stock Review" },
  { id: 'politicians', name: "Politicians' Trades", wall: 'right', along: 1.6, stand: 1.4, frame: 'politicians',
    fact: 'Member trades, from the filings themselves' },
  { id: 'toolkit',     name: 'Finance Toolkit',    wall: 'entry', along: -3.2, stand: 1.4, frame: 'resources',
    fact: 'Good resources and tools, gathered in one place' },
  { id: 'glossary',    name: 'Glossary',           wall: 'entry', along: 4.9,  stand: 1.35, frame: 'legend',
    fact: 'Every term in plain words, the official term beside it' },
];
const ST_BY_ID = {};
for (const s of STATIONS) ST_BY_ID[s.id] = s;
/* the way back: the screen you came through, on the entry wall */
const EXIT = { id: 'deskexit', name: 'The desk', wall: 'entry', along: 0.9, stand: 1.35 };

const ROOM = { w: 12, d: 9, h: 3.4, mainZ: -4.5, entryZ: 4.5, leftX: -6, rightX: 6 };
function panelPos(s) {
  switch (s.wall) {
    case 'main':  return { x: s.along, z: ROOM.mainZ, ry: 0 };
    case 'entry': return { x: s.along, z: ROOM.entryZ, ry: Math.PI };
    case 'left':  return { x: ROOM.leftX, z: s.along, ry: Math.PI / 2 };
    case 'right': return { x: ROOM.rightX, z: s.along, ry: -Math.PI / 2 };
  }
}
function standPoint(s) {
  const p = panelPos(s);
  switch (s.wall) {
    case 'main':  return { x: p.x, z: p.z + s.stand, yaw: 0 };
    case 'entry': return { x: p.x, z: p.z - s.stand, yaw: Math.PI };
    case 'left':  return { x: p.x + s.stand, z: p.z, yaw: Math.PI / 2 };
    case 'right': return { x: p.x - s.stand, z: p.z, yaw: -Math.PI / 2 };
  }
}

/* ---------------- palette (the signature, in the room) ---------------- */
const PAL = LIGHT ? {
  wall: 0xf1e8d5, wallTrim: 0x8a6844, stone: 0xb8a888, floor: 0xa8825c, ceil: 0xf7f1e3, rug: 0x74504a,
  frame: 0x6e5233, card: '#fffdf7', ink: '#2a2118', inkSoft: 'rgba(42,33,24,0.66)',
  screenBg: '#fbf7ec', grid: 'rgba(42,33,24,0.10)', line: '#2f6fd0', ma: '#d9a441',
  sky: ['#b9d2e4', '#f3e9d2'], ridge: ['#8fa88f', '#5f7a5e'], sun: '#fff3cf',
  hemiSky: 0xeaf2f8, hemiGnd: 0x8a6f4d, hemiInt: 0.95, sunInt: 1.35, amb: 0.0,
} : {
  wall: 0x33291d, wallTrim: 0x5a4632, stone: 0x4a3b2a, floor: 0x5f4930, ceil: 0x2a211a, rug: 0x4a322c,
  frame: 0x3a2c1e, card: '#221a13', ink: '#f3ead8', inkSoft: 'rgba(243,234,216,0.62)',
  screenBg: '#10141b', grid: 'rgba(243,234,216,0.10)', line: '#7cc4ff', ma: '#d9a441',
  sky: ['#0d1524', '#2a2118'], ridge: ['#131a16', '#090d0a'], sun: '#e8e4d8',
  hemiSky: 0x6b5636, hemiGnd: 0x3a2a1a, hemiInt: 1.05, sunInt: 0.55, amb: 0.0,
};

/* ---------------- renderer / scene ---------------- */
const canvas = document.getElementById('gr-fin-canvas');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  if (bridge && bridge.failed) bridge.failed('webgl');
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = LIGHT ? 1.1 : 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(LIGHT ? 0xe9e2d0 : 0x1c1610);
const PHOTO_HFOV = 2 * Math.atan(18 / 13.9);
function vfov() {
  const a = innerWidth / innerHeight;
  return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(PHOTO_HFOV / 2) / a));
}
const camera = new THREE.PerspectiveCamera(vfov(), innerWidth / innerHeight, 0.05, 120);
function fitFov() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = vfov();
  camera.updateProjectionMatrix();
}
fitFov();

scene.add(new THREE.HemisphereLight(PAL.hemiSky, PAL.hemiGnd, PAL.hemiInt));
/* bounce fill: a real room's light bounces — downward faces (beam
   undersides, the ceiling) must never fall to black */
scene.add(new THREE.AmbientLight(0xffe2b8, LIGHT ? 0.35 : 0.18));
const sun = new THREE.DirectionalLight(0xffe3b8, PAL.sunInt);
sun.position.set(10, 7, 2);
scene.add(sun);
if (!LIGHT) {
  const glow = new THREE.PointLight(0xffc98a, 22, 10, 1.9);
  glow.position.set(0, 2.4, -3.4);
  scene.add(glow);
  const lamp = new THREE.PointLight(0xff9d4d, 9, 5, 1.8);
  lamp.position.set(4.9, 1.5, 3.6);
  scene.add(lamp);
}

/* ---------------- canvas texture helpers ---------------- */
function makeTex(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { c, g: c.getContext('2d'), tex };
}
function wrapText(g, text, x, y, maxW, lh, maxLines) {
  const words = text.split(' ');
  let line = '', n = 0;
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > maxW && line) {
      g.fillText(line, x, y + n * lh); n++; line = w;
      if (n >= maxLines) return;
    } else line = t;
  }
  if (line && n < maxLines) g.fillText(line, x, y + n * lh);
}

/* ---------------- the room shell ---------------- */
const matWall = new THREE.MeshStandardMaterial({ color: PAL.wall, roughness: 0.94 });
const matStone = new THREE.MeshStandardMaterial({ color: PAL.stone, roughness: 0.9 });
const matTimber = new THREE.MeshStandardMaterial({ color: PAL.wallTrim, roughness: 0.68 });
const matFrame = new THREE.MeshStandardMaterial({ color: PAL.frame, roughness: 0.6 });
function box(w, h, d, mat, x, y, z, ry) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (ry) m.rotation.y = ry;
  scene.add(m);
  return m;
}
function plane(w, h, mat, x, y, z, ry) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  if (ry) m.rotation.y = ry;
  scene.add(m);
  return m;
}
{
  /* floor + ceiling + beams */
  const floor = plane(ROOM.w, ROOM.d, new THREE.MeshStandardMaterial({ color: PAL.floor, roughness: 0.8 }), 0, 0, 0, 0);
  floor.rotation.x = -Math.PI / 2;
  const ceil = plane(ROOM.w, ROOM.d, new THREE.MeshStandardMaterial({ color: PAL.ceil, roughness: 0.95 }), 0, ROOM.h, 0, 0);
  ceil.rotation.x = Math.PI / 2;
  for (const bx of [-3, 3]) box(0.18, 0.22, ROOM.d, matTimber, bx, ROOM.h - 0.11, 0, 0);
  /* a woven rug grounds the middle of the room (the great room's
     own register) and breaks the floor's flat field */
  const rug = plane(7.4, 5.2, new THREE.MeshStandardMaterial({ color: PAL.rug, roughness: 1 }), 0, 0.006, 0.2, 0);
  rug.rotation.x = -Math.PI / 2;
  /* main wall (north): stone band below, plaster above */
  plane(ROOM.w, 1.1, matStone, 0, 0.55, ROOM.mainZ, 0);
  plane(ROOM.w, ROOM.h - 1.1, matWall, 0, 1.1 + (ROOM.h - 1.1) / 2, ROOM.mainZ, 0);
  /* left wall */
  plane(ROOM.d, ROOM.h, matWall, ROOM.leftX, ROOM.h / 2, 0, Math.PI / 2);
  plane(ROOM.d, 0.5, matStone, ROOM.leftX, 0.25, 0, Math.PI / 2);
  /* entry wall (south) */
  plane(ROOM.w, ROOM.h, matWall, 0, ROOM.h / 2, ROOM.entryZ, Math.PI);
  plane(ROOM.w, 0.5, matStone, 0, 0.25, ROOM.entryZ, Math.PI);
  /* right wall (east) in segments around the glass band (z −1.1..0.5, y 1.25..3.0) */
  plane(3.4, ROOM.h, matWall, ROOM.rightX, ROOM.h / 2, -2.8, -Math.PI / 2);
  plane(4.0, ROOM.h, matWall, ROOM.rightX, ROOM.h / 2, 2.5, -Math.PI / 2);
  plane(1.6, 1.25, matWall, ROOM.rightX, 0.625, -0.3, -Math.PI / 2);
  plane(1.6, 0.4, matWall, ROOM.rightX, 3.2, -0.3, -Math.PI / 2);
  plane(4.0, 0.5, matStone, ROOM.rightX, 0.25, 2.5, -Math.PI / 2);
  /* the glass + the valley beyond it */
  const vista = makeTex(512, 256);
  {
    const { g, c } = vista;
    const grad = g.createLinearGradient(0, 0, 0, c.height);
    grad.addColorStop(0, PAL.sky[0]); grad.addColorStop(1, PAL.sky[1]);
    g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = PAL.sun;
    g.beginPath(); g.arc(LIGHT ? 400 : 420, LIGHT ? 52 : 44, LIGHT ? 26 : 15, 0, 6.3); g.fill();
    for (const [col, base, amp] of [[PAL.ridge[0], 150, 26], [PAL.ridge[1], 196, 20]]) {
      g.fillStyle = col;
      g.beginPath(); g.moveTo(0, c.height);
      for (let x = 0; x <= c.width; x += 16) g.lineTo(x, base + Math.sin(x * 0.011 + base) * amp + Math.sin(x * 0.031) * amp * 0.4);
      g.lineTo(c.width, c.height); g.closePath(); g.fill();
    }
    vista.tex.needsUpdate = true;
    /* REPAIR 2026-12-01: the painted ridges were a generic range.
       Johnny's valley — his own house photograph, the same framed
       region the great room's east vista wears (peaks, pines, the
       river's distant reach) — replaces them once it loads; the
       painting stays underneath as the never-blank fallback. */
    const vimg = new Image();
    vimg.onload = () => {
      g.drawImage(vimg, vimg.width * 0.022, vimg.height * 0.42,
        vimg.width * 0.544, vimg.height * 0.58, 0, 0, c.width, c.height);
      vista.tex.needsUpdate = true;
    };
    vimg.src = new URL('./valley-vista.jpg', import.meta.url).href;
  }
  plane(1.6, 1.75, new THREE.MeshBasicMaterial({ map: vista.tex, fog: false }), 6.55, 2.12, -0.3, -Math.PI / 2);
  const glass = plane(1.6, 1.75, new THREE.MeshStandardMaterial({
    color: 0xbfd2da, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false,
  }), ROOM.rightX - 0.01, 2.12, -0.3, -Math.PI / 2);
  glass.renderOrder = 3;
  box(0.08, 1.83, 0.08, matFrame, ROOM.rightX - 0.02, 2.12, -1.14, 0);
  box(0.08, 1.83, 0.08, matFrame, ROOM.rightX - 0.02, 2.12, 0.54, 0);
  box(0.08, 0.08, 1.76, matFrame, ROOM.rightX - 0.02, 3.02, -0.3, 0);
  box(0.08, 0.08, 1.76, matFrame, ROOM.rightX - 0.02, 1.22, -0.3, 0);
}

/* ---------------- the chart screen (the hearth) ---------------- */
const chartScr = makeTex(1024, 320);
function drawChart(tt) {
  const { g, c } = chartScr;
  g.fillStyle = PAL.screenBg; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = PAL.grid; g.lineWidth = 1;
  for (let x = 60; x < c.width; x += 64) { g.beginPath(); g.moveTo(x, 14); g.lineTo(x, c.height - 44); g.stroke(); }
  for (let y = 30; y < c.height - 40; y += 42) { g.beginPath(); g.moveTo(14, y); g.lineTo(c.width - 14, y); g.stroke(); }
  const px = u => 26 + u * (c.width - 52);
  const py = u => 218 - 96 * (0.5 + 0.30 * Math.sin(u * 4.4 + 0.7) + 0.17 * Math.sin(u * 10.6)) - u * 34;
  const my = u => 218 - 96 * (0.44 + 0.26 * Math.sin(u * 4.4 - 0.5) + 0.13 * Math.sin(u * 9.4)) - u * 30;
  g.strokeStyle = PAL.ma; g.lineWidth = 2.5;
  g.beginPath();
  for (let i = 0; i <= 90; i++) { const u = i / 90; i ? g.lineTo(px(u), my(u)) : g.moveTo(px(u), my(u)); }
  g.stroke();
  g.strokeStyle = PAL.line; g.lineWidth = 4; g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i <= 90; i++) { const u = i / 90; i ? g.lineTo(px(u), py(u)) : g.moveTo(px(u), py(u)); }
  g.stroke();
  for (const u of [0.14, 0.38, 0.55, 0.74, 0.9]) {
    g.fillStyle = (u === 0.55 || u === 0.9) ? '#d64541' : '#2e9e5b';
    g.beginPath(); g.arc(px(u), py(u), 7, 0, 6.3); g.fill();
    g.fillStyle = PAL.screenBg; g.beginPath(); g.arc(px(u), py(u), 3, 0, 6.3); g.fill();
  }
  for (let i = 0; i < 36; i++) {
    const u = i / 35, h = 8 + 20 * Math.abs(Math.sin(u * 21.0));
    g.fillStyle = 'rgba(128,128,128,0.4)';
    g.fillRect(px(u) - 5, c.height - 40 - h, 10, h);
  }
  const cx = px((tt * 0.045) % 1);
  g.strokeStyle = LIGHT ? 'rgba(42,33,24,0.35)' : 'rgba(243,234,216,0.35)';
  g.beginPath(); g.moveTo(cx, 16); g.lineTo(cx, c.height - 44); g.stroke();
  chartScr.tex.needsUpdate = true;
}
drawChart(0);
{
  box(7.7, 2.56, 0.12, matFrame, 0, 1.78, ROOM.mainZ + 0.05, 0);
  const scr = plane(7.38, 2.3, new THREE.MeshBasicMaterial({ map: chartScr.tex }), 0, 1.78, ROOM.mainZ + 0.12, 0);
  scr.name = 'FinChartScreen';
}

/* ---------------- door panels (built from the table) ---------------- */
const panelGroups = {};
function labelTexture(s) {
  const t = makeTex(512, 352);
  const { g, c } = t;
  g.fillStyle = PAL.card; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = LIGHT ? 'rgba(42,33,24,0.16)' : 'rgba(243,234,216,0.16)';
  g.lineWidth = 3; g.strokeRect(10, 10, c.width - 20, c.height - 20);
  g.fillStyle = PAL.ink;
  g.font = '600 47px Georgia, "Times New Roman", serif';
  g.textAlign = 'center';
  wrapText(g, s.name, c.width / 2, 108, c.width - 90, 52, 2);
  g.fillStyle = PAL.line;
  g.fillRect(c.width / 2 - 30, 196, 60, 3);
  g.fillStyle = PAL.inkSoft;
  g.font = '27px -apple-system, "SF Pro Text", sans-serif';
  wrapText(g, s.fact, c.width / 2, 248, c.width - 96, 36, 3);
  g.textAlign = 'left';
  t.tex.needsUpdate = true;
  return t.tex;
}
for (const s of STATIONS) {
  if (s.id === 'chart') continue;
  const p = panelPos(s);
  const grp = new THREE.Group();
  grp.position.set(p.x, 1.62, p.z);
  grp.rotation.y = p.ry;
  scene.add(grp);
  const fr = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.46, 0.09), matFrame);
  fr.position.z = 0.03;
  grp.add(fr);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.3),
    new THREE.MeshBasicMaterial({ map: labelTexture(s) }));
  face.position.z = 0.085;
  face.name = 'FinPanel-' + s.id;
  grp.add(face);
  panelGroups[s.id] = grp;
}
/* the entry screen — the way back to the desk */
const exitScr = makeTex(512, 336);
{
  const { g, c } = exitScr;
  const grad = g.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, LIGHT ? '#fdfaf1' : '#241c15');
  grad.addColorStop(1, LIGHT ? '#efe6cf' : '#171310');
  g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = PAL.ink; g.font = '600 44px Georgia, serif'; g.textAlign = 'center';
  g.fillText('The desk', c.width / 2, 92);
  g.fillStyle = PAL.inkSoft; g.font = '26px -apple-system, sans-serif';
  g.fillText('Back to the great room', c.width / 2, 134);
  g.strokeStyle = PAL.inkSoft; g.lineWidth = 4;
  for (const mx of [156, 256, 356]) {
    g.strokeRect(mx - 62, 176, 124, 78);
  }
  g.fillStyle = '#2f6fd0'; g.fillRect(156 - 56, 182, 112, 66);
  g.fillStyle = '#f7931a'; g.fillRect(256 - 56, 182, 112, 66);
  g.fillStyle = LIGHT ? 'rgba(42,33,24,0.25)' : 'rgba(243,234,216,0.25)';
  g.fillRect(356 - 56, 182, 112, 66);
  g.textAlign = 'left';
  exitScr.tex.needsUpdate = true;
}
{
  const p = panelPos(EXIT);
  const grp = new THREE.Group();
  grp.position.set(p.x, 1.6, p.z);
  grp.rotation.y = p.ry;
  scene.add(grp);
  const fr = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.24, 0.09), matFrame);
  fr.position.z = 0.03;
  grp.add(fr);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.08),
    new THREE.MeshBasicMaterial({ map: exitScr.tex }));
  face.position.z = 0.085;
  face.name = 'FinPanel-deskexit';
  grp.add(face);
  panelGroups.deskexit = grp;
}
/* the glossary reading corner: shelf, books, chair, side table */
{
  const shelf = box(1.35, 0.045, 0.3, matTimber, 4.9, 1.02, ROOM.entryZ - 0.18, 0);
  shelf.name = 'FinShelf';
  const cloth = [0x7a4a3a, 0x44586e, 0x5d7052, 0x8a6844, 0x6e4453, 0x3f5a5e, 0x97795a, 0x584a6e];
  let bx = 4.32;
  for (let i = 0; i < 13; i++) {
    const h = 0.24 + ((i * 37) % 10) * 0.012, w = 0.045 + ((i * 23) % 4) * 0.008;
    box(w, h, 0.2, new THREE.MeshStandardMaterial({ color: cloth[i % cloth.length], roughness: 0.85 }),
      bx + w / 2, 1.045 + h / 2, ROOM.entryZ - 0.18, 0);
    bx += w + 0.012;
  }
  const fabric = new THREE.MeshStandardMaterial({ color: 0x74584a, roughness: 0.95 });
  box(0.58, 0.09, 0.52, fabric, 4.5, 0.47, 3.42, 0.5);
  const back = box(0.58, 0.62, 0.09, fabric, 4.62, 0.86, 3.62, 0.5);
  back.rotation.x = 0.1;
  box(0.09, 0.2, 0.48, matTimber, 4.28, 0.62, 3.5, 0.5);
  box(0.09, 0.2, 0.48, matTimber, 4.74, 0.62, 3.34, 0.5);
  const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 22), matTimber);
  tbl.position.set(5.25, 0.56, 3.15);
  scene.add(tbl);
  box(0.05, 0.55, 0.05, matTimber, 5.25, 0.28, 3.15, 0);
}

/* ---------------- view, movement, stations ---------------- */
const HOME_POS = { x: 0, z: 3.55, yaw: 0 };
const view = { x: HOME_POS.x, z: HOME_POS.z, yaw: 0, pitch: 0, mode: 'room', glide: null };
let centred = null, hostActive = false;
const easeIO = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function yawTo(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d;
}
function glideTo(x, z, yaw, dur, onDone) {
  if (REDUCED || STILL) {
    view.x = x; view.z = z; view.yaw = yaw; view.glide = null;
    if (onDone) onDone();
    return;
  }
  view.glide = { x0: view.x, z0: view.z, y0: view.yaw, x1: x, z1: z, y1: yawTo(view.yaw, yaw), t: 0, dur: Math.max(80, dur), onDone: onDone || null };
  view.mode = 'glide';
}
function stepGlide(dt) {
  const g = view.glide;
  if (!g) return;
  g.t += dt / g.dur;
  const k = easeIO(Math.min(1, g.t));
  view.x = g.x0 + (g.x1 - g.x0) * k;
  view.z = g.z0 + (g.z1 - g.z0) * k;
  view.yaw = g.y0 + (g.y1 - g.y0) * k;
  if (g.t >= 1) {
    view.glide = null;
    view.mode = centred ? 'station' : 'room';
    if (g.onDone) g.onDone();
  }
}
function clampPos() {
  view.x = Math.max(-5.3, Math.min(5.3, view.x));
  view.z = Math.max(-3.8, Math.min(3.95, view.z));
  /* the reading-corner chair is furniture, not a doorway */
  if (view.x > 4.05 && view.z > 3.02) view.z = 3.02;
}
const _dir = new THREE.Vector3();
function applyCamera() {
  _dir.set(-Math.sin(view.yaw), Math.sin(view.pitch), -Math.cos(view.yaw));
  camera.position.set(view.x, 1.6, view.z);
  camera.lookAt(view.x + _dir.x, 1.6 + _dir.y, view.z + _dir.z);
}

/* ---------------- DOM chrome ---------------- */
const pillEl = document.getElementById('gr-fin-pill');
const pillName = document.getElementById('gr-fin-pill-name');
const pillSub = document.getElementById('gr-fin-pill-sub');
const hintEl = document.getElementById('gr-fin-hint');
const barEl = document.getElementById('gr-fin-stations');
function refreshChrome() {
  const backEl = document.getElementById('gr-fin-back');
  if (backEl) backEl.textContent = centred ? '← Finance Room' : '← The desk';
  const at = centred ? (centred === 'deskexit' ? EXIT : ST_BY_ID[centred]) : null;
  if (pillEl) {
    const show = !!at && view.mode === 'station';
    pillEl.style.display = show ? '' : 'none';
    pillEl.classList.toggle('on', show);
    if (show) {
      pillName.textContent = at.name;
      pillSub.textContent = centred === 'deskexit' ? 'Step back out' : (centred === 'chart' ? 'Step in' : 'Open');
    }
  }
}
if (barEl && !barEl.children.length) {
  for (const s of STATIONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = s.name;
    b.dataset.finStation = s.id;
    b.addEventListener('click', () => selectStation(s.id));
    barEl.appendChild(b);
  }
}
function selectStation(id) {
  const s = id === 'deskexit' ? EXIT : ST_BY_ID[id];
  if (!s) return;
  hideHint();
  centred = id;
  const st = standPoint(s);
  glideTo(st.x, st.z, st.yaw, Math.min(2100, Math.max(500, Math.hypot(st.x - view.x, st.z - view.z) * 620)), () => {
    view.mode = 'station';
    refreshChrome();
  });
  refreshChrome();
}
function enterCentred() {
  if (!centred || view.mode !== 'station') return;
  if (centred === 'deskexit') {
    if (bridge && bridge.exitToDesk) bridge.exitToDesk();
    return;
  }
  if (bridge && bridge.enterStation) bridge.enterStation(centred);
}
function stepBack() {
  if (view.mode === 'station' || centred) {
    centred = null;
    glideTo(HOME_POS.x, HOME_POS.z, HOME_POS.yaw, 800, () => { view.mode = 'room'; refreshChrome(); });
    refreshChrome();
  } else if (bridge && bridge.exitToDesk) {
    bridge.exitToDesk();
  }
}

/* ---------------- hints ---------------- */
const _box3 = new THREE.Box3(), _v3 = new THREE.Vector3();
function groupRect(grp) {
  _box3.makeEmpty();
  _box3.expandByObject(grp);
  if (_box3.isEmpty()) return null;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, used = 0;
  for (const cx of [_box3.min.x, _box3.max.x]) for (const cy of [_box3.min.y, _box3.max.y]) for (const cz of [_box3.min.z, _box3.max.z]) {
    _v3.set(cx, cy, cz).project(camera);
    if (_v3.z > 1) continue;
    used++;
    const sx = (_v3.x * 0.5 + 0.5) * innerWidth, sy = (-_v3.y * 0.5 + 0.5) * innerHeight;
    x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy);
  }
  if (used < 3) return null;
  return { x0: x0 - 14, y0: y0 - 14, x1: x1 + 14, y1: y1 + 14, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
function panelAtPoint(x, y) {
  let best = null, bd = 1e9;
  for (const id of Object.keys(panelGroups)) {
    const r = groupRect(panelGroups[id]);
    if (!r) continue;
    if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) {
      const d = Math.hypot(x - r.cx, y - r.cy);
      if (d < bd) { bd = d; best = id; }
    }
  }
  /* the chart screen is a station too */
  return best;
}
let hintFor = null;
function hideHint() {
  hintFor = null;
  if (hintEl) { hintEl.style.opacity = '0'; hintEl.style.display = 'none'; hintEl.classList.remove('on'); }
}
function stepHints() {
  if (!hintEl) return;
  if (view.mode !== 'room' || view.glide || REDUCED) { if (hintFor) hideHint(); return; }
  const gx = innerWidth / 2, gy = innerHeight * 0.44;
  let best = null, bd = 1e9;
  for (const id of Object.keys(panelGroups)) {
    const r = groupRect(panelGroups[id]);
    if (!r) continue;
    const qx = (r.cx - gx) / (innerWidth * 0.27), qy = (r.cy - gy) / (innerHeight * 0.33);
    if (qx * qx + qy * qy > 1) continue;
    const d = Math.hypot(r.cx - gx, r.cy - gy);
    if (d < bd) { bd = d; best = id; }
  }
  /* the chart screen counts as the chart station for hints */
  if (!best) {
    _v3.set(0, 1.78, ROOM.mainZ).project(camera);
    if (_v3.z < 1) {
      const sx = (_v3.x * 0.5 + 0.5) * innerWidth, sy = (-_v3.y * 0.5 + 0.5) * innerHeight;
      const qx = (sx - gx) / (innerWidth * 0.3), qy = (sy - gy) / (innerHeight * 0.36);
      if (qx * qx + qy * qy <= 1) best = 'chart';
    }
  }
  if (best !== hintFor) {
    hintFor = best;
    if (!best) { hideHint(); return; }
    const s = best === 'deskexit' ? EXIT : ST_BY_ID[best];
    hintEl.textContent = s.name;
    hintEl.style.display = '';
    requestAnimationFrame(() => { if (hintEl) { hintEl.style.opacity = '1'; hintEl.classList.add('on'); } });
  }
  if (best) {
    const r = best === 'chart'
      ? { cx: (_v3.x * 0.5 + 0.5) * innerWidth, y0: (-_v3.y * 0.5 + 0.5) * innerHeight - 130 }
      : groupRect(panelGroups[best]);
    if (r) {
      const hw = hintEl.offsetWidth || 120, hh = hintEl.offsetHeight || 30;
      hintEl.style.left = Math.max(8, Math.min(innerWidth - hw - 8, r.cx - hw / 2)) + 'px';
      hintEl.style.top = Math.max(8, r.y0 - hh - 10) + 'px';
    }
  }
}

/* ---------------- input: drag look · hold to walk · taps · keys ----------------
   REPAIR 2026-12-01 — class sweep with the great room. The old model
   shared one touch between look and walk: a 200 ms timer started
   walking only if the finger drifted <9px the whole time, and any
   later drift ≥9px cancelled walking and became look. A resting
   thumb's natural drift defeats it on a real phone (the Stage-1
   gates drove it with a mouse, where the failure cannot occur — the
   gate lied). The canvas is now single-purpose (drag = look, tap =
   centre) and walking lives on its own hold-to-walk control, so the
   two can never fight; steering while walking = drag with a second
   finger. */
let drag = null, walkHeld = false;
const keys = {};
canvas.addEventListener('pointerdown', e => {
  drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch, moved: 0, t: performance.now() };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
  if (drag.moved >= 9) {
    if (view.mode === 'room' || view.mode === 'station') {
      if (view.mode === 'station') { centred = null; view.mode = 'room'; refreshChrome(); }
      view.yaw = drag.yaw + dx * 0.0030;
      view.pitch = Math.max(-0.45, Math.min(0.5, drag.pitch + dy * 0.0026));
    }
  }
});
function endPointer(e, isTap) {
  if (!drag) return;
  const quick = performance.now() - drag.t < 450 && drag.moved < 9;
  const x = e.clientX, y = e.clientY;
  drag = null;
  if (!quick || !hostActive) return;
  if (view.mode === 'station') { enterCentred(); return; }
  if (view.mode !== 'room') return;
  /* a tap on the chart screen area enters the chart station */
  const hit = panelAtPoint(x, y);
  if (hit) {
    if (hit === centred) enterCentred();
    else selectStation(hit);
    return;
  }
  _v3.set(0, 1.78, ROOM.mainZ).project(camera);
  if (_v3.z < 1) {
    const sx = (_v3.x * 0.5 + 0.5) * innerWidth, sy = (-_v3.y * 0.5 + 0.5) * innerHeight;
    if (Math.abs(x - sx) < innerWidth * 0.36 && Math.abs(y - sy) < innerHeight * 0.3) {
      if (centred === 'chart') enterCentred();
      else selectStation('chart');
    }
  }
}
canvas.addEventListener('pointerup', e => endPointer(e, true));
canvas.addEventListener('pointercancel', () => { drag = null; });
/* the hold-to-walk control — module-created, the great room's chrome
   language, bottom-right ABOVE the station bar so it never covers a
   station; lives inside #gr-fin and hides with it (the seamless
   frame has its own exit). */
let finWalkBtn = document.getElementById('gr-fin-walk');
if (!finWalkBtn) {
  const st = document.createElement('style');
  st.textContent = '#gr-fin-walk { position:absolute; right:14px; bottom:calc(88px + env(safe-area-inset-bottom)); z-index:29;'
    + ' min-width:78px; min-height:56px; padding:8px 14px; border-radius:999px; border:1px solid rgba(255,255,255,.22);'
    + ' background:rgba(20,16,10,.45); color:#fff; backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px);'
    + ' font:600 14px -apple-system,"SF Pro Text",sans-serif; text-align:center; touch-action:none;'
    + ' -webkit-touch-callout:none; -webkit-user-select:none; user-select:none; cursor:pointer; }'
    + ' #gr-fin-walk small { display:block; font-weight:400; font-size:11px; opacity:.75; letter-spacing:.04em; margin-top:1px; }'
    + ' #gr-fin-walk.on { background:rgba(47,111,208,.55); }';
  document.head.appendChild(st);
  finWalkBtn = document.createElement('button');
  finWalkBtn.id = 'gr-fin-walk';
  finWalkBtn.type = 'button';
  finWalkBtn.setAttribute('aria-label', 'Hold to walk');
  finWalkBtn.innerHTML = 'Walk<small>hold</small>';
  (document.getElementById('gr-fin') || document.body).appendChild(finWalkBtn);
}
const finWalkOn = e => { if (e && e.preventDefault) e.preventDefault(); walkHeld = true; finWalkBtn.classList.add('on'); };
const finWalkOff = () => { walkHeld = false; finWalkBtn.classList.remove('on'); };
finWalkBtn.addEventListener('pointerdown', finWalkOn);
finWalkBtn.addEventListener('pointerup', finWalkOff);
finWalkBtn.addEventListener('pointercancel', finWalkOff);
finWalkBtn.addEventListener('lostpointercapture', finWalkOff);
finWalkBtn.addEventListener('touchstart', finWalkOn, { passive: false });
finWalkBtn.addEventListener('touchend', finWalkOff);
finWalkBtn.addEventListener('touchcancel', finWalkOff);
window.addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; });
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
function stepKeys(dt) {
  if (view.mode === 'glide') return;
  let mx = 0, mz = 0;
  const f = (keys['w'] || keys['arrowup'] ? 1 : 0) - (keys['s'] || keys['arrowdown'] ? 1 : 0);
  const r = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
  mz += f; mx += r;
  if (!mx && !mz) return;
  if (view.mode === 'station') { centred = null; view.mode = 'room'; refreshChrome(); }
  const sp = 1.5 * dt / 1000;
  const s = Math.sin(view.yaw), co = Math.cos(view.yaw);
  view.x += (-s * mz + co * mx) * sp;
  view.z += (-co * mz - s * mx) * sp;
  clampPos();
}

/* ---------------- DOM wiring ---------------- */
if (!window.__finRoomWired) {
  window.__finRoomWired = true;
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
  on('gr-fin-pill', 'click', () => enterCentred());
  on('gr-fin-back', 'click', () => stepBack());
  on('gr-fin-leave', 'click', () => {
    const s = centred && centred !== 'deskexit' ? ST_BY_ID[centred] : null;
    if (bridge && bridge.leaveToFinance) bridge.leaveToFinance(s ? s.frame : 'chart');
  });
}

/* ---------------- main loop ---------------- */
let lastT = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0, scrAcc = 0, readySignalled = false;
function signalReady() {
  if (readySignalled) return;
  readySignalled = true;
  window.__finRoomReady = true;
  window.__finRoomStats.loadMs = Math.round(performance.now() - t0);
  if (bridge && bridge.ready) bridge.ready();
}
setTimeout(signalReady, 7000);
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(100, now - lastT);
  lastT = now;
  if (!hostActive && readySignalled && !params.has('harness')) return;
  stepGlide(dt);
  stepKeys(dt);
  if (walkHeld && view.mode !== 'glide') {
    if (view.mode === 'station') { centred = null; view.mode = 'room'; refreshChrome(); }
    const sp = 1.5 * dt / 1000;
    view.x += -Math.sin(view.yaw) * sp;
    view.z += -Math.cos(view.yaw) * sp;
    clampPos();
  }
  scrAcc += dt;
  if (scrAcc > 120 && !STILL) { scrAcc = 0; drawChart(now / 1000); }
  applyCamera();
  stepHints();
  renderer.render(scene, camera);
  window.__finRoomStats.frames++;
  fpsAcc += dt; fpsN++; fpsT += dt;
  if (fpsT > 1000) { window.__finRoomStats.fps = Math.round(1000 / (fpsAcc / fpsN)); fpsAcc = 0; fpsN = 0; fpsT = 0; }
  if (!readySignalled && window.__finRoomStats.frames > 2) signalReady();
}
requestAnimationFrame(tick);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  fitFov();
});

/* suppress the long-press callout on the room surface, as the great room does */
{
  const roomEl = document.getElementById('gr-fin') || canvas;
  const st = document.createElement('style');
  st.textContent = '#gr-fin, #gr-fin * { -webkit-touch-callout: none !important; -webkit-user-select: none !important; user-select: none !important; }';
  document.head.appendChild(st);
  const swallow = e => e.preventDefault();
  roomEl.addEventListener('contextmenu', swallow);
  roomEl.addEventListener('selectstart', swallow);
  roomEl.addEventListener('dragstart', swallow);
}

/* ---------------- host contract ---------------- */
window.__finRoom = {
  state: () => ({
    mode: view.mode, centred, walking: walkHeld,
    pos: [Math.round(view.x * 100) / 100, Math.round(view.z * 100) / 100],
    yaw: Math.round(view.yaw * 100) / 100, pitch: Math.round(view.pitch * 100) / 100,
    stations: STATIONS.map(s => s.id),
  }),
  setHostActive(b) { hostActive = !!b; if (b) lastT = performance.now(); },
  refit: fitFov,
  selectStation,
  enterCentred,
  back: stepBack,
  setView(name) {
    if (name === 'home') {
      centred = null;
      view.x = HOME_POS.x; view.z = HOME_POS.z; view.yaw = HOME_POS.yaw; view.pitch = 0;
      view.glide = null; view.mode = 'room';
      refreshChrome();
      return;
    }
    if (ST_BY_ID[name] || name === 'deskexit') {
      const s = name === 'deskexit' ? EXIT : ST_BY_ID[name];
      const st = standPoint(s);
      centred = name;
      view.x = st.x; view.z = st.z; view.yaw = st.yaw; view.pitch = 0;
      view.glide = null; view.mode = 'station';
      refreshChrome();
    }
  },
  stations: STATIONS,
};
if (!bridge) hostActive = true;   /* standalone harness */
refreshChrome();
