// Official curling rules engine for PEBBLEWAKE.
// Handles Free Guard Zone (5-rock rule) protection and restoration, hog-line
// short-stone removal, exact edge-to-button scoring with Biters, and Hammer
// handoff between ends (blank end retains Hammer).

import {
  BACK_X,
  CM_PER_PX,
  FGZ_END_X,
  FGZ_PROTECTED_SHOTS,
  FGZ_START_X,
  HOG_X,
  HOUSE_R_12,
  STONE_R,
  TEE_X,
  TEE_Y,
  opposingTeam,
} from './config.js';

export function isInFreeGuardZone(stone) {
  if (!stone || !stone.active) return false;
  const distToTee = Math.hypot(stone.x - TEE_X, stone.y - TEE_Y);
  return (
    stone.x >= FGZ_START_X &&
    stone.x < FGZ_END_X + STONE_R &&
    distToTee - STONE_R > HOUSE_R_12
  );
}

export function isInHouse(stone) {
  if (!stone || !stone.active) return false;
  const dist = Math.hypot(stone.x - TEE_X, stone.y - TEE_Y);
  return dist - STONE_R <= HOUSE_R_12;
}

export function isBiter(stone) {
  if (!isInHouse(stone)) return false;
  const dist = Math.hypot(stone.x - TEE_X, stone.y - TEE_Y);
  return dist > HOUSE_R_12 - STONE_R * 0.4;
}

export function edgeDistancePx(stone) {
  return Math.max(0, Math.hypot(stone.x - TEE_X, stone.y - TEE_Y) - STONE_R);
}

export function centerDistanceCm(stone) {
  return Math.hypot(stone.x - TEE_X, stone.y - TEE_Y) * CM_PER_PX;
}

export function snapshotFgzGuards(stones) {
  const saved = [];
  for (const s of stones) {
    if (s.active && isInFreeGuardZone(s)) {
      saved.push({
        id: s.id,
        team: s.team,
        x: s.x,
        y: s.y,
        angle: s.angle,
        turn: s.turn,
      });
    }
  }
  return saved;
}

/**
 * Applies post-shot regulation checks: removes short hog-line stones and
 * enforces the 5-rock Free Guard Zone rule (restoring illegally removed
 * opponent guards and removing the offending shooter).
 */
export function resolveShotRules({ stones, shooter, throwTeam, shotNumberInEnd, fgzSnapshot }) {
  const notes = [];
  let fgzViolation = false;

  if (shooter && shooter.active && shooter.x < HOG_X + STONE_R) {
    shooter.active = false;
    shooter.removed = true;
    shooter.removedReason = 'hog';
    notes.push('SHORT OF HOG LINE');
  }

  // Enforce official 5-rock Free Guard Zone protection for opponent guards.
  if (shotNumberInEnd <= FGZ_PROTECTED_SHOTS && fgzSnapshot && fgzSnapshot.length > 0) {
    const enemy = opposingTeam(throwTeam);
    for (const snap of fgzSnapshot) {
      if (snap.team !== enemy) continue;
      const current = stones.find((s) => s.id === snap.id);
      if (current && !current.active) {
        current.active = true;
        current.removed = false;
        current.removedReason = null;
        current.x = snap.x;
        current.y = snap.y;
        current.vx = 0;
        current.vy = 0;
        current.speed = 0;
        current.angle = snap.angle;
        current.turn = snap.turn;
        fgzViolation = true;
      }
    }

    if (fgzViolation && shooter) {
      shooter.active = false;
      shooter.removed = true;
      shooter.removedReason = 'fgz';
      shooter.vx = 0;
      shooter.vy = 0;
      shooter.speed = 0;
      notes.push('FGZ RULE · GUARD RESTORED');
    }
  }

  // Remove any stone that crept cleanly past the back line.
  for (const s of stones) {
    if (s.active && s.x - STONE_R > BACK_X) {
      s.active = false;
      s.removed = true;
      s.removedReason = 'back';
    }
  }

  return { fgzViolation, notes };
}

/**
 * Evaluates live or final end scoring using exact button distance.
 * Returns winning team, points, counting stone IDs, and closest opposing pair
 * for the Golden Brass Biter Caliper measurement overlay.
 */
export function evaluateHouseScore(stones, currentHammer) {
  const houseStones = stones
    .filter((s) => s.active && isInHouse(s))
    .map((s) => ({
      stone: s,
      distPx: Math.hypot(s.x - TEE_X, s.y - TEE_Y),
      edgePx: edgeDistancePx(s),
      cm: Math.hypot(s.x - TEE_X, s.y - TEE_Y) * CM_PER_PX,
      biter: isBiter(s),
    }))
    .sort((a, b) => a.distPx - b.distPx);

  if (houseStones.length === 0) {
    return {
      winner: null,
      points: 0,
      countingIds: [],
      shotRockId: null,
      bestCrimson: null,
      bestAmber: null,
      caliperPair: null,
      hammerNext: currentHammer,
      isBlank: true,
    };
  }

  const shotRock = houseStones[0];
  const winner = shotRock.stone.team;
  const loser = opposingTeam(winner);
  const firstLoser = houseStones.find((entry) => entry.stone.team === loser) ?? null;

  const countingEntries = [];
  for (const entry of houseStones) {
    if (entry.stone.team === winner && (!firstLoser || entry.distPx < firstLoser.distPx)) {
      countingEntries.push(entry);
    } else if (entry.stone.team !== winner) {
      break;
    }
  }

  const bestCrimson = houseStones.find((e) => e.stone.team === 'crimson') ?? null;
  const bestAmber = houseStones.find((e) => e.stone.team === 'amber') ?? null;

  let caliperPair = null;
  if (bestCrimson && bestAmber) {
    caliperPair = [bestCrimson, bestAmber].sort((a, b) => a.distPx - b.distPx);
  } else {
    caliperPair = [shotRock];
  }

  return {
    winner,
    points: countingEntries.length,
    countingIds: countingEntries.map((e) => e.stone.id),
    shotRockId: shotRock.stone.id,
    bestCrimson,
    bestAmber,
    caliperPair,
    // Official Hammer rule: scoring team yields Hammer to opponent.
    hammerNext: opposingTeam(winner),
    isBlank: false,
  };
}
