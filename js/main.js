/**
 * Hanukkah 3D — Photorealistic Interactive Three.js Room
 *
 * - Gated asset loading with real AbortController Cancel & Retry
 * - Blender-modeled heirloom 925 sterling silver hanukkiah & traditional Judaica
 * - Cycles-baked GI/AO lightmaps paired with dynamic flickering candlelight & soft shadows
 * - Universal Hebrew calendar Hanukkah calculation (25 Kislev, 8 nights, any year) with
 *   traditional right-to-left placement and sequential left-to-right lighting; shamash stays lit at all times
 * - Interactive dreidel spin physics & smooth eased camera presets
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GatedAssetLoader } from './asset-loader.js?v=20261202-01';
import { computeHanukkahNight, getHanukkahSchedule, isShabbatForSelection, resolveHanukkahSeasonYear } from './hanukkah-calendar.js?v=20261202-01';
import { CandleFlameRig } from './flames.js?v=20261202-01';
import { createWinterNightExterior } from './winter-window.js?v=20261202-01';
import { HanukkahMusicPlayer } from './hanukkah-music.js?v=20261202-01';
import { RoomSoundEffects } from './sfx.js?v=20261202-01';
import { GeltCoinPhysics } from './coin-physics.js?v=20261202-01';
import { ChallahClothCover } from './phys-cloth.js?v=20261202-01';
import { VelvetCurtainPanel } from './curtain-cloth.js?v=20261202-01';
import { MatchStrikeEffect } from './match-strike.js?v=20261202-01';
import { MaccabeesStoryBook } from './maccabees-story.js?v=20261202-01';
import { CandleWaxDripSystem } from './wax-drips.js?v=20261202-01';

const ASSET_VERSION = '20261202-01';
const vUrl = (path) => `${path}?v=${ASSET_VERSION}`;

function yieldMainThread() {
  // Fast zero-clamp macrotask yield via MessageChannel (avoids nested setTimeout 4ms browser throttling
  // while still servicing input events, network callbacks, Draco workers, and hang watchdogs).
  if (typeof MessageChannel !== 'undefined') {
    return new Promise((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => resolve();
      ch.port2.postMessage(null);
    });
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function yieldPaintTurn() {
  // Explicitly yield a timer turn when we want a status-text DOM update to paint before synchronous work.
  return new Promise((resolve) => setTimeout(resolve, 0));
}

// Exact world heights matching Blender exports (1 unit = 1 meter)
const TABLE_Z = -0.35;
const TABLE_Y = 0.760;
const RUNNER_Y = 0.7630;
const DREIDEL_FLAT_TILT = Math.PI / 2; // flush 90° flat-face contact on table

/** Extract outer extreme local vertices of a dreidel mesh for exact zero-gap ground contact! */
function extractDreidelSupportPoints(rootObj) {
  rootObj.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(rootObj.matrixWorld).invert();
  const v = new THREE.Vector3();
  const dedup = new Map();
  rootObj.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !obj.geometry.attributes.position) return;
    const pos = obj.geometry.attributes.position;
    const toRoot = new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(toRoot);
      // Quantize to 0.5 mm grid to deduplicate dense lathe rings while preserving exact extremes
      const key = `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`;
      if (!dedup.has(key)) dedup.set(key, [v.x, v.y, v.z]);
    }
  });
  const pts = Array.from(dedup.values());
  const out = new Float32Array(pts.length * 3);
  for (let i = 0; i < pts.length; i++) {
    out[i * 3] = pts[i][0];
    out[i * 3 + 1] = pts[i][1];
    out[i * 3 + 2] = pts[i][2];
  }
  return out;
}

/** Exact minimum world-Y offset of a dreidel rotated by spinY (around local Y) then tiltX (around local X). */
function computeDreidelMinY(supportPts, tiltX, spinY) {
  const cs = Math.cos(spinY);
  const ss = Math.sin(spinY);
  const ct = Math.cos(tiltX);
  const st = Math.sin(tiltX);
  let minY = Infinity;
  for (let i = 0; i < supportPts.length; i += 3) {
    const x = supportPts[i];
    const y = supportPts[i + 1];
    const z = supportPts[i + 2];
    const rz = -x * ss + z * cs;
    const wy = y * ct - rz * st;
    if (wy < minY) minY = wy;
  }
  return minY === Infinity ? 0 : minY;
}

