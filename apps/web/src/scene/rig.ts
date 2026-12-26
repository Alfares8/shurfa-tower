import { MathUtils, Quaternion, Vector3, type PerspectiveCamera } from 'three';

const FORWARD = new Vector3(0, 0, -1);
const UP = new Vector3(0, 1, 0);
const lerp = MathUtils.lerp;

/** Where a person stands on a balcony and which way they look at first. */
export interface Standpoint {
  readonly position: Vector3;
  /** Direction on the ground, in radians, measured like the azimuth of the orbit. */
  readonly heading: number;
}

/**
 * Two ways to look at the tower: circling around it and standing on a balcony. `step` blends
 * between them, so a flight is a single number that GSAP can animate.
 */
export class CameraRig {
  /** Direction from the tower to the camera: 0 is south, a quarter turn is east. */
  azimuth = 2.18;
  elevation = 0.035;
  distance = 122;
  readonly focus = new Vector3(0, 23, 0);
  /** 0 = in the air, 1 = on the balcony. */
  step = 0;
  /** Moves the tower away from the middle of the picture, as a share of its width and height. */
  readonly shift = { x: 0, y: 0 };

  #stand: Standpoint = { position: new Vector3(), heading: 0 };
  #look = { heading: 0, pitch: 0 };
  #speed = { x: 0, y: 0 };

  standAt(stand: Standpoint): void {
    this.#stand = stand;
    this.#look = { heading: 0, pitch: -0.03 };
    this.#speed = { x: 0, y: 0 };
  }

  /** A drag in pixels. Keeps its momentum when the finger leaves the screen. */
  drag(dx: number, dy: number): void {
    this.#speed = { x: dx, y: dy };
    this.#turn(dx, dy);
  }

  zoom(factor: number): void {
    this.distance = MathUtils.clamp(this.distance * factor, 72, 190);
  }

  /** Returns true while the camera is still gliding. */
  update(seconds: number, held: boolean): boolean {
    if (held) return true;
    const fade = Math.exp(-seconds * 4.5);
    this.#speed.x *= fade;
    this.#speed.y *= fade;
    const moving = Math.abs(this.#speed.x) + Math.abs(this.#speed.y) > 0.04;
    if (moving) this.#turn(this.#speed.x * seconds * 60, this.#speed.y * seconds * 60);
    return moving;
  }

  apply(camera: PerspectiveCamera, width: number, height: number): void {
    const flat = Math.cos(this.elevation) * this.distance;
    const air = new Vector3(
      this.focus.x + Math.sin(this.azimuth) * flat,
      this.focus.y + Math.sin(this.elevation) * this.distance,
      this.focus.z + Math.cos(this.azimuth) * flat,
    );
    camera.position.copy(air);
    camera.up.copy(UP);
    camera.lookAt(this.focus);
    camera.fov = lerp(width < height ? 38 : 28, width < height ? 72 : 58, this.step);

    if (this.step > 0) {
      const { position, heading } = this.#stand;
      const turn = new Quaternion().setFromAxisAngle(UP, heading + Math.PI + this.#look.heading);
      const nod = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), this.#look.pitch);
      const outside = position.clone().add(FORWARD.clone().applyQuaternion(turn).multiplyScalar(14));
      // A curve through a point in front of the balcony, so the flight never cuts a corner of the tower.
      const t = this.step;
      camera.position.set(0, 0, 0)
        .addScaledVector(air, (1 - t) * (1 - t))
        .addScaledVector(outside, 2 * t * (1 - t))
        .addScaledVector(position, t * t);
      camera.quaternion.slerp(turn.multiply(nod), MathUtils.smoothstep(t, 0.55, 1));
    }

    const [x, y] = [this.shift.x * (1 - this.step), this.shift.y * (1 - this.step)];
    camera.aspect = width / height;
    camera.setViewOffset(width, height, -x * width, y * height, width, height);
    camera.updateMatrixWorld();
  }

  #turn(dx: number, dy: number): void {
    if (this.step > 0.5) {
      this.#look.heading = MathUtils.clamp(this.#look.heading + dx * 0.0028, -1.35, 1.35);
      this.#look.pitch = MathUtils.clamp(this.#look.pitch + dy * 0.0024, -0.55, 0.6);
      return;
    }
    this.azimuth -= dx * 0.0052;
    this.elevation = MathUtils.clamp(this.elevation + dy * 0.0036, -0.09, 1.05);
  }
}
