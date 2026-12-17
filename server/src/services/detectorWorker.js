// One active job and at most one waiting. Only the worker survives between jobs.
// Failed jobs retire their worker before a replacement can receive a new image.
export function detectorWorker(open, { idleMs = 300000, timeoutMs = 60000 } = {}) {
  let worker, idle, tail = Promise.resolve(), pending = 0;

  async function retire() {
    clearTimeout(idle);
    const old = worker;
    worker = undefined;
    if (old) await old.terminate();
  }

  async function run(job) {
    clearTimeout(idle);
    let timer;
    const timeout = Object.assign(new Error("Detector timed out"), { status: 504 });
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => reject(timeout), timeoutMs);
    });
    try {
      if (!worker) {
        const opening = open();
        try {
          worker = await Promise.race([opening, deadline]);
        } catch (error) {
          // An initializer can finish after the deadline.
          opening.then(late => late.terminate()).catch(() => {});
          throw error;
        }
      }
      return await Promise.race([job(worker), deadline]);
    } catch (error) {
      await retire();
      if (error === timeout) throw timeout;
      throw new Error("Local detector unavailable");
    } finally {
      clearTimeout(timer);
      if (worker) idle = setTimeout(() => retire().catch(() => {}), idleMs).unref();
    }
  }

  return async job => {
    if (pending >= 2) throw Object.assign(new Error("Detector busy. Please retry."), { status: 503 });
    pending++;
    const result = tail.then(() => run(job));
    // Never retain a resolved result (including OCR text) as the queue tail.
    tail = result.then(() => {}, () => {});
    try { return await result; } finally { pending--; }
  };
}
