// Match state machine, end progression, Hammer handoff, AI pacing, and
// deterministic ?shot= showcase presets for PEBBLEWAKE.
// Every preset builds real stones, real persistent IceSheet wakes, and live
// physics evaluation—no pre-baked images or faked overlays.

import { chooseAiShot } from './ai.js';
import {
  CENTER_Y,
  FIXED_DT,
  FGZ_PROTECTED_SHOTS,
  RELEASE_X,
  STONE_R,
  STONES_PER_TEAM,
  TEE_X,
  TEE_Y,
  opposingTeam,
} from './config.js';
import { IceSheet } from './ice.js';
import {
  anyStoneMoving,
  createStone,
  launchVelocity,
  predictShotPath,
  stepPhysics,
} from './physics.js';
import { evaluateHouseScore, resolveShotRules, snapshotFgzGuards } from './rules.js';
import { SweepController } from './sweep.js';

export class CurlingMatch {
  constructor(audio) {
    this.audio = audio;
    this.ice = new IceSheet();
    this.sweep = new SweepController();

    this.mode = 'classic6';
    this.difficulty = 'skip';
    this.totalEnds = 6;
    this.end = 1;
    this.scores = { crimson: 0, amber: 0 };
    this.hammer = 'amber';
    this.currentTeam = 'crimson';
    this.remaining = { crimson: STONES_PER_TEAM, amber: STONES_PER_TEAM };
    this.endHistory = [];

    this.stones = [];
    this.nextStoneId = 1;
    this.shooter = null;
    this.fgzSnapshot = [];
    this.shotsThrownInEnd = 0;

    this.phase = 'title'; // title | aim | delivering | settling | measure | end_summary | match_over
    this.aimAngle = -0.06;
    this.weight = 0.485;
    this.turn = 1;
    this.preview = null;
    this.activeTrailCompare = null;

    this.effects = [];
    this.callout = null;
    this.calloutTimer = 0;
    this.scoreInfo = evaluateHouseScore([], this.hammer);
    this.showCaliper = false;
    this.caliperProgress = 0;
    this.endSummary = null;

    this.aiPlan = null;
    this.aiThinkTimer = 0;
    this.measureTimer = 0;
    this.settleTimer = 0;
    this.paused = false;

    this.refreshPreview();
  }

  isHumanTurn() {
    if (this.mode === 'hotseat' || this.mode === 'practice') return true;
    return this.currentTeam === 'crimson';
  }

  startMatch(mode = 'classic6', difficulty = 'skip') {
    this.mode = mode;
    this.difficulty = difficulty;
    this.totalEnds = mode === 'quick4' ? 4 : mode === 'practice' ? 1 : 6;
    this.end = 1;
    this.scores = { crimson: 0, amber: 0 };
    this.hammer = mode === 'practice' ? 'crimson' : 'amber';
    this.endHistory = [];
    this.beginEnd();
  }

  beginEnd() {
    this.ice.resetEnd();
    this.stones = [];
    this.shooter = null;
    this.activeTrailCompare = null;
    this.effects = [];
    this.callout = null;
    this.calloutTimer = 0;
    this.showCaliper = false;
    this.caliperProgress = 0;
    this.endSummary = null;
    this.shotsThrownInEnd = 0;
    this.remaining = { crimson: STONES_PER_TEAM, amber: STONES_PER_TEAM };
    // Non-hammer team always throws first in official curling.
    this.currentTeam = opposingTeam(this.hammer);
    this.sweep.clear();
    this.scoreInfo = evaluateHouseScore([], this.hammer);
    this.phase = 'aim';
    this.aimAngle = -0.055;
    this.weight = 0.485;
    this.turn = 1;
    this.prepareTurn();
  }

