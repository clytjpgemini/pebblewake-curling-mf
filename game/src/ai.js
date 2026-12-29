// Tactical Highland AI Skip for PEBBLEWAKE.
// Evaluates Hammer status, Free Guard Zone rules, house geometry, opponent
// shot rock, and existing persistent melted Pebble Wakes to pick smart guards,
// come-around draws, freezes, hit-and-rolls, and take-outs.

import {
  CENTER_Y,
  FGZ_PROTECTED_SHOTS,
  HOUSE_R_12,
  HOUSE_R_4,
  RELEASE_X,
  STONE_R,
  TEE_X,
  TEE_Y,
  opposingTeam,
} from './config.js';
import { predictShotPath } from './physics.js';
import { evaluateHouseScore, isInFreeGuardZone, isInHouse } from './rules.js';

const DIFFICULTY_NOISE = {
  club: { angle: 0.032, weight: 0.052, sweepSkill: 0.45 },
  skip: { angle: 0.015, weight: 0.026, sweepSkill: 0.78 },
  master: { angle: 0.005, weight: 0.011, sweepSkill: 0.96 },
};

function solveAimForPoint(targetX, targetY, weight, turn, iceSheet, existingStones) {
  let lo = -0.34;
  let hi = 0.34;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) * 0.5;
    const p = predictShotPath({
      aimAngle: mid,
      weight,
      turn,
      iceSheet,
      existingStones: [],
      useWakes: true,
      sweepStrength: 0,
    });
    // Sample path Y when crossing targetX (or endpoint if shorter).
    let sampleY = p.endY;
    for (const pt of p.points) {
      if (pt.x >= targetX) {
        sampleY = pt.y;
        break;
      }
    }
    if (sampleY < targetY) lo = mid;
    else hi = mid;
  }
  const bestAngle = (lo + hi) * 0.5;
  const check = predictShotPath({
    aimAngle: bestAngle,
    weight,
    turn,
    iceSheet,
    existingStones,
    useWakes: true,
    sweepStrength: 0,
  });
  return { angle: bestAngle, weight, turn, path: check };
}

function addCandidate(candidates, label, targetX, targetY, weight, turn, iceSheet, stones, baseScore) {
  const solved = solveAimForPoint(targetX, targetY, weight, turn, iceSheet, stones);
  candidates.push({
    label,
    angle: solved.angle,
    weight: solved.weight,
    turn: solved.turn,
    targetX,
    targetY,
    path: solved.path,
    score: baseScore + solved.path.avgWake * 18,
  });
}

