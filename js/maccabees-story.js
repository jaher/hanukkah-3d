/**
 * Interactive Illuminated Folio — The Story of Hanukkah (Book of the Maccabees)
 * Opens directly over the live 3D Hanukkah room when clicking The Book of the Maccabees
 * on the right-wall walnut sideboard. Music keeps playing; the room stays live behind it.
 */

export const HANUKKAH_STORY_SCENES = [
  {
    roman: 'I',
    era: '167 BCE · Jerusalem',
    title: 'The Decree of Antiochus IV',
    hebrew: 'גזירות אנטיוכוס וחילול המקדש',
    image: 'assets/textures/story/scene1_antiochus.jpg',
    caption:
      'King Antiochus IV Epiphanes of the Seleucid Empire marches into Jerusalem, desecrates the Holy Temple, and issues royal decrees banning Torah study, Shabbat, and Jewish observance.',
    quote: '“The king sent letters by messengers to Jerusalem and the towns of Judah, forbidding burnt offerings, sacrifices, and the keeping of the Sabbath.”',
    source: 'I Maccabees 1:44–45',
    glowTint: 'rgba(255, 146, 62, 0.24)',
    emberCount: 14,
  },
  {
    roman: 'II',
    era: '167 BCE · Modi’in',
    title: 'Mattathias & His Sons Refuse',
    hebrew: 'מתתיהו ובניו במודיעין',
    image: 'assets/textures/story/scene2_mattathias.jpg',
    caption:
      'In the Judean hills of Modi’in, the elder priest Mattathias refuses the king’s decree to bow to idols. Rallying his five sons beneath the olive trees, he raises the call to defend the Torah and flee to the hills.',
    quote: '“Let every one who is zealous for the Law and supports the covenant come out with me!”',
    source: 'I Maccabees 2:27',
    glowTint: 'rgba(255, 174, 78, 0.28)',
    emberCount: 18,
  },
  {
    roman: 'III',
    era: '166–164 BCE · Judean Hills',
    title: 'Judah Maccabee & the Victory',
    hebrew: 'יהודה המכבי — מעטים ביד רבים',
    image: 'assets/textures/story/scene3_judah_maccabee.jpg',
    caption:
      'Guided by Judah “the Hammer” (HaMaccabi), the small band of faithful defenders outmaneuvers the vast Seleucid armies and war elephants across the mountain passes of Beth Horon and Emmaus, marching home to recapture Jerusalem.',
    quote: '“Victory in battle does not depend on the size of an army, for strength comes from Heaven.”',
    source: 'I Maccabees 3:19',
    glowTint: 'rgba(255, 198, 92, 0.30)',
    emberCount: 20,
  },
  {
    roman: 'IV',
    era: '25 Kislev, 164 BCE · The Temple',
    title: 'Cleansing & Rededicating the Temple',
    hebrew: 'טיהור המקדש וחנוכת המזבח',
    image: 'assets/textures/story/scene4_temple_cleansing.jpg',
    caption:
      'Finding the sanctuary desolate, the Maccabees cleanse the courtyard, build a new altar of whole unhewn stones, forge a new seven-branched golden Menorah, and rededicate the House of God — Hanukkah, the Dedication.',
    quote: '“Early in the morning on the twenty-fifth day of the ninth month, Kislev, they offered sacrifice on the new altar of burnt offering.”',
    source: 'I Maccabees 4:52–53',
    glowTint: 'rgba(255, 206, 108, 0.34)',
    emberCount: 24,
  },
  {
    roman: 'V',
    era: 'Eight Days of Light · Forever',
    title: 'The Miracle of the Cruse of Oil',
    hebrew: 'נס פך השמן — שמונת ימי החנוכה',
    image: 'assets/textures/story/scene5_oil_miracle.jpg',
    caption:
      'Searching the sanctuary, they find only a single small cruse of pure olive oil bearing the unbroken seal of the High Priest — enough for just one day. Miraculously, the Temple Menorah burns brightly for eight full days, inspiring the eight nights of Hanukkah for all generations.',
    quote: '“A miracle occurred with it, and they lit from it for eight days. The next year, they established these days as a festival of praise and thanksgiving.”',
    source: 'Talmud Bavli, Shabbat 21b · I Maccabees 4:59',
    glowTint: 'rgba(255, 214, 118, 0.42)',
    emberCount: 34,
  },
];

