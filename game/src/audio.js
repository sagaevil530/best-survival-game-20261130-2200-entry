// All sound is synthesised with WebAudio: short oscillator and filtered-noise blips for
// chops, pickups, crafting and hurt, and a low night drone that fades in after dark. Nothing is
// loaded from a file, and the context is only created after the player's first gesture, so a
// screenshot run never touches audio at all.
export function createAudio() {
  let context = null;
  let master = null;
  let drone = null;
  let droneGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
    } catch {
      return false;
    }
    return true;
  }

  /** Call from a user gesture (the title screen's start click) so the browser allows sound. */
  function unlock() {
    if (!ensure()) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!context || muted) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(dur, vol, filterFreq) {
    if (!context || muted) return;
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * dur));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      if (droneGain) droneGain.gain.value = muted ? 0 : 0.05;
      return muted;
    },
    chop() {
      tone(180, 0.09, 'triangle', 0.5, 90);
      noise(0.06, 0.25, 900);
    },
    pickup() {
      tone(660, 0.08, 'sine', 0.35, 990);
    },
    craft() {
      tone(523, 0.1, 'sine', 0.35);
      setTimeout(() => tone(784, 0.14, 'sine', 0.3), 90);
    },
    eat() {
      tone(420, 0.07, 'sine', 0.3, 300);
      setTimeout(() => tone(520, 0.07, 'sine', 0.25, 380), 70);
    },
    hurt() {
      tone(140, 0.25, 'sawtooth', 0.4, 60);
      noise(0.18, 0.3, 500);
    },
    banish() {
      tone(880, 0.3, 'sine', 0.3, 1760);
      noise(0.2, 0.15, 2400);
    },
    fire() {
      noise(0.35, 0.2, 700);
      tone(220, 0.2, 'triangle', 0.2, 330);
    },
    dawn() {
      tone(392, 0.2, 'sine', 0.3);
      setTimeout(() => tone(523, 0.25, 'sine', 0.3), 140);
      setTimeout(() => tone(659, 0.3, 'sine', 0.28), 280);
    },
    /** The night drone: a low detuned pair that fades in at dusk and out at dawn. */
    setNight(level) {
      if (!ensure()) return;
      if (!drone) {
        drone = [context.createOscillator(), context.createOscillator()];
        droneGain = context.createGain();
        droneGain.gain.value = 0;
        drone[0].type = 'sine';
        drone[1].type = 'sine';
        drone[0].frequency.value = 55;
        drone[1].frequency.value = 55.7;
        drone[0].connect(droneGain);
        drone[1].connect(droneGain);
        droneGain.connect(master);
        drone[0].start();
        drone[1].start();
      }
      const target = muted ? 0 : level * 0.06;
      droneGain.gain.setTargetAtTime(target, context.currentTime, 0.8);
    },
  };
}
