// Heritage Club Hanging Scoreboard controller.
// Keeps team plaques, bold score digits, End indicator, Golden Hammer badge,
// remaining granite stone pips, and end-by-end tiles synchronized cleanly.

import { STONES_PER_TEAM } from './config.js';

export class ClubScoreboard {
  constructor() {
    this.elCrimsonScore = document.getElementById('score-crimson');
    this.elAmberScore = document.getElementById('score-amber');
    this.elCrimsonPlaque = document.getElementById('plaque-crimson');
    this.elAmberPlaque = document.getElementById('plaque-amber');
    this.elCrimsonHammer = document.getElementById('hammer-crimson');
    this.elAmberHammer = document.getElementById('hammer-amber');
    this.elCrimsonPips = document.getElementById('pips-crimson');
    this.elAmberPips = document.getElementById('pips-amber');
    this.elEndIndicator = document.getElementById('end-indicator');
    this.elEndsStrip = document.getElementById('ends-strip');
    this.elSoundBtn = document.getElementById('btn-sound');
  }

  renderPips(container, teamId, remainingCount) {
    container.innerHTML = '';
    for (let i = 0; i < STONES_PER_TEAM; i++) {
      const pip = document.createElement('span');
      pip.className = `stone-pip ${teamId} ${i < remainingCount ? 'remaining' : 'spent'}`;
      container.appendChild(pip);
    }
  }

  update(state) {
    this.elCrimsonScore.textContent = String(state.scores.crimson);
    this.elAmberScore.textContent = String(state.scores.amber);

    this.elCrimsonPlaque.classList.toggle('active-turn', state.currentTeam === 'crimson' && !state.isEndOver);
    this.elAmberPlaque.classList.toggle('active-turn', state.currentTeam === 'amber' && !state.isEndOver);

    this.elCrimsonHammer.classList.toggle('hidden', state.hammer !== 'crimson');
    this.elAmberHammer.classList.toggle('hidden', state.hammer !== 'amber');

    this.renderPips(this.elCrimsonPips, 'crimson', state.remaining.crimson);
    this.renderPips(this.elAmberPips, 'amber', state.remaining.amber);

    this.elEndIndicator.textContent =
      state.mode === 'practice' ? 'PRACTICE' : `${state.end} / ${state.totalEnds}`;

    // Render authentic curling end-by-end scoring ledger tiles.
    this.elEndsStrip.innerHTML = '';
    const tileCount = state.mode === 'practice' ? 1 : state.totalEnds;
    for (let e = 1; e <= tileCount; e++) {
      const tile = document.createElement('div');
      const rec = state.endHistory.find((h) => h.end === e);
      let cls = 'end-tile';
      let val = e === state.end && !rec ? '·' : '';

      if (rec) {
        if (rec.winner === 'crimson') {
          cls += ' scored-crimson';
          val = `+${rec.points}`;
        } else if (rec.winner === 'amber') {
          cls += ' scored-amber';
          val = `+${rec.points}`;
        } else {
          cls += ' scored-blank';
          val = '0';
        }
      } else if (e === state.end) {
        cls += ' current';
      }

      tile.className = cls;
      tile.innerHTML = `<span class="et-num">${e}</span><span class="et-val">${val}</span>`;
      this.elEndsStrip.appendChild(tile);
    }
  }

  setMuted(muted) {
    this.elSoundBtn.textContent = muted ? 'MUTED' : 'SOUND';
    this.elSoundBtn.classList.toggle('muted', muted);
  }
}