  prepareTurn() {
    this.aiPlan = null;
    if (!this.isHumanTurn() && this.mode !== 'practice') {
      this.aiThinkTimer = 0.72;
      this.aiPlan = chooseAiShot({
        team: this.currentTeam,
        stones: this.stones,
        iceSheet: this.ice,
        hammerTeam: this.hammer,
        shotNumberInEnd: this.shotsThrownInEnd + 1,
        difficulty: this.difficulty,
      });
      this.aimAngle = this.aiPlan.angle;
      this.weight = this.aiPlan.weight;
      this.turn = this.aiPlan.turn;
    }
    this.refreshPreview();
  }

  setAim(angle) {
    if (this.phase !== 'aim' || !this.isHumanTurn()) return;
    this.aimAngle = Math.max(-0.34, Math.min(0.34, angle));
    this.refreshPreview();
  }

  setWeight(weight) {
    if (this.phase !== 'aim' || !this.isHumanTurn()) return;
    this.weight = Math.max(0.05, Math.min(1, weight));
    this.refreshPreview();
  }

  setTurn(turn) {
    if (this.phase !== 'aim' || !this.isHumanTurn()) return;
    this.turn = turn >= 0 ? 1 : -1;
    this.audio.playWoodTap();
    this.refreshPreview();
  }

  refreshPreview() {
    const active = this.stones.filter((s) => s.active);
    const baseline = predictShotPath({
      aimAngle: this.aimAngle,
      weight: this.weight,
      turn: this.turn,
      iceSheet: this.ice,
      existingStones: active,
      useWakes: false,
      sweepStrength: 0,
    });
    const live = predictShotPath({
      aimAngle: this.aimAngle,
      weight: this.weight,
      turn: this.turn,
      iceSheet: this.ice,
      existingStones: active,
      useWakes: true,
      sweepStrength: 0,
    });
    const wakeStats = this.ice.evaluatePathPolish(live.points);
    this.preview = { baseline, live, wakeBonusFt: wakeStats.bonusFt };
  }

  deliverCurrentShot() {
    if (this.phase !== 'aim') return;
    if (this.remaining[this.currentTeam] <= 0 && this.mode !== 'practice') return;

    this.fgzSnapshot = snapshotFgzGuards(this.stones);
    const baseline = predictShotPath({
      aimAngle: this.aimAngle,
      weight: this.weight,
      turn: this.turn,
      iceSheet: this.ice,
      existingStones: [],
      useWakes: false,
      sweepStrength: 0,
    });
    this.activeTrailCompare = { unswept: baseline.points };

    const { vx, vy } = launchVelocity(this.aimAngle, this.weight);
    const stone = createStone({
      id: this.nextStoneId++,
      team: this.currentTeam,
      x: RELEASE_X,
      y: TEE_Y,
      vx,
      vy,
      turn: this.turn,
      angle: 0,
      isShooter: true,
    });
    this.stones.push(stone);
    this.shooter = stone;
    this.shotsThrownInEnd += 1;
    if (this.mode !== 'practice') {
      this.remaining[this.currentTeam] = Math.max(0, this.remaining[this.currentTeam] - 1);
    } else if (this.stones.length > 10) {
      this.stones.shift();
    }

    this.sweep.resetForShot(this.currentTeam);
    this.phase = 'delivering';
    this.settleTimer = 0;
    this.audio.playRelease();
  }

  step(dt, userWantsSweep) {
    if (this.paused) return;
    this.ice.step(dt);
    this.updateEffects(dt);

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.callout = null;
    }

    if (this.phase === 'aim' && !this.isHumanTurn() && this.mode !== 'practice') {
      this.aiThinkTimer -= dt;
      if (this.aiThinkTimer <= 0) {
        this.deliverCurrentShot();
      }
      return;
    }

