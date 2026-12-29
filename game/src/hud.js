// Bottom integrated timber control deck & lightweight overlay controller.
// Synchronizes turn buttons, calibrated weight meter, Ice Memory wake readout,
// broom heat bar, non-obstructive left-side End Summary card, and mode/help modals.

import { zoneForWeight } from './config.js';

export class DeckHud {
  constructor() {
    this.elOutBtn = document.getElementById('btn-out-turn');
    this.elInBtn = document.getElementById('btn-in-turn');
    this.elWakeDot = document.getElementById('wake-dot');
    this.elWakeLabel = document.getElementById('wake-label');
    this.elWeightZone = document.getElementById('weight-zone-name');
    this.elWeightReadout = document.getElementById('weight-readout');
    this.elWeightFill = document.getElementById('weight-fill');
    this.elWeightMarker = document.getElementById('weight-marker');
    this.elWeightTrack = document.getElementById('weight-track');
    this.elDeliverBtn = document.getElementById('btn-deliver');
    this.elSweepBtn = document.getElementById('btn-sweep');
    this.elHeatFill = document.getElementById('heat-fill');
    this.elSkipCall = document.getElementById('skip-call');
    this.elTurnPill = document.getElementById('turn-pill');

    this.elTitleOverlay = document.getElementById('title-overlay');
    this.elHelpOverlay = document.getElementById('help-overlay');
    this.elEndCard = document.getElementById('end-card');
    this.elEndTitle = document.getElementById('end-card-title');
    this.elEndScore = document.getElementById('end-card-score');
    this.elEndDetail = document.getElementById('end-card-detail');
    this.elEndHammer = document.getElementById('end-card-hammer');
    this.elNextEndBtn = document.getElementById('btn-next-end');
    this.elDifficultyRow = document.getElementById('difficulty-row');
  }

  updateControls({ turn, weight, canDeliver, wakeBonusFt, sweepCall, sweepStamina, isSweeping, turnBanner }) {
    this.elOutBtn.classList.toggle('active', turn < 0);
    this.elInBtn.classList.toggle('active', turn > 0);

    const pct = Math.round(Math.max(0, Math.min(1, weight)) * 100);
    const zone = zoneForWeight(weight);
    this.elWeightZone.textContent = zone.label;
    this.elWeightReadout.textContent = `${pct}%`;
    this.elWeightFill.style.width = `${pct}%`;
    this.elWeightMarker.style.left = `${pct}%`;
    this.elWeightTrack.setAttribute('aria-valuenow', String(pct));
    this.elDeliverBtn.disabled = !canDeliver;

    if (wakeBonusFt >= 0.8) {
      this.elWakeDot.classList.add('hot');
      this.elWakeLabel.textContent = `POLISHED WAKE · +${wakeBonusFt.toFixed(1)}ft GLIDE`;
    } else {
      this.elWakeDot.classList.remove('hot');
      this.elWakeLabel.textContent = 'FRESH PEBBLE · FULL CURL';
    }

    this.elHeatFill.style.width = `${Math.round(Math.max(0, Math.min(1, sweepStamina)) * 100)}%`;
    this.elSkipCall.textContent = sweepCall;
    this.elSweepBtn.classList.toggle('sweeping', Boolean(isSweeping));

    if (turnBanner) {
      this.elTurnPill.textContent = turnBanner;
      this.elTurnPill.classList.remove('hidden');
    } else {
      this.elTurnPill.classList.add('hidden');
    }
  }

  showTitle(visible, selectedMode, selectedDiff) {
    this.elTitleOverlay.classList.toggle('hidden', !visible);
    if (visible) {
      document.querySelectorAll('.mode-btn').forEach((btn) => {
        btn.classList.toggle('selected', btn.dataset.mode === selectedMode);
      });
      document.querySelectorAll('.diff-chip').forEach((chip) => {
        chip.classList.toggle('selected', chip.dataset.diff === selectedDiff);
      });
      const usesAi = selectedMode === 'classic6' || selectedMode === 'quick4';
      this.elDifficultyRow.style.opacity = usesAi ? '1' : '0.35';
    }
  }

  showHelp(visible) {
    this.elHelpOverlay.classList.toggle('hidden', !visible);
  }

  showEndCard(summary) {
    if (!summary) {
      this.elEndCard.classList.add('hidden');
      return;
    }
    this.elEndCard.classList.remove('hidden');
    this.elEndTitle.textContent = summary.matchOver
      ? `MATCH FINAL · ${summary.matchWinnerLabel}`
      : `END ${summary.end} COMPLETE`;

    this.elEndScore.className = 'end-card-score';
    if (summary.winner) {
      this.elEndScore.classList.add(summary.winner);
      this.elEndScore.textContent = `${summary.winner.toUpperCase()} +${summary.points}`;
    } else {
      this.elEndScore.textContent = 'BLANK END · 0';
    }

    this.elEndDetail.textContent = summary.detailText;
    this.elEndHammer.textContent = summary.hammerText;
    this.elNextEndBtn.classList.toggle('hidden', summary.matchOver);
    this.elNextEndBtn.textContent = summary.isFinalButtonLabel ?? 'NEXT END';
  }
}
