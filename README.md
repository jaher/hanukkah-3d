# Hanukkah 3D — Festival of Lights

### **[Launch the Live 3D Hanukkah Room → https://jaher.github.io/hanukkah-3d/](https://jaher.github.io/hanukkah-3d/)**

A photorealistic, interactive **Three.js** Hanukkah room featuring a deeply carved 925 sterling silver nine-branched *hanukkiah* (menorah), traditional Judaica and festive foods modeled in headless Blender, live animated candlelight, a photorealistic winter night view of Jerusalem's Old City through the window, traditional Hanukkah music, and automatic night-by-night Hebrew calendar lighting (**25 Kislev**, 8 nights, computed dynamically for any year).

---

## Shabbat & Non-Shabbat Views (Universal Hebrew Calendar)

The site computes Hanukkah dynamically for **any year** from the mathematical Hebrew calendar (exact Molad Tishrei and Dehiyyot postponements, starting on the evening of **25 Kislev** for 8 consecutive nights, including years spanning December into January). Per tradition:

- The raised central ***shamash*** stays lit at all times.
- On Night *N*, *N* candles are placed **right-to-left** and ignited sequentially **left-to-right** (starting from the newest leftmost candle).
- **Shabbat Challah & Lights**: Computed dynamically from the active evening's calendar date—the braided challah and its embroidered live-physics cover appear **only on Shabbat** (Friday evening) and are hidden completely on non-Shabbat nights, and room electric lights stay on during Shabbat.
- Use the on-screen night selector (`Auto`, `0`, `1`–`8`), the year stepper (`‹ YYYY ›`), or keys `0`–`8` to preview any night in any year.

### Non-Shabbat — Night 3 (Sun, Dec 6, 2026 · 3 Candles + Shamash · Challah Hidden)
![Non-Shabbat — Hanukkah Night 3 with 3 candles plus shamash lit, crispy latkes with sour cream and applesauce, sufganiyot, dreidels, gelt, and no challah](docs/screenshots/non-shabbat-night3.jpg)

### Shabbat — Night 8 (Fri, Dec 11, 2026 · All 8 Candles + Shamash · Challah & Cover Visible)
![Shabbat — Hanukkah Night 8 with all 8 candles plus shamash lit and the braided challah with its embroidered live-physics cover visible on the right](docs/screenshots/shabbat-night8.jpg)

---

## The Book of the Maccabees & Illuminated Story of Hanukkah

On the right-wall figured walnut sideboard—beside the designer lamp and the revolving **Frank Meisler Thatcher Jerusalem Sphere**—rests an heirloom leather-bound volume of **The Book of the Maccabees (*ספר המכבים*)**, modeled in Blender with raised Smyth-sewn spine bands, 24K gold-foil stamping, gilded concave page edges, wrap-around gold corner protectors, and a crimson silk bookmark ribbon.

Clicking the book glides the camera smoothly toward the sideboard and opens an **Illuminated Folio** directly over the live 3D room (while the Hanukkah music continues playing), presenting the story of Hanukkah across five custom-painted scenes grounded in **I Maccabees** and **Talmud Bavli, Shabbat 21b**:

