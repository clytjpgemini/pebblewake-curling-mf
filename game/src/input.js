// Unified keyboard & mouse input controller for PEBBLEWAKE.
// Supports smooth ice aiming, direct weight slider dragging, scroll wheel fine
// weight calibration, 1-7 named shot presets, Q/E handle turn toggle, and
// Space/A-D/mouse-scrub active sweeping.

import { ICE_LEFT, RELEASE_X, TEE_Y, WEIGHT_ZONES } from './config.js';

export class InputController {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.sweepHeld = false;
    this.draggingWeight = false;
    this.lastScrubX = null;
    this.lastScrubY = null;
    this.weightTrack = document.getElementById('weight-track');
    this.sweepBtn = document.getElementById('btn-sweep');

    this.bindEvents();
  }

  canvasCoords(event) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / (rect.width || 1);
    const scaleY = this.canvas.height / (rect.height || 1);
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  weightFromEvent(event) {
    const rect = this.weightTrack.getBoundingClientRect();
    return Math.max(0, Math.min(1, (event.clientX - rect.left) / (rect.width || 1)));
  }

  bindEvents() {
    this.canvas.addEventListener('pointermove', (e) => {
      const pt = this.canvasCoords(e);
      if (this.handlers.isSweepingPhase()) {
        if (this.lastScrubX !== null) {
          const move = Math.hypot(pt.x - this.lastScrubX, pt.y - this.lastScrubY);
          if (move > 5) this.handlers.onSweepScrub(Math.min(0.42, move * 0.015));
        }
        this.lastScrubX = pt.x;
        this.lastScrubY = pt.y;
        return;
      }
      this.lastScrubX = null;
      if (pt.x > ICE_LEFT + 30) {
        const dx = Math.max(120, pt.x - RELEASE_X);
        const dy = pt.y - TEE_Y;
        const aimAngle = Math.max(-0.34, Math.min(0.34, Math.atan2(dy, dx)));
        this.handlers.onAimChange(aimAngle, pt.x, pt.y);
      }
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.handlers.onUserGesture();
      if (this.handlers.isSweepingPhase()) {
        this.sweepHeld = true;
        return;
      }
      const pt = this.canvasCoords(e);
      if (pt.x > ICE_LEFT + 30) {
        const dx = Math.max(120, pt.x - RELEASE_X);
        const dy = pt.y - TEE_Y;
        const aimAngle = Math.max(-0.34, Math.min(0.34, Math.atan2(dy, dx)));
        this.handlers.onAimChange(aimAngle, pt.x, pt.y);
        this.handlers.onDeliver();
      }
    });

    window.addEventListener('pointerup', () => {
      this.sweepHeld = false;
      this.draggingWeight = false;
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.025 : -0.025;
        this.handlers.onWeightDelta(delta);
      },
      { passive: false },
    );

    this.weightTrack.addEventListener('pointerdown', (e) => {
      this.handlers.onUserGesture();
      this.draggingWeight = true;
      this.handlers.onSetWeight(this.weightFromEvent(e));
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.draggingWeight) return;
      this.handlers.onSetWeight(this.weightFromEvent(e));
    });

    this.sweepBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.handlers.onUserGesture();
      this.sweepHeld = true;
    });
    this.sweepBtn.addEventListener('pointerleave', () => {
      this.sweepHeld = false;
    });

    window.addEventListener('keydown', (e) => {
      if (e.repeat && (e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'KeyH' || e.code === 'KeyM')) {
        return;
      }
      this.handlers.onUserGesture();

      switch (e.code) {
        case 'ArrowUp':
        case 'KeyW':
          e.preventDefault();
          this.handlers.onAimDelta(-0.015);
          break;
        case 'ArrowDown':
        case 'KeyS':
          e.preventDefault();
          this.handlers.onAimDelta(0.015);
          break;
        case 'ArrowRight':
          e.preventDefault();
          this.handlers.onWeightDelta(0.025);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          this.handlers.onWeightDelta(-0.025);
          break;
        case 'KeyQ':
          this.handlers.onSetTurn(-1);
          break;
        case 'KeyE':
          this.handlers.onSetTurn(1);
          break;
        case 'Space':
          e.preventDefault();
          if (this.handlers.isSweepingPhase()) {
            this.sweepHeld = true;
          } else {
            this.handlers.onPrimaryAction();
          }
          break;
        case 'KeyA':
        case 'KeyD':
          if (this.handlers.isSweepingPhase()) {
            this.handlers.onSweepScrub(0.28);
          }
          break;
        case 'Enter':
          this.handlers.onPrimaryAction();
          break;
        case 'KeyH':
          this.handlers.onToggleHelp();
          break;
        case 'KeyM':
          this.handlers.onToggleMute();
          break;
        case 'KeyR':
          this.handlers.onQuickRestart();
          break;
        default: {
          const zone = WEIGHT_ZONES.find((z) => `Digit${z.key}` === e.code);
          if (zone) this.handlers.onSetWeight(zone.defaultWeight);
          break;
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') this.sweepHeld = false;
    });
  }

  isSweepActive() {
    return this.sweepHeld;
  }
}
