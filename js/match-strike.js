/**
 * Lightning-Fast Match-Strike Ignition Effect (Three.js)
 *
 * Attached directly to the Hanukkah candle/matches box:
 *  - Animated wooden matchstick zips rapidly across the box striker edge (70 ms)
 *  - Instant lightning-fast phosphorus strike flash:
 *      * 8 bold 3D crossed-ribbon forked lightning bolts (fiery amber outer stroke +
 *        white-hot core so every jagged bolt pops sharply against BOTH dark wood and
 *        bright table linen from every camera angle!)
 *      * Crisp 8-spike optical starburst flash + rapid expanding ignition ring
 *      * 36 incandescent phosphorus sparks arcing outward and bouncing off the table
 *      * Synchronized golden-white flash pulse on the scene's dynamic bounce light
 *  - Settles immediately into a vivid burning match flame before puffing into a
 *    delicate rising wisp of translucent sulfur smoke.
 */

import * as THREE from 'three';

function createStarburstTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;

  // High-contrast white-hot core -> incandescent gold -> fiery amber rim
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.11, 'rgba(255, 252, 224, 0.98)');
  grad.addColorStop(0.24, 'rgba(255, 206, 74, 0.82)');
  grad.addColorStop(0.46, 'rgba(255, 118, 12, 0.36)');
  grad.addColorStop(0.75, 'rgba(220, 60, 0, 0.08)');
  grad.addColorStop(1.0, 'rgba(180, 30, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // 8 razor-sharp optical flare spikes (4 long primary + 4 crisp secondary)
  ctx.save();
  ctx.translate(c, c);
  for (let k = 0; k < 8; k++) {
    ctx.rotate(Math.PI / 8);
    const isMajor = k % 2 === 0;
    const halfLen = c * (isMajor ? 0.97 : 0.72);
    const halfW = isMajor ? 4.2 : 2.3;
    const sg = ctx.createLinearGradient(-halfLen, 0, halfLen, 0);
    sg.addColorStop(0.0, 'rgba(255, 140, 20, 0.0)');
    sg.addColorStop(0.32, 'rgba(255, 190, 60, 0.55)');
    sg.addColorStop(0.50, 'rgba(255, 255, 255, 0.98)');
    sg.addColorStop(0.68, 'rgba(255, 190, 60, 0.55)');
    sg.addColorStop(1.0, 'rgba(255, 140, 20, 0.0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(0, 0, halfLen, halfW, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createIgnitionRingTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, c * 0.52, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 180, 40, 0.0)');
  grad.addColorStop(0.42, 'rgba(255, 145, 22, 0.45)');
  grad.addColorStop(0.64, 'rgba(255, 244, 188, 0.92)');
  grad.addColorStop(0.80, 'rgba(255, 128, 12, 0.45)');
  grad.addColorStop(1.0, 'rgba(255, 80, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftGlowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.28, 'rgba(255, 214, 96, 0.92)');
  grad.addColorStop(0.62, 'rgba(255, 118, 18, 0.42)');
  grad.addColorStop(1.0, 'rgba(255, 60, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSmokeTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0.0, 'rgba(225, 232, 242, 0.48)');
  grad.addColorStop(0.55, 'rgba(200, 210, 225, 0.18)');
  grad.addColorStop(1.0, 'rgba(180, 192, 210, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Append a 3D crossed-ribbon tapered lightning segment (2 orthogonal quads = 4 triangles)
 * so every jagged bolt has real, bold thickness from EVERY camera angle (never 1px!).
 */
function writeCrossedRibbonSegment(arr, ptr, p0, p1, w0, w1) {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const dz = p1.z - p0.z;
  const len = Math.hypot(dx, dy, dz) || 1e-6;
  const tx = dx / len, ty = dy / len, tz = dz / len;

  // Orthogonal basis (u, v) perpendicular to segment tangent t
  let ux, uy, uz;
  if (Math.abs(ty) < 0.9) {
    ux = tz; uy = 0; uz = -tx;
  } else {
    ux = 0; uy = -tz; uz = ty;
  }
  const uLen = Math.hypot(ux, uy, uz) || 1e-6;
  ux /= uLen; uy /= uLen; uz /= uLen;

  const vx = ty * uz - tz * uy;
  const vy = tz * ux - tx * uz;
  const vz = tx * uy - ty * ux;

  // Ribbon A along u, Ribbon B along v
  for (let plane = 0; plane < 2; plane++) {
    const nx = plane === 0 ? ux : vx;
    const ny = plane === 0 ? uy : vy;
    const nz = plane === 0 ? uz : vz;

    const a0x = p0.x - nx * w0, a0y = p0.y - ny * w0, a0z = p0.z - nz * w0;
    const b0x = p0.x + nx * w0, b0y = p0.y + ny * w0, b0z = p0.z + nz * w0;
    const a1x = p1.x - nx * w1, a1y = p1.y - ny * w1, a1z = p1.z - nz * w1;
    const b1x = p1.x + nx * w1, b1y = p1.y + ny * w1, b1z = p1.z + nz * w1;

    // Triangle 1: a0, b0, b1
    arr[ptr++] = a0x; arr[ptr++] = a0y; arr[ptr++] = a0z;
    arr[ptr++] = b0x; arr[ptr++] = b0y; arr[ptr++] = b0z;
    arr[ptr++] = b1x; arr[ptr++] = b1y; arr[ptr++] = b1z;
    // Triangle 2: a0, b1, a1
    arr[ptr++] = a0x; arr[ptr++] = a0y; arr[ptr++] = a0z;
    arr[ptr++] = b1x; arr[ptr++] = b1y; arr[ptr++] = b1z;
    arr[ptr++] = a1x; arr[ptr++] = a1y; arr[ptr++] = a1z;
  }
  return ptr;
}

export class MatchStrikeEffect {
  /**
   * @param {THREE.Object3D} parentRoot — candleBoxRoot (positioned at TABLE_Y)
   */
  constructor(parentRoot) {
    this.parentRoot = parentRoot;
    this.group = new THREE.Group();
    this.group.name = 'MatchStrikeEffect';
    this.group.visible = false;
    parentRoot.add(this.group);

    this.active = false;
    this.elapsed = 0.0;
    this.duration = 2.05;

    // 1. Animated wooden matchstick that zips fast across the striker edge of the box!
    this.matchRig = new THREE.Group();
    const stickMat = new THREE.MeshStandardMaterial({
      color: 0xd9b37c,
      roughness: 0.72,
      metalness: 0.0,
    });
    const stickMesh = new THREE.Mesh(new THREE.BoxGeometry(0.050, 0.0025, 0.0025), stickMat);
    stickMesh.position.x = -0.025; // match tip sits right at local origin (0, 0, 0)!
    this.matchRig.add(stickMesh);

    this.tipMat = new THREE.MeshStandardMaterial({
      color: 0xb8241c,
      emissive: 0xff8a24,
      emissiveIntensity: 0.0,
      roughness: 0.45,
    });
    const tipMesh = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 10, 8), this.tipMat);
    tipMesh.scale.set(1.45, 1.0, 1.0);
    this.matchRig.add(tipMesh);
    this.group.add(this.matchRig);

    // 2. Blazing radial lightning starburst flash sprite right at the match head!
    const starburstTex = createStarburstTexture();
    this.flashMat = new THREE.SpriteMaterial({
      map: starburstTex,
      color: new THREE.Color(0xfff4cc),
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.flashSprite = new THREE.Sprite(this.flashMat);
    this.flashSprite.renderOrder = 18;
    this.group.add(this.flashSprite);

    // 2b. Subtle golden contrast halo under the starburst so the flash pops over bright linen too
    this.ringMat = new THREE.SpriteMaterial({
      map: createIgnitionRingTexture(),
      color: new THREE.Color(0xffb840),
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ringSprite = new THREE.Sprite(this.ringMat);
    this.ringSprite.renderOrder = 15;
    this.group.add(this.ringSprite);

    // 3. Secondary warm flame corona
    const glowTex = createSoftGlowTexture();
    this.coronaMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: new THREE.Color(0xffa838),
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.coronaSprite = new THREE.Sprite(this.coronaMat);
    this.coronaSprite.renderOrder = 14;
    this.group.add(this.coronaSprite);

    // 4. Five sleek 3D crossed-ribbon forked lightning bolts radiating from the match tip!
    //    Translucent fiery-amber outer aura + incandescent white-gold core -> photorealistic electric strike!
    this.boltCount = 5;
    this.boltSegs = 6;   // 6 jagged segments per main bolt
    this.branchSegs = 3; // 3 jagged segments per forked branch
    const totalSegs = this.boltCount * (this.boltSegs + this.branchSegs);
    const vertsPerSeg = 12; // 2 crossed quads * 2 triangles * 3 vertices

    this.boltOuterGeo = new THREE.BufferGeometry();
    this.boltOuterGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(totalSegs * vertsPerSeg * 3), 3)
    );
    this.boltOuterMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xff9c24),
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.boltOuterMesh = new THREE.Mesh(this.boltOuterGeo, this.boltOuterMat);
    this.boltOuterMesh.renderOrder = 16;
    this.boltOuterMesh.frustumCulled = false;
    this.group.add(this.boltOuterMesh);

    this.boltCoreGeo = new THREE.BufferGeometry();
    this.boltCoreGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(totalSegs * vertsPerSeg * 3), 3)
    );
    this.boltCoreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xfffff2),
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.boltCoreMesh = new THREE.Mesh(this.boltCoreGeo, this.boltCoreMat);
    this.boltCoreMesh.renderOrder = 17;
    this.boltCoreMesh.frustumCulled = false;
    this.group.add(this.boltCoreMesh);

    // 5. Photorealistic glowing burning match flame (additive outer amber teardrop + white-hot core + blue base!)
    const flamePts = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const r = 0.0064 * Math.sin(Math.pow(t, 0.52) * Math.PI) * Math.pow(1.0 - t * 0.25, 0.55);
      flamePts.push(new THREE.Vector2(Math.max(0.0001, r), t * 0.036));
    }
    const flameGeo = new THREE.LatheGeometry(flamePts, 16);
    this.outerFlameMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xff9a24),
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.innerFlameMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xfffde8),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const baseBlueMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x3a82ff),
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.flameGroup = new THREE.Group();
    this.outerFlame = new THREE.Mesh(flameGeo, this.outerFlameMat);
    this.innerFlame = new THREE.Mesh(flameGeo, this.innerFlameMat);
    this.innerFlame.scale.set(0.58, 0.68, 0.58);
    this.innerFlame.position.y = 0.0025;
    const baseBlue = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 10, 8), baseBlueMat);
    baseBlue.position.y = 0.003;
    this.flameGroup.add(this.outerFlame, this.innerFlame, baseBlue);
    this.flameGroup.renderOrder = 15;
    this.group.add(this.flameGroup);

    // 6. 36 flying incandescent phosphorus sparks arcing outward and bouncing off the table!
    this.sparkCount = 36;
    this.sparkPos = new Float32Array(this.sparkCount * 3);
    this.sparkVel = new Float32Array(this.sparkCount * 3);
    this.sparkLife = new Float32Array(this.sparkCount);
    this.sparkMaxLife = new Float32Array(this.sparkCount);
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkMat = new THREE.PointsMaterial({
      map: glowTex,
      size: 0.015,
      color: new THREE.Color(0xffe696),
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.sparkPoints = new THREE.Points(this.sparkGeo, this.sparkMat);
    this.sparkPoints.renderOrder = 16;
    this.group.add(this.sparkPoints);

    // 7. Delicate sulfur smoke wisp rising as the match extinguishes
    this.smokeMat = new THREE.SpriteMaterial({
      map: createSmokeTexture(),
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.smokeSprite = new THREE.Sprite(this.smokeMat);
    this.smokeSprite.renderOrder = 12;
    this.group.add(this.smokeSprite);

    // 8. Reuse the scene's existing candleBounceLight (zero extra PointLight shader cost!)
    this.flashEnv = 0.0;
    this.flameEnv = 0.0;
    this.worldTipPos = new THREE.Vector3();

    // Anchor coordinates in candleBoxRoot local space (along front striker edge, lifting cleanly above box!)
    this.strikeStart = new THREE.Vector3(-0.044, 0.030, 0.039);
    this.strikeEnd = new THREE.Vector3(0.056, 0.056, 0.041);
    this.currentTipPos = this.strikeEnd.clone();
  }

  _regenerateLightningBolts(origin, scaleLen = 1.0) {
    const outerArr = this.boltOuterGeo.attributes.position.array;
    const coreArr = this.boltCoreGeo.attributes.position.array;
    let oPtr = 0;
    let cPtr = 0;

    // Distribute 8 dramatic jagged lightning bolts around the upper hemisphere
    // so they arc boldly upward into the dark-blue curtain / warm wall backdrop!
    for (let b = 0; b < this.boltCount; b++) {
      const az = (b / this.boltCount) * Math.PI * 2.0 + 0.28 + (Math.random() - 0.5) * 0.38;
      // Favor tall, upward-fanning angles so bolts read unmistakably even from the wide room camera!
      const isTall = b % 2 === 0;
      const elev = (isTall ? 0.52 : 0.22) + Math.random() * 0.62;
      const len = (isTall ? 0.135 : 0.088) * (0.85 + Math.random() * 0.35) * scaleLen;

      const dir = new THREE.Vector3(
        Math.cos(az) * Math.cos(elev),
        Math.sin(elev),
        Math.sin(az) * Math.cos(elev)
      ).normalize();

      const side1 = new THREE.Vector3(-dir.z, 0.25, dir.x).normalize();
      const side2 = new THREE.Vector3().crossVectors(dir, side1).normalize();

      let prev = origin.clone();
      let forkOrigin = null;
      let forkDir = null;

      for (let s = 1; s <= this.boltSegs; s++) {
        const f0 = (s - 1) / this.boltSegs;
        const f1 = s / this.boltSegs;
        // Sharp lightning zig-zag kinks alternating sides!
        const zigSign = s % 2 === 0 ? 1 : -1;
        const jagAmp = (1.0 - Math.abs(f1 - 0.45) * 1.15) * 0.022 * scaleLen;
        const next = origin
          .clone()
          .addScaledVector(dir, len * f1)
          .addScaledVector(side1, zigSign * (0.45 + Math.random() * 0.75) * jagAmp)
          .addScaledVector(side2, (Math.random() - 0.5) * 1.4 * jagAmp);

        // Sleek lightning bolt widths: refined glowing taper to needle tip!
        const outerW0 = (0.0028 * (1.0 - f0 * 0.80)) * scaleLen;
        const outerW1 = (0.0028 * (1.0 - f1 * 0.88)) * scaleLen;
        const coreW0 = (0.0014 * (1.0 - f0 * 0.80)) * scaleLen;
        const coreW1 = (0.0014 * (1.0 - f1 * 0.88)) * scaleLen;

        oPtr = writeCrossedRibbonSegment(outerArr, oPtr, prev, next, outerW0, outerW1);
        cPtr = writeCrossedRibbonSegment(coreArr, cPtr, prev, next, coreW0, coreW1);

        if (s === 3) {
          forkOrigin = next.clone();
          forkDir = dir
            .clone()
            .addScaledVector(side1, -zigSign * 0.65)
            .addScaledVector(side2, (Math.random() - 0.5) * 0.45)
            .normalize();
        }
        prev = next;
      }

      // Crisp secondary forked branch splitting off mid-bolt!
      const bLen = len * (0.42 + Math.random() * 0.16);
      let bPrev = forkOrigin;
      for (let bs = 1; bs <= this.branchSegs; bs++) {
        const bf0 = (bs - 1) / this.branchSegs;
        const bf1 = bs / this.branchSegs;
        const bZig = bs % 2 === 0 ? -1 : 1;
        const bNext = forkOrigin
          .clone()
          .addScaledVector(forkDir, bLen * bf1)
          .addScaledVector(side1, bZig * 0.009 * scaleLen)
          .addScaledVector(side2, (Math.random() - 0.5) * 0.009 * scaleLen);

        const outerW0 = (0.0017 * (1.0 - bf0 * 0.85)) * scaleLen;
        const outerW1 = (0.0017 * (1.0 - bf1 * 0.92)) * scaleLen;
        const coreW0 = (0.00085 * (1.0 - bf0 * 0.85)) * scaleLen;
        const coreW1 = (0.00085 * (1.0 - bf1 * 0.92)) * scaleLen;

        oPtr = writeCrossedRibbonSegment(outerArr, oPtr, bPrev, bNext, outerW0, outerW1);
        cPtr = writeCrossedRibbonSegment(coreArr, cPtr, bPrev, bNext, coreW0, coreW1);
        bPrev = bNext;
      }
    }

    this.boltOuterGeo.attributes.position.needsUpdate = true;
    this.boltCoreGeo.attributes.position.needsUpdate = true;
  }

  _spawnSparks(origin) {
    for (let i = 0; i < this.sparkCount; i++) {
      const i3 = i * 3;
      this.sparkPos[i3] = origin.x;
      this.sparkPos[i3 + 1] = origin.y;
      this.sparkPos[i3 + 2] = origin.z;

      const az = Math.random() * Math.PI * 2.0;
      const speed = 0.34 + Math.random() * 0.82;
      const up = 0.25 + Math.random() * 0.68;
      this.sparkVel[i3] = Math.cos(az) * speed;
      this.sparkVel[i3 + 1] = up;
      this.sparkVel[i3 + 2] = Math.sin(az) * speed;
      this.sparkLife[i] = 0.0;
      this.sparkMaxLife[i] = 0.24 + Math.random() * 0.32;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
  }

  /** Trigger a fresh lightning-fast match strike & ignition burst! */
  trigger() {
    this.active = true;
    this.elapsed = 0.0;
    this.group.visible = true;
    this.currentTipPos.copy(this.strikeStart);
    this._regenerateLightningBolts(this.strikeEnd, 1.0);
    this._spawnSparks(this.strikeEnd);
    this.sparksLaunched = false;
    this.secondBoltFlipped = false;
  }

  update(dt) {
    if (!this.active) return;
    this.elapsed += dt;
    const t = this.elapsed;

    if (t >= this.duration) {
      this.active = false;
      this.group.visible = false;
      this.flashEnv = 0.0;
      this.flameEnv = 0.0;
      return;
    }

    // 1. Crisp 70 ms lightning-fast match zip along box striker strip -> lifts into steady burning angle
    const strokeP = Math.min(1.0, t / 0.070);
    const strokeEase = 1.0 - Math.pow(1.0 - strokeP, 3.0);
    this.currentTipPos.lerpVectors(this.strikeStart, this.strikeEnd, strokeEase);
    if (t > 0.070) {
      const holdP = Math.min(1.0, (t - 0.070) / 1.15);
      this.currentTipPos.y += 0.012 * Math.sin(holdP * Math.PI * 0.5);
    }

    this.matchRig.position.copy(this.currentTipPos);
    this.matchRig.rotation.set(0.0, -0.18, 0.24 + 0.16 * strokeEase);
    this.matchRig.visible = t < 1.55;

    // 2. LIGHTNING-FAST PHOSPHORUS STRIKE FLASH (0.022s -> 0.22s)
    // Sharp primary lightning strike peak at t=0.048s + crisp secondary crackle re-flash at t=0.112s!
    const peak1 = Math.exp(-Math.pow((t - 0.048) / 0.024, 2));
    const peak2 = 0.78 * Math.exp(-Math.pow((t - 0.112) / 0.026, 2));
    const flashEnv = Math.min(1.0, peak1 + peak2);

    if (t >= 0.030 && !this.sparksLaunched) {
      this.sparksLaunched = true;
      this._spawnSparks(this.currentTipPos);
      this._regenerateLightningBolts(this.currentTipPos, 1.12);
    }
    if (t >= 0.095 && !this.secondBoltFlipped) {
      this.secondBoltFlipped = true;
      this._regenerateLightningBolts(this.currentTipPos, 0.88);
    }

    // Blazing starburst flash sprite (tight & high-contrast so it pops without whitewashing!)
    this.flashSprite.position.copy(this.currentTipPos);
    this.flashMat.opacity = flashEnv;
    const flashSize = 0.035 + 0.165 * flashEnv;
    this.flashSprite.scale.set(flashSize, flashSize, 1);
    this.flashMat.rotation = t * 5.2;

    // Rapid expanding ignition shockwave ring (0.025s -> 0.16s)
    if (t >= 0.024 && t < 0.165) {
      const rp = (t - 0.024) / 0.141;
      this.ringSprite.visible = true;
      this.ringSprite.position.copy(this.currentTipPos);
      const rSize = 0.025 + 0.15 * Math.pow(rp, 0.65);
      this.ringSprite.scale.set(rSize, rSize, 1);
      this.ringMat.opacity = Math.sin(rp * Math.PI) * 0.62;
    } else {
      this.ringSprite.visible = false;
    }

    // Sleek 3D crossed-ribbon forked lightning bolts (soft amber outer glow + blazing white-gold core!)
    const boltVisible = flashEnv > 0.05;
    this.boltOuterMesh.visible = boltVisible;
    this.boltCoreMesh.visible = boltVisible;
    this.boltOuterMat.opacity = Math.min(0.68, flashEnv * 0.78);
    this.boltCoreMat.opacity = Math.min(1.0, flashEnv * 1.2);

    // 3. Burning match flame (ignites right on strike peak, burns vividly -> extinguishes around 1.40s)
    let flameEnv = 0.0;
    if (t >= 0.035 && t < 1.42) {
      const rise = Math.min(1.0, (t - 0.035) / 0.045);
      const decay = t > 1.05 ? Math.max(0.0, 1.0 - (t - 1.05) / 0.37) : 1.0;
      const flicker = 0.90 + 0.14 * Math.sin(t * 36.0) + 0.08 * Math.cos(t * 53.0);
      flameEnv = rise * decay * flicker;
    }

    this.flameGroup.visible = flameEnv > 0.02;
    this.flameGroup.position.copy(this.currentTipPos);
    const fScale = Math.max(0.01, flameEnv * (1.0 + 0.48 * flashEnv));
    this.flameGroup.scale.set(fScale, fScale * (1.0 + 0.25 * Math.sin(t * 28.0)), fScale);
    this.flameGroup.rotation.z = 0.12 * Math.sin(t * 22.0);
    this.tipMat.emissiveIntensity = 3.2 * flashEnv + 1.4 * flameEnv;

    // Warm flame corona sprite
    this.coronaSprite.position.copy(this.currentTipPos).add(new THREE.Vector3(0, 0.014, 0));
    this.coronaMat.opacity = Math.min(0.82, 0.42 * flameEnv + 0.50 * flashEnv);
    const cSize = 0.075 * flameEnv + 0.11 * flashEnv;
    this.coronaSprite.scale.set(cSize, cSize, 1);

    // 4. Export live light state + world-space tip coordinates for the scene's dynamic bounce light!
    this.flashEnv = flashEnv;
    this.flameEnv = flameEnv;
    this.worldTipPos.copy(this.currentTipPos).add(new THREE.Vector3(0, 0.024, 0));
    this.parentRoot.localToWorld(this.worldTipPos);

    // 5. Flying incandescent sparks physics (gravity + table bounce)
    if (this.sparksLaunched && t < 0.64) {
      let aliveMax = 0.0;
      const arr = this.sparkGeo.attributes.position.array;
      for (let i = 0; i < this.sparkCount; i++) {
        this.sparkLife[i] += dt;
        const frac = this.sparkLife[i] / this.sparkMaxLife[i];
        const i3 = i * 3;
        if (frac < 1.0) {
          aliveMax = Math.max(aliveMax, 1.0 - frac);
          this.sparkVel[i3 + 1] -= 3.6 * dt;
          this.sparkVel[i3] *= Math.exp(-dt * 2.7);
          this.sparkVel[i3 + 2] *= Math.exp(-dt * 2.7);
          arr[i3] += this.sparkVel[i3] * dt;
          arr[i3 + 1] += this.sparkVel[i3 + 1] * dt;
          arr[i3 + 2] += this.sparkVel[i3 + 2] * dt;
          if (arr[i3 + 1] < 0.003) {
            arr[i3 + 1] = 0.003;
            this.sparkVel[i3 + 1] *= -0.35;
            this.sparkVel[i3] *= 0.65;
            this.sparkVel[i3 + 2] *= 0.65;
          }
        } else {
          arr[i3 + 1] = -10.0;
        }
      }
      this.sparkGeo.attributes.position.needsUpdate = true;
      this.sparkMat.opacity = Math.min(1.0, aliveMax * 1.4);
      this.sparkMat.color.setHex(0xff7d1a).lerp(new THREE.Color(0xfff5c0), Math.min(1.0, aliveMax * 1.1));
      this.sparkPoints.visible = aliveMax > 0.01;
    } else {
      this.sparkPoints.visible = false;
    }

    // 6. Rising translucent smoke wisp after the flame dies out (1.18s -> 2.05s)
    if (t > 1.18) {
      const sp = (t - 1.18) / (this.duration - 1.18);
      this.smokeSprite.visible = true;
      this.smokeSprite.position.set(
        this.currentTipPos.x + 0.012 * Math.sin(sp * 5.0),
        this.currentTipPos.y + 0.018 + sp * 0.11,
        this.currentTipPos.z
      );
      const sSize = 0.03 + sp * 0.085;
      this.smokeSprite.scale.set(sSize, sSize * 1.35, 1);
      this.smokeMat.opacity = Math.sin(sp * Math.PI) * 0.55;
    } else {
      this.smokeSprite.visible = false;
    }
  }
}
