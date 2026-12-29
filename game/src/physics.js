// Deterministic 120 Hz fixed-timestep curling physics engine.
// Models speed-dependent pebble drag, late-breaking asymmetric curl, live
// sweeping modulation, persistent melted Pebble Wake effects, elastic
// granite-on-granite collisions with spin transfer, and exact path prediction.

import {
  BACK_X,
  CURL_BASE,
  CURL_LATE_BOOST,
  CURL_V_REF,
  FIXED_DT,
  FRICTION_CONTACT,
  ICE_BOTTOM,
  ICE_LEFT,
  ICE_RIGHT,
  ICE_TOP,
  MIN_CURL_FACTOR,
  MIN_DRAG_FACTOR,
  MU_BASE,
  MU_SLOW,
  RELEASE_X,
  RESTITUTION,
  SPEED_MIN,
  SPIN_RATE_DRAW,
  STONE_R,
  STOP_SPEED,
  SWEEP_CURL_REDUCTION,
  SWEEP_DRAG_REDUCTION,
  TEE_Y,
  V_REF,
  WAKE_CURL_REDUCTION,
  WAKE_DRAG_REDUCTION,
  speedForWeight,
} from './config.js';

export function createStone({ id, team, x, y, vx = 0, vy = 0, turn = 1, angle = 0, isShooter = false }) {
  return {
    id,
    team,
    x,
    y,
    vx,
    vy,
    speed: Math.hypot(vx, vy),
    turn: turn >= 0 ? 1 : -1,
    angle,
    omega: (turn >= 0 ? 1 : -1) * SPIN_RATE_DRAW,
    active: true,
    removed: false,
    removedReason: null,
    crossedHog: x >= 330,
    isShooter,
    trail: [],
    collided: false,
  };
}

/**
 * Integrates one stone forward over dt using pebble drag + late-breaking curl,
 * modulated dynamically by active sweeping and persistent melted ice wakes.
 */
function integrateSingleStone(stone, dt, sweepIntensity, iceSheet) {
  const speed = Math.hypot(stone.vx, stone.vy);
  stone.speed = speed;
  if (speed <= STOP_SPEED) {
    stone.vx = 0;
    stone.vy = 0;
    stone.speed = 0;
    stone.omega *= Math.max(0, 1 - dt * 8);
    return;
  }

  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  // Perpendicular right-hand vector: clockwise (turn = +1) curls downward (+y) when moving +x.
  const px = -uy;
  const py = ux;

  const sample = iceSheet ? iceSheet.sampleAt(stone.x, stone.y) : { polish: 0, frost: 0 };
  const activeSweep = stone.isShooter ? sweepIntensity : 0;

  // Sweeping melts pebbles immediately; persistent wakes aid every subsequent stone.
  const dragFactor = Math.max(
    MIN_DRAG_FACTOR,
    1 - activeSweep * SWEEP_DRAG_REDUCTION - sample.polish * WAKE_DRAG_REDUCTION + sample.frost * 0.04,
  );
  const curlFactor = Math.max(
    MIN_CURL_FACTOR,
    1 - activeSweep * SWEEP_CURL_REDUCTION - sample.polish * WAKE_CURL_REDUCTION,
  );

  // Speed-dependent Coulomb-like deceleration ("dying gently" into the house).
  const baseDecel = MU_BASE + MU_SLOW / (1 + (speed / V_REF) * (speed / V_REF));
  const nextSpeed = Math.max(0, speed - baseDecel * dragFactor * dt);

  // Late-breaking curl grows stronger as speed drops below CURL_V_REF.
  const lateFactor = 1 / (1 + Math.pow(speed / CURL_V_REF, 1.8));
  const curlMag = (CURL_BASE + CURL_LATE_BOOST * lateFactor) * curlFactor;
  const spinScale = Math.max(0.25, Math.min(1.2, Math.abs(stone.omega) / SPIN_RATE_DRAW));
  const lateralAccel = stone.turn * curlMag * spinScale;

  let nvx = ux * nextSpeed + px * lateralAccel * dt;
  let nvy = uy * nextSpeed + py * lateralAccel * dt;

  // Preserve speed envelope so curl bends velocity without artificially injecting energy.
  const postSpeed = Math.hypot(nvx, nvy);
  if (postSpeed > 0.001) {
    const scale = nextSpeed / postSpeed;
    nvx *= scale;
    nvy *= scale;
  }

  stone.vx = nvx;
  stone.vy = nvy;
  stone.speed = nextSpeed;
  stone.x += nvx * dt;
  stone.y += nvy * dt;

  // Rotate granite handle visibly with angular velocity.
  stone.angle += stone.omega * dt;
  stone.omega *= Math.max(0.2, 1 - dt * 0.14);

  if (stone.x >= 330) stone.crossedHog = true;
}

/**
 * Resolves pairwise elastic granite-on-granite collisions with realistic
 * impulse transfer, tangent spin exchange, and visual/audio event emission.
 */
