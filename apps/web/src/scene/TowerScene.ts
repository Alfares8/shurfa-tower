import { balconyDepth, FLATS, floorLevel, frontAt, towardsSun, type Flat, type SunPosition } from '@shurfa/core';
import { gsap } from 'gsap';
import {
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Raycaster,
  RGBFormat,
  Scene,
  ShaderMaterial,
  UnsignedInt101111Type,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Mesh,
  type Texture,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Water } from 'three/examples/jsm/objects/Water.js';
import { createBuilding, DETAILS, flatOfFace, LOBBY_STATE, standAt, STATE_COUNT, type Building } from './building.ts';
import { createFacadeMaterial, FlatStates } from './facade.ts';
import { moodAt } from './mood.ts';
import { CameraRig } from './rig.ts';
import { applyMood, createSky, createSkyUniforms, SKY_GLSL, type SkyUniforms } from './sky.ts';
import { createSurroundings, type Surroundings } from './surroundings.ts';
import { createSea } from './water.ts';

export interface SceneEvents {
  /** The flat under the pointer has changed. */
  readonly onHover: (flat: Flat | null, at: { x: number; y: number }) => void;
  readonly onPick: (flat: Flat | null) => void;
}

/** The first evening starts with the sun still high and ends when the windows glow. */
const INTRO = { from: 955, to: 1114, seconds: 7.5 } as const;
/** Radians per second, until the visitor takes over. */
const DRIFT = 0.012;
/** From here the moon lights the scene once the sun has gone. */
const MOON: SunPosition = { altitude: 48, azimuth: 205 };
const CLICK_DISTANCE = 5;

/** From best to fastest. A device that cannot keep up moves one step down, never up again. */
const QUALITIES = [
  { ratio: 1.5, mirror: 1024, bloom: true },
  { ratio: 1, mirror: 640, bloom: true },
  { ratio: 1, mirror: 448, bloom: false },
  { ratio: 0.75, mirror: 384, bloom: false },
] as const;
const SMOOTH_FPS = 48;
const FRAMES_TO_JUDGE = 45;
/** The shadow is drawn again when the sun has moved this far, as a cosine: three quarters of a degree. */
const SHADOW_STEP = Math.cos(Math.PI / 240);
/** While the sun moves, every frame costs more. Such frames say little about the frames to come. */
const SETTLED_AFTER = 400;