export class MaccabeesStoryBook {
  constructor({ version = '', sfx = null, onOpen = null, onClose = null, onSceneChange = null } = {}) {
    this.version = version;
    this.sfx = sfx;
    this.onOpen = onOpen;
    this.onClose = onClose;
    this.onSceneChange = onSceneChange;

    this.isOpen = false;
    this.currentIndex = 0;
    this.isTransitioning = false;
    this.autoPlaying = false;
    this.autoTimer = null;

    this.el = {
      backdrop: document.getElementById('story-modal'),
      folio: document.getElementById('story-folio'),
      spread: document.getElementById('story-spread'),
      pageRight: document.querySelector('#story-spread .story-page-right'),
      artImg: document.getElementById('story-art-img'),
      artGlow: document.getElementById('story-art-glow'),
      artCanvas: document.getElementById('story-embers'),
      chapterBadge: document.getElementById('story-chapter-badge'),
      title: document.getElementById('story-title'),
      hebrew: document.getElementById('story-hebrew'),
      caption: document.getElementById('story-caption'),
      quote: document.getElementById('story-quote'),
      source: document.getElementById('story-source'),
      pageNum: document.getElementById('story-page-num'),
      pips: document.getElementById('story-pips'),
      btnPrev: document.getElementById('story-prev'),
      btnNext: document.getElementById('story-next'),
      btnAuto: document.getElementById('story-autoplay'),
      btnClose: document.getElementById('story-close'),
      sliderTrack: document.getElementById('story-slider-track'),
      sliderThumb: document.getElementById('story-slider-thumb'),
    };

    this.embers = [];
    this.emberRaf = 0;
    this.lastEmberTime = 0;

    this.preloaded = false;
    this.imageCache = new Map();
    this._turnSeq = 0;
    this._bindEvents();
    this._buildPips();
  }

  _imgUrl(relPath) {
    return this.version ? `${relPath}?v=${this.version}` : relPath;
  }

  preloadImages() {
    if (this.preloaded) return;
    this.preloaded = true;
    for (const s of HANUKKAH_STORY_SCENES) {
      this._ensureImageDecoded(s.image);
    }
  }

  _ensureImageDecoded(relPath) {
    const url = this._imgUrl(relPath);
    let entry = this.imageCache.get(url);
    if (!entry) {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      const ready =
        typeof img.decode === 'function'
          ? img.decode().catch(() => {})
          : new Promise((res) => {
              if (img.complete) return res();
              img.onload = img.onerror = () => res();
            });
      entry = { img, url, ready };
      this.imageCache.set(url, entry);
    }
    return entry.ready;
  }

  _buildPips() {
    if (!this.el.pips) return;
    this.el.pips.innerHTML = '';
    this.pipButtons = HANUKKAH_STORY_SCENES.map((scene, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'story-pip';
      btn.setAttribute('aria-label', `Scene ${idx + 1}: ${scene.title}`);
      btn.title = `${scene.roman}. ${scene.title}`;
      btn.textContent = scene.roman;
      btn.addEventListener('click', () => {
        this.stopAutoPlay();
        this.goTo(idx, idx > this.currentIndex ? 1 : -1);
      });
      this.el.pips.appendChild(btn);
      return btn;
    });
  }

  _bindEvents() {
    if (!this.el.backdrop) return;

    this.el.btnClose?.addEventListener('click', () => this.close());
    this.el.btnPrev?.addEventListener('click', () => {
      this.stopAutoPlay();
      this.prev();
    });
    this.el.btnNext?.addEventListener('click', () => {
      this.stopAutoPlay();
      if (this.currentIndex >= HANUKKAH_STORY_SCENES.length - 1) {
        this.close();
      } else {
        this.next();
      }
    });
    this.el.btnAuto?.addEventListener('click', () => this.toggleAutoPlay());

    // Clicking outside the leather folio returns cleanly to the room
    this.el.backdrop.addEventListener('click', (e) => {
      if (e.target === this.el.backdrop) {
        this.close();
      }
    });

    // Live vertical golden sliding bar synced with #story-spread scrolling (for Fold / phone / compact viewports)
    this.el.spread?.addEventListener('scroll', () => this._syncScrollSlider(), { passive: true });
    this.el.artImg?.addEventListener('load', () => this._syncScrollSlider());
    window.addEventListener('resize', () => {
      if (this.isOpen) this._syncScrollSlider();
    });

    if (this.el.sliderTrack && this.el.sliderThumb) {
      let dragging = false;
      const scrollFromClientY = (clientY) => {
        const spread = this.el.spread;
        const track = this.el.sliderTrack;
        const thumb = this.el.sliderThumb;
        if (!spread || !track || !thumb) return;
        const maxScroll = spread.scrollHeight - spread.clientHeight;
        if (maxScroll <= 0) return;
        const rect = track.getBoundingClientRect();
        const thumbH = thumb.offsetHeight || 36;
        const usable = Math.max(1, rect.height - thumbH - 4);
        const rel = Math.max(0, Math.min(1, (clientY - rect.top - thumbH * 0.5 - 2) / usable));
        spread.scrollTop = rel * maxScroll;
      };

      this.el.sliderTrack.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dragging = true;
        this.el.sliderTrack.classList.add('dragging');
        try {
          this.el.sliderTrack.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer capture error
        }
        scrollFromClientY(e.clientY);
      });

