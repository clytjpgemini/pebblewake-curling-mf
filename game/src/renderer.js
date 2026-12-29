// Museum-grade Canvas 2D overhead renderer for PEBBLEWAKE (Loch Cairn Pavilion).
// Renders oiled cedar sideboards, brass yardage plaques, wrought-iron amber
// lanterns, racked wooden brooms, rubber hack, stone waiting/catch trays,
// pebbled ice + persistent sapphire Pebble Wakes, dual trajectory preview arcs,
// sculpted granite stones with rotating handles, animated dual sweepers,
// impact shockwaves, frost shards, and the Golden Brass Biter Caliper.

import {
  BACK_X,
  CENTER_Y,
  CM_PER_PX,
  FGZ_END_X,
  FGZ_START_X,
  HACK_X,
  HOG_X,
  HOUSE_R_12,
  ICE_BOTTOM,
  ICE_LEFT,
  ICE_RIGHT,
  ICE_TOP,
  SHEET_H,
  SHEET_W,
  STONE_R,
  TEAMS,
  TEE_X,
  TEE_Y,
} from './config.js';

export class RinkRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.timberPattern = this.buildWoodgrainCanvas();
    this.graniteSpecks = this.generateGraniteSpecks();
  }

  buildWoodgrainCanvas() {
    const off = document.createElement('canvas');
    off.width = 240;
    off.height = 48;
    const c = off.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, 48);
    g.addColorStop(0, '#5a361d');
    g.addColorStop(0.5, '#3e2311');
    g.addColorStop(1, '#2b180b');
    c.fillStyle = g;
    c.fillRect(0, 0, 240, 48);
    for (let y = 2; y < 48; y += 3) {
      c.strokeStyle = y % 6 === 0 ? 'rgba(255,212,148,0.065)' : 'rgba(18,8,2,0.16)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(0, y);
      for (let x = 24; x <= 240; x += 24) {
        c.lineTo(x, y + Math.sin(x * 0.04 + y * 0.25) * 1.6);
      }
      c.stroke();
    }
    return this.ctx.createPattern(off, 'repeat');
  }

  generateGraniteSpecks() {
    const pts = [];
    for (let i = 0; i < 42; i++) {
      const a = (i * 2.39996) % (Math.PI * 2);
      const r = 10 + ((i * 7) % 10);
      pts.push({
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        s: 0.9 + (i % 3) * 0.45,
        light: i % 2 === 0,
      });
    }
    return pts;
  }

  render(state) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, SHEET_W, SHEET_H);

    this.drawTimberPavilion(ctx, state);
    state.ice.renderBackdrop(ctx);

    // Subtle FGZ brass highlight during the protected 5-rock opening window.
    if (state.fgzHighlight && state.phase === 'aim') {
      this.drawFgzIndicator(ctx);
    }

    // Persistent glossy sapphire Pebble Wakes frozen across the sheet.
    state.ice.renderWakes(ctx);

    // Dual predicted path preview (baseline dashed vs wake/swept live curve).
    if (state.phase === 'aim' && state.preview) {
      this.drawShotPreview(ctx, state.preview, state.currentTeam);
    }

    // Active shot trailing arc (shows dashed unswept baseline vs curved wake line).
    if (state.activeTrailCompare) {
      this.drawActiveTrailCompare(ctx, state.activeTrailCompare);
    }

    // Subtle stone slide ribbons on moving rocks.
    this.drawStoneTrails(ctx, state.stones);

    // Cast warm golden lantern glow softly onto the ice corners.
    this.drawLanternPools(ctx);

    // Delivery hack markers right inside left sheet apron.
    this.drawDeliveryHack(ctx);

    // Stones sitting in play (active), sorted so moving shooter draws crisp on top.
    const sorted = state.stones
      .filter((s) => s.active)
      .sort((a, b) => (a.isShooter ? 1 : 0) - (b.isShooter ? 1 : 0));

    for (const stone of sorted) {
      const isShotRock = state.scoreInfo && state.scoreInfo.shotRockId === stone.id;
      const isCounting = state.scoreInfo && state.scoreInfo.countingIds.includes(stone.id);
      this.drawGraniteStone(ctx, stone, {
        isShotRock: Boolean(isShotRock),
        isCounting: Boolean(isCounting) && (state.phase === 'measure' || state.phase === 'end_summary'),
      });
    }

    // Aiming stone poised in the hack ready for release.
    if (state.phase === 'aim' && state.hackStone) {
      this.drawGraniteStone(ctx, state.hackStone, { isShotRock: false, isCounting: false });
    }

    // Animated dual overhead sweepers flanking the live stone.
    if (state.sweep.sweeperVisible) {
      this.drawSweepers(ctx, state.sweep);
    }

    // Frost spray, impact shockwaves & granite collision shards.
    this.drawEffects(ctx, state.sweep.frostParticles, state.effects);

    // Golden Brass Biter Caliper pivoting from the Button pin on measurement.
    if (state.showCaliper && state.scoreInfo && state.scoreInfo.caliperPair) {
      this.drawBrassCaliper(ctx, state.scoreInfo.caliperPair, state.caliperProgress ?? 1);
    }

    // Wake boost tag rendered above stones so nothing ever occludes it.
    if (state.phase === 'aim' && state.preview && state.preview.wakeBonusFt >= 0.8) {
      this.drawWakeBoostTag(ctx, state.preview);
    }

    // Tactile floating rink callouts (never overlapping the house core!).
    if (state.callout) {
      this.drawCallout(ctx, state.callout);
    }

    // Drawn last so timber sideboards & brass lamps frame the sheet cleanly.
    this.drawSideboardHardware(ctx, state);
  }

  drawTimberPavilion(ctx, state) {
    // Full wooden frame underneath the sheet.
    ctx.fillStyle = this.timberPattern || '#3e2311';
    ctx.fillRect(0, 0, SHEET_W, SHEET_H);

    // Left apron: velvet-lined granite stone waiting trays.
    this.drawApronTrays(ctx, 8, 42, 58, 200, 'crimson', state.remaining.crimson, 'WAIT');
    this.drawApronTrays(ctx, 8, 312, 58, 200, 'amber', state.remaining.amber, 'WAIT');

    // Right apron: dark hunter-green cushioned bumper + knocked-out catch tray.
    ctx.fillStyle = '#183d2d';
    ctx.fillRect(ICE_RIGHT, ICE_TOP, 14, ICE_BOTTOM - ICE_TOP);
    ctx.strokeStyle = '#0b1e15';
    ctx.lineWidth = 2;
    ctx.strokeRect(ICE_RIGHT, ICE_TOP, 14, ICE_BOTTOM - ICE_TOP);

    ctx.fillStyle = '#22150c';
    ctx.fillRect(ICE_RIGHT + 18, ICE_TOP + 12, 42, ICE_BOTTOM - ICE_TOP - 24);
    ctx.strokeStyle = 'rgba(217, 178, 88, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(ICE_RIGHT + 18, ICE_TOP + 12, 42, ICE_BOTTOM - ICE_TOP - 24);

    // Draw removed stones resting inside the catch tray.
    const removed = state.stones.filter((s) => s.removed);
    removed.slice(0, 10).forEach((stone, idx) => {
      const col = idx % 1;
      const row = idx;
      const tx = ICE_RIGHT + 39 + col * 18;
      const ty = ICE_TOP + 36 + row * 41;
      if (ty < ICE_BOTTOM - 28) {
        this.drawMiniStone(ctx, tx, ty, stone.team, 13.5);
      }
    });

    // Subtle recessed drop shadow around the ice sheet border.
    ctx.strokeStyle = '#120a04';
    ctx.lineWidth = 4;
    ctx.strokeRect(ICE_LEFT - 2, ICE_TOP - 2, ICE_RIGHT - ICE_LEFT + 4, ICE_BOTTOM - ICE_TOP + 4);
  }

  drawApronTrays(ctx, x, y, w, h, teamId, count) {
    ctx.save();
    ctx.fillStyle = '#1b1109';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(217, 178, 88, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x, y, w, h);

    // Subtle felt interior lining.
    ctx.fillStyle = teamId === 'crimson' ? 'rgba(92, 20, 26, 0.52)' : 'rgba(98, 70, 10, 0.46)';
    ctx.fillRect(x + 3, y + 3, w - 6, h - 6);

    const cols = 2;
    for (let i = 0; i < count; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const sx = x + 17 + col * 24;
      const sy = y + 26 + row * 39;
      this.drawMiniStone(ctx, sx, sy, teamId, 11.2);
    }
    ctx.restore();
  }

  drawMiniStone(ctx, x, y, teamId, r) {
    const team = TEAMS[teamId];
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + 1.5, y + 2, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#6c737c';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, r * 0.68, 0, Math.PI * 2);
    ctx.fillStyle = team.ring;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, r * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = '#fff5e0';
    ctx.fill();
    ctx.restore();
  }

  drawSideboardHardware(ctx) {
    // Brass corner rivets and chamfered inner trim bars.
    ctx.strokeStyle = 'rgba(220, 182, 92, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ICE_LEFT, ICE_TOP);
    ctx.lineTo(ICE_RIGHT, ICE_TOP);
    ctx.moveTo(ICE_LEFT, ICE_BOTTOM);
    ctx.lineTo(ICE_RIGHT, ICE_BOTTOM);
    ctx.stroke();

    // Brass yardage plaques mounted along top & bottom timber rails.
    const plaques = [
      { x: HACK_X, label: 'HACK' },
      { x: HOG_X, label: 'HOG LINE' },
      { x: (FGZ_START_X + FGZ_END_X) * 0.5, label: 'FREE GUARD ZONE' },
      { x: TEE_X, label: 'TEE LINE' },
      { x: BACK_X, label: 'BACK' },
    ];
    for (const p of plaques) {
      this.drawBrassPlaque(ctx, p.x, 17, p.label);
      if (p.label !== 'FREE GUARD ZONE') {
        this.drawBrassPlaque(ctx, p.x, SHEET_H - 17, p.label);
      }
    }

    // Racked wooden Highland brooms resting in clear open timber rail space.
    this.drawRackedBroom(ctx, 742, 16, 0.03, '#a8222a');
    this.drawRackedBroom(ctx, 430, SHEET_H - 16, -0.025, '#c89212');

    // Wrought-iron warm amber pavilion lanterns mounted on the rails.
    const lamps = [
      { x: 224, y: 16 },
      { x: 646, y: 16 },
      { x: 1002, y: 16 },
      { x: 224, y: SHEET_H - 16 },
      { x: 646, y: SHEET_H - 16 },
      { x: 1002, y: SHEET_H - 16 },
    ];
    for (const lamp of lamps) {
      this.drawLantern(ctx, lamp.x, lamp.y);
    }
  }

  drawBrassPlaque(ctx, cx, cy, text) {
    ctx.save();
    ctx.font = 'bold 9.5px "Segoe UI", sans-serif';
    const w = Math.max(48, ctx.measureText(text).width + 16);
    const h = 16;
    const g = ctx.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
    g.addColorStop(0, '#ebd083');
    g.addColorStop(1, '#a97b28');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 3);
    ctx.fill();
    ctx.strokeStyle = '#3b2407';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#241505';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 0.5);
    ctx.restore();
  }

  drawRackedBroom(ctx, x, y, tilt, headColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.strokeStyle = '#c8a165';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-48, 0);
    ctx.lineTo(36, 0);
    ctx.stroke();
    ctx.fillStyle = headColor;
    ctx.beginPath();
    ctx.roundRect(30, -5.5, 16, 11, 2.5);
    ctx.fill();
    ctx.strokeStyle = '#1e1209';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  drawLantern(ctx, x, y) {
    ctx.save();
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 30);
    glow.addColorStop(0, 'rgba(255, 224, 128, 0.92)');
    glow.addColorStop(0.45, 'rgba(255, 180, 74, 0.35)');
    glow.addColorStop(1, 'rgba(255, 165, 50, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1d1610';
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffdf85';
    ctx.beginPath();
    ctx.arc(x, y, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawLanternPools(ctx) {
    const pools = [
      { x: 224, y: ICE_TOP },
      { x: 646, y: ICE_TOP },
      { x: 1002, y: ICE_TOP },
      { x: 224, y: ICE_BOTTOM },
      { x: 646, y: ICE_BOTTOM },
      { x: 1002, y: ICE_BOTTOM },
    ];
    ctx.save();
    for (const p of pools) {
      const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 125);
      g.addColorStop(0, 'rgba(255, 210, 120, 0.14)');
      g.addColorStop(1, 'rgba(255, 210, 120, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 125, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawDeliveryHack(ctx) {
    ctx.save();
    ctx.fillStyle = '#1d2228';
    ctx.strokeStyle = '#627180';
    ctx.lineWidth = 1.4;
    for (const offset of [-18, 18]) {
      ctx.beginPath();
      ctx.roundRect(HACK_X - 10, CENTER_Y + offset - 8, 18, 16, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d8b058';
      ctx.fillRect(HACK_X + 2, CENTER_Y + offset - 6, 3, 12);
      ctx.fillStyle = '#1d2228';
    }
    ctx.restore();
  }

  drawFgzIndicator(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(28, 92, 146, 0.5)';
    ctx.fillStyle = 'rgba(28, 92, 146, 0.08)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(FGZ_START_X + 6, ICE_TOP + 10, FGZ_END_X - FGZ_START_X - 12, ICE_BOTTOM - ICE_TOP - 20);
    ctx.setLineDash([]);
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(22, 68, 108, 0.84)';
    ctx.textAlign = 'center';
    ctx.fillText('FGZ ACTIVE · GUARDS PROTECTED (5-ROCK RULE)', (FGZ_START_X + FGZ_END_X) * 0.5, ICE_TOP + 27);
    ctx.restore();
  }

  drawShotPreview(ctx, preview, teamId) {
    const team = TEAMS[teamId];
    const base = preview.baseline;
    const live = preview.live;

    ctx.save();
    // 1. Dashed unswept fresh-pebble curl baseline.
    if (base && base.points.length > 1) {
      ctx.strokeStyle = 'rgba(32, 64, 92, 0.52)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      base.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2. Wake-adjusted / active curl prediction curve in glowing cyan-gold.
    if (live && live.points.length > 1) {
      ctx.strokeStyle = live.avgWake > 0.08 ? '#00a8e8' : team.ring;
      ctx.lineWidth = 3.2;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      live.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();

      // Arrowheads along the line showing turn direction clearly.
      for (let i = 10; i < live.points.length - 4; i += 16) {
        const a = live.points[i - 1];
        const b = live.points[i];
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(ang);
        ctx.fillStyle = live.avgWake > 0.08 ? '#6ce2ff' : team.ringHighlight;
        ctx.beginPath();
        ctx.moveTo(5, 0);
        ctx.lineTo(-4, -3.8);
        ctx.lineTo(-4, 3.8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Ghost stone landing reticle.
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(live.endX, live.endY, STONE_R, 0, Math.PI * 2);
      ctx.fillStyle = live.hitStone ? 'rgba(255, 224, 96, 0.25)' : 'rgba(255, 255, 255, 0.24)';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = live.hitStone ? '#ffd84d' : team.ring;
      ctx.stroke();
      ctx.setLineDash([]);

      if (live.hitStone) {
        ctx.beginPath();
        ctx.arc(live.hitStone.x, live.hitStone.y, STONE_R + 5, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffdf64';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawWakeBoostTag(ctx, preview) {
    const pts = preview.live && preview.live.points;
    if (!pts || pts.length < 12) return;
    const anchor = pts[Math.floor(pts.length * 0.28)];
    const tag = `WAKE BOOST · +${preview.wakeBonusFt.toFixed(1)}ft`;
    ctx.save();
    ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
    const tw = ctx.measureText(tag).width + 18;
    const bx = anchor.x;
    const by = anchor.y + 42;
    ctx.fillStyle = 'rgba(10, 44, 72, 0.9)';
    ctx.strokeStyle = '#6fe2ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bx - tw / 2, by - 10.5, tw, 21, 99);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d4f6ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, bx, by);
    ctx.restore();
  }

  drawActiveTrailCompare(ctx, cmp) {
    ctx.save();
    if (cmp.unswept && cmp.unswept.length > 1) {
      ctx.strokeStyle = 'rgba(24, 52, 82, 0.52)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      cmp.unswept.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      const end = cmp.unswept[cmp.unswept.length - 1];
      ctx.beginPath();
      ctx.arc(end.x, end.y, STONE_R * 0.85, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(24, 52, 82, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = 'bold 9.5px "Segoe UI", sans-serif';
      ctx.fillStyle = 'rgba(16, 44, 72, 0.86)';
      ctx.textAlign = 'center';
      ctx.fillText('UNSWEPT LINE', end.x - 14, end.y - STONE_R - 8);
    }
    ctx.restore();
  }

  drawStoneTrails(ctx, stones) {
    ctx.save();
    for (const s of stones) {
      if (!s.active || s.trail.length < 2) continue;
      if (s.speed < 25 && !s.isShooter) continue;
      const team = TEAMS[s.team];
      ctx.beginPath();
      s.trail.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.strokeStyle = s.isShooter ? 'rgba(255, 255, 255, 0.55)' : team.ring;
      ctx.lineWidth = s.isShooter ? 3 : 2;
      ctx.globalAlpha = 0.48;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawGraniteStone(ctx, stone, { isShotRock, isCounting }) {
    const team = TEAMS[stone.team];
    const { x, y, angle } = stone;
    ctx.save();
    ctx.translate(x, y);

    // Golden Shot-Rock marker halo beneath the closest stone to Button.
    if (isShotRock) {
      ctx.beginPath();
      ctx.arc(0, 0, STONE_R + 7, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffdc5e';
      ctx.lineWidth = 3.2;
      ctx.shadowColor = 'rgba(255, 210, 62, 0.85)';
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (isCounting) {
      ctx.beginPath();
      ctx.arc(0, 0, STONE_R + 5.5, 0, Math.PI * 2);
      ctx.strokeStyle = '#f2c961';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // Directional drop shadow grounding the stone on the glossy ice.
    ctx.beginPath();
    ctx.ellipse(3.5, 4.5, STONE_R + 1, STONE_R, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(12, 26, 40, 0.34)';
    ctx.fill();

    // Outer Ailsa granite bevel.
    const bodyGrad = ctx.createRadialGradient(-6, -6, 3, 0, 0, STONE_R);
    bodyGrad.addColorStop(0, '#8d96a1');
    bodyGrad.addColorStop(0.68, '#535b65');
    bodyGrad.addColorStop(1, '#2a3038');
    ctx.beginPath();
    ctx.arc(0, 0, STONE_R, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Subtle machined striking band gleam around perimeter.
    ctx.strokeStyle = 'rgba(225, 236, 248, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, STONE_R - 1.6, 0, Math.PI * 2);
    ctx.stroke();

    // Speckled granite grain texture.
    for (const sp of this.graniteSpecks) {
      ctx.fillStyle = sp.light ? 'rgba(230,238,245,0.28)' : 'rgba(22,26,32,0.34)';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Vivid team color collar (Crimson vs Amber-Gold) for crisp thumbnail clarity.
    const ringGrad = ctx.createRadialGradient(-4, -5, 2, 0, 0, STONE_R * 0.72);
    ringGrad.addColorStop(0, team.ringHighlight);
    ringGrad.addColorStop(0.62, team.ring);
    ringGrad.addColorStop(1, team.ringShadow);
    ctx.beginPath();
    ctx.arc(0, 0, STONE_R * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = ringGrad;
    ctx.fill();

    // Recessed ivory top dome inside team ring.
    ctx.beginPath();
    ctx.arc(0, 0, STONE_R * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = '#dce2e8';
    ctx.fill();

    // Rotating goose-neck handle indicating real angular velocity!
    ctx.save();
    ctx.rotate(angle);
    // Handle cast shadow.
    ctx.fillStyle = 'rgba(10, 12, 16, 0.42)';
    ctx.beginPath();
    ctx.roundRect(-10, -2.2, 23, 6.2, 3);
    ctx.fill();

    // Handle grip bar.
    ctx.fillStyle = team.handle;
    ctx.strokeStyle = '#20130c';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-11, -3.5, 22, 7, 3.5);
    ctx.fill();
    ctx.stroke();

    // Brass mounting bolt + highlight knob.
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(-6, 0, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  drawSweepers(ctx, sweep) {
    for (const sw of sweep.sweepers) {
      const team = TEAMS[sw.team];
      ctx.save();
      ctx.translate(sw.x, sw.y);
      ctx.rotate(sw.angle);

      // Soft cast shadow grounding the curler cleanly on the ice.
      ctx.beginPath();
      ctx.ellipse(2, 6, 16, 22, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10, 26, 42, 0.28)';
      ctx.fill();

      // Broom pole reaching decisively forward onto the melting sapphire lane.
      const reachY = sw.side * -(22 + sw.stroke * 8);
      const reachX = 18 + Math.abs(sw.stroke) * 4;
      ctx.strokeStyle = '#e8c47a';
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, sw.side * 10);
      ctx.lineTo(reachX, reachY);
      ctx.stroke();

      // Carbon broom pad sweeping perpendicular across the stone path.
      ctx.save();
      ctx.translate(reachX, reachY);
      ctx.rotate(Math.PI * 0.5);
      ctx.fillStyle = '#152536';
      ctx.strokeStyle = sweep.active ? '#79e7ff' : '#96adc0';
      ctx.lineWidth = sweep.active ? 2.2 : 1;
      ctx.beginPath();
      ctx.roundRect(-12, -4.8, 24, 9.6, 3.2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Curling slider/gripper boots in motion.
      ctx.fillStyle = '#1b1716';
      ctx.beginPath();
      ctx.ellipse(-7 + sw.stride * 7, -9, 7, 4.2, 0, 0, Math.PI * 2);
      ctx.ellipse(-7 - sw.stride * 7, 9, 7, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Broad club-sweater shoulders & extended sleeves.
      ctx.fillStyle = team.sweater;
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 18.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle Highland diagonal sash across back of club jersey.
      ctx.strokeStyle = 'rgba(255, 242, 208, 0.34)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-8, -11);
      ctx.lineTo(6, 12);
      ctx.stroke();

      // Extended arms gripping the broom shaft firmly.
      ctx.strokeStyle = team.sweater;
      ctx.lineWidth = 6.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2, sw.side * -13);
      ctx.lineTo(9, sw.side * -9);
      ctx.moveTo(-2, sw.side * 9);
      ctx.lineTo(2, sw.side * 2);
      ctx.stroke();

      ctx.fillStyle = '#241c18';
      ctx.beginPath();
      ctx.arc(9.5, sw.side * -9.5, 3.8, 0, Math.PI * 2);
      ctx.arc(2.5, sw.side * 1.5, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Head & classic Highland wool toque with crisp cream pom-pom.
      ctx.fillStyle = '#efc8a8';
      ctx.beginPath();
      ctx.arc(2.5, 0, 7.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = team.cap;
      ctx.beginPath();
      ctx.arc(0.5, 0, 7.8, Math.PI * 0.34, Math.PI * 1.66);
      ctx.fill();
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = team.trim;
      ctx.beginPath();
      ctx.arc(-5.6, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  drawEffects(ctx, frostParticles, effects) {
    ctx.save();
    for (const p of frostParticles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.tint;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const fx of effects) {
      const t = 1 - fx.life / fx.maxLife;
      if (fx.type === 'shockwave') {
        ctx.globalAlpha = (1 - t) * 0.92;
        ctx.strokeStyle = fx.color || '#fff4c4';
        ctx.lineWidth = Math.max(1, 5.5 * (1 - t));
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.r0 + t * fx.r1, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp secondary cyan frost ring.
        ctx.strokeStyle = '#6fe2ff';
        ctx.lineWidth = Math.max(1, 2.5 * (1 - t));
        ctx.beginPath();
        ctx.arc(fx.x, fx.y, fx.r0 + t * fx.r1 * 0.72, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.type === 'shard') {
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.save();
        ctx.translate(fx.x, fx.y);
        ctx.rotate(fx.rot);
        ctx.fillStyle = fx.color;
        ctx.beginPath();
        ctx.moveTo(fx.size * 1.4, 0);
        ctx.lineTo(-fx.size, -fx.size * 0.65);
        ctx.lineTo(-fx.size * 0.6, fx.size * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /**
   * Draws the gleaming Golden Brass Biter Caliper anchored at the Button pin,
   * comparing the two closest opposing stones (or highlighting the lone shot rock).
   */
  drawBrassCaliper(ctx, pair, progress = 1) {
    const p = Math.max(0, Math.min(1, progress));
    ctx.save();

    pair.forEach((entry, idx) => {
      const s = entry.stone;
      const dx = s.x - TEE_X;
      const dy = s.y - TEE_Y;
      const fullDist = Math.hypot(dx, dy);
      const dist = fullDist * p;
      const ang = Math.atan2(dy, dx);
      const isWinner = idx === 0;

      // Subtle dashed measurement orbit arc centered on the brass pin.
      ctx.beginPath();
      ctx.arc(TEE_X, TEE_Y, dist, 0, Math.PI * 2);
      ctx.strokeStyle = isWinner ? 'rgba(255, 224, 96, 0.78)' : 'rgba(240, 248, 255, 0.56)';
      ctx.lineWidth = isWinner ? 2.4 : 1.7;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Twin brass caliper arm sweeping outward to the stone center.
      ctx.save();
      ctx.translate(TEE_X, TEE_Y);
      ctx.rotate(ang);
      const armGrad = ctx.createLinearGradient(0, -4, 0, 4);
      armGrad.addColorStop(0, '#fff0ad');
      armGrad.addColorStop(0.5, '#d9aa3e');
      armGrad.addColorStop(1, '#7a5410');
      ctx.fillStyle = armGrad;
      ctx.strokeStyle = '#382306';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(0, -3.6, Math.max(12, dist), 7.2, 3);
      ctx.fill();
      ctx.stroke();

      // Etched millimeter ticks along the brass arm.
      ctx.strokeStyle = 'rgba(46, 28, 4, 0.65)';
      ctx.lineWidth = 1;
      for (let tx = 14; tx < dist - 8; tx += 12) {
        ctx.beginPath();
        ctx.moveTo(tx, -3.5);
        ctx.lineTo(tx, -0.5);
        ctx.stroke();
      }
      ctx.restore();

      // Exact cm brass tag pushed cleanly OUTSIDE the stone silhouette.
      const cmText = `${(fullDist * CM_PER_PX).toFixed(1)} cm`;
      const tagDist = fullDist + STONE_R + 36;
      const tx = Math.max(TEE_X - 180, Math.min(TEE_X + 180, TEE_X + Math.cos(ang) * tagDist));
      const ty = Math.max(ICE_TOP + 22, Math.min(ICE_BOTTOM - 22, TEE_Y + Math.sin(ang) * tagDist + (isWinner ? -12 : -4)));

      ctx.font = 'bold 12px Georgia, serif';
      const tw = ctx.measureText(cmText).width + 18;
      ctx.fillStyle = isWinner ? '#2c1804' : '#14202c';
      ctx.strokeStyle = isWinner ? '#ffe282' : '#d8e6f2';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(tx - tw / 2, ty - 12, tw, 24, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isWinner ? '#ffe99f' : '#eef6fc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cmText, tx, ty + 0.5);
    });

    // Brass hinge pivot cap centered precisely over the Button pin.
    ctx.beginPath();
    ctx.arc(TEE_X, TEE_Y, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = '#e7c160';
    ctx.fill();
    ctx.strokeStyle = '#3a2406';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(TEE_X, TEE_Y, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#3a2406';
    ctx.fill();

    ctx.restore();
  }

  drawCallout(ctx, callout) {
    ctx.save();
    ctx.font = 'bold 14px Georgia, serif';
    const text = callout.text;
    const sub = callout.sub || '';
    const tw = Math.max(ctx.measureText(text).width + 32, sub ? sub.length * 7 + 28 : 0);
    const h = sub ? 44 : 28;
    const x = Math.max(ICE_LEFT + 14, Math.min(ICE_RIGHT - tw - 14, callout.x - tw / 2));
    const y = Math.max(ICE_TOP + 12, Math.min(ICE_BOTTOM - h - 12, callout.y - h / 2));

    ctx.fillStyle = 'rgba(26, 17, 10, 0.9)';
    ctx.strokeStyle = '#e8c468';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, tw, h, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe99e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + tw / 2, y + (sub ? 15 : h / 2));
    if (sub) {
      ctx.font = 'bold 10.5px "Segoe UI", sans-serif';
      ctx.fillStyle = '#9fe9ff';
      ctx.fillText(sub, x + tw / 2, y + 32);
    }
    ctx.restore();
  }
}