function createRailingMaterial(sky: SkyUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: sky,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vOut;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vOut = normal;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vOut;
      ${SKY_GLSL}
      void main() {
        vec3 view = normalize(vWorld - cameraPosition);
        vec3 normal = normalize(vOut) * -sign(dot(view, vOut));
        vec3 mirrored = reflect(view, normal);
        float mirror = 0.07 + 0.93 * pow(1.0 - max(dot(-view, normal), 0.0), 5.0);
        vec3 color = skyColor(vec3(mirrored.x, abs(mirrored.y), mirrored.z));
        color += uSunColor * pow(max(dot(mirrored, uSun), 0.0), 900.0) * 12.0;
        gl_FragColor = vec4(color, clamp(mirror + 0.04, 0.0, 0.85));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Owns everything WebGL. React tells it the time, the lamps and the chosen flat; how that looks
 * and moves is decided in here.
 */
export class TowerScene {
  readonly rig = new CameraRig();
  readonly #renderer: WebGLRenderer;
  readonly #composer: EffectComposer;
  readonly #bloom: UnrealBloomPass;
  readonly #scene = new Scene();
  readonly #camera = new PerspectiveCamera(28, 1, 0.2, 6000);
  readonly #sky = createSkyUniforms();
  readonly #states = new FlatStates(STATE_COUNT);
  readonly #lamps = { uStates: { value: this.#states.texture }, uCount: { value: STATE_COUNT }, uLamps: { value: 1 } };
  readonly #sun = new DirectionalLight('#ffffff', 1);
  readonly #ambient = new HemisphereLight('#ffffff', '#ffffff', 1);
  readonly #building: Building;
  readonly #surroundings: Surroundings;
  readonly #sea: Water;
  readonly #resize: ResizeObserver;
  readonly #raycaster = new Raycaster();
  readonly #events: SceneEvents;
  readonly #canvas: HTMLCanvasElement;
  readonly #still: boolean;
  readonly #fixedQuality: boolean;
  readonly #shadowFrom = new Vector3();
  readonly #levels = new Float32Array(FLATS.length);
  readonly #marks = new Float32Array(FLATS.length);
  readonly #listeners = new AbortController();

  #untouched = true;
  #hovered: number | null = null;
  #selected: number | null = null;
  #pointer: { x: number; y: number; travelled: number } | null = null;
  #lastFrame = 0;
  #quality = 0;
  #judged = { frames: 0, seconds: 0 };
  #sunMovedAt = 0;
  #changed = true;

  /** `quality` fixes one of the steps from best (0) to fastest, for tests and pictures. */
  constructor(canvas: HTMLCanvasElement, events: SceneEvents, options: { still: boolean; quality: number | null }) {
    this.#canvas = canvas;
    this.#events = events;
    this.#still = options.still;
    this.#fixedQuality = options.quality !== null;
    this.#quality = Math.min(Math.max(options.quality ?? 0, 0), QUALITIES.length - 1);

    this.#renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.#renderer.toneMapping = NeutralToneMapping;
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.shadowMap.type = PCFShadowMap;
    // The tower stands still, so its shadow only has to be drawn when the sun has moved.
    this.#renderer.shadowMap.autoUpdate = false;

    this.#building = createBuilding(createFacadeMaterial(this.#sky, this.#lamps), createRailingMaterial(this.#sky), this.#lamps);
    this.#surroundings = createSurroundings(this.#sky, this.#lamps.uLamps);
    this.#sea = createSea(this.#sky, { width: 1024, height: 512 });
    this.#states.setLamp(LOBBY_STATE, 1);

    const { shadow } = this.#sun;
    this.#sun.castShadow = true;
    shadow.mapSize.setScalar(2048);
    Object.assign(shadow.camera, { left: -72, right: 72, top: 72, bottom: -72, near: 20, far: 420 });
    shadow.bias = -0.0005;
    shadow.normalBias = 0.08;
    this.#sun.target.position.set(0, 14, 0);
    this.#scene.add(createSky(this.#sky), this.#building.group, this.#surroundings.group, this.#sea, this.#sun, this.#sun.target, this.#ambient);

    this.#camera.layers.enable(DETAILS);
    // Half the memory traffic of the usual format, which is what small graphics chips lack.
    const target = new WebGLRenderTarget(1, 1, { format: RGBFormat, type: UnsignedInt101111Type, samples: 4 });
    this.#composer = new EffectComposer(this.#renderer, target);
    this.#bloom = new UnrealBloomPass(new Vector2(1, 1), 0.3, 0.8, 0.95);
    this.#composer.addPass(new RenderPass(this.#scene, this.#camera));
    this.#composer.addPass(this.#bloom);
    this.#composer.addPass(new OutputPass());

    this.#listen();
    this.#resize = new ResizeObserver(() => this.#fit());
    this.#resize.observe(canvas);
    this.#fit();
    this.#renderer.setAnimationLoop((time) => this.#frame(time));
  }

  setSun(sun: SunPosition): void {
    this.#sunMovedAt = performance.now();
    const mood = moodAt(sun.altitude);
    const direction = towardsSun(sun);
    applyMood(this.#sky, mood, direction);
    const light = towardsSun(sun.altitude > -4 ? sun : MOON);
    this.#sun.position.set(light.x, Math.max(light.y, 0.02), light.z).multiplyScalar(200).add(this.#sun.target.position);
    this.#sun.color.copy(mood.sun);
    this.#sun.intensity = mood.sunPower;
    this.#ambient.color.copy(mood.high).lerp(mood.zenith, 0.3);
    this.#ambient.groundColor.copy(mood.horizon).lerp(mood.water, 0.45);
    this.#ambient.intensity = mood.ambientPower * 1.35;
    this.#renderer.toneMappingExposure = mood.exposure;
    this.#lamps.uLamps.value = mood.lamps;
    (this.#sea.material as ShaderMaterial).uniforms['waterColor']!.value.copy(mood.water);
    this.#surroundings.update();
    const towards = new Vector3(light.x, light.y, light.z);
    if (this.#shadowFrom.dot(towards) < SHADOW_STEP) {
      this.#shadowFrom.copy(towards);
      this.#renderer.shadowMap.needsUpdate = true;
    }
    this.#changed = true;
  }

  /** Switches the lamps of all flats, floor after floor. */
  setLamps(lit: (flat: Flat) => boolean): void {
    for (const flat of FLATS) {
      const level = lit(flat) ? 1 : 0;
      const current = this.#levels[flat.index] as number;
      gsap.killTweensOf(this.#levels, String(flat.index));
      if (Math.abs(current - level) < 0.01) continue;
      gsap.to(this.#levels, {
        [flat.index]: level,
        duration: this.#seconds(0.5),
        delay: this.#seconds(flat.floor * 0.035 + (flat.index % 8) * 0.03),
        ease: 'power2.inOut',
        onUpdate: () => {
          this.#states.setLamp(flat.index, this.#levels[flat.index] as number);
          this.#changed = true;
        },
      });
    }
  }

  /** Marks a flat and turns the camera towards it. */
  select(flat: Flat | null): void {
    if (flat) this.#untouched = false;
    this.#selected = flat?.index ?? null;
    this.#refreshMarks();
    if (!flat) return;
    const { heading } = this.#frontOf(flat);
    // The shorter way round.
    const turn = ((((heading - this.rig.azimuth) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    const aside = 0.5 * Math.sign(turn || 1);
    if (Math.abs(turn) > 0.62) this.#move({ azimuth: this.rig.azimuth + turn - aside, elevation: 0.12 }, 1.6);
  }

  /** Flies onto the balcony, or back into the air. */
  stand(flat: Flat | null): void {
    gsap.killTweensOf(this.rig, 'step');
    if (flat) {
      const { heading, position } = this.#frontOf(flat);
      const turn = ((((heading - this.rig.azimuth) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
      if (this.rig.step === 0) this.#move({ azimuth: this.rig.azimuth + turn }, 1.7);
      this.rig.standAt({ position, heading });
    }
    gsap.to(this.rig, { step: flat ? 1 : 0, duration: this.#seconds(flat ? 3.4 : 2.4), delay: this.#seconds(flat ? 0.5 : 0), ease: 'power2.inOut', onUpdate: () => void (this.#changed = true) });
  }

  /** Lets the sun set while the camera comes closer. Any touch ends it early. */
  playIntro(onMinute: (minute: number) => void): void {
    if (this.#still) return onMinute(INTRO.to);
    const clock = { minute: INTRO.from as number };
    const rig = { azimuth: 1.15, elevation: 0.2, distance: 165 };
    Object.assign(this.rig, rig);
    const tweens = [
      gsap.to(clock, { minute: INTRO.to, duration: INTRO.seconds, ease: 'power1.inOut', onUpdate: () => onMinute(Math.round(clock.minute * 4) / 4) }),
      gsap.to(this.rig, { azimuth: 2.18, elevation: 0.035, distance: 122, duration: INTRO.seconds, ease: 'power2.inOut' }),
    ];
    const stop = (): void => tweens.forEach((tween) => tween.kill());
    for (const type of ['pointerdown', 'keydown', 'wheel'] as const) addEventListener(type, stop, { once: true, signal: this.#listeners.signal });
  }

  /** Makes room for text next to the tower. */
  setShift(x: number, y: number, immediately = false): void {
    gsap.to(this.rig.shift, { x, y, duration: immediately ? 0 : this.#seconds(1.2), ease: 'power2.inOut', onUpdate: () => void (this.#changed = true) });
  }

  #move(goal: { azimuth?: number; elevation?: number; distance?: number }, seconds: number): void {
    gsap.to(this.rig, { ...goal, duration: this.#seconds(seconds), ease: 'power2.inOut', overwrite: 'auto', onUpdate: () => void (this.#changed = true) });
  }

  dispose(): void {
    this.#renderer.setAnimationLoop(null);
    this.#listeners.abort();
    this.#resize.disconnect();
    gsap.killTweensOf([this.rig, this.rig.shift, this.#levels, this.#marks]);
    this.#scene.traverse((object) => (object as Mesh).geometry?.dispose());
    this.#composer.dispose();
    this.#renderer.dispose();
  }

  #seconds(duration: number): number {
    return this.#still ? 0 : duration;
  }

  /** Close to the glass, so floor and ceiling frame the view. */
  #frontOf(flat: Flat): { heading: number; position: Vector3 } {
    const s = standAt(flat);
    const front = frontAt(s);
    const depth = Math.max(balconyDepth(s, flat.floor) - 2.75, 0.35);
    return {
      heading: Math.atan2(front.nx, front.nz),
      position: new Vector3(front.x + front.nx * depth, floorLevel(flat.floor) + 1.62, front.z + front.nz * depth),
    };
  }

  #refreshMarks(): void {
    for (const { index } of FLATS) {
      const mark = index === this.#selected ? 1 : index === this.#hovered ? 0.6 : 0;
      if (this.#marks[index] === mark) continue;
      gsap.to(this.#marks, {
        [index]: mark,
        duration: this.#seconds(0.25),
        overwrite: 'auto',
        onUpdate: () => {
          this.#states.setMark(index, this.#marks[index] as number);
          this.#changed = true;
        },
      });
    }
  }

  #flatUnder(event: PointerEvent): Flat | null {
    const box = this.#canvas.getBoundingClientRect();
    const at = new Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    this.#raycaster.setFromCamera(at, this.#camera);
    const hit = this.#raycaster.intersectObjects([...this.#building.pickable], false)[0];
    if (!hit?.face) return null;
    const index = flatOfFace(hit.object as Mesh, hit.face.a);
    return index === null ? null : (FLATS[index] ?? null);
  }

  #listen(): void {
    const { signal } = this.#listeners;
    const canvas = this.#canvas;
    canvas.style.touchAction = 'pan-y';
    canvas.addEventListener('pointerdown', (event) => {
      canvas.setPointerCapture(event.pointerId);
      this.#untouched = false;
      this.#pointer = { x: event.clientX, y: event.clientY, travelled: 0 };
    }, { signal });
    canvas.addEventListener('pointermove', (event) => {
      if (this.#pointer) {
        const [dx, dy] = [event.clientX - this.#pointer.x, event.clientY - this.#pointer.y];
        this.#pointer = { x: event.clientX, y: event.clientY, travelled: this.#pointer.travelled + Math.abs(dx) + Math.abs(dy) };
        this.rig.drag(dx, dy);
        this.#changed = true;
        return;
      }
      if (event.pointerType === 'touch' || this.rig.step > 0) return;
      const flat = this.#flatUnder(event);
      this.#events.onHover(flat, { x: event.offsetX, y: event.offsetY });
      if ((flat?.index ?? null) === this.#hovered) return;
      this.#hovered = flat?.index ?? null;
      canvas.style.cursor = flat ? 'pointer' : 'grab';
      this.#refreshMarks();
    }, { signal });
    const release = (event: PointerEvent): void => {
      const clicked = event.type === 'pointerup' && this.#pointer !== null && this.#pointer.travelled < CLICK_DISTANCE;
      this.#pointer = null;
      if (clicked && this.rig.step === 0) this.#events.onPick(this.#flatUnder(event));
    };
    canvas.addEventListener('pointerup', release, { signal });
    canvas.addEventListener('pointercancel', release, { signal });
    canvas.addEventListener('pointerleave', () => {
      this.#hovered = null;
      this.#events.onHover(null, { x: 0, y: 0 });
      this.#refreshMarks();
    }, { signal });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      this.rig.zoom(Math.exp(event.deltaY * 0.0007));
      this.#changed = true;
    }, { signal, passive: false });
  }

  #fit(): void {
    const { clientWidth: width, clientHeight: height } = this.#canvas;
    if (width === 0 || height === 0) return;
    this.#canvas.dataset['quality'] = String(this.#quality);
    const quality = QUALITIES[this.#quality] as (typeof QUALITIES)[number];
    const ratio = Math.min(window.devicePixelRatio, quality.ratio);
    this.#renderer.setPixelRatio(ratio);
    this.#renderer.setSize(width, height, false);
    this.#composer.setPixelRatio(ratio);
    this.#composer.setSize(width, height);
    this.#bloom.enabled = quality.bloom;
    this.#bloom.setSize((width * ratio) / 2, (height * ratio) / 2);
    const mirror = (this.#sea.material as ShaderMaterial).uniforms['mirrorSampler']!.value as Texture;
    mirror.renderTarget?.setSize(quality.mirror, quality.mirror / 2);
    this.#changed = true;
  }

  #judge(seconds: number): void {
    // The first frames are busy loading, and a hidden page does not draw at all.
    if (this.#still || this.#fixedQuality || seconds > 0.25 || this.#quality === QUALITIES.length - 1) return;
    if (this.#quality > 0 && performance.now() - this.#sunMovedAt < SETTLED_AFTER) {
      this.#judged = { frames: 0, seconds: 0 };
      return;
    }
    this.#judged.frames += 1;
    if (this.#judged.frames <= 10) return;
    this.#judged.seconds += seconds;
    if (this.#judged.frames < FRAMES_TO_JUDGE) return;
    const fps = (this.#judged.frames - 10) / this.#judged.seconds;
    this.#judged = { frames: 0, seconds: 0 };
    if (fps >= SMOOTH_FPS) return;
    this.#quality += 1;
    this.#fit();
  }

  #frame(time: number): void {
    this.#judge((time - this.#lastFrame) / 1000);
    const seconds = Math.min((time - this.#lastFrame) / 1000, 0.05);
    this.#lastFrame = time;
    const gliding = this.rig.update(seconds, this.#pointer !== null);
    // Without motion there is nothing to draw until something changes.
    if (this.#still && !this.#changed && !gliding) return;
    this.#changed = false;
    if (!this.#still) {
      this.#sky.uTime.value = time / 1000;
      if (this.#untouched) this.rig.azimuth += DRIFT * seconds;
    }
    this.rig.apply(this.#camera, this.#canvas.clientWidth, this.#canvas.clientHeight);
    this.#composer.render(seconds);
  }
}
