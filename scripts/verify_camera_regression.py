#!/usr/bin/env python3
"""
Standing Regression Test: Verify the Three.js camera ALWAYS stays strictly inside
the Hanukkah 3D room (walls, floor, ceiling, curtains, rear door trim, sideboard,
lamp, and Frank Meisler Jerusalem Sphere) across full 360-degree orbits, all polar
angles, extreme zooms, extreme pans, and all camera presets.

Run before every commit:
  python3 scripts/verify_camera_regression.py
"""

import base64
import json
import os
import socket
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

WORKSPACE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class QuietHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WORKSPACE, **kwargs)

    def log_message(self, format, *args):
        pass


def start_server():
    server = ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    return server, port


def find_chromium():
    for cand in ("chromium", "chromium-browser", "google-chrome", "/usr/bin/chromium", "/usr/bin/google-chrome"):
        if os.path.exists(cand):
            return cand
        res = subprocess.run(["which", cand], capture_output=True, text=True)
        if res.returncode == 0 and res.stdout.strip():
            return res.stdout.strip()
    raise RuntimeError("No Chromium/Chrome binary found")


class RawWS:
    def __init__(self, ws_url, timeout=120):
        u = urllib.parse.urlparse(ws_url)
        host = u.hostname or "127.0.0.1"
        port = u.port or 80
        path = u.path + (f"?{u.query}" if u.query else "")
        self.sock = socket.create_connection((host, port), timeout=timeout)
        key = base64.b64encode(os.urandom(16)).decode()
        req = (
            f"GET {path} HTTP/1.1\r\n"
            f"Host: {host}:{port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise RuntimeError("WS handshake closed")
            buf += chunk
        self.buf = buf.split(b"\r\n\r\n", 1)[1]

    def _read_exact(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise RuntimeError("WS closed unexpectedly")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def send(self, text):
        data = text.encode("utf-8")
        mask = os.urandom(4)
        header = bytearray([0x81])
        L = len(data)
        if L < 126:
            header.append(0x80 | L)
        elif L < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", L))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", L))
        header.extend(mask)
        masked = bytes(b ^ mask[i & 3] for i, b in enumerate(data))
        self.sock.sendall(bytes(header) + masked)

    def recv(self):
        chunks = []
        while True:
            b1, b2 = self._read_exact(2)
            fin = (b1 & 0x80) != 0
            opcode = b1 & 0x0F
            masked = (b2 & 0x80) != 0
            length = b2 & 0x7F
            if length == 126:
                length = struct.unpack("!H", self._read_exact(2))[0]
            elif length == 127:
                length = struct.unpack("!Q", self._read_exact(8))[0]
            mask = self._read_exact(4) if masked else None
            payload = self._read_exact(length)
            if mask:
                payload = bytes(b ^ mask[i & 3] for i, b in enumerate(payload))
            if opcode == 0x8:
                raise RuntimeError("WS closed by remote")
            if opcode == 0x9:
                continue
            chunks.append(payload)
            if fin:
                return b"".join(chunks).decode("utf-8")

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass


class CDP:
    def __init__(self, ws_url):
        self.ws = RawWS(ws_url, timeout=120)
        self.msg_id = 0

    def send(self, method, params=None):
        self.msg_id += 1
        cid = self.msg_id
        payload = {"id": cid, "method": method}
        if params:
            payload["params"] = params
        self.ws.send(json.dumps(payload))
        while True:
            raw = self.ws.recv()
            msg = json.loads(raw)
            if msg.get("id") == cid:
                if "error" in msg:
                    raise RuntimeError(f"CDP error on {method}: {msg['error']}")
                return msg.get("result", {})

    def eval(self, expr):
        res = self.send(
            "Runtime.evaluate",
            {"expression": expr, "awaitPromise": True, "returnByValue": True},
        )
        if "exceptionDetails" in res:
            raise RuntimeError(f"JS exception: {res['exceptionDetails']}")
        return res.get("result", {}).get("value")

    def close(self):
        self.ws.close()


