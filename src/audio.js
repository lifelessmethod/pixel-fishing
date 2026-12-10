export class SoundEngine {
  constructor() {
    this.context = null;
    this.enabled = true;
    this.musicTimer = 0;
    this.noteIndex = 0;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) this.context = new AudioContext();
    }
    if (this.context?.state === "suspended") this.context.resume().catch(() => {});
  }

  tone(frequency, duration = 0.08, type = "square", volume = 0.035, delay = 0) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.context) return;
    const now = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  play(name) {
    if (name === "click") this.tone(240, 0.04);
    if (name === "cast") { this.tone(190, 0.08); this.tone(310, 0.12, "square", 0.025, 0.07); }
    if (name === "perfect") { this.tone(520, 0.08); this.tone(780, 0.12, "square", 0.03, 0.08); }
    if (name === "bite") { this.tone(640, 0.08); this.tone(640, 0.08, "square", 0.04, 0.15); }
    if (name === "catch") { [392, 523, 659, 784].forEach((n, i) => this.tone(n, 0.16, "square", 0.035, i * 0.08)); }
    if (name === "fail") { this.tone(180, 0.16, "sawtooth"); this.tone(120, 0.22, "sawtooth", 0.025, 0.12); }
    if (name === "buy") { this.tone(440, 0.08); this.tone(660, 0.12, "square", 0.03, 0.08); }
    if (name === "rare") { [523, 659, 784, 1047].forEach((n, i) => this.tone(n, 0.22, "triangle", 0.045, i * 0.1)); }
  }

  update(dt, active) {
    if (!active || !this.enabled || !this.context) return;
    this.musicTimer -= dt;
    if (this.musicTimer <= 0) {
      const notes = [110, 146.83, 164.81, 146.83, 123.47, 164.81, 196, 164.81];
      this.tone(notes[this.noteIndex % notes.length], 0.7, "triangle", 0.009);
      this.noteIndex++;
      this.musicTimer = 1.1;
    }
  }
}
