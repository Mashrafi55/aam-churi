/**
 * Keyboard + touch controls.
 * Touch: a thumb anywhere on the left half = joystick (up on the stick is up on the screen);
 * the big button = shake the tree or shove a rival; the small one = run.
 * Keyboard: WASD / arrows move, Space = shake / shove, Shift = run.
 */
export class Controls {
  jx = 0; // stick, -1..1 (right / down positive)
  jy = 0;
  act = false; // the big button is down
  sprint = false;
  private taps = 0; // fresh presses of the big button not yet used by the game
  private keys = new Set<string>();
  private stickId = -1;
  private sx = 0;
  private sy = 0;
  private tx = 0;
  private ty = 0;
  private actBtn = false;
  private sprintBtn = false;

  constructor(private stick: HTMLElement, act: HTMLElement, sprint: HTMLElement) {
    addEventListener("keydown", (e) => {
      if (!e.repeat && (e.code === "Space" || e.code === "KeyJ")) this.taps++;
      this.keys.add(e.code);
      if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => this.reset());
    const knob = stick.firstElementChild as HTMLElement;
    const R = 52;
    addEventListener("pointerdown", (e) => {
      if ((e.target as HTMLElement).closest("button, .screen")) return;
      const touch = e.pointerType !== "mouse";
      if (touch && this.stickId === -1 && e.clientX < innerWidth * 0.55 && e.clientY > innerHeight * 0.25) {
        this.stickId = e.pointerId;
        this.sx = e.clientX;
        this.sy = e.clientY;
        stick.style.display = "block";
        stick.style.left = `${this.sx}px`;
        stick.style.top = `${this.sy}px`;
        knob.style.transform = "";
      }
    });
    addEventListener("pointermove", (e) => {
      if (e.pointerId === this.stickId) {
        let dx = e.clientX - this.sx;
        let dy = e.clientY - this.sy;
        const d = Math.hypot(dx, dy);
        if (d > R) (dx *= R / d), (dy *= R / d);
        this.tx = dx / R;
        this.ty = dy / R;
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
      }
    });
    const end = (e: PointerEvent): void => {
      if (e.pointerId === this.stickId) {
        this.stickId = -1;
        this.tx = this.ty = 0;
        stick.style.display = "none";
      }
    };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    const hold = (el: HTMLElement, set: (v: boolean) => void): void => {
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        el.classList.add("down");
        set(true);
      });
      for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) {
        el.addEventListener(ev, () => {
          el.classList.remove("down");
          set(false);
        });
      }
    };
    hold(act, (v) => {
      if (v && !this.actBtn) this.taps++;
      this.actBtn = v;
    });
    hold(sprint, (v) => (this.sprintBtn = v));
    addEventListener("contextmenu", (e) => e.preventDefault());
  }

  reset(): void {
    this.keys.clear();
    this.tx = this.ty = this.jx = this.jy = 0;
    this.actBtn = this.sprintBtn = this.act = this.sprint = false;
    this.taps = 0;
    this.stickId = -1;
    this.stick.style.display = "none";
  }

  private down(...codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }

  /** One fresh press of the big button, if there is one waiting. Call once per game tick. */
  takeTap(): boolean {
    if (this.taps <= 0) return false;
    this.taps--;
    return true;
  }

  /** Read the controls once per frame. */
  poll(): void {
    const kx = (this.down("KeyD", "ArrowRight") ? 1 : 0) - (this.down("KeyA", "ArrowLeft") ? 1 : 0);
    const ky = (this.down("KeyS", "ArrowDown") ? 1 : 0) - (this.down("KeyW", "ArrowUp") ? 1 : 0);
    this.jx = kx || this.tx;
    this.jy = ky || this.ty;
    this.act = this.actBtn || this.down("Space", "KeyJ");
    this.sprint = this.sprintBtn || this.down("ShiftLeft", "ShiftRight", "KeyK");
  }
}
