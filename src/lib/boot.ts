// Shared start-up state: the splash screen says when the cars may appear.
let at = 0;
const waiting = new Set<() => void>();
export const boot = {
  get revealedAt() {
    return at;
  },
  reveal() {
    if (at) return;
    at = performance.now();
    waiting.forEach((f) => f());
    waiting.clear();
  },
  // Runs now if the reveal already happened, otherwise when it does. Returns an undo function.
  onReveal(f: () => void) {
    if (at) {
      f();
      return () => {};
    }
    waiting.add(f);
    return () => {
      waiting.delete(f);
    };
  },
};
