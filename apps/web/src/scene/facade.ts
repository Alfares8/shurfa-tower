import { DataTexture, NearestFilter, RGBAFormat, ShaderMaterial, UnsignedByteType } from 'three';
import { SKY_GLSL, type SkyUniforms } from './sky.ts';

/**
 * State of every flat for the shaders, one texel each: how bright its lamps are and how strongly
 * it is marked. Changing a light is one byte, not a new geometry.
 */
export class FlatStates {
  readonly texture: DataTexture;
  readonly #data: Uint8Array;

  constructor(readonly count: number) {
    this.#data = new Uint8Array(count * 4);
    this.texture = new DataTexture(this.#data, count, 1, RGBAFormat, UnsignedByteType);
    this.texture.minFilter = this.texture.magFilter = NearestFilter;
    this.texture.needsUpdate = true;
  }

  setLamp(index: number, level: number): void {
    this.#write(index, 0, level);
  }

  setMark(index: number, level: number): void {
    this.#write(index, 1, level);
  }

  #write(index: number, channel: number, level: number): void {
    const value = Math.round(Math.min(Math.max(level, 0), 1) * 255);
    if (this.#data[index * 4 + channel] === value) return;
    this.#data[index * 4 + channel] = value;
    this.texture.needsUpdate = true;
  }
}

export const LAMP_COLOR = 'vec3(1.0, 0.68, 0.34)';

/** Reads the state of a flat in a vertex or fragment shader. */
export const STATES_GLSL = /* glsl */ `
  uniform sampler2D uStates;
  uniform float uCount;
  uniform float uLamps;
  vec2 stateOf(float index) {
    return texture2D(uStates, vec2((index + 0.5) / uCount, 0.5)).rg;
  }
`;

export interface LampUniforms {
  readonly uStates: { value: DataTexture };
  readonly uCount: { value: number };
  readonly uLamps: { value: number };
}

/**
 * Glass front with furnished rooms behind it. There is no geometry for the rooms: for every pixel
 * the shader follows the line of sight into a box and finds the wall, floor or curtain it meets.
 * That is why the rooms shift correctly when the camera moves.
 */
export function createFacadeMaterial(sky: SkyUniforms, lamps: LampUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...sky, ...lamps },
    vertexShader: /* glsl */ `
      attribute vec3 tangentIn;
      attribute vec2 inRoom;
      attribute vec4 room;
      varying vec3 vWorld;
      varying vec3 vOut;
      varying vec3 vAlong;
      varying vec2 vInRoom;
      varying vec4 vRoom;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vOut = normalize(mat3(modelMatrix) * normal);
        vAlong = normalize(mat3(modelMatrix) * tangentIn);
        vInRoom = inRoom;
        vRoom = room;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vOut;
      varying vec3 vAlong;
      varying vec2 vInRoom;
      varying vec4 vRoom; /* width, height, seed, flat */
      ${SKY_GLSL}
      ${STATES_GLSL}

      float pick(float seed) { return fract(sin(seed * 91.7) * 43758.5453); }

      void main() {
        vec3 view = normalize(vWorld - cameraPosition);
        vec3 outward = normalize(vOut);
        vec2 state = stateOf(vRoom.w);
        float seed = vRoom.z;
        vec3 box = vec3(vRoom.xy, 5.2);

        /* The room as a box: x along the front, y up, z inwards. */
        vec3 ray = vec3(dot(view, vAlong), view.y, -dot(view, outward));
        ray = sign(ray) * max(abs(ray), 1e-4);
        /* Kept inside the frame: at its rim the values overshoot and would draw a bright line. */
        vec3 from = vec3(clamp(vInRoom, vec2(0.01), box.xy - 0.01), 0.0);
        vec3 reach = (step(0.0, ray) * box - from) / ray;
        float hit = min(reach.x, min(reach.y, reach.z));
        vec3 at = from + ray * hit;

        vec3 plaster = mix(vec3(0.84, 0.77, 0.68), vec3(0.66, 0.72, 0.72), step(0.62, pick(seed)));
        vec3 surface;
        if (hit == reach.y) {
          surface = ray.y > 0.0 ? vec3(0.86) : vec3(0.34, 0.21, 0.13) * (0.85 + 0.15 * step(0.5, fract(at.x * 3.0)));
        } else if (hit == reach.z) {
          surface = plaster * mix(1.0, 0.62, step(0.5, pick(seed + 3.0)));
          vec2 frame = abs(at.xy - vec2(box.x * mix(0.35, 0.65, pick(seed + 5.0)), 1.65)) - vec2(0.55, 0.38);
          if (max(frame.x, frame.y) < 0.0) surface = mix(vec3(0.75, 0.42, 0.25), vec3(0.2, 0.36, 0.42), pick(seed + 6.0));
        } else {
          surface = plaster * 0.9;
        }

        /* A sofa stands in front of the back wall. */
        float toSofa = 3.1 / ray.z;
        vec3 sofa = from + ray * toSofa;
        float middle = box.x * mix(0.3, 0.7, pick(seed + 8.0));
        if (toSofa < hit && sofa.y > 0.0 && sofa.y < 0.78 && abs(sofa.x - middle) < 0.95) {
          hit = toSofa;
          at = sofa;
          surface = mix(vec3(0.16, 0.2, 0.24), vec3(0.42, 0.27, 0.2), pick(seed + 9.0));
        }

        vec3 lamp = vec3(box.x * mix(0.3, 0.7, pick(seed + 1.0)), box.y - 0.75, 2.4);
        vec3 toLamp = lamp - at;
        float lit = 1.5 / (0.55 + dot(toLamp, toLamp) * 0.42);
        float daylight = 0.5 * exp(-at.z * 0.55);
        float brightness = state.x * uLamps * mix(0.75, 1.2, pick(seed + 2.0));
        vec3 warm = mix(${LAMP_COLOR}, vec3(1.0, 0.8, 0.56), pick(seed + 4.0));
        vec3 color = surface * (warm * lit * brightness * 1.5 + (uHigh + uHorizon) * 0.5 * daylight);

        /* The lampshade itself. */
        vec3 toShade = lamp - from;
        float along = dot(toShade, ray);
        float miss = length(toShade - ray * along);
        if (along < hit) color += warm * brightness * smoothstep(0.24, 0.17, miss) * 3.2;

        /* Curtains, drawn a little differently in every room. */
        float drawn = min(from.x / (box.x * mix(0.05, 0.3, pick(seed + 11.0))), (box.x - from.x) / (box.x * mix(0.05, 0.3, pick(seed + 12.0))));
        float curtain = step(drawn, 1.0) * step(0.35, pick(seed + 13.0));
        float folds = clamp(1.0 - fwidth(from.x * 34.0) * 0.6, 0.0, 1.0);
        vec3 cloth = vec3(0.9, 0.84, 0.76) * (0.72 + 0.28 * folds * sin(from.x * 34.0));
        color = mix(color, cloth * (warm * brightness * 0.62 + (uHigh + uHorizon) * 0.22), curtain * 0.88);

        /* Glass: clear when seen straight on, a mirror for the sky at a shallow angle. */
        vec3 mirrored = reflect(view, outward);
        float facing = max(dot(-view, outward), 0.0);
        float mirror = 0.09 + 0.91 * pow(1.0 - facing, 5.0);
        vec3 reflection = mix(skyColor(vec3(mirrored.x, abs(mirrored.y), mirrored.z)) * 0.55, skyColor(mirrored), step(0.0, mirrored.y));
        reflection += uSunColor * pow(max(dot(mirrored, uSun), 0.0), 1400.0) * 30.0;
        color = mix(color, reflection, mirror);

        color += ${LAMP_COLOR} * state.y * (0.22 + 0.5 * pow(1.0 - facing, 2.0));
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}
