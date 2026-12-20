// Shared start-up state: the splash screen says when the cars may appear,
// and heavy sections are built one at a time, only while the visitor is not scrolling.
let at = 0;
let lastScroll = 0;
const waiting = new Set<() => void>();

if (typeof window !== "undefined") {
  addEventListener(
    "scroll",
    () => {
      lastScroll = performance.now();
    },
    { passive: true },
  );
  addEventListener(
    "wheel",
    () => {
      lastScroll = performance.now();
    },
    { passive: true },
  );
  addEventListener(
    "touchmove",
    () => {
      lastScroll = performance.now();
    },
    { passive: true },
  );
}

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

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const jobs: { priority: number; run: () => void; cancelled: boolean }[] = [];
let busy = false;

async function work() {
  if (busy) return;
  busy = true;
  while (jobs.length) {
    const job = jobs.shift()!;
    if (job.cancelled) continue;
    await new Promise<void>((r) => boot.onReveal(r));
    // Wait until the page has been still for a moment, and the browser has nothing else to do.
    while (performance.now() - lastScroll < 700) await sleep(250);
    await new Promise<void>((r) =>
      "requestIdleCallback" in window
        ? requestIdleCallback(() => r(), { timeout: 2000 })
        : setTimeout(r, 100),
    );
    if (!job.cancelled) job.run();
    await sleep(3500); // the new section does its first hidden frame before the next one starts
  }
  busy = false;
}

// Lower priority numbers go first. Returns a function that cancels the job.
export function queueBuild(priority: number, run: () => void) {
  const job = { priority, run, cancelled: false };
  jobs.push(job);
  jobs.sort((a, b) => a.priority - b.priority);
  work();
  return () => {
    job.cancelled = true;
  };
}
