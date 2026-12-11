/* universe-volume.js — the shared universe volume.
 *
 * ONE scene layer, ONE real coordinate system, every vehicle.
 * Frame: equatorial Cartesian, origin at the Sun, +X toward RA 0h,
 * +Y toward RA 6h, +Z toward the north celestial pole; units are
 * parsecs. The telescope's porch sky is this same volume seen from
 * the origin; the Disc (AR World) flies this same module later.
 * Data shells (stars from AT-HYG/Gaia-refined distances, galaxies
 * from SDSS DR12) stream in by distance band from deep-space/
 * manifest.json — the manifest is the only contract.
 *
 * Host contract (three r128, global THREE):
 *   var vol = UniverseVolume.create({ scene, baseUrl });
 *   vol.load();                       // manifest + nearest shells
 *   vol.setView(px,py,pz, quat, logWidthPc);  // per frame
 *   vol.update();                     // LOD, fades, lazy shells
 *   vol.readout();                    // {scale, distPc, lookbackGyr, focusPc}
 *   vol.addLandmark({ra, dec, distPc, widthPc, texture, name});
 *   vol.group                         // the THREE.Group, if needed
 *
 * The camera never moves in this module: the host owns the camera.
 * The volume group is scaled/translated so the observer's position
 * sits at the scene origin and the current view width (10^logWidthPc
 * parsecs across the deep axis) maps to a fixed scene size — one
 * transform for every shell, so shells can never disagree.
 */
