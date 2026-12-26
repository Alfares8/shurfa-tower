const SMOOTH_FPS = 48;
/** Frames are judged in groups. The first ones after a change are slow and do not count. */
const SETTLE = 10;
const GROUP = 35;
/** A better picture is tried for a moment only, so nobody has to watch it stutter. */
const TRIAL = 12;
/** A step down has to raise the frame rate by at least this much. */
const PAYS_OFF = 1.15;

/**
 * Chooses the picture quality from the frame rate. Step 0 looks best, the last step is the fastest.
 *
 * Slow frames do not always mean a slow device, it may just be busy with something else. So a step
 * down that does not help is taken back, and after some smooth seconds a better step is tried again.
 * Every failure doubles the time until the next try.
 */
export class Pace {
  readonly #start: number;
  readonly #last: number;
  #step: number;
  /** Climbing ends here. A first step that was too slow from the beginning is not tried again. */
  #best: number;
  #proven = false;
  #move: 'none' | 'down' | 'up' = 'none';
  #before = 0;
  #frames = 0;
  #seconds = 0;
  #smooth = 0;
  #rest = 0;
  #patience = 6;

  constructor(start: number, last: number) {
    this.#start = this.#step = this.#best = Math.min(Math.max(start, 0), last);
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
    const move = this.#move;
    const group = move === 'up' ? TRIAL : GROUP;
    this.#frames += 1;
    if (this.#frames <= SETTLE) return false;
    this.#seconds += seconds;
    if (this.#frames < SETTLE + group) return false;
    const time = this.#seconds;
    const fps = group / time;
    this.restart();
    this.#move = 'none';

    if (move === 'down' && fps < this.#before * PAYS_OFF) {
      this.#rest = this.#patience;
      this.#patience *= 2;
      return this.#go(-1);
    }
    if (fps >= SMOOTH_FPS) {
      this.#proven ||= this.#step === this.#start;
      this.#smooth += time;
      if (this.#step === this.#best || this.#smooth < this.#patience) return false;
      this.#move = 'up';
      return this.#go(-1);
    }
    this.#smooth = 0;
    if (this.#step === this.#last) return false;
    if (move === 'up') {
      this.#patience *= 2;
    } else {
      this.#move = 'down';
      this.#before = fps;
    }
    if (this.#step === this.#start && !this.#proven) this.#best = this.#start + 1;
    return this.#go(1);
  }

  #go(by: 1 | -1): true {
    this.#step += by;
    this.#smooth = 0;
    return true;
  }
}
