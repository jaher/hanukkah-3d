/**
 * Live Real-Fabric Velvet Curtain Simulation (Three.js)
 *
 * Interactive window curtains that toggle between:
 *  - Tied back to the side (fabric gathered tightly toward the outer side into a
 *    graceful hourglass waist, hugged cleanly along the gathered fold by a braided
 *    gold tieback rope that ties neatly with a side knot & tassels at the outer tie point)
 *  - Drawn closed across the window (tieback rope releases cleanly to hang at the
 *    outer side wall hook before the 9 silver rings glide smoothly across the rod,
 *    unfurling the pleats with real fabric inertia and trailing hem lag).
 */

import * as THREE from 'three';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class VelvetCurtainPanel {
  /**
   * @param {THREE.Object3D} parent
   * @param {{
   *   side: -1 | 1,
   *   fabricMat: THREE.Material,
   *   tieMat: THREE.Material,
   *   ringMat: THREE.Material,
   * }} opts
   */
  constructor(parent, { side, fabricMat, tieMat, ringMat }) {
    this.side = side; // -1 = left panel, +1 = right panel
    this.label = side < 0 ? 'Left Curtain' : 'Right Curtain';

    // Exact room geometry coordinates matching build_room_table.py (Blender Y_WIN=2.20 -> Three Z=-2.20)
    this.yBot = 0.014;
    this.yTop = 2.610;
    this.height = this.yTop - this.yBot;
    this.zBase = -2.055; // -(Y_WIN - 0.145)
    this.zRod = -2.045;  // -(Y_WIN - 0.155)
    this.yRod = 2.620;
    this.tieVt = 0.37;
    this.yTie = this.yBot + this.tieVt * this.height; // ~0.975 m

    // Horizontal extents: outer edge stays anchored near rod finial (1.49 m, clear of sconces at ±1.71 m)
    this.xOuter = side * 1.49;
    this.xInnerOpen = side * 1.03;     // 0.46 m gathered header width when tied back
    this.xInnerClosed = -side * 0.024; // 1.51 m drawn width (seamless 2.4 cm center overlap top-to-bottom)

    // Grid resolution (39 x 35 = 1,365 vertices -> smooth velvet folds at 60 FPS)
    this.nx = 38;
    this.ny = 34;
    this.cols = this.nx + 1;
    this.rows = this.ny + 1;
    this.count = this.cols * this.rows;

    // Interactive state: false = tied back (open), true = drawn closed across window
    this.isClosed = false;
    this.drawBlend = 0.0; // 0 = gathered at side, 1 = extended across window
    this.tieBlend = 1.0;  // 1 = tied & cinched at side, 0 = unwrapped back to outer brass hook
    this.tieVel = 0.0;    // smooth physical unwrap/wrap velocity (accelerates from rest — never constant linear!)
    this.prevDrawBlend = 0.0;
    this.prevTieBlend = 1.0;
    // Physical hanging-cord dynamics once untied from around the curtain (Newtonian gravity + air drag + taut bounce + pendulum!)
    this.hangDrop = 0.0;     // 0 = up at brass hook saddle, 1 = hanging full 18 cm below hook
    this.hangDropVel = 0.0;
    this.hangSwing = 0.0;    // pendulum angle (rad) of the hanging cord & weighted tassels
    this.hangSwingVel = 0.0;
    this.dropImpulseFired = false;
    this.rippleImpulse = 0.0;
    this.isAwake = false;
    this._settleTimer = 0.0;
    this.phaseSeed = side < 0 ? 0.0 : 2.35;

    // Per-vertex spring-damper cloth state for real fabric momentum, hem lag, and billowing folds
    this.pos = new Float32Array(this.count * 3);
    this.vel = new Float32Array(this.count * 3);
    this.target = new Float32Array(this.count * 3);
    this.tmpSmooth = new Float32Array(this.count * 3);
    this._prevFramePos = new Float32Array(this.count * 3);

    this.group = new THREE.Group();
    this.group.name = side < 0 ? 'LiveCurtain_Left' : 'LiveCurtain_Right';

    // 1. Velvet fabric mesh
    this.geometry = this._buildFabricGeometry();
    this.fabricMesh = new THREE.Mesh(this.geometry, fabricMat);
    this.fabricMesh.name = side < 0 ? 'LiveCurtain_Left_Fabric' : 'LiveCurtain_Right_Fabric';
    this.fabricMesh.castShadow = true;
    this.fabricMesh.receiveShadow = true;
    this.group.add(this.fabricMesh);

    // 2. Nine brushed-silver curtain rings that slide physically along the curtain rod
    this.rings = [];
    this.ringCount = 9;
    const ringGeo = new THREE.TorusGeometry(0.022, 0.0038, 10, 20);
    ringGeo.rotateY(Math.PI * 0.5);
    for (let k = 0; k < this.ringCount; k++) {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.castShadow = false;
      ring.receiveShadow = true;
      ring.position.set(this.xOuter, this.yRod, this.zRod);
      this.rings.push(ring);
      this.group.add(ring);
    }

    // 3. Sculpted antique-brass metal tieback wall hook / rosette cleat mounted flush on the wall
    //    right beside the outer edge of the curtain (between the chair rail and upper picture molding!)
    this.hookWallPos = new THREE.Vector3(this.side * 1.565, 0.948, -2.200);
    // Exact curved J-hook saddle cradle where BOTH rope ends anchor/hook behind the finial knob!
    this.hookPos = new THREE.Vector3(this.side * 1.565, 0.944, -2.142);
    this.hookGroup = this._buildMetalTiebackHook();
    this.group.add(this.hookGroup);

    // 4. Live animated braided gold tieback rope anchored permanently to the metal wall hook
    //    (smooth circular 24-gon cross-section + 96-seg rounded oval path — NEVER passes through the curtain!)
    this.tieSegs = 96;
    this.tieRadSegs = 24;
    this.tieRadius = 0.0082;
    this.tieGeo = this._buildTiebackTubeGeometry();
    this.tieMesh = new THREE.Mesh(this.tieGeo, tieMat);
    this.tieMesh.name = side < 0 ? 'LiveCurtain_Left_Tieback' : 'LiveCurtain_Right_Tieback';
    this.tieMesh.castShadow = true;
    this.tieMesh.receiveShadow = true;
    this.group.add(this.tieMesh);

    // 5. Sculpted side tie knot + twin braided gold tassels sitting cleanly in front of the outer side tie point!
    this.knotGroup = this._buildSideKnotAndTassels(tieMat);
    this.group.add(this.knotGroup);

    // Initialize directly into settled open/tied-back pose
    this._computeTargetPose(0.0);
    this.pos.set(this.target);
    this._syncFabricGeometry();
    this._syncRings();
    this._syncTiebackCord(0.0);

    parent.add(this.group);
  }

  /** Sculpted antique-brass classical rosette backplate + curved J-hook arm + turned finial ball mounted on the wall! */
  _buildMetalTiebackHook() {
    const grp = new THREE.Group();
    grp.name = this.side < 0 ? 'LiveCurtain_Left_WallHook' : 'LiveCurtain_Right_WallHook';
    grp.position.copy(this.hookWallPos);

    const brassMat = new THREE.MeshStandardMaterial({
      name: 'CurtainTiebackBrass',
      color: new THREE.Color(0xdcb458),
      metalness: 0.90,
      roughness: 0.24,
    });

    // 1. Stepped classical circular wall rosette backplate flush against Z = -2.200
    const platePts = [
      new THREE.Vector2(0.001, 0.000),
      new THREE.Vector2(0.026, 0.000),
      new THREE.Vector2(0.026, 0.004),
      new THREE.Vector2(0.021, 0.006),
      new THREE.Vector2(0.019, 0.009),
      new THREE.Vector2(0.012, 0.011),
      new THREE.Vector2(0.008, 0.014),
      new THREE.Vector2(0.001, 0.014),
    ];
    const plateGeo = new THREE.LatheGeometry(platePts, 24);
    plateGeo.rotateX(Math.PI * 0.5); // axis along +Z into the room
    const plate = new THREE.Mesh(plateGeo, brassMat);
    plate.castShadow = false;
    plate.receiveShadow = true;
    grp.add(plate);

    // 2. Graceful curved J-hook holdback arm projecting forward into the room with a saddle cradle for the rope!
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.000, 0.010),
      new THREE.Vector3(0, -0.008, 0.036),
      new THREE.Vector3(0, -0.012, 0.058), // saddle cradle at Z = -2.142 where braided cord rests!
      new THREE.Vector3(0, -0.002, 0.080),
      new THREE.Vector3(0, 0.013, 0.094),  // upturned front tip holding rope securely on the hook!
    ]);
    const armGeo = new THREE.TubeGeometry(armCurve, 20, 0.0052, 10, false);
    const arm = new THREE.Mesh(armGeo, brassMat);
    arm.castShadow = false;
    arm.receiveShadow = true;
    grp.add(arm);

    // 3. Turned collar ring & brass finial ball on the front hook tip
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.0072, 0.0022, 8, 16), brassMat);
    collar.position.set(0, 0.011, 0.091);
    collar.rotation.x = Math.PI * 0.25;
    collar.castShadow = false;
    grp.add(collar);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.0108, 16, 12), brassMat);
    finial.position.set(0, 0.016, 0.098);
    finial.castShadow = false;
    grp.add(finial);

    return grp;
  }

  _buildSideKnotAndTassels(tieMat) {
    const grp = new THREE.Group();
    grp.name = this.side < 0 ? 'LiveCurtain_Left_TieKnot' : 'LiveCurtain_Right_TieKnot';

    // Neat braided central tie knot sitting cleanly in front of the outer tie point
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 20, 16), tieMat);
    knot.scale.set(1.15, 0.92, 0.95);
    knot.castShadow = false;
    grp.add(knot);

    // Small collar ring wrapping the knot
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0042, 14, 24), tieMat);
    collar.rotation.y = Math.PI * 0.5;
    collar.castShadow = false;
    grp.add(collar);

    // Twin drooping braided tassels hanging naturally downward from the side knot
    this.tassels = [];
    for (const [tx, len, flare] of [
      [-0.009, 0.085, -0.10],
      [0.010, 0.102, 0.11],
    ]) {
      const tPivot = new THREE.Group();
      tPivot.position.set(tx, -0.008, 0.004);
      tPivot.rotation.z = flare;

      // Short braided drop cord
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0034, len * 0.48, 16), tieMat);
      cord.position.y = -len * 0.24;
      cord.castShadow = false;
      tPivot.add(cord);

      // Decorative tassel bead
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 16, 12), tieMat);
      bead.position.y = -len * 0.50;
      bead.castShadow = false;
      tPivot.add(bead);

      // Flared fringed tassel skirt
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0135, len * 0.46, 20), tieMat);
      skirt.position.y = -len * 0.76;
      skirt.castShadow = false;
      tPivot.add(skirt);

      grp.add(tPivot);
      this.tassels.push({ pivot: tPivot, baseFlare: flare });
    }
    return grp;
  }

  _buildFabricGeometry() {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(this.count * 3);
    const uvs = new Float32Array(this.count * 2);
    const uRep = 2.8;
    const vRep = 8.2;

    for (let j = 0; j < this.rows; j++) {
      const vt = j / this.ny;
      for (let i = 0; i < this.cols; i++) {
        const ut = i / this.nx;
        const idx = j * this.cols + i;
        uvs[idx * 2] = ut * uRep;
        uvs[idx * 2 + 1] = vt * vRep;
      }
    }

    const indices = [];
    for (let j = 0; j < this.ny; j++) {
      for (let i = 0; i < this.nx; i++) {
        const a = j * this.cols + i;
        const b = a + 1;
        const c = a + this.cols;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  _buildTiebackTubeGeometry() {
    const segs = this.tieSegs;
    const rSegs = this.tieRadSegs;
    const vertCount = (segs + 1) * (rSegs + 1);
    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    for (let i = 0; i <= segs; i++) {
      const u = (i / segs) * 18.0;
      for (let j = 0; j <= rSegs; j++) {
        const idx = i * (rSegs + 1) + j;
        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = (j / rSegs) * 2.0;
      }
    }
    const indices = [];
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < rSegs; j++) {
        const a = i * (rSegs + 1) + j;
        const b = (i + 1) * (rSegs + 1) + j;
        const c = (i + 1) * (rSegs + 1) + (j + 1);
        const d = i * (rSegs + 1) + (j + 1);
        // Outward-facing CCW winding matching exact radial outward normals (norm*cos + binorm*sin)
        indices.push(a, d, b, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  /** Toggle between tied-back (open) and closed across window. */
  toggle() {
    this.isClosed = !this.isClosed;
    this.isAwake = true;
    this._settleTimer = 0.0;
    this.tieVel = 0.0; // always accelerate smoothly from rest!
    this.rippleImpulse = 1.0;
    const dirX = this.isClosed ? -this.side : this.side;
    for (let j = 0; j < this.rows; j++) {
      const vt = j / this.ny;
      const midWeight = Math.sin(vt * Math.PI);
      const lowWeight = 1.0 - vt;
      for (let i = 0; i < this.cols; i++) {
        const idx3 = (j * this.cols + i) * 3;
        this.vel[idx3] += dirX * (0.20 * midWeight + 0.08 * lowWeight);
        this.vel[idx3 + 2] += (this.isClosed ? 0.30 : -0.16) * midWeight;
      }
    }
    return this.isClosed;
  }

  setClosed(closed, instant = false) {
    this.isClosed = Boolean(closed);
    if (instant) {
      this.isAwake = false;
      this._settleTimer = 0.0;
      this.drawBlend = this.isClosed ? 1.0 : 0.0;
      this.tieBlend = this.isClosed ? 0.0 : 1.0;
      this.tieVel = 0.0;
      this.hangDrop = this.isClosed ? 1.0 : 0.0;
      this.hangDropVel = 0.0;
      this.hangSwing = 0.0;
      this.hangSwingVel = 0.0;
      this.dropImpulseFired = this.isClosed;
      this.prevDrawBlend = this.drawBlend;
      this.prevTieBlend = this.tieBlend;
      this.vel.fill(0);
      this._computeTargetPose(0.0);
      this.pos.set(this.target);
      this._syncFabricGeometry();
      this._syncRings();
      this._syncTiebackCord(0.0);
    } else {
      this.isAwake = true;
      this._settleTimer = 0.0;
    }
  }

  /**
   * Compute physically-grounded target fabric surface for current (drawBlend, tieBlend).
   * ut = 0 is the OUTER fixed edge (near finial), ut = 1 is the INNER leading edge (moves to center).
   */
  _computeTargetPose(elapsed) {
    const draw = smoothstep(0.0, 1.0, this.drawBlend);
    // Waist cinch engages/releases strictly as the front strand of the rope wraps/unwraps (tieBlend in [0.56..1.0])!
    const tie = smoothstep(0.56, 1.0, this.tieBlend);
    const s = this.side;

    const xOuter = this.xOuter;
    const xInnerHeader = this.xInnerOpen + (this.xInnerClosed - this.xInnerOpen) * draw;
    const headerSpan = Math.abs(xInnerHeader - xOuter); // 0.46 m open -> 1.50 m closed

    // Deep pleats when gathered, softer wider folds when drawn across window
    const pleatDepthBase = 0.048 * (1.0 - 0.54 * draw);
    const swaySpeed = (this.drawBlend - this.prevDrawBlend) * 28.0;

    for (let j = 0; j < this.rows; j++) {
      const vt = j / this.ny; // 0 = floor hem, 1 = top rod header
      const invVt = 1.0 - vt;

      // Tight side-gathered hourglass waist centered at tieVt!
      const dyTie = (vt - this.tieVt) / 0.175;
      const cinchEnv = Math.exp(-dyTie * dyTie) * tie;
      // Soft blouson fullness right ABOVE the tieback where gathered velvet puffs slightly over the rope!
      const blousonEnv = Math.exp(-Math.pow((vt - (this.tieVt + 0.095)) / 0.095, 2)) * tie;
      // Graceful curved swag above tieback
      const upperSwag = vt > this.tieVt
        ? Math.sin(((vt - this.tieVt) / (1.0 - this.tieVt)) * Math.PI) * tie
        : 0.0;
      // Floor-kissing fullness at bottom hem
      const floorFlare = 0.11 * Math.exp(-Math.pow(vt / 0.16, 2)) * (0.40 + 0.60 * tie);
      const topPinch = Math.exp(-Math.pow(invVt / 0.08, 2));

      // Strong waist gather toward outer side: compresses width by 56% right at the tieback!
      const localSpan = headerSpan * (1.0 - 0.56 * cinchEnv + floorFlare - 0.04 * topPinch * (1.0 - draw));

      // Outer edge hugs the outer side tieback anchor cleanly
      const xStart = xOuter - s * 0.008 * (1.0 - cinchEnv);
      const inwardDir = -s;
      const baseY = this.yBot + vt * this.height;

      for (let i = 0; i < this.cols; i++) {
        const ut = i / this.nx; // 0 = outer edge, 1 = inner leading edge
        const idx3 = (j * this.cols + i) * 3;

        // Multi-harmonic organic drapery pleats
        const wavePhase = ut * Math.PI * 13.0;
        const primary = Math.sin(wavePhase + 0.20 * Math.sin(vt * Math.PI * 2.0));
        const secondary = 0.25 * Math.sin(ut * Math.PI * 25.0 - vt * 2.4 + s * 0.8);
        const micro = 0.06 * Math.cos(ut * Math.PI * 37.0 + vt * 5.0) * (1.0 - 0.65 * topPinch);
        const edgeCurl = 0.011 * (Math.exp(-ut / 0.05) + Math.exp(-(1.0 - ut) / 0.05));

        // Squeeze pleats THINNER right under the tieback rope, with lush blouson puffiness just above it!
        const pleatAmp = pleatDepthBase * (0.72 + 0.30 * invVt) * (1.0 - 0.44 * cinchEnv + 0.22 * blousonEnv);
        const pleatZ = pleatAmp * (primary + secondary + micro) + edgeCurl;

        // Round the gathered bundle into a realistic soft cylinder cross-section at the waist!
        const bundleArchZ = 0.024 * Math.sin(ut * Math.PI) * cinchEnv + 0.018 * blousonEnv * Math.sin(ut * Math.PI);

        // Accordion horizontal gather
        const xGather = inwardDir * 0.007 * Math.cos(wavePhase) * (0.35 + 0.65 * (1.0 - draw)) * (1.0 - 0.35 * cinchEnv);

        // Subtle live air-draft breathing along lower hem while actively animating (zero when settled so curtains can sleep cleanly!)
        const breeze = this.rippleImpulse > 0.001
          ? Math.sin(elapsed * 1.15 + this.phaseSeed + ut * 4.2 + vt * 1.8) * 0.004 * invVt * this.rippleImpulse
          : 0.0;
        const motionBillow = Math.abs(swaySpeed) * 0.042 * Math.sin(vt * Math.PI) * (0.4 + 0.6 * ut);

        const tx = xStart + inwardDir * (ut * localSpan) + xGather;
        // Upper swag droops naturally into the side tie cradle
        const swagDrop = -0.052 * upperSwag * ut * ut;
        const ty = baseY + swagDrop;
        // Pull cinched waist gently back toward wall tie hook so fabric tucks cleanly into the side tie!
        const tz = this.zBase + pleatZ + bundleArchZ - 0.024 * cinchEnv + 0.012 * floorFlare + breeze + motionBillow;

        this.target[idx3] = tx;
        this.target[idx3 + 1] = ty;
        this.target[idx3 + 2] = Math.max(-2.160, tz);
      }
    }
  }

  _syncFabricGeometry() {
    const posAttr = this.geometry.attributes.position;
    posAttr.array.set(this.pos);
    posAttr.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  _syncRings() {
    const draw = smoothstep(0.0, 1.0, this.drawBlend);
    const xOuter = this.xOuter;
    const xInner = this.xInnerOpen + (this.xInnerClosed - this.xInnerOpen) * draw;
    for (let k = 0; k < this.ringCount; k++) {
      const f = k / (this.ringCount - 1);
      const rx = xOuter + (xInner - xOuter) * (0.04 + 0.92 * f);
      this.rings[k].position.set(rx, this.yRod, this.zRod);
    }
  }

  /**
   * Enforce strict 3D outside clearance between every rope centerline point and the live
   * deformed velvet curtain fabric mesh across ALL states (tied tight, untying, untied hanging, re-tying).
   */
  _enforceCurtainClearance(pts, wrapFrac, s, r) {
    const segs = pts.length - 1;
    const minClearFront = r + 0.007;
    const minClearBack = r + 0.009;
    const minClearSide = r + 0.0065;
    const yBand = 0.095; // wider than vertical row spacing (~0.076 m) so every adjacent cloth triangle is covered
    const xWindow = 0.062;

    for (let k = 0; k <= segs; k++) {
      const p = pts[k];
      let bandInnerOut = Infinity;
      let bandOuterOut = -Infinity;
      let localMaxFrontZ = -Infinity;
      let localMinBackZ = Infinity;
      let bandMaxFrontZ = -Infinity;
      let bandMinBackZ = Infinity;

      for (let j = 0; j < this.rows; j++) {
        const rowBase = j * this.cols * 3;
        const rowY0 = this.pos[rowBase + 1];
        const rowY1 = this.pos[rowBase + this.nx * 3 + 1];
        const minRowY = Math.min(rowY0, rowY1) - 0.06;
        const maxRowY = Math.max(rowY0, rowY1) + 0.06;
        if (p.y < minRowY - yBand || p.y > maxRowY + yBand) continue;

        for (let i = 0; i < this.cols; i++) {
          const k3 = (j * this.cols + i) * 3;
          const vy = this.pos[k3 + 1];
          if (Math.abs(vy - p.y) > yBand) continue;
          const vx = this.pos[k3];
          const vz = this.pos[k3 + 2];
          const vo = vx * s;
          if (vo < bandInnerOut) bandInnerOut = vo;
          if (vo > bandOuterOut) bandOuterOut = vo;
          if (vz > bandMaxFrontZ) bandMaxFrontZ = vz;
          if (vz < bandMinBackZ) bandMinBackZ = vz;
          if (Math.abs(vx - p.x) <= xWindow) {
            if (vz > localMaxFrontZ) localMaxFrontZ = vz;
            if (vz < localMinBackZ) localMinBackZ = vz;
          }
        }
      }

      if (!Number.isFinite(bandInnerOut)) continue;
      if (!Number.isFinite(localMaxFrontZ)) localMaxFrontZ = bandMaxFrontZ;
      if (!Number.isFinite(localMinBackZ)) localMinBackZ = bandMinBackZ;

      const pOut = p.x * s;

      if (wrapFrac <= 0.001) {
        // Untied hanging loop: strictly outside the outer curtain edge at all times (even mid-swing!)
        const minOuter = bandOuterOut + minClearSide;
        if (pOut < minOuter) {
          p.x = s * minOuter;
        }
        continue;
      }

      const u = (k / segs) * wrapFrac;
      const phi = u * Math.PI * 2.0;

      // Outer hook clearance zone (near phi = 0 or phi = 2*PI)
      const nearHook = phi < 0.36 || phi > Math.PI * 2.0 - 0.36;
      if (nearHook) {
        const minOuter = bandOuterOut + minClearSide;
        if (p.z > localMinBackZ - minClearBack && p.z < localMaxFrontZ + minClearFront && pOut < minOuter) {
          p.x = s * minOuter;
        }
        continue;
      }

      // Inner rounded turnaround zone (near phi = PI)
      if (Math.abs(phi - Math.PI) < 0.34) {
        if (p.z > localMinBackZ - minClearBack && p.z < localMaxFrontZ + minClearFront) {
          const maxInner = bandInnerOut - minClearSide;
          if (pOut > maxInner) {
            p.x = s * maxInner;
          }
        }
        continue;
      }

      // Main front / back wrapping arcs across the curtain width
      if (pOut >= bandInnerOut - minClearSide && pOut <= bandOuterOut + minClearSide) {
        if (phi > Math.PI) {
          const reqFrontZ = localMaxFrontZ + minClearFront;
          if (p.z < reqFrontZ) p.z = reqFrontZ;
        } else {
          const reqBackZ = localMinBackZ - minClearBack;
          if (p.z > reqBackZ) p.z = reqBackZ;
        }
      }
    }
  }

  /**
   * Build the braided gold tieback rope + moving side knot & tassels using a smooth,
   * round oval/teardrop wrap curve around the gathered velvet waist (no square corners,
   * 24-segment circular cross-section with exact analytical radial normals, and strict
   * 3D per-point non-intersection enforcement across every tight, untying, and untied frame).
   */
  _syncTiebackCord(elapsed) {
    const wrapFrac = Math.max(0.0, Math.min(1.0, this.tieBlend));
    const s = this.side;
    const jTie = Math.round(this.tieVt * this.ny);

    // Measure live curtain envelope across the full waist band [jTie - 2, jTie + 2]
    const jMinBand = Math.max(0, jTie - 2);
    const jMaxBand = Math.min(this.ny, jTie + 2);

    let outerOut = -Infinity;
    let innerOutBand = Infinity;
    let maxFrontZ = -Infinity;
    let minBackZ = Infinity;
    const innerOutExact = this.pos[(jTie * this.cols + this.nx) * 3] * s;
    const innerEdgeZ = this.pos[(jTie * this.cols + this.nx) * 3 + 2];

    for (let i = 0; i < this.cols; i++) {
      for (let j = jMinBand; j <= jMaxBand; j++) {
        const k3 = (j * this.cols + i) * 3;
        const z = this.pos[k3 + 2];
        const o = this.pos[k3] * s;
        if (z > maxFrontZ) maxFrontZ = z;
        if (z < minBackZ) minBackZ = z;
        if (o > outerOut) outerOut = o;
        if (o < innerOutBand) innerOutBand = o;
      }
    }

    const r = this.tieRadius;
    const hookOut = Math.max(Math.abs(this.hookPos.x), outerOut + r + 0.022);
    const tiedTightness = smoothstep(0.72, 1.0, wrapFrac);
    const innerOut = innerOutBand + (innerOutExact - innerOutBand) * tiedTightness;
    const swingFactor = Math.exp(-Math.pow((wrapFrac - 0.50) / 0.16, 2));

    const clearInnerOut = innerOut - r - (0.004 + 0.012 * swingFactor);
    const behindZ = Math.min(this.hookPos.z, minBackZ - r - 0.013);
    const frontPeakZ = maxFrontZ + r + 0.008;

    // Natural gravity sag when the front cord loosens off the brass hook
    const looseSag = (1.0 - smoothstep(0.88, 1.0, wrapFrac)) * smoothstep(0.10, 0.45, wrapFrac);

    // Single C-infinity smooth elliptical/teardrop loop around the curtain (phi in [0, 2*PI]):
    //  - phi = 0 / 2*PI: anchored cleanly in the curved brass wall hook saddle
    //  - phi in (0, PI): smooth rounded arch curving behind the velvet pleats
    //  - phi = PI: hugs smoothly around the rounded open inner edge (zero square bracket!)
    //  - phi in (PI, 2*PI): graceful rounded elliptical arch across the front folds with soft U-catenary dip
    const cxOut = 0.5 * (clearInnerOut + hookOut);
    const rxOut = 0.5 * (hookOut - clearInnerOut);
    const czMid = 0.5 * (behindZ + frontPeakZ);
    const rzHalf = 0.5 * (frontPeakZ - behindZ);
    // Keep inner edge turn nestled smoothly at the actual curtain inner edge depth
    const innerMidZ = Math.min(czMid, innerEdgeZ + 0.004);

    const sampleWrapPath = (u) => {
      const phi = u * Math.PI * 2.0;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      // True rounded elliptical X-Z cross-section around the cylindrical gathered velvet bundle
      const out = cxOut + rxOut * cosP;
      const innerPull = Math.exp(-Math.pow((phi - Math.PI) / 0.55, 2));
      const localCz = czMid + (innerMidZ - czMid) * innerPull;
      let z = localCz - rzHalf * sinP;

      // Smoothly bring both rope ends (phi near 0 and 2*PI) right into the brass J-hook saddle!
      const dHook = Math.min(phi, Math.PI * 2.0 - phi);
      const hookPull = Math.exp(-Math.pow(dHook / 0.52, 2));
      const endZTarget = u > 0.5 ? this.hookPos.z + 0.006 : this.hookPos.z;
      z = z + (endZTarget - z) * hookPull;

      // Graceful rounded catenary U-cradle in elevation (never a stiff horizontal bar!)
      const cradleDip = (0.015 + 0.036 * looseSag) * Math.pow(Math.sin(phi * 0.5), 1.35);
      const frontExtra = phi > Math.PI ? (0.006 + 0.016 * looseSag) * Math.sin(phi - Math.PI) : 0.0;
      const endYTarget = u > 0.5 ? this.hookPos.y + 0.004 : this.hookPos.y;
      const hookHop = u > 0.88 ? 0.010 * Math.sin(((u - 0.88) / 0.12) * Math.PI) * (1.0 - tiedTightness) : 0.0;
      const yBody = this.yTie - cradleDip - frontExtra;
      const y = yBody + (endYTarget - yBody) * hookPull + hookHop;

      return new THREE.Vector3(s * out, y, z);
    };

    // Subtle breeze sway + live damped compound pendulum motion on the hanging loop
    const breezeSway = Math.sin(elapsed * 2.0 + this.phaseSeed) * 0.003 * (1.0 - wrapFrac + 0.25 * this.rippleImpulse);
    const segs = this.tieSegs;
    const pts = [];

    if (wrapFrac <= 0.001) {
      // Physically descending & swinging hanging loop straight from the antique-brass wall hook saddle
      const dropLen = 0.012 + 0.168 * Math.max(0.0, this.hangDrop);
      const sinSw = Math.sin(this.hangSwing);
      const cosSw = Math.cos(this.hangSwing);
      for (let k = 0; k <= segs; k++) {
        const t = k / segs;
        const ang = t * Math.PI * 2.0;
        const down = 0.5 + 0.5 * Math.cos(ang); // 1 at bottom knot -> 0 at metal hook saddle -> 1 at bottom knot
        const spread = Math.sin(ang) * (0.005 + 0.008 * Math.min(1.0, this.hangDrop));
        const localY = -dropLen * down;
        const localX = spread + breezeSway * down;
        const rotX = localX * cosSw - localY * sinSw;
        const rotY = localX * sinSw + localY * cosSw;
        const px = this.hookPos.x + rotX;
        const py = this.hookPos.y + rotY;
        const pz = this.hookPos.z + 0.005 + 0.006 * Math.sin(down * Math.PI);
        pts.push(new THREE.Vector3(px, py, pz));
      }
    } else {
      for (let k = 0; k <= segs; k++) {
        const u = (k / segs) * wrapFrac;
        pts.push(sampleWrapPath(u));
      }
    }

    // Ironclad 3D clearance pass -> 2 gentle curve-smoothing passes -> final exact clearance clamp
    // Guarantees BOTH a silky-round rope path AND zero fabric crossing in every tight/untied frame!
    this._enforceCurtainClearance(pts, wrapFrac, s, r);
    for (let pass = 0; pass < 2; pass++) {
      const copy = pts.map((pt) => pt.clone());
      for (let k = 1; k < segs; k++) {
        pts[k].set(
          0.25 * copy[k - 1].x + 0.50 * copy[k].x + 0.25 * copy[k + 1].x,
          0.25 * copy[k - 1].y + 0.50 * copy[k].y + 0.25 * copy[k + 1].y,
          0.25 * copy[k - 1].z + 0.50 * copy[k].z + 0.25 * copy[k + 1].z
        );
      }
    }
    this._enforceCurtainClearance(pts, wrapFrac, s, r);

    // Place sculpted gold knot & twin tassels smoothly right on the moving free end of the rope (ZERO discontinuity!):
    const endPt = pts[wrapFrac <= 0.001 ? 0 : segs].clone();
    const backWeight = 1.0 - smoothstep(0.36, 0.46, wrapFrac);
    const turnWeight = smoothstep(0.40, 0.48, wrapFrac) * (1.0 - smoothstep(0.52, 0.60, wrapFrac));
    const frontWeight = smoothstep(0.54, 0.64, wrapFrac);
    if (wrapFrac <= 0.001) {
      endPt.z += 0.004;
      const minKnotOut = outerOut + 0.018;
      if (endPt.x * s < minKnotOut) endPt.x = s * minKnotOut;
    } else {
      endPt.z += -0.008 * backWeight + 0.007 * frontWeight;
      endPt.x -= s * (0.008 * turnWeight);
    }
    this.knotGroup.position.copy(endPt);

    // Physical pendulum + inertia sway on the weighted twin tassels (framerate-independent)!
    const tasselSwing =
      breezeSway * 14.0 +
      this.hangSwing * 0.85 -
      this.hangSwingVel * 0.08 +
      this.tieVel * 0.11 * s;
    const dropStreamline = 1.0 - 0.32 * Math.min(1.0, Math.max(0.0, this.hangDropVel));
    for (const t of this.tassels) {
      t.pivot.rotation.z = t.baseFlare * dropStreamline + Math.max(-0.48, Math.min(0.48, tasselSwing));
    }

    // Rebuild perfectly circular tubular cord geometry with true Bishop parallel-transport frames
    // and exact analytical radial unit normals (zero flat facets, zero seam crease, zero frame flips!)
    const posAttr = this.tieGeo.attributes.position;
    const nrmAttr = this.tieGeo.attributes.normal;
    const posArr = posAttr.array;
    const nrmArr = nrmAttr.array;
    const rSegs = this.tieRadSegs;
    const tan = new THREE.Vector3();
    const norm = new THREE.Vector3();
    const binorm = new THREE.Vector3();

    for (let i = 0; i <= segs; i++) {
      const p = pts[i];
      if (i === 0) tan.subVectors(pts[1], pts[0]);
      else if (i === segs) tan.subVectors(pts[segs], pts[segs - 1]);
      else tan.subVectors(pts[i + 1], pts[i - 1]);
      if (tan.lengthSq() < 1e-10) tan.set(0, -1, 0);
      else tan.normalize();

      if (i === 0) {
        const seed = Math.abs(tan.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
        norm.crossVectors(tan, seed).normalize();
      } else {
        // Parallel-transport previous normal onto plane perpendicular to new tangent (smooth twist-free frame!)
        norm.addScaledVector(tan, -norm.dot(tan));
        if (norm.lengthSq() < 1e-10) {
          const seed = Math.abs(tan.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
          norm.crossVectors(tan, seed);
        }
        norm.normalize();
      }
      binorm.crossVectors(tan, norm).normalize();

      for (let j = 0; j <= rSegs; j++) {
        const ang = (j / rSegs) * Math.PI * 2.0;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const nx = norm.x * ca + binorm.x * sa;
        const ny = norm.y * ca + binorm.y * sa;
        const nz = norm.z * ca + binorm.z * sa;
        const vIdx = (i * (rSegs + 1) + j) * 3;
        posArr[vIdx] = p.x + nx * r;
        posArr[vIdx + 1] = p.y + ny * r;
        posArr[vIdx + 2] = p.z + nz * r;
        nrmArr[vIdx] = nx;
        nrmArr[vIdx + 1] = ny;
        nrmArr[vIdx + 2] = nz;
      }
    }
    posAttr.needsUpdate = true;
    nrmAttr.needsUpdate = true;
    this.lastRopePts = pts; // exposed for exact geometric non-intersection verification
  }

  /** Advance real-time curtain ring glide, physical tieback wrap/unwrap, and spring-damper velvet cloth physics! */
  update(dt, elapsed) {
    if (!this.isAwake) return;
    const step = Math.min(Math.max(dt, 0.001), 0.04);
    this.prevDrawBlend = this.drawBlend;
    this.prevTieBlend = this.tieBlend;

    // Strict two-stage physical choreography with realistic gravity drop & cloth-friction pacing:
    //  Closing:
    //    1. Rope unhooks gently from brass hook, drapes under gravity across front & around open inner edge,
    //       and slides smoothly behind the curtain back to the brass hook (~1.4 s — never snaps!)
    //    2. Released knot & braided loop drop naturally under damped gravity from the brass hook (~0.65 s)
    //       with a realistic decaying pendulum swing while the curtain rings glide smoothly closed!
    //  Opening:
    //    1. Curtain rings gather velvet completely back to the side FIRST (drawBlend === 0 & cloth gathered)
    //    2. Hanging braided cord lifts gently up to the brass hook (~0.35 s)
    //    3. Rope feeds smoothly behind, swings around open inner edge, wraps & cinches the front waist,
    //       and hooks neatly onto the brass wall hook (~1.25 s)!
    const jTie = Math.round(this.tieVt * this.ny);
    const liveInnerX = this.pos[(jTie * this.cols + this.nx) * 3];
    const clothGathered = Math.abs(liveInnerX - this.xInnerOpen) < 0.10;

    if (this.isClosed) {
      if (this.tieBlend > 0.001) {
        // Smooth physical unwrap accelerating from rest (tieVel = 0) with realistic velvet-on-braid friction!
        // Gentle slip off brass finial -> unhurried weighted glide around pleats (~1.85 s)
        const pullForce = this.tieBlend > 0.85 ? -1.15 : -1.95;
        const clothDrag = 3.25 * this.tieVel;
        this.tieVel += (pullForce - clothDrag) * step;
        this.tieBlend = Math.max(0.0, this.tieBlend + this.tieVel * step);
        this.hangDrop = 0.0;
        this.hangDropVel = 0.0;
        this.dropImpulseFired = false;
      } else {
        this.tieBlend = 0.0;
        this.tieVel = 0.0;
        // Release impulse: continuous zero-jump angle start (hangSwing = 0) with gentle release momentum!
        if (!this.dropImpulseFired) {
          this.dropImpulseFired = true;
          this.hangDrop = 0.0;
          this.hangDropVel = 0.0;
          this.hangSwing = 0.0;
          this.hangSwingVel = this.side * 0.70;
        }
        // Physically accurate heavy braided cord descent over the curved brass wall hook:
        //  - Gravity moderated by capstan hook friction & braided-cord flexural/air drag (~1.30 s smooth drop)
        //  - Continuous progressive tension take-up as the cord nears full 18 cm length (zero hard bungee cliff!)
        //  - Soft ~2.5% weighted-tassel cushion settle with zero micro-jitter
        const ropeSub = 4;
        const rh = step / ropeSub;
        for (let k = 0; k < ropeSub; k++) {
          const gEff = 2.55;
          const drag = 1.55 * this.hangDropVel + 0.55 * this.hangDropVel * Math.abs(this.hangDropVel);
          const tensionBlend = smoothstep(0.78, 1.0, this.hangDrop);
          const gravityTerm = (gEff - drag) * (1.0 - tensionBlend);
          const tautRestore = (-32.0 * (this.hangDrop - 1.0) - 9.2 * this.hangDropVel) * tensionBlend;
          const ay = gravityTerm + tautRestore;
          this.hangDropVel += ay * rh;
          this.hangDrop = Math.max(0.0, this.hangDrop + this.hangDropVel * rh);
        }
        // Begin gliding the curtain rings closed once the rope is smoothly more than halfway down its descent!
        if (this.hangDrop > 0.55) {
          this.drawBlend = Math.min(1.0, this.drawBlend + step * 0.85);
        }
      }
    } else {
      this.dropImpulseFired = false;
      this.drawBlend = Math.max(0.0, this.drawBlend - step * 0.88);
      if (this.drawBlend <= 0.001 && clothGathered) {
        if (this.hangDrop > 0.01) {
          // Smoothly lift the heavy braided cord & knot up to the brass hook before feeding behind the curtain
          this.hangDropVel = Math.max(-1.45, this.hangDropVel - 4.2 * step);
          this.hangDrop = Math.max(0.0, this.hangDrop + this.hangDropVel * step);
        } else {
          this.hangDrop = 0.0;
          this.hangDropVel = 0.0;
          // Smooth accelerated re-wrap around the curtain back onto the brass wall hook (~1.45 s)
          const pushForce = this.tieBlend > 0.86 ? 1.35 : 2.25;
          const clothDrag = 3.15 * this.tieVel;
          this.tieVel += (pushForce - clothDrag) * step;
          this.tieBlend = Math.min(1.0, this.tieBlend + this.tieVel * step);
        }
      }
    }

    // Stately compound pendulum for the heavy braided cord & weighted twin tassels: θ'' = -(g/L_eff)*sin(θ) - c*θ'
    if (this.tieBlend <= 0.001) {
      const effLenFactor = 0.45 + 0.55 * Math.min(1.0, Math.max(0.1, this.hangDrop));
      const pendAccel = -(10.8 / effLenFactor) * Math.sin(this.hangSwing) - 1.55 * this.hangSwingVel;
      this.hangSwingVel += pendAccel * step;
      this.hangSwing = Math.max(-0.22, Math.min(0.22, this.hangSwing + this.hangSwingVel * step));
    } else {
      this.hangSwing *= Math.exp(-step * 8.0);
      this.hangSwingVel *= Math.exp(-step * 8.0);
    }

    this.rippleImpulse = Math.max(0.0, this.rippleImpulse - step * 0.7);

    // 1. Update desired target draped surface
    this._computeTargetPose(elapsed);

    // 2. Integrate per-vertex spring-damper cloth dynamics & measure actual post-smoothing frame displacement
    this._prevFramePos.set(this.pos);
    const subSteps = 2;
    const h = step / subSteps;
    for (let s = 0; s < subSteps; s++) {
      for (let j = 0; j < this.rows; j++) {
        const vt = j / this.ny;
        if (j === this.rows - 1) {
          for (let i = 0; i < this.cols; i++) {
            const k3 = (j * this.cols + i) * 3;
            this.pos[k3] = this.target[k3];
            this.pos[k3 + 1] = this.target[k3 + 1];
            this.pos[k3 + 2] = this.target[k3 + 2];
            this.vel[k3] = this.vel[k3 + 1] = this.vel[k3 + 2] = 0.0;
          }
          continue;
        }

        const kSpring = 24.0 + 96.0 * vt * vt;
        const damping = 5.6 + 4.8 * vt;

        for (let i = 0; i < this.cols; i++) {
          const k3 = (j * this.cols + i) * 3;
          const dx = this.target[k3] - this.pos[k3];
          const dy = this.target[k3 + 1] - this.pos[k3 + 1];
          const dz = this.target[k3 + 2] - this.pos[k3 + 2];

          const vx = this.vel[k3] + (dx * kSpring - this.vel[k3] * damping) * h;
          const vy = this.vel[k3 + 1] + (dy * kSpring - this.vel[k3 + 1] * damping) * h;
          let vz = this.vel[k3 + 2] + (dz * kSpring - this.vel[k3 + 2] * damping) * h;

          if (this.rippleImpulse > 0.01) {
            const ut = i / this.nx;
            const wave = Math.sin(elapsed * 9.5 - vt * 8.0 + ut * 6.0) * 0.42 * this.rippleImpulse * (1.0 - vt);
            vz += wave * h;
          }

          this.vel[k3] = vx;
          this.vel[k3 + 1] = vy;
          this.vel[k3 + 2] = vz;

          this.pos[k3] += vx * h;
          this.pos[k3 + 1] += vy * h;
          this.pos[k3 + 2] = Math.max(-2.166, this.pos[k3 + 2] + vz * h);
        }
      }

      // Vertical neighbor coupling so folds flow smoothly downward
      this.tmpSmooth.set(this.pos);
      for (let j = 1; j < this.rows - 1; j++) {
        for (let i = 0; i < this.cols; i++) {
          const k3 = (j * this.cols + i) * 3;
          const up3 = ((j + 1) * this.cols + i) * 3;
          const dn3 = ((j - 1) * this.cols + i) * 3;
          this.pos[k3] = this.tmpSmooth[k3] * 0.84 + (this.tmpSmooth[up3] + this.tmpSmooth[dn3]) * 0.08;
          this.pos[k3 + 2] = this.tmpSmooth[k3 + 2] * 0.86 + (this.tmpSmooth[up3 + 2] + this.tmpSmooth[dn3 + 2]) * 0.07;
        }
      }
    }

    let maxPosDelta = 0.0;
    for (let k = 0; k < this.pos.length; k++) {
      const d = Math.abs(this.pos[k] - this._prevFramePos[k]);
      if (d > maxPosDelta) maxPosDelta = d;
    }

    this._syncFabricGeometry();
    this._syncRings();
    this._syncTiebackCord(elapsed);

    // Sleep cleanly once curtains & braided tieback rope have physically settled (zero idle CPU/GPU buffer uploads!)
    const stateSettled = this.isClosed
      ? (this.tieBlend <= 0.001 && this.drawBlend >= 0.999 && Math.abs(this.hangDrop - 1.0) < 0.004 &&
         Math.abs(this.hangDropVel) < 0.006 && Math.abs(this.hangSwing) < 0.003 && Math.abs(this.hangSwingVel) < 0.006)
      : (this.drawBlend <= 0.001 && this.hangDrop <= 0.001 && this.tieBlend >= 0.999 &&
         Math.abs(this.tieVel) < 0.006 && Math.abs(this.hangSwing) < 0.003);
    if (stateSettled && this.rippleImpulse <= 0.001 && maxPosDelta < 0.00015) {
      this._settleTimer += step;
      if (this._settleTimer >= 0.25) {
        this.vel.fill(0);
        this.isAwake = false;
        this._settleTimer = 0.0;
      }
    } else {
      this._settleTimer = 0.0;
    }
  }

  /** Whether curtain cloth or tieback rope is currently animating. */
  isMoving() {
    return this.isAwake;
  }

  /** Closure factor in [0..1] (0 = open/tied back, 1 = fully drawn across window). */
  getClosureFactor() {
    return smoothstep(0.0, 1.0, this.drawBlend);
  }
}
