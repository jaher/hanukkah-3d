/**
 * Photographic Real-DepthTexture Shallow Depth-of-Field Renderer (Three.js)
 *
 * Clean, zero-feedback-loop 2-step HDR pipeline:
 *  1. Renders the 3D scene into a dedicated HalfFloat WebGLRenderTarget with a hardware DepthTexture
 *     (depthWrite:false meshes like window glass, candle flames, and invisible hit targets never pollute depth).
 *  2. Composites directly to the screen with a 10-tap golden-angle Vogel-disk optical bokeh,
 *     depth-aware bilateral foreground edge protection, warm bokeh highlight bloom, and exact
 *     Three.js ACESFilmic tone mapping + sRGB output encoding.
 */

import * as THREE from 'three';

const DOF_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const DOF_FRAGMENT_SHADER = /* glsl */ `
  #include <packing>

  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform vec2 uResolution;
  uniform float uNear;
  uniform float uFar;
  uniform float uFocusDist;
  uniform float uAperture;
  uniform float uMaxBlur;
  uniform float uEnabled;

  varying vec2 vUv;

  float readLinearDepth(vec2 uv) {
    float fragCoordZ = texture2D(tDepth, uv).x;
    float viewZ = perspectiveDepthToViewZ(fragCoordZ, uNear, uFar);
    return -viewZ;
  }

  float computeSignedCoC(float linearDepth) {
    float d = max(linearDepth, uNear + 0.01);
    float coc = ((d - uFocusDist) / (d * max(uFocusDist, 0.25))) * uAperture;
    return clamp(coc, -uMaxBlur, uMaxBlur);
  }

  void main() {
    vec4 centerCol = texture2D(tDiffuse, vUv);
    if (uEnabled < 0.5) {
      gl_FragColor = centerCol;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }

    float centerDepth = readLinearDepth(vUv);
    float centerSignedCoC = computeSignedCoC(centerDepth);
    float centerBlur = abs(centerSignedCoC);

    // Subtle focal dead-zone keeps the hero focal plane razor-sharp!
    float focalDeadzone = 0.00055;
    if (centerBlur < focalDeadzone) {
      gl_FragColor = centerCol;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }

    float effBlur = centerBlur - focalDeadzone;
    vec2 aspectScale = vec2(uResolution.y / uResolution.x, 1.0);

    vec3 acc = centerCol.rgb;
    float wSum = 1.0;

    // 14-tap golden-angle Vogel disk: buttery smooth circular bokeh without tap separation
    const float GOLDEN_ANGLE = 2.39996323;
    for (int i = 1; i <= 14; i++) {
      float fi = float(i);
      float rad = sqrt(fi / 14.0) * effBlur;
      float ang = fi * GOLDEN_ANGLE;
      vec2 offset = vec2(cos(ang), sin(ang)) * rad * aspectScale;
      vec2 suv = clamp(vUv + offset, vec2(0.001), vec2(0.999));

      float sDepth = readLinearDepth(suv);
      float sBlur = abs(computeSignedCoC(sDepth));

      // Depth-aware bilateral weight: prevents sharp foreground edges from leaking onto blurred backgrounds
      float bgWeight = (sDepth >= centerDepth - 0.06) ? 1.0 : smoothstep(0.0, effBlur, sBlur);
      float w = clamp(bgWeight, 0.08, 1.0);

      // Warm optical bokeh specular highlight lift (candle flames & window lights bloom gently when out of focus)
      vec3 sCol = texture2D(tDiffuse, suv).rgb;
      float lum = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
      float bokehHighlight = 1.0 + 0.42 * smoothstep(1.15, 2.8, lum) * smoothstep(0.001, uMaxBlur, effBlur);

      acc += sCol * (w * bokehHighlight);
      wSum += w * bokehHighlight;
    }

    gl_FragColor = vec4(acc / wSum, centerCol.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class OpticalDepthOfFieldPipeline {
  constructor(renderer, scene, camera, { focusDist = 1.85, aperture = 0.0125, maxBlur = 0.0095 } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    const pr = renderer.getPixelRatio();
    const w = Math.max(1, Math.floor(window.innerWidth * pr));
    const h = Math.max(1, Math.floor(window.innerHeight * pr));

    this.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.depthTexture.minFilter = THREE.NearestFilter;
    this.depthTexture.magFilter = THREE.NearestFilter;

    this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      depthTexture: this.depthTexture,
    });

    this.uniforms = {
      tDiffuse: { value: this.sceneRT.texture },
      tDepth: { value: this.depthTexture },
      uResolution: { value: new THREE.Vector2(w, h) },
      uNear: { value: camera.near },
      uFar: { value: camera.far },
      uFocusDist: { value: focusDist },
      uAperture: { value: aperture },
      uMaxBlur: { value: maxBlur },
      uEnabled: { value: 1.0 },
    };

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: DOF_VERTEX_SHADER,
      fragmentShader: DOF_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      toneMapped: true,
    });
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    this.quad = new THREE.Mesh(quadGeo, this.material);
    this.quad.frustumCulled = false;
    this.postScene.add(this.quad);
  }

  setSize(cssWidth, cssHeight) {
    const pr = this.renderer.getPixelRatio();
    const w = Math.max(1, Math.floor(cssWidth * pr));
    const h = Math.max(1, Math.floor(cssHeight * pr));
    this.sceneRT.setSize(w, h);
    this.uniforms.uResolution.value.set(w, h);
    this.uniforms.tDiffuse.value = this.sceneRT.texture;
    this.uniforms.tDepth.value = this.sceneRT.depthTexture;
  }

  setFocusDistance(dist) {
    this.uniforms.uFocusDist.value = dist;
  }

  setEnabled(enabled) {
    this.uniforms.uEnabled.value = enabled ? 1.0 : 0.0;
  }

  render() {
    this.uniforms.uNear.value = this.camera.near;
    this.uniforms.uFar.value = this.camera.far;

    // 1. Render 3D scene into dedicated HDR + DepthTexture target (linear HDR, no tone mapping yet!)
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.render(this.scene, this.camera);

    // 2. Composite bokeh + ACESFilmic tone mapping + sRGB directly to screen (zero feedback loop!)
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }

  dispose() {
    this.sceneRT.dispose();
    this.depthTexture.dispose();
    this.quad.geometry.dispose();
    this.material.dispose();
  }
}
