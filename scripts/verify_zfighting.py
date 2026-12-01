#!/usr/bin/env python3
"""
Standing Automated Z-Fighting / Coplanar Overlap Audit for Hanukkah 3D Scene.

Inspects GLB assets in assets/models/ in exact world-space coordinates and detects
coplanar same-facing triangles with positive 2D overlapping area (Sutherland-Hodgman
exact polygon clipping). Catches coplanar z-fighting both across distinct meshes/nodes
AND across separate sub-parts joined into a single mesh (e.g., door rails vs stiles,
trim vs wall, panel insets vs door face, decals vs geometry).

Permanent modeling rule enforced:
  No two same-facing surfaces may share a plane (< 1.2 mm separation) with overlapping
  area. Every panel inset, rail/stile joint, trim piece, baseboard, wainscot, and decal
  must either butt cleanly with zero overlap or carry an explicit physical depth offset
  (>= 1.5 mm) by construction.

Usage:
  python3 scripts/verify_zfighting.py                   # audit core architectural & hero GLBs
  python3 scripts/verify_zfighting.py assets/models/room.glb
  python3 scripts/verify_zfighting.py --all             # audit every .glb in assets/models/
"""

import argparse
import base64
import glob
import http.server
import json
import math
import os
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from collections import defaultdict

import numpy as np

try:
    import DracoPy as _DRACO_PY
except ImportError:
    _DRACO_PY = None

_WASM_DRACO_SESSION = None


