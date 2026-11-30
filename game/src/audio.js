// Cinder Atoll — sound. One job: every sound the game makes, synthesized
// live with WebAudio. No audio files, no network: oscillators and noise
// shaped into chops, pickups, growls and a slow island drone. Silent until
// the player first interacts, and safe to call before that.
export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    musicTimer: 0,
    drone: null,
    noteIndex: 0,

    /** Create the context on the first user gesture. Never throws. */
    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
        this.startDrone();
      } catch (e) {
        this.ctx = null;
      }
    },

    toggleMute() {
      this.muted = !this.muted;
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
      return this.muted;
    },

    /** A short oscillator blip with an envelope. */
    blip(freq, dur, type, vol, slideTo) {
      if (!this.ctx || this.muted) return;
      try {
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, t);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
        gain.gain.setValueAtTime(vol || 0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      } catch (e) {
        /* sound is decoration; a failure never stops the game */
      }
    },

    /** A burst of filtered noise, for chops, hits and traps. */
    noise(dur, vol, freq) {
      if (!this.ctx || this.muted) return;
      try {
        const t = this.ctx.currentTime;
        const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
        const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = freq || 800;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(vol || 0.25, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        src.start(t);
      } catch (e) {
        /* sound is decoration */
      }
    },

    chop() {
      this.noise(0.09, 0.3, 1200);
      this.blip(180, 0.08, 'triangle', 0.15, 90);
    },
    pickup() {
      this.blip(660, 0.12, 'sine', 0.2, 990);
    },
    craft() {
      this.blip(392, 0.1, 'triangle', 0.2);
      setTimeout(() => this.blip(523, 0.14, 'triangle', 0.2), 90);
    },
    cook() {
      this.blip(330, 0.15, 'sine', 0.18, 440);
      setTimeout(() => this.blip(440, 0.2, 'sine', 0.15, 660), 120);
    },
    eat() {
      this.blip(520, 0.08, 'sine', 0.18, 700);
    },
    swing() {
      this.noise(0.12, 0.18, 2400);
    },
    hurt() {
      this.blip(220, 0.25, 'sawtooth', 0.22, 110);
      this.noise(0.15, 0.2, 500);
    },
    bite() {
      this.noise(0.1, 0.25, 900);
    },
    trap() {
      this.noise(0.2, 0.3, 3000);
      this.blip(140, 0.2, 'square', 0.15, 60);
    },
    growl() {
      this.blip(70, 0.7, 'sawtooth', 0.12, 48);
      this.blip(93, 0.6, 'sawtooth', 0.08, 60);
    },
    houndDown() {
      this.blip(311, 0.15, 'triangle', 0.2, 466);
      setTimeout(() => this.blip(466, 0.25, 'triangle', 0.18, 622), 110);
    },
    dawn() {
      this.blip(262, 0.3, 'sine', 0.15, 392);
      setTimeout(() => this.blip(392, 0.4, 'sine', 0.15, 523), 200);
    },
    gameOver() {
      this.blip(196, 0.5, 'sine', 0.2, 98);
      setTimeout(() => this.blip(147, 0.8, 'sine', 0.18, 73), 300);
    },

    /** A low island drone under everything, started once. */
    startDrone() {
      if (!this.ctx || this.drone) return;
      try {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 55;
        gain.gain.value = 0.05;
        osc.connect(gain);
        gain.connect(this.master);
        osc.start();
        this.drone = osc;
      } catch (e) {
        /* sound is decoration */
      }
    },

    /** Called every frame: a slow pentatonic pluck drifts over the drone. */
    tick(dt) {
      if (!this.ctx || this.muted) return;
      this.musicTimer -= dt;
      if (this.musicTimer > 0) return;
      this.musicTimer = 2.2 + Math.random() * 1.6;
      const scale = [262, 294, 330, 392, 440, 523];
      const note = scale[this.noteIndex % scale.length];
      this.noteIndex += 1 + Math.floor(Math.random() * 2);
      this.blip(note, 1.4, 'sine', 0.06);
    },
  };
  return audio;
}
