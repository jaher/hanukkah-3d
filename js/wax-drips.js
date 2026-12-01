/**
 * Real-Time Molten Candle Wax Drip System (Three.js)
 *
 * Simulates realistic, translucent molten wax drops forming at the melted rim of each
 * lit Hanukkiah candle, swelling under surface tension, sliding slowly down the tapered
 * candle shaft with glossy wet rivulet trails, cooling with viscous deceleration, and
 * occasionally pooling into tiny beads at the silver bobeche cup rim.
 */

import * as THREE from 'three';

/** Sculpted smooth teardrop geometry (origin at droplet center; +Y is narrow tail, -Y is plump rounded bulb). */
function createTeardropGeometry() {
  const pts = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = bottom plump bulb, 1 = top tapering tail
    const y = (t - 0.38) * 1.0; // spans -0.38 .. +0.62 (unit length = 1.0)
    // Classic surface-tension pendant drop profile: full rounded bulb at bottom, smooth tapering neck upward
    const r = Math.sin(Math.pow(t, 0.52) * Math.PI) * Math.pow(1.0 - t * 0.42, 0.65);
    pts.push(new THREE.Vector2(Math.max(0.0001, r * 0.48), y));
  }
  const geo = new THREE.LatheGeometry(pts, 16);
  // Gently flatten along local Z so the drop hugs the curved candle wall naturally without sticking out like a ball
  geo.scale(1.0, 1.0, 0.72);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth rounded capsule-like vertical wax rivulet trail (unit height Y in [-1, 0], top anchored at Y = 0!). */
function createTrailGeometry() {
  const geo = new THREE.CylinderGeometry(0.32, 0.56, 1.0, 10, 8, false);
  // Shift so top anchor sits at y = 0 and extends downward to y = -1
  geo.translate(0, -0.5, 0);
  // Gently pinch the very top & flatten against candle shaft along local Z
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i); // 0 .. -1
    const u = -y; // 0 at top .. 1 at bottom
    const pinch = u < 0.08 ? 0.55 + (u / 0.08) * 0.45 : 1.0;
    const swell = 1.0 + 0.14 * Math.sin(u * Math.PI * 3.0);
    pos.setX(i, pos.getX(i) * pinch * swell);
    pos.setZ(i, pos.getZ(i) * pinch * swell * 0.62);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Tiny rounded wax pool bead for drops that reach the silver bobeche cup rim. */
function createPoolBeadGeometry() {
  const geo = new THREE.SphereGeometry(0.5, 14, 10);
  geo.scale(1.25, 0.42, 0.82);
  geo.computeVertexNormals();
  return geo;
}

function seededRand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const NOOP_RAYCAST = () => {};

export class CandleWaxDripSystem {
  constructor(hanukkiahRoot) {
    this.root = hanukkiahRoot;
    this.group = new THREE.Group();
    this.group.name = 'Hanukkiah_WaxDrips';
    this.root.add(this.group);

    this.dropGeo = createTeardropGeometry();
    this.trailGeo = createTrailGeometry();
    this.poolGeo = createPoolBeadGeometry();

    this.candles = [];
    this.elapsed = 0.0;
  }

