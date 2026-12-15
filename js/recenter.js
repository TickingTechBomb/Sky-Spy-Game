// ============================================================
// RECENTER WATCH: notices when the Quest's view is recentered.
// Holding the Meta button (or the Quest itself) can turn the room's
// "forward", which would turn north with it. When that happens:
// - If the Quest says how far it turned, we turn north back and ask you to check it.
// - If not, we ask you to set north again (left thumbstick).
// The note shows on the hand display for a short while.
// ============================================================

const RECENTER_NOTE_SECONDS = 20;

AFRAME.registerComponent("recenter-watch", {
  init() {
    this.note = "";
    this.noteUntil = 0;
    this.el.addEventListener("enter-vr", () => this.watch());
  },

  // The room space the headset uses. It sends "reset" when recentered.
  watch() {
    const space = this.el.renderer.xr.getReferenceSpace();
    if (!space || space === this.watchedSpace) return;
    this.watchedSpace = space;
    space.addEventListener("reset", (event) => this.onRecenter(event));
  },

  onRecenter(event) {
    if (event.transform) {
      const northTurn = northAfterRecenter(PlayerLocation.northTurn(), event.transform.orientation);
      PlayerLocation.saveNorthTurn(northTurn);
      SavedPlaces.updateNorth(PlayerLocation.placeName(), northTurn);
      this.el.emit("north-changed");
      this.showNote("View recentered. North was turned back: check it (left thumbstick to set again).");
    } else {
      this.showNote("View recentered. North may be off: press the left thumbstick to set it again.");
    }
  },

  showNote(text) {
    this.note = text;
    this.noteUntil = performance.now() + RECENTER_NOTE_SECONDS * 1000;
  },

  // The note while it is fresh, or "".
  currentNote() {
    return performance.now() < this.noteUntil ? this.note : "";
  },
});
