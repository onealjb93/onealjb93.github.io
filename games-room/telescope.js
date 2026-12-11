/* The Porch Telescope — a brass-and-glass astronomical refractor on a
   German equatorial mount, built procedurally for the Games Room porch.
   Prep build 2026-12-10 (Johnny 19:03–19:04 + 20:37): "a really
   nice-looking telescope — hyper-realistic, the same bar as the Disc —
   a real brass-and-glass instrument in the same light [as the Healthy
   Living hero photograph], never a clunky game prop."

   SELF-CONTAINED: imports only 'three' (the page importmap resolves
   it, exactly as games-room/craft.js does). No room imports, no host
   globals. The factory takes the renderer only because the PMREM
   environment bake reads it — the same pattern as makeCraft().

   ================================================================
   HANDOFF — FOR THE INTEGRATION LANE (Disc/room lane, bd157d91)
   ================================================================
   MODULE    telescope.js (this file). Factory:
               import { makePorchTelescope } from '<path>/telescope.js';
               const scope = makePorchTelescope(renderer);
             Add `scope` to the room scene. Nothing else to wire.

   MOUNT POINT / FRAME
             The group's origin is the FLOOR CONTACT CENTRE — the
             point at the middle of the tripod's footprint, on the
             floor. +Y is up. All dimensions are metres, true scale.
             Seat it with group.position.set(x, DECK_Y, z) where
             DECK_Y is the deck surface at the spot (the room's deck
             blob shadows ride at y ≈ 0.068; measure at the spot).
             The module carries its own soft blob shadow (child named
             'BlobShadow', rides 2 mm above the origin plane), so no
             extra shadow work is needed; every solid mesh also has
             castShadow set if the room ever lights it for real.

   SCALE     Overall height 1.58 m (top of the raised tube), tube
             1.14 m long, Ø 136 mm; tripod footprint Ø 1.10 m;
             eyepiece at ≈ 0.86 m in the rest pose. A full-size
             120 mm-class refractor — it stands beside the Disc
             (Ø ≈ 3.05 m hull) as furniture-scale equipment, not a toy.

   REST POSE Local frame at rotation.y = 0: the tube aims +X and up
             44° (east, over the valley, if the group is unrotated in
             room space); the polar axis tilts up toward +Z at 35.9°
             (Raleigh's latitude — the room's north). Place with
             rotation.y = 0 at the recommended spot and the pose is
             already the display pose.

   HOOKS     group.userData.api = {
               setAim(altDeg, azDeg),  // re-pose the tube on its
                                       // mount; az 0 = local +X,
                                       // positive toward local +Z.
                                       // CW shaft, finder, diagonal
                                       // and anchors follow.
               update(tSeconds),       // the idle gleam: a slow
                                       // breath in the objective's
                                       // reflections. Optional; call
                                       // from the room tick or not
                                       // at all — no motion otherwise.
               eyepiece,               // Object3D at the eyepiece's
                                       // viewing point (world via
                                       // getWorldPosition) — the
                                       // transition camera's target.
               objective,              // Object3D at the objective.
               metrics                 // { height, footprintR,
                                       //   eyepieceRestY }
             }
             PRESS TARGET: raycast the group recursively; exclude the
             child named 'BlobShadow' (userData.noPress === true).
             Everything else — tube, mount, tripod — is the target:
             a generous, forgiving press area, per the room's
             wayfinding bar.
   ================================================================ */

import * as THREE from 'three';

