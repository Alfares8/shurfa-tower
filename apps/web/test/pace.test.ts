import { describe, expect, it } from 'vitest';
import { Pace } from '../src/scene/pace.ts';

/** Runs a device for some seconds. `rate` says how many frames per second it reaches. */
function run(pace: Pace, seconds: number, rate: (step: number, time: number) => number): number[] {
  const steps = [pace.step];
  for (let time = 0; time < seconds; ) {
    const frame = 1 / rate(pace.step, time);
    time += frame;
    if (pace.frame(frame)) steps.push(pace.step);
  }
  return steps;
}

const laptop = (step: number): number => [33, 60, 60, 60][step] as number;

describe('Pace', () => {
  it('leaves a fast device on the best step', () => {
    expect(run(new Pace(0, 3), 60, () => 60)).toEqual([0]);
  });

  it('goes down until the picture is smooth and stays there', () => {
    expect(run(new Pace(0, 3), 60, laptop)).toEqual([0, 1]);
    expect(run(new Pace(0, 3), 60, (step) => [14, 22, 34, 52][step] as number)).toEqual([0, 1, 2, 3]);
  });

  it('comes back after the computer was busy for a while', () => {
    const pace = new Pace(0, 3);
    run(pace, 60, (step, time) => (time < 9 ? 13 : laptop(step)));
    expect(pace.step).toBe(1);
  });

  it('keeps the good picture when it slows down in the middle of a visit', () => {
    const pace = new Pace(0, 3);
    run(pace, 90, (step, time) => (time > 20 && time < 26 ? 15 : laptop(step)));
    expect(pace.step).toBe(1);
  });

  it('does not blur the picture on a screen that only shows 30 frames', () => {
    const pace = new Pace(0, 3);
    expect(Math.max(...run(pace, 120, () => 30))).toBe(1);
    expect(pace.step).toBe(0);
  });
});