  /**
   * Register a candle (Shamash or Night 1..8) for real-time animated molten wax drops.
   */
  addCandle({ candleMesh, flame, cupCenter, wickTip, isShamash = false, seed = 1.0 }) {
    if (!candleMesh || !flame) return null;

    // Extract exact candle geometry bounds (hanukkiah-local Y-up space)
    candleMesh.geometry.computeBoundingBox();
    const bb = candleMesh.geometry.boundingBox;
    const cx = cupCenter ? cupCenter[0] : (bb.min.x + bb.max.x) * 0.5;
    const cz = cupCenter ? cupCenter[2] : (bb.min.z + bb.max.z) * 0.5;
    const seatY = bb.min.y;
    const topY = bb.max.y;
    const cupRimY = cupCenter ? cupCenter[1] : seatY + 0.021;
    const baseRadius = isShamash ? 0.0058 : 0.0054;
    const height = Math.max(0.05, topY - seatY);

    // Match the candle's exact wax color faithfully (sapphire/azure blue on blue candles, warm beeswax ivory on white candles!)
    const srcMat = Array.isArray(candleMesh.material) ? candleMesh.material[0] : candleMesh.material;
    const baseColor = srcMat && srcMat.color ? srcMat.color.clone() : new THREE.Color(0xf6f0e0);
    // Slightly deeper/richer wet-wax saturation so drops pop naturally against the candle shaft without washing white
    const moltenColor = baseColor.clone().multiplyScalar(0.94);
    const warmGlowColor = baseColor.clone().lerp(new THREE.Color(0xffb448), 0.32);

    const candleGroup = new THREE.Group();
    candleGroup.name = `WaxDrips_${candleMesh.name}`;
    this.group.add(candleGroup);

    // 3 natural staggered drip lanes per candle (front & sides so each sliding drop reads clearly without clutter!)
    const laneAngles = [
      (seededRand(seed + 1.1) - 0.5) * 0.45 + Math.PI * 0.50,       // front-facing (+Z)
      (seededRand(seed + 2.3) - 0.5) * 0.42 + Math.PI * 0.16,       // front-right
      (seededRand(seed + 3.7) - 0.5) * 0.42 + Math.PI * 0.84,       // front-left
    ];

    const drops = [];
    for (let i = 0; i < laneAngles.length; i++) {
      const s = seed * 13.7 + i * 7.31;
      // Dedicated glossy physical wax material per drop so sheen & subsurface glow cool naturally down the shaft
      const mat = new THREE.MeshPhysicalMaterial({
        color: moltenColor.clone(),
        emissive: warmGlowColor.clone(),
        emissiveIntensity: 0.08,
        roughness: 0.12,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        reflectivity: 0.92,
        transparent: true,
        opacity: 0.96,
      });

      const dropMesh = new THREE.Mesh(this.dropGeo, mat);
      dropMesh.castShadow = false;
      dropMesh.receiveShadow = false;
      dropMesh.raycast = NOOP_RAYCAST;

      const trailMesh = new THREE.Mesh(this.trailGeo, mat);
      trailMesh.castShadow = false;
      trailMesh.receiveShadow = false;
      trailMesh.raycast = NOOP_RAYCAST;

      const poolMesh = new THREE.Mesh(this.poolGeo, mat);
      poolMesh.castShadow = false;
      poolMesh.receiveShadow = false;
      poolMesh.raycast = NOOP_RAYCAST;
      poolMesh.visible = false;

      candleGroup.add(trailMesh, dropMesh, poolMesh);

      const drop = {
        idx: i,
        seed: s,
        baseAngle: laneAngles[i],
        angle: laneAngles[i],
        mat,
        dropMesh,
        trailMesh,
        poolMesh,
        state: 'pooling',
        stateTime: 0,
        poolDuration: 2.0,
        progress: 0,          // 0 = top rim .. 1 = stopY
        stopFrac: 0.75,       // how far down candle shaft this drop travels (0.48..1.0)
        reachesCup: false,
        speed: 0.12,
        sizeScale: 1.0,
        coolDuration: 4.5,
        fadeDuration: 1.8,
        meanderAmp: 0.05,
        meanderFreq: 5.0,
      };
      this._resetDrop(drop, s, true);
      drops.push(drop);
    }

    const entry = {
      candleMesh,
      flame,
      candleGroup,
      cx,
      cz,
      seatY,
      topY,
      cupRimY,
      height,
      baseRadius,
      isShamash,
      drops,
    };
    this.candles.push(entry);
    this._syncCandleGeometry(entry, 0);
    return entry;
  }

  /** Compute exact candle outer surface radius at height `y` matching build_hanukkiah.py taper! */
  _candleRadiusAt(entry, y) {
    const t = Math.max(0.0, Math.min(1.0, (y - entry.seatY) / entry.height));
    let r = entry.baseRadius * (1.0 - 0.14 * t);
    if (t > 0.94) {
      const topU = (t - 0.94) / 0.06;
      r *= 1.0 - 0.12 * topU * topU;
    }
    return r;
  }