export function makePorchTelescope(renderer) {
  /* ---------- deterministic rand (craft.js house pattern) ---------- */
  function scopeRand(seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  /* ---------- the light of the hero photograph, baked ----------
     A painted equirect: cool alpine sky, the warm late-day sun riding
     high to the east, bright snow glare off the peaks' side, and the
     warm dark terrace below the horizon. PMREM'd once and handed to
     every material, so the brass and glass reflect the valley the
     instrument stands in — the same trick the Disc's builders used. */
  function envTexture() {
    var c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    var g = c.getContext('2d');
    var sky = g.createLinearGradient(0, 0, 0, 300);
    sky.addColorStop(0.0, '#5f83ab');
    sky.addColorStop(0.45, '#9db8d2');
    sky.addColorStop(0.78, '#dfe9f2');
    sky.addColorStop(1.0, '#f4e8d2');
    g.fillStyle = sky; g.fillRect(0, 0, 1024, 300);
    /* snowfield glare band — the bright peaks under the horizon line */
    var snow = g.createLinearGradient(0, 236, 0, 300);
    snow.addColorStop(0, 'rgba(255,252,246,0)');
    snow.addColorStop(0.55, 'rgba(255,252,246,0.85)');
    snow.addColorStop(1, 'rgba(226,220,204,0.25)');
    g.fillStyle = snow; g.fillRect(0, 236, 1024, 64);
    /* valley + terrace below */
    var gnd = g.createLinearGradient(0, 300, 0, 512);
    gnd.addColorStop(0, '#6d5b40');
    gnd.addColorStop(0.25, '#54432e');
    gnd.addColorStop(1, '#241a10');
    g.fillStyle = gnd; g.fillRect(0, 300, 1024, 212);
    /* the sun: room sun rides at (14, 9, -2) — high, east, a breath
       north. u from its azimuth, v from its elevation. */
    var sunDir = new THREE.Vector3(14, 9, -2).normalize();
    var u = (0.5 + Math.atan2(sunDir.z, sunDir.x) / (2 * Math.PI)) * 1024;
    var v = (0.5 - Math.asin(sunDir.y) / Math.PI) * 512;
    var glow = g.createRadialGradient(u, v, 0, u, v, 190);
    glow.addColorStop(0, 'rgba(255,227,184,0.95)');
    glow.addColorStop(0.25, 'rgba(255,214,150,0.45)');
    glow.addColorStop(1, 'rgba(255,214,150,0)');
    g.fillStyle = glow; g.fillRect(0, 0, 1024, 512);
    glow = g.createRadialGradient(u, v, 0, u, v, 42);
    glow.addColorStop(0, 'rgba(255,246,224,1)');
    glow.addColorStop(1, 'rgba(255,246,224,0)');
    g.fillStyle = glow; g.fillRect(0, 0, 1024, 512);
    var tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    var scene = new THREE.Scene();
    var dome = new THREE.Mesh(
      new THREE.SphereGeometry(50, 32, 16),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide }));
    scene.add(dome);
    var pm = new THREE.PMREMGenerator(renderer);
    var env = pm.fromScene(scene, 0.035).texture;
    pm.dispose(); tex.dispose(); dome.geometry.dispose(); dome.material.dispose();
    return env;
  }
  var ENV = envTexture();

  /* ---------- small canvas maps: wear, knurl, ticks ---------- */
  function noiseRough(base, spread, seed) {
    var rnd = scopeRand(seed);
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = 'rgb(' + base + ',' + base + ',' + base + ')'; g.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 5200; i++) {
      var v = base + Math.floor((rnd() - 0.5) * spread);
      g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.55)';
      g.fillRect(rnd() * 256, rnd() * 256, 1.6, 1.6);
    }
    for (var j = 0; j < 90; j++) {           /* faint polishing lines */
      g.strokeStyle = 'rgba(255,255,255,' + (0.02 + rnd() * 0.03) + ')';
      g.beginPath(); var y = rnd() * 256; g.moveTo(0, y); g.lineTo(256, y + (rnd() - 0.5) * 5); g.stroke();
    }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  }
  function knurlBump() {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, 128, 128);
    g.lineWidth = 5;
    for (var i = -128; i < 256; i += 16) {
      g.strokeStyle = '#3a3a3a'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke();
      g.strokeStyle = '#c8c8c8'; g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke();
    }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 1); t.anisotropy = 4;
    return t;
  }
  function tickRing() {
    /* a setting circle's face: fine ticks, longer each fifth — drawn,
       never typed; instruments are read by their marks. */
    var c = document.createElement('canvas'); c.width = 512; c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = '#a87f3e'; g.fillRect(0, 0, 512, 64);
    g.fillStyle = 'rgba(30,20,8,0.9)';
    for (var i = 0; i < 72; i++) {
      var x = i * (512 / 72), h = (i % 6 === 0) ? 34 : (i % 2 === 0 ? 22 : 13);
      g.fillRect(x, 64 - h, 2.2, h);
    }
    var t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  function blobShadowTex() {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d');
    var gr = g.createRadialGradient(128, 128, 8, 128, 128, 128);
    gr.addColorStop(0, 'rgba(8,6,4,0.52)');
    gr.addColorStop(0.55, 'rgba(8,6,4,0.30)');
    gr.addColorStop(0.85, 'rgba(8,6,4,0.08)');
    gr.addColorStop(1, 'rgba(8,6,4,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }

  var brassRough = noiseRough(74, 46, 7301);
  var crinkleBump = noiseRough(128, 120, 4177);
  var knurl = knurlBump();
  var ticks = tickRing();

  /* ---------- materials ---------- */
  var M = {
    brass: new THREE.MeshStandardMaterial({          /* polished brass */
      color: 0xc59a52, metalness: 1.0, roughness: 0.34,
      roughnessMap: brassRough, envMap: ENV, envMapIntensity: 1.15 }),
    brassBright: new THREE.MeshStandardMaterial({    /* rims, cells */
      color: 0xd9b26a, metalness: 1.0, roughness: 0.16,
      envMap: ENV, envMapIntensity: 1.3 }),
    enamel: new THREE.MeshPhysicalMaterial({         /* the black tube */
      color: 0x0b0b0d, metalness: 0.0, roughness: 0.36,
      clearcoat: 0.7, clearcoatRoughness: 0.28,
      envMap: ENV, envMapIntensity: 0.9 }),
    casting: new THREE.MeshStandardMaterial({        /* mount castings */
      color: 0x141416, metalness: 0.3, roughness: 0.62,
      bumpMap: crinkleBump, bumpScale: 0.6,
      envMap: ENV, envMapIntensity: 0.55 }),
    steel: new THREE.MeshStandardMaterial({          /* shafts, bars */
      color: 0x33363c, metalness: 0.92, roughness: 0.34,
      envMap: ENV, envMapIntensity: 1.0 }),
    steelDark: new THREE.MeshStandardMaterial({
      color: 0x1d1f23, metalness: 0.85, roughness: 0.46,
      envMap: ENV, envMapIntensity: 0.8 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.92, metalness: 0.0 }),
    felt: new THREE.MeshStandardMaterial({           /* tube interior */
      color: 0x060606, roughness: 1.0, metalness: 0.0, side: THREE.BackSide }),
    tickFace: new THREE.MeshStandardMaterial({
      map: ticks, metalness: 0.85, roughness: 0.4, envMap: ENV, envMapIntensity: 0.9 }),
    lens: new THREE.MeshPhysicalMaterial({           /* the objective */
      color: 0xcfe4da, metalness: 0.0, roughness: 0.03,
      transparent: true, opacity: 0.42,
      clearcoat: 1.0, clearcoatRoughness: 0.04,
      iridescence: 0.55, iridescenceIOR: 1.32,
      envMap: ENV, envMapIntensity: 2.1, side: THREE.DoubleSide }),
    lensDeep: new THREE.MeshStandardMaterial({       /* glass depth */
      color: 0x0d2018, metalness: 0.4, roughness: 0.12,
      envMap: ENV, envMapIntensity: 1.1 }),
  };
  function knurled(r, len, mat) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 24),
      mat || M.steelDark);
    m.material = (mat || M.steelDark).clone();
    m.material.bumpMap = knurl; m.material.bumpScale = 1.4;
    m.material.envMap = ENV;
    return m;
  }

  /* ---------- geometry helpers ---------- */
  var UP = new THREE.Vector3(0, 1, 0);
  function mesh(geo, mat, parent, x, y, z) {
    var m = new THREE.Mesh(geo, mat);
    if (x !== undefined) m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = false;
    parent.add(m);
    return m;
  }
  /* a cylinder spanning two points */
  function strut(parent, a, b, r0, r1, mat, seg) {
    var d = new THREE.Vector3().subVectors(b, a);
    var len = d.length();
    var m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, seg || 14), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(UP, d.clone().normalize());
    m.castShadow = true;
    parent.add(m);
    return m;
  }
  /* a cylinder whose axis runs along `dir`, centred at `c` */
  function along(parent, geo, mat, c, dir) {
    var m = new THREE.Mesh(geo, mat);
    m.position.copy(c);
    m.quaternion.setFromUnitVectors(UP, dir.clone().normalize());
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  var root = new THREE.Group();
  root.name = 'PorchTelescope';

  /* ================= TRIPOD =================
     Steel legs, brass feet; one leg north (under the polar tilt),
     two splayed south. A spreader and an eyepiece tray between. */
  var HUB_Y = 0.84, FOOT_R = 0.55;
  var hub = mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.09, 28), M.casting, root, 0, HUB_Y, 0);
  mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 20), M.steelDark, root, 0, HUB_Y + 0.06, 0);
  var legAz = [Math.PI / 2, Math.PI / 2 + 2.094, Math.PI / 2 + 4.189];
  var legMid = [];
  legAz.forEach(function (az) {
    var top = new THREE.Vector3(Math.cos(az) * 0.085, HUB_Y + 0.02, Math.sin(az) * 0.085);
    var foot = new THREE.Vector3(Math.cos(az) * FOOT_R, 0.015, Math.sin(az) * FOOT_R);
    strut(root, top, foot, 0.023, 0.017, M.steelDark, 12);
    var pad = mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.018, 16), M.brass, root, foot.x, 0.009, foot.z);
    pad.castShadow = false;
    legMid.push(new THREE.Vector3().lerpVectors(top, foot, 0.52));
  });
  /* spreader bars + tray with two spare eyepieces */
  legMid.forEach(function (p) {
    strut(root, new THREE.Vector3(0, 0.40, 0), p.clone().setY(0.40), 0.008, 0.008, M.steel, 8);
  });
  mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.012, 3), M.steelDark, root, 0, 0.415, 0)
    .rotation.y = Math.PI / 2;
  [[0.07, 0.02], [-0.055, 0.075], [-0.02, -0.08]].forEach(function (o, i) {
    if (i === 2) return;                              /* one well left empty */
    var ep = new THREE.Group(); ep.position.set(o[0], 0.421, o[1]); root.add(ep);
    mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.028, 14), M.steelDark, ep, 0, 0.014, 0);
    mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.006, 14), M.brass, ep, 0, 0.03, 0);
    mesh(new THREE.CylinderGeometry(0.013, 0.017, 0.012, 14), M.rubber, ep, 0, 0.037, 0);
  });

  /* ================= THE MOUNT — German equatorial =================
     Polar axis tilted at Raleigh's latitude, 35.9°, toward local +Z.
     The head is honest machinery: base, latitude arc, polar housing,
     declination housing, setting circles, slow-motion cables, and a
     counterweight shaft that rides the tube's own line. */
  var LAT = THREE.MathUtils.degToRad(35.9);
  var P = new THREE.Vector3(0, Math.sin(LAT), Math.cos(LAT));      /* polar axis */
  var head = new THREE.Group(); root.add(head);
  mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.075, 28), M.casting, head, 0, HUB_Y + 0.075, 0);
  mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 16), M.brass, head, 0, HUB_Y + 0.125, 0);
  /* azimuth knobs, east and west of the base */
  [-1, 1].forEach(function (s) {
    var k = knurled(0.017, 0.03); k.rotation.z = Math.PI / 2;
    k.position.set(s * 0.135, HUB_Y + 0.07, 0.02); head.add(k);
  });
  /* the latitude arc — a brass quadrant the housing rides on */
  var arc = mesh(new THREE.TorusGeometry(0.145, 0.011, 10, 40, 1.15), M.brass, head, 0, HUB_Y + 0.10, -0.028);
  arc.rotation.y = Math.PI / 2; arc.rotation.z = 0.35;
  /* polar housing, along P from the head */
  var polarBase = new THREE.Vector3(0, HUB_Y + 0.115, 0);
  var C = polarBase.clone().addScaledVector(P, 0.27);              /* dec axis centre */
  along(head, new THREE.CylinderGeometry(0.066, 0.072, 0.27, 24), M.casting, polarBase.clone().addScaledVector(P, 0.135), P);
  along(head, new THREE.CylinderGeometry(0.05, 0.05, 0.018, 24), M.brass, polarBase.clone().addScaledVector(P, 0.012), P);
  along(head, new THREE.CylinderGeometry(0.036, 0.036, 0.03, 20), M.steelDark, polarBase.clone().addScaledVector(P, -0.012), P); /* polar cap, south end */
  /* RA setting circle */
  along(head, new THREE.CylinderGeometry(0.058, 0.058, 0.011, 32), M.tickFace, polarBase.clone().addScaledVector(P, 0.045), P);
  /* slow-motion cable off the RA housing */
  cable(head, polarBase.clone().add(new THREE.Vector3(0.07, 0.02, 0)), new THREE.Vector3(0.30, 0.62, 0.10));
  function cable(parent, from, to) {
    var mid1 = from.clone().lerp(to, 0.35); mid1.y -= 0.05;
    var mid2 = from.clone().lerp(to, 0.75); mid2.y -= 0.09;
    var curve = new THREE.CatmullRomCurve3([from, mid1, mid2, to]);
    var m = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.006, 8), M.rubber);
    m.castShadow = true; parent.add(m);
    var k = knurled(0.02, 0.038);
    k.position.copy(to); k.rotation.z = 0.5; k.rotation.x = 0.3; parent.add(k);
  }

  /* ================= THE TUBE ASSEMBLY =================
     Everything that moves when the tube re-poses lives in decAssembly:
     origin at C (the declination axis centre), local frame
       +X = declination axis   +Z = the tube's pointing direction
       +Y = completes the frame (the saddle side)
     Parts are built in that frame: tube along +Z, saddle offset +X. */
  var decAssembly = new THREE.Group();
  decAssembly.position.copy(C);
  head.add(decAssembly);

  /* declination shaft + housing boss + setting circle */
  var decShaft = mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.17, 20), M.steel, decAssembly, 0, 0, 0);
  decShaft.rotation.z = Math.PI / 2;
  var decBoss = mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.05, 24), M.casting, decAssembly, -0.085, 0, 0);
  decBoss.rotation.z = Math.PI / 2;
  var decCircle = mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.01, 32), M.tickFace, decAssembly, 0.062, 0, 0);
  decCircle.rotation.z = Math.PI / 2;
  cable(decAssembly, new THREE.Vector3(-0.05, -0.05, 0.03), new THREE.Vector3(-0.28, -0.34, 0.16));

  var SADDLE_X = 0.115;                       /* tube offset along the dec axis */
  /* dovetail bar + two rings */
  mesh(new THREE.BoxGeometry(0.028, 0.055, 0.34), M.steelDark, decAssembly, SADDLE_X, 0, 0.01);
  var tube = new THREE.Group();               /* the optical tube, axis = +Z */
  tube.position.set(SADDLE_X, 0.088, 0.02);
  decAssembly.add(tube);

  var TUBE_R = 0.068;
  [-0.16, 0.20].forEach(function (z) {        /* tube rings */
    var ring = mesh(new THREE.TorusGeometry(TUBE_R + 0.007, 0.009, 12, 40), M.brass, tube, 0, 0, z);
    mesh(new THREE.BoxGeometry(0.02, 0.035, 0.024), M.casting, tube, 0, -TUBE_R - 0.012, z);
    void ring;
  });
  /* main tube — black enamel */
  mesh(new THREE.CylinderGeometry(TUBE_R, TUBE_R, 0.80, 40), M.enamel, tube, 0, 0, 0)
    .rotation.x = Math.PI / 2;
  /* brass trim rings */
  [-0.40, 0.40].forEach(function (z) {
    mesh(new THREE.TorusGeometry(TUBE_R + 0.0015, 0.0045, 10, 44), M.brassBright, tube, 0, 0, z);
  });
  /* a plain brass maker's plate — no lettering, instruments carry plates */
  mesh(new THREE.BoxGeometry(0.052, 0.028, 0.003), M.brassBright, tube, 0, TUBE_R + 0.001, 0.05)
    .rotation.x = -0.12;
  /* dew shield, gently flared, brass-rimmed */
  var dew = mesh(new THREE.CylinderGeometry(0.086, 0.078, 0.25, 40, 1, true), M.enamel, tube, 0, 0, 0.515);
  dew.rotation.x = Math.PI / 2; dew.material = M.enamel;
  mesh(new THREE.TorusGeometry(0.086, 0.005, 10, 44), M.brassBright, tube, 0, 0, 0.64);
  /* objective cell + the glass itself, with depth behind it */
  mesh(new THREE.CylinderGeometry(0.080, 0.080, 0.045, 40), M.brass, tube, 0, 0, 0.415).rotation.x = Math.PI / 2;
  var inner = mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.30, 32, 1, true), M.felt, tube, 0, 0, 0.26);
  inner.rotation.x = Math.PI / 2;
  [0.34, 0.22, 0.10].forEach(function (z) {   /* baffle rings in the dark */
    mesh(new THREE.TorusGeometry(0.070, 0.004, 8, 36), M.rubber, tube, 0, 0, z);
  });
  var lens = mesh(new THREE.SphereGeometry(0.30, 40, 24, 0, Math.PI * 2, 0, 0.235), M.lens, tube, 0, 0, 0.140);
  lens.rotation.x = Math.PI / 2; lens.castShadow = false;
  var lensDeep = mesh(new THREE.CircleGeometry(0.070, 36), M.lensDeep, tube, 0, 0, 0.405);
  lensDeep.castShadow = false;
  /* rear cell + focuser + diagonal + eyepiece */
  mesh(new THREE.CylinderGeometry(0.060, 0.064, 0.07, 32), M.casting, tube, 0, 0, -0.435).rotation.x = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.085, 20), M.steel, tube, 0, 0, -0.505).rotation.x = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.062, 0.052, 0.055), M.casting, tube, 0, -0.055, -0.47);
  [-1, 1].forEach(function (s) {              /* focuser knobs */
    var k = knurled(0.016, 0.02, M.brass);
    k.rotation.z = Math.PI / 2; k.position.set(s * 0.048, -0.055, -0.47); tube.add(k);
  });
  var diag = new THREE.Group(); diag.position.set(0, 0, -0.555); tube.add(diag);
  mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.045, 18), M.steelDark, diag, 0, 0, -0.01).rotation.x = Math.PI / 2;
  var epBarrel = mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.055, 18), M.brass, diag, 0, 0.042, -0.032);
  epBarrel.rotation.x = -0.5;
  var eyepiece = new THREE.Group(); eyepiece.position.set(0, 0.062, -0.046); diag.add(eyepiece);
  eyepiece.rotation.x = -0.5;
  mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.035, 18), M.steelDark, eyepiece, 0, 0.012, 0);
  mesh(new THREE.CylinderGeometry(0.020, 0.013, 0.016, 18), M.rubber, eyepiece, 0, 0.036, 0);
  /* the viewing point: just above the eyecup, on its axis */
  var eyepieceAnchor = new THREE.Object3D();
  eyepieceAnchor.name = 'EyepieceAnchor';
  eyepieceAnchor.position.set(0, 0.052, 0);
  eyepiece.add(eyepieceAnchor);
  var objectiveAnchor = new THREE.Object3D();
  objectiveAnchor.name = 'ObjectiveAnchor';
  objectiveAnchor.position.set(0, 0, 0.66);
  tube.add(objectiveAnchor);

  /* finder scope — a small refractor riding the tube */
  var finder = new THREE.Group(); finder.position.set(0, TUBE_R + 0.045, 0.10); tube.add(finder);
  [-0.09, 0.11].forEach(function (z) {
    mesh(new THREE.TorusGeometry(0.024, 0.004, 8, 24), M.steelDark, finder, 0, -0.018, z);
    mesh(new THREE.BoxGeometry(0.008, 0.026, 0.012), M.steelDark, finder, 0, -0.034, z);
  });
  mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.27, 20), M.enamel, finder, 0, 0, 0).rotation.x = Math.PI / 2;
  mesh(new THREE.TorusGeometry(0.0205, 0.003, 8, 24), M.brassBright, finder, 0, 0, 0.135);
  mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.035, 12), M.steelDark, finder, 0, 0, -0.15).rotation.x = Math.PI / 2;

  /* counterweight shaft — rides the tube's line, opposite the glass */
  var cw = new THREE.Group(); decAssembly.add(cw);
  var cwShaft = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.46, 14), M.steel, cw, SADDLE_X, 0, -0.30);
  cwShaft.rotation.x = Math.PI / 2;
  [[-0.44, 0.030], [-0.475, 0.030]].forEach(function (w) {
    var weight = mesh(new THREE.CylinderGeometry(0.056, 0.056, w[1], 26), M.casting, cw, SADDLE_X, 0, w[0]);
    weight.rotation.x = Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.056, 0.0035, 8, 30), M.brass, cw, SADDLE_X, 0, w[0] + 0.012);
  });
  var cwKnob = knurled(0.018, 0.03, M.brass);
  cwKnob.rotation.x = Math.PI / 2; cwKnob.position.set(SADDLE_X, 0, -0.545); cw.add(cwKnob);

  /* ---------- aiming: pose the tube on its mount ---------- */
  var _t = new THREE.Vector3(), _e = new THREE.Vector3(), _d = new THREE.Vector3();
  var _m = new THREE.Matrix4();
  function setAim(altDeg, azDeg) {
    var alt = THREE.MathUtils.degToRad(altDeg), az = THREE.MathUtils.degToRad(azDeg);
    _t.set(Math.cos(alt) * Math.cos(az), Math.sin(alt), Math.cos(alt) * Math.sin(az)).normalize();
    _e.crossVectors(P, _t).normalize();                    /* declination axis */
    if (_e.lengthSq() < 0.5) _e.set(1, 0, 0);              /* aimed at the pole */
    _d.crossVectors(_t, _e).normalize();                   /* saddle side (t × e keeps the frame right-handed) */
    if (_d.y < 0) { _e.negate(); _d.negate(); }
    /* decAssembly frame: +X = e, +Y = d, +Z = t */
    _m.makeBasis(_e, _d, _t);
    decAssembly.quaternion.setFromRotationMatrix(_m);
  }
  setAim(44, 0);                                           /* the rest pose */

  /* ---------- the blob shadow (the room's own convention) ---------- */
  var blob = new THREE.Mesh(
    new THREE.PlaneGeometry(1.65, 1.65),
    new THREE.MeshBasicMaterial({ map: blobShadowTex(), transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.002;
  blob.name = 'BlobShadow';
  blob.userData.noPress = true;
  blob.renderOrder = 1;
  root.add(blob);

  /* ---------- hooks ---------- */
  /* measured, not asserted: the true bounding box and the eyepiece's
     rest height, taken from the built geometry itself. */
  root.updateMatrixWorld(true);
  var _bb = new THREE.Box3();                              /* blob excluded — it is a shadow, not the instrument */
  root.children.forEach(function (ch) { if (ch !== blob) _bb.expandByObject(ch); });
  var _ep = new THREE.Vector3();
  eyepieceAnchor.getWorldPosition(_ep);
  var gleamMats = [M.lens, M.brassBright];
  root.userData.api = {
    setAim: setAim,
    eyepiece: eyepieceAnchor,
    objective: objectiveAnchor,
    metrics: {
      height: Math.round((_bb.max.y - _bb.min.y) * 100) / 100,
      footprintR: Math.round(Math.max(
        Math.abs(_bb.max.x), Math.abs(_bb.min.x),
        Math.abs(_bb.max.z), Math.abs(_bb.min.z)) * 100) / 100,
      eyepieceRestY: Math.round(_ep.y * 100) / 100,
      eyepieceRest: _ep.clone(),
    },
    update: function (t) {
      var s = 0.5 + 0.5 * Math.sin(t * 0.55);
      gleamMats[0].envMapIntensity = 1.95 + 0.4 * s;
      gleamMats[1].envMapIntensity = 1.24 + 0.12 * s;
    },
  };
  root.userData.pressTargets = root;
  return root;
}