    if (this.phase === 'delivering' || this.phase === 'settling') {
      const wantSweep = this.isHumanTurn()
        ? userWantsSweep
        : Boolean(this.aiPlan && this.aiPlan.shouldSweep && this.shooter && this.shooter.x > 330 && this.shooter.x < TEE_X + 20);

      const sweepIntensity = this.sweep.update(
        dt,
        this.shooter,
        wantSweep,
        this.ice,
        null,
      );

      const events = stepPhysics(this.stones, dt, sweepIntensity, this.ice);
      let maxSpeed = 0;
      for (const s of this.stones) {
        if (s.active && s.speed > maxSpeed) maxSpeed = s.speed;
      }
      this.audio.updateGlide(maxSpeed, sweepIntensity, this.sweep.phase);

      for (const ev of events) {
        if (ev.type === 'collision') {
          this.spawnCollisionBurst(ev.x, ev.y, ev.impulse);
          this.audio.playGraniteClack(ev.impulse);
        }
      }

      if (!anyStoneMoving(this.stones)) {
        this.settleTimer += dt;
        if (this.settleTimer > 0.25) {
          this.concludeShot();
        }
      } else {
        this.settleTimer = 0;
      }
      return;
    }

    if (this.phase === 'measure') {
      this.measureTimer += dt;
      this.caliperProgress = Math.min(1, this.measureTimer / 0.85);
      if (this.measureTimer > 1.35) {
        this.finalizeEndSummary();
      }
    }
  }

  concludeShot() {
    this.sweep.clear();
    this.audio.updateGlide(0, 0, 0);

    const ruleOutcome = resolveShotRules({
      stones: this.stones,
      shooter: this.shooter,
      throwTeam: this.currentTeam,
      shotNumberInEnd: this.shotsThrownInEnd,
      fgzSnapshot: this.fgzSnapshot,
    });

    if (this.shooter) this.shooter.isShooter = false;
    this.shooter = null;
    this.activeTrailCompare = null;

    if (ruleOutcome.notes.length > 0) {
      this.showCallout(ruleOutcome.notes[0], 'Official 5-Rock Rule', 540, 128, 2.6);
    }

    this.scoreInfo = evaluateHouseScore(this.stones, this.hammer);

    if (this.mode === 'practice') {
      this.currentTeam = opposingTeam(this.currentTeam);
      this.phase = 'aim';
      this.refreshPreview();
      return;
    }

    const endDone = this.remaining.crimson === 0 && this.remaining.amber === 0;
    if (endDone) {
      this.phase = 'measure';
      this.measureTimer = 0;
      this.showCaliper = true;
      this.caliperProgress = 0;
      this.audio.playEndBell();
      return;
    }

    this.currentTeam = opposingTeam(this.currentTeam);
    this.phase = 'aim';
    this.prepareTurn();
  }

  finalizeEndSummary() {
    const res = this.scoreInfo;
    if (res.winner && res.points > 0) {
      this.scores[res.winner] += res.points;
    }
    this.endHistory.push({
      end: this.end,
      winner: res.winner,
      points: res.points,
    });

    const nextHammer = res.hammerNext;
    const matchOver = this.end >= this.totalEnds;
    let matchWinnerLabel = 'TIED MATCH';
    if (this.scores.crimson > this.scores.amber) matchWinnerLabel = 'CRIMSON WINS';
    else if (this.scores.amber > this.scores.crimson) matchWinnerLabel = 'AMBER WINS';

    const detailText = res.winner
      ? `${res.countingIds.length} counting stone${res.countingIds.length === 1 ? '' : 's'} closer to the Brass Button${
          res.caliperPair && res.caliperPair.length === 2
            ? ` (${res.caliperPair[0].cm.toFixed(1)} cm vs ${res.caliperPair[1].cm.toFixed(1)} cm).`
            : '.'
        }`
      : 'No granite stones remain inside the 12-ft house.';

    const hammerText = matchOver
      ? `Final Score: CRIMSON ${this.scores.crimson} — ${this.scores.amber} AMBER`
      : res.isBlank
        ? `Blank End — ${nextHammer.toUpperCase()} retains the Hammer.`
        : `${nextHammer.toUpperCase()} receives the Hammer for End ${this.end + 1}.`;

    this.endSummary = {
      end: this.end,
      winner: res.winner,
      points: res.points,
      detailText,
      hammerText,
      matchOver,
      matchWinnerLabel,
      isFinalButtonLabel: this.end + 1 === this.totalEnds ? 'FINAL END' : 'NEXT END',
    };
    this.hammer = nextHammer;
    this.phase = matchOver ? 'match_over' : 'end_summary';
  }

  advanceAfterEnd() {
    if (this.phase === 'end_summary') {
      this.end += 1;
      this.beginEnd();
    } else if (this.phase === 'match_over') {
      this.startMatch(this.mode, this.difficulty);
    }
  }

  spawnCollisionBurst(x, y, impulse) {
    const power = Math.max(0.45, Math.min(1.5, impulse / 260));
    this.effects.push({
      type: 'shockwave',
      x,
      y,
      r0: 12,
      r1: 72 * power,
      life: 0.42,
      maxLife: 0.42,
      color: '#ffe68e',
    });

    const shards = Math.round(14 * power);
    for (let i = 0; i < shards; i++) {
      const ang = (Math.PI * 2 * i) / shards + (Math.random() - 0.5) * 0.4;
      const spd = (55 + Math.random() * 145) * power;
      this.effects.push({
        type: 'shard',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.random() * 3.8,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color: i % 3 === 0 ? '#7ae4ff' : i % 3 === 1 ? '#fff7d4' : '#e2f4ff',
      });
    }
  }

  updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.effects.splice(i, 1);
        continue;
      }
      if (fx.type === 'shard') {
        fx.x += fx.vx * dt;
        fx.y += fx.vy * dt;
        fx.vx *= 0.94;
        fx.vy *= 0.94;
        fx.rot += fx.vrot * dt;
      }
    }
  }

  showCallout(text, sub, x, y, duration = 2.5) {
    this.callout = { text, sub, x, y };
    this.calloutTimer = duration;
  }

  getHackStone() {
    if (this.phase !== 'aim') return null;
    return createStone({
      id: -99,
      team: this.currentTeam,
      x: RELEASE_X,
      y: TEE_Y,
      turn: this.turn,
      angle: this.turn > 0 ? 0.28 : -0.28,
    });
  }

  getRenderState() {
    const isSweeping = this.phase === 'delivering' && this.sweep.active;
    let turnBanner = '';
    if (this.phase === 'aim' && !this.isHumanTurn() && this.mode !== 'practice') {
      turnBanner = `${this.currentTeam.toUpperCase()} AI SKIP · ${this.aiPlan ? this.aiPlan.label : 'READING ICE'}`;
    } else if (this.phase === 'aim' && this.shotsThrownInEnd < FGZ_PROTECTED_SHOTS && this.mode !== 'practice') {
      turnBanner = `${this.currentTeam.toUpperCase()} TO THROW · FGZ ROCK ${this.shotsThrownInEnd + 1}/5`;
    }

    return {
      ice: this.ice,
      sweep: this.sweep,
      stones: this.stones,
      hackStone: this.getHackStone(),
      phase: this.phase,
      currentTeam: this.currentTeam,
      remaining: this.remaining,
      preview: this.isHumanTurn() ? this.preview : null,
      activeTrailCompare: this.activeTrailCompare,
      scoreInfo: this.scoreInfo,
      effects: this.effects,
      callout: this.callout,
      showCaliper: this.showCaliper,
      caliperProgress: this.caliperProgress,
      fgzHighlight: this.shotsThrownInEnd < FGZ_PROTECTED_SHOTS && this.mode !== 'practice',
      turnBanner,
      isSweeping,
    };
  }

  getScoreboardState() {
    return {
      scores: this.scores,
      hammer: this.hammer,
      currentTeam: this.currentTeam,
      remaining: this.remaining,
      end: this.end,
      totalEnds: this.totalEnds,
      endHistory: this.endHistory,
      mode: this.mode,
      isEndOver: this.phase === 'end_summary' || this.phase === 'match_over',
    };
  }

  /**
   * Builds deterministic showcase states driven directly through the real
   * engine objects (IceSheet, SweepController, physics paths, rules scorer).
   */
  loadShowcasePreset(presetName) {
    this.ice.resetEnd();
    this.stones = [];
    this.effects = [];
    this.callout = null;
    this.showCaliper = false;
    this.endSummary = null;
    this.paused = true;

    if (presetName === 'cover') {
      this.mode = 'classic6';
      this.totalEnds = 6;
      this.end = 4;
      this.scores = { crimson: 3, amber: 3 };
      this.hammer = 'crimson';
      this.currentTeam = 'crimson';
      this.remaining = { crimson: 1, amber: 2 };
      this.shotsThrownInEnd = 13;
      this.endHistory = [
        { end: 1, winner: 'amber', points: 2 },
        { end: 2, winner: 'crimson', points: 2 },
        { end: 3, winner: 'amber', points: 1 },
      ];
      this.weight = 0.51;
      this.turn = -1;

      // Earlier persistent melted Pebble Wake shimmering from an earlier end shot.
      this.ice.paintWakeRibbon(
        [
          { x: 245, y: 294 },
          { x: 430, y: 316 },
          { x: 635, y: 344 },
          { x: 830, y: 332 },
          { x: 912, y: 298 },
        ],
        0.58,
        19,
      );

      // Active glossy curving brush wake guiding the live Crimson come-around draw!
      const liveCurve = [
        { x: 185, y: 266 },
        { x: 290, y: 224 },
        { x: 410, y: 196 },
        { x: 525, y: 188 },
      ];
      this.ice.paintWakeRibbon(liveCurve, 0.96, 22);

      // Unswept dashed baseline showing sweeping bent the shot past the guard.
      this.activeTrailCompare = {
        unswept: [
          { x: 185, y: 266 },
          { x: 310, y: 220 },
          { x: 460, y: 198 },
          { x: 615, y: 204 },
          { x: 745, y: 242 },
          { x: 816, y: 292 },
        ],
      };

      const shooter = createStone({
        id: 101,
        team: 'crimson',
        x: 525,
        y: 188,
        vx: 256,
        vy: 14,
        turn: -1,
        angle: -0.95,
        isShooter: true,
      });
      shooter.trail = liveCurve.map((p) => ({ x: p.x, y: p.y, swept: true }));

      this.stones = [
        createStone({ id: 1, team: 'amber', x: 642, y: 264, angle: 0.7 }),
        createStone({ id: 2, team: 'crimson', x: 682, y: 374, angle: -0.4 }),
        createStone({ id: 3, team: 'amber', x: 874, y: 242, angle: 1.2 }),
        createStone({ id: 4, team: 'crimson', x: 888, y: 326, angle: -1.1 }),
        createStone({ id: 5, team: 'amber', x: 966, y: 294, angle: 0.2 }),
        createStone({ id: 6, team: 'crimson', x: 944, y: 208, angle: 2.1 }),
        createStone({ id: 7, team: 'amber', x: 836, y: 170, angle: -0.7 }),
        createStone({ id: 8, team: 'amber', x: 1016, y: 234, angle: 1.6 }),
        shooter,
      ];
      // Knocked-out catch tray stones showing lived-in end progress.
      for (const [id, team] of [
        [20, 'crimson'],
        [21, 'amber'],
        [22, 'crimson'],
        [23, 'amber'],
      ]) {
        const out = createStone({ id, team, x: 1180, y: 120 });
        out.active = false;
        out.removed = true;
        this.stones.push(out);
      }

      this.shooter = shooter;
      this.phase = 'delivering';
      this.sweep.seedShowcasePose(shooter, this.ice);
      this.showCallout('HURRY HARD!', 'MELTED WAKE · +12.6ft GLIDE', 475, 92, 99);
      this.scoreInfo = evaluateHouseScore(this.stones, this.hammer);
      return;
    }

    if (presetName === 'aim') {
      this.mode = 'classic6';
      this.totalEnds = 6;
      this.end = 3;
      this.scores = { crimson: 2, amber: 2 };
      this.hammer = 'amber';
      this.currentTeam = 'crimson';
      this.remaining = { crimson: 5, amber: 5 };
      this.shotsThrownInEnd = 3;
      this.endHistory = [
        { end: 1, winner: 'crimson', points: 2 },
        { end: 2, winner: 'amber', points: 2 },
      ];

      // Pre-laid glistening Pebble Wake right along the upper draw lane.
      this.ice.paintWakeRibbon(
        [
          { x: 196, y: 274 },
          { x: 350, y: 258 },
          { x: 520, y: 248 },
          { x: 700, y: 258 },
          { x: 874, y: 274 },
        ],
        0.92,
        22,
      );

      this.stones = [
        createStone({ id: 1, team: 'amber', x: 642, y: 318, angle: 0.4 }),
        createStone({ id: 2, team: 'crimson', x: 590, y: 210, angle: -0.6 }),
        createStone({ id: 3, team: 'amber', x: 922, y: 266, angle: 1.4 }),
        createStone({ id: 4, team: 'crimson', x: 866, y: 332, angle: -0.3 }),
      ];

      this.phase = 'aim';
      this.aimAngle = -0.095;
      this.weight = 0.485;
      this.turn = 1;
      this.sweep.clear();
      this.refreshPreview();
      this.scoreInfo = evaluateHouseScore(this.stones, this.hammer);
      return;
    }

    if (presetName === 'takeout') {
      this.mode = 'classic6';
      this.totalEnds = 6;
      this.end = 5;
      this.scores = { crimson: 4, amber: 3 };
      this.hammer = 'amber';
      this.currentTeam = 'crimson';
      this.remaining = { crimson: 2, amber: 2 };
      this.shotsThrownInEnd = 12;
      this.endHistory = [
        { end: 1, winner: 'crimson', points: 2 },
        { end: 2, winner: 'amber', points: 1 },
        { end: 3, winner: 'crimson', points: 2 },
        { end: 4, winner: 'amber', points: 2 },
      ];
      this.weight = 0.87;
      this.turn = 1;

      const lane = [
        { x: 220, y: 272 },
        { x: 430, y: 274 },
        { x: 640, y: 268 },
        { x: 856, y: 268 },
      ];
      this.ice.paintWakeRibbon(lane, 0.88, 21);

      const shooter = createStone({
        id: 50,
        team: 'crimson',
        x: 844,
        y: 268,
        vx: 112,
        vy: 82,
        turn: 1,
        angle: 1.9,
        isShooter: true,
      });
      shooter.trail = [
        { x: 560, y: 270, swept: true },
        { x: 720, y: 268, swept: true },
        { x: 844, y: 268, swept: true },
      ];

      const flyingA = createStone({
        id: 51,
        team: 'amber',
        x: 924,
        y: 214,
        vx: 310,
        vy: -145,
        angle: 0.4,
      });
      flyingA.trail = [
        { x: 888, y: 262 },
        { x: 906, y: 238 },
        { x: 924, y: 214 },
      ];
      const flyingB = createStone({
        id: 52,
        team: 'amber',
        x: 958,
        y: 326,
        vx: 255,
        vy: 165,
        angle: -0.9,
      });
      flyingB.trail = [
        { x: 896, y: 278 },
        { x: 928, y: 302 },
        { x: 958, y: 326 },
      ];

      this.stones = [
        createStone({ id: 40, team: 'crimson', x: 618, y: 348, angle: 0.2 }),
        createStone({ id: 41, team: 'amber', x: 804, y: 178, angle: -0.5 }),
        createStone({ id: 42, team: 'crimson', x: 988, y: 176, angle: 1.3 }),
        createStone({ id: 43, team: 'amber', x: 1008, y: 390, angle: 0.8 }),
        shooter,
        flyingA,
        flyingB,
      ];

      this.phase = 'delivering';
      this.shooter = shooter;
      // Pull sweepers cleanly back left of the house so the collision explodes unobstructed!
      this.sweep.seedShowcasePose(
        { x: 706, y: 268, vx: 380, vy: 0, team: 'crimson', active: true },
        this.ice,
      );
      this.sweep.active = false;
      this.sweep.sweeperVisible = true;
      this.sweep.frostParticles.length = 0;
      this.sweep.call = 'WHOA!';
      this.spawnCollisionBurst(884, 270, 460);
      this.effects.push({
        type: 'shockwave',
        x: 884,
        y: 270,
        r0: 18,
        r1: 108,
        life: 0.28,
        maxLife: 0.42,
        color: '#ffe68e',
      });
      this.showCallout('DOUBLE TAKE-OUT · SHOT ROCK', 'IMPACT 460 N·s · ROLLING TO COVER', 530, 96, 99);
      this.scoreInfo = evaluateHouseScore(this.stones, this.hammer);
      return;
    }

    if (presetName === 'measure') {
      this.mode = 'classic6';
      this.totalEnds = 6;
      this.end = 6;
      this.scores = { crimson: 6, amber: 4 };
      this.hammer = 'amber';
      this.currentTeam = 'crimson';
      this.remaining = { crimson: 0, amber: 0 };
      this.shotsThrownInEnd = 16;
      this.endHistory = [
        { end: 1, winner: 'crimson', points: 2 },
        { end: 2, winner: 'amber', points: 2 },
        { end: 3, winner: 'crimson', points: 1 },
        { end: 4, winner: 'amber', points: 2 },
        { end: 5, winner: 'crimson', points: 1 },
        { end: 6, winner: 'crimson', points: 2 },
      ];

      // End-of-end tapestry of worn persistent Pebble Wakes.
      this.ice.paintWakeRibbon(
        [
          { x: 240, y: 260 },
          { x: 470, y: 222 },
          { x: 690, y: 230 },
          { x: 874, y: 262 },
        ],
        0.72,
        21,
      );
      this.ice.paintWakeRibbon(
        [
          { x: 275, y: 298 },
          { x: 495, y: 342 },
          { x: 705, y: 332 },
          { x: 896, y: 296 },
        ],
        0.65,
        20,
      );

      // Razor-close hammer finish: two Crimson inside Amber's closest rock (~26 cm vs ~49 cm).
      this.stones = [
        createStone({ id: 70, team: 'crimson', x: TEE_X - 24, y: TEE_Y - 12, angle: 0.4 }),
        createStone({ id: 71, team: 'crimson', x: TEE_X + 20, y: TEE_Y + 38, angle: -0.8 }),
        createStone({ id: 72, team: 'amber', x: TEE_X + 46, y: TEE_Y - 34, angle: 1.5 }),
        createStone({ id: 73, team: 'amber', x: TEE_X - 84, y: TEE_Y + 62, angle: -0.2 }),
        createStone({ id: 74, team: 'crimson', x: TEE_X + 12, y: TEE_Y - 128, angle: 2.0 }),
        createStone({ id: 75, team: 'amber', x: 642, y: 246, angle: 0.9 }),
        createStone({ id: 76, team: 'crimson', x: 668, y: 372, angle: -1.3 }),
      ];

      this.scoreInfo = evaluateHouseScore(this.stones, this.hammer);
      this.showCaliper = true;
      this.caliperProgress = 1;
      this.phase = 'match_over';
      this.sweep.clear();

      const pair = this.scoreInfo.caliperPair;
      const cmp =
        pair && pair.length === 2
          ? `Brass Caliper: ${pair[0].cm.toFixed(1)} cm vs ${pair[1].cm.toFixed(1)} cm.`
          : 'Measured cleanly to the Brass Button.';
      this.endSummary = {
        end: 6,
        winner: 'crimson',
        points: 2,
        detailText: `2 counting Crimson stones inside Amber's closest rock. ${cmp}`,
        hammerText: 'Final Score: CRIMSON 6 — 4 AMBER',
        matchOver: true,
        matchWinnerLabel: 'CRIMSON WINS',
      };
    }
  }
}
