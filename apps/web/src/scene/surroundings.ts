import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAMP_COLOR } from './facade.ts';
import { DETAILS } from './building.ts';
import { SKY_GLSL, type SkyUniforms } from './sky.ts';
import { SEA_LEVEL } from './water.ts';

const UP = new Vector3(0, 1, 0);

/** Same "random" numbers on every visit, so the place always looks the same. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

/** Rounded rectangle on the ground, given by its west, north, east and south edges. */
function plot(west: number, north: number, east: number, south: number, radius: number): Shape {
  const shape = new Shape();
  const [top, bottom] = [-north, -south];
  shape.moveTo(west + radius, bottom);
  shape.lineTo(east - radius, bottom).absarc(east - radius, bottom + radius, radius, -Math.PI / 2, 0, false);
  shape.lineTo(east, top - radius).absarc(east - radius, top - radius, radius, 0, Math.PI / 2, false);
  shape.lineTo(west + radius, top).absarc(west + radius, top - radius, radius, Math.PI / 2, Math.PI, false);
  shape.lineTo(west, bottom + radius).absarc(west + radius, bottom + radius, radius, Math.PI, 1.5 * Math.PI, false);
  return shape;
}

function slab(shape: Shape, top: number, height: number, material: MeshStandardMaterial): Mesh {
  const geometry = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 20 });
  geometry.rotateX(-Math.PI / 2);
  const mesh = new Mesh(geometry, material);
  mesh.position.y = top - height;
  mesh.receiveShadow = true;
  return mesh;
}

function flat(shape: Shape, level: number, material: MeshStandardMaterial): Mesh {
  const geometry = new ShapeGeometry(shape, 20);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new Mesh(geometry, material);
  mesh.position.y = level;
  mesh.receiveShadow = true;
  return mesh;
}

interface Spot {
  readonly x: number;
  readonly z: number;
  readonly turn?: number;
  readonly scale?: number;
}

function scatter(geometry: BufferGeometry, material: MeshStandardMaterial | ShaderMaterial, spots: readonly Spot[], level = 0): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, spots.length);
  spots.forEach(({ x, z, turn = 0, scale = 1 }, index) => {
    mesh.setMatrixAt(index, new Matrix4().compose(new Vector3(x, level, z), new Quaternion().setFromAxisAngle(UP, turn), new Vector3(scale, scale, scale)));
  });
  return mesh;
}

