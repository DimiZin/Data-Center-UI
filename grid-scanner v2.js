/**
 * Grid Scanner Widget for Blogger
 * A sci-fi / industrial terminal HUD strip: black panel, orange frame,
 * a scanning beam that sweeps the whole panel and "activates" the node
 * grid as it passes. Built to sit in a Blogger sidebar or header gadget:
 * it fills whatever width its container gets and caps itself at 100px tall.
 *
 * ---------------------------------------------------------------------
 * USAGE (paste into a Blogger "HTML/JavaScript" gadget):
 *
 *   <div id="grid-scanner"></div>
 *   <script src="https://your-host/grid-scanner.js"></script>
 *   <script>
 *     new GridScanner(document.getElementById('grid-scanner'));
 *   </script>
 *
 * The container needs no styling — the widget applies sensible defaults
 * (width: 100%, height/max-height: 100px) unless you've already styled
 * it yourself, in which case your CSS wins.
 *
 * Feed it live data any time after creation:
 *   const scanner = new GridScanner(document.getElementById('grid-scanner'));
 *   scanner.setData({ connectionStatus: 'OFFLINE', latency: '—' });
 * ---------------------------------------------------------------------
 *
 * Design notes:
 * - Palette is used with intent, not decoration: primary (#f44336) is the
 *   "hot" / active accent — frame, corners, the scan beam. Secondary
 *   (#eab868) is the "structural" tone — bus lines, dividers, idle glow.
 *   Accent white is reserved for primary readouts so they stay legible.
 * - One signature motion: a beam sweeps the full panel and nodes flare as
 *   it crosses them, so the "scanning" idea reads directly from the name.
 *   Everything else (LED breathe, drifting packets) stays quiet on purpose.
 * - Respects prefers-reduced-motion: renders one static frame instead of
 *   looping if the visitor has that OS setting on.
 */
