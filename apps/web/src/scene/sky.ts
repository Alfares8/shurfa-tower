import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { Mood } from './mood.ts';

/** Shared by everything that shows or reflects the sky, so glass, water and air always match. */
export function createSkyUniforms() {
  return {
    uZenith: { value: new Color() },
    uHigh: { value: new Color() },
    uHorizon: { value: new Color() },
    uGlow: { value: new Color() },
    uSunColor: { value: new Color() },
    uSun: { value: new Vector3(0, 1, 0) },
    uStars: { value: 0 },
    uTime: { value: 0 },
  };
}

export type SkyUniforms = ReturnType<typeof createSkyUniforms>;

export function applyMood(uniforms: SkyUniforms, mood: Mood, sun: { x: number; y: number; z: number }): void {
  uniforms.uZenith.value.copy(mood.zenith);
  uniforms.uHigh.value.copy(mood.high);
  uniforms.uHorizon.value.copy(mood.horizon);
  uniforms.uGlow.value.copy(mood.glow);
  uniforms.uSunColor.value.copy(mood.sun).multiplyScalar(sun.y > -0.03 ? 1 : 0);
  uniforms.uSun.value.set(sun.x, sun.y, sun.z);
  uniforms.uStars.value = mood.stars;
}

export const SKY_GLSL = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHigh;
  uniform vec3 uHorizon;
  uniform vec3 uGlow;
  uniform vec3 uSunColor;
  uniform vec3 uSun;

  float towardsSun(vec3 direction) {
    return dot(normalize(direction.xz + 1e-4), normalize(uSun.xz + 1e-4)) * 0.5 + 0.5;
  }

  /* Sky without clouds, stars and the disc of the sun. */
  vec3 skyColor(vec3 direction) {
    float height = max(direction.y, 0.0);
    float side = towardsSun(direction);
    vec3 color = mix(mix(uHorizon, uGlow, side * side * side), uHigh, smoothstep(0.0, 0.3, height));
    color = mix(color, uZenith, smoothstep(0.14, 0.85, height));
    float near = max(dot(direction, uSun), 0.0);
    return color + uSunColor * (0.1 * pow(near, 6.0) + 0.4 * pow(near, 90.0));
  }
`;

const NOISE_GLSL = /* glsl */ `
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float layers(vec2 p) {
    float sum = 0.0;
    float weight = 0.5;
    for (int i = 0; i < 4; i++) {
      sum += weight * noise(p);
      p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7;
      weight *= 0.5;
    }
    return sum;
  }
`;

export function createSky(uniforms: SkyUniforms): Mesh {
  const material = new ShaderMaterial({
    uniforms,
    side: BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDirection;
      uniform float uStars;
      uniform float uTime;
      ${SKY_GLSL}
      ${NOISE_GLSL}

      float starField(vec3 direction) {
        vec3 grid = direction * 190.0;
        vec3 cell = floor(grid);
        float chance = hash(cell.xy + cell.z * 17.3);
        float point = smoothstep(0.42, 0.0, length(fract(grid) - 0.5));
        return step(0.9965, chance) * point * (0.65 + 0.35 * sin(uTime * 2.0 + chance * 900.0));
      }

      void main() {
        vec3 direction = normalize(vDirection);
        vec3 color = skyColor(direction);
        float up = max(direction.y, 0.0);
        color += starField(direction) * uStars * smoothstep(0.02, 0.3, up) * vec3(1.6, 1.7, 2.0);

        float disc = dot(direction, uSun);
        color += uSunColor * smoothstep(0.99985, 0.99996, disc) * 14.0;

        /* Long streaks of high cloud, lit from the side of the sun. */
        vec2 plane = direction.xz / (up + 0.16);
        float cover = layers(plane * vec2(0.55, 1.7) + vec2(uTime * 0.004, 4.0));
        float cloud = smoothstep(0.5, 0.82, cover) * smoothstep(0.015, 0.13, up) * (1.0 - smoothstep(0.55, 0.95, up));
        float side = towardsSun(direction);
        vec3 lit = mix(mix(uHigh, uHorizon, 0.6) * 1.12, uGlow * 1.2 + uSunColor * 0.12, side * side);
        color = mix(color, lit, cloud * 0.72);

        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new Mesh(new SphereGeometry(3000, 48, 24), material);
  sky.frustumCulled = false;
  // Drawn last, so the costly clouds are only worked out where nothing stands in front of them.
  sky.renderOrder = 2;
  return sky;
}
