// Sweeping & Dual Overhead Sweepers controller.
// Tracks active sweeping intensity, broom heat/stamina, skip directives,
// frost-crystal spray particles, and synchronized kinematics for two top-down
// curlers gliding beside the active granite stone.

import { STONE_R } from './config.js';

export class SweepController {
  constructor() {
    this.active = false;
    this.intensity = 0;
    this.stamina = 1;
    this.phase = 0;
    this.call = 'READY';
    this.scrubEnergy = 0;
    this.frostParticles = [];
    this.sweeperVisible = false;
    this.sweepers = [
      { side: -1, x: 0, y: 0, angle: 0, stroke: 0, stride: 0, team: 'crimson', role: 'lead' },
      { side: 1, x: 0, y: 0, angle: 0, stroke: 0, stride: 0, team: 'crimson', role: 'second' },
    ];
  }

  resetForShot(teamId) {
    this.active = false;
    this.intensity = 0;
    this.stamina = 1;
    this.scrubEnergy = 0;
    this.call = 'CLEAN';
    this.sweeperVisible = true;
    for (const sw of this.sweepers) {
      sw.team = teamId;
    }
  }

  addScrubImpulse(amount) {
    this.scrubEnergy = Math.min(1, this.scrubEnergy + amount);
  }

  clear() {
    this.active = false;
    this.intensity = 0;
    this.sweeperVisible = false;
    this.call = 'READY';
  }

  update(dt, stone, wantSweep, iceSheet, allowAudioCallback) {
    this.updateParticles(dt);

    if (!stone || !stone.active || stone.speed < 12) {
      this.active = false;
      this.intensity = Math.max(0, this.intensity - dt * 5);
      this.sweeperVisible = false;
      this.call = 'WHOA!';
      return 0;
    }

    const dirX = stone.vx / stone.speed;
    const dirY = stone.vy / stone.speed;
    const nx = -dirY;
    const ny = dirX;

    this.scrubEnergy = Math.max(0, this.scrubEnergy - dt * 2.8);
    const wantsNow = wantSweep || this.scrubEnergy > 0.14;

    if (wantsNow && this.stamina > 0.04) {
      this.active = true;
      this.intensity = Math.min(1, this.intensity + dt * 7.5);
      this.stamina = Math.max(0, this.stamina - dt * 0.23);
      this.phase += dt * 19;
      this.call = this.intensity > 0.65 ? 'HURRY HARD!' : 'HARD!';
    } else {
      this.active = false;
      this.intensity = Math.max(0, this.intensity - dt * 6);
      this.stamina = Math.min(1, this.stamina + dt * 0.19);
      this.phase += dt * 5.2;
      this.call = stone.speed < 48 ? 'WHOA!' : 'CLEAN';
    }

    this.sweeperVisible = true;
    const travelAngle = Math.atan2(dirY, dirX);

    // Position two curlers flanking just ahead of the moving granite stone.
    for (const sw of this.sweepers) {
      const lateral = sw.side * (STONE_R + 27 + (this.active ? -4 : 6));
      const ahead = STONE_R + 26 + Math.sin(this.phase + sw.side * 0.4) * (this.active ? 7 : 2);
      sw.x = stone.x + dirX * ahead + nx * lateral;
      sw.y = stone.y + dirY * ahead + ny * lateral;
      sw.angle = travelAngle;
      sw.stroke = Math.sin(this.phase + (sw.side > 0 ? Math.PI * 0.85 : 0));
      sw.stride = Math.sin(this.phase * 0.45 + (sw.side > 0 ? 1.6 : 0));
    }

    // Deposit persistent melted Pebble Wake right ahead of the stone's running band.
    if (this.intensity > 0.18) {
      const sweepX = stone.x + dirX * (STONE_R + 17);
      const sweepY = stone.y + dirY * (STONE_R + 17);
      iceSheet.depositSweep(sweepX, sweepY, dirX, dirY, this.intensity, 21, this.phase);

      // Spawn glittering frost-crystal spray particles from the broom bristles.
      const count = this.intensity > 0.6 ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const sideSign = Math.random() > 0.5 ? 1 : -1;
        const speed = 26 + Math.random() * 58;
        this.frostParticles.push({
          x: sweepX + nx * (Math.random() - 0.5) * 20,
          y: sweepY + ny * (Math.random() - 0.5) * 20,
          vx: nx * sideSign * speed - dirX * (10 + Math.random() * 20),
          vy: ny * sideSign * speed - dirY * (10 + Math.random() * 20),
          life: 0.24 + Math.random() * 0.28,
          maxLife: 0.52,
          size: 1.5 + Math.random() * 2.4,
          tint: Math.random() > 0.35 ? '#eefaff' : '#7ae3ff',
        });
      }

      if (allowAudioCallback) allowAudioCallback(this.intensity, this.phase);
    }

    return this.intensity;
  }

  seedShowcasePose(stone, iceSheet) {
    if (!stone || !stone.active) return;
    const speed = Math.hypot(stone.vx, stone.vy) || 1;
    const dirX = stone.vx / speed;
    const dirY = stone.vy / speed;
    const nx = -dirY;
    const ny = dirX;
    const angle = Math.atan2(dirY, dirX);

    this.active = true;
    this.intensity = 0.96;
    this.stamina = 0.68;
    this.phase = 1.4;
    this.call = 'HURRY HARD!';
    this.sweeperVisible = true;

    for (const sw of this.sweepers) {
      sw.team = stone.team;
      const lateral = sw.side * (STONE_R + 24);
      const ahead = STONE_R + 26 + (sw.side < 0 ? 4 : -2);
      sw.x = stone.x + dirX * ahead + nx * lateral;
      sw.y = stone.y + dirY * ahead + ny * lateral;
      sw.angle = angle;
      sw.stroke = sw.side < 0 ? 0.85 : -0.7;
      sw.stride = sw.side < 0 ? 0.65 : -0.6;
    }

    const sweepX = stone.x + dirX * (STONE_R + 17);
    const sweepY = stone.y + dirY * (STONE_R + 17);
    iceSheet.depositSweep(sweepX, sweepY, dirX, dirY, 1, 22, this.phase);

    // Rich frost spray burst right at the reciprocating broom head.
    this.frostParticles.length = 0;
    for (let i = 0; i < 24; i++) {
      const s = i % 2 === 0 ? 1 : -1;
      const spread = 8 + (i % 7) * 5;
      this.frostParticles.push({
        x: sweepX + nx * s * spread + (dirX * ((i % 5) - 2) * 3.5),
        y: sweepY + ny * s * spread + (dirY * ((i % 5) - 2) * 3.5),
        vx: nx * s * (28 + (i % 4) * 14),
        vy: ny * s * (28 + (i % 4) * 14),
        life: 0.25 + (i % 5) * 0.06,
        maxLife: 0.55,
        size: 1.8 + (i % 3) * 0.9,
        tint: i % 3 === 0 ? '#79e4ff' : '#f4fcff',
      });
    }
  }

  updateParticles(dt) {
    for (let i = this.frostParticles.length - 1; i >= 0; i--) {
      const p = this.frostParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.frostParticles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.93;
      p.vy *= 0.93;
    }
  }
}