1. **Scene I — The Decree of Antiochus IV (167 BCE · Jerusalem)**: Desecration of the Temple and decrees banning Torah study and Jewish observance (*I Maccabees 1:44–45*).
2. **Scene II — Mattathias & His Sons Refuse (167 BCE · Modi'in)**: Mattathias and his five sons reject idolatry and rally the faithful to the Judean hills (*I Maccabees 2:27*).
3. **Scene III — Judah Maccabee & the Victory (166–164 BCE · Judean Hills)**: The few against the many outmaneuver the Seleucid armies and recapture Jerusalem (*I Maccabees 3:19*).
4. **Scene IV — Cleansing & Rededicating the Temple (25 Kislev, 164 BCE)**: Rebuilding the altar of unhewn stones and forging a new seven-branched golden Menorah (*I Maccabees 4:52–53*).
5. **Scene V — The Miracle of the Cruse of Oil (Eight Days of Light)**: A single sealed cruse of pure olive oil burns for eight full days, establishing Hanukkah for all generations (*Talmud Shabbat 21b · I Maccabees 4:59*).

### Sideboard — Designer Lamp, Frank Meisler Jerusalem Sphere & Book of the Maccabees
![Right-wall walnut sideboard featuring the designer lamp, revolving Frank Meisler Thatcher Jerusalem Sphere, and leather-bound Book of the Maccabees](docs/screenshots/sideboard-maccabees-book.jpg)

### Illuminated Folio — Scene III: Judah Maccabee & the Victory
![Open leather-and-parchment Illuminated Folio showing Scene III — Judah Maccabee rallying the defenders above Beth Horon](docs/screenshots/maccabees-story-judah.jpg)

### Illuminated Folio — Scene V: The Miracle of the Cruse of Oil
![Open leather-and-parchment Illuminated Folio of The Book of the Maccabees showing Scene V — The Miracle of the Cruse of Oil over the live 3D room](docs/screenshots/maccabees-story-folio.jpg)

---

## Features

Every prop in the room was modeled in headless Blender (`scripts/blender/`) with PBR materials and tangent-space normal maps, exported to `.glb`, paired with Cycles-baked GI/AO architectural lightmaps, and rendered live in WebGL via Three.js.

- **Carved 925 Sterling Silver Hanukkiah**: Stepped gadrooned domed pedestal on four baroque scrolled acanthus feet, repoussé floral & grapevine chasing with dark oxidized patina crevices, spiral-roped branches, double-tier filigree scrollwork, floral rosettes, scalloped bobeches, unobstructed 3D Star of David crest with sapphire cabochon, and a distinctly elevated *shamash*.
- **Photorealistic Fire & Lighting**: Custom GLSL teardrop flame shader with subtle translucent blue combustion base, incandescent core, golden-amber flickering tip, soft additive glow halos, and shadow-casting flickering dynamic point lights.
- **Interactive Controls**:
  - **Orbit & Zoom**: Smooth damped camera controls with 5 curated viewpoints (`Room`, `Hanukkiah`, `Dreidel & Gelt`, `Feast`, `Jerusalem`).
  - **Every Object in the Room Is Interactive** (with synthesized Web Audio foley):
    - **Dreidels**: Six blue and carved wooden dreidels rest naturally tilted on their sides across the table; click or tap any one directly (or press `Space`) to spin them independently—multiple dreidels can spin simultaneously until each completes its wobble and topples back tilted with its winning letter (**נ ג ה ש**) facing up. Click the large silver heirloom dreidel to spin it 360° on its pedestal with a chime.
    - **Crispy Potato Latkes, Sour Cream & Applesauce**: A blue-and-white ceramic plate of freshly fried, golden-brown shredded-potato latkes with crisp browned edges and subtle oil sheen, served beside a bowl of swirled sour cream with fresh chives and a bowl of spiced applesauce (each with a sterling silver spoon). Click either condiment bowl to spoon a dollop onto the next latke, click any latke to enjoy it, or click the empty plate to serve a fresh batch.
    - **Sufganiyot**: Click any jelly doughnut to take progressive bites exposing fluffy brioche crumb and a single live oozing strand of ruby strawberry jelly flowing down onto the platter (click the empty platter after finishing all five to serve a fresh batch).
    - **Chocolate Gelt & Pouch**: Click any of the 22 individual gold & silver coins to flip and spin it with 3D rigid-body table, stack, and prop collisions plus metallic **coin clink** audio; click the velvet pouch for a coin-bag jingle that pops nearby coins.
    - **Kiddush Cup & Wine**: Click the sterling silver Kiddush cup to raise a celebratory **"L'Chaim!"** toast with a real male Hebrew voice recording and clinking cups while sipping the transmissive red wine down level by level until empty (click again to refill).
    - **Shabbat Challah & Cover**: Dynamically shown only on Shabbat (computed from the selected evening's Hebrew-calendar date for any year) and hidden on weekday nights. Powered live in Three.js by a JavaScript port of [`jaher/physics-engine`](https://github.com/jaher/physics-engine)'s `phys::Cloth` Verlet + iterative constraint solver—draping organically over the braided challah without crossing the plate, flattening cleanly onto the table, and physically peeling back / re-draping when clicked.
    - **Hanukkiah, Candles, Votives & Matchbox**: Click any lit candle or cobalt votive for a dancing flame flicker flare; click the silver hanukkiah body to advance and light the next night; click the matchbox to slide its inner kraft drawer open (revealing a neat row of crimson-headed wooden matches inside), pull one match out, zip it across the striker strip with a lightning-fast phosphorus flash and forked lightning bolts, burn with a live GLSL flame, and smoothly close the drawer again.
    - **Rebbe Portrait**: Click the framed Lubavitcher Rebbe portrait on the wall to play an authentic short clip of the Rebbe speaking (*"B'simcha u'v'tuv levav…"*, ducking background music while he speaks); click the portrait again, press `Esc`, or click the inline **■ Stop** button to stop playback anytime.
    - **Touchable Velvet Curtains**: Click or tap either royal-blue velvet curtain (or its braided tieback cord / antique-brass wall hook) to toggle it between drawn closed across the winter window and gathered & tied back to the side—featuring sliding brushed-silver rod rings, sculpted antique-brass wall tieback hooks, a braided gold cord anchored to each wall hook that physically wraps and unwraps around the curtain edge without passing through the fabric, spring-damper velvet folds, and dynamic moonlight dimming.
    - **Touchable Room Lights (Candlelight-Only Mode & Shabbat Rule)**: Click or tap either wall sconce or the sideboard lamp (or press `L`) on non-Shabbat nights to switch off all electric room lights, leaving the room bathed solely in the warm flickering golden firelight and soft dancing shadows of the Hanukkiah candles and shamash; touch again to turn the room lights back on. On Shabbat (computed dynamically from the selected date for any year), electric lights stay on and touching them displays a gentle Shabbat notice.
    - **Frank Meisler Thatcher Jerusalem Sphere**: Mounted prominently on the right-wall walnut sideboard in 24K gold and polished silver relief depicting the Old City of Jerusalem's walls, gates, and Temple Mount; click the sculpture to toggle its slow, stately revolution on its rod.
    - **The Book of the Maccabees (*ספר המכבים*)**: Click the leather-bound volume on the walnut sideboard to open the 5-scene **Illuminated Folio** telling the story of Hanukkah with custom oil paintings, live golden ember shimmer, English & Hebrew headings, primary source citations, `Previous` / `Next Scene` / `I–V` navigation, `Auto-Play`, and `Esc` / `Return to Room` close controls.
    - **Stars & Window**: Click the Star of David wall medallion or crystal window ornament for chimes & sparkle, or click the Jerusalem window for a swirling winter snow gust.
  - **Subtle Traditional Hanukkah Music**: Built-in polyphonic Web Audio synthesizer playing public-domain arrangements of *Ma'oz Tzur*, *The Dreidel Song*, and *Hanukkah, Oh Hanukkah* with warm room reverb at a subtle background volume—ON by default (starting automatically on page load or first click/tap if the browser blocks autoplay), with a clear **♪ Music: On / Off** control (`M` key) and next-track switcher.
  - **Gated Loading with Cancel / Retry**: The scene remains hidden until all 19 required `.glb` models, metadata, and lightmaps finish loading, backed by real `AbortController` cancellation and clean retry.
  - **Keyboard Shortcuts**: `0`–`8` select night, `A` returns to Auto calendar mode, `R` resets camera, `Space` spins a dreidel, `M` toggles music, `H` toggles the HUD.

## Local Development

Zero build step — static HTML/CSS/ES modules loading Three.js via CDN import map:

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080` in your browser. To refresh the README screenshots after visual changes:

```bash
python3 scripts/capture_screenshots.py
```

## Standing Scene Quality Gates (Pre-Commit & CI)

Two permanent quality rules apply to all future changes to the 3D scene:

1. **Zero Coplanar Z-Fighting Rule**: No two same-facing surfaces may ever share a plane (`< 1.2 mm` separation) with overlapping area. Every panel inset, rail/stile joint, molding/trim piece, baseboard, wainscot, hardware escutcheon, and decal must either butt cleanly with zero overlap or carry an explicit physical depth offset (`>= 1.5 mm`) by construction. Enforced automatically in CI (`.github/workflows/pages.yml`) and before every commit via:
   ```bash
   python3 scripts/verify_zfighting.py
   ```
2. **Camera Always Inside the Room Rule**: The orbit camera must never cross through walls, the ceiling, the floor, curtains, or furniture at any 360° orbit angle, zoom distance, or pan offset, automatically zooming in smoothly along the viewing ray when approaching room boundaries. Verified before every commit via:
   ```bash
   python3 scripts/verify_camera_regression.py
   ```
