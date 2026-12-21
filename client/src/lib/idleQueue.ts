/**
 * One shared queue for CPU work that can wait (geometry building, texture generation): jobs run in
 * browser idle time, as many per idle period as fit, and at least one per short timeout so the queue
 * always drains even while the page stays busy. Each job is its own short task, never one long one.
 */
type Job = () => void;
type Deadline = { timeRemaining: () => number };

const queue: Job[] = [];
let scheduled = false;

function run(deadline: Deadline) {
  scheduled = false;
  do queue.shift()?.();
  while (queue.length > 0 && deadline.timeRemaining() > 6);
  if (queue.length > 0) schedule();
}

function schedule() {
  if (scheduled) return;
  scheduled = true;
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 300 });
  else globalThis.setTimeout(() => run({ timeRemaining: () => 0 }), 16);
}

/** Runs `fn` in an idle slot; resolves with its result. */
export function runWhenIdle<T>(fn: () => T): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    queue.push(() => {
      try {
        resolve(fn());
      } catch (e) {
        reject(e);
      }
    });
    schedule();
  });
}
