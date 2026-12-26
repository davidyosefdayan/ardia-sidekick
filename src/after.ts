// Ardia drops a timer together with the view whose click or key started it: close the drawer and it never fires.
// These start one step later, when no view is at work, so they always come.
export type Timer = { id: number; done: boolean };

function begin(job: () => void, ms: number, again: boolean): Timer {
  const timer: Timer = { id: 0, done: false };
  void Promise.resolve().then(() => {
    if (timer.done) return;
    if (again) timer.id = setInterval(job, ms);
    else {
      timer.id = setTimeout(() => {
        timer.done = true;
        job();
      }, ms);
    }
  });
  return timer;
}

export const after = (ms: number, job: () => void): Timer => begin(job, ms, false);
export const every = (ms: number, job: () => void): Timer => begin(job, ms, true);
export const nap = (ms: number): Promise<void> => new Promise((resolve) => void after(ms, resolve));

export function cancel(timer: Timer | null): void {
  if (!timer || timer.done) return;
  timer.done = true;
  clearTimeout(timer.id);
  clearInterval(timer.id);
}
