const SMOOTH_FPS = 48;
/** Frames are judged in groups. The first ones after a change are slow and do not count. */
const SETTLE = 10;
const GROUP = 35;
/** A faster step has to bring at least this much, otherwise the picture is not what slows the page down. */
const PAYS_OFF = 1.15;

/**
 * Chooses the picture quality from the frame rate. Step 0 looks best, the last step is the fastest.
 *
 * A step down that does not help is taken back: then the computer is busy with something else, or
 * the screen only shows 30 frames per second, and a worse picture would be for nothing.
 */
export class Pace {
  readonly #last: number;
  #step: number;
  #frames = 0;
  #seconds = 0;
  /** Frame rate on the step above, while the current one still has to prove itself. */
  #before: number | null = null;
  #rest = 0;
  #patience = 6;

  constructor(start: number, last: number) {
    this.#step = Math.min(Math.max(start, 0), last);
    this.#last = last;
  }

  get step(): number {
    return this.#step;
  }

  /** Forgets the frames so far, for example because the scene had more to do than usual. */
  restart(): void {
    this.#frames = 0;
    this.#seconds = 0;
  }

  /** Call once per frame. Returns true when the step has changed. */
  frame(seconds: number): boolean {
    if (this.#rest > 0) {
      this.#rest -= seconds;
      return false;
    }
    this.#frames += 1;
    if (this.#frames <= SETTLE) return false;
    this.#seconds += seconds;
    if (this.#frames < SETTLE + GROUP) return false;
    const fps = GROUP / this.#seconds;
    this.restart();

    if (this.#before !== null && fps < this.#before * PAYS_OFF) {
      this.#before = null;
      this.#rest = this.#patience;
      this.#patience *= 2;
      this.#step -= 1;
      return true;
    }
    this.#before = null;
    if (fps >= SMOOTH_FPS || this.#step === this.#last) return false;
    this.#before = fps;
    this.#step += 1;
    return true;
  }
}