export function chooseAiShot({
  team,
  stones,
  iceSheet,
  hammerTeam,
  shotNumberInEnd,
  difficulty = 'skip',
}) {
  const active = stones.filter((s) => s.active);
  const enemy = opposingTeam(team);
  const hasHammer = hammerTeam === team;
  const fgzActive = shotNumberInEnd <= FGZ_PROTECTED_SHOTS;
  const board = evaluateHouseScore(active, hammerTeam);
  const enemyHouse = active
    .filter((s) => s.team === enemy && isInHouse(s))
    .sort((a, b) => Math.hypot(a.x - TEE_X, a.y - TEE_Y) - Math.hypot(b.x - TEE_X, b.y - TEE_Y));
  const ownHouse = active
    .filter((s) => s.team === team && isInHouse(s))
    .sort((a, b) => Math.hypot(a.x - TEE_X, a.y - TEE_Y) - Math.hypot(b.x - TEE_X, b.y - TEE_Y));

  const candidates = [];

  // 1. Draws to button / top 4-ft using both turns (rewards melted Pebble Wakes!).
  for (const turn of [1, -1]) {
    addCandidate(
      candidates,
      'BUTTON DRAW',
      TEE_X - 8,
      TEE_Y + (turn > 0 ? -4 : 4),
      0.485,
      turn,
      iceSheet,
      active,
      board.winner === enemy ? 66 : 58,
    );
    addCandidate(
      candidates,
      'TOP 4 DRAW',
      TEE_X - HOUSE_R_4 * 0.72,
      TEE_Y + (turn > 0 ? -18 : 18),
      0.44,
      turn,
      iceSheet,
      active,
      board.winner === team ? 54 : 52,
    );
    addCandidate(
      candidates,
      'BACK 8 DRAW',
      TEE_X + HOUSE_R_4 * 0.65,
      TEE_Y + (turn > 0 ? 12 : -12),
      0.565,
      turn,
      iceSheet,
      active,
      board.winner === team ? 48 : 34,
    );
  }

  // 2. Strategic center / corner guards early in the end.
  if (shotNumberInEnd <= 6) {
    const guardY = hasHammer ? CENTER_Y + 92 : CENTER_Y + (Math.random() > 0.5 ? 12 : -12);
    const turn = guardY >= CENTER_Y ? 1 : -1;
    addCandidate(
      candidates,
      hasHammer ? 'CORNER GUARD' : 'CENTER GUARD',
      618,
      guardY,
      0.21,
      turn,
      iceSheet,
      active,
      hasHammer ? 46 : 64,
    );
  }

  // 3. Take-out shots against opponent stones in the house (never violate FGZ!).
  for (const target of enemyHouse.slice(0, 3)) {
    if (fgzActive && isInFreeGuardZone(target)) continue;
    for (const turn of [1, -1]) {
      const bonus = board.shotRockId === target.id ? 78 : 56;
      const distPenalty = Math.hypot(target.x - TEE_X, target.y - TEE_Y) / HOUSE_R_12;
      const solved = solveAimForPoint(target.x, target.y, 0.87, turn, iceSheet, active);
      const hitsTarget = solved.path.hitStone && solved.path.hitStone.id === target.id;
      if (hitsTarget) {
        candidates.push({
          label: 'TAKE-OUT',
          angle: solved.angle,
          weight: 0.87,
          turn,
          targetX: target.x,
          targetY: target.y,
          path: solved.path,
          score: bonus - distPenalty * 14 + solved.path.avgWake * 10,
        });
      }
    }
  }

  // 4. Freeze / draw-around behind cover if we already hold shot rock or enemy guards exist.
  if (ownHouse.length > 0 && board.winner === team && shotNumberInEnd >= 8) {
    const cover = ownHouse[0];
    const freezeX = Math.max(RELEASE_X + 260, cover.x - STONE_R * 2.1);
    addCandidate(candidates, 'FREEZE', freezeX, cover.y + 4, 0.44, 1, iceSheet, active, 62);
  }

  // Score path cleanliness: avoid accidentally bumping our own guards on draws.
  for (const cand of candidates) {
    if (cand.label.includes('DRAW') || cand.label.includes('GUARD') || cand.label === 'FREEZE') {
      if (cand.path.hitStone) {
        cand.score -= cand.path.hitStone.team === team ? 32 : 12;
      }
    }
    const endDist = Math.hypot(cand.path.endX - TEE_X, cand.path.endY - TEE_Y);
    if (cand.label.includes('DRAW')) {
      cand.score += Math.max(0, 18 - endDist * 0.08);
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const chosen = candidates[0] ?? {
    label: 'BUTTON DRAW',
    angle: -0.05,
    weight: 0.485,
    turn: 1,
    targetX: TEE_X,
    targetY: TEE_Y,
  };

  const noise = DIFFICULTY_NOISE[difficulty] ?? DIFFICULTY_NOISE.skip;
  const jitter = () => (Math.random() - 0.5) * 2;
  const wantSweep = chosen.label.includes('DRAW') && Math.random() < noise.sweepSkill;

  return {
    label: chosen.label,
    angle: chosen.angle + jitter() * noise.angle,
    weight: Math.max(0.1, Math.min(0.99, chosen.weight + jitter() * noise.weight)),
    turn: chosen.turn,
    shouldSweep: wantSweep,
    sweepSkill: noise.sweepSkill,
  };
}
