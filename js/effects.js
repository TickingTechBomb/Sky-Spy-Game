// ============================================================
// EFFECTS: little sounds and controller buzzes.
// The sounds are made with code (Web Audio), so there are no sound files.
// ============================================================

const Effects = {
  audio: null,

  // Browsers only allow sound after the player clicks or presses something.
  // We call this on the first click and when the player enters VR.
  unlockSound() {
    if (!this.audio) {
      const AudioMaker = window.AudioContext || window.webkitAudioContext;
      if (!AudioMaker) {
        console.warn("This browser cannot play sounds.");
        return;
      }
      this.audio = new AudioMaker();
    }
    if (this.audio.state === "suspended") {
      this.audio.resume().catch((error) => console.warn("Could not turn on sound:", error));
    }
  },

  // A soft two-note "ding" when you pick a plane.
  playPick() {
    if (!this.audio) return;
    this.playNote(784, 0, 0.15);
    this.playNote(1047, 0.07, 0.25);
  },

  // A short low note when the info panel closes.
  playClose() {
    if (!this.audio) return;
    this.playNote(523, 0, 0.12);
  },

  playNote(frequency, delaySeconds, lengthSeconds) {
    const start = this.audio.currentTime + delaySeconds;
    const tone = this.audio.createOscillator();
    const volume = this.audio.createGain();
    tone.type = "triangle";
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(0.2, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + lengthSeconds);
    tone.connect(volume).connect(this.audio.destination);
    tone.start(start);
    tone.stop(start + lengthSeconds + 0.05);
  },

  // Buzz a controller, if it can buzz. strength goes from 0 to 1.
  vibrate(handEl, strength, milliseconds) {
    const trackedControls = handEl && handEl.components["tracked-controls"];
    const gamepad = trackedControls && trackedControls.controller && trackedControls.controller.gamepad;
    const motor = gamepad && gamepad.hapticActuators && gamepad.hapticActuators[0];
    if (!motor) return;   // a mouse cannot buzz
    // Some headsets give back a promise and some do not, so we handle both.
    Promise.resolve()
      .then(() => motor.pulse(strength, milliseconds))
      .catch((error) => console.warn("Controller buzz failed:", error));
  },
};