      this.el.sliderTrack.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        e.preventDefault();
        scrollFromClientY(e.clientY);
      });

      const endDrag = (e) => {
        if (!dragging) return;
        dragging = false;
        this.el.sliderTrack.classList.remove('dragging');
        try {
          this.el.sliderTrack.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
      };
      this.el.sliderTrack.addEventListener('pointerup', endDrag);
      this.el.sliderTrack.addEventListener('pointercancel', endDrag);
    }

    // Keyboard navigation while storybook is open
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        this.stopAutoPlay();
        if (this.currentIndex < HANUKKAH_STORY_SCENES.length - 1) this.next();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        this.stopAutoPlay();
        this.prev();
      }
    });
  }

  open(startIndex = 0) {
    if (!this.el.backdrop) return;
    this.preloadImages();
    this._turnSeq++;
    if (this._turnOutTimer) { clearTimeout(this._turnOutTimer); this._turnOutTimer = null; }
    if (this._turnInTimer) { clearTimeout(this._turnInTimer); this._turnInTimer = null; }
    this.isTransitioning = false;
    this.el.artImg?.classList.remove('content-swapping');
    this.el.pageRight?.classList.remove('content-swapping-next', 'content-swapping-prev');
    this.isOpen = true;
    this.currentIndex = Math.max(0, Math.min(HANUKKAH_STORY_SCENES.length - 1, startIndex));
    this.stopAutoPlay();
    this._renderScene(this.currentIndex, 0, true);

    this.el.backdrop.classList.remove('hidden');
    // Trigger CSS open animation on next frame & measure scroll slider
    requestAnimationFrame(() => {
      this.el.backdrop.classList.add('open');
      this._syncScrollSlider();
    });
    window.setTimeout(() => this._syncScrollSlider(), 120);

    this.sfx?.playClothRustle?.();
    this.sfx?.playChime?.(587.3);
    this._startEmbers();
    this.onOpen?.(this.currentIndex);
  }

  close() {
    if (!this.isOpen || !this.el.backdrop) return;
    this._turnSeq++;
    if (this._turnOutTimer) { clearTimeout(this._turnOutTimer); this._turnOutTimer = null; }
    if (this._turnInTimer) { clearTimeout(this._turnInTimer); this._turnInTimer = null; }
    this.isTransitioning = false;
    this.el.artImg?.classList.remove('content-swapping');
    this.el.pageRight?.classList.remove('content-swapping-next', 'content-swapping-prev');
    this.isOpen = false;
    this.stopAutoPlay();
    this._stopEmbers();
    this.el.backdrop.classList.remove('open');
    this.sfx?.playClothRustle?.();

    window.setTimeout(() => {
      if (!this.isOpen) {
        this.el.backdrop.classList.add('hidden');
      }
    }, 340);

    this.onClose?.();
  }

  next() {
    if (this.currentIndex < HANUKKAH_STORY_SCENES.length - 1) {
      this.goTo(this.currentIndex + 1, 1);
    }
  }

  prev() {
    if (this.currentIndex > 0) {
      this.goTo(this.currentIndex - 1, -1);
    }
  }

  goTo(index, dir = 1) {
    const target = Math.max(0, Math.min(HANUKKAH_STORY_SCENES.length - 1, index));
    if (target === this.currentIndex) return;

    if (this._turnOutTimer) {
      clearTimeout(this._turnOutTimer);
      this._turnOutTimer = null;
    }
    if (this._turnInTimer) {
      clearTimeout(this._turnInTimer);
      this._turnInTimer = null;
    }

    const seq = ++this._turnSeq;
    const nextScene = HANUKKAH_STORY_SCENES[target];
    const readyPromise = nextScene ? this._ensureImageDecoded(nextScene.image) : Promise.resolve();
    const fadeCls = dir >= 0 ? 'content-swapping-next' : 'content-swapping-prev';

    this.isTransitioning = true;
    // Fade ONLY the inner painting & text nodes — outer folio, leather frame, parchment spread & gutter stay dead still!
    this.el.artImg?.classList.add('content-swapping');
    this.el.pageRight?.classList.remove('content-swapping-next', 'content-swapping-prev');
    this.el.pageRight?.classList.add(fadeCls);
    this.sfx?.playClothRustle?.();

    // Update pips & nav state immediately so navigation feels instant while inner content crossfades
    this._syncControlsOnly(target);

    const fadeDelay = new Promise((res) => {
      this._turnOutTimer = window.setTimeout(() => {
        this._turnOutTimer = null;
        res();
      }, 150);
    });

    Promise.all([fadeDelay, readyPromise]).then(() => {
      if (seq !== this._turnSeq || !this.isOpen) return;
      this.currentIndex = target;
      this._renderScene(target, dir, false);

      requestAnimationFrame(() => {
        if (seq !== this._turnSeq) return;
        this.el.artImg?.classList.remove('content-swapping');
        this.el.pageRight?.classList.remove('content-swapping-next', 'content-swapping-prev');
        this._turnInTimer = window.setTimeout(() => {
          this._turnInTimer = null;
          if (seq === this._turnSeq) {
            this.isTransitioning = false;
          }
        }, 170);
      });
    });
  }

  _syncControlsOnly(idx) {
    if (this.el.btnPrev) {
      this.el.btnPrev.disabled = idx === 0;
    }
    if (this.el.btnNext) {
      if (idx === HANUKKAH_STORY_SCENES.length - 1) {
        this.el.btnNext.innerHTML = 'Return to Room <span aria-hidden="true">✦</span>';
        this.el.btnNext.classList.add('finish');
      } else {
        this.el.btnNext.innerHTML = 'Next Scene <span aria-hidden="true">→</span>';
        this.el.btnNext.classList.remove('finish');
      }
    }
    if (this.pipButtons) {
      this.pipButtons.forEach((b, i) => {
        b.classList.toggle('active', i === idx);
        b.classList.toggle('visited', i < idx);
        b.setAttribute('aria-current', i === idx ? 'step' : 'false');
      });
    }
  }

  toggleAutoPlay() {
    if (this.autoPlaying) {
      this.stopAutoPlay();
    } else {
      this.startAutoPlay();
    }
  }

  startAutoPlay(intervalMs = 5600) {
    this.stopAutoPlay();
    this.autoPlaying = true;
    this._syncAutoBtn();
    this.autoTimer = window.setInterval(() => {
      if (!this.isOpen) {
        this.stopAutoPlay();
        return;
      }
      if (this.currentIndex < HANUKKAH_STORY_SCENES.length - 1) {
        this.goTo(this.currentIndex + 1, 1);
      } else {
        this.stopAutoPlay();
      }
    }, intervalMs);
  }

  stopAutoPlay() {
    this.autoPlaying = false;
    if (this.autoTimer) {
      clearInterval(this.autoTimer);
      this.autoTimer = null;
    }
    this._syncAutoBtn();
  }

  _syncAutoBtn() {
    if (!this.el.btnAuto) return;
    this.el.btnAuto.classList.toggle('active', this.autoPlaying);
    this.el.btnAuto.textContent = this.autoPlaying ? '❚❚ Pause' : '▶ Auto-Play';
    this.el.btnAuto.setAttribute('aria-pressed', String(this.autoPlaying));
  }

  _renderScene(idx, dir = 0, immediate = false) {
    const s = HANUKKAH_STORY_SCENES[idx];
    if (!s) return;

    if (this.el.artImg) {
      const nextUrl = this._imgUrl(s.image);
      if (this.el.artImg.getAttribute('src') !== nextUrl) {
        this.el.artImg.src = nextUrl;
      }
      this.el.artImg.alt = `${s.title} — illuminated illustration`;
      // Restart subtle Ken Burns motion cleanly on next frame without forcing synchronous layout reflow!
      this.el.artImg.classList.remove('ken-burns');
      requestAnimationFrame(() => {
        if (this.isOpen && this.currentIndex === idx) {
          this.el.artImg?.classList.add('ken-burns');
        }
      });
    }

    if (this.el.artGlow) {
      this.el.artGlow.style.background = `radial-gradient(ellipse at 50% 62%, ${s.glowTint} 0%, rgba(0, 0, 0, 0) 70%)`;
    }

    if (this.el.chapterBadge) this.el.chapterBadge.textContent = `Scene ${s.roman} · ${s.era}`;
    if (this.el.title) this.el.title.textContent = s.title;
    if (this.el.hebrew) this.el.hebrew.textContent = s.hebrew;
    if (this.el.caption) this.el.caption.textContent = s.caption;
    if (this.el.quote) this.el.quote.textContent = s.quote;
    if (this.el.source) this.el.source.textContent = `— ${s.source}`;
    if (this.el.pageNum) this.el.pageNum.textContent = `Folio ${idx + 1} of ${HANUKKAH_STORY_SCENES.length}`;

    this._syncControlsOnly(idx);

    if (immediate || this.embers.length === 0) {
      this._seedEmbers(s.emberCount);
    } else {
      this._adjustEmbers(s.emberCount);
    }
    if (this.el.spread) {
      this.el.spread.scrollTop = 0;
    }
    requestAnimationFrame(() => this._syncScrollSlider());
    if (!immediate) {
      this.onSceneChange?.(idx, s);
    }
  }

  _adjustEmbers(targetCount) {
    // Keep existing drifting embers alive across page turns (no jarring reset flash!)
    while (this.embers.length > targetCount) {
      this.embers.pop();
    }
    while (this.embers.length < targetCount) {
      this.embers.push({
        x: Math.random(),
        y: 0.75 + Math.random() * 0.25,
        r: 1.0 + Math.random() * 2.2,
        vy: 0.028 + Math.random() * 0.045,
        vx: (Math.random() - 0.5) * 0.018,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + Math.random() * 0.55,
      });
    }
  }

  _syncScrollSlider() {
    const spread = this.el.spread;
    const track = this.el.sliderTrack;
    const thumb = this.el.sliderThumb;
    if (!spread || !track || !thumb) return;
    const scrollH = spread.scrollHeight;
    const clientH = spread.clientHeight;
    const maxScroll = scrollH - clientH;
    if (clientH <= 0 || maxScroll <= 6) {
      track.classList.add('hidden');
      return;
    }
    track.classList.remove('hidden');
    const trackH = track.clientHeight || clientH;
    const ratio = clientH / scrollH;
    const thumbH = Math.max(36, Math.round(trackH * ratio));
    const usable = Math.max(1, trackH - thumbH - 4);
    const pct = Math.max(0, Math.min(1, spread.scrollTop / maxScroll));
    thumb.style.height = `${thumbH}px`;
    thumb.style.transform = `translateY(${Math.round(pct * usable)}px)`;
    track.setAttribute('aria-valuenow', String(Math.round(pct * 100)));
  }

  _seedEmbers(count) {
    this.embers = [];
    for (let i = 0; i < count; i++) {
      this.embers.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.0 + Math.random() * 2.2,
        vy: 0.028 + Math.random() * 0.045,
        vx: (Math.random() - 0.5) * 0.018,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + Math.random() * 0.55,
      });
    }
  }

  _startEmbers() {
    this._stopEmbers();
    this.lastEmberTime = performance.now();
    const tick = (now) => {
      if (!this.isOpen) return;
      const dt = Math.min(0.05, (now - this.lastEmberTime) / 1000);
      this.lastEmberTime = now;
      this._drawEmbers(dt, now * 0.001);
      this.emberRaf = requestAnimationFrame(tick);
    };
    this.emberRaf = requestAnimationFrame(tick);
  }

  _stopEmbers() {
    if (this.emberRaf) {
      cancelAnimationFrame(this.emberRaf);
      this.emberRaf = 0;
    }
  }

  _drawEmbers(dt, t) {
    const canvas = this.el.artCanvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    for (const p of this.embers) {
      p.y -= p.vy * dt;
      p.x += (p.vx + Math.sin(t * 1.4 + p.phase) * 0.012) * dt;
      if (p.y < -0.04) {
        p.y = 1.04;
        p.x = Math.random();
      }
      if (p.x < -0.04) p.x = 1.04;
      if (p.x > 1.04) p.x = -0.04;

      const flicker = 0.65 + 0.35 * Math.sin(t * 3.8 + p.phase);
      const fadeY = Math.sin(Math.max(0, Math.min(1, p.y)) * Math.PI);
      const a = p.alpha * flicker * fadeY;
      if (a <= 0.02) continue;

      const px = p.x * w;
      const py = p.y * h;
      const g = ctx.createRadialGradient(px, py, 0, px, py, p.r * 3.2);
      g.addColorStop(0, `rgba(255, 236, 172, ${a.toFixed(3)})`);
      g.addColorStop(0.45, `rgba(255, 182, 74, ${(a * 0.55).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 160, 40, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, p.r * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