/** A date palm: a slightly bent trunk and a crown of drooping leaves. */
function createPalm(): { trunk: BufferGeometry; crown: BufferGeometry } {
  const height = 7.4;
  const bend = (y: number): number => 0.5 * (y / height) ** 2;
  const trunk = new CylinderGeometry(0.15, 0.26, height, 8, 6).translate(0, height / 2, 0);
  const position = trunk.getAttribute('position');
  for (let i = 0; i < position.count; i += 1) position.setX(i, position.getX(i) + bend(position.getY(i)));
  trunk.computeVertexNormals();

  const leaves: BufferGeometry[] = [];
  const parts = 6;
  for (let leaf = 0; leaf < 17; leaf += 1) {
    const upper = leaf % 2;
    const points: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= parts; i += 1) {
      const t = i / parts;
      const out = t * 3.1;
      const rise = (upper ? 1.5 : 0.7) * Math.sin(t * 2.1) - t * t * (upper ? 1.9 : 2.7);
      const width = 0.42 * Math.sin(Math.PI * Math.min(t * 0.92 + 0.08, 1));
      points.push(out, rise - width * 0.5, -width, out, rise + 0.03, 0, out, rise - width * 0.5, width);
      if (i < parts) {
        const a = i * 3;
        index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
    geometry.setIndex(index);
    geometry.rotateY((leaf / 17) * Math.PI * 2 + upper * 0.2);
    geometry.translate(bend(height), height, 0);
    geometry.computeVertexNormals();
    leaves.push(geometry);
  }
  return { trunk, crown: mergeGeometries(leaves) };
}

/** Soft pool of light under a street lamp. */
function createGlowMaterial(uLamps: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uLamps },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        vAt = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vAt;
      uniform float uLamps;
      void main() {
        float fade = max(1.0 - dot(vAt, vAt), 0.0);
        gl_FragColor = vec4(${LAMP_COLOR} * fade * fade * fade * smoothstep(0.45, 1.0, uLamps) * 0.3, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/** Towers across the water. They only need to look right from far away, so one shader draws them all. */
function createCity(sky: SkyUniforms, uLamps: { value: number }): Group {
  const next = random(7);
  const material = new ShaderMaterial({
    uniforms: { ...sky, uLamps },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vFace;
      varying vec3 vCell;
      void main() {
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vFace = normal;
        vCell = instanceMatrix[3].xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vFace;
      varying vec3 vCell;
      uniform float uLamps;
      ${SKY_GLSL}
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main() {
        vec3 toPoint = vWorld - cameraPosition;
        float away = length(toPoint);
        float light = 0.35 + 0.65 * max(dot(vFace, uSun), 0.0);
        vec3 color = mix(vec3(0.42, 0.4, 0.42), vec3(0.62, 0.55, 0.5), hash(vCell)) * (uSunColor * light * 0.55 + uHigh * 0.55 + uHorizon * 0.25);
        vec2 grid = vec2(abs(vFace.x) > 0.5 ? vWorld.z : vWorld.x, vWorld.y) / vec2(9.0, 7.0);
        vec2 inside = abs(fract(grid) - 0.5);
        float window = step(inside.x, 0.3) * step(inside.y, 0.24) * step(abs(vFace.y), 0.5);
        float on = step(0.56, hash(vec3(floor(grid), vCell.x)));
        color += mix(${LAMP_COLOR}, vec3(1.0, 0.86, 0.68), hash(vec3(floor(grid), 3.0))) * window * on * smoothstep(0.5, 1.0, uLamps) * 1.1;
        vec3 haze = skyColor(normalize(vec3(toPoint.x, 0.0, toPoint.z)));
        color = mix(color, haze, clamp(1.0 - exp(-away * 0.00065), 0.0, 0.86));
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const count = 210;
  const towers = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), material, count + 1);
  for (let index = 0; index < count; index += 1) {
    const z = (next() - 0.5) * 2300;
    const x = 760 + next() * 640;
    const downtown = Math.exp(-(((z + 260) / 330) ** 2));
    const height = 16 + next() * 34 + downtown * next() * 190;
    towers.setMatrixAt(index, new Matrix4().compose(new Vector3(x, 0, z), new Quaternion(), new Vector3(24 + next() * 30, height, 24 + next() * 34)));
  }
  // The shore they stand on.
  towers.setMatrixAt(count, new Matrix4().compose(new Vector3(1700, SEA_LEVEL - 1, 0), new Quaternion(), new Vector3(2000, 4.5, 5200)));
  towers.frustumCulled = false;
  return new Group().add(towers);
}

function createBoats(): Group {
  const hull = new Shape();
  hull.moveTo(-5.5, 0.9).lineTo(6.4, 1.35).lineTo(4.6, -0.5).lineTo(-5, -0.5).closePath();
  const body = new ExtrudeGeometry(hull, { depth: 2.7, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.45, bevelSegments: 2 }).translate(0, 0, -1.35);
  const cabin = new BoxGeometry(4.6, 1.3, 2.1).translate(-0.8, 1.9, 0);
  const deck = new BoxGeometry(2.4, 0.16, 2.2).translate(-1.2, 2.75, 0);
  const white = new MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.4 });
  const spots: Spot[] = [
    { x: -9, z: 66, turn: 0.1 },
    { x: 7, z: 68, turn: 0.04 },
    { x: 24, z: 66, turn: -0.06 },
    { x: -62, z: 38, turn: 1.9, scale: 1.25 },
    { x: 60, z: 52, turn: 2.6 },
  ];
  const yachts = scatter(mergeGeometries([body, cabin.toNonIndexed(), deck.toNonIndexed()]), white, spots, SEA_LEVEL + 0.35);
  yachts.castShadow = true;

  const sail = new BufferGeometry();
  sail.setAttribute('position', new BufferAttribute(new Float32Array([0.2, 1.2, 0, 0.2, 13, 0, 5, 1.6, 0, -0.3, 1.2, 0, -0.3, 11, 0, -4.4, 1.4, 0, -5, 0.2, 0.9, 5.6, 0.7, 0, -5, 0.2, -0.9]), 3));
  sail.computeVertexNormals();
  const cloth = new MeshStandardMaterial({ color: '#f6f1e6', roughness: 0.9, side: DoubleSide });
  // Placed by hand. In the first picture two of them cross the sunset beside the tower, and none is stuck behind the text.
  const sails = scatter(
    sail,
    cloth,
    [
      { x: -833, z: 256, turn: 0.9, scale: 1.5 },
      { x: -556, z: 133, turn: 2.4, scale: 1.1 },
      { x: -378, z: 259, turn: 4.1, scale: 1.3 },
      { x: -339, z: 336, turn: 1.2, scale: 1 },
      { x: -283, z: -125, turn: 5.2, scale: 1.2 },
      { x: -411, z: -285, turn: 3.3, scale: 1.6 },
      { x: -496, z: -159, turn: 0.4, scale: 1.1 },
      { x: -632, z: -350, turn: 2.9, scale: 1.4 },
    ],
    SEA_LEVEL,
  );
  return new Group().add(yachts, sails);
}

export interface Surroundings {
  readonly group: Group;
  /** Call after the lamps have changed. */
  update(): void;
}

/** The quay with garden, pool and jetty, the road to the city, boats and the city itself. */
export function createSurroundings(sky: SkyUniforms, uLamps: { value: number }): Surroundings {
  const stone = new MeshStandardMaterial({ color: '#cdb89b', roughness: 0.92 });
  const paving = new MeshStandardMaterial({ color: '#dccbb2', roughness: 0.9 });
  const lawn = new MeshStandardMaterial({ color: '#5d7445', roughness: 1 });
  const wood = new MeshStandardMaterial({ color: '#8a6244', roughness: 0.85 });
  const pool = new MeshStandardMaterial({ color: '#2fa3ad', roughness: 0.12, emissive: new Color('#1fb9c4') });
  const bark = new MeshStandardMaterial({ color: '#7a5f47', roughness: 1 });
  const leaf = new MeshStandardMaterial({ color: '#4f6b3a', roughness: 0.85, side: DoubleSide });
  const cloth = new MeshStandardMaterial({ color: '#f3ede2', roughness: 0.95, side: DoubleSide });
  const bulb = new MeshStandardMaterial({ color: '#2b2018', emissive: new Color('#ffb566') });
  const pole = new MeshStandardMaterial({ color: '#3b2f28', roughness: 0.6, metalness: 0.5 });

  const group = new Group();
  group.add(
    slab(plot(-29, -46, 36, 54, 17), 0, 6, stone),
    flat(plot(-27.6, -44.6, 34.6, 52.6, 15.8), 0.03, paving),
    slab(plot(-16, -30, 16, 30, 8), 0.24, 0.4, stone),
    flat(plot(-25, -42, 31, -32.5, 4.6), 0.06, lawn),
    flat(plot(21, -29, 31.5, 26, 4.6), 0.06, lawn),
    slab(plot(-15, 33.4, 15, 47.4, 5), 0.3, 0.5, wood),
    flat(plot(-11.5, 35.4, 11.5, 45, 3.4), 0.33, pool),
    // Road to the city and jetty.
    slab(plot(30, -7, 780, 7, 1), -0.05, 1.2, stone),
    slab(plot(-2, 52, 2, 74, 0.5), -0.6, 0.4, wood),
    slab(plot(-20, 71.5, 32, 74, 0.5), -0.6, 0.4, wood),
  );

  const next = random(3);
  const palms: Spot[] = [];
  const addPalm = (x: number, z: number): void => void palms.push({ x: x + next() - 0.5, z: z + next() - 0.5, turn: next() * 6.3, scale: 0.8 + next() * 0.45 });
  for (let z = -36; z <= 44; z += 8) addPalm(-23.4, z);
  for (let z = -27; z <= 26; z += 7.5) addPalm(27, z);
  for (let x = -19; x <= 26; x += 7.5) addPalm(x, -37.5);
  for (const x of [-20, -16.5, 17.5, 21.5]) addPalm(x, 49);
  for (let x = 60; x < 760; x += 28) for (const z of [-5.4, 5.4]) palms.push({ x, z, turn: next() * 6.3, scale: 0.9 });
  const palm = createPalm();
  const trunks = scatter(palm.trunk, bark, palms);
  const crowns = scatter(palm.crown, leaf, palms);
  trunks.castShadow = crowns.castShadow = true;
  group.add(trunks, crowns);

  const beds: Spot[] = [];
  const shades: Spot[] = [];
  for (let x = -11; x <= 11; x += 3.7) {
    beds.push({ x: x - 0.6, z: 47.9 }, { x: x + 0.6, z: 47.9 });
    shades.push({ x, z: 48.4 });
  }
  const bed = scatter(new BoxGeometry(0.75, 0.32, 1.9).translate(0, 0.35, 0), cloth, beds, 0.05);
  const shade = scatter(mergeGeometries([new ConeGeometry(1.5, 0.55, 8, 1, true).translate(0, 2.7, 0), new CylinderGeometry(0.04, 0.04, 2.6, 6).translate(0, 1.3, 0)]), cloth, shades);
  bed.castShadow = shade.castShadow = true;
  bed.layers.set(DETAILS);
  shade.layers.set(DETAILS);
  group.add(bed, shade);

  const lamps: Spot[] = [];
  for (let z = -40; z <= 48; z += 11) lamps.push({ x: -26.2, z });
  for (let x = -18; x <= 28; x += 11.5) lamps.push({ x, z: -43 }, { x, z: 51 });
  for (let z = -31; z <= 40; z += 11.8) lamps.push({ x: 32.8, z });
  for (let x = 48; x < 760; x += 28) lamps.push({ x, z: -6.2 }, { x, z: 6.2 });
  for (let x = -18; x <= 30; x += 8) lamps.push({ x, z: 72.7 });
  group.add(
    scatter(new CylinderGeometry(0.05, 0.07, 3.3, 6).translate(0, 1.65, 0), pole, lamps),
    scatter(new SphereGeometry(0.19, 10, 8).translate(0, 3.4, 0), bulb, lamps),
  );
  const glow = scatter(new PlaneGeometry(9, 9).rotateX(-Math.PI / 2), createGlowMaterial(uLamps), lamps, 0.36);
  glow.renderOrder = 1;
  glow.layers.set(DETAILS);
  group.add(glow, createCity(sky, uLamps), createBoats());

  return {
    group,
    update: () => {
      const night = Math.max((uLamps.value - 0.45) / 0.55, 0);
      pool.emissiveIntensity = 0.08 + night * 0.9;
      bulb.emissiveIntensity = night * 9;
    },
  };
}
