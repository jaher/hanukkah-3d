/**
 * Gated Asset Loader with real AbortController Cancel & Retry support.
 * Uses fetch(url, { signal }) + GLTFLoader.parse() / ImageBitmap so Cancel immediately
 * aborts in-flight HTTP requests and Retry cleanly restarts from zero.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const DRACO_DECODER_PATH = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/';
const HEAVY_GLB_BYTES = 2 * 1024 * 1024; // ~2 MB+ GLBs (room, jerusalem_sphere, hanukkiah)

function getDracoWorkerLimit() {
  const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 6;
  return Math.min(6, Math.max(5, cores));
}

function yieldMainThread() {
  if (typeof MessageChannel !== 'undefined') {
    return new Promise((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => resolve();
      ch.port2.postMessage(null);
    });
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export class GatedAssetLoader {
  constructor(manifest) {
    this.manifest = manifest;
    this.controller = null;
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
    this.dracoLoader.setWorkerLimit(getDracoWorkerLimit());
    this.dracoLoader.preload();
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
  }

  cancel() {
    if (this.controller) {
      this.controller.abort();
      this.controller = null;
    }
  }

  async loadAll(onProgress, onAssetLoaded) {
    this.cancel();
    this.controller = new AbortController();
    const { signal } = this.controller;

    const total = this.manifest.length;
    let completed = 0;
    const results = {
      models: {},
      textures: {},
      json: {},
    };

    const report = (label) => {
      if (onProgress) {
        onProgress({
          completed,
          total,
          pct: Math.round((completed / total) * 100),
          label,
        });
      }
    };

    report('Starting asset download…');

    // Stagger main-thread GLTFLoader.parse() starts across macrotask turns and prioritize
    // heavy GLBs (sphere, room, hanukkiah) ahead of queued smaller GLBs so the big models do
    // not all hit the main thread at once while still feeding the 6-worker Draco pool immediately.
    let dispatchScheduled = false;
    const heavyQueue = [];
    const regularQueue = [];

    const drainParseQueue = async () => {
      if (dispatchScheduled) return;
      dispatchScheduled = true;
      try {
        while (!signal.aborted && (heavyQueue.length > 0 || regularQueue.length > 0)) {
          const job = heavyQueue.length > 0 ? heavyQueue.shift() : regularQueue.shift();

          // Yield a macrotask turn before each parse start so synchronous GLB JSON/material
          // setup and geometry builds are staggered across turns rather than colliding at once.
          await yieldMainThread();
          if (signal.aborted) {
            job.reject(new DOMException('Loading cancelled by user', 'AbortError'));
            continue;
          }

          this.gltfLoader.parse(job.buffer, '', job.resolve, job.reject);
        }
      } finally {
        dispatchScheduled = false;
        if (!signal.aborted && (heavyQueue.length > 0 || regularQueue.length > 0)) {
          drainParseQueue();
        }
      }
    };

    const onAbort = () => {
      const err = new DOMException('Loading cancelled by user', 'AbortError');
      while (heavyQueue.length > 0) heavyQueue.shift().reject(err);
      while (regularQueue.length > 0) regularQueue.shift().reject(err);
    };
    signal.addEventListener('abort', onAbort, { once: true });

    const parseGLBStaggered = (buffer) =>
      new Promise((resolve, reject) => {
        if (signal.aborted) {
          reject(new DOMException('Loading cancelled by user', 'AbortError'));
          return;
        }
        const isHeavy = buffer.byteLength >= HEAVY_GLB_BYTES;
        const job = { buffer, isHeavy, resolve, reject };
        if (isHeavy) {
          heavyQueue.push(job);
        } else {
          regularQueue.push(job);
        }
        drainParseQueue();
      });

    // Fire all 22 downloads in parallel in original manifest order
    const tasks = this.manifest.map(async (item) => {
      if (signal.aborted) {
        throw new DOMException('Loading cancelled by user', 'AbortError');
      }

      const resp = await fetch(item.url, { signal, cache: 'default' });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} while loading ${item.label} (${item.url})`);
      }

      if (item.type === 'glb') {
        const buffer = await resp.arrayBuffer();
        if (signal.aborted) {
          throw new DOMException('Loading cancelled by user', 'AbortError');
        }
        const gltf = await parseGLBStaggered(buffer);
        results.models[item.key] = gltf;
        if (onAssetLoaded && !signal.aborted) {
          onAssetLoaded(item, gltf);
        }
      } else if (item.type === 'texture') {
        const blob = await resp.blob();
        if (signal.aborted) {
          throw new DOMException('Loading cancelled by user', 'AbortError');
        }
        const bitmap = await createImageBitmap(blob, {
          imageOrientation: item.flipY === false ? 'none' : 'flipY',
        });
        const tex = new THREE.Texture(bitmap);
        tex.flipY = false; // already handled by createImageBitmap
        tex.colorSpace = item.colorSpace || THREE.SRGBColorSpace;
        tex.wrapS = item.wrap || THREE.ClampToEdgeWrapping;
        tex.wrapT = item.wrap || THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        results.textures[item.key] = tex;
        if (onAssetLoaded && !signal.aborted) {
          onAssetLoaded(item, tex);
        }
      } else if (item.type === 'json') {
        const data = await resp.json();
        results.json[item.key] = data;
        if (onAssetLoaded && !signal.aborted) {
          onAssetLoaded(item, data);
        }
      }

      completed += 1;
      report(`Loaded ${item.label}`);
    });

    try {
      await Promise.all(tasks);
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
    this.controller = null;
    return results;
  }
}
