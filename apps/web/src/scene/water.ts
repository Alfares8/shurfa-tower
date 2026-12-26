import { DataTexture, LinearFilter, LinearMipmapLinearFilter, PlaneGeometry, RepeatWrapping, RGBAFormat, type ShaderMaterial } from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { SKY_GLSL, type SkyUniforms } from './sky.ts';

export const SEA_LEVEL = -2.2;

/** Slopes of a choppy surface that repeats without a seam: waves of whole periods, added up. */
function createRipples(): DataTexture {
  const size = 256;
  const waves = Array.from({ length: 26 }, (_, index) => {
    const angle = index * 2.399;
    const cycles = 2 + (index % 13);
    return { x: Math.round(Math.cos(angle) * cycles), y: Math.round(Math.sin(angle) * cycles), phase: index * 1.7, height: 1 / (1 + cycles * 0.35) };
  });
  const data = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      let slopeX = 0;
      let slopeY = 0;
      for (const { x, y, phase, height } of waves) {
        const slope = Math.cos(((x * column + y * row) / size) * 2 * Math.PI + phase) * height;
        slopeX += slope * Math.sign(x) * Math.min(Math.abs(x) / 6, 1);
        slopeY += slope * Math.sign(y) * Math.min(Math.abs(y) / 6, 1);
      }
      const texel = (row * size + column) * 4;
      data[texel] = 127.5 + slopeX * 26;
      data[texel + 1] = 127.5 + slopeY * 26;
      data[texel + 2] = 255;
      data[texel + 3] = 255;
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** The mirror image comes from Three.js, the look of the surface is our own. */
export function createSea(sky: SkyUniforms, mirrorSize: { width: number; height: number }): Water {
  const water = new Water(new PlaneGeometry(6000, 6000), {
    textureWidth: mirrorSize.width,
    textureHeight: mirrorSize.height,
    waterNormals: createRipples(),
    clipBias: 0.02,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.y = SEA_LEVEL;
  water.renderOrder = 1;
  const material = water.material as ShaderMaterial;
  Object.assign(material.uniforms, sky);
  material.fragmentShader = /* glsl */ `
    uniform sampler2D mirrorSampler;
    uniform sampler2D normalSampler;
    uniform vec3 waterColor;
    uniform float uTime;
    varying vec4 mirrorCoord;
    varying vec4 worldPosition;
    ${SKY_GLSL}

    vec2 slopes(vec2 p) {
      vec2 sum = texture2D(normalSampler, p / 37.0 + uTime * vec2(0.009, 0.013)).xy;
      sum += texture2D(normalSampler, p / 61.0 - uTime * vec2(0.011, -0.007)).xy;
      sum += texture2D(normalSampler, p / 211.0 + uTime * vec2(0.004, 0.003)).xy;
      sum += texture2D(normalSampler, p / 13.0 + uTime * vec2(-0.021, 0.016)).xy * 0.6;
      return sum / 1.8 - 1.0;
    }

    void main() {
      vec3 toEye = cameraPosition - worldPosition.xyz;
      float away = length(toEye);
      vec3 eye = toEye / away;
      vec2 slope = slopes(worldPosition.xz) * mix(0.34, 0.08, smoothstep(60.0, 900.0, away));
      vec3 normal = normalize(vec3(slope.x, 1.0, slope.y));

      vec2 shift = vec2(slope.x * 0.045, slope.y * 0.16 + abs(slope.x) * 0.05);
      vec3 reflection = texture2D(mirrorSampler, mirrorCoord.xy / mirrorCoord.w + shift).rgb;
      float mirror = 0.03 + 0.97 * pow(1.0 - max(dot(eye, normal), 0.0), 5.0);
      vec3 color = mix(waterColor, reflection, clamp(mirror * 1.15 + 0.06, 0.0, 1.0));

      /* The path of the sun on the waves. */
      vec3 bounce = reflect(-eye, normal);
      color += uSunColor * pow(max(dot(bounce, uSun), 0.0), 260.0) * 2.4;

      vec3 horizon = skyColor(normalize(vec3(-eye.x, 0.0, -eye.z)));
      color = mix(color, horizon, smoothstep(700.0, 2900.0, away) * 0.92);
      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;
  return water;
}