  _resetDrop(d, randSeed, initialStagger = false) {
    const r1 = seededRand(randSeed + 0.13);
    const r2 = seededRand(randSeed + 1.47);
    const r3 = seededRand(randSeed + 2.89);
    const r4 = seededRand(randSeed + 4.21);

    d.angle = d.baseAngle + (r1 - 0.5) * 0.28;
    d.sizeScale = 0.88 + r2 * 0.42; // realistic ~2.0–3.1 mm wide drops (clearly visible in close-up & room view!)
    // ~42% of drops slide all the way down to the silver bobeche cup rim; others cool & freeze mid-shaft!
    d.reachesCup = r3 > 0.56;
    d.stopFrac = d.reachesCup ? 1.0 : 0.46 + r3 * 0.44;
    d.poolDuration = 1.6 + r4 * 2.8;
    // Authentic slow-viscous gravity slide: takes ~4.5–8.5 seconds to slide down the candle!
    d.speed = 0.125 + r1 * 0.085;
    d.coolDuration = 3.8 + r2 * 4.5;
    d.fadeDuration = 1.6;
    d.meanderAmp = (r3 - 0.5) * 0.11;
    d.meanderFreq = 3.5 + r4 * 3.5;
    d.poolMesh.visible = false;

    if (initialStagger) {
      // Stagger initial states across the 4 lanes so wax is already gracefully mid-slide when the viewer looks!
      if (d.idx === 0) {
        d.state = 'sliding';
        d.progress = 0.12 + r1 * 0.26;
        d.stateTime = 0;
      } else if (d.idx === 1) {
        d.state = 'sliding';
        d.progress = 0.42 + r2 * 0.30;
        d.stateTime = 0;
      } else if (d.idx === 2) {
        d.state = 'pooling';
        d.progress = 0;
        d.stateTime = d.poolDuration * (0.35 + r3 * 0.5);
      } else {
        d.state = 'cooled';
        d.progress = d.stopFrac;
        d.stateTime = d.coolDuration * (0.2 + r4 * 0.5);
      }
    } else {
      d.state = 'pooling';
      d.progress = 0;
      d.stateTime = 0;
    }
  }