(function () {
  if (typeof window !== 'undefined' && window.GridScanner) return; // avoid re-declare if script is included twice

  class GridScanner {
    static FONT_STACK = '"Share Tech Mono","Consolas","Courier New",monospace';
    static FONT_LINK_ID = 'grid-scanner-font-link';
    static FONT_URL = 'https://fonts.googleapis.com/css2?family=Share+Tech+Mono&display=swap';

    constructor(container, config = {}) {
      if (!container) throw new Error('GridScanner: a container element is required');
      this.container = container;

      this.config = GridScanner.mergeConfig(
        {
          colors: {
            primary: '#f44336',
            secondary: '#eab868',
            accent: '#ffffff',
            background: '#000000'
          },
          animation: {
            animationSpeed: 1,
            sweepSpeed: 1,
            packetSpeed: 1,
            scanlines: true,
            loadFont: true
          },
          maxHeight: 100
        },
        config
      );

      this.reducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      this.canvas = document.createElement('canvas');
      this.ctx = this.canvas.getContext('2d');

      this.animationId = null;
      this.isVisible = true;
      this.startTime = null;
      this.t = 0;
      this.sweepX = -9999;
      this.width = 0;
      this.height = 0;
      this.dpr = 1;

      // Live data — safe to update at any time via setData()
      this.data = {
        connectionStatus: 'ONLINE',
        latency: '0.34ms',
        activeNodes: 84
      };

      this.nodes = [];
      this.packets = [];
      this.dotPattern = null;
      this.scanlinePattern = null;

      this.visibilityObserver = null;
      this.resizeObserver = null;

      this.init();
    }

    /** Shallow-safe merge: nested objects (colors/animation) are merged key by key. */
    static mergeConfig(defaults, overrides) {
      const out = { ...defaults };
      for (const key of Object.keys(overrides || {})) {
        const val = overrides[key];
        if (val && typeof val === 'object' && !Array.isArray(val)) {
          out[key] = { ...defaults[key], ...val };
        } else {
          out[key] = val;
        }
      }
      return out;
    }

    init() {
      this.applyContainerStyles();
      if (this.config.animation.loadFont) this.loadFont();

      this.canvas.style.display = 'block';
      this.canvas.style.width = '100%';
      this.canvas.style.height = '100%';
      this.container.appendChild(this.canvas);

      this.observeVisibility();
      this.observeResize();
      this.resize();

      if (this.reducedMotion) {
        this.update(0);
        this.render();
      } else {
        this.start();
      }
    }

    /** Fill/height defaults for a Blogger gadget; never overrides styles already set. */
    applyContainerStyles() {
      const s = this.container.style;
      if (!s.width) s.width = '100%';
      if (!s.height) s.height = `${this.config.maxHeight}px`;
      if (!s.maxHeight) s.maxHeight = `${this.config.maxHeight}px`;
      if (!s.display) s.display = 'block';
      if (!s.position) s.position = 'relative';
      if (!s.overflow) s.overflow = 'hidden';
      if (!s.background) s.background = this.config.colors.background;
    }

    loadFont() {
      if (document.getElementById(GridScanner.FONT_LINK_ID)) return;
      const link = document.createElement('link');
      link.id = GridScanner.FONT_LINK_ID;
      link.rel = 'stylesheet';
      link.href = GridScanner.FONT_URL;
      document.head.appendChild(link);
    }

    /** Merge in live values (e.g. a real ping time or status) at any point. */
    setData(partial) {
      Object.assign(this.data, partial);
    }

    resize() {
      const rect = this.container.getBoundingClientRect();
      this.width = Math.max(1, Math.round(rect.width));
      this.height = Math.max(1, Math.round(rect.height));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2); // cap DPR: crisp enough, cheaper on retina/mobile

      this.canvas.width = this.width * this.dpr;
      this.canvas.height = this.height * this.dpr;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      this.layout();
      this.buildOverlays();

      if (this.reducedMotion) this.render();
    }

    /** Recompute region boxes and node positions for the current width. */
    layout() {
      const w = this.width;
      const h = this.height;
      const pad = 8;
      const titleW = clamp(w * 0.24, 80, 150);
      const statusW = clamp(w * 0.2, 80, 130);
      const gap = 10;
      const networkW = Math.max(20, w - pad * 2 - titleW - statusW - gap * 2);

      this.regions = {
        title: { x: pad, w: titleW, h },
        network: { x: pad + titleW + gap, w: networkW, h },
        status: { x: w - pad - statusW, w: statusW, h }
      };

      const spacing = 34;
      const count = clamp(Math.floor(networkW / spacing), 4, 14);
      this.nodes = Array.from({ length: count }, (_, i) => ({
        x: this.regions.network.x + (networkW * (i + 0.5)) / count,
        phase: i * 1.7
      }));
    }

    /** Cache static textures (dot grid backdrop, CRT scanlines) as tiled patterns — cheap to reuse every frame. */
    buildOverlays() {
      const ctx = this.ctx;
      const { secondary, accent } = this.config.colors;

      const dot = document.createElement('canvas');
      dot.width = 16;
      dot.height = 16;
      const dctx = dot.getContext('2d');
      dctx.fillStyle = hexToRgba(secondary, 0.1);
      dctx.beginPath();
      dctx.arc(8, 8, 0.8, 0, Math.PI * 2);
      dctx.fill();
      this.dotPattern = ctx.createPattern(dot, 'repeat');

      if (this.config.animation.scanlines) {
        const line = document.createElement('canvas');
        line.width = 4;
        line.height = 4;
        const lctx = line.getContext('2d');
        lctx.fillStyle = hexToRgba(accent, 0.035);
        lctx.fillRect(0, 0, 4, 1);
        this.scanlinePattern = ctx.createPattern(line, 'repeat');
      } else {
        this.scanlinePattern = null;
      }
    }

    update(elapsedMs) {
      this.t = (elapsedMs / 1000) * this.config.animation.animationSpeed;

      // Sweep travels at a constant speed regardless of panel width, so it
      // feels the same in a narrow sidebar as in a wide header banner.
      const speedPxPerSec = 90 * this.config.animation.sweepSpeed;
      const travel = this.width + 80;
      const cycle = travel / Math.max(1, speedPxPerSec);
      this.sweepX = ((this.t / cycle) % 1) * travel - 40;

      if (!this.reducedMotion) {
        if (Math.random() < 0.015 && this.packets.length < 3) {
          this.packets.push({ progress: 0, speed: 0.1 + Math.random() * 0.1 });
        }
        for (const p of this.packets) p.progress += p.speed * 0.016 * this.config.animation.packetSpeed;
        this.packets = this.packets.filter((p) => p.progress <= 1);
      }
    }

    render() {
      const ctx = this.ctx;
      const { background } = this.config.colors;

      ctx.clearRect(0, 0, this.width, this.height);
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, this.width, this.height);

      if (this.dotPattern) {
        ctx.fillStyle = this.dotPattern;
        ctx.fillRect(0, 0, this.width, this.height);
      }

      if (!this.reducedMotion) this.drawSweep(ctx);

      this.drawNetworkRegion(ctx);
      this.drawTitleRegion(ctx);
      this.drawStatusRegion(ctx);
      if (this.width >= 260) this.drawBottomLabel(ctx);
      this.drawFrame(ctx);

      if (this.scanlinePattern) {
        ctx.fillStyle = this.scanlinePattern;
        ctx.fillRect(0, 0, this.width, this.height);
      }
    }

    drawSweep(ctx) {
      const { primary } = this.config.colors;
      const beamWidth = 40;

      const grad = ctx.createLinearGradient(this.sweepX - beamWidth, 0, this.sweepX + beamWidth, 0);
      grad.addColorStop(0, hexToRgba(primary, 0));
      grad.addColorStop(0.5, hexToRgba(primary, 0.16));
      grad.addColorStop(1, hexToRgba(primary, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);

      ctx.strokeStyle = hexToRgba(primary, 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(this.sweepX, 0);
      ctx.lineTo(this.sweepX, this.height);
      ctx.stroke();
    }

    drawNetworkRegion(ctx) {
      const r = this.regions.network;
      const { primary, secondary, accent } = this.config.colors;
      const busY = r.h * 0.58;

      // faint static grid guides — the "grid" in Grid Scanner
      ctx.strokeStyle = secondary;
      ctx.globalAlpha = 0.12;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const x = r.x + (r.w * i) / 4;
        ctx.beginPath();
        ctx.moveTo(x, r.h * 0.15);
        ctx.lineTo(x, r.h * 0.85);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // bus line
      ctx.strokeStyle = secondary;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(r.x, busY);
      ctx.lineTo(r.x + r.w, busY);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // nodes: quiet idle shimmer, flare when the sweep crosses them
      for (const node of this.nodes) {
        const idle = Math.sin(this.t * 1.1 + node.phase) * 0.15 + 0.55;
        const dist = Math.abs(this.sweepX - node.x);
        const flare = Math.max(0, 1 - dist / 46);
        const level = Math.min(1, idle + flare * 0.9);
        const rad = 2.2 + level * 3.2;

        const glow = ctx.createRadialGradient(node.x, busY, 0, node.x, busY, rad * 2.2);
        glow.addColorStop(0, hexToRgba(flare > 0.4 ? primary : secondary, level));
        glow.addColorStop(1, hexToRgba(primary, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(node.x, busY, rad * 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.8 + flare * 0.2;
        ctx.beginPath();
        ctx.arc(node.x, busY, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // packets drifting along the bus — ambient, independent of the sweep
      for (const p of this.packets) {
        const x = r.x + p.progress * r.w;
        const grad = ctx.createRadialGradient(x, busY, 0, x, busY, 5);
        grad.addColorStop(0, hexToRgba(accent, 0.85 * (1 - p.progress * 0.3)));
        grad.addColorStop(1, hexToRgba(secondary, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, busY, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawTitleRegion(ctx) {
      const r = this.regions.title;
      const { primary, secondary, accent } = this.config.colors;
      const iconSize = clamp(r.h - 20, 12, 20);
      const iconX = r.x;
      const iconY = r.h / 2 - iconSize / 2;

      // small crosshair glyph — echoes the frame's corner brackets at a smaller scale
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(iconX, iconY, iconSize, iconSize);
      ctx.beginPath();
      ctx.moveTo(iconX + iconSize / 2, iconY + 3);
      ctx.lineTo(iconX + iconSize / 2, iconY + iconSize - 3);
      ctx.moveTo(iconX + 3, iconY + iconSize / 2);
      ctx.lineTo(iconX + iconSize - 3, iconY + iconSize / 2);
      ctx.stroke();
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.arc(iconX + iconSize / 2, iconY + iconSize / 2, 1.6, 0, Math.PI * 2);
      ctx.fill();

      const textX = iconX + iconSize + 10;
      this.drawSpacedText(ctx, 'GRID SCANNER', textX, r.h / 2 - 3, Math.min(11, r.h * 0.16), accent, 1.4);
      this.drawText(ctx, 'SYS · MONITOR', textX, r.h / 2 + 11, 8, secondary, 0.85);
    }

    drawStatusRegion(ctx) {
      const r = this.regions.status;
      const { primary, secondary, accent } = this.config.colors;
      const isOnline = this.data.connectionStatus === 'ONLINE';
      const ledColor = isOnline ? secondary : primary;
      const breathe = this.reducedMotion ? 1 : Math.sin(this.t * 2.2) * 0.35 + 0.65;

      const ledX = r.x + 4;
      const ledY = r.h * 0.34;
      const glow = ctx.createRadialGradient(ledX, ledY, 0, ledX, ledY, 6);
      glow.addColorStop(0, hexToRgba(ledColor, breathe));
      glow.addColorStop(1, hexToRgba(ledColor, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(ledX, ledY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ledColor;
      ctx.beginPath();
      ctx.arc(ledX, ledY, 2, 0, Math.PI * 2);
      ctx.fill();

      this.drawText(ctx, this.data.connectionStatus, ledX + 10, ledY + 3, 10, accent);
      this.drawText(ctx, `LATENCY ${this.data.latency}`, r.x, r.h * 0.68, 9, secondary, 0.9);
      this.drawText(ctx, `NODES ${this.data.activeNodes}%`, r.x, r.h * 0.88, 9, secondary, 0.9);
    }

    drawBottomLabel(ctx) {
      this.drawText(ctx, 'GRID-04 · TERMINAL LINK ACTIVE', 12, this.height - 6, 7.5, this.config.colors.secondary, 0.5);
    }

    drawFrame(ctx) {
      const { primary, secondary } = this.config.colors;

      ctx.save();
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2;
      ctx.shadowColor = primary;
      ctx.shadowBlur = 5;
      ctx.strokeRect(1, 1, this.width - 2, this.height - 2);
      ctx.shadowBlur = 0;

      ctx.strokeStyle = secondary;
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 1;
      ctx.strokeRect(4.5, 4.5, this.width - 9, this.height - 9);
      ctx.restore();

      this.drawCorners(ctx);
    }

    drawCorners(ctx) {
      const { primary, secondary } = this.config.colors;
      const size = 14;
      const cut = 5;
      const corners = [
        { cx: 0, cy: 0, dx: 1, dy: 1 },
        { cx: this.width, cy: 0, dx: -1, dy: 1 },
        { cx: 0, cy: this.height, dx: 1, dy: -1 },
        { cx: this.width, cy: this.height, dx: -1, dy: -1 }
      ];

      for (const c of corners) {
        ctx.strokeStyle = primary;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(c.cx + c.dx * size, c.cy);
        ctx.lineTo(c.cx + c.dx * cut, c.cy);
        ctx.lineTo(c.cx, c.cy + c.dy * cut);
        ctx.lineTo(c.cx, c.cy + c.dy * size);
        ctx.stroke();

        ctx.strokeStyle = secondary;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(c.cx + c.dx * (size + 4), c.cy + c.dy * 2);
        ctx.lineTo(c.cx + c.dx * (size + 4), c.cy + c.dy * 8);
        ctx.stroke();
      }
    }

    drawText(ctx, text, x, y, size, color, alpha = 1) {
      ctx.font = `${size}px ${GridScanner.FONT_STACK}`;
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.fillText(text, x, y);
      ctx.globalAlpha = 1;
    }

    /** Manual letter-spacing — canvas has no reliable cross-browser letter-spacing property. */
    drawSpacedText(ctx, text, x, y, size, color, spacing = 1) {
      ctx.font = `${size}px ${GridScanner.FONT_STACK}`;
      ctx.fillStyle = color;
      let cx = x;
      for (const ch of text) {
        ctx.fillText(ch, cx, y);
        cx += ctx.measureText(ch).width + spacing;
      }
    }

    start() {
      if (this.animationId || this.reducedMotion) return;
      const animate = (time) => {
        if (this.startTime === null) this.startTime = time;
        this.update(time - this.startTime);
        this.render();
        this.animationId = requestAnimationFrame(animate);
      };
      this.animationId = requestAnimationFrame(animate);
    }

    stop() {
      if (this.animationId) {
        cancelAnimationFrame(this.animationId);
        this.animationId = null;
      }
    }

    observeVisibility() {
      if (typeof IntersectionObserver === 'undefined') return;
      if (this.visibilityObserver) this.visibilityObserver.disconnect();

      this.visibilityObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) this.isVisible = entry.isIntersecting;
          if (this.isVisible && !this.animationId) this.start();
          else if (!this.isVisible && this.animationId) this.stop();
        },
        { root: null, threshold: 0.1 }
      );
      this.visibilityObserver.observe(this.canvas);
    }

    observeResize() {
      if (typeof ResizeObserver === 'undefined') return;
      if (this.resizeObserver) this.resizeObserver.disconnect();

      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.container);
    }

    destroy() {
      this.stop();
      if (this.visibilityObserver) this.visibilityObserver.disconnect();
      if (this.resizeObserver) this.resizeObserver.disconnect();
      if (this.canvas && this.container.contains(this.canvas)) {
        this.container.removeChild(this.canvas);
      }
    }
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function hexToRgba(hex, alpha = 1) {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const n = parseInt(full, 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  if (typeof window !== 'undefined') {
    window.GridScanner = GridScanner;
  }
})();