/** Soft warm-espresso radial contact AO shadow texture to ground tabletop props against the walnut wood. */
function createContactShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0.0, 'rgba(18, 9, 3, 0.78)');
  grad.addColorStop(0.38, 'rgba(20, 10, 4, 0.52)');
  grad.addColorStop(0.72, 'rgba(22, 11, 4, 0.18)');
  grad.addColorStop(1.0, 'rgba(22, 11, 4, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft porous golden egg-challah interior crumb texture for freshly sliced/bitten challah faces. */
function createChallahCrumbTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f6dfa4';
  ctx.fillRect(0, 0, size, size);
  let seed = 5787;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 2.8;
    const dark = rand() < 0.58;
    ctx.fillStyle = dark
      ? `rgba(202, 162, 92, ${0.14 + rand() * 0.22})`
      : `rgba(255, 246, 214, ${0.22 + rand() * 0.28})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r * (0.7 + rand() * 0.7), r * (0.6 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Exact triangle clip of the 4-strand braided challah loaf geometry keeping x >= cutX,
 * paired with a watertight outer-silhouette golden crumb cross-section cap facing -X (toward camera).
 */
function buildClippedChallahState(srcGeo, cutX, crustMat, crumbMat) {
  const posAttr = srcGeo.attributes.position;
  const normAttr = srcGeo.attributes.normal;
  const uvAttr = srcGeo.attributes.uv;
  const idxAttr = srcGeo.index;

  const crustPos = [];
  const crustNorm = [];
  const crustUv = [];
  const cutPts = [];

  const readVert = (i) => ({
    x: posAttr.getX(i),
    y: posAttr.getY(i),
    z: posAttr.getZ(i),
    nx: normAttr ? normAttr.getX(i) : 0,
    ny: normAttr ? normAttr.getY(i) : 1,
    nz: normAttr ? normAttr.getZ(i) : 0,
    u: uvAttr ? uvAttr.getX(i) : 0,
    v: uvAttr ? uvAttr.getY(i) : 0,
  });

  const lerpVert = (a, b, t) => {
    const nx = a.nx + (b.nx - a.nx) * t;
    const ny = a.ny + (b.ny - a.ny) * t;
    const nz = a.nz + (b.nz - a.nz) * t;
    const nl = Math.hypot(nx, ny, nz) || 1;
    return {
      x: cutX,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
      nx: nx / nl,
      ny: ny / nl,
      nz: nz / nl,
      u: a.u + (b.u - a.u) * t,
      v: a.v + (b.v - a.v) * t,
    };
  };

  const emitTri = (a, b, c) => {
    crustPos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    crustNorm.push(a.nx, a.ny, a.nz, b.nx, b.ny, b.nz, c.nx, c.ny, c.nz);
    crustUv.push(a.u, a.v, b.u, b.v, c.u, c.v);
  };

  const triCount = idxAttr ? idxAttr.count / 3 : posAttr.count / 3;
  for (let t = 0; t < triCount; t++) {
    const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
    const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
    const v0 = readVert(i0);
    const v1 = readVert(i1);
    const v2 = readVert(i2);
    const d0 = v0.x - cutX;
    const d1 = v1.x - cutX;
    const d2 = v2.x - cutX;
    const in0 = d0 >= 0;
    const in1 = d1 >= 0;
    const in2 = d2 >= 0;
    const inCount = (in0 ? 1 : 0) + (in1 ? 1 : 0) + (in2 ? 1 : 0);

    if (inCount === 3) {
      emitTri(v0, v1, v2);
    } else if (inCount === 2) {
      let a, b, c, da, db, dc;
      if (!in0) { a = v1; b = v2; c = v0; da = d1; db = d2; dc = d0; }
      else if (!in1) { a = v2; b = v0; c = v1; da = d2; db = d0; dc = d1; }
      else { a = v0; b = v1; c = v2; da = d0; db = d1; dc = d2; }
      const p = lerpVert(a, c, da / (da - dc));
      const q = lerpVert(b, c, db / (db - dc));
      emitTri(a, b, q);
      emitTri(a, q, p);
      cutPts.push([p.y, p.z], [q.y, q.z]);
    } else if (inCount === 1) {
      let a, b, c, da, db, dc;
      if (in0) { a = v0; b = v1; c = v2; da = d0; db = d1; dc = d2; }
      else if (in1) { a = v1; b = v2; c = v0; da = d1; db = d2; dc = d0; }
      else { a = v2; b = v0; c = v1; da = d2; db = d0; dc = d1; }
      const p = lerpVert(a, b, da / (da - db));
      const q = lerpVert(a, c, da / (da - dc));
      emitTri(a, p, q);
      cutPts.push([p.y, p.z], [q.y, q.z]);
    }
  }

  const grp = new THREE.Group();
  const crustGeo = new THREE.BufferGeometry();
  crustGeo.setAttribute('position', new THREE.Float32BufferAttribute(crustPos, 3));
  crustGeo.setAttribute('normal', new THREE.Float32BufferAttribute(crustNorm, 3));
  crustGeo.setAttribute('uv', new THREE.Float32BufferAttribute(crustUv, 2));
  crustGeo.computeBoundingBox();
  crustGeo.computeBoundingSphere();

  const crustMesh = new THREE.Mesh(crustGeo, crustMat);
  crustMesh.castShadow = true;
  crustMesh.receiveShadow = true;
  grp.add(crustMesh);

  if (cutPts.length >= 6) {
    let minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [py, pz] of cutPts) {
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const BINS = 40;
    const binR = new Float32Array(BINS);
    const binY = new Float32Array(BINS);
    const binZ = new Float32Array(BINS);
    const binHas = new Uint8Array(BINS);

    for (const [py, pz] of cutPts) {
      const dy = py - cy;
      const dz = pz - cz;
      const r = Math.hypot(dy, dz);
      const ang = (Math.atan2(dy, dz) + Math.PI * 2) % (Math.PI * 2);
      const bi = Math.min(BINS - 1, Math.floor((ang / (Math.PI * 2)) * BINS));
      if (!binHas[bi] || r > binR[bi]) {
        binHas[bi] = 1;
        binR[bi] = r;
        binY[bi] = py;
        binZ[bi] = pz;
      }
    }

    const ring = [];
    for (let i = 0; i < BINS; i++) {
      if (binHas[i]) ring.push([binY[i], binZ[i]]);
    }

    if (ring.length >= 3) {
      const capPos = [];
      const capNorm = [];
      const capUv = [];
      const scaleY = Math.max(0.02, maxY - minY);
      const scaleZ = Math.max(0.02, maxZ - minZ);
      const cxOff = cutX - 0.0018;

      for (let i = 0; i < ring.length; i++) {
        const [y1, z1] = ring[i];
        const [y2, z2] = ring[(i + 1) % ring.length];
        const r1 = cutX - 0.0004 * Math.sin(i * 1.9);
        const r2 = cutX - 0.0004 * Math.sin(((i + 1) % ring.length) * 1.9);
        capPos.push(cxOff, cy, cz, r1, y1, z1, r2, y2, z2);
        capNorm.push(-1, 0, 0, -1, 0, 0, -1, 0, 0);
        capUv.push(
          0.5, 0.5,
          0.5 + (z1 - cz) / scaleZ, 0.5 + (y1 - cy) / scaleY,
          0.5 + (z2 - cz) / scaleZ, 0.5 + (y2 - cy) / scaleY
        );
      }

      const capGeo = new THREE.BufferGeometry();
      capGeo.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
      capGeo.setAttribute('normal', new THREE.Float32BufferAttribute(capNorm, 3));
      capGeo.setAttribute('uv', new THREE.Float32BufferAttribute(capUv, 2));
      capGeo.computeVertexNormals();
      capGeo.computeBoundingBox();
      capGeo.computeBoundingSphere();

      const capMesh = new THREE.Mesh(capGeo, crumbMat);
      capMesh.castShadow = true;
      capMesh.receiveShadow = true;
      grp.add(capMesh);
    }
  }

  return grp;
}

/** Exact tabletop height at world (x, z): embroidered runner surface vs bare walnut wood. */
function getTableSurfaceY(x, z) {
  const onRunner = Math.abs(x) <= 0.83 && z >= TABLE_Z - 0.185 && z <= TABLE_Z + 0.185;
  return onRunner ? RUNNER_Y : TABLE_Y;
}

const ASSET_MANIFEST = [
  { key: 'room', type: 'glb', url: vUrl('assets/models/room.glb'), label: 'Hanukkah Room Architecture' },
  { key: 'table', type: 'glb', url: vUrl('assets/models/table.glb'), label: 'Walnut Table & Embroidered Runner' },
  { key: 'hanukkiah', type: 'glb', url: vUrl('assets/models/hanukkiah.glb'), label: 'Sterling Silver Hanukkiah' },
  { key: 'hanukkiah_meta', type: 'json', url: vUrl('assets/models/hanukkiah_meta.json'), label: 'Candle Geometry Metadata' },
  { key: 'dreidel_large', type: 'glb', url: vUrl('assets/models/dreidel_large.glb'), label: 'Heirloom Filigree Dreidel' },
  { key: 'dreidel_blue', type: 'glb', url: vUrl('assets/models/dreidel_blue.glb'), label: 'Blue & Silver Dreidel' },
  { key: 'dreidel_wood', type: 'glb', url: vUrl('assets/models/dreidel_wood.glb'), label: 'Carved Wooden Dreidel' },
  { key: 'gelt', type: 'glb', url: vUrl('assets/models/gelt.glb'), label: 'Gold & Silver Chocolate Gelt' },
  { key: 'sufganiyot', type: 'glb', url: vUrl('assets/models/sufganiyot.glb'), label: 'Sufganiyot Porcelain Platter' },
  { key: 'latkes', type: 'glb', url: vUrl('assets/models/latkes.glb'), label: 'Crispy Potato Latkes, Sour Cream & Applesauce' },
  { key: 'kiddush_cup', type: 'glb', url: vUrl('assets/models/kiddush_cup.glb'), label: 'Sterling Silver Kiddush Cup' },
  { key: 'challah', type: 'glb', url: vUrl('assets/models/challah.glb'), label: 'Braided Challah & Embroidered Cover' },
  { key: 'votive', type: 'glb', url: vUrl('assets/models/votive.glb'), label: 'Cobalt & Silver Votive Candles' },
  { key: 'candle_box', type: 'glb', url: vUrl('assets/models/candle_box.glb'), label: 'Hanukkah Candle Box & Matches' },
  { key: 'star_wall', type: 'glb', url: vUrl('assets/models/star_wall.glb'), label: 'Star of David Wall Medallion' },
  { key: 'star_window', type: 'glb', url: vUrl('assets/models/star_window.glb'), label: 'Window Star of David Ornament' },
  { key: 'rebbe_portrait', type: 'glb', url: vUrl('assets/models/rebbe_portrait.glb'), label: 'Framed Portrait of the Lubavitcher Rebbe' },
  { key: 'jerusalem_sphere', type: 'glb', url: vUrl('assets/models/jerusalem_sphere.glb'), label: 'Frank Meisler Jerusalem Sphere' },
  { key: 'maccabees_book', type: 'glb', url: vUrl('assets/models/maccabees_book.glb'), label: 'The Book of the Maccabees' },
  { key: 'room_lightmap', type: 'texture', url: vUrl('assets/textures/room_lightmap.jpg'), label: 'Room GI/AO Lightmap', flipY: false },
  { key: 'table_lightmap', type: 'texture', url: vUrl('assets/textures/table_lightmap.jpg'), label: 'Table GI/AO Lightmap', flipY: false },
  { key: 'winter_backdrop', type: 'texture', url: vUrl('assets/textures/winter_night_backdrop.jpg'), label: 'Winter Night Sky Panorama', flipY: true },
];

const CAMERA_PRESETS = {
  overview: {
    pos: new THREE.Vector3(0.04, 1.40, 1.38),
    target: new THREE.Vector3(0.0, 1.04, -0.44),
  },
  hanukkiah: {
    pos: new THREE.Vector3(0.05, 1.11, 0.48),
    target: new THREE.Vector3(0.0, 0.97, -0.40),
  },
  dreidel: {
    pos: new THREE.Vector3(-0.34, 1.12, 0.52),
    target: new THREE.Vector3(-0.38, 0.80, -0.18),
  },
  feast: {
    pos: new THREE.Vector3(0.42, 1.18, 0.56),
    target: new THREE.Vector3(0.26, 0.79, -0.22),
  },
  window: {
    pos: new THREE.Vector3(-0.24, 1.24, 0.86),
    target: new THREE.Vector3(-0.04, 1.40, -1.44),
  },
};

// Interior camera containment bounds derived directly from build_room_table.py:
// Walls at X = ±2.80 m, front window wall at Z = -2.20 m (curtains/sconces to Z = -1.96 m),
// rear wall at Z = +2.60 m, floor Y = 0.00 m, ceiling Y = 2.90 m (crown molding to Y = 2.72 m).
// Margins (~24–36 cm) keep the camera's near-clip frustum (near = 0.08) strictly inside the room.
const ROOM_CAM_BOUNDS = {
  minX: -2.50,
  maxX: 2.50,
  minY: 0.22,
  maxY: 2.60,
  minZ: -1.84,
  maxZ: 2.36,
};

// Orbit target bounds inset >= 0.38 m (> controls.minDistance = 0.36 m) from all walls and
// outside the right-wall sideboard so every viewing ray has a clean positive interior distance.
const ROOM_TARGET_BOUNDS = {
  minX: -2.12,
  maxX: 2.00,
  minY: 0.30,
  maxY: 2.22,
  minZ: -1.46,
  maxZ: 1.98,
};

// Solid wall-side furniture clearance AABBs (right-wall walnut sideboard, designer lamp & Jerusalem Sphere)
const ROOM_CAM_OBSTACLES = [
  { minX: 2.10, maxX: 2.85, minY: -0.05, maxY: 0.94, minZ: -1.32, maxZ: 0.48 },
  { minX: 2.18, maxX: 2.85, minY: 0.80, maxY: 1.48, minZ: -1.18, maxZ: -0.58 },
  { minX: 2.18, maxX: 2.85, minY: 0.80, maxY: 1.16, minZ: -0.46, maxZ: -0.06 },
];

// Axial spin angle (radians) that puts each Hebrew letter facing straight UP
// when the dreidel topples sideways (+X tilt ~ 82.5 deg) onto the table!
const REBBE_QUOTES = [
  ['🕯️', 'The Lubavitcher Rebbe', '"A little bit of light dispels a great deal of darkness."'],
  ['✨', 'The Lubavitcher Rebbe', '"Every single candle we light adds warmth and goodness to the entire world."'],
  ['✡', 'The Lubavitcher Rebbe', '"Each night of Hanukkah we increase in light—always growing from strength to strength."'],
];

const DREIDEL_OUTCOMES = [
  { letter: 'נ', name: 'Nun (נ)', meaning: 'Nes — Nothing happens · "A great miracle happened there"', spinAngle: Math.PI },
  { letter: 'ג', name: 'Gimel (ג)', meaning: 'Gadol — Take the whole pot of gelt!', spinAngle: Math.PI / 2 },
  { letter: 'ה', name: 'Hey (ה)', meaning: 'Hayah — Take half the pot!', spinAngle: 0 },
  { letter: 'ש', name: 'Shin (ש)', meaning: 'Sham — Put one piece of gelt in the pot', spinAngle: -Math.PI / 2 },
];

/**
 * Build a rich procedural warm-room + cool-winter-window PMREM environment map
 * so sterling silver, cobalt enamel, wine, and gold foil gelt gleam with photographic reflections.
 */
function buildHanukkahEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileCubemapShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x060a14);

  // High-contrast warm-lit interior studio box so polished sterling silver gleams brightly with rich depth!
  const roomBox = new THREE.Mesh(
    new THREE.BoxGeometry(10, 6, 10),
    new THREE.MeshBasicMaterial({ color: 0x242c42, side: THREE.BackSide })
  );
  envScene.add(roomBox);

  const addPanel = (w, h, color, pos, rotY = 0) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.rotation.y = rotY;
    envScene.add(m);
  };

  // Broad warm golden horizon & candlelight softboxes (so curved silver goblets & branches gleam sterling silver!)
  addPanel(5.2, 1.4, new THREE.Color(2.4, 1.75, 0.95), [0.0, 1.0, 4.4], Math.PI);
  addPanel(2.8, 0.85, new THREE.Color(3.6, 2.45, 1.15), [0.4, 1.45, 4.3], Math.PI);
  addPanel(1.6, 2.8, new THREE.Color(2.6, 1.85, 0.98), [-4.4, 1.4, 1.0], Math.PI * 0.62);
  addPanel(1.6, 2.8, new THREE.Color(2.6, 1.85, 0.98), [4.4, 1.4, 1.0], -Math.PI * 0.62);
  // Crisp thin specular hot-bars for razor-sharp metallic highlights on carved silver!
  addPanel(0.35, 3.2, new THREE.Color(5.5, 4.2, 2.4), [-2.8, 1.6, 3.4], Math.PI * 0.78);
  addPanel(0.35, 3.2, new THREE.Color(5.5, 4.2, 2.4), [2.8, 1.6, 3.4], -Math.PI * 0.78);
  // Cool sapphire winter night window reflection behind menorah (subtle realistic rim-light on silver edges!)
  addPanel(2.8, 2.2, new THREE.Color(0.55, 0.85, 1.55), [0, 1.6, -4.6], 0);
  // Soft warm overhead ceiling reflection
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(6.5, 6.5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.60, 0.48), side: THREE.DoubleSide })
  );
  ceil.position.set(0, 2.95, 0);
  ceil.rotation.x = Math.PI / 2;
  envScene.add(ceil);

  const rt = pmrem.fromScene(envScene, 0.022);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Bind deduplicated shared textures (#1), clear constant-1.0 metalnessMap on grayscale roughness
 * maps (#7), downgrade unused/low-clearcoat MeshPhysicalMaterial to MeshStandardMaterial, and
 * deduplicate identical materials across loaded GLBs (#6) — zero pixel/visual loss!
 */
/**
 * Compute a lightweight material feature signature matching Three.js's WebGLProgram cache inputs
 * so streaming & catch-up warmup only call renderer.compile() once per distinct shader permutation.
 */
function getMaterialShaderKey(m, receiveShadow = true) {
  if (!m) return '';
  return [
    m.type,
    receiveShadow ? 'rs' : '',
    m.map ? 'map' : '',
    m.normalMap ? 'nrm' : '',
    m.roughnessMap ? 'rgh' : '',
    m.metalnessMap ? 'mtl' : '',
    m.aoMap ? 'ao' : '',
    m.lightMap ? `lm${m.lightMap.channel || 0}` : '',
    m.emissiveMap ? 'em' : '',
    m.bumpMap ? 'bmp' : '',
    m.alphaMap ? 'am' : '',
    m.transparent ? 'tr' : '',
    m.alphaTest > 0 ? 'at' : '',
    m.vertexColors ? 'vc' : '',
    m.side,
    m.clearcoat > 0 ? 'cc' : '',
    m.sheen > 0 ? 'sh' : '',
    m.transmission > 0 ? 'tx' : '',
    m.iridescence > 0 ? 'ir' : '',
    m.flatShading ? 'fs' : '',
    m.isShaderMaterial ? m.uuid : '',
  ].join('|');
}

function harvestGLTFSharedTextures(gltf, sharedTex) {
  if (!gltf || !gltf.scene) return;
  const collectTex = (t) => {
    if (t && t.isTexture && t.name && !sharedTex.has(t.name)) {
      sharedTex.set(t.name, t);
    }
  };
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m) continue;
      collectTex(m.map);
      collectTex(m.normalMap);
      collectTex(m.roughnessMap);
      collectTex(m.metalnessMap);
    }
  });
}

function hasUnresolvedSharedTextures(m, sharedTex) {
  const st = m && m.userData && m.userData.sharedTextures;
  if (!st) return false;
  if (st.map && !sharedTex.has(st.map.key)) return true;
  if (st.normalMap && !sharedTex.has(st.normalMap.key)) return true;
  if (st.roughnessMap && !sharedTex.has(st.roughnessMap.key)) return true;
  return false;
}

function optimizeSingleGLTF(gltf, sharedTex, converted) {
  if (!gltf || !gltf.scene) return;
  const convertMat = (m) => {
    if (!m) return m;
    if (converted.has(m.uuid)) return converted.get(m.uuid);

    let changed = false;
    // #1: Re-attach deduplicated shared textures (reusing the exact same GPU THREE.Texture instance!)
    const st = m.userData && m.userData.sharedTextures;
    if (st) {
      if (st.map && sharedTex.has(st.map.key) && m.map !== sharedTex.get(st.map.key)) {
        m.map = sharedTex.get(st.map.key);
        changed = true;
      }
      if (st.normalMap && sharedTex.has(st.normalMap.key) && m.normalMap !== sharedTex.get(st.normalMap.key)) {
        m.normalMap = sharedTex.get(st.normalMap.key);
        const sc = typeof st.normalMap.scale === 'number' ? st.normalMap.scale : 1.0;
        m.normalScale = new THREE.Vector2(sc, sc);
        changed = true;
      }
      if (st.roughnessMap && sharedTex.has(st.roughnessMap.key) && m.roughnessMap !== sharedTex.get(st.roughnessMap.key)) {
        m.roughnessMap = sharedTex.get(st.roughnessMap.key);
        if (st.roughnessMap.roughnessOnly) {
          m.metalnessMap = null;
        }
        changed = true;
      }
    }

    // #7: Grayscale roughness maps had constant B=255 (metalnessMap * 1.0 no-op); clear metalnessMap cleanly
    if (m.userData && m.userData.roughnessOnly && m.metalnessMap) {
      m.metalnessMap = null;
      changed = true;
    }

    // #6: Keep MeshPhysicalMaterial strictly where sheen, transmission, or high-gloss clearcoat (>= 0.40) is visible
    let out = m;
    if (
      m.isMeshPhysicalMaterial &&
      !(m.sheen > 0) &&
      !(m.transmission > 0) &&
      !(m.iridescence > 0) &&
      !((m.clearcoat || 0) >= 0.40)
    ) {
      const subtleCoat = m.clearcoat || 0;
      const adjRough = m.metalness < 0.5 && subtleCoat >= 0.15
        ? Math.max(0.06, m.roughness - 0.03)
        : m.roughness;
      out = new THREE.MeshStandardMaterial({
        name: m.name,
        color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
        map: m.map || null,
        normalMap: m.normalMap || null,
        normalScale: m.normalScale ? m.normalScale.clone() : new THREE.Vector2(1, 1),
        roughness: adjRough,
        roughnessMap: m.roughnessMap || null,
        metalness: m.metalness,
        metalnessMap: m.metalnessMap || null,
        aoMap: m.aoMap || null,
        aoMapIntensity: m.aoMapIntensity,
        emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0x000000),
        emissiveMap: m.emissiveMap || null,
        emissiveIntensity: m.emissiveIntensity,
        bumpMap: m.bumpMap || null,
        bumpScale: m.bumpScale,
        alphaMap: m.alphaMap || null,
        transparent: m.transparent,
        opacity: m.opacity,
        alphaTest: m.alphaTest,
        side: m.side,
        depthWrite: m.depthWrite,
        depthTest: m.depthTest,
        vertexColors: m.vertexColors,
        envMapIntensity: m.envMapIntensity,
      });
      out.userData = { ...(m.userData || {}) };
      m.dispose();
      changed = true;
    }

    if (changed) {
      out.needsUpdate = true;
    }
    converted.set(m.uuid, out);
    converted.set(out.uuid, out);
    return out;
  };

  gltf.scene.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(convertMat);
    } else {
      obj.material = convertMat(obj.material);
    }
  });
}

function optimizeLoadedAssets(assets, sharedTex = new Map()) {
  // Pass 1: harvest canonical shared textures from primary owner GLBs
  for (const gltf of Object.values(assets.models || {})) {
    harvestGLTFSharedTextures(gltf, sharedTex);
  }
  // Pass 2: apply conversions across all loaded GLBs (idempotent for already-streamed materials!)
  const converted = new Map();
  for (const gltf of Object.values(assets.models || {})) {
    optimizeSingleGLTF(gltf, sharedTex, converted);
  }
}

class HanukkahApp {
  constructor() {
    this.canvas = document.getElementById('scene-canvas');
    this.overlay = document.getElementById('loading-overlay');
    this.hud = document.getElementById('hud');
    this.btnCancel = document.getElementById('btn-cancel');
    this.btnRetry = document.getElementById('btn-retry');
    this.progressFill = document.getElementById('progress-fill');
    this.progressTrack = document.getElementById('progress-track');
    this.loadingStatus = document.getElementById('loading-status');
    this.loadingDetail = document.getElementById('loading-detail');
    this.loadingPct = document.getElementById('loading-pct');

    this.loader = new GatedAssetLoader(ASSET_MANIFEST);
    this.isLoaded = false;
    this.loadSessionId = 0;
    this.mode = 'auto'; // 'auto' or 'manual'
    this.activeNight = 0; // 0..8 (0 = shamash only)
    this.nowOverride = null;
    this.calendarInfo = computeHanukkahNight(new Date());
    this.previewYear = this.calendarInfo.seasonYear;
    const loadingTitle = document.getElementById('loading-title');
    if (loadingTitle) {
      loadingTitle.textContent = `Hanukkah ${this.previewYear}`;
    }

    // Scene references populated at t=0 (renderer/PMREM/lights) and as assets stream in
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this._graphicsBooted = false;
    this._resizeBound = false;
    this._uploadedTextures = new WeakSet();
    this._finalizedPrograms = new WeakSet();
    this._compiledShaderKeys = new Set();
    this._prewarmResources = null;
    this._streamState = null;
    this.flameRig = null;
    this.waxDrips = null;
    this.winterExterior = null;
    this.candleMeshes = []; // 1..8 (index 0 = Night 1 rightmost .. index 7 = Night 8 leftmost)
    this.wickMeshes = [];
    this.candleFlames = [];
    this.shamashFlame = null;
    this.votiveFlames = [];
    this.lights = {};
    this.windowStar = null;
    this.jerusalemSphereRoot = null;
    this.jerusalemSphereCity = null;
    this.jerusalemSphereSpinning = false;
    this.jerusalemSphereSpeed = 0.0;
    this.maccabeesBookRoot = null;
    this.maccabeesStory = null;
    this.preStoryCamState = null;

    // Camera transition & room-containment auto-zoom state
    this.camLerp = null;
    this.userDesiredDist = CAMERA_PRESETS.overview.pos.distanceTo(CAMERA_PRESETS.overview.target);
    this.lastAppliedDist = this.userDesiredDist;
    this._camOffset = new THREE.Vector3();
    this._camDir = new THREE.Vector3();
    this._camClampedTarget = new THREE.Vector3();
    this._camTargetDelta = new THREE.Vector3();

    // Interactive playable dreidels scattered across the table (2-node gyroscopic rig: pivot + spinNode)
    this.primaryDreidel = null;
    this.interactiveDreidels = []; // [{ pivot, spinNode, baseX, baseY, baseZ, fallen }]
    this.dreidelSpin = {
      active: false,
      rig: null,
      time: 0,
      duration: 3.4,
      wasFallen: false,
      startTilt: 0,
      startPrecession: 0,
      endPrecession: 0,
      startSpin: 0,
      targetSpin: 0,
      outcome: null,
    };
    this.toastTimer = null;
    this._toastAnchor = null;
    this.hanukkiahRoot = null;
    this.rebbePortraitRoot = null;

    // Interactive sufganiyot bite states + latkes + oozing jam drips & kiddush cup wine sip state
    this.sufganiyotItems = []; // [{ id, states: [obj0..obj3], state: 0..4, popTimer: 0, drips: [] }]
    this.sufganiyotRoot = null;
    this.sufganiyotPlatter = null;
    this.latkeItems = []; // [{ id, mesh, sourCream, applesauce, eaten: false, topping: null }]
    this.latkesRoot = null;
    this.challahRoot = null;
    this.challahBoardMesh = null;
    this.challahLoafGroup = null;
    this.challahStates = [];     // 0 = whole loaf .. 3 = last braided heel (4 = all eaten)
    this.challahBiteState = 0;   // 0..4
    this.challahCrumbPieces = [];
    this.challahCrustMat = null;
    this.challahCrumbMat = null;
    this.challahHovered = false;
    this.challahHoverGlow = 0;
    this.challahPopTimer = 0;
    this.jamDrips = []; // active oozing strawberry jam tendrils
    this.jamDripMat = null;
    this.kiddushRoot = null;
    this.wineLevels = {}; // { 1: mesh, 2: mesh, 3: mesh, 4: mesh }
    this.wineLevel = 4;   // 4 = full .. 0 = empty
    this.wineSipAnim = 0;

    // All-room object interactivity states
    this.sfx = new RoomSoundEffects();
    this.geltCoins = []; // [{ mesh, basePos, baseRot, spinTimer, spinDur, spinAxis, flipDir }]
    this.geltPouch = null;
    this.geltPouchJiggle = 0;
    this.dreidelLarge = null;
    this.dreidelLargeSpin = 0;
    this.challahCover = null;
    this.challahUncovered = false;
    this.challahCoverLerp = 0; // 0 = draped, 1 = lifted/uncovered
    this.challahCoverBasePos = null;
    this.starWallR = null;
    this.starWallSpin = 0;
    this.windowStarSpinVel = 0;
    this.windowStarReturn = null;
    this.curtains = [];
    this.curtainPanels = [];
    this.roomLightsOff = false;
    this.lightsOffBlend = 0.0; // 0 = room electric lights on, 1 = pure candlelight mode
    this.roomLightmapMats = [];
    this.tableLightmapMats = [];
    this.lampShadeMaterials = [];
    this.rebbeSpeechActive = false;
    this.matchStrike = null;
    this.candleBoxRoot = null;
    this.interactiveRegistry = []; // [{ root, type, data }]

    // Subtle traditional Hanukkah music player (starts on first click/tap anywhere, toggleable on/off)
    this.musicPlayer = new HanukkahMusicPlayer((state) => this.updateMusicHUD(state));
    this.musicFirstTouchHandled = false;
    this.bindFirstTouchMusic();

    this.clock = new THREE.Clock();

    this.bindLoadingUI();
    this.startLoad();

    // Expose clean API for automated verification & date inspection
    window.hanukkahApp = {
      computeNight: (dateInput) => computeHanukkahNight(dateInput ? new Date(dateInput) : this.getEffectiveNow()),
      getSchedule: (year) => getHanukkahSchedule(year || this.previewYear),
      setYear: (year, instant = false) => this.selectYear(year, { instant }),
      setNight: (n, instant = false) => this.selectNight(n, { instant }),
      setAutoNight: () => this.selectAutoNight(),
      setCamera: (preset, instant = false) => this.goToCamera(preset, instant),
      spinDreidel: () => this.triggerDreidelSpin(),
      biteSufganiyah: (idx = 4) => this.biteSufganiyah(idx),
      sipWine: () => this.sipKiddushWine(),
      spinCoin: (idx = 0) => this.spinGeltCoin(idx),
      toggleChallahCover: () => this.toggleChallahCover(),
      eatChallahBite: () => this.eatChallahBite(),
      refillChallah: () => this.refillChallahIfEmpty(),
      toggleRebbeSpeech: () => this.toggleRebbeSpeech(),
      stopRebbeSpeech: () => this.stopRebbeSpeech(true),
      toggleCurtain: (idx = 0) => (this.curtainPanels[idx] ? this.curtainPanels[idx].toggle() : null),
      toggleJerusalemSphere: () => this.toggleJerusalemSphere(),
      toggleRoomLamps: () => this.toggleRoomLamps(),
      toggleMusic: () => this.musicPlayer.toggle(),
      nextTrack: () => this.musicPlayer.nextTrack(),
      getState: () => ({
        isLoaded: this.isLoaded,
        mode: this.mode,
        activeNight: this.activeNight,
        previewYear: this.previewYear,
        calendar: this.calendarInfo,
        musicPlaying: this.musicPlayer.isPlaying,
        musicTrack: this.musicPlayer.currentTrack.title,
        rebbeSpeaking: Boolean(this.rebbeSpeechActive || this.sfx.isRebbeSpeaking()),
        curtainsClosed: this.curtainPanels.map((p) => p.isClosed),
        jerusalemSphereSpinning: this.jerusalemSphereSpinning,
        roomLightsOff: this.roomLightsOff,
        isShabbat: isShabbatForSelection(this.activeNight, this.mode, this.getEffectiveNow(), this.previewYear),
        wineLevel: this.wineLevel,
        sufganiyotStates: this.sufganiyotItems.map((s) => s.state),
        latkesRemaining: this.latkeItems.filter((l) => !l.eaten).length,
        challahVisible: Boolean(this.challahRoot && this.challahRoot.visible),
        challahUncovered: this.challahUncovered,
        challahBiteState: this.challahBiteState,
        challahHovered: this.challahHovered,
        geltCoinCount: this.geltCoins.length,
        interactiveObjectCount: this.interactiveRegistry.length,
        windowStarRotationY: this.windowStar ? this.windowStar.rotation.y : 0,
        windowStarSpinVel: this.windowStarSpinVel,
        windowStarReturning: Boolean(this.windowStarReturn),
      }),
    };
  }

  bindFirstTouchMusic() {
    // Music is ON by default: tryAutoplay() runs once the room is fully loaded, and this unlocks
    // playback on the first user gesture (pointer/touch/click/key) if the browser still blocks autoplay.
    const onFirstGesture = (e) => {
      if (!this.isLoaded) return;
      if (!this.musicPlayer.isPlaying || this.musicPlayer.schedulerRunning) {
        cleanup();
        return;
      }
      // If the user explicitly clicked the Music toggle to turn it off, let its click handler turn it off
      if (e.target && e.target.closest && (e.target.closest('#btn-music') || e.target.closest('#btn-cancel'))) {
        return;
      }
      this.musicPlayer.unlockFromGesture().then(() => {
        if (this.musicPlayer.schedulerRunning || !this.musicPlayer.isPlaying) {
          cleanup();
        }
      });
    };

    const cleanup = () => {
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('touchstart', onFirstGesture, true);
      window.removeEventListener('click', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
    };

    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('click', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
  }

  bindLoadingUI() {
    if (this.btnCancel) {
      this.btnCancel.addEventListener('click', () => {
        this.loadSessionId += 1;
        this.loader.cancel();
        this._streamState = null;
        if (this.loadingStatus) {
          this.loadingStatus.textContent = 'Loading cancelled. Click Retry Load whenever you are ready.';
          this.loadingStatus.classList.add('error');
        }
        this.btnCancel.hidden = true;
        if (this.btnRetry) this.btnRetry.hidden = false;
      });
    }

    if (this.btnRetry) {
      this.btnRetry.addEventListener('click', () => {
        this.startLoad();
      });
    }
  }

  /**
   * Idempotent t=0 GPU bootstrap: creates WebGLRenderer, procedural PMREM environment,
   * camera/controls, and the full 8-light rig immediately in parallel with asset downloads
   * so shader compilation & texture uploads can start before the slow 4+ MB GLBs arrive.
   */
  bootGraphicsIfNeeded() {
    if (this._graphicsBooted && this.renderer && this.scene && this.camera) {
      // On Retry after a mid-init Cancel, clear any partially-added scene objects while keeping the 8 lights
      const keepLights = new Set(Object.values(this.lights || {}));
      if (this.lights && this.lights.moonLight && this.lights.moonLight.target) {
        keepLights.add(this.lights.moonLight.target);
      }
      for (const child of this.scene.children.slice()) {
        if (!keepLights.has(child)) {
          this.scene.remove(child);
        }
      }
      return;
    }

    // 1. Renderer setup — photorealistic ACES Filmic tone mapping + PCF Soft Shadows
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // 2. Scene & procedural PMREM Environment IBL (zero asset dependencies!)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060b18);
    this.scene.environment = buildHanukkahEnvironment(this.renderer);
    this.scene.environmentIntensity = 1.05;

    // 3. Camera & Damped OrbitControls
    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.08, 30);
    this.updateCameraProjection();
    this.camera.position.copy(CAMERA_PRESETS.overview.pos);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.target.copy(CAMERA_PRESETS.overview.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 0.36;
    this.controls.maxDistance = 3.20;
    this.controls.maxPolarAngle = Math.PI * 0.54;
    this.controls.minPolarAngle = 0.22;
    this.controls.minAzimuthAngle = -Infinity;
    this.controls.maxAzimuthAngle = Infinity;
    this.controls.panSpeed = 0.55;
    this.controls.addEventListener('start', () => {
      this.camLerp = null; // user takes over smoothly
    });
    this.controls.update();
    this.enforceCameraInsideRoom(0, true);

    // 4. Full 8-light rig (zero asset dependencies — establishes exact shader light defines at t=0!)
    this.setupLighting();

    if (!this._resizeBound) {
      this._resizeBound = true;
      window.addEventListener('resize', () => this.onResize());
    }
    this._graphicsBooted = true;
  }

  disposePrewarmResources() {
    const pw = this._prewarmResources;
    if (!pw) return;
    this._prewarmResources = null;
    try {
      if (pw.geo) pw.geo.dispose();
      for (const m of pw.mats || []) m.dispose();
      for (const t of pw.texs || []) t.dispose();
    } catch (_) {
      // ignore cleanup errors on context loss
    }
  }

  /**
   * Pre-warm the top canonical Hanukkah PBR & shadow shader permutations at t=0 while the
   * 22.4 MB asset bundle is downloading. Keeps dummy materials alive until real scene meshes
   * bind those programs so Three.js's program refcount never prematurely deletes them.
   */
  async prewarmCanonicalShaders(loadId) {
    if (!this.renderer || !this.scene || !this.camera) return;
    const isAborted = () => loadId !== this.loadSessionId;
    if (this._prewarmResources) return; // already pre-warmed (e.g. on Retry)

    // Single 1-triangle geometry carrying BOTH uv and uv1 (exact match for lightMap channel=1)
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0]), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2));
    geo.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2));

    const makeDummyTex = (colorSpace, channel = 0) => {
      const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
      t.colorSpace = colorSpace;
      t.channel = channel;
      t.needsUpdate = true;
      this.renderer.initTexture(t);
      return t;
    };
    const texSrgb = makeDummyTex(THREE.SRGBColorSpace, 0);
    const texLinear = makeDummyTex(THREE.NoColorSpace, 0);
    const texLightMap = makeDummyTex(THREE.SRGBColorSpace, 1);

    // Top canonical PBR feature combinations used across the Hanukkah room (verified via program audit)
    const mats = [
      // 1. Bare MeshStandardMaterial (DoubleSide, receiveShadow — 51 materials!)
      new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }),
      // 2. Standard + map (8 materials)
      new THREE.MeshStandardMaterial({ map: texSrgb, side: THREE.DoubleSide }),
      // 3. Standard + map + normalMap + roughnessMap (5 materials)
      new THREE.MeshStandardMaterial({ map: texSrgb, normalMap: texLinear, roughnessMap: texLinear, side: THREE.DoubleSide }),
      // 4. Standard + map + normalMap (3 materials)
      new THREE.MeshStandardMaterial({ map: texSrgb, normalMap: texLinear, side: THREE.DoubleSide }),
      // 5. Standard + normalMap + roughnessMap (3 materials)
      new THREE.MeshStandardMaterial({ normalMap: texLinear, roughnessMap: texLinear, side: THREE.DoubleSide }),
      // 6. Standard + map + normalMap + roughnessMap + lightMap(uv1) (room floor/wood)
      new THREE.MeshStandardMaterial({ map: texSrgb, normalMap: texLinear, roughnessMap: texLinear, lightMap: texLightMap, side: THREE.DoubleSide }),
      // 7. Standard + normalMap + roughnessMap + lightMap(uv1) (room plaster walls)
      new THREE.MeshStandardMaterial({ normalMap: texLinear, roughnessMap: texLinear, lightMap: texLightMap, side: THREE.DoubleSide }),
      // 8. Physical + clearcoat (10+ enamel, ceramic, jam, wine materials!)
      new THREE.MeshPhysicalMaterial({ clearcoat: 0.85, side: THREE.DoubleSide }),
      // 9. Standard + transparent (27 wax/candle materials, FrontSide)
      new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.9, side: THREE.FrontSide }),
    ];
    const shadowMats = [
      // 10. Shadow-map depth & distance shaders (compiled against a 1x1 linear RT to match WebGLShadowMap's exact cacheKey!)
      new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }),
      new THREE.MeshDistanceMaterial(),
    ];

    this._prewarmResources = { geo, mats: [...mats, ...shadowMats], texs: [texSrgb, texLinear, texLightMap] };

    const gl = this.renderer.getContext();
    const hasParallel = Boolean(gl && gl.getExtension('KHR_parallel_shader_compile'));
    let sliceStart = performance.now();
    let newSinceYield = 0;

    for (let i = 0; i < mats.length; i++) {
      if (isAborted()) return;
      const m = mats[i];
      const key = getMaterialShaderKey(m, true);
      if (this._compiledShaderKeys.has(key)) continue;

      const mesh = new THREE.Mesh(geo, m);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      const before = (this.renderer.info.programs || []).length;
      this.renderer.compile(mesh, this.camera, this.scene);
      const added = (this.renderer.info.programs || []).length - before;
      this._compiledShaderKeys.add(key);

      if (added > 0) newSinceYield += added;
      const shouldYield = hasParallel
        ? newSinceYield >= 2 || performance.now() - sliceStart >= 8
        : added > 0 || performance.now() - sliceStart >= 8;
      if (shouldYield) {
        await yieldMainThread();
        newSinceYield = 0;
        sliceStart = performance.now();
      }
    }

    // Pre-compile shadow-map distanceRGBA & depth programs using a 1x1 linear render target (exact WebGLShadowMap key!)
    if (!isAborted()) {
      const shadowRT = new THREE.WebGLRenderTarget(1, 1, {
        colorSpace: THREE.ColorManagement.workingColorSpace,
      });
      const prevRT = this.renderer.getRenderTarget();
      const prevTM = this.renderer.toneMapping;
      try {
        this.renderer.setRenderTarget(shadowRT);
        this.renderer.toneMapping = THREE.NoToneMapping;
        for (const sm of shadowMats) {
          if (isAborted()) break;
          const mesh = new THREE.Mesh(geo, sm);
          this.renderer.compile(mesh, this.camera, this.scene);
        }
      } finally {
        this.renderer.toneMapping = prevTM;
        this.renderer.setRenderTarget(prevRT);
        shadowRT.dispose();
      }
      await yieldMainThread();
    }
  }

  /**
   * Stream-upload textures and progressively compile materials for each asset the instant
   * it finishes downloading/decoding, overlapping GPU work behind slower 4+ MB GLB fetches.
   */
  enqueueStreamWarmup(item, asset, loadId) {
    const st = this._streamState;
    if (!st || st.loadId !== loadId || loadId !== this.loadSessionId) return;
    st.queue.push({ item, asset });
    if (!st.draining) {
      st.drainPromise = this._drainStreamQueue(st);
    }
  }

  async _drainStreamQueue(st) {
    st.draining = true;
    const isAborted = () => st.loadId !== this.loadSessionId;
    try {
      // Wait for t=0 graphics boot (and t=0 canonical prewarm) to be ready before uploading/compiling
      if (st.bootPromise) {
        await st.bootPromise;
      }
      if (isAborted() || !this.renderer || !this.scene || !this.camera) return;

      const gl = this.renderer.getContext();
      const hasParallel = Boolean(gl && gl.getExtension('KHR_parallel_shader_compile'));

      while (st.queue.length > 0) {
        if (isAborted()) return;
        const { item, asset } = st.queue.shift();

        if (item.type === 'texture' && asset && asset.isTexture) {
          if (item.key === 'room_lightmap' || item.key === 'table_lightmap') {
            asset.channel = 1;
            asset.wrapS = THREE.ClampToEdgeWrapping;
            asset.wrapT = THREE.ClampToEdgeWrapping;
            asset.needsUpdate = true;
          }
          if (!this._uploadedTextures.has(asset)) {
            this.renderer.initTexture(asset);
            this._uploadedTextures.add(asset);
            await yieldMainThread();
          }
          continue;
        }

        if (item.type === 'glb' && asset && asset.scene) {
          // 1. Harvest canonical shared textures & apply per-GLB material optimizations
          harvestGLTFSharedTextures(asset, st.sharedTex);
          optimizeSingleGLTF(asset, st.sharedTex, st.converted);

          // 2. Collect unique unuploaded textures + 1 representative mesh per unseen shader signature
          const texBatch = [];
          const meshBatch = [];
          const isPortrait = item.key === 'rebbe_portrait';
          const mayUseLightmap = item.key === 'room' || item.key === 'table';

          asset.scene.traverse((obj) => {
            if (!obj.isMesh || !obj.material) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            let needsCompile = false;
            const isWindowGlass = obj.name && obj.name.includes('Window_Glass');
            const isWine = obj.name && obj.name.includes('KosherWine_Level');
            const isBakedCover = obj.name && obj.name.includes('Challah_Cover');
            const finalReceiveShadow = !isPortrait && !isWindowGlass && !isWine;
            if (finalReceiveShadow) {
              obj.receiveShadow = true;
            }

            for (const m of mats) {
              if (!m) continue;
              for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap', 'lightMap']) {
                const t = m[k];
                if (t && t.isTexture && !this._uploadedTextures.has(t)) {
                  this._uploadedTextures.add(t);
                  texBatch.push(t);
                }
              }
              // Skip meshes whose final material will be replaced, mutated, or lightmap-bound in initScene
              if (isWindowGlass || isWine || isBakedCover || mayUseLightmap) continue;
              if (m.name && m.name.includes('MeislerGoldSignature')) continue;
              if (hasUnresolvedSharedTextures(m, st.sharedTex)) continue;
              const sig = getMaterialShaderKey(m, obj.receiveShadow);
              if (!this._compiledShaderKeys.has(sig)) {
                this._compiledShaderKeys.add(sig);
                needsCompile = true;
              }
            }
            if (needsCompile) meshBatch.push(obj);
          });

          // 3. Time-sliced texture uploads (8 ms budget via MessageChannel)
          let sliceStart = performance.now();
          for (const tex of texBatch) {
            if (isAborted()) return;
            this.renderer.initTexture(tex);
            if (performance.now() - sliceStart >= 8) {
              await yieldMainThread();
              sliceStart = performance.now();
            }
          }

          // 4. Time-sliced progressive shader compilation
          let newSinceYield = 0;
          sliceStart = performance.now();
          for (const mesh of meshBatch) {
            if (isAborted()) return;
            const before = (this.renderer.info.programs || []).length;
            this.renderer.compile(mesh, this.camera, this.scene);
            const added = (this.renderer.info.programs || []).length - before;
            if (added > 0) newSinceYield += added;
            const shouldYield = hasParallel
              ? newSinceYield >= 2 || performance.now() - sliceStart >= 8
              : added > 0 || performance.now() - sliceStart >= 8;
            if (shouldYield) {
              await yieldMainThread();
              newSinceYield = 0;
              sliceStart = performance.now();
            }
          }
        }
      }
    } finally {
      st.draining = false;
    }
  }

  async drainStreamWarmup(loadId) {
    const st = this._streamState;
    if (!st || st.loadId !== loadId) return;
    while (st.drainPromise || st.queue.length > 0) {
      if (loadId !== this.loadSessionId) return;
      if (!st.draining && st.queue.length > 0) {
        st.drainPromise = this._drainStreamQueue(st);
      }
      if (st.drainPromise) {
        const p = st.drainPromise;
        await p;
        if (st.drainPromise === p) st.drainPromise = null;
      } else {
        break;
      }
    }
  }

  async startLoad() {
    const loadId = ++this.loadSessionId;
    this.loadingStatus.classList.remove('error');
    this.loadingStatus.textContent = 'Loading 3D room, sterling silver hanukkiah & Judaica…';
    this.btnCancel.hidden = false;
    this.btnRetry.hidden = true;
    this.updateProgress({ completed: 0, total: ASSET_MANIFEST.length, pct: 0, label: 'Initializing…' });

    const streamState = {
      loadId,
      queue: [],
      draining: false,
      drainPromise: null,
      bootPromise: null,
      sharedTex: new Map(),
      converted: new Map(),
    };
    this._streamState = streamState;

    try {
      // 1. Fire all 22 network downloads IMMEDIATELY at t=0 so HTTP & Draco workers start with zero delay!
      const downloadPromise = this.loader.loadAll(
        (p) => this.updateProgress(p),
        (item, asset) => this.enqueueStreamWarmup(item, asset, loadId)
      );

      // 2. In parallel with download, boot WebGLRenderer + PMREM + 8-light rig and pre-warm top canonical shaders!
      streamState.bootPromise = (async () => {
        await yieldMainThread();
        if (loadId !== this.loadSessionId) return;
        this.bootGraphicsIfNeeded();
        await yieldMainThread();
        if (loadId !== this.loadSessionId) return;
        await this.prewarmCanonicalShaders(loadId);
      })();

      const [assets] = await Promise.all([downloadPromise, streamState.bootPromise]);
      if (loadId !== this.loadSessionId) return;

      await this.drainStreamWarmup(loadId);
      if (loadId !== this.loadSessionId) return;

      this.loadingStatus.textContent = 'Assembling lighting & shaders…';
      await yieldPaintTurn();
      if (loadId !== this.loadSessionId) return;

      await this.initScene(assets, loadId, streamState.sharedTex);
      if (loadId !== this.loadSessionId) return;

      this._streamState = null;
      this.isLoaded = true;
      this.revealScene();
      if (this.musicPlayer.isPlaying) {
        this.musicPlayer.tryAutoplay();
      }
    } catch (err) {
      this._streamState = null;
      if (err && err.name === 'AbortError') {
        return; // already handled by Cancel button
      }
      console.error('[Hanukkah 3D] Asset loading failed:', err);
      this.loadingStatus.textContent = `Load failed: ${err?.message || 'Network error'}`;
      this.loadingStatus.classList.add('error');
      this.btnCancel.hidden = true;
      this.btnRetry.hidden = false;
    }
  }

  updateProgress({ completed, total, pct, label }) {
    this.progressFill.style.width = `${pct}%`;
    this.progressTrack.setAttribute('aria-valuenow', String(pct));
    this.loadingDetail.textContent = `${completed} / ${total} assets · ${label}`;
    this.loadingPct.textContent = `${pct}%`;
  }

  revealScene() {
    this.canvas.classList.add('ready');
    this.overlay.classList.add('dismissed');
    if (!this.suppressInitialHud) {
      this.hud.classList.remove('hidden');
    }
    this.clock.start();
    // Defer the first live render to the next animation frame so overlay dismissal paints cleanly first;
    // dispose dummy pre-warm materials right after Frame 1 so both main-pass and shadow-pass programs keep refcounts!
    requestAnimationFrame(() => {
      this.animate();
      this.disposePrewarmResources();
    });

    // On non-Shabbat loads, gently pre-settle the hidden challah cover off the load path in tiny idle slices
    if (this.challahCloth && !this.challahCloth.preSettled) {
      window.setTimeout(() => {
        if (this.challahCloth && !this.challahCloth.preSettled) {
          this.challahCloth.preSettleAsync({ budgetMs: 8, yieldDelayMs: 16 });
        }
      }, 600);
    }
  }

  async warmUpShadersAndTextures(loadId) {
    if (!this.renderer || !this.scene || !this.camera) return;
    const isAborted = () => loadId !== this.loadSessionId;

    // 1. Collect any textures not already uploaded during streaming, plus 1 rep mesh per unique material
    const textures = new Set();
    const repMeshes = [];
    const opaqueRepMeshes = [];
    let hasTransmissive = false;
    const seenMaterials = new Set();
    this.scene.traverse((obj) => {
      if (!(obj.isMesh || obj.isPoints || obj.isLine || obj.isSprite) || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      let hasNewMat = false;
      let hasOpaqueNewMat = false;
      for (const m of mats) {
        if (!m) continue;
        if (m.transmission > 0) hasTransmissive = true;
        if (!seenMaterials.has(m.uuid)) {
          seenMaterials.add(m.uuid);
          hasNewMat = true;
          if (!m.transparent && !(m.transmission > 0)) {
            hasOpaqueNewMat = true;
          }
        }
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap', 'lightMap']) {
          const t = m[k];
          if (t && t.isTexture && !this._uploadedTextures.has(t)) textures.add(t);
        }
      }
      if (hasNewMat) repMeshes.push(obj);
      if (hasOpaqueNewMat) opaqueRepMeshes.push(obj);
    });

    // Upload remaining textures progressively (time-sliced 8 ms budget via MessageChannel — zero 4 ms clamp!)
    let sliceStart = performance.now();
    for (const tex of textures) {
      if (isAborted()) return;
      this.renderer.initTexture(tex);
      this._uploadedTextures.add(tex);
      if (performance.now() - sliceStart >= 8) {
        await yieldMainThread();
        sliceStart = performance.now();
      }
    }
    if (isAborted()) return;

    const gl = this.renderer.getContext();
    const hasParallel = Boolean(gl && gl.getExtension('KHR_parallel_shader_compile'));
    const finalizedPrograms = this._finalizedPrograms;

    const finalizeAllUnfinalizedPrograms = async () => {
      const programs = this.renderer.info.programs || [];
      const newlyAdded = [];
      for (let i = 0; i < programs.length; i++) {
        const prog = programs[i];
        if (prog && !finalizedPrograms.has(prog)) {
          newlyAdded.push(prog);
        }
      }
      if (newlyAdded.length === 0) return;

      if (hasParallel) {
        const pending = new Set(newlyAdded);
        while (pending.size > 0) {
          if (isAborted()) return;
          for (const prog of Array.from(pending)) {
            if (typeof prog.isReady !== 'function' || prog.isReady()) {
              pending.delete(prog);
            }
          }
          if (pending.size > 0) {
            await new Promise((resolve) => setTimeout(resolve, 4));
          }
        }
      }

      let fSlice = performance.now();
      for (const prog of newlyAdded) {
        if (isAborted()) return;
        if (typeof prog.getUniforms === 'function') {
          prog.getUniforms();
        }
        finalizedPrograms.add(prog);
        if (performance.now() - fSlice >= 8) {
          await yieldMainThread();
          fSlice = performance.now();
        }
      }
    };

    const compileMeshListProgressively = async (meshList) => {
      let newSinceYield = 0;
      let cSlice = performance.now();
      for (let i = 0; i < meshList.length; i++) {
        if (isAborted()) return;
        const beforeCount = (this.renderer.info.programs || []).length;
        // Calling compile() on every repMesh ensures real scene materials acquire & bump usedTimes on
        // pre-warmed programs (already-cached programs are an instant O(1) cache hit!)
        this.renderer.compile(meshList[i], this.camera, this.scene);
        const added = (this.renderer.info.programs || []).length - beforeCount;
        if (added > 0) {
          newSinceYield += added;
        }
        const shouldYield = hasParallel
          ? newSinceYield >= 2 || performance.now() - cSlice >= 8
          : added > 0 || performance.now() - cSlice >= 8;
        if (shouldYield) {
          await yieldMainThread();
          newSinceYield = 0;
          cSlice = performance.now();
        }
      }
      await finalizeAllUnfinalizedPrograms();
    };

    // 2. Catch-up compile & bind all real scene materials onto pre-warmed / streamed programs, then finalize!
    await compileMeshListProgressively(repMeshes);
    if (isAborted()) return;

    // 3. Fallback transmission pass warmup (only runs if a transmissive material is ever introduced)
    if (hasTransmissive && opaqueRepMeshes.length > 0) {
      const hasHalfFloat = Boolean(
        this.renderer.extensions.has('EXT_color_buffer_half_float') ||
        this.renderer.extensions.has('EXT_color_buffer_float')
      );
      const dummyRT = new THREE.WebGLRenderTarget(1, 1, {
        type: hasHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
        colorSpace: THREE.ColorManagement.workingColorSpace,
      });
      const prevRT = this.renderer.getRenderTarget();
      const prevToneMapping = this.renderer.toneMapping;
      try {
        this.renderer.setRenderTarget(dummyRT);
        this.renderer.toneMapping = THREE.NoToneMapping;
        await compileMeshListProgressively(opaqueRepMeshes);
      } finally {
        this.renderer.toneMapping = prevToneMapping;
        this.renderer.setRenderTarget(prevRT);
        dummyRT.dispose();
      }
    }
  }

  async initScene(assets, loadId = this.loadSessionId, sharedTex = new Map()) {
    const isAborted = () => loadId !== this.loadSessionId;

    // 0. Bind any remaining deduplicated shared textures (#1), clear no-op metalnessMaps (#7), and audit MeshPhysicalMaterials (#6)
    optimizeLoadedAssets(assets, sharedTex);
    await yieldMainThread();
    if (isAborted()) return;

    // 1-3. Ensure t=0 renderer, PMREM environment, camera, controls & 8-light rig are booted
    this.bootGraphicsIfNeeded();
    if (isAborted()) return;

    // 4. Room Shell + Cycles GI/AO Lightmap (explicitly bound to UV channel 1 = TEXCOORD_1!) + Live Interactive Velvet Curtains
    if (assets.textures.room_lightmap) {
      assets.textures.room_lightmap.channel = 1;
      assets.textures.room_lightmap.wrapS = THREE.ClampToEdgeWrapping;
      assets.textures.room_lightmap.wrapT = THREE.ClampToEdgeWrapping;
      assets.textures.room_lightmap.needsUpdate = true;
    }
    if (assets.textures.table_lightmap) {
      assets.textures.table_lightmap.channel = 1;
      assets.textures.table_lightmap.wrapS = THREE.ClampToEdgeWrapping;
      assets.textures.table_lightmap.wrapT = THREE.ClampToEdgeWrapping;
      assets.textures.table_lightmap.needsUpdate = true;
    }
    const roomRoot = assets.models.room.scene;
    let curtainFabricMat = null;
    let curtainTieMat = null;
    let curtainRingMat = null;
    const bakedCurtainNodes = [];
    roomRoot.traverse((obj) => {
      if (obj.name && (obj.name.includes('Curtain_Left') || obj.name.includes('Curtain_Right'))) {
        bakedCurtainNodes.push(obj);
      }
      if (!obj.isMesh) return;
      obj.receiveShadow = true;
      if (obj.name.includes('Window_Glass')) {
        obj.material.transparent = true;
        obj.material.opacity = 0.12;
        obj.material.roughness = 0.06;
        obj.material.metalness = 0.1;
        obj.material.depthWrite = false;
        obj.material.polygonOffset = true;
        obj.material.polygonOffsetFactor = 1;
        obj.material.polygonOffsetUnits = 1;
        obj.castShadow = false;
        obj.receiveShadow = false;
        this.registerInteractive(obj, 'window_glass');
      } else if (
        obj.name.includes('Room_Architecture') ||
        (obj.parent && obj.parent.name && obj.parent.name.includes('Room_Architecture'))
      ) {
        // Room shell walls/floor/ceiling receive shadows & use baked Cycles GI/AO lightmaps (no need to re-render into shadow maps!)
        obj.castShadow = false;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          m.lightMap = assets.textures.room_lightmap;
          m.lightMapIntensity = 0.78;
          // Matte plaster walls & painted trim rely on real room lights + Cycles GI/AO lightmap
          // (keeping glossy PMREM reflections on the herringbone oak parquet floor & metallic fixtures!)
          m.envMapIntensity = m.name && m.name.includes('Parquet') ? 0.55 : 0.02;
          m.needsUpdate = true;
          this.roomLightmapMats.push(m);
        }
      } else if (
        obj.name.includes('Sideboard_Credenza') ||
        obj.name.includes('BackDoor_Heirloom') ||
        (obj.parent && obj.parent.name && (obj.parent.name.includes('Sideboard_Credenza') || obj.parent.name.includes('BackDoor_Heirloom')))
      ) {
        obj.castShadow = obj.name.includes('Sideboard_Credenza') || Boolean(obj.parent && obj.parent.name && obj.parent.name.includes('Sideboard_Credenza'));
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m) m.envMapIntensity = m.name && (m.name.includes('Brass') || m.name.includes('Silver')) ? 1.45 : 1.15;
        }
      } else if (
        obj.name.includes('Curtain_Left') ||
        obj.name.includes('Curtain_Right') ||
        (obj.parent && obj.parent.name && (obj.parent.name.includes('Curtain_Left') || obj.parent.name.includes('Curtain_Right')))
      ) {
        // Extract authentic PBR velvet, braided gold tieback & brushed-silver ring materials
        // and replace static baked panels with live interactive real-fabric VelvetCurtainPanel rigs!
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m || !m.name) continue;
          if (!curtainFabricMat && m.name.includes('RoyalVelvetCurtain')) {
            curtainFabricMat = new THREE.MeshPhysicalMaterial({
              name: m.name + '_Live',
              color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
              map: m.map || null,
              normalMap: m.normalMap || null,
              normalScale: new THREE.Vector2(1.35, 1.35),
              roughnessMap: m.roughnessMap || null,
              roughness: 0.86,
              metalness: 0.0,
              sheen: 0.92,
              sheenRoughness: 0.56,
              sheenColor: new THREE.Color(0x6e90d4),
              side: THREE.DoubleSide,
            });
          } else if (!curtainTieMat && m.name.includes('CurtainTiebackCord')) {
            curtainTieMat = m.clone();
          } else if (!curtainRingMat && m.name.includes('BrushedSilverHardware')) {
            curtainRingMat = m.clone();
          }
        }
        bakedCurtainNodes.push(obj);
      } else if (
        obj.name.includes('LightingFixtures') ||
        (obj.parent && obj.parent.name && obj.parent.name.includes('LightingFixtures'))
      ) {
        obj.castShadow = false;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && m.name && m.name.includes('WarmLinenShade')) {
            // Ensure warm glowing linen shade when lights are ON and unlit cool linen when lights are OFF!
            if (!m.emissive || m.emissive.getHex() === 0) {
              m.emissive = new THREE.Color(0xffca82);
              m.emissiveIntensity = 0.75;
            }
            this.lampShadeMaterials.push({
              mat: m,
              onColor: m.color ? m.color.clone() : new THREE.Color(0xf6ecdc),
              offColor: new THREE.Color(0x52504c),
              onEmissiveIntensity: m.emissiveIntensity || 0.75,
            });
          }
        }
        this.registerInteractive(obj, 'lamps');
      }
    });
    // Add generous invisible hit targets around both wall sconces & full sideboard lamp (shade through brass foot)
    // Use transparent colorWrite:false DoubleSide material so Three.js raycaster ALWAYS hits reliably from any angle!
    const lampHitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      colorWrite: false,
      side: THREE.DoubleSide,
    });
    const sconceHitGeo = new THREE.SphereGeometry(0.18, 12, 8);
    for (const [lx, ly, lz] of [
      [-1.71, 1.91, -2.06],
      [1.71, 1.91, -2.06],
    ]) {
      const hitMesh = new THREE.Mesh(sconceHitGeo, lampHitMat);
      hitMesh.position.set(lx, ly, lz);
      hitMesh.name = `LampHitTarget_${lx.toFixed(2)}`;
      this.scene.add(hitMesh);
      this.registerInteractive(hitMesh, 'lamps');
    }
    // Full-height sideboard lamp hit cylinder covering finial, linen shade, neck, silver urn base & brass foot (Y = 0.815..1.375)
    const sideboardLampHitGeo = new THREE.CylinderGeometry(0.16, 0.175, 0.56, 16);
    const sideboardLampHit = new THREE.Mesh(sideboardLampHitGeo, lampHitMat);
    sideboardLampHit.position.set(2.48, 1.095, -0.88);
    sideboardLampHit.name = 'LampHitTarget_Sideboard';
    this.scene.add(sideboardLampHit);
    this.registerInteractive(sideboardLampHit, 'lamps');
    // Hide static baked curtains while keeping the brushed-silver CurtainRod and finials intact!
    for (const oldNode of bakedCurtainNodes) {
      oldNode.visible = false;
    }
    this.scene.add(roomRoot);

    if (!curtainFabricMat) {
      curtainFabricMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0x182b52),
        roughness: 0.86,
        metalness: 0.0,
        sheen: 0.92,
        sheenRoughness: 0.56,
        sheenColor: new THREE.Color(0x6e90d4),
        side: THREE.DoubleSide,
      });
    }
    if (!curtainTieMat) {
      curtainTieMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0xc2ad7a),
        roughness: 0.58,
        metalness: 0.22,
      });
    }
    if (!curtainRingMat) {
      curtainRingMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0xe6ebf2),
        roughness: 0.22,
        metalness: 0.95,
      });
    }
    for (const side of [-1, 1]) {
      const panel = new VelvetCurtainPanel(this.scene, {
        side,
        fabricMat: curtainFabricMat,
        tieMat: curtainTieMat,
        ringMat: curtainRingMat,
      });
      this.curtainPanels.push(panel);
      this.registerInteractive(panel.group, 'curtain', { panel });
    }

    // 5. Dining Table + Embroidered Runner + Table Lightmap
    const tableRoot = assets.models.table.scene;
    tableRoot.position.set(0, 0, TABLE_Z);
    tableRoot.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (
        obj.name.includes('DiningTable_Wood') ||
        (obj.parent && obj.parent.name && obj.parent.name.includes('DiningTable_Wood'))
      ) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          m.lightMap = assets.textures.table_lightmap;
          m.lightMapIntensity = 0.30;
          m.needsUpdate = true;
          this.tableLightmapMats.push(m);
        }
      }
    });
    this.scene.add(tableRoot);
    await yieldMainThread();
    if (isAborted()) return;

    // 6. Winter Night Exterior Panorama + Falling 3D Snow
    this.winterExterior = createWinterNightExterior(this.scene, assets.textures.winter_backdrop);
    await yieldMainThread();
    if (isAborted()) return;

    // 7. Hero Centerpiece — Ornate 925 Sterling Silver Hanukkiah
    const hanukkiahRoot = assets.models.hanukkiah.scene;
    this.hanukkiahRoot = hanukkiahRoot;
    hanukkiahRoot.position.set(0.0, RUNNER_Y, -0.40);
    hanukkiahRoot.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && m.metalness > 0.7) {
          m.envMapIntensity = 1.65;
          if (m.normalMap) {
            m.normalScale = new THREE.Vector2(1.45, 1.45);
          }
          m.needsUpdate = true;
        }
      }
    });
    this.scene.add(hanukkiahRoot);

    // Build Flames Rig & Live Molten Wax Drip System from hanukkiah_meta.json
    this.flameRig = new CandleFlameRig();
    this.waxDrips = new CandleWaxDripSystem(hanukkiahRoot);
    const meta = assets.json.hanukkiah_meta;

    // Shamash candle & flame — ALWAYS LIT!
    const shTip = new THREE.Vector3(...meta.shamash.wickTip);
    this.shamashFlame = this.flameRig.createFlame(hanukkiahRoot, shTip, {
      scale: 1.14,
      seed: 1.37,
      isShamash: true,
    });
    const shCandleObj = hanukkiahRoot.getObjectByName(meta.shamash.candleMesh);
    if (shCandleObj && shCandleObj.material) {
      shCandleObj.material = shCandleObj.material.clone();
      shCandleObj.material.emissive = new THREE.Color(0xff9b32);
      shCandleObj.material.emissiveIntensity = 0.04;
      this.registerInteractive(shCandleObj, 'candle', { flame: this.shamashFlame, label: 'Shamash (Helper Candle)' });
      this.waxDrips.addCandle({
        candleMesh: shCandleObj,
        flame: this.shamashFlame,
        cupCenter: meta.shamash.cupCenter,
        wickTip: meta.shamash.wickTip,
        isShamash: true,
        seed: 1.37,
      });
    }
    const hanBody = hanukkiahRoot.getObjectByName('Hanukkiah_Body');
    if (hanBody) {
      this.registerInteractive(hanBody, 'hanukkiah_body');
    }

    // 8 Night Candles (Night 1 = index 0 rightmost .. Night 8 = index 7 leftmost)
    for (let i = 0; i < meta.candles.length; i++) {
      const cInfo = meta.candles[i];
      const cMesh = hanukkiahRoot.getObjectByName(cInfo.candleMesh);
      const wMesh = hanukkiahRoot.getObjectByName(cInfo.wickMesh);
      if (cMesh && cMesh.material) {
        cMesh.material = cMesh.material.clone();
        cMesh.material.emissive = new THREE.Color(0xff9028);
        cMesh.material.emissiveIntensity = 0.0;
      }
      this.candleMeshes.push(cMesh);
      this.wickMeshes.push(wMesh);

      const tip = new THREE.Vector3(...cInfo.wickTip);
      const flame = this.flameRig.createFlame(hanukkiahRoot, tip, {
        scale: 0.96 + (i % 3) * 0.03,
        seed: 4.2 + i * 7.13,
        isShamash: false,
      });
      this.candleFlames.push(flame);
      if (cMesh) {
        this.registerInteractive(cMesh, 'candle', { flame, label: `Hanukkah Candle #${i + 1}` });
        this.waxDrips.addCandle({
          candleMesh: cMesh,
          flame,
          cupCenter: cInfo.cupCenter,
          wickTip: cInfo.wickTip,
          isShamash: false,
          seed: 4.2 + i * 7.13,
        });
      }
    }
    await yieldMainThread();
    if (isAborted()) return;

    // 8. Place All Traditional Judaica Props Flush on Table / Runner / Walls
    const enableShadows = (root, envBoost = 1.15, cast = true) => {
      root.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = cast;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && m.metalness > 0.7) {
            m.envMapIntensity = envBoost;
          }
        }
      });
      return root;
    };

    // Shared grounded contact AO shadow decal geometry + texture for tabletop dreidels
    const contactShadowGeo = new THREE.PlaneGeometry(1, 1);
    contactShadowGeo.rotateX(-Math.PI / 2); // lies flat in XZ with +Z longitudinal axis!
    const contactShadowTex = createContactShadowTexture();

    // Large Decorative Heirloom Silver & Cobalt Dreidel on Stand (back-left on runner — clickable display spin!)
    const dreidelLarge = enableShadows(assets.models.dreidel_large.scene, 1.45);
    dreidelLarge.position.set(-0.45, RUNNER_Y, -0.44);
    dreidelLarge.rotation.y = 0.42;
    this.dreidelLarge = dreidelLarge;
    this.registerInteractive(dreidelLarge, 'dreidel_large');
    this.scene.add(dreidelLarge);
    const largeShadow = new THREE.Mesh(
      contactShadowGeo,
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    largeShadow.position.set(-0.45, RUNNER_Y + 0.00035, -0.44);
    largeShadow.scale.set(0.115, 1, 0.115);
    largeShadow.renderOrder = 2;
    this.scene.add(largeShadow);

    // Interactive playable dreidels scattered naturally across the table:
    const blueProto = assets.models.dreidel_blue.scene;
    const woodProto = assets.models.dreidel_wood.scene;
    const blueSupportPts = extractDreidelSupportPoints(blueProto);
    const woodSupportPts = extractDreidelSupportPoints(woodProto);

    this.updateDreidelPose = (rig, tilt, spinAngle, precAngle, wobbleRadius = 0.0) => {
      const wx = rig.baseX + Math.sin(precAngle) * wobbleRadius;
      const wz = rig.baseZ + Math.cos(precAngle) * wobbleRadius;
      const surfY = getTableSurfaceY(wx, wz);
      const minY = computeDreidelMinY(rig.supportPts, tilt, spinAngle);

      rig.spinNode.rotation.y = spinAngle;
      rig.pivot.rotation.set(tilt, precAngle, 0);
      // Mathematically exact 0.000 mm contact at every tilt (0° spinning -> 90° flat resting)!
      rig.pivot.position.set(wx, surfY - minY, wz);

      if (rig.contactShadow) {
        const lay = Math.sin(Math.min(Math.PI / 2, Math.max(0, tilt)));
        // Project dreidel body center (local y = 0.031 m) cleanly onto tabletop under tilt
        const sx = wx + 0.031 * lay * Math.sin(precAngle);
        const sz = wz + 0.031 * lay * Math.cos(precAngle);
        rig.contactShadow.position.set(sx, surfY + 0.00035, sz);
        rig.contactShadow.rotation.y = precAngle;
        rig.contactShadow.scale.set(0.022 + 0.022 * lay, 1, 0.022 + 0.044 * lay);
        rig.contactShadow.material.opacity = 0.50 + 0.16 * lay;
      }
    };

    const createInteractiveDreidel = (meshObj, supportPts, x, surfaceY, z, restYaw, restLetterSpin) => {
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';

      const spinNode = new THREE.Group();
      spinNode.add(meshObj);
      pivot.add(spinNode);
      this.scene.add(pivot);

      const contactShadow = new THREE.Mesh(
        contactShadowGeo,
        new THREE.MeshBasicMaterial({
          map: contactShadowTex,
          transparent: true,
          opacity: 0.64,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      contactShadow.renderOrder = 2;
      this.scene.add(contactShadow);

      const rig = {
        pivot,
        spinNode,
        supportPts,
        contactShadow,
        baseX: x,
        baseY: surfaceY,
        baseZ: z,
        fallen: true,
      };
      this.updateDreidelPose(rig, DREIDEL_FLAT_TILT, restLetterSpin, restYaw, 0.0);
      this.interactiveDreidels.push(rig);
      this.registerInteractive(pivot, 'dreidel', { rig });
      return rig;
    };

    // 6 playable dreidels scattered naturally across the entire walnut table (all flush flat at rest, all clickable to spin!)
    this.primaryDreidel = createInteractiveDreidel(enableShadows(blueProto, 1.15), blueSupportPts, -0.22, TABLE_Y, 0.03, 0.35, Math.PI / 2);
    createInteractiveDreidel(enableShadows(woodProto, 1.10), woodSupportPts, 0.22, TABLE_Y, 0.04, -0.82, Math.PI);
    createInteractiveDreidel(enableShadows(blueProto.clone(), 1.15), blueSupportPts, 0.61, TABLE_Y, 0.02, 1.28, -Math.PI / 2);
    createInteractiveDreidel(enableShadows(woodProto.clone(), 1.10), woodSupportPts, -0.51, TABLE_Y, 0.02, 0.72, 0);
    createInteractiveDreidel(enableShadows(woodProto.clone(), 1.10), woodSupportPts, -0.58, TABLE_Y, -0.62, 2.25, Math.PI / 2);
    createInteractiveDreidel(enableShadows(blueProto.clone(), 1.15), blueSupportPts, 0.22, RUNNER_Y, -0.26, -0.48, Math.PI);

    // Embossed Gold & Silver Chocolate Gelt (every single coin individually clickable with accurate 3D rigid-body collision physics!) + Velvet Pouch
    const gelt = enableShadows(assets.models.gelt.scene, 1.45);
    gelt.position.set(-0.37, TABLE_Y, -0.14);
    gelt.rotation.y = 0.24;
    this.scene.add(gelt);
    gelt.updateMatrixWorld(true);

    this.coinPhysics = new GeltCoinPhysics(gelt, {
      tableY: TABLE_Y,
      runnerY: RUNNER_Y,
      onImpactSound: (intensity) => this.sfx.playCoinClink(intensity),
    });
    // Register nearby tabletop props so flipping coins collide accurately & never pass through ANY object!
    this.coinPhysics.addStaticObstacle(-0.45, -0.44, 0.056, 0.20); // Heirloom Silver Dreidel stand
    this.coinPhysics.addStaticObstacle(-0.67, -0.08, 0.082, 0.06); // Candle Box
    this.coinPhysics.addStaticObstacle(-0.69, -0.48, 0.048, 0.10); // Left Cobalt Votive
    this.coinPhysics.addStaticObstacle(0.0, -0.40, 0.115, 0.45);   // Sterling Silver Hanukkiah base
    this.coinPhysics.addStaticObstacle(0.31, -0.46, 0.065, 0.20);  // Kiddush Cup & saucer
    this.coinPhysics.addStaticObstacle(0.39, -0.09, 0.135, 0.09);  // Sufganiyot Platter
    this.coinPhysics.addStaticObstacle(0.00, -0.04, 0.112, 0.05);  // Crispy Latkes Plate
    this.coinPhysics.addStaticObstacle(-0.132, -0.088, 0.040, 0.05); // Sour Cream Bowl
    this.coinPhysics.addStaticObstacle(0.132, -0.088, 0.040, 0.05);  // Applesauce Bowl
    this.interactiveDreidels.forEach((rig) => {
      this.coinPhysics.addDynamicObstacle(() => ({
        worldPos: rig.pivot.position,
        radius: 0.032,
        height: 0.068,
      }));
    });

    gelt.traverse((obj) => {
      if (!obj.isMesh) return;
      if (obj.name.startsWith('Coin')) {
        // Individual 2cm flat foil coins cast sub-pixel shadows; keep castShadow on GeltPouch!
        obj.castShadow = false;
        const rec = this.coinPhysics.addCoin(obj);
        if (rec) {
          this.geltCoins.push(rec);
          this.registerInteractive(obj, 'coin', { coinIdx: rec.index });
        }
      } else if (obj.name.includes('GeltPouch')) {
        this.geltPouch = obj;
        this.registerInteractive(obj, 'gelt_pouch');
      }
    });

    // Sufganiyot Jelly Doughnuts on Blue-and-White Porcelain Platter (clickable to bite with oozing ruby jelly!)
    const sufganiyot = enableShadows(assets.models.sufganiyot.scene, 1.1);
    sufganiyot.position.set(0.39, TABLE_Y, -0.09);
    sufganiyot.rotation.y = -0.35;
    this.sufganiyotRoot = sufganiyot;
    this.jamDripMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xb80820),
      emissive: new THREE.Color(0x280208),
      roughness: 0.05,
      metalness: 0.0,
      transmission: 0.18,
      ior: 1.44,
      thickness: 0.012,
      attenuationColor: new THREE.Color(0xd60c28),
      attenuationDistance: 0.018,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
    });
    this.sufganiyotPlatter = sufganiyot.getObjectByName('PorcelainPlatter') || sufganiyot;
    this.registerInteractive(this.sufganiyotPlatter, 'platter');
    for (let i = 1; i <= 5; i++) {
      const states = [0, 1, 2, 3].map((st) => sufganiyot.getObjectByName(`Suf_${i}_State${st}`)).filter(Boolean);
      states.forEach((obj, idx) => {
        obj.visible = idx === 0;
        this.registerInteractive(obj, 'sufganiyah', { sufIndex: i - 1 });
      });
      if (states.length) {
        this.sufganiyotItems.push({ id: i, states, state: 0, popTimer: 0, drips: [] });
      }
    }
    this.scene.add(sufganiyot);

    // Freshly Fried Golden-Brown Crispy Potato Latkes + Sour Cream Bowl (with chives) + Spiced Applesauce Bowl!
    const latkes = enableShadows(assets.models.latkes.scene, 1.15);
    latkes.position.set(0.00, TABLE_Y, -0.04);
    this.latkesRoot = latkes;
    const latkesPlate = latkes.getObjectByName('Latkes_Plate');
    if (latkesPlate) {
      this.registerInteractive(latkesPlate, 'latkes_plate');
    }
    const sourCreamBowl = latkes.getObjectByName('SourCream_Bowl');
    if (sourCreamBowl) {
      this.registerInteractive(sourCreamBowl, 'sour_cream_bowl');
    }
    const applesauceBowl = latkes.getObjectByName('Applesauce_Bowl');
    if (applesauceBowl) {
      this.registerInteractive(applesauceBowl, 'applesauce_bowl');
    }
    for (let i = 1; i <= 6; i++) {
      const lMesh = latkes.getObjectByName(`Latke_${i}`);
      const scTop = latkes.getObjectByName(`Latke_${i}_SourCream`);
      const apTop = latkes.getObjectByName(`Latke_${i}_Applesauce`);
      if (scTop) scTop.visible = false;
      if (apTop) apTop.visible = false;
      if (lMesh) {
        const lIdx = this.latkeItems.length;
        this.latkeItems.push({ id: i, mesh: lMesh, sourCream: scTop, applesauce: apTop, eaten: false, topping: null });
        this.registerInteractive(lMesh, 'latke', { latkeIndex: lIdx });
      }
    }
    this.scene.add(latkes);

    // Sterling Silver Kiddush Cup & Saucer filled with Sip-by-Sip Glossy Clearcoat Red Wine
    // (Uses deep crimson clearcoat without transmission so Three.js skips the duplicate 20-shader
    // NoToneMapping transmission pass & double opaque room render every frame!)
    const kiddush = enableShadows(assets.models.kiddush_cup.scene, 1.48);
    kiddush.position.set(0.31, RUNNER_Y, -0.46);
    this.kiddushRoot = kiddush;
    const redWineMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x4a040e),
      emissive: new THREE.Color(0x220208),
      emissiveIntensity: 0.25,
      roughness: 0.025,
      metalness: 0.0,
      ior: 1.335,
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      reflectivity: 0.92,
      envMapIntensity: 2.15,
    });
    kiddush.traverse((obj) => {
      if (!obj.isMesh) return;
      const m = obj.name.match(/KosherWine_Level(\d)/);
      if (m) {
        const lvl = Number(m[1]);
        obj.material = redWineMat;
        obj.castShadow = false;
        obj.receiveShadow = false;
        obj.visible = lvl === 4;
        this.wineLevels[lvl] = obj;
      }
    });
    this.registerInteractive(kiddush, 'kiddush');
    this.scene.add(kiddush);

    // Braided Challah on Carved Walnut Board with LIVE `phys::Cloth` (jaher/physics-engine) Embroidered Cover!
    // Seated cleanly centered on the flat embroidered runner plane so all 4 draped corners lie completely flat!
    const challah = enableShadows(assets.models.challah.scene, 1.05);
    challah.position.set(0.62, RUNNER_Y, -0.37);
    challah.rotation.y = -0.14;
    this.challahRoot = challah;
    const bakedCover = challah.getObjectByName('Challah_Cover_Group');
    let coverTexMap = null;
    let coverNormalMap = null;
    if (bakedCover) {
      bakedCover.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && m.name && m.name.includes('EmbroideredChallahCover')) {
            if (m.map) coverTexMap = m.map;
            if (m.normalMap) coverNormalMap = m.normalMap;
          }
        }
      });
      // Replace static baked cover with live Verlet/PBD PhysCloth simulation from jaher/physics-engine!
      bakedCover.visible = false;
      if (bakedCover.parent) bakedCover.parent.remove(bakedCover);
    }
    const liveCoverMat = new THREE.MeshPhysicalMaterial({
      name: 'EmbroideredChallahCover_LiveCloth',
      color: new THREE.Color(0xffffff),
      map: coverTexMap,
      normalMap: coverNormalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.82,
      metalness: 0.02,
      sheen: 0.55,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0xf6f0e4),
      side: THREE.DoubleSide,
    });
    this.scene.add(challah);
    challah.updateMatrixWorld(true);
    // Pass exact finite walnut dining-table footprint (1.70 x 0.95 m centered at Z = TABLE_Z = -0.35)
    // so any part of the challah cover extending past the table edge drapes downward under gravity!
    this.challahCloth = new ChallahClothCover(challah, liveCoverMat, {
      minX: -0.850,
      maxX: 0.850,
      minZ: TABLE_Z - 0.475,   // -0.825 back edge
      maxZ: TABLE_Z + 0.475,   // +0.125 front edge
      topY: TABLE_Y,           //  0.760 bare walnut tabletop
      runnerMinZ: TABLE_Z - 0.185, // -0.535 embroidered runner back edge
      runnerMaxZ: TABLE_Z + 0.185, // -0.165 embroidered runner front edge
      runnerTopY: RUNNER_Y,    //  0.7632 embroidered runner surface
      botY: TABLE_Y - 0.036,   //  0.724 bottom of walnut tabletop slab
      bevelR: 0.010,           // smooth rounded walnut edge for natural cloth drape
      apronMinX: -0.753,
      apronMaxX: 0.753,
      apronMinZ: TABLE_Z - 0.418,
      apronMaxZ: TABLE_Z + 0.418,
      apronBotY: 0.640,
      floorY: 0.0,
    }, { deferPreSettle: true });

    // Separate walnut challah board vs 4-strand braided loaf so cover lifts first and uncovered challah can be hovered & eaten bite-by-bite
    let challahBoardMesh = null;
    let challahLoafMesh = null;
    challah.traverse((obj) => {
      if (!obj.isMesh || obj === this.challahCloth.mesh) return;
      const mName = obj.material && obj.material.name ? obj.material.name : '';
      if (mName.includes('BraidedChallahCrust')) {
        challahLoafMesh = obj;
      } else if (mName.includes('ChallahBoardWalnut')) {
        challahBoardMesh = obj;
      }
    });

    if (challahLoafMesh && challahLoafMesh.geometry) {
      const crustMat = challahLoafMesh.material.clone();
      crustMat.emissive = new THREE.Color(0xffb448);
      crustMat.emissiveIntensity = 0.0;
      challahLoafMesh.material = crustMat;
      this.challahCrustMat = crustMat;

      const crumbTex = createChallahCrumbTexture();
      const crumbMat = new THREE.MeshStandardMaterial({
        name: 'ChallahCrumbInterior',
        color: new THREE.Color(0xfff4d6),
        map: crumbTex,
        roughness: 0.90,
        metalness: 0.0,
        emissive: new THREE.Color(0xffb448),
        emissiveIntensity: 0.0,
        side: THREE.DoubleSide,
      });
      this.challahCrumbMat = crumbMat;

      const loafGroup = new THREE.Group();
      loafGroup.name = 'Challah_Loaf_Interactive';
      const parentOfLoaf = challahLoafMesh.parent || challah;
      loafGroup.position.copy(challahLoafMesh.position);
      loafGroup.quaternion.copy(challahLoafMesh.quaternion);
      loafGroup.scale.copy(challahLoafMesh.scale);
      parentOfLoaf.add(loafGroup);

      challahLoafMesh.position.set(0, 0, 0);
      challahLoafMesh.quaternion.identity();
      challahLoafMesh.scale.set(1, 1, 1);
      loafGroup.add(challahLoafMesh);

      const cutPlanes = [-0.052, 0.002, 0.056];
      const states = [challahLoafMesh];
      for (const cx of cutPlanes) {
        const sliced = buildClippedChallahState(challahLoafMesh.geometry, cx, crustMat, crumbMat);
        sliced.visible = false;
        loafGroup.add(sliced);
        states.push(sliced);
      }

      this.challahLoafGroup = loafGroup;
      this.challahStates = states;

      const crumbGeo = new THREE.DodecahedronGeometry(0.0042, 0);
      const crumbSpots = [
        [-0.088, -0.018, 1], [-0.072, 0.022, 1], [-0.064, -0.006, 1],
        [-0.032, 0.028, 2],  [-0.018, -0.024, 2], [-0.044, 0.004, 2], [-0.008, 0.012, 2],
        [0.022, -0.020, 3],  [0.038, 0.024, 3],   [0.014, 0.002, 3],  [0.048, -0.008, 3],
        [0.074, 0.016, 4],   [0.086, -0.014, 4],  [0.062, 0.006, 4],
      ];
      for (let i = 0; i < crumbSpots.length; i++) {
        const [cx, cz, minState] = crumbSpots[i];
        const cm = new THREE.Mesh(crumbGeo, i % 2 === 0 ? crumbMat : crustMat);
        cm.position.set(cx, 0.0164, cz);
        cm.scale.set(0.8 + (i % 3) * 0.25, 0.42, 0.75 + ((i + 1) % 3) * 0.22);
        cm.rotation.set(0.2 * i, 1.1 * i, 0.15 * i);
        cm.visible = false;
        challah.add(cm);
        this.challahCrumbPieces.push({ mesh: cm, minState });
      }

      this.registerInteractive(this.challahCloth.mesh, 'challah_cover');
      this.registerInteractive(loafGroup, 'challah_loaf');
      if (challahBoardMesh) {
        this.challahBoardMesh = challahBoardMesh;
        this.registerInteractive(challahBoardMesh, 'challah_board');
      }
    } else {
      this.registerInteractive(challah, 'challah_cover');
    }

    // Hanukkah Matchbox (hollow sleeve + sliding drawer with interior matches + spare candles)
    const candleBox = enableShadows(assets.models.candle_box.scene, 1.05);
    candleBox.position.set(-0.67, TABLE_Y, -0.08);
    candleBox.rotation.y = 0.38;
    this.candleBoxRoot = candleBox;
    this.matchStrike = new MatchStrikeEffect(candleBox, {
      onDrawerSlide: (isOpen) => this.sfx.playMatchboxSlide(isOpen),
      onStrike: () => {
        this.sfx.playMatchStrike();
        this.flameRig.flareFlame(null);
      },
    });
    this.registerInteractive(candleBox, 'candle_box');
    this.scene.add(candleBox);

    // Twin Frosted Cobalt & Silver Votive Candle Holders with Warm Lit Flames (clickable flame flare!)
    // Clone BEFORE mutating/registering interactive userData so Object3D.copy() never serializes flame meshes via JSON!
    const votiveModels = [assets.models.votive.scene, assets.models.votive.scene.clone()];
    const votivePositions = [
      new THREE.Vector3(-0.69, RUNNER_Y, -0.48),
      new THREE.Vector3(0.71, TABLE_Y, -0.14),
    ];
    votivePositions.forEach((vPos, idx) => {
      const vObj = enableShadows(votiveModels[idx], 1.25);
      vObj.position.copy(vPos);
      vObj.traverse((c) => {
        if (c.isMesh && c.material && c.material.name && c.material.name.includes('Glass')) {
          c.material.transparent = true;
          c.material.opacity = 0.62;
          c.material.depthWrite = false;
          c.castShadow = false;
        }
      });
      this.scene.add(vObj);

      const vf = this.flameRig.createFlame(vObj, new THREE.Vector3(0.0, 0.058, 0.0), {
        scale: 0.82,
        seed: 55.0 + idx * 19.3,
        isShamash: true,
      });
      this.votiveFlames.push(vf);
      this.registerInteractive(vObj, 'votive', { flame: vf });
    });

    // Respectful Ornate Baroque Gilded Framed Portrait of the Lubavitcher Rebbe (centered inside UpperWallFrame_L at X = -1.94!)
    // Flush against the far back wall with Cycles AO lightmap — skip dynamic shadow casting (saves 27.7k tris x 6 cube faces/frame!)
    const rebbePortrait = enableShadows(assets.models.rebbe_portrait.scene, 1.35, false);
    this.rebbePortraitRoot = rebbePortrait;
    rebbePortrait.position.set(-1.94, 1.44, -2.18);
    rebbePortrait.traverse((obj) => {
      if (obj.isMesh && obj.name.includes('Portrait_Glass')) {
        obj.material.transparent = true;
        obj.material.opacity = 0.08;
        obj.material.roughness = 0.05;
        obj.material.depthWrite = false;
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
    });
    this.registerInteractive(rebbePortrait, 'rebbe_portrait');
    this.scene.add(rebbePortrait);

    // Ornate Brushed-Silver & Cobalt Star of David Wall Medallion (centered inside UpperWallFrame_R at X = +1.94!)
    const starWallR = enableShadows(assets.models.star_wall.scene, 1.35, false);
    starWallR.position.set(1.94, 1.40, -2.18);
    this.starWallR = starWallR;
    this.registerInteractive(starWallR, 'star_wall');
    this.scene.add(starWallR);

    // Hanging Crystalline & Silver Star of David Ornament recessed cleanly INSIDE the window frame
    // (Z = -2.235: strictly behind the curtains at Z ~ -2.055 from every angle, and clear of glass at Z = -2.368!)
    const starWin = enableShadows(assets.models.star_window.scene, 1.45, false);
    starWin.position.set(0.0, 2.04, -2.235);
    starWin.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        m.depthTest = true;
      }
    });
    this.registerInteractive(starWin, 'star_window');
    this.scene.add(starWin);
    this.windowStar = starWin;

    // Frank Meisler — THATCHER JERUSALEM SPHERE (K150, H 26 x W 15 x L 14 cm)
    // Placed prominently on the right-wall walnut sideboard (Y = 0.822 m) beside the lamp,
    // clickable to toggle slow stately rotation on its 24K gold revolving rod!
    // Sits 2.8m from the menorah on the sideboard — skipping shadow-map casting saves 60.5k tris x 6 faces/frame!
    if (assets.models.jerusalem_sphere) {
      const sphereRoot = enableShadows(assets.models.jerusalem_sphere.scene, 1.55, false);
      sphereRoot.position.set(2.42, 0.822, -0.26);
      sphereRoot.rotation.y = -Math.PI * 0.5 + 0.14; // face hero catalog side & Frank Meisler signature cleanly into the room!
      sphereRoot.traverse((obj) => {
        if (obj.name && obj.name.includes('Sphere_City_Revolving')) {
          this.jerusalemSphereCity = obj;
        }
        if (obj.isMesh && obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m.name && m.name.includes('MeislerGoldSignature')) {
              m.transparent = true;
              m.alphaTest = 0.12;
              m.depthWrite = false;
              m.emissive = new THREE.Color(0xc99c38);
              m.emissiveIntensity = 0.28;
            }
          }
        }
      });
      this.jerusalemSphereRoot = sphereRoot;
      this.registerInteractive(sphereRoot, 'jerusalem_sphere');
      this.scene.add(sphereRoot);
    }

    // Heirloom Hardcover Volume — THE BOOK OF THE MACCABEES (ספר המכבים)
    // Placed on the open front end of the right-wall walnut sideboard (Y = 0.8226 m, 0.6 mm proud of tabletop)
    // beside the Frank Meisler Jerusalem Sphere, angled naturally toward the room so cover & ribbed spine read cleanly!
    if (assets.models.maccabees_book) {
      const bookRoot = enableShadows(assets.models.maccabees_book.scene, 1.38, false);
      bookRoot.position.set(2.44, 0.8226, 0.11);
      bookRoot.rotation.y = -Math.PI * 0.5 + 0.34;
      this.maccabeesBookRoot = bookRoot;
      this.registerInteractive(bookRoot, 'maccabees_book');
      this.scene.add(bookRoot);
    }

    // 9. Photorealistic Dynamic Lighting Rig (already booted at t=0 in bootGraphicsIfNeeded; guard if ever absent)
    if (!this.lights || !this.lights.shamashLight) {
      this.setupLighting();
    }

    // 10. Wire HUD controls, keyboard shortcuts, interactive Maccabees Storybook, and URL query parameters
    this.maccabeesStory = new MaccabeesStoryBook({
      version: ASSET_VERSION,
      sfx: this.sfx,
      onNarrationChange: () => this.syncMusicDucking(),
      onClose: () => {
        this.syncMusicDucking();
        if (this.preStoryCamState && this.camera && this.controls) {
          this.camLerp = {
            startPos: this.camera.position.clone(),
            endPos: this.preStoryCamState.pos.clone(),
            startTarget: this.controls.target.clone(),
            endTarget: this.preStoryCamState.target.clone(),
            t: 0,
            duration: 0.85,
          };
          this.preStoryCamState = null;
        }
      },
    });
    this.bindHUD();
    this.applyInitialStateFromURL();

    // If loading directly onto a Shabbat night, time-slice the challah drape before reveal so Frame 1 is draped without hanging
    if (this.challahRoot && this.challahRoot.visible && this.challahCloth && !this.challahCloth.preSettled) {
      await this.challahCloth.preSettleAsync({ budgetMs: 10, yieldDelayMs: 0 });
      if (isAborted()) return;
    }

    // 11. Final catch-up pass for any remaining unuploaded textures / uncompiled shaders & program finalization
    await this.warmUpShadersAndTextures(loadId);
  }

  setupLighting() {
    // Soft ambient hemisphere: cozy candlelit evening contrast (warm ceiling vs deep sapphire floor)
    const hemi = new THREE.HemisphereLight(0xffe0b5, 0x101c36, 0.40);
    this.scene.add(hemi);

    // #3 & #8: Consolidated primary Menorah + Shamash Shadow-Casting PointLight (1024²)
    // Tracks the energy-weighted centroid of Shamash + lit Night 1..8 candles, eliminating 6 redundant
    // cube-map shadow passes & 64 MB shadow VRAM while preserving soft dynamic flickering candlelight!
    const shamashLight = new THREE.PointLight(0xffa442, 1.55, 5.6, 1.65);
    shamashLight.position.set(0.0, RUNNER_Y + 0.43, -0.37);
    shamashLight.castShadow = true;
    shamashLight.shadow.mapSize.set(1024, 1024);
    shamashLight.shadow.bias = -0.00045;
    shamashLight.shadow.normalBias = 0.011;
    shamashLight.shadow.radius = 3.6;
    this.scene.add(shamashLight);

    // #8: Balanced front specular key for the carved 925 silver Hanukkiah (merges silverAccent + silverRimFill)
    const silverAccent = new THREE.PointLight(0xffe0bc, 1.12, 2.6, 2.0);
    silverAccent.position.set(0.02, RUNNER_Y + 0.28, 0.16);
    this.scene.add(silverAccent);

    // Warm tabletop votive candle pools (left & right ends of table)
    const votiveL = new THREE.PointLight(0xff9f42, 0.48, 2.6, 2.0);
    votiveL.position.set(-0.69, RUNNER_Y + 0.12, -0.48);
    this.scene.add(votiveL);

    const votiveR = new THREE.PointLight(0xff9f42, 0.52, 2.6, 2.0);
    votiveR.position.set(0.71, TABLE_Y + 0.12, -0.14);
    this.scene.add(votiveR);

    // #8: Merged right-sideboard lamp + Frank Meisler Jerusalem Sphere warm gallery accent
    const sideboardLamp = new THREE.PointLight(0xffcb86, 1.12, 4.4, 1.75);
    sideboardLamp.position.set(2.26, 1.24, -0.56);
    this.scene.add(sideboardLamp);

    // #8: Warm room ceiling/sconce fill (merges sconceL + sconceR + rearWarmFill; switches cleanly off in candlelight mode!)
    const rearWarmFill = new THREE.PointLight(0xffca8a, 1.75, 7.6, 1.48);
    rearWarmFill.position.set(0.0, 2.05, 0.15);
    this.scene.add(rearWarmFill);

    // Cool sapphire winter moonlight streaming physically through the snowy window onto the sill & dining table
    // #3: Shadow map renders once on init and only refreshes while curtains are actively moving (0 passes/frame at rest!)
    const moonLight = new THREE.SpotLight(0x74a4ff, 2.4, 5.2, Math.PI * 0.28, 0.78, 1.35);
    moonLight.position.set(-0.35, 2.45, -3.15);
    moonLight.target.position.set(0.10, 0.76, -0.20);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(1024, 1024);
    moonLight.shadow.camera.near = 0.6;
    moonLight.shadow.camera.far = 5.4;
    moonLight.shadow.bias = -0.0005;
    moonLight.shadow.normalBias = 0.015;
    moonLight.shadow.radius = 4.0;
    moonLight.shadow.autoUpdate = false;
    moonLight.shadow.needsUpdate = true;
    this.scene.add(moonLight);
    this.scene.add(moonLight.target);

    // Warm tabletop bounce fill (active in candlelight-only mode + blazing match strike flash!)
    const candleBounceLight = new THREE.PointLight(0xff7d1e, 0.0, 4.5, 1.6);
    candleBounceLight.position.set(0.0, RUNNER_Y + 0.17, -0.16);
    this.scene.add(candleBounceLight);

    // Pre-allocated scratch colors so animate() creates zero per-frame garbage
    this._colWarmDark = new THREE.Color(0xff8820);
    this._colMatchFlash = new THREE.Color(0xffe9b0);
    this._colSilverDark = new THREE.Color(0xff9a34);

    this.lights = {
      hemi,
      shamashLight,
      candleBounceLight,
      silverAccent,
      votiveL,
      votiveR,
      sideboardLamp,
      rearWarmFill,
      moonLight,
    };
  }

  /**
   * Place candles right-to-left (1..N) and light left-to-right (N down to 1).
   * Shamash is ALWAYS placed and lit.
   */
  applyNightLighting(nightCount, { instant = false } = {}) {
    const n = Math.max(0, Math.min(8, Math.round(nightCount)));
    this.activeNight = n;

    for (let i = 0; i < 8; i++) {
      const candleNum = i + 1; // 1 = far right, 8 = far left
      const isPlaced = candleNum <= n;
      const cMesh = this.candleMeshes[i];
      const wMesh = this.wickMeshes[i];
      const flame = this.candleFlames[i];

      if (cMesh) {
        cMesh.visible = isPlaced;
        if (cMesh.material) {
          cMesh.material.emissiveIntensity = isPlaced ? 0.03 : 0.0;
        }
      }
      if (wMesh) {
        wMesh.visible = isPlaced;
      }

      if (flame) {
        if (isPlaced) {
          flame.targetLit = 1.0;
          if (instant) {
            flame.igniteDelay = 0.0;
            flame.currentLit = 1.0;
          } else {
            // Traditional lighting order: newest (leftmost lit, index n) lights FIRST,
            // then steps rightwards down to candle 1!
            const orderFromLeft = n - candleNum; // 0 for newest leftmost, n-1 for rightmost
            flame.currentLit = 0.0;
            flame.igniteDelay = 0.10 + orderFromLeft * 0.24;
          }
        } else {
          flame.targetLit = 0.0;
          flame.igniteDelay = 0.0;
          if (instant) flame.currentLit = 0.0;
        }
      }
    }

    // Challah & cover appear ONLY on Shabbat; electric lights MUST stay ON on Shabbat!
    const isShabbat = isShabbatForSelection(n, this.mode, this.getEffectiveNow(), this.previewYear);
    if (this.challahRoot) {
      this.challahRoot.visible = isShabbat;
      if (isShabbat && this.isLoaded && this.challahCloth && !this.challahCloth.preSettled) {
        this.challahCloth.preSettleAsync({ budgetMs: 12, yieldDelayMs: 0 });
      }
    }
    if (isShabbat && this.roomLightsOff) {
      this.roomLightsOff = false;
      if (instant) this.lightsOffBlend = 0.0;
    }

    this.updateNightHUD();
  }

  getEffectiveNow() {
    return this.nowOverride ? new Date(this.nowOverride.getTime()) : new Date();
  }

  selectYear(year, opts = {}) {
    const y = Math.max(1900, Math.min(2200, Math.round(year)));
    this.previewYear = y;
    this.mode = 'manual';
    const nextNight = this.activeNight > 0 ? this.activeNight : 1;
    this.applyNightLighting(nextNight, opts);
  }

  selectNight(n, opts = {}) {
    this.mode = 'manual';
    this.applyNightLighting(n, opts);
  }

  selectAutoNight(opts = {}) {
    this.mode = 'auto';
    const now = this.getEffectiveNow();
    this.calendarInfo = computeHanukkahNight(now);
    this.previewYear = this.calendarInfo.seasonYear;
    this.applyNightLighting(this.calendarInfo.night, opts);
  }

  updateNightHUD() {
    const dateStatus = document.getElementById('date-status');
    const nightLabel = document.getElementById('night-label');
    const yearValue = document.getElementById('hanukkah-year');
    const sched = getHanukkahSchedule(this.previewYear);

    if (yearValue) {
      yearValue.textContent = String(this.previewYear);
      yearValue.title = `Hanukkah ${this.previewYear} (${sched.rangeLabel} · Hebrew year ${sched.hebrewYear})`;
    }

    if (this.mode === 'auto') {
      if (dateStatus) dateStatus.textContent = this.calendarInfo.statusText;
      if (this.activeNight === 0) {
        if (nightLabel) nightLabel.textContent = `Auto · ${this.calendarInfo.statusText}`;
      } else {
        const shabTag = isShabbatForSelection(this.activeNight, 'auto', this.getEffectiveNow(), this.previewYear) ? ' · Shabbat' : '';
        if (nightLabel) nightLabel.textContent = `Night ${this.activeNight} · ${sched.nightLabels[this.activeNight]}${shabTag}`;
      }
    } else {
      const dateStr = sched.nightLabels[this.activeNight];
      const shabTag = isShabbatForSelection(this.activeNight, 'manual', this.getEffectiveNow(), this.previewYear) ? ' · Shabbat' : '';
      if (dateStatus) {
        dateStatus.textContent =
          this.activeNight === 0
            ? `Preview · Shamash Only (Hanukkah ${this.previewYear}: ${sched.rangeLabel})`
            : `Preview · Night ${this.activeNight} (${dateStr})`;
      }
      if (nightLabel) {
        nightLabel.textContent =
          this.activeNight === 0
            ? `Shamash Only · Hanukkah ${this.previewYear} (${sched.rangeLabel})`
            : `Night ${this.activeNight} · ${dateStr}${shabTag}`;
      }
    }

    document.querySelectorAll('.night-btn').forEach((btn) => {
      const val = btn.dataset.night;
      if (val === 'auto') {
        btn.classList.toggle('active', this.mode === 'auto');
      } else {
        const num = Number(val);
        btn.classList.toggle('active', num === this.activeNight);
        if (num >= 1 && num <= 8 && sched.nightLabels[num]) {
          const isShab = isShabbatForSelection(num, 'manual', this.getEffectiveNow(), this.previewYear);
          btn.title = `Night ${num}: ${sched.nightLabels[num]}${isShab ? ' (Shabbat)' : ''}`;
        }
      }
    });
  }

  goToCamera(presetKey, instant = false) {
    const preset = CAMERA_PRESETS[presetKey];
    if (!preset) return;

    document.querySelectorAll('.camera-bar .pill[data-cam]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cam === presetKey);
    });

    if (instant) {
      this.camLerp = null;
      this.camera.position.copy(preset.pos);
      this.controls.target.copy(preset.target);
      this.controls.update();
      this.enforceCameraInsideRoom(0, true);
      this.repositionVisibleToast();
      return;
    }

    this.camLerp = {
      startPos: this.camera.position.clone(),
      endPos: preset.pos.clone(),
      startTarget: this.controls.target.clone(),
      endTarget: preset.target.clone(),
      t: 0,
      duration: 1.05,
    };
  }

  /**
   * Compute the maximum safe distance along ray `target + t * dir` before exiting the room
   * shell or intersecting solid wall-side furniture (sideboard / lamp).
   */
  computeMaxRoomDistance(target, dir) {
    let tMax = Infinity;
    const eps = 1e-6;

    if (dir.x > eps) tMax = Math.min(tMax, (ROOM_CAM_BOUNDS.maxX - target.x) / dir.x);
    else if (dir.x < -eps) tMax = Math.min(tMax, (ROOM_CAM_BOUNDS.minX - target.x) / dir.x);

    if (dir.y > eps) tMax = Math.min(tMax, (ROOM_CAM_BOUNDS.maxY - target.y) / dir.y);
    else if (dir.y < -eps) tMax = Math.min(tMax, (ROOM_CAM_BOUNDS.minY - target.y) / dir.y);

    if (dir.z > eps) tMax = Math.min(tMax, (ROOM_CAM_BOUNDS.maxZ - target.z) / dir.z);
    else if (dir.z < -eps) tMax = Math.min(tMax, (ROOM_CAM_BOUNDS.minZ - target.z) / dir.z);

    for (let i = 0; i < ROOM_CAM_OBSTACLES.length; i++) {
      const b = ROOM_CAM_OBSTACLES[i];
      let tEnter = -Infinity;
      let tExit = Infinity;
      let hit = true;

      if (Math.abs(dir.x) < eps) {
        if (target.x < b.minX || target.x > b.maxX) hit = false;
      } else {
        let t1 = (b.minX - target.x) / dir.x;
        let t2 = (b.maxX - target.x) / dir.x;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tEnter = Math.max(tEnter, t1);
        tExit = Math.min(tExit, t2);
      }

      if (hit) {
        if (Math.abs(dir.y) < eps) {
          if (target.y < b.minY || target.y > b.maxY) hit = false;
        } else {
          let t1 = (b.minY - target.y) / dir.y;
          let t2 = (b.maxY - target.y) / dir.y;
          if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          tEnter = Math.max(tEnter, t1);
          tExit = Math.min(tExit, t2);
        }
      }

      if (hit) {
        if (Math.abs(dir.z) < eps) {
          if (target.z < b.minZ || target.z > b.maxZ) hit = false;
        } else {
          let t1 = (b.minZ - target.z) / dir.z;
          let t2 = (b.maxZ - target.z) / dir.z;
          if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          tEnter = Math.max(tEnter, t1);
          tExit = Math.min(tExit, t2);
        }
      }

      if (hit && tExit >= Math.max(tEnter, 0) && tEnter > 0) {
        tMax = Math.min(tMax, tEnter);
      }
    }

    return Number.isFinite(tMax) ? Math.max(0.15, tMax) : this.controls.maxDistance;
  }

  /**
   * Keep the camera strictly inside the interior room walls & clear of wall-side furniture at all
   * times: automatically zooms in along the exact viewing ray when rotating near a wall/corner,
   * and smoothly eases back out toward the user's desired orbit distance in open space.
   */
  enforceCameraInsideRoom(dt = 0, instant = false) {
    if (!this.camera || !this.controls) return;

    // 1. Measure current orbit ray BEFORE clamping target (pan shifts target & camera equally)
    this._camOffset.subVectors(this.camera.position, this.controls.target);
    let rawDist = this._camOffset.length();
    if (rawDist < 1e-5) {
      this._camOffset.set(0, 0.2, 1.0);
      rawDist = this._camOffset.length();
    }
    this._camDir.copy(this._camOffset).divideScalar(rawDist);

    // 2. Clamp orbit target strictly inside ROOM_TARGET_BOUNDS, shifting camera by the same delta
    //    so panning stops cleanly at room boundaries without skewing view direction or distance.
    this._camClampedTarget.set(
      THREE.MathUtils.clamp(this.controls.target.x, ROOM_TARGET_BOUNDS.minX, ROOM_TARGET_BOUNDS.maxX),
      THREE.MathUtils.clamp(this.controls.target.y, ROOM_TARGET_BOUNDS.minY, ROOM_TARGET_BOUNDS.maxY),
      THREE.MathUtils.clamp(this.controls.target.z, ROOM_TARGET_BOUNDS.minZ, ROOM_TARGET_BOUNDS.maxZ)
    );
    this._camTargetDelta.subVectors(this._camClampedTarget, this.controls.target);
    if (this._camTargetDelta.lengthSq() > 1e-10) {
      this.controls.target.copy(this._camClampedTarget);
      this.camera.position.add(this._camTargetDelta);
    }

    // 3. Exact ray-limit against enclosing walls + sideboard/lamp obstacle boxes
    const minDist = this.controls.minDistance;
    const maxCtrlDist = this.controls.maxDistance;
    const maxRoomDist = this.computeMaxRoomDistance(this.controls.target, this._camDir);
    const allowedMax = Math.min(maxCtrlDist, maxRoomDist);

    // 4. Track user manual zoom intent (scroll/pinch) vs. automatic wall-driven zoom
    const distDelta = rawDist - this.lastAppliedDist;
    if (instant || this.camLerp) {
      this.userDesiredDist = THREE.MathUtils.clamp(rawDist, minDist, maxCtrlDist);
    } else if (distDelta < -1e-4) {
      this.userDesiredDist = THREE.MathUtils.clamp(rawDist, minDist, maxCtrlDist);
    } else if (distDelta > 1e-4) {
      const wasPinned = this.lastAppliedDist < this.userDesiredDist - 2e-3;
      const candidate = wasPinned ? this.userDesiredDist + distDelta : rawDist;
      this.userDesiredDist = THREE.MathUtils.clamp(candidate, minDist, maxCtrlDist);
    }

    // 5. Auto-zoom IN immediately to stay inside the room (0-frame clipping),
    //    and smoothly ease back OUT toward userDesiredDist as open space opens up behind the camera.
    const goalDist = Math.min(this.userDesiredDist, allowedMax);
    let nextDist = rawDist;
    if (rawDist > allowedMax) {
      nextDist = allowedMax;
    } else if (instant || this.camLerp) {
      nextDist = goalDist;
    } else if (rawDist < goalDist) {
      const alpha = 1.0 - Math.exp(-Math.max(dt, 0.001) * 6.5);
      nextDist = rawDist + (goalDist - rawDist) * alpha;
      if (Math.abs(goalDist - nextDist) < 1e-4) nextDist = goalDist;
      nextDist = Math.min(nextDist, allowedMax);
    }

    // 6. Position camera strictly along the viewing ray + final hard interior bounds safety clamp
    this.camera.position.copy(this.controls.target).addScaledVector(this._camDir, nextDist);
    this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, ROOM_CAM_BOUNDS.minX, ROOM_CAM_BOUNDS.maxX);
    this.camera.position.y = THREE.MathUtils.clamp(this.camera.position.y, ROOM_CAM_BOUNDS.minY, ROOM_CAM_BOUNDS.maxY);
    this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, ROOM_CAM_BOUNDS.minZ, ROOM_CAM_BOUNDS.maxZ);
    this.camera.lookAt(this.controls.target);

    this.lastAppliedDist = this.camera.position.distanceTo(this.controls.target);
  }

  registerInteractive(rootObj, type, data = {}) {
    if (!rootObj) return;
    rootObj.userData.interactive = { type, ...data };
    this.interactiveRegistry.push({ root: rootObj, type, data });
  }

  triggerDreidelSpin(targetRig = null) {
    // If triggered via HUD button / Spacebar, pick the first idle dreidel so repeated presses spin multiple at once!
    const rig =
      targetRig ||
      this.interactiveDreidels.find((r) => !r.spin || !r.spin.active) ||
      this.primaryDreidel;
    if (!rig) return;
    this.sfx.playWoodSpin();
    const outcome = DREIDEL_OUTCOMES[Math.floor(Math.random() * DREIDEL_OUTCOMES.length)];
    const fullSpins = 9 + Math.floor(Math.random() * 4);
    const currentSpin = rig.spinNode.rotation.y;
    const baseRev = Math.ceil(currentSpin / (Math.PI * 2)) * (Math.PI * 2);
    const targetSpin = baseRev + fullSpins * Math.PI * 2 + outcome.spinAngle;

    const fallDir = Math.random() * 1.4 - 0.7;
    const wasAlreadyUpright = Boolean(rig.spin && rig.spin.active && !rig.fallen);
    rig.fallen = false;
    rig.spin = {
      active: true,
      time: 0,
      duration: 3.1 + Math.random() * 0.55,
      wasFallen: !wasAlreadyUpright,
      startTilt: rig.pivot.rotation.x,
      startPrecession: rig.pivot.rotation.y,
      endPrecession: fallDir + Math.PI * 2 * 3,
      startSpin: currentSpin,
      targetSpin,
      outcome,
    };

    // Only dismiss toast if no other dreidel is currently finishing
    const activeCount = this.interactiveDreidels.filter((r) => r.spin && r.spin.active).length;
    if (activeCount <= 1) {
      const toast = document.getElementById('dreidel-toast');
      if (toast) toast.classList.add('hidden');
    }
  }

  /** Advance gyroscopic spin physics for all active playable dreidels (planted strictly in place, zero gap!). */
  stepDreidels(dt) {
    const flatTilt = DREIDEL_FLAT_TILT;
    for (const rig of this.interactiveDreidels) {
      const st = rig.spin;
      if (!st || !st.active) continue;
      st.time += dt;
      const p = Math.min(1.0, st.time / st.duration);

      // Axial spin decelerates smoothly to stop right as it topples (p ~ 0.90)
      const spinP = Math.min(1.0, p / 0.90);
      const spinEase = 1.0 - Math.pow(1.0 - spinP, 2.7);
      const spinAngle = st.startSpin + (st.targetSpin - st.startSpin) * spinEase;

      let tilt = 0.0;
      let precAngle = st.startPrecession;

      if (p < 0.08 && st.wasFallen) {
        // Phase 1: Lift smoothly back upright onto its spinning tip (contact locked at 0.000 mm!)
        const u = p / 0.08;
        const ease = 1.0 - Math.pow(1.0 - u, 2.0);
        tilt = st.startTilt * (1.0 - ease);
      } else if (p < 0.62) {
        // Phase 2: Fast, stable upright spin strictly in place on its tip (no drifting!)
        const u = (p - 0.08) / 0.54;
        tilt = 0.025 + 0.06 * u * u;
        precAngle = st.startPrecession + u * Math.PI * 5.0;
      } else if (p < 0.84) {
        // Phase 3: Losing angular momentum — widening gyroscopic precession wobble around planted tip
        const u = (p - 0.62) / 0.22;
        tilt = 0.085 + 0.38 * (u * u);
        precAngle = st.startPrecession + Math.PI * 5.0 + u * (st.endPrecession - (st.startPrecession + Math.PI * 5.0));
      } else {
        // Phase 4: Topple sideways flush onto the table with a subtle grounded wood-settle rock!
        const u = (p - 0.84) / 0.16;
        const fallEase = 1.0 - Math.pow(1.0 - Math.min(1.0, u * 1.18), 2.4);
        const bounce = u > 0.72 ? -0.042 * Math.sin(((u - 0.72) / 0.28) * Math.PI) : 0.0;
        tilt = 0.465 + (flatTilt - 0.465) * fallEase + bounce;
        precAngle = st.endPrecession;
      }

      if (p >= 1.0) {
        st.active = false;
        rig.fallen = true;
        this.updateDreidelPose(rig, flatTilt, st.targetSpin, st.endPrecession, 0.0);
        this.showDreidelToast(st.outcome, rig.pivot);
      } else {
        this.updateDreidelPose(rig, tilt, spinAngle, precAngle, 0.0);
      }
    }
  }

  clearDripsForSuf(item) {
    if (!item || !item.drips) return;
    const toRemove = new Set(item.drips);
    for (const d of item.drips) {
      if (d.group.parent) d.group.parent.remove(d.group);
    }
    this.jamDrips = this.jamDrips.filter((d) => !toRemove.has(d));
    item.drips = [];
  }

  spawnOozingJamDrips(item, biteMesh) {
    if (!this.sufganiyotRoot || !biteMesh || !this.jamDripMat) return;
    // Clear previous state drips on this doughnut and spawn fresh viscous ruby strawberry jam tendrils oozing downward!
    this.clearDripsForSuf(item);

    // Exact bite-cavity jam pocket outer lip in doughnut local Three.js space (Blender (x,y,z) -> Three (x,z,-y))
    // Transformed by biteMesh.quaternion so every rotated doughnut drips cleanly straight down the exposed bite face!
    const localAnchor =
      item.state === 1
        ? new THREE.Vector3(0.004, 0.021, 0.0215)
        : item.state === 2
        ? new THREE.Vector3(0.001, 0.020, 0.0105)
        : new THREE.Vector3(-0.008, 0.018, -0.0015);

    const dripOffsets = [
      { dx: 0.000, dy: 0.001, dz: 0.0025, maxDrop: 0.030, rad: 0.0044, speed: 0.72 },
    ];

    dripOffsets.forEach((cfg) => {
      const localPt = localAnchor.clone().add(new THREE.Vector3(cfg.dx, cfg.dy, cfg.dz));
      localPt.applyQuaternion(biteMesh.quaternion).add(biteMesh.position);

      const grp = new THREE.Group();
      const startY = localPt.y;
      grp.position.copy(localPt);

      // Viscous stretched jelly tendril (grows straight downward under gravity from bite lip!)
      const strandGeo = new THREE.CylinderGeometry(cfg.rad * 0.52, cfg.rad * 0.86, 1.0, 10);
      strandGeo.translate(0, -0.5, 0); // anchor top at y = 0
      const strand = new THREE.Mesh(strandGeo, this.jamDripMat);
      strand.scale.set(1, 0.002, 1);
      grp.add(strand);

      // Glossy ruby teardrop bead at the leading tip of the flowing jelly!
      const dropGeo = new THREE.SphereGeometry(cfg.rad * 1.18, 12, 10);
      const drop = new THREE.Mesh(dropGeo, this.jamDripMat);
      drop.scale.set(1.0, 1.28, 0.92);
      grp.add(drop);

      const maxDrop = Math.min(cfg.maxDrop, Math.max(0.012, startY - 0.010));
      const reachesPlatter = startY - maxDrop <= 0.013;

      // Tiny glossy jam puddle forming right on the porcelain platter when a lower-ring drip reaches it!
      const puddleGeo = new THREE.CylinderGeometry(cfg.rad * 1.75, cfg.rad * 1.95, 0.0014, 14);
      const puddle = new THREE.Mesh(puddleGeo, this.jamDripMat);
      puddle.position.set(0, 0.0098 - startY, 0);
      puddle.scale.set(0.01, 1, 0.01);
      puddle.visible = false;
      grp.add(puddle);

      this.sufganiyotRoot.add(grp);
      const dripRec = {
        group: grp,
        strand,
        drop,
        puddle,
        reachesPlatter,
        progress: 0,
        maxDrop,
        speed: cfg.speed,
      };
      item.drips.push(dripRec);
      this.jamDrips.push(dripRec);
    });
  }

  biteSufganiyah(index) {
    const item = this.sufganiyotItems[index];
    if (!item || item.state >= 4) return;

    this.sfx.playBite();
    item.state += 1;
    item.popTimer = 0.24;
    item.states.forEach((obj, idx) => {
      obj.visible = idx === item.state;
    });

    if (item.state >= 1 && item.state <= 3 && item.states[item.state]) {
      this.spawnOozingJamDrips(item, item.states[item.state]);
    } else if (item.state >= 4) {
      this.clearDripsForSuf(item);
    }

    const msgs = [
      null,
      ['🍩', 'First Bite!', 'Warm ruby strawberry jelly oozing from the bite — click again for another bite!'],
      ['🍩', 'Second Bite!', 'Halfway through this fresh sufganiyah with oozing ruby jam'],
      ['🍩', 'Almost Gone!', 'One last powdered-sugar morsel left'],
      ['✨', 'Sufganiyah Finished!', 'Click another doughnut—or click the platter when empty to serve a fresh batch'],
    ];
    const [sym, title, desc] = msgs[item.state];
    this.showActionToast(sym, title, desc);
  }

  refillSufganiyotIfEmpty() {
    if (!this.sufganiyotItems.length) return;
    const allEaten = this.sufganiyotItems.every((s) => s.state >= 4);
    if (!allEaten) return;
    this.sfx.playChime(987.7);
    for (const item of this.sufganiyotItems) {
      this.clearDripsForSuf(item);
      item.state = 0;
      item.popTimer = 0.28;
      item.states.forEach((obj, idx) => {
        obj.visible = idx === 0;
      });
    }
    this.showActionToast('🍩', 'Fresh Sufganiyot Served!', 'Five warm powdered-sugar jelly doughnuts ready to enjoy');
  }

  eatLatke(index) {
    const item = this.latkeItems[index];
    if (!item || item.eaten) return;
    this.sfx.playBite();
    item.eaten = true;
    item.mesh.visible = false;
    if (item.sourCream) item.sourCream.visible = false;
    if (item.applesauce) item.applesauce.visible = false;
    const rem = this.latkeItems.filter((l) => !l.eaten).length;
    if (rem > 0) {
      const topNote =
        item.topping === 'sour_cream'
          ? ' with cool sour cream & chives!'
          : item.topping === 'applesauce'
          ? ' with warm spiced applesauce!'
          : ' — click the sour cream or applesauce bowls to top the rest!';
      this.showActionToast('🥔', `Crispy Latke! (${rem} left)`, `Freshly fried golden potato pancake${topNote}`);
    } else {
      this.showActionToast('✨', 'All Latkes Enjoyed!', 'Click the empty plate to serve a fresh sizzling batch');
    }
  }

  refillLatkesIfEmpty() {
    if (!this.latkeItems.length) return;
    const allEaten = this.latkeItems.every((l) => l.eaten);
    if (!allEaten) {
      this.showActionToast('🥔', 'Crispy Potato Latkes', 'Click any latke to taste it, or click the sour cream & applesauce bowls to add toppings!');
      return;
    }
    this.sfx.playChime(1046.5);
    for (const item of this.latkeItems) {
      item.eaten = false;
      item.topping = null;
      item.mesh.visible = true;
      if (item.sourCream) item.sourCream.visible = false;
      if (item.applesauce) item.applesauce.visible = false;
    }
    this.showActionToast('🥔', 'Fresh Batch of Latkes!', 'Six piping-hot crispy shredded-potato latkes straight from the pan');
  }

  topNextLatke(kind) {
    // Prefer the topmost untopped remaining latke (#6 -> #1), then one with a different topping
    const remaining = this.latkeItems.filter((l) => !l.eaten).reverse();
    const target = remaining.find((l) => !l.topping) || remaining.find((l) => l.topping !== kind) || remaining[0];
    if (!target) {
      this.showActionToast('🥄', kind === 'sour_cream' ? 'Sour Cream & Chives' : 'Spiced Applesauce', 'Click the empty latke plate first to serve a fresh batch!');
      return;
    }
    this.sfx.playChime(kind === 'sour_cream' ? 1480.0 : 1318.5);
    target.topping = kind;
    if (target.sourCream) target.sourCream.visible = kind === 'sour_cream';
    if (target.applesauce) target.applesauce.visible = kind === 'applesauce';
    this.showActionToast(
      kind === 'sour_cream' ? '🥣' : '🍎',
      kind === 'sour_cream' ? 'Sour Cream & Chives Added!' : 'Spiced Applesauce Added!',
      kind === 'sour_cream'
        ? 'A cool swirl of sour cream with fresh chives spooned onto a crispy latke'
        : 'Warm golden cinnamon applesauce spooned onto a crispy latke'
    );
  }

  sipKiddushWine() {
    if (this.wineLevel > 0) {
      this.sfx.playLchaimToast();
      this.wineLevel -= 1;
      this.wineSipAnim = 0.68;
      for (const [lvlStr, mesh] of Object.entries(this.wineLevels)) {
        mesh.visible = Number(lvlStr) === this.wineLevel;
      }
      const labels = {
        3: ["🥂", "L'Chaim! (1st Sip)", 'Glasses clink! Kiddush cup is ¾ full — click again for another toast'],
        2: ["🥂", "L'Chaim! (2nd Sip)", 'Half a cup of kosher red wine remaining'],
        1: ["🥂", "L'Chaim! (3rd Sip)", 'One last sip left in the sterling silver goblet'],
        0: ["✨", "L'Chaim! Cup Empty", 'Every drop enjoyed — click the Kiddush cup again to refill'],
      };
      const [sym, title, desc] = labels[this.wineLevel];
      this.showActionToast(sym, title, desc);
    } else {
      this.sfx.playWineSip(true);
      this.wineLevel = 4;
      this.wineSipAnim = 0.42;
      for (const [lvlStr, mesh] of Object.entries(this.wineLevels)) {
        mesh.visible = Number(lvlStr) === 4;
      }
      this.showActionToast('🍷', 'Kiddush Cup Refilled', 'Brimming with deep ruby kosher red wine — ready for another L\'Chaim!');
    }
  }

  spinGeltCoin(coinIdx, silent = false) {
    if (!this.coinPhysics || !this.geltCoins[coinIdx]) return;
    this.coinPhysics.launchCoin(coinIdx, { strength: 1.0, silent });
    if (!silent) {
      this.showActionToast('🪙', 'Hanukkah Gelt!', 'Gold & silver chocolate coins flipping and clinking across the table');
    }
  }

  jingleGeltPouch() {
    this.geltPouchJiggle = 0.65;
    this.sfx.playCoinBagJingle();
    // Pop top stack & nearby scattered coins playfully with real collisions!
    const pick = [5, 9, 13, 15, 18].filter((i) => i < this.geltCoins.length).slice(0, 3);
    pick.forEach((idx, k) => {
      window.setTimeout(() => this.coinPhysics && this.coinPhysics.launchCoin(idx, { strength: 0.85, silent: true }), k * 75);
    });
    this.showActionToast('💰', 'Gelt Pouch!', 'Clinking chocolate coins ready for the dreidel pot');
  }

  toggleChallahCover() {
    this.challahUncovered = !this.challahUncovered;
    if (!this.challahUncovered) {
      this.challahHovered = false;
    }
    if (this.challahCloth) {
      this.challahCloth.setUncovered(this.challahUncovered);
    }
    this.sfx.playClothRustle();
    const uncoveredDetail =
      this.challahBiteState < 4
        ? 'Hamotzi Lechem Min Ha\'aretz — cloth peels back; click the challah to take a bite, or click the cover to re-drape'
        : 'Embroidered cover lifted — click the walnut board to serve a fresh braided Shabbat challah';
    this.showActionToast(
      'ח',
      this.challahUncovered ? 'Challah Uncovered' : 'Challah Covered',
      this.challahUncovered
        ? uncoveredDetail
        : 'Embroidered challah cover drapes naturally back over the loaf',
      { anchor: { root: this.challahRoot, type: 'challah_cover' } }
    );
  }

  eatChallahBite() {
    if (!this.challahUncovered) {
      this.toggleChallahCover();
      return;
    }
    if (this.challahBiteState >= 4) {
      this.refillChallahIfEmpty();
      return;
    }

    this.sfx.playBite();
    this.challahBiteState += 1;
    this.challahPopTimer = 0.26;
    if (this.challahBiteState >= 4) {
      this.challahHovered = false;
    }

    for (let i = 0; i < this.challahStates.length; i++) {
      this.challahStates[i].visible = i === this.challahBiteState;
    }
    for (const c of this.challahCrumbPieces) {
      c.mesh.visible = this.challahBiteState >= c.minState;
    }
    if (this.challahCloth) {
      this.challahCloth.setBiteState(this.challahBiteState);
    }

    const msgs = [
      null,
      ['ח', 'Hamotzi! First Bite of Challah (¾ left)', 'Warm, soft braided Shabbat challah with a golden egg-wash crust — click again for another bite'],
      ['ח', 'Second Bite of Challah (½ left)', 'Half the braided Shabbat loaf enjoyed — tender golden crumb and rich crust'],
      ['ח', 'Third Bite — Last Piece!', 'One golden braided heel left on the walnut board'],
      ['✦', 'Shabbat Challah Enjoyed!', 'Only golden crumbs remain — click the walnut board to serve a fresh braided loaf'],
    ];
    const [sym, title, desc] = msgs[this.challahBiteState];
    this.showActionToast(sym, title, desc, {
      anchor: { root: this.challahRoot, type: 'challah_loaf' },
    });
  }

  refillChallahIfEmpty() {
    if (this.challahBiteState < 4) return;
    this.sfx.playChime(1046.5);
    this.challahBiteState = 0;
    this.challahPopTimer = 0.28;
    for (let i = 0; i < this.challahStates.length; i++) {
      this.challahStates[i].visible = i === 0;
    }
    for (const c of this.challahCrumbPieces) {
      c.mesh.visible = false;
    }
    if (this.challahCloth) {
      this.challahCloth.setBiteState(0);
    }
    this.showActionToast(
      'ח',
      'Fresh Shabbat Challah Served!',
      'A warm, newly braided golden challah loaf ready for Hamotzi',
      { anchor: { root: this.challahRoot, type: 'challah_board' } }
    );
  }

  toggleJerusalemSphere() {
    this.jerusalemSphereSpinning = !this.jerusalemSphereSpinning;
    this.sfx.playChime(this.jerusalemSphereSpinning ? 1174.66 : 880.0);
    this.showActionToast(
      '🌍',
      this.jerusalemSphereSpinning ? 'Frank Meisler — Jerusalem Sphere' : 'Jerusalem Sphere Paused',
      this.jerusalemSphereSpinning
        ? 'The 24K gold & silver Old City of Jerusalem revolves slowly on its rod — click again to stop'
        : 'Click the sculpture anytime to resume revolving the Old City of Jerusalem'
    );
    return this.jerusalemSphereSpinning;
  }

  toggleRoomLamps() {
    // On Shabbat (computed dynamically from the selected date), electric lights cannot be switched off!
    if (isShabbatForSelection(this.activeNight, this.mode, this.getEffectiveNow(), this.previewYear)) {
      this.roomLightsOff = false;
      this.showActionToast(
        '✡',
        'Shabbat — Lights Stay On',
        'On Shabbat, electric lights cannot be switched on or off'
      );
      return false;
    }
    this.roomLightsOff = !this.roomLightsOff;
    this.sfx.playSwitchClick();
    this.showActionToast(
      '✡',
      this.roomLightsOff ? 'Room Lights Off — Candlelight Only' : 'Room Lights On',
      this.roomLightsOff
        ? 'The room is now illuminated solely by the warm glow and dancing shadows of the Hanukkiah candles'
        : 'Wall sconces and sideboard lamp turned back on'
    );
    return this.roomLightsOff;
  }

  handleInteractiveClick(info) {
    switch (info.type) {
      case 'dreidel':
        this.triggerDreidelSpin(info.rig);
        break;
      case 'dreidel_large':
        this.dreidelLargeSpin = 1.6;
        this.sfx.playChime(1174.6);
        this.showActionToast('✡', 'Heirloom Filigree Dreidel', 'נ ג ה ש — Nes Gadol Hayah Sham ("A great miracle happened there")');
        break;
      case 'coin':
        this.spinGeltCoin(info.coinIdx);
        break;
      case 'gelt_pouch':
        this.jingleGeltPouch();
        break;
      case 'sufganiyah':
        this.biteSufganiyah(info.sufIndex);
        break;
      case 'platter':
        this.refillSufganiyotIfEmpty();
        break;
      case 'latke':
        this.eatLatke(info.latkeIndex);
        break;
      case 'latkes_plate':
        this.refillLatkesIfEmpty();
        break;
      case 'sour_cream_bowl':
        this.topNextLatke('sour_cream');
        break;
      case 'applesauce_bowl':
        this.topNextLatke('applesauce');
        break;
      case 'kiddush':
        this.sipKiddushWine();
        break;
      case 'challah':
      case 'challah_cover':
        this.toggleChallahCover();
        break;
      case 'challah_loaf':
        this.eatChallahBite();
        break;
      case 'challah_board':
        if (!this.challahUncovered) {
          this.toggleChallahCover();
        } else if (this.challahBiteState >= 4) {
          this.refillChallahIfEmpty();
        } else {
          this.eatChallahBite();
        }
        break;
      case 'candle':
        this.sfx.playFlameWhoosh(false);
        this.flameRig.flareFlame(info.flame);
        this.showActionToast('🔥', info.label || 'Hanukkah Candle', 'Warm candlelight dances and flickers across the sterling silver');
        break;
      case 'hanukkiah_body': {
        this.sfx.playFlameWhoosh(true);
        const nextNight = this.activeNight >= 8 ? 1 : this.activeNight + 1;
        this.selectNight(nextNight);
        this.showActionToast('🕎', `Lighting Night ${nextNight}`, 'Candles placed right → left and lit left → right with the Shamash');
        break;
      }
      case 'candle_box':
        if (this.matchStrike) this.matchStrike.trigger();
        this.showActionToast('🔥', 'Matchbox Opened & Struck!', 'The drawer slides open, a match strikes with a lightning-fast flash, and catches fire');
        break;
      case 'votive':
        this.sfx.playFlameWhoosh(false);
        this.flameRig.flareFlame(info.flame);
        this.showActionToast('🕯️', 'Cobalt Votive Candle', 'Warm amber flame shimmering through frosted cobalt glass');
        break;
      case 'rebbe_portrait':
        this.toggleRebbeSpeech();
        break;
      case 'star_wall':
        this.starWallSpin = 1.2;
        this.sfx.playChime(1318.5);
        this.showActionToast('✡', 'Magen David Medallion', 'Brushed sterling silver & cobalt enamel Star of David');
        break;
      case 'star_window':
        this.windowStarSpinVel = 9.5;
        this.windowStarReturn = null;
        this.sfx.playChime(1760.0);
        this.showActionToast('❄️', 'Crystal Star Ornament', 'Sparkling in the winter candlelight above Jerusalem');
        break;
      case 'window_glass':
        this.sfx.playFlameWhoosh(false);
        if (this.winterExterior) this.winterExterior.triggerSnowGust();
        this.showActionToast('❄️', 'Jerusalem — Winter Night', 'Gentle winter snow swirling over the Old City, Western Wall & Dome of the Rock');
        break;
      case 'lamps':
        this.toggleRoomLamps();
        break;
      case 'jerusalem_sphere':
        this.toggleJerusalemSphere();
        break;
      case 'maccabees_book':
        this.openMaccabeesStory();
        break;
      case 'curtain':
        if (info.panel) {
          const closed = info.panel.toggle();
          this.sfx.playClothRustle();
          this.showActionToast(
            '🪟',
            closed ? `${info.panel.label} Drawn Closed` : `${info.panel.label} Tied Back`,
            closed
              ? 'Tieback cord releases and the velvet folds glide across the winter window'
              : 'Velvet pleats gather to the side and cinch snugly with the braided tieback cord'
          );
        }
        break;
      default:
        break;
    }
  }

  updateMusicHUD({ isPlaying, trackTitle }) {
    const btn = document.getElementById('btn-music');
    const nextBtn = document.getElementById('btn-next-track');
    if (!btn) return;
    btn.classList.toggle('playing', isPlaying);
    btn.setAttribute('aria-pressed', String(isPlaying));
    btn.textContent = isPlaying ? '♪ Music: On' : '♪ Music: Off';
    btn.title = isPlaying ? `Playing: ${trackTitle} — Click to turn off (M)` : 'Turn Hanukkah music on (M)';
    if (nextBtn) {
      nextBtn.classList.toggle('hidden', !isPlaying);
      nextBtn.title = `Playing: ${trackTitle} — Next melody`;
    }
  }

  syncMusicDucking() {
    if (!this.musicPlayer) return;
    const rebbeTalking = Boolean(this.rebbeSpeechActive || this.sfx?.isRebbeSpeaking?.());
    const storyTalking = Boolean(this.maccabeesStory?.isNarrating?.());
    this.musicPlayer.setDucked(rebbeTalking || storyTalking);
  }

  openMaccabeesStory(startScene = 0) {
    if (!this.maccabeesStory || this.maccabeesStory.isOpen) return;

    // Pause Rebbe portrait speech cleanly if active so two voices never overlap
    if (this.rebbeSpeechActive || this.sfx?.isRebbeSpeaking?.()) {
      this.stopRebbeSpeech(false);
    }

    // Remember current interior camera pose so closing the storybook glides gently back
    if (this.camera && this.controls) {
      this.preStoryCamState = {
        pos: this.camera.position.clone(),
        target: this.controls.target.clone(),
      };
      // Smoothly frame the sideboard & Book of the Maccabees while staying strictly inside the room
      this.camLerp = {
        startPos: this.camera.position.clone(),
        endPos: new THREE.Vector3(1.52, 1.24, 0.36),
        startTarget: this.controls.target.clone(),
        endTarget: new THREE.Vector3(2.44, 0.90, 0.02),
        t: 0,
        duration: 0.85,
      };
    }

    // Dismiss any temporary toast so the illuminated folio opens cleanly
    const toast = document.getElementById('dreidel-toast');
    if (toast && !this.rebbeSpeechActive) toast.classList.add('hidden');

    this.maccabeesStory.open(startScene);
  }

  toggleRebbeSpeech() {
    if (this.rebbeSpeechActive || this.sfx.isRebbeSpeaking()) {
      this.stopRebbeSpeech(true);
      return;
    }
    this.rebbeSpeechActive = true;
    this.musicPlayer.setDucked(true);
    this.showActionToast(
      '✡',
      'The Lubavitcher Rebbe',
      '"B\'simcha u\'v\'tuv levav…" — With joy and gladness of heart (click portrait or Stop to end)',
      { persistent: true, stoppable: true, anchor: { root: this.rebbePortraitRoot, type: 'rebbe_portrait' } }
    );
    this.sfx
      .playRebbeSpeech({
        onStart: () => {
          this.rebbeSpeechActive = true;
          this.musicPlayer.setDucked(true);
        },
        onEnd: () => {
          this.rebbeSpeechActive = false;
          this.syncMusicDucking();
          const stopBtn = document.getElementById('btn-toast-stop');
          if (stopBtn) stopBtn.classList.add('hidden');
          const toast = document.getElementById('dreidel-toast');
          if (toast && !toast.classList.contains('hidden')) {
            if (this.toastTimer) clearTimeout(this.toastTimer);
            this.toastTimer = setTimeout(() => toast.classList.add('hidden'), 2200);
          }
        },
      })
      .then((started) => {
        if (!started && this.rebbeSpeechActive) {
          this.rebbeSpeechActive = false;
          this.syncMusicDucking();
          const stopBtn = document.getElementById('btn-toast-stop');
          if (stopBtn) stopBtn.classList.add('hidden');
        }
      });
  }

  stopRebbeSpeech(showStoppedNote = false) {
    this.rebbeSpeechActive = false;
    this.sfx.stopRebbeSpeech(true);
    this.syncMusicDucking();
    const stopBtn = document.getElementById('btn-toast-stop');
    if (stopBtn) stopBtn.classList.add('hidden');
    if (showStoppedNote) {
      this.showActionToast(
        '✡',
        'The Lubavitcher Rebbe',
        'Audio stopped — click the portrait anytime to listen again',
        { anchor: { root: this.rebbePortraitRoot, type: 'rebbe_portrait' } }
      );
    } else {
      const toast = document.getElementById('dreidel-toast');
      if (toast) toast.classList.add('hidden');
    }
  }

  /** Project a 3D Object3D's bounding box into viewport screen pixels (null if off-screen). */
  projectObjectScreenRect(rootObj, { pad = 12, extraTopMeters = 0, includeHidden = false } = {}) {
    if (!rootObj || !this.camera) return null;
    this.camera.updateMatrixWorld(true);
    rootObj.updateMatrixWorld(true);

    const worldBox = new THREE.Box3();
    const tmpBox = new THREE.Box3();
    let hasMesh = false;
    const collect = (allowHidden) => {
      rootObj.traverse((o) => {
        if (!o.isMesh || !o.geometry || (!allowHidden && !o.visible)) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        tmpBox.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
        if (!hasMesh) {
          worldBox.copy(tmpBox);
          hasMesh = true;
        } else {
          worldBox.union(tmpBox);
        }
      });
    };
    collect(includeHidden);
    if (!hasMesh && !includeHidden) collect(true);
    if (!hasMesh || worldBox.isEmpty()) return null;
    if (extraTopMeters > 0) worldBox.max.y += extraTopMeters;

    const W = window.innerWidth;
    const H = window.innerHeight;
    const v = new THREE.Vector3();
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let anyInFront = false;

    const xs = [worldBox.min.x, (worldBox.min.x + worldBox.max.x) * 0.5, worldBox.max.x];
    const ys = [worldBox.min.y, (worldBox.min.y + worldBox.max.y) * 0.5, worldBox.max.y];
    const zs = [worldBox.min.z, (worldBox.min.z + worldBox.max.z) * 0.5, worldBox.max.z];
    for (let ix = 0; ix < 3; ix++) {
      for (let iy = 0; iy < 3; iy++) {
        for (let iz = 0; iz < 3; iz++) {
          v.set(xs[ix], ys[iy], zs[iz]).project(this.camera);
          if (v.z > 1.0) continue;
          anyInFront = true;
          const sx = (v.x * 0.5 + 0.5) * W;
          const sy = (-v.y * 0.5 + 0.5) * H;
          if (sx < minX) minX = sx;
          if (sx > maxX) maxX = sx;
          if (sy < minY) minY = sy;
          if (sy > maxY) maxY = sy;
        }
      }
    }
    if (!anyInFront || maxX < 0 || minX > W || maxY < 0 || minY > H) return null;

    const left = Math.max(0, minX - pad);
    const right = Math.min(W, maxX + pad);
    const top = Math.max(0, minY - pad);
    const bottom = Math.min(H, maxY + pad);
    return { left, top, right, bottom, cx: (left + right) * 0.5, cy: (top + bottom) * 0.5 };
  }

  /**
   * Dynamically place #dreidel-toast near the clicked object while guaranteeing zero overlap
   * with both the hanukkiah (including flames) and the clicked object across all views & viewports.
   */
  positionActionToast(anchorOverride = null) {
    const toast = document.getElementById('dreidel-toast');
    if (!toast) return;

    const W = window.innerWidth;
    const H = window.innerHeight;
    const isMobile = W <= 720;
    const marginX = isMobile ? 8 : 14;
    const marginY = isMobile ? 4 : 8;

    const hudHidden = this.hud && this.hud.classList.contains('hidden');
    const hdrEl = !hudHidden ? document.querySelector('.hud-header') : null;
    const ftrEl = !hudHidden ? document.querySelector('.hud-footer') : null;
    const hdrRect = hdrEl ? hdrEl.getBoundingClientRect() : null;
    const ftrRect = ftrEl ? ftrEl.getBoundingClientRect() : null;

    const safe = {
      left: marginX,
      right: W - marginX,
      top: hdrRect && hdrRect.height > 0 ? Math.max(marginY, hdrRect.bottom + marginY) : marginY,
      bottom: ftrRect && ftrRect.height > 0 ? Math.min(H - marginY, ftrRect.top - marginY) : H - marginY,
    };

    const toastW = Math.min(toast.offsetWidth || 280, Math.max(120, safe.right - safe.left));
    const toastH = Math.min(toast.offsetHeight || 56, Math.max(40, safe.bottom - safe.top));
    const maxLeft = Math.max(safe.left, safe.right - toastW);
    const maxTop = Math.max(safe.top, safe.bottom - toastH);
    const clampX = (x) => Math.max(safe.left, Math.min(maxLeft, x));
    const clampY = (y) => Math.max(safe.top, Math.min(maxTop, y));

    const hanPad = isMobile ? 6 : 14;
    const hanRect = this.projectObjectScreenRect(this.hanukkiahRoot, { pad: hanPad, extraTopMeters: 0.08 });
    const anchor = anchorOverride || this._toastAnchor || null;

    let targetRect = null;
    if (anchor) {
      const isHanukkiahClick = anchor.type === 'candle' || anchor.type === 'hanukkiah_body';
      const isBroadSurface = anchor.type === 'window_glass' || anchor.type === 'lamps' || anchor.type === 'curtain';
      // Keep the whole latke plate, sufganiyot platter, or challah board clear when clicking a piece
      const targetObj =
        anchor.type === 'latke' && this.latkesRoot
          ? this.latkesRoot
          : anchor.type === 'sufganiyah' && this.sufganiyotRoot
          ? this.sufganiyotRoot
          : (anchor.type === 'challah_loaf' || anchor.type === 'challah_cover' || anchor.type === 'challah_board') && this.challahRoot
          ? this.challahRoot
          : anchor.root;
      if (isHanukkiahClick && hanRect) {
        targetRect = hanRect;
      } else if (targetObj && !isBroadSurface) {
        const proj = this.projectObjectScreenRect(targetObj, { pad: 12 });
        const safeArea = Math.max(1, (safe.right - safe.left) * (safe.bottom - safe.top));
        if (proj && (proj.right - proj.left) * (proj.bottom - proj.top) < safeArea * 0.45) {
          targetRect = proj;
        }
      }
      if (!targetRect && typeof anchor.x === 'number' && typeof anchor.y === 'number') {
        const half = 28;
        targetRect = {
          left: Math.max(0, anchor.x - half),
          right: Math.min(W, anchor.x + half),
          top: Math.max(0, anchor.y - half),
          bottom: Math.min(H, anchor.y + half),
          cx: anchor.x,
          cy: anchor.y,
        };
      }
    }

    const ax = anchor && typeof anchor.x === 'number' ? anchor.x : targetRect ? targetRect.cx : safe.left + toastW * 0.5;
    const ay = anchor && typeof anchor.y === 'number' ? anchor.y : targetRect ? targetRect.cy : safe.bottom - toastH * 0.5;
    const gap = 12;

    const candidates = [];
    const addCand = (x, y, bias = 0) => {
      candidates.push({ x: clampX(x), y: clampY(y), bias });
    };

    if (targetRect) {
      // Natural side-by-side & vertical anchors around the clicked object
      addCand(targetRect.right + gap, ay - toastH * 0.5, 0);
      addCand(targetRect.left - gap - toastW, ay - toastH * 0.5, 0);
      addCand(ax - toastW * 0.5, targetRect.top - gap - toastH, 6);
      addCand(ax - toastW * 0.5, targetRect.bottom + gap, 8);
      // Edge-aligned above/below & diagonals for tight corners
      addCand(targetRect.left, targetRect.top - gap - toastH, 12);
      addCand(targetRect.right - toastW, targetRect.top - gap - toastH, 12);
      addCand(targetRect.left, targetRect.bottom + gap, 14);
      addCand(targetRect.right - toastW, targetRect.bottom + gap, 14);
      addCand(targetRect.right + gap, targetRect.top, 16);
      addCand(targetRect.left - gap - toastW, targetRect.top, 16);
      addCand(targetRect.right + gap, targetRect.bottom - toastH, 16);
      addCand(targetRect.left - gap - toastW, targetRect.bottom - toastH, 16);
    }

    if (hanRect) {
      // Explicitly clear spots beside, above, and below the hanukkiah
      addCand(hanRect.right + gap, ay - toastH * 0.5, 18);
      addCand(hanRect.left - gap - toastW, ay - toastH * 0.5, 18);
      addCand(hanRect.right + gap, safe.bottom - toastH, 24);
      addCand(hanRect.left - gap - toastW, safe.bottom - toastH, 24);
      addCand((safe.left + safe.right - toastW) * 0.5, hanRect.top - gap - toastH, 22);
      addCand((safe.left + safe.right - toastW) * 0.5, hanRect.bottom + gap, 22);
    }

    // Safe corner & top/bottom edge fallbacks
    addCand(safe.left, safe.bottom - toastH, 30);
    addCand(safe.right - toastW, safe.bottom - toastH, 30);
    addCand(safe.left, safe.top, 32);
    addCand(safe.right - toastW, safe.top, 32);
    addCand((safe.left + safe.right - toastW) * 0.5, safe.bottom - toastH, 34);
    addCand((safe.left + safe.right - toastW) * 0.5, safe.top, 34);

    const overlapArea = (c, r) => {
      if (!r) return 0;
      const ox = Math.max(0, Math.min(c.x + toastW, r.right) - Math.max(c.x, r.left));
      const oy = Math.max(0, Math.min(c.y + toastH, r.bottom) - Math.max(c.y, r.top));
      return ox * oy;
    };

    let best = candidates[0];
    let bestScore = Infinity;
    for (const c of candidates) {
      const hanOvl = overlapArea(c, hanRect);
      const tgtOvl = targetRect && targetRect !== hanRect ? overlapArea(c, targetRect) : 0;
      const cx = c.x + toastW * 0.5;
      const cy = c.y + toastH * 0.5;
      const dist = Math.hypot(cx - ax, cy - ay);
      // Strictly avoid hanukkiah first, avoid clicked object second, then choose closest natural spot
      const score = hanOvl * 10000 + tgtOvl * 1000 + dist + c.bias;
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }

    toast.style.left = `${Math.round(best.x)}px`;
    toast.style.top = `${Math.round(best.y)}px`;
  }

  repositionVisibleToast() {
    const toast = document.getElementById('dreidel-toast');
    if (toast && !toast.classList.contains('hidden')) {
      this.positionActionToast();
    }
  }

  showActionToast(symbol, title, detail, { persistent = false, stoppable = false, anchor = null } = {}) {
    const toast = document.getElementById('dreidel-toast');
    if (!toast) return;
    if (anchor) {
      this._toastAnchor = anchor;
    }
    const letterEl = document.getElementById('dreidel-letter');
    const nameEl = document.getElementById('dreidel-name');
    const meaningEl = document.getElementById('dreidel-meaning');
    const stopBtn = document.getElementById('btn-toast-stop');
    if (letterEl) letterEl.textContent = symbol;
    if (nameEl) nameEl.textContent = title;
    if (meaningEl) meaningEl.textContent = detail;
    if (stopBtn) stopBtn.classList.toggle('hidden', !stoppable);
    this.positionActionToast(anchor);
    toast.classList.remove('hidden');
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (!persistent) {
      this.toastTimer = setTimeout(() => toast.classList.add('hidden'), 4400);
    }
  }

  showDreidelToast(outcome, dreidelRoot = null) {
    const anchor = dreidelRoot ? { root: dreidelRoot, type: 'dreidel' } : null;
    this.showActionToast(outcome.letter, outcome.name, outcome.meaning, { anchor });
  }

  bindHUD() {
    document.querySelectorAll('.night-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.night;
        if (val === 'auto') {
          this.selectAutoNight();
        } else {
          this.selectNight(Number(val));
        }
      });
    });

    const yearPrevBtn = document.getElementById('btn-year-prev');
    if (yearPrevBtn) {
      yearPrevBtn.addEventListener('click', () => this.selectYear(this.previewYear - 1));
    }
    const yearNextBtn = document.getElementById('btn-year-next');
    if (yearNextBtn) {
      yearNextBtn.addEventListener('click', () => this.selectYear(this.previewYear + 1));
    }

    document.querySelectorAll('.camera-bar .pill[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => this.goToCamera(btn.dataset.cam));
    });

    const spinBtn = document.getElementById('btn-spin-dreidel');
    if (spinBtn) {
      spinBtn.addEventListener('click', () => {
        this.triggerDreidelSpin();
      });
    }

    const musicBtn = document.getElementById('btn-music');
    if (musicBtn) {
      musicBtn.addEventListener('click', () => {
        this.musicFirstTouchHandled = true;
        this.musicPlayer.toggle();
      });
    }

    const nextTrackBtn = document.getElementById('btn-next-track');
    if (nextTrackBtn) {
      nextTrackBtn.addEventListener('click', () => {
        this.musicFirstTouchHandled = true;
        this.musicPlayer.nextTrack();
      });
    }

    const showHudBtn = document.getElementById('btn-show-hud');
    const toggleHud = () => {
      if (!this.hud) return;
      const hidden = this.hud.classList.toggle('hidden');
      if (showHudBtn) showHudBtn.classList.toggle('hidden', !hidden);
    };
    const toggleHudBtn = document.getElementById('btn-toggle-hud');
    if (toggleHudBtn) toggleHudBtn.addEventListener('click', toggleHud);
    if (showHudBtn) showHudBtn.addEventListener('click', toggleHud);

    const toastStopBtn = document.getElementById('btn-toast-stop');
    if (toastStopBtn) {
      toastStopBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.stopRebbeSpeech(true);
      });
    }

    // Unified raycaster for ALL interactive objects in the room!
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = null;
    let lastPointerClickTime = 0;

    const isEffectivelyVisible = (obj) => {
      let cur = obj;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    };

    const findInteractiveHit = (obj) => {
      let cur = obj;
      while (cur) {
        if (cur.userData && cur.userData.interactive) {
          return { info: cur.userData.interactive, root: cur };
        }
        cur = cur.parent;
      }
      return null;
    };

    const getVisibleInteractiveRoots = () =>
      this.interactiveRegistry
        .map((e) => e.root)
        .filter((r) => r && isEffectivelyVisible(r));

    const setPointerNDC = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      return true;
    };

    const pickInteractiveAt = (clientX, clientY) => {
      if (!setPointerNDC(clientX, clientY)) return null;
      raycaster.setFromCamera(pointer, this.camera);
      const hits = raycaster.intersectObjects(getVisibleInteractiveRoots(), true);
      for (const h of hits) {
        if (!isEffectivelyVisible(h.object)) continue;
        const hit = findInteractiveHit(h.object);
        if (hit) return hit;
      }
      return null;
    };

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.isLoaded) return;
      const hit = pickInteractiveAt(e.clientX, e.clientY);
      this.canvas.style.cursor = hit ? 'pointer' : 'grab';
      this.challahHovered = Boolean(
        this.challahUncovered &&
          this.challahBiteState < 4 &&
          hit &&
          hit.info.type === 'challah_loaf'
      );
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.challahHovered = false;
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (!pointerDownPos) return;
      const down = pointerDownPos;
      pointerDownPos = null;
      const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (dist > 6) return;
      lastPointerClickTime = performance.now();
      const hit = pickInteractiveAt(e.clientX, e.clientY);
      if (hit) {
        this._toastAnchor = { root: hit.root, type: hit.info.type, x: e.clientX, y: e.clientY };
        this.handleInteractiveClick(hit.info);
      }
    });

    // Fallback for synthetic click events dispatched directly without a preceding pointerdown/pointerup pair
    this.canvas.addEventListener('click', (e) => {
      if (!this.isLoaded) return;
      if (performance.now() - lastPointerClickTime < 120) return;
      const hit = pickInteractiveAt(e.clientX, e.clientY);
      if (hit) {
        this._toastAnchor = { root: hit.root, type: hit.info.type, x: e.clientX, y: e.clientY };
        this.handleInteractiveClick(hit.info);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (!this.isLoaded) return;
      if (e.key >= '0' && e.key <= '8') {
        this.selectNight(Number(e.key));
      } else if (e.key === 'a' || e.key === 'A') {
        this.selectAutoNight();
      } else if (e.key === 'r' || e.key === 'R') {
        this.goToCamera('overview');
      } else if (e.key === 'h' || e.key === 'H') {
        toggleHud();
      } else if (e.key === 'm' || e.key === 'M') {
        this.musicPlayer.toggle();
      } else if (e.key === 'l' || e.key === 'L') {
        this.toggleRoomLamps();
      } else if (e.key === 'Escape' && (this.rebbeSpeechActive || this.sfx.isRebbeSpeaking())) {
        this.stopRebbeSpeech(true);
      } else if (e.key === ' ') {
        e.preventDefault();
        this.triggerDreidelSpin();
      }
    });
  }

  applyInitialStateFromURL() {
    const params = new URLSearchParams(window.location.search);
    const dateParam = params.get('date');
    const yearParam = params.get('year');
    const nightParam = params.get('night');
    const camParam = params.get('cam');
    const hudParam = params.get('hud');

    if (dateParam) {
      // Parse YYYY-MM-DD or full ISO string into local date for calendar testing/sharing
      const m = dateParam.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const parsed = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 19, 0, 0) : new Date(dateParam);
      if (!Number.isNaN(parsed.getTime())) {
        this.nowOverride = parsed;
        this.previewYear = resolveHanukkahSeasonYear(parsed);
      }
    }
    if (yearParam !== null && !Number.isNaN(Number(yearParam))) {
      this.previewYear = Math.max(1900, Math.min(2200, Math.round(Number(yearParam))));
    }

    if (nightParam !== null && !Number.isNaN(Number(nightParam))) {
      this.selectNight(Number(nightParam), { instant: true });
    } else if (yearParam !== null && !Number.isNaN(Number(yearParam)) && !dateParam) {
      this.selectNight(1, { instant: true });
    } else {
      // Automatic Hebrew calendar calculation from live date (any year)!
      this.selectAutoNight({ instant: true });
    }

    if (camParam && CAMERA_PRESETS[camParam]) {
      this.goToCamera(camParam, true);
    }

    const showHudBtn = document.getElementById('btn-show-hud');
    if (params.get('clean') === '1') {
      this.suppressInitialHud = true;
      if (this.hud) this.hud.classList.add('hidden');
      if (showHudBtn) showHudBtn.classList.add('hidden');
    } else if (hudParam === '0' || hudParam === 'false') {
      this.suppressInitialHud = true;
      if (this.hud) this.hud.classList.add('hidden');
      if (showHudBtn) showHudBtn.classList.remove('hidden');
    }
  }

  updateCameraProjection() {
    if (!this.camera) return;
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.aspect = aspect;
    // Preserve exact 42 deg FOV on desktop/landscape; widen smoothly on portrait phones & tall foldable cover screens!
    this.camera.fov = aspect < 1.0 ? Math.min(62, 42 / Math.pow(aspect, 0.42)) : 42;
    this.camera.updateProjectionMatrix();
  }

  onResize() {
    if (!this.camera || !this.renderer) return;
    this.updateCameraProjection();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.repositionVisibleToast();
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    // 1. Smoothly transition room lights ON <-> Candlelight-Only mode & update flickering firelight!
    const targetLightsOff = this.roomLightsOff ? 1.0 : 0.0;
    this.lightsOffBlend += (targetLightsOff - this.lightsOffBlend) * Math.min(1.0, dt * 4.2);
    if (Math.abs(targetLightsOff - this.lightsOffBlend) < 0.002) {
      this.lightsOffBlend = targetLightsOff;
    }
    const off = this.lightsOffBlend * this.lightsOffBlend * (3.0 - 2.0 * this.lightsOffBlend);
    const on = 1.0 - off;

    this.flameRig.setDarkRoomBoost(off);
    const { shamashFlicker, totalLitEnergy } = this.flameRig.update(elapsed, dt);
    if (this.waxDrips) {
      this.waxDrips.update(dt);
    }

    // Compute live X center-of-mass of currently lit Hanukkiah candles so shadows shift accurately by night!
    let litSumX = 0.0;
    let litWeight = 0.0;
    for (let i = 0; i < this.candleFlames.length; i++) {
      const f = this.candleFlames[i];
      if (f && f.currentLit > 0.02) {
        litSumX += f.group.position.x * f.currentLit;
        litWeight += f.currentLit;
      }
    }
    const litCenterX = litWeight > 0.01 ? litSumX / litWeight : 0.0;

    // Electric fixtures & lamp shades switch completely OFF in candlelight-only mode!
    if (this.lights.sideboardLamp) this.lights.sideboardLamp.intensity = 1.12 * on;
    if (this.lights.rearWarmFill) this.lights.rearWarmFill.intensity = 1.75 * on;
    if (this.lights.hemi) this.lights.hemi.intensity = 0.42 * on + 0.032 * off;
    this.scene.environmentIntensity = 1.0 * on + 0.16 * off;

    for (const m of this.roomLightmapMats) {
      m.lightMapIntensity = 0.78 * on + 0.025 * off;
    }
    for (const m of this.tableLightmapMats) {
      m.lightMapIntensity = 0.30 * on + 0.020 * off;
    }
    for (const entry of this.lampShadeMaterials) {
      entry.mat.emissiveIntensity = entry.onEmissiveIntensity * on;
      entry.mat.color.lerpColors(entry.onColor, entry.offColor, off);
    }

    // Consolidated Shamash + 8-branch shadow-casting firelight: shifts smoothly to energy-weighted candle centroid!
    const collectiveOn = totalLitEnergy > 0.01 ? 0.38 + totalLitEnergy * 0.24 : 0.0;
    const collectiveCandlelit = totalLitEnergy > 0.01 ? 0.95 + totalLitEnergy * 0.62 : 0.0;
    const shamashEnergy = (1.32 * on + 3.25 * off) * shamashFlicker;
    const branchEnergy = collectiveOn * on + collectiveCandlelit * off;
    const totalCandleEnergy = shamashEnergy + branchEnergy;
    const branchShare = totalCandleEnergy > 0.001 ? branchEnergy / totalCandleEnergy : 0.0;

    const candleJitterX = (0.004 + 0.004 * off) * Math.sin(elapsed * 5.4);
    const candleJitterZ = 0.003 * off * Math.cos(elapsed * 4.6);
    this.lights.shamashLight.position.set(
      litCenterX * branchShare + candleJitterX,
      RUNNER_Y + (0.455 - 0.060 * branchShare),
      -0.38 + 0.03 * branchShare + candleJitterZ
    );
    this.lights.shamashLight.distance = 5.6 + 5.2 * off;
    this.lights.shamashLight.decay = 1.65 - 0.30 * off;
    this.lights.shamashLight.color.setHex(0xff9f3a).lerp(this._colWarmDark, off);
    this.lights.shamashLight.intensity = totalCandleEnergy;

    // Warm tabletop diffuse firelight bounce (or blinding lightning-fast match strike flash when striking!)
    if (this.matchStrike) {
      this.matchStrike.update(dt);
    }
    if (this.lights.candleBounceLight) {
      if (this.matchStrike && this.matchStrike.active && (this.matchStrike.flashEnv > 0.01 || this.matchStrike.flameEnv > 0.01)) {
        const fEnv = this.matchStrike.flashEnv;
        const flEnv = this.matchStrike.flameEnv;
        this.lights.candleBounceLight.position.copy(this.matchStrike.worldTipPos);
        this.lights.candleBounceLight.color.setHex(0xff881c).lerp(this._colMatchFlash, fEnv);
        this.lights.candleBounceLight.intensity = 5.5 * fEnv + 1.45 * flEnv;
      } else {
        this.lights.candleBounceLight.position.set(litCenterX * 0.45, RUNNER_Y + 0.18, -0.15);
        this.lights.candleBounceLight.color.setHex(0xff7d1e);
        this.lights.candleBounceLight.intensity = off * (0.42 * shamashFlicker + totalLitEnergy * 0.14);
      }
    }

    // Crisp specular key light turns into subtle warm candle glint when electric lights are off
    this.lights.silverAccent.color.setHex(0xffe0bc).lerp(this._colSilverDark, off);
    this.lights.silverAccent.intensity = (0.76 + totalLitEnergy * 0.055) * on + (0.18 * shamashFlicker + totalLitEnergy * 0.065) * off;

    // Subtle organic flicker on table votive candles
    this.lights.votiveL.intensity = (0.48 + 0.08 * off) * (1.0 + 0.06 * Math.sin(elapsed * 6.4 + 1.2));
    this.lights.votiveR.intensity = (0.52 + 0.08 * off) * (1.0 + 0.06 * Math.cos(elapsed * 5.9 + 2.7));

    // 2. Update winter snowfall outside window + subtle swaying/spinning crystal window Star of David
    if (this.winterExterior) {
      this.winterExterior.update(elapsed, dt);
    }
    if (this.windowStar) {
      if (this.windowStarSpinVel > 0.05) {
        this.windowStar.rotation.y += this.windowStarSpinVel * dt;
        this.windowStarSpinVel *= Math.exp(-dt * 2.2);
        if (this.windowStarSpinVel <= 0.05) {
          this.windowStarSpinVel = 0;
          const startAngle = this.windowStar.rotation.y;
          const swayAngle = 0.28 * Math.sin(elapsed * 0.55);
          const delta = Math.abs(startAngle - swayAngle);
          this.windowStarReturn = {
            startAngle,
            t: 0,
            duration: Math.min(2.4, Math.max(0.9, delta / 2.8)),
          };
        }
      } else if (this.windowStarReturn) {
        this.windowStarReturn.t += dt / this.windowStarReturn.duration;
        const p = Math.min(1.0, this.windowStarReturn.t);
        const ease = p * p * p * (p * (p * 6 - 15) + 10);
        const swayAngle = 0.28 * Math.sin(elapsed * 0.55);
        this.windowStar.rotation.y =
          this.windowStarReturn.startAngle + (swayAngle - this.windowStarReturn.startAngle) * ease;
        if (p >= 1.0) {
          this.windowStarReturn = null;
        }
      } else {
        this.windowStar.rotation.y = 0.28 * Math.sin(elapsed * 0.55);
      }
    }

    // 3. Independent Gyroscopic Dreidel Physics for EVERY dreidel simultaneously:
    //    Stand Upright -> Fast Spin In Place -> Precession Wobble -> Flush Sideways Topple!
    this.stepDreidels(dt);

    // 3b. Oozing strawberry jam drips, spinning clinking gelt coins, challah cover & all-room micro-animations!
    for (const item of this.sufganiyotItems) {
      if (item.popTimer > 0) {
        item.popTimer = Math.max(0, item.popTimer - dt);
        const s = 1.0 + 0.08 * Math.sin((item.popTimer / 0.24) * Math.PI);
        const curMesh = item.states[item.state];
        if (curMesh) curMesh.scale.setScalar(s);
      }
    }
    for (const d of this.jamDrips) {
      if (d.progress < 1.0) {
        d.progress = Math.min(1.0, d.progress + dt * d.speed);
        // Smooth viscous gravity ooze curve
        const ease = 1.0 - Math.pow(1.0 - d.progress, 2.2);
        const len = Math.max(0.002, d.maxDrop * ease);
        d.strand.scale.set(1.0 - 0.18 * ease, len, 1.0 - 0.18 * ease);
        d.drop.position.y = -len;
        if (d.reachesPlatter && d.progress > 0.65) {
          d.puddle.visible = true;
          const pu = (d.progress - 0.65) / 0.35;
          const ps = 0.1 + 0.9 * pu;
          d.puddle.scale.set(ps, 1.0, ps);
        }
      }
    }
    // Accurate 3D rigid-body coin physics & collision detection (table, runner, pouch, stacks, dreidels!)
    if (this.coinPhysics) {
      this.coinPhysics.update(dt);
    }
    // Plump jiggle on velvet gelt pouch
    if (this.geltPouchJiggle > 0 && this.geltPouch) {
      this.geltPouchJiggle = Math.max(0, this.geltPouchJiggle - dt);
      const u = this.geltPouchJiggle / 0.65;
      const sq = Math.sin(u * Math.PI * 5.0) * 0.07 * u;
      this.geltPouch.scale.set(1.0 + sq, 1.0 - sq * 1.1, 1.0 + sq);
      if (this.geltPouchJiggle <= 0) this.geltPouch.scale.set(1, 1, 1);
    }
    // Regal display rotation on large heirloom silver dreidel
    if (this.dreidelLargeSpin > 0 && this.dreidelLarge) {
      this.dreidelLargeSpin = Math.max(0, this.dreidelLargeSpin - dt);
      const p = 1.0 - this.dreidelLargeSpin / 1.6;
      const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      this.dreidelLarge.rotation.y = 0.42 + ease * Math.PI * 2.0;
    }
    // Live real-time PhysCloth (jaher/physics-engine) challah cover draping & uncover/re-drape physics (active on Shabbat)
    if (this.challahCloth && this.challahRoot && this.challahRoot.visible) {
      this.challahCloth.update(dt, elapsed);
    }
    // Smooth warm hover highlight & bite pop animation on the uncovered Shabbat challah
    if (this.challahLoafGroup && this.challahRoot && this.challahRoot.visible) {
      const hoverTarget = this.challahHovered && this.challahUncovered && this.challahBiteState < 4 ? 1.0 : 0.0;
      this.challahHoverGlow += (hoverTarget - this.challahHoverGlow) * Math.min(1.0, dt * 12.0);
      if (Math.abs(hoverTarget - this.challahHoverGlow) < 0.002) {
        this.challahHoverGlow = hoverTarget;
      }
      const emissiveGlow = 0.28 * this.challahHoverGlow;
      if (this.challahCrustMat) this.challahCrustMat.emissiveIntensity = emissiveGlow;
      if (this.challahCrumbMat) this.challahCrumbMat.emissiveIntensity = emissiveGlow * 0.72;

      let popBoost = 0.0;
      if (this.challahPopTimer > 0) {
        this.challahPopTimer = Math.max(0, this.challahPopTimer - dt);
        popBoost = 0.075 * Math.sin((this.challahPopTimer / 0.26) * Math.PI);
      }
      const s = 1.0 + 0.024 * this.challahHoverGlow + popBoost;
      this.challahLoafGroup.scale.setScalar(s);
    }
    // Star of David wall medallion celebratory shimmer spin
    if (this.starWallSpin > 0 && this.starWallR) {
      this.starWallSpin = Math.max(0, this.starWallSpin - dt);
      const p = 1.0 - this.starWallSpin / 1.2;
      const ease = 1.0 - Math.pow(1.0 - p, 3.0);
      this.starWallR.rotation.z = ease * (Math.PI / 3.0); // 60 deg hexagram symmetry!
    }
    // Frank Meisler Thatcher Jerusalem Sphere smooth stately rotation on its 24K gold revolving rod
    if (this.jerusalemSphereCity) {
      const targetSpeed = this.jerusalemSphereSpinning ? 0.36 : 0.0;
      const ramp = 1.0 - Math.exp(-dt * 4.5);
      this.jerusalemSphereSpeed += (targetSpeed - this.jerusalemSphereSpeed) * ramp;
      if (!this.jerusalemSphereSpinning && Math.abs(this.jerusalemSphereSpeed) < 0.001) {
        this.jerusalemSphereSpeed = 0.0;
      }
      if (this.jerusalemSphereSpeed > 0.0) {
        this.jerusalemSphereCity.rotation.y = (this.jerusalemSphereCity.rotation.y + this.jerusalemSphereSpeed * dt) % (Math.PI * 2.0);
      }
    }
    // Live real-fabric velvet curtains (sleeps at 0 ms/frame when settled; wakes instantaneously on click!)
    if (this.curtainPanels && this.curtainPanels.length) {
      let closureSum = 0;
      let anyCurtainMoving = false;
      for (const panel of this.curtainPanels) {
        if (panel.isMoving()) {
          panel.update(dt, elapsed);
          anyCurtainMoving = true;
        }
        closureSum += panel.getClosureFactor();
      }
      if (this.lights && this.lights.moonLight) {
        const avgClosure = closureSum / this.curtainPanels.length;
        const baseMoon = 2.4 * on + 0.65 * off;
        this.lights.moonLight.intensity = baseMoon * (1.0 - 0.78 * avgClosure);
        if (anyCurtainMoving) {
          this.lights.moonLight.shadow.needsUpdate = true;
        }
      }
    }
    if (this.wineSipAnim > 0 && this.kiddushRoot) {
      this.wineSipAnim = Math.max(0, this.wineSipAnim - dt);
      const u = Math.min(1.0, this.wineSipAnim / 0.68);
      const lift = Math.sin(u * Math.PI);
      // Celebratory L'chaim raise + crisp cup-clink tilt wobble!
      const clinkShake = u > 0.35 && u < 0.85 ? Math.sin(u * Math.PI * 8.0) * 0.035 : 0.0;
      this.kiddushRoot.position.y = RUNNER_Y + 0.024 * lift;
      this.kiddushRoot.rotation.z = 0.095 * lift + clinkShake;
      if (this.wineSipAnim <= 0) {
        this.kiddushRoot.position.y = RUNNER_Y;
        this.kiddushRoot.rotation.z = 0;
      }
    }

    // 4. Smooth eased camera transitions
    if (this.camLerp) {
      this.camLerp.t += dt / this.camLerp.duration;
      const p = Math.min(1.0, this.camLerp.t);
      const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      this.camera.position.lerpVectors(this.camLerp.startPos, this.camLerp.endPos, ease);
      this.controls.target.lerpVectors(this.camLerp.startTarget, this.camLerp.endTarget, ease);
      if (p >= 1.0) {
        this.camLerp = null;
        this.repositionVisibleToast();
      }
    }

    this.controls.update();
    this.enforceCameraInsideRoom(dt);
    this.renderer.render(this.scene, this.camera);
  }
}

window.hanukkahApp = new HanukkahApp();
