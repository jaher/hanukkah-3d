/**
 * Articulated Matchbox Drawer & Lightning-Fast Match-Strike Ignition Effect (Three.js)
 *
 * Drives the articulated GLB nodes inside candle_box.glb:
 *   - Matchbox_Sleeve    : hollow outer sleeve with Hanukkah artwork & side striker strips
 *   - Matchbox_Drawer    : open-top kraft tray packed with 2 rows of wooden matches & crimson heads
 *   - Matchbox_HeroMatch : single hero match nestled in top row (tip at local origin)
 *
 * Choreographed sequence on click:
 *   1. Drawer slides open smoothly (+X) revealing the neat row of crimson-headed matches inside.
 *   2. Hero match lifts and glides out of its slot in the open drawer to the front striker strip.
 *   3. Match zips lightning-fast across the striker strip -> instant phosphorus lightning flash
 *      (5 sleek 3D forked lightning bolts, starburst flare, shockwave ring, 36 bouncing sparks,
 *      dynamic golden bounce light flash, and strike foley).
 *   4. Match lifts proudly above/beside the still-open drawer with a photorealistic GLSL burning
 *      flame (blue combustion base, white-hot core, golden-amber dancing tip).
 *   5. Flame extinguishes with a delicate rising sulfur smoke wisp and the drawer glides shut.
 */

import * as THREE from 'three';

function createStarburstTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.11, 'rgba(255, 252, 224, 0.98)');
  grad.addColorStop(0.24, 'rgba(255, 206, 74, 0.82)');
  grad.addColorStop(0.46, 'rgba(255, 118, 12, 0.36)');
  grad.addColorStop(0.75, 'rgba(220, 60, 0, 0.08)');
  grad.addColorStop(1.0, 'rgba(180, 30, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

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
  grad.addColorStop(0.0, 'rgba(225, 232, 242, 0.52)');
  grad.addColorStop(0.55, 'rgba(200, 210, 225, 0.20)');
  grad.addColorStop(1.0, 'rgba(180, 192, 210, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Append a 3D crossed-ribbon tapered lightning segment (2 orthogonal quads = 4 triangles)
 * so every jagged bolt has bold, crisp thickness from EVERY camera angle (never 1px!).
 */
function writeCrossedRibbonSegment(arr, ptr, p0, p1, w0, w1) {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const dz = p1.z - p0.z;
  const len = Math.hypot(dx, dy, dz) || 1e-6;
  const tx = dx / len, ty = dy / len, tz = dz / len;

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

  for (let plane = 0; plane < 2; plane++) {
    const nx = plane === 0 ? ux : vx;
    const ny = plane === 0 ? uy : vy;
    const nz = plane === 0 ? uz : vz;

    const a0x = p0.x - nx * w0, a0y = p0.y - ny * w0, a0z = p0.z - nz * w0;
    const b0x = p0.x + nx * w0, b0y = p0.y + ny * w0, b0z = p0.z + nz * w0;
    const a1x = p1.x - nx * w1, a1y = p1.y - ny * w1, a1z = p1.z - nz * w1;
    const b1x = p1.x + nx * w1, b1y = p1.y + ny * w1, b1z = p1.z + nz * w1;

    arr[ptr++] = a0x; arr[ptr++] = a0y; arr[ptr++] = a0z;
    arr[ptr++] = b0x; arr[ptr++] = b0y; arr[ptr++] = b0z;
    arr[ptr++] = b1x; arr[ptr++] = b1y; arr[ptr++] = b1z;

    arr[ptr++] = a0x; arr[ptr++] = a0y; arr[ptr++] = a0z;
    arr[ptr++] = b1x; arr[ptr++] = b1y; arr[ptr++] = b1z;
    arr[ptr++] = a1x; arr[ptr++] = a1y; arr[ptr++] = a1z;
  }
  return ptr;
}

/** Photorealistic animated match flame shader (matches the candle/votive flames!). */
function createMatchFlameMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0.0 },
      uOpacity: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying float vH;
      varying vec3 vNormalV;
      varying vec3 vViewDir;

      void main() {
        vec3 p = position;
        float h = clamp(p.y / 0.042, 0.0, 1.0);
        vH = h;

        // Organic flickering tongue sway near tip
        float swayX = (sin(uTime * 19.0 + h * 4.5) * 0.0024 + sin(uTime * 31.0) * 0.0011) * h * h;
        float swayZ = (cos(uTime * 15.0 + h * 3.8) * 0.0018) * h * h;
        float stretch = 1.0 + 0.09 * sin(uTime * 24.0) + 0.05 * cos(uTime * 37.0);
        p.x += swayX;
        p.z += swayZ;
        p.y *= stretch;

        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vH;
      varying vec3 vNormalV;
      varying vec3 vViewDir;

      void main() {
        float ndv = abs(dot(normalize(vNormalV), normalize(vViewDir)));
        float coreMask = pow(ndv, 1.35);

        // Realistic physical flame gradient:
        //   0.00..0.16: sapphire blue combustion base
        //   0.16..0.52: incandescent white-yellow inner core
        //   0.52..0.85: rich golden-orange luminous body
        //   0.85..1.00: deep fiery amber-orange tip
        vec3 colBlue = vec3(0.16, 0.44, 1.00);
        vec3 colWhite = vec3(1.00, 0.99, 0.88);
        vec3 colGold = vec3(1.00, 0.72, 0.14);
        vec3 colOrange = vec3(0.98, 0.34, 0.03);

        vec3 col = mix(colBlue, colWhite, smoothstep(0.04, 0.24, vH));
        col = mix(col, colGold, smoothstep(0.32, 0.68, vH));
        col = mix(col, colOrange, smoothstep(0.68, 0.96, vH));

        // Brighter incandescent center along view axis, richer fiery amber at silhouette rim!
        col = mix(col * vec3(1.0, 0.68, 0.28), mix(col, colWhite, 0.55 * (1.0 - vH * 0.65)), coreMask);

        float alpha = smoothstep(0.0, 0.10, vH) * (1.0 - smoothstep(0.84, 1.0, vH));
        alpha *= mix(0.55, 0.98, pow(ndv, 0.65));
        gl_FragColor = vec4(col, alpha * uOpacity);
      }
    `,
  });
}

export class MatchStrikeEffect {
  /**
   * @param {THREE.Object3D} parentRoot — candleBoxRoot (positioned at TABLE_Y)
   * @param {object} [callbacks] — { onDrawerSlide(isOpen), onStrike() }
   */
  constructor(parentRoot, callbacks = {}) {
    this.parentRoot = parentRoot;
    this.callbacks = callbacks;

    // Bind articulated nodes from candle_box.glb!
    this.drawerNode = parentRoot.getObjectByName('Matchbox_Drawer') || null;
    this.heroMatchNode = parentRoot.getObjectByName('Matchbox_HeroMatch') || null;
    this.drawerRestPos = this.drawerNode ? this.drawerNode.position.clone() : new THREE.Vector3();
    this.heroRestPos = this.heroMatchNode
      ? this.heroMatchNode.position.clone()
      : new THREE.Vector3(0.051, 0.0157, 0.0062);

    // Grab the hero match tip material so we can make it glow incandescent on strike!
    this.heroTipMat = null;
    this.heroTipBaseColor = new THREE.Color(0xbd1a17);
    if (this.heroMatchNode) {
      this.heroMatchNode.traverse((c) => {
        if (c.isMesh && c.material) {
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          for (const m of mats) {
            if (m.name && m.name.includes('HeroMatchTip')) {
              this.heroTipMat = m;
              this.heroTipBaseColor.copy(m.color);
              this.heroTipMat.emissive = new THREE.Color(0xff7a1a);
              this.heroTipMat.emissiveIntensity = 0.0;
            }
          }
        }
      });
    }

    // FX container (flash starburst, lightning bolts, flame, sparks, smoke)
    this.group = new THREE.Group();
    this.group.name = 'MatchStrikeEffect';
    this.group.visible = false;
    parentRoot.add(this.group);

    this.active = false;
    this.elapsed = 0.0;
    this.duration = 3.80;

    // Keyframe timeline constants (seconds)
    this.T_OPEN_END = 0.44;      // drawer finishes sliding open (+0.082 m), matches clearly visible!
    this.T_PULL_END = 0.88;      // hero match lifts out of open drawer to start of striker strip
    this.T_STRIKE_END = 0.96;    // lightning-fast 80 ms strike across front brown striker strip!
    this.T_LIFT_END = 1.18;      // ignited match settles cleanly into proud lit-flame pose
    this.T_BURN_FADE = 2.55;     // burning flame starts dying down
    this.T_BURN_END = 2.86;      // flame fully extinguished, smoke wisp rising
    this.T_CLOSE_START = 3.15;   // drawer glides smoothly shut
    this.T_CLOSE_END = 3.72;     // back to closed box

    this.DRAWER_OPEN_DIST = 0.082; // slides +8.2 cm out of 12.6 cm sleeve -> all red match heads exposed!

    // Waypoints in candleBoxRoot local space (Three.js Y-up: +Z is front striker face!)
    this.strikeStart = new THREE.Vector3(-0.042, 0.017, 0.0365);
    this.strikeEnd = new THREE.Vector3(0.044, 0.025, 0.0385);
    this.burnPose = new THREE.Vector3(0.064, 0.072, 0.046);
    this.currentTipPos = this.heroRestPos.clone();

    // 1. Blazing radial lightning starburst flash sprite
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

    // 2. Rapid expanding ignition shockwave ring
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

    // 3. Warm flame halo corona
    const glowTex = createSoftGlowTexture();
    this.coronaMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: new THREE.Color(0xffa430),
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.coronaSprite = new THREE.Sprite(this.coronaMat);
    this.coronaSprite.renderOrder = 14;
    this.group.add(this.coronaSprite);

    // 4. Five sleek 3D crossed-ribbon forked lightning bolts radiating from the match tip on strike!
    this.boltCount = 5;
    this.boltSegs = 6;
    this.branchSegs = 3;
    const totalSegs = this.boltCount * (this.boltSegs + this.branchSegs);
    const vertsPerSeg = 12;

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

    // 5. Photorealistic GLSL teardrop match flame (with inner bright core)
    const flamePts = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      const r = 0.0072 * Math.sin(Math.pow(u, 0.50) * Math.PI) * Math.pow(1.0 - u * 0.24, 0.58);
      flamePts.push(new THREE.Vector2(Math.max(0.0001, r), u * 0.042));
    }
    const flameGeo = new THREE.LatheGeometry(flamePts, 18);
    this.flameShaderMat = createMatchFlameMaterial();
    this.flameCoreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xfffde6),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.flameGroup = new THREE.Group();
    this.outerFlame = new THREE.Mesh(flameGeo, this.flameShaderMat);
    this.innerFlame = new THREE.Mesh(flameGeo, this.flameCoreMat);
    this.innerFlame.scale.set(0.46, 0.56, 0.46);
    this.innerFlame.position.y = 0.004;
    this.flameGroup.add(this.outerFlame, this.innerFlame);
    this.flameGroup.renderOrder = 16;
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

    // 7. Delicate rising sulfur smoke wisp after the flame extinguishes
    this.smokeMat = new THREE.SpriteMaterial({
      map: createSmokeTexture(),
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.smokeSprite = new THREE.Sprite(this.smokeMat);
    this.smokeSprite.renderOrder = 12;
    this.group.add(this.smokeSprite);

    // Pure visual FX (billboard sprites, bolts, sparks, smoke) must NEVER intercept 3D scene raycasts!
    const noopRaycast = () => {};
    this.group.traverse((obj) => {
      obj.raycast = noopRaycast;
    });

    // 8. Exported lighting envelopes for the scene's shared dynamic bounce light
    this.flashEnv = 0.0;
    this.flameEnv = 0.0;
    this.worldTipPos = new THREE.Vector3();

    this.strikeSoundFired = false;
    this.closeSoundFired = false;
    this.sparksLaunched = false;
    this.secondBoltFlipped = false;
  }

  _regenerateLightningBolts(origin, scaleLen = 1.0) {
    const outerArr = this.boltOuterGeo.attributes.position.array;
    const coreArr = this.boltCoreGeo.attributes.position.array;
    let oPtr = 0;
    let cPtr = 0;

    for (let b = 0; b < this.boltCount; b++) {
      const az = (b / this.boltCount) * Math.PI * 2.0 + 0.28 + (Math.random() - 0.5) * 0.38;
      const isTall = b % 2 === 0;
      const elev = (isTall ? 0.52 : 0.24) + Math.random() * 0.60;
      const len = (isTall ? 0.135 : 0.090) * (0.85 + Math.random() * 0.32) * scaleLen;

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
        const zigSign = s % 2 === 0 ? 1 : -1;
        const jagAmp = (1.0 - Math.abs(f1 - 0.45) * 1.15) * 0.022 * scaleLen;
        const next = origin
          .clone()
          .addScaledVector(dir, len * f1)
          .addScaledVector(side1, zigSign * (0.45 + Math.random() * 0.75) * jagAmp)
          .addScaledVector(side2, (Math.random() - 0.5) * 1.4 * jagAmp);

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
      const speed = 0.34 + Math.random() * 0.80;
      const up = 0.25 + Math.random() * 0.65;
      this.sparkVel[i3] = Math.cos(az) * speed;
      this.sparkVel[i3 + 1] = up;
      this.sparkVel[i3 + 2] = Math.sin(az) * speed;
      this.sparkLife[i] = 0.0;
      this.sparkMaxLife[i] = 0.24 + Math.random() * 0.32;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
  }

  _resetToClosedState() {
    this.active = false;
    this.group.visible = false;
    this.flashEnv = 0.0;
    this.flameEnv = 0.0;
    if (this.drawerNode) {
      this.drawerNode.position.copy(this.drawerRestPos);
    }
    if (this.heroMatchNode) {
      this.heroMatchNode.visible = true;
      this.heroMatchNode.position.copy(this.heroRestPos);
      this.heroMatchNode.rotation.set(0, 0, 0);
    }
    if (this.heroTipMat) {
      this.heroTipMat.color.copy(this.heroTipBaseColor);
      this.heroTipMat.emissiveIntensity = 0.0;
    }
  }

  /** Trigger full open-drawer -> pull-match -> lightning strike -> burning flame -> close sequence! */
  trigger() {
    this.active = true;
    this.elapsed = 0.0;
    this.group.visible = true;
    this.strikeSoundFired = false;
    this.closeSoundFired = false;
    this.sparksLaunched = false;
    this.secondBoltFlipped = false;

    if (this.drawerNode) this.drawerNode.position.copy(this.drawerRestPos);
    if (this.heroMatchNode) {
      this.heroMatchNode.visible = true;
      this.heroMatchNode.position.copy(this.heroRestPos);
      this.heroMatchNode.rotation.set(0, 0, 0);
    }
    if (this.heroTipMat) {
      this.heroTipMat.color.copy(this.heroTipBaseColor);
      this.heroTipMat.emissiveIntensity = 0.0;
    }

    this.currentTipPos.copy(this.heroRestPos);
    this._regenerateLightningBolts(this.strikeEnd, 1.0);
    this._spawnSparks(this.strikeEnd);

    if (this.callbacks.onDrawerSlide) this.callbacks.onDrawerSlide(true);
  }

  update(dt) {
    if (!this.active) return;
    this.elapsed += dt;
    const t = this.elapsed;

    if (t >= this.duration) {
      this._resetToClosedState();
      return;
    }

    // --- 1. INNER DRAWER SLIDE (+X out of hollow sleeve -> stays open while match burns -> glides shut) ---
    let drawerFrac = 0.0;
    if (t < this.T_OPEN_END) {
      drawerFrac = smoothstep(0.0, this.T_OPEN_END, t);
    } else if (t < this.T_CLOSE_START) {
      drawerFrac = 1.0;
    } else if (t < this.T_CLOSE_END) {
      if (!this.closeSoundFired) {
        this.closeSoundFired = true;
        if (this.callbacks.onDrawerSlide) this.callbacks.onDrawerSlide(false);
      }
      drawerFrac = 1.0 - smoothstep(this.T_CLOSE_START, this.T_CLOSE_END, t);
    } else {
      drawerFrac = 0.0;
    }

    const drawerOffsetX = drawerFrac * this.DRAWER_OPEN_DIST;
    if (this.drawerNode) {
      this.drawerNode.position.set(
        this.drawerRestPos.x + drawerOffsetX,
        this.drawerRestPos.y,
        this.drawerRestPos.z
      );
    }

    // --- 2. HERO MATCH CHOREOGRAPHY ---
    let rotX = 0.0, rotY = 0.0, rotZ = 0.0;
    let heroVisible = true;
    const openSlotPos = new THREE.Vector3(
      this.heroRestPos.x + this.DRAWER_OPEN_DIST,
      this.heroRestPos.y,
      this.heroRestPos.z
    );

    if (t < this.T_OPEN_END) {
      // Phase 0: Hero match rides smoothly inside its slot in the opening drawer!
      this.currentTipPos.set(
        this.heroRestPos.x + drawerOffsetX,
        this.heroRestPos.y,
        this.heroRestPos.z
      );
    } else if (t < this.T_PULL_END) {
      // Phase 1: Hero match lifts cleanly UP out of the open drawer and swings to front striker strip!
      const p = (t - this.T_OPEN_END) / (this.T_PULL_END - this.T_OPEN_END);
      const liftP = smoothstep(0.0, 0.45, p);
      const moveP = smoothstep(0.18, 1.0, p);

      this.currentTipPos.lerpVectors(openSlotPos, this.strikeStart, moveP);
      // Clear arc cleanly OVER the drawer wall & sleeve top before dipping to the front striker strip!
      this.currentTipPos.y += Math.sin(p * Math.PI) * 0.040 + liftP * (1.0 - moveP) * 0.018;
      this.currentTipPos.z += Math.sin(p * Math.PI) * 0.018;

      rotY = -0.26 * moveP;
      rotZ = 0.14 * Math.sin(p * Math.PI) - 0.18 * moveP;
    } else if (t < this.T_STRIKE_END) {
      // Phase 2: Lightning-fast 80 ms zip across the front dark-brown phosphorus striker strip!
      const sp = (t - this.T_PULL_END) / (this.T_STRIKE_END - this.T_PULL_END);
      const ease = 1.0 - Math.pow(1.0 - sp, 2.8);
      this.currentTipPos.lerpVectors(this.strikeStart, this.strikeEnd, ease);
      rotY = -0.26;
      rotZ = -0.18 + 0.34 * ease;

      if (!this.strikeSoundFired && t >= this.T_PULL_END + 0.01) {
        this.strikeSoundFired = true;
        if (this.callbacks.onStrike) this.callbacks.onStrike();
      }
    } else if (t < this.T_LIFT_END) {
      // Phase 3a: Ignited match rises briskly into proud burning pose right above/beside the open box!
      const lp = smoothstep(this.T_STRIKE_END, this.T_LIFT_END, t);
      this.currentTipPos.lerpVectors(this.strikeEnd, this.burnPose, lp);
      rotY = -0.26 - 0.08 * lp;
      rotZ = 0.16 + 0.22 * lp;
    } else if (t < this.T_CLOSE_START) {
      // Phase 3b: Held steady & burning cleanly while the open drawer + interior matches stay in view!
      const holdT = t - this.T_LIFT_END;
      this.currentTipPos.copy(this.burnPose);
      this.currentTipPos.y += 0.004 * Math.sin(holdT * 2.4);
      rotY = -0.34;
      rotZ = 0.38 + 0.025 * Math.sin(holdT * 3.1);
      // Gently clear away spent match right before drawer closes
      if (t > this.T_BURN_END + 0.08) {
        const retP = smoothstep(this.T_BURN_END + 0.08, this.T_CLOSE_START, t);
        this.currentTipPos.y -= 0.016 * retP;
        if (retP > 0.85) heroVisible = false;
      }
    } else {
      // Phase 5: Drawer glides shut; fresh hero match is back inside its tucked-in slot!
      heroVisible = true;
      this.currentTipPos.set(
        this.heroRestPos.x + drawerOffsetX,
        this.heroRestPos.y,
        this.heroRestPos.z
      );
      if (this.heroTipMat) {
        this.heroTipMat.color.copy(this.heroTipBaseColor);
      }
    }

    if (this.heroMatchNode) {
      this.heroMatchNode.visible = heroVisible;
      this.heroMatchNode.position.copy(this.currentTipPos);
      this.heroMatchNode.rotation.set(rotX, rotY, rotZ);
    }

    // --- 3. LIGHTNING-FAST PHOSPHORUS STRIKE FLASH (relative to strike start T_PULL_END!) ---
    const ts = t - this.T_PULL_END; // time since match touched striker strip
    let flashEnv = 0.0;
    if (ts >= 0.015 && ts < 0.24) {
      const peak1 = Math.exp(-Math.pow((ts - 0.062) / 0.024, 2));
      const peak2 = 0.78 * Math.exp(-Math.pow((ts - 0.125) / 0.026, 2));
      flashEnv = Math.min(1.0, peak1 + peak2);
    }

    if (ts >= 0.036 && !this.sparksLaunched) {
      this.sparksLaunched = true;
      this._spawnSparks(this.currentTipPos);
      this._regenerateLightningBolts(this.currentTipPos, 1.12);
    }
    if (ts >= 0.105 && !this.secondBoltFlipped) {
      this.secondBoltFlipped = true;
      this._regenerateLightningBolts(this.currentTipPos, 0.88);
    }

    // Starburst flash sprite
    this.flashSprite.position.copy(this.currentTipPos);
    this.flashMat.opacity = flashEnv;
    const flashSize = 0.035 + 0.165 * flashEnv;
    this.flashSprite.scale.set(flashSize, flashSize, 1);
    this.flashMat.rotation = ts * 5.2;

    // Expanding ignition shockwave ring
    if (ts >= 0.035 && ts < 0.185) {
      const rp = (ts - 0.035) / 0.150;
      this.ringSprite.visible = true;
      this.ringSprite.position.copy(this.currentTipPos);
      const rSize = 0.025 + 0.155 * Math.pow(rp, 0.65);
      this.ringSprite.scale.set(rSize, rSize, 1);
      this.ringMat.opacity = Math.sin(rp * Math.PI) * 0.62;
    } else {
      this.ringSprite.visible = false;
    }

    // Sleek 3D crossed-ribbon forked lightning bolts
    const boltVisible = flashEnv > 0.05;
    this.boltOuterMesh.visible = boltVisible;
    this.boltCoreMesh.visible = boltVisible;
    this.boltOuterMat.opacity = Math.min(0.68, flashEnv * 0.78);
    this.boltCoreMat.opacity = Math.min(1.0, flashEnv * 1.2);

    // --- 4. PHOTOREALISTIC BURNING MATCH FLAME (ignites right on strike -> burns vividly until T_BURN_END) ---
    let flameEnv = 0.0;
    if (ts >= 0.045 && t < this.T_BURN_END) {
      const rise = Math.min(1.0, (ts - 0.045) / 0.045);
      const decay = t > this.T_BURN_FADE ? Math.max(0.0, 1.0 - (t - this.T_BURN_FADE) / (this.T_BURN_END - this.T_BURN_FADE)) : 1.0;
      const flicker = 0.92 + 0.10 * Math.sin(t * 32.0) + 0.06 * Math.cos(t * 49.0);
      flameEnv = rise * decay * flicker;
    }

    this.flameGroup.visible = flameEnv > 0.02;
    // Anchor flame upright right at the match head tip (always rises vertically with gravity!)
    this.flameGroup.position.set(
      this.currentTipPos.x,
      this.currentTipPos.y - 0.001,
      this.currentTipPos.z
    );
    const fScale = Math.max(0.01, flameEnv * (1.0 + 0.38 * flashEnv));
    this.flameGroup.scale.set(fScale, fScale, fScale);
    this.flameShaderMat.uniforms.uTime.value = t;
    this.flameShaderMat.uniforms.uOpacity.value = Math.min(1.0, flameEnv * 1.08);
    this.flameCoreMat.opacity = Math.min(0.85, flameEnv * 0.80);

    // Match head incandescence -> charred dark ember after flame goes out
    if (this.heroTipMat) {
      this.heroTipMat.emissiveIntensity = 3.2 * flashEnv + 1.5 * flameEnv;
      if (t > this.T_BURN_FADE && t < this.T_CLOSE_START) {
        const charP = smoothstep(this.T_BURN_FADE, this.T_BURN_END, t);
        this.heroTipMat.color.copy(this.heroTipBaseColor).lerp(new THREE.Color(0x1f1814), charP * 0.85);
      }
    }

    // Warm flame corona sprite
    this.coronaSprite.position.set(
      this.currentTipPos.x,
      this.currentTipPos.y + 0.018,
      this.currentTipPos.z
    );
    this.coronaMat.opacity = Math.min(0.75, 0.36 * flameEnv + 0.50 * flashEnv);
    const cSize = 0.082 * flameEnv + 0.115 * flashEnv;
    this.coronaSprite.scale.set(cSize, cSize, 1);

    // --- 5. Export live light state + world-space tip coordinates for dynamic bounce light ---
    this.flashEnv = flashEnv;
    this.flameEnv = flameEnv;
    this.worldTipPos.set(
      this.currentTipPos.x,
      this.currentTipPos.y + 0.024,
      this.currentTipPos.z
    );
    this.parentRoot.localToWorld(this.worldTipPos);

    // --- 6. Flying incandescent sparks physics (gravity + table bounce) ---
    if (this.sparksLaunched && ts < 0.68) {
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

    // --- 7. Rising translucent sulfur smoke wisp after the flame dies out ---
    if (t > this.T_BURN_FADE + 0.06 && t < this.T_CLOSE_END - 0.15) {
      const sp = (t - (this.T_BURN_FADE + 0.06)) / ((this.T_CLOSE_END - 0.15) - (this.T_BURN_FADE + 0.06));
      this.smokeSprite.visible = true;
      this.smokeSprite.position.set(
        this.burnPose.x + 0.014 * Math.sin(sp * 5.0),
        this.burnPose.y + 0.020 + sp * 0.11,
        this.burnPose.z
      );
      const sSize = 0.028 + sp * 0.088;
      this.smokeSprite.scale.set(sSize, sSize * 1.35, 1);
      this.smokeMat.opacity = Math.sin(sp * Math.PI) * 0.52;
    } else {
      this.smokeSprite.visible = false;
    }
  }
}
