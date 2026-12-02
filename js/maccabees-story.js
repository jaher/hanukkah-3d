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
    audio: 'assets/audio/narration/scene1.mp3',
    caption:
      'King Antiochus IV Epiphanes of the Seleucid Empire marches into Jerusalem, desecrates the Holy Temple, and issues royal decrees banning Torah study, Shabbat, and Jewish observance.',
    quote: '“The king sent letters by messengers to Jerusalem and the towns of Judah, forbidding burnt offerings, sacrifices, and the keeping of the Sabbath.”',
    source: 'I Maccabees 1:44–45',
    glowTint: 'rgba(255, 146, 62, 0.24)',
    emberCount: 14,
    narrationCues: [
      { target: 'badge', start: 0.14, end: 0.68 },
      { target: 'title', start: 1.29, end: 2.78, text: 'The Decree of Antiochus IV' },
      { target: 'caption', start: 3.56, end: 6.41, text: 'King Antiochus IV Epiphanes of the Seleucid Empire' },
      { target: 'caption', start: 6.85, end: 7.99, text: 'marches into Jerusalem,' },
      { target: 'caption', start: 8.39, end: 9.67, text: 'desecrates the Holy Temple,' },
      { target: 'caption', start: 10.21, end: 12.61, text: 'and issues royal decrees banning Torah study,' },
      { target: 'caption', start: 12.92, end: 13.30, text: 'Shabbat,' },
      { target: 'caption', start: 13.72, end: 14.72, text: 'and Jewish observance.' },
      { target: 'quote', start: 15.43, end: 18.79, text: '“The king sent letters by messengers to Jerusalem and the towns of Judah,' },
      { target: 'quote', start: 19.35, end: 21.49, text: 'forbidding burnt offerings, sacrifices,' },
      { target: 'quote', start: 21.86, end: 22.86, text: 'and the keeping of the Sabbath.”' },
      { target: 'source', start: 23.70, end: 27.17, text: '— I Maccabees 1:44–45' },
    ],
  },
  {
    roman: 'II',
    era: '167 BCE · Modi’in',
    title: 'Mattathias & His Sons Refuse',
    hebrew: 'מתתיהו ובניו במודיעין',
    image: 'assets/textures/story/scene2_mattathias.jpg',
    audio: 'assets/audio/narration/scene2.mp3',
    caption:
      'In the Judean hills of Modi’in, the elder priest Mattathias refuses the king’s decree to bow to idols. Rallying his five sons beneath the olive trees, he raises the call to defend the Torah and flee to the hills.',
    quote: '“Let every one who is zealous for the Law and supports the covenant come out with me!”',
    source: 'I Maccabees 2:27',
    glowTint: 'rgba(255, 174, 78, 0.28)',
    emberCount: 18,
    narrationCues: [
      { target: 'badge', start: 0.14, end: 0.67 },
      { target: 'title', start: 1.21, end: 2.88, text: 'Mattathias & His Sons Refuse' },
      { target: 'caption', start: 3.63, end: 5.16, text: 'In the Judean hills of Modi’in,' },
      { target: 'caption', start: 5.64, end: 9.33, text: 'the elder priest Mattathias refuses the king’s decree to bow to idols.' },
      { target: 'caption', start: 10.00, end: 12.26, text: 'Rallying his five sons beneath the olive trees,' },
      { target: 'caption', start: 12.73, end: 15.79, text: 'he raises the call to defend the Torah and flee to the hills.' },
      { target: 'quote', start: 16.69, end: 20.51, text: '“Let every one who is zealous for the Law and supports the covenant come out with me!”' },
      { target: 'source', start: 21.21, end: 23.88, text: '— I Maccabees 2:27' },
    ],
  },
  {
    roman: 'III',
    era: '166–164 BCE · Judean Hills',
    title: 'Judah Maccabee & the Victory',
    hebrew: 'יהודה המכבי — מעטים ביד רבים',
    image: 'assets/textures/story/scene3_judah_maccabee.jpg',
    audio: 'assets/audio/narration/scene3.mp3',
    caption:
      'Guided by Judah “the Hammer” (HaMaccabi), the small band of faithful defenders outmaneuvers the vast Seleucid armies and war elephants across the mountain passes of Beth Horon and Emmaus, marching home to recapture Jerusalem.',
    quote: '“Victory in battle does not depend on the size of an army, for strength comes from Heaven.”',
    source: 'I Maccabees 3:19',
    glowTint: 'rgba(255, 198, 92, 0.30)',
    emberCount: 20,
    narrationCues: [
      { target: 'badge', start: 0.15, end: 0.71 },
      { target: 'title', start: 1.28, end: 2.73, text: 'Judah Maccabee & the Victory' },
      { target: 'caption', start: 3.52, end: 4.78, text: 'Guided by Judah “the Hammer”' },
      { target: 'caption', start: 5.26, end: 5.87, text: '(HaMaccabi),' },
      { target: 'caption', start: 6.44, end: 10.98, text: 'the small band of faithful defenders outmaneuvers the vast Seleucid armies and war elephants' },
      { target: 'caption', start: 11.21, end: 13.31, text: 'across the mountain passes of Beth Horon' },
      { target: 'caption', start: 13.62, end: 14.13, text: 'and Emmaus,' },
      { target: 'caption', start: 14.64, end: 16.59, text: 'marching home to recapture Jerusalem.' },
      { target: 'quote', start: 17.48, end: 20.07, text: '“Victory in battle does not depend on the size of an army,' },
      { target: 'quote', start: 20.68, end: 21.97, text: 'for strength comes from Heaven.”' },
      { target: 'source', start: 23.00, end: 25.69, text: '— I Maccabees 3:19' },
    ],
  },
  {
    roman: 'IV',
    era: '25 Kislev, 164 BCE · The Temple',
    title: 'Cleansing & Rededicating the Temple',
    hebrew: 'טיהור המקדש וחנוכת המזבח',
    image: 'assets/textures/story/scene4_temple_cleansing.jpg',
    audio: 'assets/audio/narration/scene4.mp3',
    caption:
      'Finding the sanctuary desolate, the Maccabees cleanse the courtyard, build a new altar of whole unhewn stones, forge a new seven-branched golden Menorah, and rededicate the House of God — Hanukkah, the Dedication.',
    quote: '“Early in the morning on the twenty-fifth day of the ninth month, Kislev, they offered sacrifice on the new altar of burnt offering.”',
    source: 'I Maccabees 4:52–53',
    glowTint: 'rgba(255, 206, 108, 0.34)',
    emberCount: 24,
    narrationCues: [
      { target: 'badge', start: 0.14, end: 0.72 },
      { target: 'title', start: 1.11, end: 2.78, text: 'Cleansing & Rededicating the Temple' },
      { target: 'caption', start: 3.58, end: 4.95, text: 'Finding the sanctuary desolate,' },
      { target: 'caption', start: 5.32, end: 6.90, text: 'the Maccabees cleanse the courtyard,' },
      { target: 'caption', start: 7.23, end: 9.53, text: 'build a new altar of whole unhewn stones,' },
      { target: 'caption', start: 10.06, end: 12.24, text: 'forge a new seven-branched golden Menorah,' },
      { target: 'caption', start: 12.64, end: 14.23, text: 'and rededicate the House of God —' },
      { target: 'caption', start: 14.93, end: 15.35, text: 'Hanukkah,' },
      { target: 'caption', start: 15.68, end: 16.39, text: 'the Dedication.' },
      { target: 'quote', start: 17.36, end: 20.38, text: '“Early in the morning on the twenty-fifth day of the ninth month, Kislev,' },
      { target: 'quote', start: 20.89, end: 23.67, text: 'they offered sacrifice on the new altar of burnt offering.”' },
      { target: 'source', start: 24.35, end: 28.08, text: '— I Maccabees 4:52–53' },
    ],
  },
  {
    roman: 'V',
    era: 'Eight Days of Light · Forever',
    title: 'The Miracle of the Cruse of Oil',
    hebrew: 'נס פך השמן — שמונת ימי החנוכה',
    image: 'assets/textures/story/scene5_oil_miracle.jpg',
    audio: 'assets/audio/narration/scene5.mp3',
    caption:
      'Searching the sanctuary, they find only a single small cruse of pure olive oil bearing the unbroken seal of the High Priest — enough for just one day. Miraculously, the Temple Menorah burns brightly for eight full days, inspiring the eight nights of Hanukkah for all generations.',
    quote: '“A miracle occurred with it, and they lit from it for eight days. The next year, they established these days as a festival of praise and thanksgiving.”',
    source: 'Talmud Bavli, Shabbat 21b · I Maccabees 4:59',
    glowTint: 'rgba(255, 214, 118, 0.42)',
    emberCount: 34,
    narrationCues: [
      { target: 'badge', start: 0.14, end: 0.72 },
      { target: 'title', start: 1.15, end: 2.76, text: 'The Miracle of the Cruse of Oil' },
      { target: 'caption', start: 3.52, end: 4.51, text: 'Searching the sanctuary,' },
      { target: 'caption', start: 4.76, end: 10.01, text: 'they find only a single small cruse of pure olive oil bearing the unbroken seal of the High Priest —' },
      { target: 'caption', start: 10.61, end: 11.95, text: 'enough for just one day.' },
      { target: 'caption', start: 12.72, end: 13.43, text: 'Miraculously,' },
      { target: 'caption', start: 13.78, end: 16.53, text: 'the Temple Menorah burns brightly for eight full days,' },
      { target: 'caption', start: 16.93, end: 19.85, text: 'inspiring the eight nights of Hanukkah for all generations.' },
      { target: 'quote', start: 20.60, end: 21.61, text: '“A miracle occurred with it,' },
      { target: 'quote', start: 22.08, end: 24.28, text: 'and they lit from it for eight days.' },
      { target: 'quote', start: 24.64, end: 27.87, text: 'The next year, they established these days as a festival of praise and thanksgiving.”' },
      { target: 'source', start: 28.66, end: 29.68, text: '— Talmud Bavli,' },
      { target: 'source', start: 29.94, end: 31.15, text: 'Shabbat 21b ·' },
      { target: 'source', start: 31.54, end: 34.30, text: 'I Maccabees 4:59' },
    ],
  },
];