  _syncCandleGeometry(entry, dt) {
    const isPlaced = Boolean(entry.candleMesh && entry.candleMesh.visible);
    entry.candleGroup.visible = isPlaced;
    if (!isPlaced) return;

    const lit = entry.flame ? entry.flame.currentLit : 0.0;
    const isBurning = lit > 0.22;

    const rimY = entry.topY - 0.0014;
    const bottomY = entry.cupRimY + 0.0022;
    const runDist = Math.max(0.025, rimY - bottomY);

    for (const d of entry.drops) {
      if (!isBurning) {
        // Unlit candle: hide drops cleanly so freshly placed unlit candles look pristine until lit!
        d.dropMesh.visible = false;
        d.trailMesh.visible = false;
        d.poolMesh.visible = false;
        continue;
      }

      d.stateTime += dt;
      let opacity = 0.94;
      let dropScale = d.sizeScale;
      let trailLen = 0.0;

      if (d.state === 'pooling') {
        const u = Math.min(1.0, d.stateTime / d.poolDuration);
        // Smooth surface-tension bulge at the melted candle lip before detaching into a slide
        const swell = Math.sin(u * Math.PI * 0.5);
        dropScale = d.sizeScale * (0.28 + 0.72 * swell);
        d.progress = 0.02 * u * u;
        opacity = 0.94 * Math.min(1.0, u * 3.0);
        if (u >= 1.0) {
          d.state = 'sliding';
          d.stateTime = 0;
        }
      } else if (d.state === 'sliding') {
        // Viscous gravity creep: accelerates off the lip, then slows slightly as the wax cools down the shaft!
        const normPos = d.progress / Math.max(0.01, d.stopFrac);
        const startBoost = 0.55 + 0.45 * Math.min(1.0, normPos * 4.5);
        const coolSlow = 1.0 - 0.58 * Math.pow(Math.min(1.0, normPos), 1.35);
        const organicPulse = 1.0 + 0.18 * Math.sin(d.stateTime * 3.1 + d.seed);
        d.progress += dt * d.speed * startBoost * coolSlow * organicPulse;

        if (d.progress >= d.stopFrac) {
          d.progress = d.stopFrac;
          d.state = 'cooled';
          d.stateTime = 0;
        }
        // Subtle elongation while actively sliding under gravity
        dropScale = d.sizeScale * (0.94 + 0.10 * (1.0 - normPos));
      } else if (d.state === 'cooled') {
        if (d.stateTime > d.coolDuration) {
          const fadeU = (d.stateTime - d.coolDuration) / d.fadeDuration;
          opacity = 0.94 * Math.max(0.0, 1.0 - fadeU);
          if (fadeU >= 1.0) {
            d.seed += 19.37;
            this._resetDrop(d, d.seed, false);
            continue;
          }
        }
      }

      const curY = rimY - d.progress * runDist;
      const curAngle = d.angle + Math.sin(d.progress * Math.PI * d.meanderFreq + d.seed) * d.meanderAmp;
      const candleR = this._candleRadiusAt(entry, curY);

      // Teardrop bead hugs the outer wax shaft snugly & proudly -> fused seamlessly with ZERO z-fighting!
      const dropW = 0.0021 * dropScale;
      const dropH = 0.0049 * dropScale * (d.state === 'sliding' ? 1.16 : 0.95);
      const radialOut = candleR + dropW * 0.14;

      const sinA = Math.sin(curAngle);
      const cosA = Math.cos(curAngle);
      d.dropMesh.visible = opacity > 0.02;
      d.dropMesh.position.set(entry.cx + cosA * radialOut, curY, entry.cz + sinA * radialOut);
      // Orient local +Z radially outward from candle axis so the flattened teardrop hugs the curved cylinder!
      d.dropMesh.rotation.set(0, Math.atan2(cosA, sinA), 0);
      d.dropMesh.scale.set(dropW * 2.0, dropH, dropW * 2.0);

      // Delicate slender glossy wax rivulet connecting melted rim down to the plump teardrop!
      trailLen = Math.max(0.0, rimY - curY);
      if (trailLen > 0.0018 && opacity > 0.02) {
        const rTop = this._candleRadiusAt(entry, rimY);
        const rCur = this._candleRadiusAt(entry, curY);
        const trailW = dropW * 0.74;
        const trailOutTop = rTop + trailW * 0.10;
        d.trailMesh.visible = true;
        d.trailMesh.position.set(entry.cx + cosA * trailOutTop, rimY + 0.0003, entry.cz + sinA * trailOutTop);
        // Rotating (0, -L, 0) around +X by -tilt gives z' = +L*sin(tilt) radially outward (+Z), matching rTop -> rCur!
        const tilt = Math.atan2(rCur - rTop, Math.max(0.001, trailLen));
        d.trailMesh.rotation.order = 'YXZ';
        d.trailMesh.rotation.set(-tilt, Math.atan2(cosA, sinA), 0);
        d.trailMesh.scale.set(trailW, trailLen + 0.0010, trailW);
      } else {
        d.trailMesh.visible = false;
      }

      // If this drop reached the silver bobeche cup rim, bloom a small glossy wax bead at the cup rim!
      if (d.reachesCup && d.progress >= 0.95 && opacity > 0.02) {
        const poolGrow = d.state === 'cooled' ? Math.min(1.0, 0.35 + d.stateTime * 0.85) : 0.35;
        const poolR = this._candleRadiusAt(entry, bottomY) + 0.0008;
        d.poolMesh.visible = true;
        d.poolMesh.position.set(entry.cx + cosA * poolR, bottomY - 0.0008, entry.cz + sinA * poolR);
        d.poolMesh.rotation.set(0, Math.atan2(cosA, sinA), 0);
        const ps = 0.0034 * d.sizeScale * poolGrow;
        d.poolMesh.scale.set(ps, ps, ps);
      } else {
        d.poolMesh.visible = false;
      }

      // Subtle hot-wax subsurface glow near the flame (keeps blue candles authentically blue!)
      const distFromFlame = Math.max(0.0, rimY - curY);
      const heat = Math.exp(-distFromFlame * 55.0);
      d.mat.opacity = opacity;
      d.mat.emissiveIntensity = (0.02 + 0.11 * heat) * lit;
      d.mat.roughness = d.state === 'cooled' ? 0.28 : 0.10;
    }
  }

  update(dt) {
    this.elapsed += dt;
    for (const entry of this.candles) {
      this._syncCandleGeometry(entry, dt);
    }
  }
}
