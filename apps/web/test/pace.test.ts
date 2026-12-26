import { describe, expect, it } from 'vitest';
import { Pace } from '../src/scene/pace.ts';

type Device = (step: number, time: number) => number;

/** Runs a device for some seconds and notes how long it spent on every step. */
function run(seconds: number, rate: Device) {
  const pace = new Pace(0, 3);
  const steps = [0];
  const spent = [0, 0, 0, 0];
  for (let time = 0; time < seconds; ) {
    const frame = 1 / rate(pace.step, time);
    time += frame;
    spent[pace.step]! += frame;
    if (pace.frame(frame)) steps.push(pace.step);
  }
  return { end: pace.step, steps, share: (step: number) => spent[step]! / seconds };
}

const laptop: Device = (step) => [33, 60, 60, 60][step]!;
const oldPhone: Device = (step) => [9, 14, 25, 55][step]!;

describe('Pace', () => {
  it('leaves a fast device on the best step', () => {
    expect(run(120, () => 60).steps).toEqual([0]);
  });

  it('finds the best smooth step and does not try the slow one again', () => {
    expect(run(300, laptop).steps).toEqual([0, 1]);
  });

  it('stays on the fastest step if the device needs it, with ever fewer tries', () => {
    const { share, steps } = run(300, oldPhone);
    expect(share(3)).toBeGreaterThan(0.94);
    expect(steps.length).toBeLessThan(16);
  });

  it('gets sharp again after the graphics chip was busy while the page loaded', () => {
    const { end, share } = run(90, (step, time) => (time < 15 ? oldPhone : laptop)(step, time));
    expect(end).toBe(1);
    expect(share(1)).toBeGreaterThan(0.5);
  });

  it('gets sharp again after a slow moment in the middle of the visit', () => {
    expect(run(120, (step, time) => (time > 20 && time < 30 ? oldPhone : laptop)(step, time)).end).toBe(1);
    expect(run(120, (step, time) => (time > 20 && time < 26 ? 15 : laptop(step, time))).end).toBe(1);
  });

  it('does not blur the picture on a screen that only shows 30 frames', () => {
    const { end, share } = run(300, () => 30);
    expect(end).toBe(0);
    expect(share(0)).toBeGreaterThan(0.95);
  });
});