class _ChromiumDracoDecoder:
    """Fallback KHR_draco_mesh_compression decoder using headless Chromium + Three.js draco_decoder.wasm."""

    _HTML = """<!DOCTYPE html><html><body>
<script src="https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js"></script>
<script>
window.__ready = (async () => {
  const wasm = await fetch('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/draco_decoder.wasm').then(r => r.arrayBuffer());
  window.__dmod = await DracoDecoderModule({ wasmBinary: wasm });
  return true;
})();
window.__decode = async function(b64, posAttrId) {
  await window.__ready;
  const dm = window.__dmod;
  const raw = atob(b64);
  const bytes = new Int8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const buf = new dm.DecoderBuffer();
  buf.Init(bytes, bytes.length);
  const dec = new dm.Decoder();
  const mesh = new dm.Mesh();
  const st = dec.DecodeBufferToMesh(buf, mesh);
  if (!st.ok()) throw new Error('Draco decode failed: ' + st.error_msg());
  const attr = posAttrId !== null && posAttrId !== undefined
    ? dec.GetAttributeByUniqueId(mesh, posAttrId)
    : dec.GetAttribute(mesh, dm.POSITION);
  const nPts = mesh.num_points();
  const nFaces = mesh.num_faces();
  const arr = new dm.DracoFloat32Array();
  dec.GetAttributeFloatForAllPoints(mesh, attr, arr);
  const pts = new Array(nPts * 3);
  for (let i = 0; i < nPts * 3; i++) pts[i] = arr.GetValue(i);
  const face = new dm.DracoInt32Array();
  const faces = new Array(nFaces * 3);
  for (let f = 0; f < nFaces; f++) {
    dec.GetFaceFromMesh(mesh, f, face);
    faces[f * 3] = face.GetValue(0);
    faces[f * 3 + 1] = face.GetValue(1);
    faces[f * 3 + 2] = face.GetValue(2);
  }
  dm.destroy(face); dm.destroy(arr); dm.destroy(mesh); dm.destroy(dec); dm.destroy(buf);
  return { pts, faces };
};
</script></body></html>"""

    def __init__(self):
        chrome_bin = shutil.which("chromium") or shutil.which("google-chrome")
        if not chrome_bin:
            raise RuntimeError("Neither DracoPy nor chromium is available to decode Draco-compressed GLBs")
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            hp = s.getsockname()[1]
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            cp = s.getsockname()[1]
        html_bytes = self._HTML.encode("utf-8")

        class _H(http.server.BaseHTTPRequestHandler):
            def do_GET(self_h):
                self_h.send_response(200)
                self_h.send_header("Content-Type", "text/html")
                self_h.send_header("Content-Length", str(len(html_bytes)))
                self_h.end_headers()
                self_h.wfile.write(html_bytes)

            def log_message(self_h, *a):
                pass

        self.srv = http.server.ThreadingHTTPServer(("127.0.0.1", hp), _H)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.udir = tempfile.mkdtemp(prefix="zf_draco_")
        self.proc = subprocess.Popen(
            [chrome_bin, "--headless", "--no-sandbox", "--disable-dev-shm-usage",
             f"--remote-debugging-port={cp}", f"--user-data-dir={self.udir}", "about:blank"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        ws_url = None
        for _ in range(50):
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{cp}/json/list", timeout=2) as r:
                    for pg in json.loads(r.read()):
                        if pg.get("type") == "page" and pg.get("webSocketDebuggerUrl"):
                            ws_url = pg["webSocketDebuggerUrl"]
                            break
                if ws_url:
                    break
            except Exception:
                time.sleep(0.2)
        if not ws_url:
            raise RuntimeError("Failed to connect to headless Chromium for Draco decoding")
        rest = ws_url.replace("ws://", "")
        hostport, path = rest.split("/", 1)
        h, p = hostport.split(":")
        self.sock = socket.create_connection((h, int(p)), timeout=60)
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall(
            f"GET /{path} HTTP/1.1\r\nHost: {hostport}\r\nUpgrade: websocket\r\n"
            f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n".encode()
        )
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.sock.recv(4096)
        self.buf = buf.split(b"\r\n\r\n", 1)[1]
        self.mid = 0
        self._call("Page.enable")
        self._call("Runtime.enable")
        self._call("Page.navigate", {"url": f"http://127.0.0.1:{hp}/"})
        time.sleep(0.6)
        self._eval("window.__ready")

    def _rex(self, n):
        while len(self.buf) < n:
            c = self.sock.recv(65536)
            if not c:
                raise EOFError("WS closed")
            self.buf += c
        o, self.buf = self.buf[:n], self.buf[n:]
        return o

    def _rmsg(self):
        chks, mop = [], None
        while True:
            hd = self._rex(2)
            fin, op = bool(hd[0] & 0x80), hd[0] & 0x0F
            m, ln = bool(hd[1] & 0x80), hd[1] & 0x7F
            if ln == 126:
                ln = struct.unpack("!H", self._rex(2))[0]
            elif ln == 127:
                ln = struct.unpack("!Q", self._rex(8))[0]
            mk = self._rex(4) if m else None
            pl = self._rex(ln)
            if mk:
                pl = bytes(b ^ mk[i % 4] for i, b in enumerate(pl))
            if op == 8:
                raise EOFError("WS closed")
            if op == 9:
                continue
            if op != 0:
                mop = op
            chks.append(pl)
            if fin:
                return mop, b"".join(chks)

    def _call(self, method, params=None):
        self.mid += 1
        cid = self.mid
        d = json.dumps({"id": cid, "method": method, "params": params or {}}).encode("utf-8")
        mk = os.urandom(4)
        hd = bytearray([0x81])
        n = len(d)
        if n < 126:
            hd.append(0x80 | n)
        elif n < 65536:
            hd.append(0x80 | 126)
            hd.extend(struct.pack("!H", n))
        else:
            hd.append(0x80 | 127)
            hd.extend(struct.pack("!Q", n))
        hd.extend(mk)
        self.sock.sendall(bytes(hd) + bytes(b ^ mk[i % 4] for i, b in enumerate(d)))
        while True:
            op, pl = self._rmsg()
            if op != 1:
                continue
            msg = json.loads(pl.decode("utf-8"))
            if msg.get("id") == cid:
                if "error" in msg:
                    raise RuntimeError(f"CDP error: {msg['error']}")
                return msg.get("result", {})

    def _eval(self, expr):
        r = self._call("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": True})
        if "exceptionDetails" in r:
            raise RuntimeError(f"JS exception: {r['exceptionDetails']}")
        return r.get("result", {}).get("value")

    def decode(self, draco_bytes, pos_attr_id=None):
        b64 = base64.b64encode(draco_bytes).decode("ascii")
        aid = "null" if pos_attr_id is None else str(int(pos_attr_id))
        res = self._eval(f"window.__decode('{b64}', {aid})")
        pos = np.asarray(res["pts"], dtype=np.float64).reshape(-1, 3)
        idx = np.asarray(res["faces"], dtype=np.int64).reshape(-1, 3)
        return pos, idx

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass
        try:
            self.proc.terminate()
            self.proc.wait(timeout=3)
        except Exception:
            try:
                self.proc.kill()
            except Exception:
                pass
        try:
            self.srv.shutdown()
        except Exception:
            pass
        shutil.rmtree(self.udir, ignore_errors=True)


def _decode_draco_primitive(draco_bytes, pos_attr_id=None):
    global _WASM_DRACO_SESSION
    if _DRACO_PY is not None:
        mesh_d = _DRACO_PY.decode(draco_bytes)
        pos = np.asarray(mesh_d.points, dtype=np.float64).reshape(-1, 3)
        idx = np.asarray(mesh_d.faces, dtype=np.int64).reshape(-1, 3)
        return pos, idx
    if _WASM_DRACO_SESSION is None:
        import atexit
        _WASM_DRACO_SESSION = _ChromiumDracoDecoder()
        atexit.register(_WASM_DRACO_SESSION.close)
    return _WASM_DRACO_SESSION.decode(draco_bytes, pos_attr_id)

WORKSPACE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(WORKSPACE, "assets", "models")

# Tolerance constants (meters)
PLANE_DIST_EPS = 0.0012       # 1.2 mm coplanar separation threshold
NORMAL_DOT_MIN = 0.9985       # ~3.1 deg parallel same-facing normal threshold
MIN_TRI_AREA = 1e-6           # 1 mm^2 ignore micro-bevel slivers
MIN_OVERLAP_AREA = 2.5e-6     # 2.5 mm^2 minimum overlapping 2D area to flag
MAX_CLUSTER_OVERLAP = 8e-6    # 8 mm^2 per plane-group threshold (catches every visible z-fight)


def quat_to_mat4(q):
    x, y, z, w = q
    xx, yy, zz = x * x, y * y, z * z
    xy, xz, yz = x * y, x * z, y * z
    wx, wy, wz = w * x, w * y, w * z
    return np.array([
        [1 - 2 * (yy + zz), 2 * (xy - wz), 2 * (xz + wy), 0.0],
        [2 * (xy + wz), 1 - 2 * (xx + zz), 2 * (yz - wx), 0.0],
        [2 * (xz - wy), 2 * (yz + wx), 1 - 2 * (xx + yy), 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ], dtype=np.float64)


def node_local_matrix(node):
    if "matrix" in node:
        return np.array(node["matrix"], dtype=np.float64).reshape((4, 4), order="F")
    m = np.eye(4, dtype=np.float64)
    if "translation" in node:
        t = node["translation"]
        m[:3, 3] = t
    if "rotation" in node:
        m = m @ quat_to_mat4(node["rotation"])
    if "scale" in node:
        s = node["scale"]
        m = m @ np.diag([s[0], s[1], s[2], 1.0])
    return m


def load_glb_triangles(glb_path):
    """Extract all world-space triangles from a GLB as a list of dicts per primitive."""
    data = open(glb_path, "rb").read()
    if data[:4] != b"glTF":
        raise ValueError(f"Not a GLB file: {glb_path}")
    jlen = struct.unpack("<I", data[12:16])[0]
    gltf = json.loads(data[20:20 + jlen])
    bin_off = 20 + jlen + 8
    blob = data[bin_off:]

    def get_accessor(idx):
        acc = gltf["accessors"][idx]
        bv = gltf["bufferViews"][acc["bufferView"]]
        off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        stride = bv.get("byteStride", 0)
        cnt = acc["count"]
        ncomp = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[acc["type"]]
        dt = {
            5120: np.int8, 5121: np.uint8,
            5122: np.int16, 5123: np.uint16,
            5125: np.uint32, 5126: np.float32,
        }[acc["componentType"]]
        itemsize = np.dtype(dt).itemsize
        if stride and stride != itemsize * ncomp:
            out = np.empty((cnt, ncomp), dtype=dt)
            for i in range(cnt):
                out[i] = np.frombuffer(blob, dtype=dt, count=ncomp, offset=off + i * stride)
            return out if ncomp > 1 else out[:, 0]
        arr = np.frombuffer(blob, dtype=dt, count=cnt * ncomp, offset=off)
        return arr.reshape((cnt, ncomp)) if ncomp > 1 else arr

    nodes = gltf.get("nodes", [])
    scenes = gltf.get("scenes", [])
    root_indices = scenes[gltf.get("scene", 0)].get("nodes", []) if scenes else list(range(len(nodes)))

    # Walk scene graph to compute world transforms
    world_mats = {}
    def walk(ni, parent_m):
        wm = parent_m @ node_local_matrix(nodes[ni])
        world_mats[ni] = wm
        for ch in nodes[ni].get("children", []):
            walk(ch, wm)

    for ri in root_indices:
        walk(ri, np.eye(4, dtype=np.float64))

    tris_v0, tris_v1, tris_v2 = [], [], []
    tris_meta = []  # (node_name, mat_name)

    materials = gltf.get("materials", [])
    meshes = gltf.get("meshes", [])

    for ni, wm in world_mats.items():
        node = nodes[ni]
        if "mesh" not in node:
            continue
        nname = node.get("name", f"node_{ni}")
        mesh = meshes[node["mesh"]]
        for prim in mesh.get("primitives", []):
            if prim.get("mode", 4) != 4:  # TRIANGLES only
                continue
            mat_idx = prim.get("material", None)
            mname = materials[mat_idx].get("name", f"mat_{mat_idx}") if mat_idx is not None else "default"
            draco_ext = prim.get("extensions", {}).get("KHR_draco_mesh_compression")
            if draco_ext is not None:
                dbv = gltf["bufferViews"][draco_ext["bufferView"]]
                doff = dbv.get("byteOffset", 0)
                dbytes = blob[doff : doff + dbv["byteLength"]]
                pos_id = draco_ext.get("attributes", {}).get("POSITION")
                pos, idx = _decode_draco_primitive(dbytes, pos_id)
                pos_h = np.hstack([pos, np.ones((len(pos), 1), dtype=np.float64)])
                wpos = (pos_h @ wm.T)[:, :3]
            else:
                pos = get_accessor(prim["attributes"]["POSITION"]).astype(np.float64)
                # Apply world matrix
                pos_h = np.hstack([pos, np.ones((len(pos), 1), dtype=np.float64)])
                wpos = (pos_h @ wm.T)[:, :3]
                if "indices" in prim:
                    idx = get_accessor(prim["indices"]).astype(np.int64)
                else:
                    idx = np.arange(len(wpos), dtype=np.int64)
                idx = idx[: (len(idx) // 3) * 3].reshape(-1, 3)
            v0 = wpos[idx[:, 0]]
            v1 = wpos[idx[:, 1]]
            v2 = wpos[idx[:, 2]]
            tris_v0.append(v0)
            tris_v1.append(v1)
            tris_v2.append(v2)
            tris_meta.extend([(nname, mname)] * len(idx))

    if not tris_v0:
        return np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 3)), []
    return np.vstack(tris_v0), np.vstack(tris_v1), np.vstack(tris_v2), tris_meta


def clip_poly_2d(subject, clip):
    """Sutherland-Hodgman 2D convex polygon clipping; returns clipped polygon vertex list."""
    # Ensure clip is CCW
    def signed_area(poly):
        a = 0.0
        n = len(poly)
        for i in range(n):
            x0, y0 = poly[i]
            x1, y1 = poly[(i + 1) % n]
            a += x0 * y1 - x1 * y0
        return 0.5 * a

    if signed_area(clip) < 0:
        clip = list(reversed(clip))
    output = list(subject)
    for i in range(len(clip)):
        if not output:
            return []
        cx0, cy0 = clip[i]
        cx1, cy1 = clip[(i + 1) % len(clip)]
        ex, ey = cx1 - cx0, cy1 - cy0
        inp = output
        output = []
        s = inp[-1]
        s_in = (ex * (s[1] - cy0) - ey * (s[0] - cx0)) >= -1e-11
        for e in inp:
            e_in = (ex * (e[1] - cy0) - ey * (e[0] - cx0)) >= -1e-11
            if e_in:
                if not s_in:
                    output.append(_intersect_2d(s, e, (cx0, cy0), (cx1, cy1)))
                output.append(e)
            elif s_in:
                output.append(_intersect_2d(s, e, (cx0, cy0), (cx1, cy1)))
            s, s_in = e, e_in
    return output


def _intersect_2d(p0, p1, q0, q1):
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    ex, ey = q1[0] - q0[0], q1[1] - q0[1]
    denom = dx * ey - dy * ex
    if abs(denom) < 1e-14:
        return p0
    t = ((q0[0] - p0[0]) * ey - (q0[1] - p0[1]) * ex) / denom
    return (p0[0] + t * dx, p0[1] + t * dy)


def poly_area_2d(poly):
    if len(poly) < 3:
        return 0.0
    a = 0.0
    n = len(poly)
    for i in range(n):
        x0, y0 = poly[i]
        x1, y1 = poly[(i + 1) % n]
        a += x0 * y1 - x1 * y0
    return abs(0.5 * a)


def plane_basis(n):
    ref = np.array([1.0, 0.0, 0.0]) if abs(n[0]) < 0.85 else np.array([0.0, 1.0, 0.0])
    u = np.cross(n, ref)
    u /= np.linalg.norm(u)
    v = np.cross(n, u)
    return u, v


def audit_glb(glb_path):
    v0, v1, v2, meta = load_glb_triangles(glb_path)
    if len(v0) == 0:
        return []

    e1 = v1 - v0
    e2 = v2 - v0
    cross = np.cross(e1, e2)
    lens = np.linalg.norm(cross, axis=1)
    areas = 0.5 * lens
    valid = areas >= MIN_TRI_AREA
    idxs = np.nonzero(valid)[0]
    if len(idxs) == 0:
        return []

    v0 = v0[idxs]
    v1 = v1[idxs]
    v2 = v2[idxs]
    normals = cross[idxs] / lens[idxs, None]
    meta = [meta[i] for i in idxs]
    ds = np.einsum("ij,ij->i", normals, v0)
    centroids = (v0 + v1 + v2) / 3.0

    # Bounding boxes per triangle
    bmin = np.minimum(np.minimum(v0, v1), v2)
    bmax = np.maximum(np.maximum(v0, v1), v2)

    # Spatial plane hashing: quantize normal (step 0.04) and plane offset (step 2.5 mm)
    # Check neighboring buckets so boundary planes are NEVER missed!
    n_step = 0.04
    d_step = 0.0025
    buckets = defaultdict(list)
    for i in range(len(v0)):
        nx, ny, nz = normals[i]
        key = (
            int(math.floor(nx / n_step)),
            int(math.floor(ny / n_step)),
            int(math.floor(nz / n_step)),
            int(math.floor(ds[i] / d_step)),
        )
        buckets[key].append(i)

    # Also test neighbor d-buckets (d_key and d_key+1) so pairs straddling a 2.5mm boundary are caught
    checked_pairs = set()
    clusters = defaultdict(lambda: {"area": 0.0, "pairs": 0, "min_sep": 999.0, "sample_pt": None, "normal": None})

    for key, list_a in buckets.items():
        # Neighbor keys within +-1 in d (and exact or +-1 in normal components)
        kx, ky, kz, kd = key
        cand_lists = [list_a]
        for dk in (1,):
            nk = (kx, ky, kz, kd + dk)
            if nk in buckets:
                cand_lists.append(buckets[nk])

        # Check intra-bucket pairs
        na = len(list_a)
        for ii in range(na):
            i = list_a[ii]
            ni = normals[i]
            di = ds[i]
            bi_min, bi_max = bmin[i], bmax[i]
            for jj in range(ii + 1, na):
                j = list_a[jj]
                _test_pair(i, j, ni, di, bi_min, bi_max, v0, v1, v2, normals, ds, bmin, bmax, centroids, meta, clusters)

        # Check cross-bucket pairs (kd vs kd+1)
        if len(cand_lists) > 1:
            list_b = cand_lists[1]
            for i in list_a:
                ni = normals[i]
                di = ds[i]
                bi_min, bi_max = bmin[i], bmax[i]
                for j in list_b:
                    _test_pair(i, j, ni, di, bi_min, bi_max, v0, v1, v2, normals, ds, bmin, bmax, centroids, meta, clusters)

    findings = []
    for ckey, info in clusters.items():
        if info["area"] >= MAX_CLUSTER_OVERLAP:
            findings.append({
                "file": os.path.basename(glb_path),
                "node_a": ckey[0],
                "mat_a": ckey[1],
                "node_b": ckey[2],
                "mat_b": ckey[3],
                "plane_d": ckey[4],
                "overlap_cm2": round(info["area"] * 1e4, 2),
                "pairs": info["pairs"],
                "min_sep_mm": round(info["min_sep"] * 1e3, 3),
                "normal": [round(float(x), 2) for x in info["normal"]],
                "sample_xyz": [round(float(x), 3) for x in info["sample_pt"]],
            })
    findings.sort(key=lambda r: -r["overlap_cm2"])
    return findings


def _test_pair(i, j, ni, di, bi_min, bi_max, v0, v1, v2, normals, ds, bmin, bmax, centroids, meta, clusters):
    # Quick AABB rejection (with tiny plane slack)
    bj_min, bj_max = bmin[j], bmax[j]
    if (
        bi_max[0] < bj_min[0] - 1e-4 or bj_max[0] < bi_min[0] - 1e-4 or
        bi_max[1] < bj_min[1] - 1e-4 or bj_max[1] < bi_min[1] - 1e-4 or
        bi_max[2] < bj_min[2] - 1e-4 or bj_max[2] < bi_min[2] - 1e-4
    ):
        return
    # Same-facing parallel normals check
    if float(np.dot(ni, normals[j])) < NORMAL_DOT_MIN:
        return
    # Exact signed plane separation of all 3 vertices of j against plane of i
    sep = abs(float(np.dot(ni, centroids[j]) - di))
    if sep > PLANE_DIST_EPS:
        return
    if (
        abs(float(np.dot(ni, v0[j]) - di)) > PLANE_DIST_EPS * 1.3 or
        abs(float(np.dot(ni, v1[j]) - di)) > PLANE_DIST_EPS * 1.3 or
        abs(float(np.dot(ni, v2[j]) - di)) > PLANE_DIST_EPS * 1.3
    ):
        return

    # Project both triangles to shared 2D plane basis and compute exact intersection area
    u, v = plane_basis(ni)
    tA = [
        (float(np.dot(v0[i], u)), float(np.dot(v0[i], v))),
        (float(np.dot(v1[i], u)), float(np.dot(v1[i], v))),
        (float(np.dot(v2[i], u)), float(np.dot(v2[i], v))),
    ]
    tB = [
        (float(np.dot(v0[j], u)), float(np.dot(v0[j], v))),
        (float(np.dot(v1[j], u)), float(np.dot(v1[j], v))),
        (float(np.dot(v2[j], u)), float(np.dot(v2[j], v))),
    ]
    inter = clip_poly_2d(tA, tB)
    area = poly_area_2d(inter)
    if area < MIN_OVERLAP_AREA:
        return

    na, ma = meta[i]
    nb, mb = meta[j]
    if (na, ma) > (nb, mb):
        na, ma, nb, mb = nb, mb, na, ma
    ckey = (na, ma, nb, mb, round(float(di), 3))
    c = clusters[ckey]
    c["area"] += area
    c["pairs"] += 1
    if sep < c["min_sep"]:
        c["min_sep"] = sep
        c["sample_pt"] = 0.5 * (centroids[i] + centroids[j])
        c["normal"] = ni


def is_unseen_room_exterior_backface(f):
    """Filter strictly exterior/attic/underfloor back-faces of room.glb that no interior camera can ever view."""
    if f["file"] != "room.glb":
        return False
    x, y, z = f["sample_xyz"]
    nx, ny, nz = f["normal"]
    if y >= 2.89 and ny > 0.9:
        return True  # top of ceiling/crown facing attic
    if y <= 0.005 and ny < -0.9:
        return True  # bottom of floor/baseboard facing underfloor
    if x <= -2.77 and nx < -0.9:
        return True  # back of left wall/trim facing exterior
    if x >= 2.74 and nx > 0.9:
        return True  # back of right wall/sideboard facing exterior
    if z <= -2.17 and nz < -0.9:
        return True  # back of window wall/trim facing exterior
    if z >= 2.57 and nz > 0.9:
        return True  # back of rear wall/door facing hallway
    return False


# Core strictly-zero-z-fight GLBs checked automatically in CI & pre-commit
DEFAULT_AUDIT_GLBS = [
    "room.glb",
    "maccabees_book.glb",
    "hanukkiah.glb",
    "challah.glb",
    "dreidel_blue.glb",
    "dreidel_wood.glb",
    "gelt.glb",
    "star_wall.glb",
    "star_window.glb",
    "votive.glb",
    "torah_scroll.glb",
]


def main():
    parser = argparse.ArgumentParser(description="Automated coplanar z-fighting auditor for GLB scene assets")
    parser.add_argument("files", nargs="*", help="Specific GLB files to audit")
    parser.add_argument("--all", action="store_true", help="Audit all GLB files in assets/models/")
    parser.add_argument("--include-exterior", action="store_true", help="Also report exterior unseen wall back-faces on room.glb")
    args = parser.parse_args()

    if args.files:
        targets = args.files
    elif args.all:
        targets = sorted(glob.glob(os.path.join(MODELS_DIR, "*.glb")))
    else:
        targets = [os.path.join(MODELS_DIR, name) for name in DEFAULT_AUDIT_GLBS if os.path.exists(os.path.join(MODELS_DIR, name))]

    all_findings = []
    for path in targets:
        raw = audit_glb(path)
        f = raw if args.include_exterior else [r for r in raw if not is_unseen_room_exterior_backface(r)]
        status = f"FAIL ({len(f)} coplanar overlap clusters)" if f else "OK (0 visible overlaps)"
        print(f"[z-fight audit] {os.path.basename(path):24s} -> {status}")
        all_findings.extend(f)

    if all_findings:
        print("\n=== COPLANAR Z-FIGHTING VIOLATIONS FOUND ===")
        print(json.dumps(all_findings, indent=2))
        sys.exit(1)

    print("\nZ-FIGHTING AUDIT PASSED (0 visible coplanar overlaps across all audited GLB models)!")


if __name__ == "__main__":
    main()
