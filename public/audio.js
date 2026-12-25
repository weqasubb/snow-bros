// Original Web Audio API Chiptune Arcade Sound & BGM Synthesizer (zero assets)

class ArcadeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmPlaying = false;
    this.bgmMode = 'normal'; // 'normal' | 'boss'
    this.noiseBuffer = null;
    this.lastPlayed = Object.create(null);
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
    }
    if (!this.noiseBuffer && this.ctx) {
      try {
        const sr = this.ctx.sampleRate;
        const len = Math.floor(sr * 0.25);
        const buf = this.ctx.createBuffer(1, len, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        this.noiseBuffer = buf;
      } catch {
        this.noiseBuffer = null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = m;
    if (m) this.stopBGM();
  }

  tone(freq, dur, type = 'square', gainVal = 0.08, endFreq = null, delay = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq != null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
      }
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(gainVal, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Ignore Web Audio glitches on restricted WebViews
    }
  }

  noise(dur = 0.06, gainVal = 0.05, delay = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const gain = this.ctx.createGain();
      const t0 = this.ctx.currentTime + delay;
      const playDur = Math.min(dur, this.noiseBuffer.duration);
      gain.gain.setValueAtTime(gainVal, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + playDur);
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(t0, 0, playDur);
    } catch {
      // Ignore Web Audio glitches on restricted WebViews
    }
  }

  playEvent(ev) {
    if (this.muted || !ev || !ev.type) return;
    // Throttle rapid duplicate SFX to prevent audio-thread spikes on combos
    const now = performance.now();
    const prev = this.lastPlayed[ev.type] || 0;
    if (now - prev < 32) return;
    this.lastPlayed[ev.type] = now;
    switch (ev.type) {
      case 'jump':
        this.tone(240, 0.11, 'square', 0.055, 520);
        break;
      case 'throw':
        this.noise(0.055, 0.04);
        this.tone(ev.power > 1 ? 740 : 600, 0.06, 'triangle', 0.05, 320);
        break;
      case 'coat': {
        const pitch = 380 + (ev.level || 1) * 95;
        this.tone(pitch, 0.065, 'square', 0.06, pitch * 1.25);
        break;
      }
      case 'freeze':
        this.tone(660, 0.07, 'square', 0.07);
        this.tone(880, 0.08, 'square', 0.07, null, 0.05);
        this.tone(1174, 0.12, 'triangle', 0.08, null, 0.1);
        break;
      case 'kick':
        this.tone(180, 0.1, 'sawtooth', 0.09, 90);
        this.noise(0.08, 0.06);
        break;
      case 'bounce':
        this.tone(160, 0.055, 'triangle', 0.06, 110);
        break;
      case 'crush': {
        const c = Math.min(6, ev.combo || 1);
        this.noise(0.07, 0.06);
        this.tone(360 + c * 110, 0.09, 'square', 0.08, 620 + c * 130);
        if (c >= 2) {
          this.tone(880 + c * 90, 0.12, 'triangle', 0.08, null, 0.05);
        }
        break;
      }
      case 'burst':
        this.noise(0.14, 0.07);
        this.tone(440, 0.12, 'triangle', 0.07, 160);
        break;
      case 'enrage':
        this.tone(190, 0.16, 'sawtooth', 0.08, 420);
        break;
      case 'sweep':
        [523, 659, 784, 1046, 1318, 1568].forEach((f, idx) =>
          this.tone(f, 0.1, 'square', 0.075, f * 1.05, idx * 0.055),
        );
        break;
      case 'pumpkinSpawn':
        this.tone(260, 0.22, 'sawtooth', 0.07, 130);
        this.tone(220, 0.22, 'triangle', 0.06, 110, 0.16);
        break;
      case 'pickup':
        this.tone(784, 0.06, 'square', 0.065);
        this.tone(1046, 0.09, 'square', 0.065, null, 0.05);
        break;
      case '1up':
        [523, 659, 784, 1046, 1318].forEach((f, idx) =>
          this.tone(f, 0.09, 'square', 0.08, null, idx * 0.065),
        );
        break;
      case 'hurt':
        this.tone(300, 0.18, 'sawtooth', 0.09, 95);
        this.noise(0.16, 0.07);
        break;
      case 'bossHit':
        this.tone(220, 0.14, 'sawtooth', 0.1, 80);
        this.tone(520, 0.08, 'square', 0.07, 260, 0.04);
        break;
      case 'bossDefeat':
        [440, 554, 659, 880, 1108, 1318].forEach((f, idx) => {
          this.tone(f, 0.14, 'square', 0.08, f * 1.1, idx * 0.08);
          this.noise(0.1, 0.06, idx * 0.09);
        });
        break;
      case 'stageClear':
        [523, 659, 784, 659, 784, 1046].forEach((f, idx) =>
          this.tone(f, 0.11, 'square', 0.075, null, idx * 0.085),
        );
        break;
      case 'gameOver':
        [392, 349, 311, 261].forEach((f, idx) =>
          this.tone(f, 0.22, 'triangle', 0.09, f * 0.9, idx * 0.18),
        );
        break;
      case 'victory':
        [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, idx) =>
          this.tone(f, 0.16, 'square', 0.08, null, idx * 0.11),
        );
        break;
      case 'fire':
        this.tone(280, 0.08, 'sawtooth', 0.04, 140);
        break;
      default:
        break;
    }
  }

  startBGM(mode = 'normal') {
    if (this.muted) return;
    if (this.bgmPlaying && this.bgmMode === mode) return;
    this.stopBGM();
    this.bgmMode = mode;
    this.bgmPlaying = true;
    this.bgmStep = 0;

    // Cheerful bouncy classic arcade melody loop (original composition)
    const normalLead = [
      523, 0, 659, 784, 659, 0, 523, 0,
      587, 0, 698, 880, 784, 0, 659, 0,
      523, 659, 784, 1046, 880, 784, 659, 0,
      587, 659, 698, 587, 523, 0, 392, 0,
    ];
    const normalBass = [
      131, 0, 196, 0, 131, 0, 196, 0,
      147, 0, 220, 0, 196, 0, 165, 0,
      131, 0, 196, 0, 175, 0, 220, 0,
      147, 0, 196, 0, 131, 0, 196, 0,
    ];
    const bossLead = [
      220, 0, 261, 293, 330, 0, 293, 261,
      247, 0, 293, 330, 392, 0, 330, 293,
      220, 330, 440, 392, 349, 330, 293, 261,
      247, 293, 330, 247, 220, 0, 165, 0,
    ];
    const bossBass = [
      110, 110, 0, 110, 131, 131, 0, 131,
      98, 98, 0, 98, 123, 123, 0, 123,
      110, 0, 165, 0, 131, 0, 175, 0,
      123, 0, 165, 0, 110, 0, 110, 0,
    ];

    const lead = mode === 'boss' ? bossLead : normalLead;
    const bass = mode === 'boss' ? bossBass : normalBass;
    const stepMs = mode === 'boss' ? 145 : 165;

    this.bgmTimer = setInterval(() => {
      if (this.muted || document.hidden || !this.ctx || this.ctx.state !== 'running') return;
      const i = this.bgmStep % lead.length;
      if (lead[i]) this.tone(lead[i], 0.11, 'square', 0.022);
      if (bass[i]) this.tone(bass[i], 0.12, 'triangle', 0.032);
      this.bgmStep += 1;
    }, stepMs);
  }

  stopBGM() {
    this.bgmPlaying = false;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const audio = new ArcadeAudio();