def main():
    server, port = start_server()
    chrome_bin = find_chromium()
    user_data = tempfile.mkdtemp(prefix="cdp_cam_reg_")
    proc = subprocess.Popen(
        [
            chrome_bin,
            "--headless=new",
            "--no-sandbox",
            "--disable-gpu-sandbox",
            "--use-gl=angle",
            "--use-angle=swiftshader",
            "--enable-unsafe-swiftshader",
            "--ignore-gpu-blocklist",
            "--window-size=1280,720",
            "--remote-debugging-port=0",
            f"--user-data-dir={user_data}",
            "about:blank",
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    try:
        port_file = os.path.join(user_data, "DevToolsActivePort")
        deadline = time.time() + 20
        while not os.path.exists(port_file) and time.time() < deadline:
            time.sleep(0.1)
        with open(port_file) as f:
            cdp_port = int(f.readline().strip())

        targets = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{cdp_port}/json/list").read())
        ws_url = next(t["webSocketDebuggerUrl"] for t in targets if t.get("type") == "page")
        cdp = CDP(ws_url)
        cdp.send("Page.enable")
        cdp.send("Runtime.enable")

        url = f"http://127.0.0.1:{port}/index.html?hud=0&night=8"
        cdp.send("Page.navigate", {"url": url})

        t0 = time.time()
        while True:
            if cdp.eval("Boolean(window.hanukkahApp && window.hanukkahApp.isLoaded)"):
                break
            if time.time() - t0 > 120:
                raise RuntimeError("Timed out waiting for HanukkahApp load")
            time.sleep(0.5)

        cdp.eval("window.requestAnimationFrame = () => 0;")

        report = cdp.eval("""(() => {
            const app = window.hanukkahApp;
            // Strict physical interior clearance inside all 4 walls (including rear door trim & window curtains),
            // floor, ceiling crown, right-wall sideboard, lamp, and Frank Meisler Jerusalem Sphere.
            const B = { minX: -2.50, maxX: 2.50, minY: 0.22, maxY: 2.60, minZ: -1.84, maxZ: 2.36 };
            const OBS = [
              { minX: 2.10, maxX: 2.85, minY: -0.05, maxY: 0.94, minZ: -1.32, maxZ: 0.48 },
              { minX: 2.18, maxX: 2.85, minY: 0.80, maxY: 1.48, minZ: -1.18, maxZ: -0.58 },
              { minX: 2.18, maxX: 2.85, minY: 0.80, maxY: 1.16, minZ: -0.46, maxZ: -0.06 },
            ];
            const eps = 1e-4;
            let totalChecks = 0;
            let wallViolations = 0;
            let obsViolations = 0;
            const failures = [];

            function assertInside(label) {
                totalChecks++;
                const p = app.camera.position;
                if (
                    p.x < B.minX - eps || p.x > B.maxX + eps ||
                    p.y < B.minY - eps || p.y > B.maxY + eps ||
                    p.z < B.minZ - eps || p.z > B.maxZ + eps
                ) {
                    wallViolations++;
                    if (failures.length < 10) failures.push({ label, kind: 'WALL', pos: p.toArray().map(v => +v.toFixed(3)) });
                }
                for (const b of OBS) {
                    if (
                        p.x > b.minX + eps && p.x < b.maxX - eps &&
                        p.y > b.minY + eps && p.y < b.maxY - eps &&
                        p.z > b.minZ + eps && p.z < b.maxZ - eps
                    ) {
                        obsViolations++;
                        if (failures.length < 10) failures.push({ label, kind: 'OBSTACLE', pos: p.toArray().map(v => +v.toFixed(3)) });
                    }
                }
            }

            // 1. All camera presets
            for (const key of ['overview', 'hanukkiah', 'dreidel', 'feast', 'window']) {
                app.goToCamera(key, true);
                assertInside('preset:' + key);
            }

            // 2. Full 360° sweep across 4 polar angles, 2 extreme zoom levels (min & max), and 6 target positions
            const targets = [
                [0.0, 1.04, -0.44],
                [-1.8, 1.10, -1.2],
                [1.8, 0.85, -0.35],
                [0.0, 1.35, 1.85],   // right near the rear door!
                [0.0, 2.10, 1.70],
                [3.5, 4.0, -3.5],    // extreme out-of-room pan attempt
            ];
            const polars = [0.22, 0.85, 1.35, 1.68];
            const zoomLevels = [0.36, 3.20];

            for (const zDist of zoomLevels) {
                for (const [tx, ty, tz] of targets) {
                    for (const phi of polars) {
                        app.controls.target.set(tx, ty, tz);
                        app.userDesiredDist = zDist;
                        app.lastAppliedDist = zDist;
                        for (let deg = 0; deg < 360; deg += 5) {
                            const theta = (deg * Math.PI) / 180;
                            const r = app.lastAppliedDist;
                            app.camera.position.set(
                                app.controls.target.x + Math.sin(phi) * Math.sin(theta) * r,
                                app.controls.target.y + Math.cos(phi) * r,
                                app.controls.target.z + Math.sin(phi) * Math.cos(theta) * r
                            );
                            app.controls.update();
                            app.enforceCameraInsideRoom(0.016, false);
                            assertInside(`z=${zDist} t=(${tx},${ty},${tz}) phi=${phi} deg=${deg}`);
                        }
                    }
                }
            }

            // 3. Auto-zoom-in near wall & smooth ease-out back to open room
            app.goToCamera('overview', true);
            app.userDesiredDist = 2.60;
            app.lastAppliedDist = 2.60;
            const phiT = 1.35;
            const stepAngle = (theta) => {
                const r = app.lastAppliedDist;
                app.camera.position.set(
                    app.controls.target.x + Math.sin(phiT) * Math.sin(theta) * r,
                    app.controls.target.y + Math.cos(phiT) * r,
                    app.controls.target.z + Math.sin(phiT) * Math.cos(theta) * r
                );
                app.controls.update();
                app.enforceCameraInsideRoom(0.016, false);
                return app.camera.position.distanceTo(app.controls.target);
            };
            const dWall = stepAngle(Math.PI);
            let dOpen = stepAngle(0);
            for (let i = 0; i < 75; i++) dOpen = stepAngle(0);

            return {
                totalChecks,
                wallViolations,
                obsViolations,
                autoZoomInDist: +dWall.toFixed(3),
                autoZoomBackOutDist: +dOpen.toFixed(3),
                failures,
            };
        })()""")

        cdp.close()
        print(json.dumps(report, indent=2))
        if (
            report["wallViolations"] > 0
            or report["obsViolations"] > 0
            or report["autoZoomInDist"] >= 2.0
            or report["autoZoomBackOutDist"] < 2.55
        ):
            print("CAMERA REGRESSION FAILED!", file=sys.stderr)
            sys.exit(1)
        print("CAMERA REGRESSION PASSED (0 violations across all 360° orbits, zooms, pans & presets)!")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        server.shutdown()


if __name__ == "__main__":
    main()