// Narration is pre-recorded audio (one MP3 per scene); no speech synthesis.

function isSpokenWordToken(token) {
  return /[A-Za-z0-9&]/.test(token);
}

function spokenWordWeight(token) {
  const clean = token.replace(/^[^A-Za-z0-9&]+|[^A-Za-z0-9&]+$/g, '');
  if (!clean) return 0.5;
  if (clean === '&') return 1.15;
  if (clean === 'IV') return 2.8;
  if (clean === 'I') return 1.5;
  if (/^\d+:\d+[–-]\d+$/.test(clean)) return 8.8;
  if (/^\d+:\d+$/.test(clean)) return 5.8;
  if (/^\d+[a-z]$/i.test(clean)) return 4.2;

  const lower = clean.toLowerCase();
  const parts = lower.split(/[-’']+/).filter(Boolean);
  let syllables = 0;
  for (const part of parts) {
    const groups = part.match(/[aeiouy]+/g);
    let count = groups ? groups.length : 1;
    if (part.length > 3 && part.endsWith('e') && !part.endsWith('le') && count > 1) {
      count--;
    }
    syllables += Math.max(1, count);
  }
  const trailingPause = /[,;:—]$/.test(token) ? 0.35 : /[.!?]$/.test(token) ? 0.45 : 0;
  return syllables + 0.38 + trailingPause;
}

export class MaccabeesStoryBook {
  constructor({ version = '', sfx = null, onOpen = null, onClose = null, onSceneChange = null, onNarrationChange = null } = {}) {
    this.version = version;
    this.sfx = sfx;
    this.onOpen = onOpen;
    this.onClose = onClose;
    this.onSceneChange = onSceneChange;
    this.onNarrationChange = onNarrationChange;

    this.isOpen = false;
    this.currentIndex = 0;
    this.isTransitioning = false;
    this.autoPlaying = false;
    this.autoTimer = null;
    this.autoAdvanceTimer = null;

    // Pre-recorded narration audio (Helio voice, generated locally; one MP3 per scene)
    this.audioSupported = typeof window !== 'undefined' && typeof window.Audio !== 'undefined';
    this.audio = this.audioSupported ? new window.Audio() : null;
    if (this.audio) {
      this.audio.preload = 'auto';
      this.audio.addEventListener('playing', () => this._onAudioPlaying());
      this.audio.addEventListener('timeupdate', () => this._updateNarrationHighlight());
      this.audio.addEventListener('seeked', () => this._updateNarrationHighlight(true));
      this.audio.addEventListener('pause', () => this._updateNarrationHighlight(true));
      this.audio.addEventListener('ended', () => this._onAudioEnded());
      this.audio.addEventListener('error', () => this._onAudioError());
    }
    this._audioCache = new Map();
    this.voiceMuted = false;
    this.voiceState = 'idle'; // 'idle' | 'speaking' | 'paused'
    this.voiceChunkIndex = 0;
    this.voiceSceneIndex = 0;
    this._speechSeq = 0;
    this._speechStartWatchdog = null;
    this._speechAudioWorking = true;
    this._audioStarted = false;

    // Live read-along highlight state (synchronized to MP3 playback time)
    this._badgeCue = null;
    this._quoteRange = null;
    this._wordEntries = [];
    this._hlActiveIdx = -1;
    this._hlSpokenCount = 0;
    this._hlBadgeActive = false;
    this._hlQuoteActive = false;
    this._hlHasVisual = false;
    this._lastManualScrollAt = -Infinity;
    this._autoScrollTarget = null;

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
      quoteBlock: document.querySelector('#story-spread .story-quote-block'),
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
      voiceControls: document.getElementById('story-voice-controls'),
      btnVoicePlay: document.getElementById('story-voice-play'),
      voicePlayLabel: document.getElementById('story-voice-play-label'),
      btnVoiceMute: document.getElementById('story-voice-mute'),
    };

    this.embers = [];
    this.emberRaf = 0;
    this.lastEmberTime = 0;

    this.preloaded = false;
    this.imageCache = new Map();
    this._turnSeq = 0;
    this._bindEvents();
    this._buildPips();
    this._syncVoiceUI();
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
    this.el.btnVoicePlay?.addEventListener('click', () => this.toggleNarration());
    this.el.btnVoiceMute?.addEventListener('click', () => this.toggleVoiceMute());
    window.addEventListener('beforeunload', () => this.stopNarration());

    // Clicking outside the leather folio returns cleanly to the room
    this.el.backdrop.addEventListener('click', (e) => {
      if (e.target === this.el.backdrop) {
        this.close();
      }
    });

    // Live vertical golden sliding bar synced with #story-spread scrolling (for Fold / phone / compact viewports)
    this.el.spread?.addEventListener('scroll', () => this._syncScrollSlider(), { passive: true });
    this.el.spread?.addEventListener('wheel', () => { this._lastManualScrollAt = performance.now(); }, { passive: true });
    this.el.spread?.addEventListener('touchstart', () => { this._lastManualScrollAt = performance.now(); }, { passive: true });
    this.el.artImg?.addEventListener('load', () => this._syncScrollSlider());
    window.addEventListener('resize', () => {
      if (this.isOpen) this._syncScrollSlider();
    });

    if (this.el.sliderTrack && this.el.sliderThumb) {
      let dragging = false;
      const scrollFromClientY = (clientY) => {
        this._lastManualScrollAt = performance.now();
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
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        this.toggleVoiceMute();
      }
    });
  }

  // --- Voice Narration Engine (pre-recorded MP3 per scene, synced with Scene Turns & Auto-Play) ---

  _ensureAudioPreloaded(relPath) {
    if (!this.audioSupported || !relPath) return;
    const url = this._imgUrl(relPath);
    if (this._audioCache.has(url)) return;
    const a = new window.Audio();
    a.preload = 'auto';
    a.src = url;
    try {
      a.load();
    } catch {
      // Ignore preload errors; playback will surface them
    }
    this._audioCache.set(url, a);
  }

  _preloadNarration() {
    for (const s of HANUKKAH_STORY_SCENES) {
      this._ensureAudioPreloaded(s.audio);
    }
  }

  _onAudioPlaying() {
    this._audioStarted = true;
    this._speechAudioWorking = true;
    if (this._speechStartWatchdog) {
      clearTimeout(this._speechStartWatchdog);
      this._speechStartWatchdog = null;
    }
    this._updateNarrationHighlight(true);
  }

  _onAudioEnded() {
    if (!this.isOpen || this.voiceState !== 'speaking') return;
    if (this._speechStartWatchdog) {
      clearTimeout(this._speechStartWatchdog);
      this._speechStartWatchdog = null;
    }
    const seq = this._speechSeq;
    this.voiceState = 'idle';
    this.voiceChunkIndex = 0;
    this._clearNarrationHighlight();
    this._syncVoiceUI();
    this.onNarrationChange?.(false);
    this._onSceneNarrationComplete(seq);
  }

  _onAudioError() {
    if (!this.isOpen || this.voiceState !== 'speaking') return;
    if (this._speechStartWatchdog) {
      clearTimeout(this._speechStartWatchdog);
      this._speechStartWatchdog = null;
    }
    // Audio file failed to load/play (e.g. missing file) -> keep Auto-Play flowing on its timer
    this._speechAudioWorking = false;
    this.voiceState = 'idle';
    this._clearNarrationHighlight();
    this._syncVoiceUI();
    this.onNarrationChange?.(false);
    if (this.autoPlaying) {
      this._scheduleTimedAutoPlay();
    }
  }

  _armAudioWatchdog(seq) {
    if (this._speechStartWatchdog) clearTimeout(this._speechStartWatchdog);
    this._audioStarted = false;
    this._speechStartWatchdog = window.setTimeout(() => {
      if (seq !== this._speechSeq || this._audioStarted) return;
      // Environment without working audio playback (e.g. headless browser) -> keep Auto-Play flowing cleanly!
      this._speechAudioWorking = false;
      this.voiceState = 'idle';
      this._clearNarrationHighlight();
      this._syncVoiceUI();
      this.onNarrationChange?.(false);
      if (this.autoPlaying) {
        this._scheduleTimedAutoPlay();
      }
    }, 4500);
  }

  isNarrating() {
    return this.voiceState === 'speaking';
  }

  getNarrationState() {
    return {
      supported: this.audioSupported,
      state: this.voiceState,
      muted: this.voiceMuted,
      selectedVoiceURI: '',
      voiceCount: 0,
      sceneIndex: this.voiceSceneIndex,
      chunkIndex: this.voiceChunkIndex,
      autoPlaying: this.autoPlaying,
    };
  }

  toggleVoiceMute() {
    this.setVoiceMuted(!this.voiceMuted);
  }

  setVoiceMuted(muted) {
    this.voiceMuted = Boolean(muted);
    if (this.voiceMuted) {
      this.stopNarration();
      if (this.autoPlaying) {
        this._scheduleTimedAutoPlay();
      }
    } else if (this.isOpen) {
      this._clearTimedAutoPlay();
      this.speakScene(this.currentIndex, 0);
    }
    this._syncVoiceUI();
  }

  toggleNarration() {
    if (!this.audioSupported) return;
    if (this.voiceMuted) {
      this.setVoiceMuted(false);
      return;
    }
    if (this.voiceState === 'speaking') {
      this.pauseNarration();
    } else if (this.voiceState === 'paused') {
      this.resumeNarration();
    } else {
      this.speakScene(this.currentIndex, 0);
    }
  }

  pauseNarration() {
    if (!this.audioSupported || this.voiceState !== 'speaking') return;
    this._speechSeq++;
    this._clearSpeechTimers();
    try {
      this.audio.pause();
    } catch {
      // Ignore browser pause errors
    }
    this.voiceState = 'paused';
    this._updateNarrationHighlight(true);
    this._syncVoiceUI();
    this.onNarrationChange?.(false);
  }

  resumeNarration() {
    if (!this.audioSupported || this.voiceMuted || !this.isOpen) return;
    if (this.voiceSceneIndex === this.currentIndex && this.audio) {
      // Resume the paused scene recording where it left off
      const seq = this._speechSeq;
      this.voiceState = 'speaking';
      this._updateNarrationHighlight(true);
      this._syncVoiceUI();
      this.onNarrationChange?.(true);
      this._armAudioWatchdog(seq);
      try {
        const p = this.audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (seq === this._speechSeq) this._onAudioError();
          });
        }
      } catch {
        if (seq === this._speechSeq) this._onAudioError();
      }
      return;
    }
    this.speakScene(this.currentIndex, 0);
  }

  stopNarration() {
    this._speechSeq++;
    this._clearSpeechTimers();
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch {
        // Ignore
      }
    }
    const wasSpeaking = this.voiceState === 'speaking';
    this.voiceState = 'idle';
    this.voiceChunkIndex = 0;
    this._clearNarrationHighlight();
    this._syncVoiceUI();
    if (wasSpeaking) {
      this.onNarrationChange?.(false);
    }
  }

  speakScene(idx = this.currentIndex, startChunk = 0) {
    if (!this.audioSupported || this.voiceMuted || !this.isOpen) return false;
    const scene = HANUKKAH_STORY_SCENES[idx];
    if (!scene || !scene.audio) return false;

    const seq = ++this._speechSeq;
    this._clearSpeechTimers();
    try {
      this.audio.pause();
    } catch {
      // Ignore
    }

    this.voiceSceneIndex = idx;
    this.voiceChunkIndex = 0;
    this.voiceState = 'speaking';
    this._syncVoiceUI();
    this.onNarrationChange?.(true);

    this.audio.src = this._imgUrl(scene.audio);
    this._armAudioWatchdog(seq);
    try {
      const p = this.audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (seq === this._speechSeq) this._onAudioError();
        });
      }
    } catch {
      if (seq === this._speechSeq) this._onAudioError();
    }
    return true;
  }

  _onSceneNarrationComplete(seq) {
    if (!this.autoPlaying || !this.isOpen || seq !== this._speechSeq) return;
    if (this.currentIndex < HANUKKAH_STORY_SCENES.length - 1) {
      this.autoAdvanceTimer = window.setTimeout(() => {
        this.autoAdvanceTimer = null;
        if (!this.autoPlaying || !this.isOpen) return;
        this.goTo(this.currentIndex + 1, 1);
      }, 1050);
    } else {
      this.stopAutoPlay();
    }
  }

  _clearSpeechTimers() {
    if (this._speechStartWatchdog) {
      clearTimeout(this._speechStartWatchdog);
      this._speechStartWatchdog = null;
    }
    if (this.autoAdvanceTimer) {
      clearTimeout(this.autoAdvanceTimer);
      this.autoAdvanceTimer = null;
    }
  }

  _syncVoiceUI() {
    const isSpeaking = this.voiceState === 'speaking';
    const isPaused = this.voiceState === 'paused';

    if (this.el.btnVoicePlay) {
      this.el.btnVoicePlay.classList.toggle('speaking', isSpeaking);
      this.el.btnVoicePlay.classList.toggle('muted', this.voiceMuted);
      this.el.btnVoicePlay.setAttribute('aria-pressed', String(isSpeaking));
    }
    if (this.el.voicePlayLabel) {
      if (this.voiceMuted) {
        this.el.voicePlayLabel.textContent = 'Voice Off';
      } else if (isSpeaking) {
        this.el.voicePlayLabel.textContent = 'Pause Voice';
      } else if (isPaused) {
        this.el.voicePlayLabel.textContent = 'Resume';
      } else {
        this.el.voicePlayLabel.textContent = 'Listen';
      }
    }
    if (this.el.btnVoiceMute) {
      this.el.btnVoiceMute.classList.toggle('muted', this.voiceMuted);
      this.el.btnVoiceMute.innerHTML = this.voiceMuted
        ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none"></polygon><line x1="22" y1="9" x2="16" y2="15"></line><line x1="16" y1="9" x2="22" y2="15"></line></svg>'
        : '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none"></polygon><path d="M15.5 8.5a5 5 0 0 1 0 7"></path><path d="M18.8 5.8a9 9 0 0 1 0 12.4"></path></svg>';
      this.el.btnVoiceMute.setAttribute('aria-pressed', String(this.voiceMuted));
      this.el.btnVoiceMute.setAttribute('aria-label', this.voiceMuted ? 'Unmute narration voice' : 'Mute narration voice');
      this.el.btnVoiceMute.title = this.voiceMuted ? 'Unmute narration voice (M)' : 'Mute narration voice (M)';
    }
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
    this._preloadNarration();
    if (!this.voiceMuted && this.audioSupported) {
      this.speakScene(this.currentIndex, 0);
    } else {
      this._syncVoiceUI();
    }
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
    this.stopNarration();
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

    // Stop previous scene's voice cleanly before turning the page
    this.stopNarration();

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
    this._autoIntervalMs = intervalMs;
    this._syncAutoBtn();

    if (this.audioSupported && !this.voiceMuted) {
      // Advance each page naturally after narration completes!
      if (this.voiceState === 'paused') {
        this.resumeNarration();
      } else if (this.voiceState !== 'speaking') {
        this.speakScene(this.currentIndex, 0);
      }
    } else {
      this._scheduleTimedAutoPlay();
    }
  }

  _scheduleTimedAutoPlay() {
    this._clearTimedAutoPlay();
    const intervalMs = this._autoIntervalMs || 5600;
    this.autoTimer = window.setInterval(() => {
      if (!this.isOpen || !this.autoPlaying) {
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

  _clearTimedAutoPlay() {
    if (this.autoTimer) {
      clearInterval(this.autoTimer);
      this.autoTimer = null;
    }
  }

  stopAutoPlay() {
    this.autoPlaying = false;
    this._clearTimedAutoPlay();
    if (this.autoAdvanceTimer) {
      clearTimeout(this.autoAdvanceTimer);
      this.autoAdvanceTimer = null;
    }
    this._syncAutoBtn();
  }

  _syncAutoBtn() {
    if (!this.el.btnAuto) return;
    this.el.btnAuto.classList.toggle('active', this.autoPlaying);
    this.el.btnAuto.textContent = this.autoPlaying ? '❚❚ Pause' : '▶ Auto-Play';
    this.el.btnAuto.setAttribute('aria-pressed', String(this.autoPlaying));
  }

  // --- Synchronized Read-Along Text Highlighting ---

  _buildSceneHighlightTimeline(scene) {
    this._clearNarrationHighlight();
    this._badgeCue = null;
    this._quoteRange = null;
    this._wordEntries = [];
    this._hlActiveIdx = -1;
    this._hlSpokenCount = 0;
    this._hlBadgeActive = false;
    this._hlQuoteActive = false;
    this._hlHasVisual = false;

    const targetMap = {
      title: this.el.title,
      caption: this.el.caption,
      quote: this.el.quote,
      source: this.el.source,
    };

    const cues = Array.isArray(scene?.narrationCues) ? scene.narrationCues : [];
    if (!cues.length) {
      if (this.el.title) this.el.title.textContent = scene.title;
      if (this.el.caption) this.el.caption.textContent = scene.caption;
      if (this.el.quote) this.el.quote.textContent = scene.quote;
      if (this.el.source) this.el.source.textContent = `— ${scene.source}`;
      return;
    }

    const frags = {
      title: document.createDocumentFragment(),
      caption: document.createDocumentFragment(),
      quote: document.createDocumentFragment(),
      source: document.createDocumentFragment(),
    };
    const hasContent = { title: false, caption: false, quote: false, source: false };

    let quoteMin = Infinity;
    let quoteMax = -Infinity;

    for (const cue of cues) {
      if (cue.target === 'badge') {
        this._badgeCue = { start: cue.start, end: cue.end };
        continue;
      }
      const frag = frags[cue.target];
      if (!frag || !cue.text) continue;

      if (cue.target === 'quote' || cue.target === 'source') {
        if (cue.start < quoteMin) quoteMin = cue.start;
        if (cue.end > quoteMax) quoteMax = cue.end;
      }

      if (hasContent[cue.target]) {
        frag.appendChild(document.createTextNode(' '));
      }
      hasContent[cue.target] = true;

      // Split cue text into whitespace and non-whitespace tokens without altering a single character
      const tokens = cue.text.split(/(\s+)/);
      const cueWords = [];
      for (const tok of tokens) {
        if (!tok) continue;
        if (/^\s+$/.test(tok) || !isSpokenWordToken(tok)) {
          frag.appendChild(document.createTextNode(tok));
        } else {
          const span = document.createElement('span');
          span.className = 'story-word';
          span.textContent = tok;
          frag.appendChild(span);
          cueWords.push({ el: span, text: tok, weight: spokenWordWeight(tok) });
        }
      }

      if (cueWords.length > 0) {
        const totalWeight = cueWords.reduce((sum, w) => sum + w.weight, 0) || 1;
        const dur = Math.max(0.05, cue.end - cue.start);
        let cursor = cue.start;
        for (let i = 0; i < cueWords.length; i++) {
          const w = cueWords[i];
          const wStart = cursor;
          const wEnd = i === cueWords.length - 1 ? cue.end : cursor + (w.weight / totalWeight) * dur;
          cursor = wEnd;
          this._wordEntries.push({
            target: cue.target,
            el: w.el,
            text: w.text,
            start: wStart,
            end: wEnd,
          });
        }
      }
    }

    for (const [key, container] of Object.entries(targetMap)) {
      if (!container) continue;
      container.textContent = '';
      if (hasContent[key]) {
        container.appendChild(frags[key]);
      } else if (key === 'source') {
        container.textContent = `— ${scene.source}`;
      } else if (scene[key]) {
        container.textContent = scene[key];
      }
    }

    if (quoteMin < quoteMax) {
      this._quoteRange = { start: quoteMin, end: quoteMax };
    }
  }

  _clearNarrationHighlight() {
    if (!this._hlHasVisual && this._hlActiveIdx === -1 && this._hlSpokenCount === 0 && !this._hlBadgeActive && !this._hlQuoteActive) {
      this.el.pageRight?.classList.remove('narration-paused');
      return;
    }
    this.el.chapterBadge?.classList.remove('is-reading');
    this.el.quoteBlock?.classList.remove('is-reading');
    this.el.pageRight?.classList.remove('narration-paused');
    for (const entry of this._wordEntries) {
      entry.el.classList.remove('is-current', 'is-spoken');
    }
    this._hlActiveIdx = -1;
    this._hlSpokenCount = 0;
    this._hlBadgeActive = false;
    this._hlQuoteActive = false;
    this._hlHasVisual = false;
    this._autoScrollTarget = null;
  }

  _updateNarrationHighlight(force = false) {
    if (!this.isOpen || this.voiceMuted || this.voiceState === 'idle' || this.voiceSceneIndex !== this.currentIndex || !this._wordEntries.length) {
      if (this._hlHasVisual) this._clearNarrationHighlight();
      return;
    }

    const t = this.audio ? this.audio.currentTime : 0;
    const isPaused = this.voiceState === 'paused';
    this.el.pageRight?.classList.toggle('narration-paused', isPaused);

    const badgeActive = Boolean(this._badgeCue && t >= this._badgeCue.start - 0.04 && t <= this._badgeCue.end + 0.14);
    if (force || badgeActive !== this._hlBadgeActive) {
      this._hlBadgeActive = badgeActive;
      this.el.chapterBadge?.classList.toggle('is-reading', badgeActive);
    }

    const quoteActive = Boolean(this._quoteRange && t >= this._quoteRange.start - 0.06 && t <= this._quoteRange.end + 0.16);
    if (force || quoteActive !== this._hlQuoteActive) {
      this._hlQuoteActive = quoteActive;
      this.el.quoteBlock?.classList.toggle('is-reading', quoteActive);
    }

    // Find current word & number of completed words at audio time t
    const entries = this._wordEntries;
    let activeIdx = -1;
    let spokenCount = 0;

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const nextStart = i + 1 < entries.length ? entries[i + 1].start : Infinity;
      const tailEnd = Math.min(e.end + 0.06, nextStart);
      if (t >= e.start - 0.03 && t < tailEnd) {
        activeIdx = i;
        spokenCount = i;
        break;
      }
      if (t >= tailEnd) {
        spokenCount = i + 1;
      } else {
        break;
      }
    }

    // When paused right inside a breath gap between words, hold the most recently spoken word visibly
    if (isPaused && activeIdx === -1 && spokenCount > 0 && spokenCount <= entries.length) {
      activeIdx = spokenCount - 1;
      spokenCount = activeIdx;
    }

    if (force || activeIdx !== this._hlActiveIdx || spokenCount !== this._hlSpokenCount) {
      // Clear previous active word
      if (this._hlActiveIdx >= 0 && this._hlActiveIdx < entries.length && this._hlActiveIdx !== activeIdx) {
        entries[this._hlActiveIdx].el.classList.remove('is-current');
      }

      // Sync spoken trail cleanly (handles forward playback, rewind, or seek)
      if (spokenCount > this._hlSpokenCount) {
        for (let i = this._hlSpokenCount; i < spokenCount; i++) {
          entries[i].el.classList.add('is-spoken');
          entries[i].el.classList.remove('is-current');
        }
      } else if (spokenCount < this._hlSpokenCount) {
        for (let i = spokenCount; i < entries.length; i++) {
          entries[i].el.classList.remove('is-spoken', 'is-current');
        }
      }

      // Activate current word
      if (activeIdx >= 0 && activeIdx < entries.length) {
        const curEl = entries[activeIdx].el;
        curEl.classList.remove('is-spoken');
        curEl.classList.add('is-current');
        if (!isPaused && (force || activeIdx !== this._hlActiveIdx)) {
          this._ensureWordVisible(curEl);
        }
      }

      this._hlActiveIdx = activeIdx;
      this._hlSpokenCount = spokenCount;
    }

    this._hlHasVisual = badgeActive || quoteActive || activeIdx >= 0 || spokenCount > 0 || isPaused;
  }

  _ensureWordVisible(wordEl) {
    const spread = this.el.spread;
    if (!spread || !wordEl) return;
    const maxScroll = spread.scrollHeight - spread.clientHeight;
    if (maxScroll <= 8) {
      this._autoScrollTarget = null;
      return;
    }
    // Respect user scrolling or dragging the golden slider
    if (performance.now() - this._lastManualScrollAt < 3500) {
      this._autoScrollTarget = null;
      return;
    }

    const spreadRect = spread.getBoundingClientRect();
    const wordRect = wordEl.getBoundingClientRect();
    const padTop = 36;
    const padBottom = 44;
    if (wordRect.top >= spreadRect.top + padTop && wordRect.bottom <= spreadRect.bottom - padBottom) {
      return;
    }
    const targetTop = spread.scrollTop + (wordRect.top - spreadRect.top) - spreadRect.height * 0.38;
    const clamped = Math.max(0, Math.min(maxScroll, targetTop));
    if (Math.abs(clamped - spread.scrollTop) > 6) {
      this._autoScrollTarget = clamped;
    }
  }

  _stepAutoScroll(dt) {
    if (this._autoScrollTarget === null) return;
    const spread = this.el.spread;
    if (!spread || performance.now() - this._lastManualScrollAt < 3500) {
      this._autoScrollTarget = null;
      return;
    }
    const maxScroll = Math.max(0, spread.scrollHeight - spread.clientHeight);
    const target = Math.max(0, Math.min(maxScroll, this._autoScrollTarget));
    const diff = target - spread.scrollTop;
    if (Math.abs(diff) <= 1.5) {
      spread.scrollTop = target;
      this._autoScrollTarget = null;
    } else {
      spread.scrollTop += diff * Math.min(1, Math.max(0.18, dt * 11));
    }
  }

  getHighlightState() {
    const active = this._hlActiveIdx >= 0 ? this._wordEntries[this._hlActiveIdx] : null;
    return {
      activeWord: active ? active.text : null,
      activeTarget: active ? active.target : null,
      activeIndex: this._hlActiveIdx,
      spokenWords: this._hlSpokenCount,
      totalWords: this._wordEntries.length,
      badgeReading: this._hlBadgeActive,
      quoteReading: this._hlQuoteActive,
      paused: this.voiceState === 'paused',
    };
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
    if (this.el.hebrew) this.el.hebrew.textContent = s.hebrew;
    this._buildSceneHighlightTimeline(s);
    if (this.el.pageNum) this.el.pageNum.textContent = `Folio ${idx + 1} of ${HANUKKAH_STORY_SCENES.length}`;

    this._syncControlsOnly(idx);

    if (immediate || this.embers.length === 0) {
      this._seedEmbers(s.emberCount);
    } else {
      this._adjustEmbers(s.emberCount);
    }
    if (this.el.spread) {
      this._autoScrollTarget = null;
      this.el.spread.scrollTop = 0;
    }
    requestAnimationFrame(() => this._syncScrollSlider());
    if (!immediate) {
      if (!this.voiceMuted && this.audioSupported) {
        this.speakScene(idx, 0);
      }
      if (idx + 1 < HANUKKAH_STORY_SCENES.length) {
        this._ensureAudioPreloaded(HANUKKAH_STORY_SCENES[idx + 1].audio);
      }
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
      this._updateNarrationHighlight();
      this._stepAutoScroll(dt);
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