function resolveCollisions(stones, events) {
  const minDist = STONE_R * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.active) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.active) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist || distSq < 0.0001) continue;

      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;

      // Separate stones symmetrically along collision normal.
      a.x -= nx * (overlap * 0.505);
      a.y -= ny * (overlap * 0.505);
      b.x += nx * (overlap * 0.505);
      b.y += ny * (overlap * 0.505);

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;
      if (velAlongNormal > 0) continue;

      // Equal-mass granite stones exchange normal momentum cleanly.
      const impulse = (-(1 + RESTITUTION) * velAlongNormal) * 0.5;
      const ix = impulse * nx;
      const iy = impulse * ny;
      a.vx -= ix;
      a.vy -= iy;
      b.vx += ix;
      b.vy += iy;

      // Tangential rub gives subtle realistic throw and spin transfer.
      const tx = -ny;
      const ty = nx;
      const vt = rvx * tx + rvy * ty;
      const jt = -vt * FRICTION_CONTACT * 0.5;
      a.vx -= jt * tx;
      a.vy -= jt * ty;
      b.vx += jt * tx;
      b.vy += jt * ty;

      const spinTransfer = (a.omega - b.omega) * 0.14;
      a.omega -= spinTransfer;
      b.omega += spinTransfer;
      if (Math.abs(a.omega) > 0.4) a.turn = a.omega >= 0 ? 1 : -1;
      if (Math.abs(b.omega) > 0.4) b.turn = b.omega >= 0 ? 1 : -1;

      a.speed = Math.hypot(a.vx, a.vy);
      b.speed = Math.hypot(b.vx, b.vy);
      a.collided = true;
      b.collided = true;

      const contactX = (a.x + b.x) * 0.5;
      const contactY = (a.y + b.y) * 0.5;
      events.push({
        type: 'collision',
        aId: a.id,
        bId: b.id,
        x: contactX,
        y: contactY,
        nx,
        ny,
        impulse,
      });
    }
  }
}

/**
 * Checks wooden sideboards and back bumper out-of-play boundaries.
 * In regulation curling, touching the sideboard removes the rock from play.
 */
function resolveBounds(stones, events) {
  for (const stone of stones) {
    if (!stone.active) continue;
    const hitSide = stone.y - STONE_R < ICE_TOP || stone.y + STONE_R > ICE_BOTTOM;
    const pastBack = stone.x - STONE_R > BACK_X;
    const pastEnd = stone.x + STONE_R > ICE_RIGHT;

    if (hitSide || pastBack || pastEnd) {
      stone.active = false;
      stone.removed = true;
      stone.removedReason = hitSide ? 'rail' : 'back';
      stone.vx = 0;
      stone.vy = 0;
      stone.speed = 0;
      events.push({
        type: 'out',
        stoneId: stone.id,
        reason: stone.removedReason,
        x: stone.x,
        y: stone.y,
      });
    }
  }
}

export function stepPhysics(stones, dt, sweepIntensity, iceSheet) {
  const events = [];
  for (const stone of stones) {
    if (!stone.active) continue;
    integrateSingleStone(stone, dt, sweepIntensity, iceSheet);
    if (stone.speed > 10) {
      const last = stone.trail[stone.trail.length - 1];
      if (!last || Math.hypot(last.x - stone.x, last.y - stone.y) >= 8) {
        stone.trail.push({ x: stone.x, y: stone.y, swept: stone.isShooter && sweepIntensity > 0.25 });
        if (stone.trail.length > 140) stone.trail.shift();
      }
    }
  }
  resolveCollisions(stones, events);
  resolveBounds(stones, events);
  return events;
}

export function anyStoneMoving(stones) {
  for (const s of stones) {
    if (s.active && s.speed > STOP_SPEED) return true;
  }
  return false;
}

/**
 * Predicts a full delivery path under either fresh pebble (unswept) or live
 * wake/swept conditions. Stops visually on first collision with another stone.
 */
export function predictShotPath({
  aimAngle,
  weight,
  turn,
  iceSheet,
  existingStones = [],
  startX = RELEASE_X,
  startY = TEE_Y,
  useWakes = true,
  sweepStrength = 0,
}) {
  const speed = speedForWeight(weight);
  const sim = createStone({
    id: -1,
    team: 'crimson',
    x: startX,
    y: startY,
    vx: Math.cos(aimAngle) * speed,
    vy: Math.sin(aimAngle) * speed,
    turn,
    isShooter: true,
  });

  const points = [{ x: sim.x, y: sim.y }];
  let hitStone = null;
  let maxSteps = 920;
  let wakeSamples = 0;
  let wakeSum = 0;

  while (maxSteps-- > 0 && sim.speed > STOP_SPEED) {
    integrateSingleStone(sim, FIXED_DT, sweepStrength, useWakes ? iceSheet : null);
    if (useWakes && iceSheet) {
      const s = iceSheet.sampleAt(sim.x, sim.y);
      wakeSum += s.polish;
      wakeSamples += 1;
    }

    if (maxSteps % 3 === 0) {
      points.push({ x: sim.x, y: sim.y });
    }

    if (sim.y - STONE_R < ICE_TOP || sim.y + STONE_R > ICE_BOTTOM || sim.x > ICE_RIGHT) {
      points.push({ x: sim.x, y: sim.y });
      break;
    }

    for (const other of existingStones) {
      if (!other.active) continue;
      if (Math.hypot(sim.x - other.x, sim.y - other.y) <= STONE_R * 2) {
        hitStone = other;
        points.push({ x: sim.x, y: sim.y });
        maxSteps = 0;
        break;
      }
    }
  }

  return {
    points,
    endX: sim.x,
    endY: sim.y,
    hitStone,
    avgWake: wakeSamples > 0 ? wakeSum / wakeSamples : 0,
    speed,
  };
}

/**
 * Computes the exact calibrated weight (0..1) whose fresh-ice draw stops at
 * targetDist px along the line of travel from RELEASE_X.
 */
export function calibrateWeightForDistance(targetDist) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) * 0.5;
    const path = predictShotPath({
      aimAngle: 0,
      weight: mid,
      turn: 1,
      iceSheet: null,
      useWakes: false,
      sweepStrength: 0,
    });
    const dist = Math.hypot(path.endX - RELEASE_X, path.endY - TEE_Y);
    if (dist < targetDist) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}

export function launchVelocity(aimAngle, weight) {
  const speed = Math.max(SPEED_MIN, speedForWeight(weight));
  return { vx: Math.cos(aimAngle) * speed, vy: Math.sin(aimAngle) * speed, speed };
}
