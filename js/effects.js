// ============================================================
// EFFECTS: the catch sound, controller buzz and sparkle burst.
// The sound is made with code (Web Audio), so there are no sound files.
// ============================================================

const Effects = {
  audio: null,

  // Browsers only allow sound after the player clicks or presses something.
  // We call this on the first click and when the player enters VR.
  unlockSound() {
    if (!this.audio) {
      const AudioMaker = window.AudioContext || window.webkitAudioContext;
      if (!AudioMaker) {
        console.warn("This browser cannot play game sounds.");
        return;
      }
      this.audio = new AudioMaker();
    }
    if (this.audio.state === "suspended") {
      this.audio.resume().catch((error) => console.warn("Could not turn on sound:", error));
    }
  },

  // A happy rising chime. More stars = more notes.
  playCatchSound(stars) {
    if (!this.audio) return;
    const notes = [523, 659, 784, 1047, 1319, 1568];   // C, E, G, high C, high E, high G
    for (let i = 0; i <= stars; i++) {
      this.playNote(notes[i], i * 0.09, 0.3);
    }
  },

  // A quick "click" like a camera shutter, made from a burst of noise.
  playShutter() {
    if (!this.audio) return;
    const length = Math.floor(this.audio.sampleRate * 0.08);
    const sound = this.audio.createBuffer(1, length, this.audio.sampleRate);
    const samples = sound.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const player = this.audio.createBufferSource();
    const volume = this.audio.createGain();
    player.buffer = sound;
    volume.gain.value = 0.3;
    player.connect(volume).connect(this.audio.destination);
    player.start();
  },

  // Two low notes going down: "not quite!"
  playMiss() {
    if (!this.audio) return;
    this.playNote(330, 0, 0.18);
    this.playNote(247, 0.12, 0.25);
  },

  playNote(frequency, delaySeconds, lengthSeconds) {
    const start = this.audio.currentTime + delaySeconds;
    const tone = this.audio.createOscillator();
    const volume = this.audio.createGain();
    tone.type = "triangle";
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + lengthSeconds);
    tone.connect(volume).connect(this.audio.destination);
    tone.start(start);
    tone.stop(start + lengthSeconds + 0.05);
  },

  // Buzz the controller that caught the plane, if it can buzz.
  vibrate(handEl, stars) {
    const trackedControls = handEl && handEl.components["tracked-controls"];
    const gamepad = trackedControls && trackedControls.controller && trackedControls.controller.gamepad;
    const motor = gamepad && gamepad.hapticActuators && gamepad.hapticActuators[0];
    if (!motor) return;   // a mouse cannot buzz
    // Some headsets give back a promise and some do not, so we handle both.
    Promise.resolve()
      .then(() => motor.pulse(0.4 + stars * 0.1, 80 + stars * 40))
      .catch((error) => console.warn("Controller buzz failed:", error));
  },

  // A glowing ball that grows and fades where the plane was caught.
  burst(position, color) {
    const scene = document.querySelector("a-scene");
    const ball = document.createElement("a-entity");
    ball.setAttribute("geometry", "primitive: sphere; radius: 1; segmentsWidth: 12; segmentsHeight: 8");
    ball.setAttribute("material", `shader: flat; color: ${color}; transparent: true; opacity: 0.7`);
    ball.setAttribute("position", `${position.x} ${position.y} ${position.z}`);
    ball.setAttribute("animation__grow", "property: scale; from: 1 1 1; to: 40 40 40; dur: 600; easing: easeOutQuad");
    ball.setAttribute("animation__fade", "property: components.material.material.opacity; from: 0.7; to: 0; dur: 600; easing: easeOutQuad");
    ball.addEventListener("animationcomplete__fade", () => ball.remove());
    scene.appendChild(ball);
  },
};
