// Signature PEBBLEWAKE Ice Memory engine.
// Maintains a 2D condition grid storing melted pebble wakes ("polish"),
// scraped frost-powder rims, and transient wet heat. Renders both the
// high-craft procedural pebbled ice backdrop (with vintage Loch Cairn crest
// and painted 4-ring house) and the persistent glossy sapphire melt wakes.

import {
  BACK_X,
  CENTER_Y,
  FGZ_END_X,
  FGZ_START_X,
  HOG_X,
  HOUSE_COLORS,
  HOUSE_R_12,
  HOUSE_R_4,
  HOUSE_R_8,
  HOUSE_R_BUTTON,
  ICE_BOTTOM,
  ICE_H,
  ICE_LEFT,
  ICE_RIGHT,
  ICE_TOP,
  ICE_W,
  TEE_X,
  TEE_Y,
} from './config.js';

const CELL_SIZE = 10;
const GRID_W = Math.ceil(ICE_W / CELL_SIZE);
const GRID_H = Math.ceil(ICE_H / CELL_SIZE);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class IceSheet {
  constructor() {
    this.gridW = GRID_W;
    this.gridH = GRID_H;
    this.polish = new Float32Array(GRID_W * GRID_H);
    this.frost = new Float32Array(GRID_W * GRID_H);
    this.heat = new Float32Array(GRID_W * GRID_H);
    this.wakeStrokes = [];

    this.backdropCanvas = document.createElement('canvas');
    this.backdropCanvas.width = ICE_W;
    this.backdropCanvas.height = ICE_H;
    this.backdropCtx = this.backdropCanvas.getContext('2d');

    this.wakeCanvas = document.createElement('canvas');
    this.wakeCanvas.width = ICE_W;
    this.wakeCanvas.height = ICE_H;
    this.wakeCtx = this.wakeCanvas.getContext('2d');

    this.paintBackdrop();
  }

  resetEnd() {
    this.polish.fill(0);
    this.frost.fill(0);
    this.heat.fill(0);
    this.wakeStrokes.length = 0;
    this.wakeCtx.clearRect(0, 0, ICE_W, ICE_H);
  }

  paintBackdrop() {
    const ctx = this.backdropCtx;
    const rng = mulberry32(18940417);

    // Base glacial blue-white ice surface with cool edge falloff.
    const baseGrad = ctx.createLinearGradient(0, 0, 0, ICE_H);
    baseGrad.addColorStop(0, '#cfe3f0');
    baseGrad.addColorStop(0.14, '#e3f0f8');
    baseGrad.addColorStop(0.5, '#edf6fb');
    baseGrad.addColorStop(0.86, '#e1eef7');
    baseGrad.addColorStop(1, '#c8deec');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, ICE_W, ICE_H);

    // Subtle warm lantern wash hitting the near rails from overhead lamps.
    const lampPositions = [180, 560, 960];
    for (const lx of lampPositions) {
      const topPool = ctx.createRadialGradient(lx, 0, 12, lx, 0, 210);
      topPool.addColorStop(0, 'rgba(255, 224, 152, 0.22)');
      topPool.addColorStop(1, 'rgba(255, 224, 152, 0)');
      ctx.fillStyle = topPool;
      ctx.fillRect(lx - 220, 0, 440, 220);

      const botPool = ctx.createRadialGradient(lx, ICE_H, 12, lx, ICE_H, 210);
      botPool.addColorStop(0, 'rgba(255, 224, 152, 0.20)');
      botPool.addColorStop(1, 'rgba(255, 224, 152, 0)');
      ctx.fillStyle = botPool;
      ctx.fillRect(lx - 220, ICE_H - 220, 440, 220);
    }

    // Frozen crystal sheen bands along the ice sheet.
    for (let i = 0; i < 30; i++) {
      const x = rng() * ICE_W;
      const y = rng() * ICE_H;
      const w = 80 + rng() * 200;
      const h = 14 + rng() * 34;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(130,174,205,0.09)';
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.5, h * 0.5, (rng() - 0.5) * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle hairline frost veins buried beneath the top ice layer.
    ctx.strokeStyle = 'rgba(118, 162, 194, 0.14)';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 26; i++) {
      let vx = rng() * ICE_W;
      let vy = rng() * ICE_H;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      const segs = 3 + Math.floor(rng() * 5);
      for (let s = 0; s < segs; s++) {
        vx += (rng() - 0.45) * 48;
        vy += (rng() - 0.5) * 28;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }

    // Vintage Loch Cairn Pavilion crest frozen beneath the FGZ center ice.
    this.paintSubsurfaceCrest(ctx, (HOG_X + FGZ_END_X) * 0.5 - ICE_LEFT, CENTER_Y - ICE_TOP);

    // Painted regulation curling lines underneath the top pebble glaze.
    this.paintLinesAndHouse(ctx);

    // Fine pebble stipple droplets across the entire surface.
    for (let i = 0; i < 6400; i++) {
      const px = rng() * ICE_W;
      const py = rng() * ICE_H;
      const r = 0.65 + rng() * 1.15;
      ctx.fillStyle =
        rng() > 0.42
          ? `rgba(255, 255, 255, ${(0.22 + rng() * 0.24).toFixed(2)})`
          : `rgba(112, 152, 184, ${(0.08 + rng() * 0.11).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle frost accumulation tight against the cedar sideboards.
    const topFrost = ctx.createLinearGradient(0, 0, 0, 26);
    topFrost.addColorStop(0, 'rgba(244, 250, 255, 0.72)');
    topFrost.addColorStop(1, 'rgba(244, 250, 255, 0)');
    ctx.fillStyle = topFrost;
    ctx.fillRect(0, 0, ICE_W, 26);

    const botFrost = ctx.createLinearGradient(0, ICE_H, 0, ICE_H - 26);
    botFrost.addColorStop(0, 'rgba(244, 250, 255, 0.7)');
    botFrost.addColorStop(1, 'rgba(244, 250, 255, 0)');
    ctx.fillStyle = botFrost;
    ctx.fillRect(0, ICE_H - 26, ICE_W, 26);
  }

  paintSubsurfaceCrest(ctx, cx, cy) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#1b4f7c';
    ctx.fillStyle = '#1b4f7c';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Four-point Highland compass star.
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.beginPath();
      ctx.moveTo(0, -56);
      ctx.lineTo(10, -10);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -56);
      ctx.lineTo(-10, -10);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('LOCH CAIRN PAVILION', 0, -82);
    ctx.fillText('PEBBLEWAKE · EST. 1894', 0, 92);
    ctx.restore();
  }

  paintLinesAndHouse(ctx) {
    const cy = CENTER_Y - ICE_TOP;
    const hog = HOG_X - ICE_LEFT;
    const teeX = TEE_X - ICE_LEFT;
    const backX = BACK_X - ICE_LEFT;

    // Subtle icy blue tint across the Free Guard Zone area.
    ctx.fillStyle = 'rgba(28, 78, 122, 0.045)';
    ctx.fillRect(hog, 0, FGZ_END_X - FGZ_START_X, ICE_H);

    // Center line running full length of sheet.
    ctx.strokeStyle = 'rgba(32, 74, 110, 0.44)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(ICE_W, cy);
    ctx.stroke();

    // Faint longitudinal guide lines flanking center for visual speed cueing.
    ctx.save();
    ctx.setLineDash([7, 11]);
    ctx.strokeStyle = 'rgba(42, 92, 130, 0.14)';
    ctx.lineWidth = 1;
    for (const dy of [-114, 114]) {
      ctx.beginPath();
      ctx.moveTo(hog, cy + dy);
      ctx.lineTo(backX, cy + dy);
      ctx.stroke();
    }
    ctx.restore();

    // Painted 4-Ring Highland House (crisp high-contrast overhead target).
    const drawRing = (r, color) => {
      ctx.beginPath();
      ctx.arc(teeX, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    };

    // Subtle frosty outer bevel shadow under painted house rings.
    ctx.beginPath();
    ctx.arc(teeX, cy, HOUSE_R_12 + 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20, 62, 96, 0.2)';
    ctx.fill();

    drawRing(HOUSE_R_12, HOUSE_COLORS.ring12);
    drawRing(HOUSE_R_8, HOUSE_COLORS.ring8);
    drawRing(HOUSE_R_4, HOUSE_COLORS.ring4);
    drawRing(HOUSE_R_BUTTON, HOUSE_COLORS.button);

    // Hairline ring borders & subtle radial sheen.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1.2;
    for (const r of [HOUSE_R_12, HOUSE_R_8, HOUSE_R_4, HOUSE_R_BUTTON]) {
      ctx.beginPath();
      ctx.arc(teeX, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle ice glaze overlay inside the house so stones feel seated ON top of painted rings.
    const houseGlaze = ctx.createRadialGradient(teeX - 40, cy - 52, 18, teeX, cy, HOUSE_R_12 + 10);
    houseGlaze.addColorStop(0, 'rgba(255, 255, 255, 0.20)');
    houseGlaze.addColorStop(0.5, 'rgba(255, 255, 255, 0.05)');
    houseGlaze.addColorStop(1, 'rgba(20, 56, 88, 0.06)');
    ctx.beginPath();
    ctx.arc(teeX, cy, HOUSE_R_12, 0, Math.PI * 2);
    ctx.fillStyle = houseGlaze;
    ctx.fill();

    // Tee line across the house.
    ctx.strokeStyle = 'rgba(25, 58, 88, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(teeX, 0);
    ctx.lineTo(teeX, ICE_H);
    ctx.stroke();

    // Center crosshair inside house for effortless shot reading.
    ctx.strokeStyle = 'rgba(28, 62, 92, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(teeX - HOUSE_R_12 - 12, cy);
    ctx.lineTo(teeX + HOUSE_R_12 + 12, cy);
    ctx.stroke();

    // Near Hog Line (bold Highland crimson band).
    ctx.fillStyle = 'rgba(185, 45, 56, 0.84)';
    ctx.fillRect(hog - 5, 0, 10, ICE_H);
    ctx.fillStyle = 'rgba(255, 232, 232, 0.45)';
    ctx.fillRect(hog - 1, 0, 2, ICE_H);

    // Subtle distance tick chevrons along the FGZ edges.
    ctx.fillStyle = 'rgba(27, 79, 124, 0.32)';
    for (let x = hog + 68; x < FGZ_END_X - ICE_LEFT - 20; x += 82) {
      ctx.fillRect(x, 12, 3, 12);
      ctx.fillRect(x, ICE_H - 24, 3, 12);
    }

    // Back Line (navy-slate stripe tangent to 12-ft ring).
    ctx.fillStyle = 'rgba(26, 62, 94, 0.78)';
    ctx.fillRect(backX - 2.5, 0, 5, ICE_H);

    // Brass button pin right at (TEE_X, TEE_Y).
    ctx.beginPath();
    ctx.arc(teeX, cy, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = HOUSE_COLORS.brassPin;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#5a3d0a';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(teeX - 1, cy - 1, 1.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff5cf';
    ctx.fill();
  }

  cellIndex(gx, gy) {
    return gy * this.gridW + gx;
  }

  /**
   * Deposits a broom stroke into the 2D condition grid and paints its
   * luminous sapphire melt corridor + frosted scraped rims onto wakeCanvas.
   */
  depositSweep(x, y, dirX, dirY, intensity = 1, brushWidth = 22, chevronPhase = 0) {
    if (x < ICE_LEFT || x > ICE_RIGHT || y < ICE_TOP || y > ICE_BOTTOM) return;

    const mag = Math.hypot(dirX, dirY) || 1;
    const ux = dirX / mag;
    const uy = dirY / mag;
    const nx = -uy;
    const ny = ux;

    const localX = x - ICE_LEFT;
    const localY = y - ICE_TOP;

    // Update floating-point physics grid inside brush footprint.
    const rad = brushWidth + 14;
    const minGX = Math.max(0, Math.floor((localX - rad) / CELL_SIZE));
    const maxGX = Math.min(this.gridW - 1, Math.floor((localX + rad) / CELL_SIZE));
    const minGY = Math.max(0, Math.floor((localY - rad) / CELL_SIZE));
    const maxGY = Math.min(this.gridH - 1, Math.floor((localY + rad) / CELL_SIZE));

    for (let gy = minGY; gy <= maxGY; gy++) {
      for (let gx = minGX; gx <= maxGX; gx++) {
        const cx = (gx + 0.5) * CELL_SIZE;
        const cy = (gy + 0.5) * CELL_SIZE;
        const dist = Math.hypot(cx - localX, cy - localY);
        const idx = this.cellIndex(gx, gy);

        if (dist <= brushWidth * 0.95) {
          const core = 1 - dist / (brushWidth * 0.95);
          const delta = intensity * 0.14 * (0.45 + 0.55 * core);
          this.polish[idx] = Math.min(1, this.polish[idx] + delta);
          this.heat[idx] = Math.min(1, this.heat[idx] + intensity * 0.24);
        } else if (dist <= brushWidth + 12) {
          const rim = 1 - (dist - brushWidth * 0.95) / 13;
          this.frost[idx] = Math.min(1, this.frost[idx] + intensity * 0.08 * Math.max(0, rim));
        }
      }
    }

    // Paint silky-smooth persistent sapphire melt film onto wakeCanvas.
    const wctx = this.wakeCtx;
    const alpha = Math.min(0.32, 0.075 + intensity * 0.11);
    wctx.save();
    wctx.translate(localX, localY);
    wctx.rotate(Math.atan2(uy, ux));

    // Scraped frosted snow-powder border rims along both edges.
    wctx.fillStyle = `rgba(248, 253, 255, ${(alpha * 0.62).toFixed(3)})`;
    wctx.beginPath();
    wctx.ellipse(0, -brushWidth * 0.88, brushWidth * 0.42, 2.8, 0, 0, Math.PI * 2);
    wctx.ellipse(0, brushWidth * 0.88, brushWidth * 0.42, 2.8, 0, 0, Math.PI * 2);
    wctx.fill();

    // Inner gleaming wet sapphire melt film.
    const sheen = wctx.createLinearGradient(0, -brushWidth * 0.82, 0, brushWidth * 0.82);
    sheen.addColorStop(0, 'rgba(20, 118, 192, 0)');
    sheen.addColorStop(0.24, `rgba(20, 126, 204, ${(alpha * 0.72).toFixed(3)})`);
    sheen.addColorStop(0.5, `rgba(92, 212, 255, ${(alpha * 0.92).toFixed(3)})`);
    sheen.addColorStop(0.76, `rgba(20, 126, 204, ${(alpha * 0.72).toFixed(3)})`);
    sheen.addColorStop(1, 'rgba(20, 118, 192, 0)');
    wctx.fillStyle = sheen;
    wctx.beginPath();
    wctx.ellipse(0, 0, brushWidth * 0.56, brushWidth * 0.84, 0, 0, Math.PI * 2);
    wctx.fill();

    wctx.restore();

    // Retain compact point list for telemetry & AI corridor evaluation.
    const last = this.wakeStrokes[this.wakeStrokes.length - 1];
    if (!last || Math.hypot(last.x - x, last.y - y) > 10) {
      this.wakeStrokes.push({ x, y, intensity, nx, ny });
      if (this.wakeStrokes.length > 600) this.wakeStrokes.shift();
    }
  }

  /** Samples a smooth Catmull-Rom spline through sparse control points. */
  subdivideSpline(pts, samplesPerSeg = 14) {
    if (pts.length < 3) return pts;
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let s = 0; s < samplesPerSeg; s++) {
        const t = s / samplesPerSeg;
        const t2 = t * t;
        const t3 = t2 * t;
        out.push({
          x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
        });
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  /** Paints a smooth liquid-glass pre-carved wake curve with chevron glints. */
  paintWakeRibbon(controlPoints, intensity = 0.85, brushWidth = 21) {
    const dense = this.subdivideSpline(controlPoints, 18);
    // Update the physics condition grid along the spline cleanly.
    for (let i = 1; i < dense.length; i++) {
      const a = dense[i - 1];
      const b = dense[i];
      const localX = b.x - ICE_LEFT;
      const localY = b.y - ICE_TOP;
      const rad = brushWidth + 10;
      const minGX = Math.max(0, Math.floor((localX - rad) / CELL_SIZE));
      const maxGX = Math.min(this.gridW - 1, Math.floor((localX + rad) / CELL_SIZE));
      const minGY = Math.max(0, Math.floor((localY - rad) / CELL_SIZE));
      const maxGY = Math.min(this.gridH - 1, Math.floor((localY + rad) / CELL_SIZE));
      for (let gy = minGY; gy <= maxGY; gy++) {
        for (let gx = minGX; gx <= maxGX; gx++) {
          const dist = Math.hypot((gx + 0.5) * CELL_SIZE - localX, (gy + 0.5) * CELL_SIZE - localY);
          const idx = this.cellIndex(gx, gy);
          if (dist <= brushWidth * 0.92) {
            const core = 1 - dist / (brushWidth * 0.92);
            this.polish[idx] = Math.min(1, Math.max(this.polish[idx], intensity * (0.55 + 0.45 * core)));
          } else if (dist <= brushWidth + 9) {
            this.frost[idx] = Math.min(1, Math.max(this.frost[idx], intensity * 0.35));
          }
        }
      }
      if (i % 4 === 0) this.wakeStrokes.push({ x: b.x, y: b.y, intensity, nx: 0, ny: 1 });
    }

    // Draw seamless continuous layered strokes (zero banding / zero kinks!).
    const wctx = this.wakeCtx;
    const strokeCurve = (width, color, lineCap = 'round') => {
      wctx.save();
      wctx.beginPath();
      dense.forEach((pt, idx) => {
        const lx = pt.x - ICE_LEFT;
        const ly = pt.y - ICE_TOP;
        if (idx === 0) wctx.moveTo(lx, ly);
        else wctx.lineTo(lx, ly);
      });
      wctx.strokeStyle = color;
      wctx.lineWidth = width;
      wctx.lineCap = lineCap;
      wctx.lineJoin = 'round';
      wctx.stroke();
      wctx.restore();
    };

    const a = Math.max(0.28, Math.min(0.95, intensity));
    // Outer frosted scraped powder rims.
    strokeCurve(brushWidth * 2.02, `rgba(250, 254, 255, ${(a * 0.78).toFixed(3)})`);
    // Outer wet sapphire melt bevel.
    strokeCurve(brushWidth * 1.62, `rgba(18, 118, 198, ${(a * 0.42).toFixed(3)})`);
    // Mid luminous glacial cyan sheen.
    strokeCurve(brushWidth * 1.12, `rgba(48, 180, 240, ${(a * 0.46).toFixed(3)})`);
    // Crisp specular liquid-water center thread.
    strokeCurve(brushWidth * 0.38, `rgba(218, 249, 255, ${(a * 0.62).toFixed(3)})`);

    // Subtle rhythmic bristle chevron marks along the wake.
    wctx.save();
    wctx.strokeStyle = `rgba(232, 250, 255, ${(a * 0.56).toFixed(3)})`;
    wctx.lineWidth = 1.6;
    wctx.lineCap = 'round';
    for (let i = 4; i < dense.length - 3; i += 6) {
      const prev = dense[i - 1];
      const cur = dense[i];
      const ang = Math.atan2(cur.y - prev.y, cur.x - prev.x);
      wctx.save();
      wctx.translate(cur.x - ICE_LEFT, cur.y - ICE_TOP);
      wctx.rotate(ang);
      wctx.beginPath();
      wctx.moveTo(-4, -brushWidth * 0.46);
      wctx.lineTo(5, 0);
      wctx.lineTo(-4, brushWidth * 0.46);
      wctx.stroke();
      wctx.restore();
    }
    wctx.restore();
  }

  /** Slowly cools transient glint heat while keeping persistent polish intact! */
  step(dt) {
    const cool = dt * 0.24;
    for (let i = 0; i < this.heat.length; i++) {
      if (this.heat[i] > 0) {
        this.heat[i] = Math.max(0, this.heat[i] - cool);
      }
    }
  }

  sampleAt(x, y) {
    if (x < ICE_LEFT || x > ICE_RIGHT || y < ICE_TOP || y > ICE_BOTTOM) {
      return { polish: 0, frost: 0, heat: 0 };
    }
    const gx = Math.min(this.gridW - 1, Math.max(0, Math.floor((x - ICE_LEFT) / CELL_SIZE)));
    const gy = Math.min(this.gridH - 1, Math.max(0, Math.floor((y - ICE_TOP) / CELL_SIZE)));
    const idx = this.cellIndex(gx, gy);
    return {
      polish: this.polish[idx],
      frost: this.frost[idx],
      heat: this.heat[idx],
    };
  }

  /** Measures how much persistent melted Pebble Wake supports a candidate path. */
  evaluatePathPolish(points) {
    if (!points || points.length === 0) return { avg: 0, peak: 0, coveredRatio: 0, bonusFt: 0 };
    let sum = 0;
    let peak = 0;
    let covered = 0;
    for (const pt of points) {
      const s = this.sampleAt(pt.x, pt.y);
      sum += s.polish;
      if (s.polish > peak) peak = s.polish;
      if (s.polish >= 0.16) covered += 1;
    }
    const avg = sum / points.length;
    const coveredRatio = covered / points.length;
    const bonusFt = avg * 14.5;
    return { avg, peak, coveredRatio, bonusFt };
  }

  hasAnyWake() {
    return this.wakeStrokes.length > 0;
  }

  renderBackdrop(ctx) {
    ctx.drawImage(this.backdropCanvas, ICE_LEFT, ICE_TOP);
  }

  renderWakes(ctx) {
    ctx.save();
    ctx.drawImage(this.wakeCanvas, ICE_LEFT, ICE_TOP);
    ctx.restore();
  }
}
