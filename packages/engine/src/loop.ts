/**
 * Fixed-timestep game loop.
 *
 * Problem: screens refresh at different speeds (60 Hz, 144 Hz...) and frames
 * are never perfectly even. If the game moved by "time since last frame", a
 * fast PC and a slow PC would get slightly different results, and the server
 * and client would disagree. For netcode they MUST agree.
 *
 * Fix: the simulation always advances in equal steps (e.g. exactly 1/60 s).
 * We collect real time in an "accumulator" and run as many fixed steps as fit.
 * Rendering happens separately, as often as the screen wants, and gets `alpha`
 * (0..1 = how far we are between two steps) so drawing can be smooth.
 */
export class FixedLoop {
  private acc = 0;
  private last = 0;
  private handle = 0;
  private running = false;
  tick = 0;

  constructor(
    readonly dt: number,
    private readonly update: (dt: number, tick: number) => void,
    private readonly render: (alpha: number, frameSeconds: number) => void,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const frame = (now: number) => {
      if (!this.running) return;
      let ft = (now - this.last) / 1000;
      this.last = now;
      if (ft > 0.25) ft = 0.25; // tab was hidden: don't try to catch up minutes of game time
      this.acc += ft;
      while (this.acc >= this.dt) {
        this.update(this.dt, this.tick++);
        this.acc -= this.dt;
      }
      this.render(this.acc / this.dt, ft);
      this.handle = requestAnimationFrame(frame);
    };
    this.handle = requestAnimationFrame(frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.handle);
  }
}

/**
 * Same idea for Node (no requestAnimationFrame there). Checks the clock often
 * and runs fixed steps so the average rate is exact even if timers are jittery.
 */
export function startServerLoop(dt: number, update: (tick: number) => void): () => void {
  let tick = 0;
  let last = performance.now();
  let acc = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    acc += (now - last) / 1000;
    last = now;
    if (acc > 0.25) acc = 0.25;
    while (acc >= dt) {
      update(tick++);
      acc -= dt;
    }
  }, 4);
  return () => clearInterval(timer);
}
