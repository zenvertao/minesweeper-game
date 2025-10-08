const SOUND_PRESETS = {
  intro: {
    type: "sine",
    gain: 0.22,
    overlap: 0.9,
    sequence: [
      { frequency: 420, duration: 0.18 },
      { frequency: 560, duration: 0.18, pause: -0.06 },
      { frequency: 720, duration: 0.22 }
    ]
  },
  reveal: {
    type: "triangle",
    gain: 0.18,
    sequence: [{ frequency: 560, duration: 0.09 }]
  },
  cascade: {
    type: "triangle",
    gain: 0.14,
    sequence: [
      { frequency: 420, duration: 0.07 },
      { frequency: 520, duration: 0.07, pause: -0.03 }
    ]
  },
  flag: {
    type: "square",
    gain: 0.16,
    sequence: [{ frequency: 320, duration: 0.11 }]
  },
  unflag: {
    type: "square",
    gain: 0.14,
    sequence: [{ frequency: 240, duration: 0.1 }]
  },
  win: {
    type: "sine",
    gain: 0.2,
    sequence: [
      { frequency: 480, duration: 0.14 },
      { frequency: 640, duration: 0.18, pause: -0.06 },
      { frequency: 720, duration: 0.18, pause: -0.04 }
    ]
  },
  loss: {
    type: "sawtooth",
    gain: 0.18,
    release: 0.2,
    sequence: [
      { frequency: 260, duration: 0.18 },
      { frequency: 180, duration: 0.22, pause: -0.05 },
      { frequency: 120, duration: 0.25 }
    ]
  }
};

class SoundManager {
  constructor() {
    this.context = null;
    this.enabled = true;
  }

  ensureContext() {
    if (!this.enabled) return false;
    if (!this.context) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        this.enabled = false;
        return false;
      }
      this.context = new AudioContextClass();
    }
    if (this.context?.state === "suspended") {
      this.context.resume();
    }
    return Boolean(this.context);
  }

  play(key) {
    const preset = SOUND_PRESETS[key];
    if (!preset || !this.ensureContext()) return;

    let startTime = this.context.currentTime + 0.05;
    preset.sequence.forEach((note) => {
      const oscillator = this.context.createOscillator();
      const gainNode = this.context.createGain();
      const duration = note.duration ?? 0.1;
      const wave = note.type ?? preset.type ?? "sine";
      const gain = note.gain ?? preset.gain ?? 0.2;
      const release = note.release ?? preset.release ?? 0.08;

      oscillator.type = wave;
      oscillator.frequency.value = note.frequency;
      gainNode.gain.setValueAtTime(gain, startTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + duration + release);

      oscillator.connect(gainNode);
      gainNode.connect(this.context.destination);

      oscillator.start(startTime);
      oscillator.stop(startTime + duration + release + 0.02);

      startTime += (duration + (note.pause ?? 0)) * (preset.overlap ?? 1);
    });
  }
}

export const sound = new SoundManager();
export const sounds = SOUND_PRESETS;