(function () {
  'use strict';

  var SCENE_WIDTH = 900;          // scene units across the view width
  var BAND_LO = 0.10, BAND_HI = 9.0; // shell active band, x focus dist

  var STAR_VERT = [
    'attribute float aBright;',
    'attribute float aCi;',
    'uniform float uSize;',
    'uniform float uPixelRatio;',
    'uniform float uScale;',   // scene units per parsec (group scale)
    'uniform float uFocusPc;', // current view width in parsecs
    'varying float vB;',
    'varying float vCi;',
    'void main() {',
    '  vB = aBright; vCi = aCi;',
    '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
    '  float distPc = max(0.05, -mv.z / max(uScale, 1e-12));',
    '  float f = pow(clamp(uFocusPc / distPc, 0.002, 800.0), 0.35);',
    '  float s = uSize * (0.30 + 1.4 * aBright) * f;',
    '  gl_PointSize = clamp(s, 1.0, 9.0 * uPixelRatio);',
    '  gl_Position = projectionMatrix * mv;',
    '}'
  ].join('\n');

  var STAR_FRAG = [
    'precision mediump float;',
    'uniform float uOpacity;',
    'varying float vB;',
    'varying float vCi;',
    'vec3 tint(float ci) {',
    '  vec3 blue = vec3(0.72, 0.82, 1.00);',
    '  vec3 white = vec3(0.97, 0.97, 0.95);',
    '  vec3 warm = vec3(1.00, 0.80, 0.55);',
    '  return ci < 0.5 ? mix(blue, white, ci * 2.0)',
    '                  : mix(white, warm, (ci - 0.5) * 2.0);',
    '}',
    'void main() {',
    '  vec2 d = gl_PointCoord - 0.5;',
    '  float r2 = dot(d, d) * 4.0;',
    '  float disc = smoothstep(1.0, 0.15, r2);',
    '  float a = disc * uOpacity * (0.25 + 0.75 * vB);',
    '  if (a < 0.004) discard;',
    '  gl_FragColor = vec4(tint(vCi), a);',
    '}'
  ].join('\n');

  var GAL_FRAG = [
    'precision mediump float;',
    'uniform float uOpacity;',
    'varying float vB;',
    'varying float vCi;',
    'void main() {',
    '  vec2 d = gl_PointCoord - 0.5;',
    '  float r2 = dot(d, d) * 4.0;',
    '  float disc = smoothstep(1.0, 0.1, r2);',
    '  float a = disc * uOpacity * (0.35 + 0.65 * vB);',
    '  if (a < 0.004) discard;',
    '  gl_FragColor = vec4(vec3(0.92, 0.89, 0.82), a);',
    '}'
  ].join('\n');

  function radecDir(raDeg, decDeg) {
    var ra = raDeg * Math.PI / 180, dec = decDeg * Math.PI / 180;
    var cd = Math.cos(dec);
    return [cd * Math.cos(ra), cd * Math.sin(ra), Math.sin(dec)];
  }

  function create(opts) {
    var scene = opts.scene;
    var baseUrl = opts.baseUrl || '';
    var pixelRatio = opts.pixelRatio || 1;
    var group = new THREE.Group();
    group.frustumCulled = false;
    scene.add(group);

    var manifest = null;
    var shells = {};   // id -> {def, points, mat, state, opacity}
    var view = { p: [0, 0, 0], quat: null, logWidth: 1.5 };
    var landmarks = [];

    function fetchJson(url) {
      return fetch(url).then(function (r) {
        if (!r.ok) throw new Error('fetch ' + url + ' ' + r.status);
        return r.json();
      });
    }
    function fetchBuf(url) {
      return fetch(url).then(function (r) {
        if (!r.ok) throw new Error('fetch ' + url + ' ' + r.status);
        return r.arrayBuffer();
      });
    }

    function buildShell(def, buf, ciBuf) {
      var n = def.count;
      var flat = new Float32Array(buf);
      var geo = new THREE.BufferGeometry();
      var pos = new Float32Array(n * 3);
      var bright = new Float32Array(n);
      for (var i = 0; i < n; i++) {
        pos[i * 3] = flat[i * 4];
        pos[i * 3 + 1] = flat[i * 4 + 1];
        pos[i * 3 + 2] = flat[i * 4 + 2];
        bright[i] = flat[i * 4 + 3];
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aBright', new THREE.BufferAttribute(bright, 1));
      var ci;
      if (ciBuf) {
        var raw = new Uint8Array(ciBuf);
        ci = new Float32Array(n);
        for (var j = 0; j < n; j++) ci[j] = raw[j] / 255;
      } else {
        ci = new Float32Array(n).fill(0.5);
      }
      geo.setAttribute('aCi', new THREE.BufferAttribute(ci, 1));
      var mat = new THREE.ShaderMaterial({
        vertexShader: STAR_VERT,
        fragmentShader: def.kind === 'stars' ? STAR_FRAG : GAL_FRAG,
        uniforms: {
          uSize: { value: def.kind === 'stars' ? 2.6 : 2.2 },
          uOpacity: { value: 0 },
          uPixelRatio: { value: pixelRatio },
          uScale: { value: 1 },
          uFocusPc: { value: 30 }
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending
      });
      var points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      group.add(points);
      return { def: def, points: points, mat: mat, state: 'ready', opacity: 0 };
    }

    function loadShell(def) {
      var rec = shells[def.id];
      if (rec) { rec.state = 'wanted'; return; }
      rec = shells[def.id] = { def: def, state: 'loading', opacity: 0 };
      var p = fetchBuf(baseUrl + def.file).then(function (buf) {
        if (def.ci_file) {
          return fetchBuf(baseUrl + def.ci_file).then(function (ci) {
            return [buf, ci];
          });
        }
        return [buf, null];
      });
      p.then(function (pair) {
        var built = buildShell(def, pair[0], pair[1]);
        built.state = shells[def.id].state === 'loading' ? 'wanted' : shells[def.id].state;
        shells[def.id] = built;
      }).catch(function (e) {
        rec.state = 'failed';
        if (window.console) console.warn('UniverseVolume shell', def.id, e);
      });
    }

    function unloadShell(id) {
      var rec = shells[id];
      if (!rec || !rec.points) return;
      group.remove(rec.points);
      rec.points.geometry.dispose();
      rec.points.material.dispose();
      delete shells[id];
    }

    function load() {
      return fetchJson(baseUrl + 'manifest.json').then(function (m) {
        manifest = m;
        update();
        return m;
      });
    }

    function setView(px, py, pz, quat, logWidthPc) {
      view.p = [px, py, pz];
      view.quat = quat;
      view.logWidth = logWidthPc;
    }

    function focusPc() { return Math.pow(10, view.logWidth); }

    function update() {
      if (!manifest) return;
      var focus = focusPc();
      var s = SCENE_WIDTH / (2 * focus);
      group.scale.setScalar(s);
      // The observer's offset must be rotated by the same quaternion
      // as the world, or a travelled-to landmark drifts off-axis:
      // world' = q * (s * local) + t, and the observer sits at the
      // origin exactly when t = -q * (s * P).
      var off = new THREE.Vector3(-view.p[0] * s, -view.p[1] * s, -view.p[2] * s);
      if (view.quat) {
        group.quaternion.copy(view.quat);
        off.applyQuaternion(view.quat);
      }
      group.position.copy(off);
      var lo = focus * BAND_LO, hi = focus * BAND_HI;
      for (var i = 0; i < manifest.shells.length; i++) {
        var def = manifest.shells[i];
        var active = def.outer_pc > lo && def.inner_pc < hi;
        var rec = shells[def.id];
        if (active) {
          if (!rec) loadShell(def);
          else if (rec.points) {
            rec.opacity = Math.min(1, rec.opacity + 0.06);
            rec.mat.uniforms.uOpacity.value = rec.opacity;
            rec.mat.uniforms.uScale.value = s;
            rec.mat.uniforms.uFocusPc.value = focus;
          }
        } else if (rec && rec.points) {
          rec.opacity = Math.max(0, rec.opacity - 0.08);
          rec.mat.uniforms.uOpacity.value = rec.opacity;
          if (rec.opacity <= 0) unloadShell(def.id);
        }
      }
      for (var k = 0; k < landmarks.length; k++) {
        var lm = landmarks[k];
        var d = Math.sqrt(
          Math.pow(lm.pos[0] - view.p[0], 2) +
          Math.pow(lm.pos[1] - view.p[1], 2) +
          Math.pow(lm.pos[2] - view.p[2], 2));
        // A landmark belongs to the view while its distance from
        // the observer is within about a decade of the view width:
        // full strength inside ±0.9 decades, gone by ±1.4. Without
        // the near cut, a landmark the traveller has flown far past
        // looms giant in the foreground of the deep view — correct
        // perspective, wrong picture.
        var lr = Math.abs(Math.log(Math.max(d, 1e-9) / focus) / Math.LN10);
        var lo = 0.96 * Math.min(1, Math.max(0, (1.4 - lr) / 0.5));
        lm.mesh.material.opacity = lo;
        lm.mesh.visible = lo > 0.01;
      }
    }

    function lookbackAt(distPc) {
      if (!manifest) return 0;
      if (distPc < 4.0e6) return distPc * 3.26156 / 1e9; // local: light-travel
      var t = manifest.lookback;
      for (var i = 1; i < t.length; i++) {
        if (t[i][1] >= distPc) {
          var a = t[i - 1], b = t[i];
          var f = (distPc - a[1]) / Math.max(1, b[1] - a[1]);
          return a[2] + f * (b[2] - a[2]);
        }
      }
      return t[t.length - 1][2];
    }

    var SCALES = [
      [3, "Earth's doorstep"],
      [60, 'The solar neighbourhood'],
      [1500, 'The local disk — Orion spur country'],
      [30000, 'Across the Milky Way'],
      [3.0e6, 'The Local Group'],
      [6.0e7, "The Virgo Cluster's country"],
      [7.0e8, 'The nearby cosmic web'],
      [Infinity, 'The deep cosmic web']
    ];

    function readout() {
      var dist = Math.sqrt(view.p[0] * view.p[0] + view.p[1] * view.p[1] +
                           view.p[2] * view.p[2]);
      var focus = focusPc();
      var reach = Math.max(dist, focus);
      var scale = SCALES[SCALES.length - 1][1];
      for (var i = 0; i < SCALES.length; i++) {
        if (reach < SCALES[i][0]) { scale = SCALES[i][1]; break; }
      }
      return {
        scale: scale,
        distPc: dist,
        focusPc: focus,
        lookbackGyr: lookbackAt(Math.max(dist, focus))
      };
    }

    function addLandmark(o) {
      var dir = radecDir(o.ra, o.dec);
      var pos = [dir[0] * o.distPc, dir[1] * o.distPc, dir[2] * o.distPc];
      var geo = new THREE.PlaneGeometry(o.widthPc, o.widthPc / (o.ar || 1));
      var mat = new THREE.MeshBasicMaterial({
        map: o.texture, transparent: true, opacity: 0,
        side: THREE.DoubleSide, depthWrite: false
      });
      var mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      // Face the origin, celestial north up: the quad's up is the
      // north celestial pole projected into its own plane — the
      // sky's convention, so the photograph agrees with the stars
      // around it (the v2/v3 settled behaviour).
      var zAxis = new THREE.Vector3(-dir[0], -dir[1], -dir[2]);
      var pole = new THREE.Vector3(0, 0, 1);
      var up = pole.clone().addScaledVector(zAxis, -pole.dot(zAxis));
      if (up.lengthSq() < 1e-6) up.set(0, 1, 0);
      up.normalize();
      var xAxis = new THREE.Vector3().crossVectors(up, zAxis).normalize();
      var yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis);
      var basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
      mesh.quaternion.setFromRotationMatrix(basis);
      group.add(mesh);
      var rec = { mesh: mesh, pos: pos, name: o.name || '' };
      landmarks.push(rec);
      return rec;
    }

    return {
      group: group,
      load: load,
      setView: setView,
      update: update,
      readout: readout,
      addLandmark: addLandmark,
      shells: shells,
      getManifest: function () { return manifest; }
    };
  }

  window.UniverseVolume = { create: create };
})();
