// Main bootstrap & fixed-timestep simulation loop for PEBBLEWAKE.
// Connects the canvas renderer, heritage club scoreboard, control deck HUD,
// procedural offline audio, input handlers, and deterministic ?shot= presets.

import { PavilionAudio } from './audio.js';
import { FIXED_DT, MAX_ACCUM_DT, SHEET_H, SHEET_W } from './config.js';
import { DeckHud } from './hud.js';
import { InputController } from './input.js';
import { CurlingMatch } from './match.js';
import { RinkRenderer } from './renderer.js';
import { ClubScoreboard } from './scoreboard.js';

function bootstrap() {
  const canvas = document.getElementById('ice-canvas');
  canvas.width = SHEET_W;
  canvas.height = SHEET_H;

  const audio = new PavilionAudio();
  const scoreboard = new ClubScoreboard();
  const hud = new DeckHud();
  const renderer = new RinkRenderer(canvas);
  const match = new CurlingMatch(audio);

  let selectedMode = 'classic6';
  let selectedDiff = 'skip';
  let accumulator = 0;
  let lastTime = performance.now();

  const syncUi = () => {
    scoreboard.update(match.getScoreboardState());
    let wakeBonusFt = match.preview ? match.preview.wakeBonusFt : 0;
    if (match.phase === 'delivering' && match.shooter && match.shooter.trail.length > 0) {
      wakeBonusFt = match.ice.evaluatePathPolish(match.shooter.trail).bonusFt;
    }
    const renderState = match.getRenderState();
    hud.updateControls({
      turn: match.turn,
      weight: match.weight,
      canDeliver: match.phase === 'aim' && match.isHumanTurn(),
      wakeBonusFt: wakeBonusFt,
      sweepCall: match.sweep.call,
      sweepStamina: match.sweep.stamina,
      isSweeping: match.sweep.active,
      turnBanner: renderState.turnBanner,
    });
    hud.showEndCard(match.endSummary);
  };

  const input = new InputController(canvas, {
    onUserGesture: () => audio.ensureContext(),
    isSweepingPhase: () => match.phase === 'delivering' && match.isHumanTurn(),
    onAimChange: (angle) => {
      match.setAim(angle);
      syncUi();
    },
    onAimDelta: (delta) => {
      match.setAim(match.aimAngle + delta);
      syncUi();
    },
    onSetWeight: (weight) => {
      match.setWeight(weight);
      syncUi();
    },
    onWeightDelta: (delta) => {
      match.setWeight(match.weight + delta);
      syncUi();
    },
    onSetTurn: (turn) => {
      match.setTurn(turn);
      syncUi();
    },
    onDeliver: () => {
      if (match.phase === 'aim' && match.isHumanTurn()) {
        match.deliverCurrentShot();
        syncUi();
      }
    },
    onSweepScrub: (amount) => {
      match.sweep.addScrubImpulse(amount);
    },
    onPrimaryAction: () => {
      if (match.phase === 'title') {
        match.startMatch(selectedMode, selectedDiff);
        hud.showTitle(false, selectedMode, selectedDiff);
      } else if (match.phase === 'aim' && match.isHumanTurn()) {
        match.deliverCurrentShot();
      } else if (match.phase === 'end_summary' || match.phase === 'match_over') {
        match.advanceAfterEnd();
      }
      syncUi();
    },
    onToggleHelp: () => {
      const hidden = document.getElementById('help-overlay').classList.contains('hidden');
      hud.showHelp(hidden);
    },
    onToggleMute: () => {
      audio.setMuted(!audio.muted);
      scoreboard.setMuted(audio.muted);
    },
    onQuickRestart: () => {
      match.startMatch(selectedMode, selectedDiff);
      hud.showTitle(false, selectedMode, selectedDiff);
      syncUi();
    },
  });

  // Wire buttons inside top scoreboard, bottom deck, and modals.
  document.getElementById('btn-sound').addEventListener('click', () => {
    audio.setMuted(!audio.muted);
    scoreboard.setMuted(audio.muted);
  });
  document.getElementById('btn-mode').addEventListener('click', () => {
    match.paused = true;
    hud.showHelp(false);
    hud.showTitle(true, selectedMode, selectedDiff);
  });
  document.getElementById('btn-help').addEventListener('click', () => {
    hud.showHelp(true);
  });
  document.getElementById('btn-close-help').addEventListener('click', () => {
    hud.showHelp(false);
  });
  document.getElementById('btn-out-turn').addEventListener('click', () => {
    match.setTurn(-1);
    syncUi();
  });
  document.getElementById('btn-in-turn').addEventListener('click', () => {
    match.setTurn(1);
    syncUi();
  });
  document.getElementById('btn-deliver').addEventListener('click', () => {
    audio.ensureContext();
    match.deliverCurrentShot();
    syncUi();
  });
  document.getElementById('btn-next-end').addEventListener('click', () => {
    match.advanceAfterEnd();
    syncUi();
  });
  document.getElementById('btn-rematch').addEventListener('click', () => {
    match.startMatch(selectedMode, selectedDiff);
    syncUi();
  });

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMode = btn.dataset.mode;
      audio.playWoodTap();
      hud.showTitle(true, selectedMode, selectedDiff);
    });
  });
  document.querySelectorAll('.diff-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      selectedDiff = chip.dataset.diff;
      audio.playWoodTap();
      hud.showTitle(true, selectedMode, selectedDiff);
    });
  });
  document.getElementById('btn-start-match').addEventListener('click', () => {
    audio.ensureContext();
    audio.playWoodTap();
    match.paused = false;
    match.startMatch(selectedMode, selectedDiff);
    hud.showTitle(false, selectedMode, selectedDiff);
    syncUi();
  });

  // Check deterministic ?shot= showcase URL preset.
  const params = new URLSearchParams(window.location.search);
  const preset = params.get('shot');
  if (preset && ['cover', 'aim', 'takeout', 'measure'].includes(preset)) {
    match.loadShowcasePreset(preset);
    hud.showTitle(false, selectedMode, selectedDiff);
    syncUi();
    renderer.render(match.getRenderState());
  } else {
    match.startMatch('classic6', 'skip');
    match.paused = true;
    match.phase = 'title';
    hud.showTitle(true, selectedMode, selectedDiff);
    syncUi();
    renderer.render(match.getRenderState());
  }

  // Expose minimal read/step interface for offline verification tests.
  window.__pebblewake = {
    match,
    renderNow: () => {
      syncUi();
      renderer.render(match.getRenderState());
    },
    getMetrics: () => ({
      phase: match.phase,
      end: match.end,
      scores: { ...match.scores },
      hammer: match.hammer,
      stonesActive: match.stones.filter((s) => s.active).length,
      wakeStrokes: match.ice.wakeStrokes.length,
    }),
  };

  function frame(now) {
    const rawDt = Math.min(MAX_ACCUM_DT, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    accumulator += rawDt;

    while (accumulator >= FIXED_DT) {
      match.step(FIXED_DT, input.isSweepActive());
      accumulator -= FIXED_DT;
    }

    syncUi();
    renderer.render(match.getRenderState());
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

bootstrap();
