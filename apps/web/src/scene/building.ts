import { balconyDepth, FLATS, FLOOR_HEIGHT, FLOORS, floorLevel, frontAt, LOBBY, PERIMETER, SLAB, type Flat, type FrontPoint } from '@shurfa/core';
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAMP_COLOR, STATES_GLSL, type LampUniforms } from './facade.ts';

/** Collects quads into one geometry and turns every face towards its normal. */
class QuadBuilder {
  readonly #position: number[] = [];
  readonly #normal: number[] = [];
  readonly #index: number[] = [];
  readonly #extra = new Map<string, { size: number; values: number[] }>();

  add(corners: readonly Vector3[], normals: readonly Vector3[], extra: Readonly<Record<string, readonly (readonly number[])[]>> = {}): void {
    const first = this.#position.length / 3;
    corners.forEach((corner, i) => {
      this.#position.push(corner.x, corner.y, corner.z);
      const normal = normals[i] ?? (normals[0] as Vector3);
      this.#normal.push(normal.x, normal.y, normal.z);
    });
    for (const [name, perCorner] of Object.entries(extra)) {
      const entry = this.#extra.get(name) ?? { size: (perCorner[0] as readonly number[]).length, values: [] };
      this.#extra.set(name, entry);
      corners.forEach((_corner, i) => entry.values.push(...((perCorner[i] ?? perCorner[0]) as readonly number[])));
    }
    const [a, b, c] = corners as readonly [Vector3, Vector3, Vector3];
    const facing = b.clone().sub(a).cross(c.clone().sub(a));
    const [second, fourth] = facing.dot(normals[0] as Vector3) < 0 ? [3, 1] : [1, 3];
    this.#index.push(first, first + second, first + 2, first, first + 2, first + fourth);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.#position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.#normal), 3));
    for (const [name, { size, values }] of this.#extra) geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
    geometry.setIndex(this.#index);
    return geometry;
  }
}

/** Index of the state that keeps the lobby lit; the flats come first. */
export const LOBBY_STATE = FLATS.length;
export const STATE_COUNT = FLATS.length + 1;

/** Layer of things too small to be missed in the water. The mirror image leaves them out. */
export const DETAILS = 1;

const RING = 288;
const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const stepAt = (index: number, count = RING): number => (index / count) * PERIMETER;

/** The flat behind a point of the front, as an index into FLATS. */
function flatAt(s: number, floor: number): number {
  const flat = FLATS.find((candidate) => candidate.floor === floor && [s, s + PERIMETER, s - PERIMETER].some((t) => t >= candidate.from && t < candidate.to));
  return flat ? flat.index : LOBBY_STATE;
}

const edgeAt = (s: number, floor: number, inset = 0): FrontPoint => {
  const front = frontAt(s);
  const depth = balconyDepth(s, floor) - inset;
  return { ...front, x: front.x + front.nx * depth, z: front.z + front.nz * depth };
};
const lift = ({ x, z }: { x: number; z: number }, y: number): Vector3 => new Vector3(x, y, z);

/** Direction the wavy edge of a balcony faces, which differs from the direction of the front. */
function edgeNormal(s: number, floor: number): Vector3 {
  const a = edgeAt(s - 0.05, floor);
  const b = edgeAt(s + 0.05, floor);
  return new Vector3(b.z - a.z, 0, -(b.x - a.x)).normalize();
}

/** The best place on a balcony: where it is deepest, but not right next to a neighbour. */
export function standAt({ from, to, floor }: Flat): number {
  const margin = (to - from) * 0.24;
  let best = (from + to) / 2;
  for (let s = from + margin; s <= to - margin; s += 0.5) if (balconyDepth(s, floor) > balconyDepth(best, floor)) best = s;
  return best;
}

/** Balcony slabs. Each piece knows whose lamp shines on it from below or above. */
function createSlabs(): BufferGeometry {
  const quads = new QuadBuilder();
  for (let floor = 1; floor <= FLOORS + 1; floor += 1) {
    const top = floorLevel(floor);
    const bottom = top - SLAB;
    for (let i = 0; i < RING; i += 1) {
      const [s0, s1] = [stepAt(i), stepAt(i + 1)];
      const middle = (s0 + s1) / 2;
      const [f0, f1] = [frontAt(s0), frontAt(s1)];
      const [e0, e1] = [edgeAt(s0, floor), edgeAt(s1, floor)];
      const above = floor <= FLOORS ? flatAt(middle, floor) : -1;
      const below = floor > 1 ? flatAt(middle, floor - 1) : LOBBY_STATE;
      const near = 1;
      const far = 0.12;
      const lampAbove = [near, near, far, far].map((share) => [above, above < 0 ? 0 : share * 0.7]);
      const lampBelow = [far, far, near, near].map((share) => [below, share]);
      quads.add([lift(f0, top), lift(f1, top), lift(e1, top), lift(e0, top)], [UP], { lamp: lampAbove });
      quads.add([lift(e0, bottom), lift(e1, bottom), lift(f1, bottom), lift(f0, bottom)], [DOWN], { lamp: lampBelow });
      const [n0, n1] = [edgeNormal(s0, floor), edgeNormal(s1, floor)];
      quads.add([lift(e0, bottom), lift(e0, top), lift(e1, top), lift(e1, bottom)], [n0, n0, n1, n1], { lamp: [[below, 0.05]] });
    }
  }
  // The roof closes the last slab.
  const roof = floorLevel(FLOORS + 1);
  for (let i = 0; i < RING; i += 1) {
    const [a, b] = [frontAt(stepAt(i)), frontAt(stepAt(i + 1))];
    quads.add([lift(a, roof), lift(b, roof), lift({ x: 0, z: b.z * 0.4 }, roof), lift({ x: 0, z: a.z * 0.4 }, roof)], [UP], { lamp: [[-1, 0]] });
  }
  return quads.build();
}

const PANE = PERIMETER / 78;

/** The glass front, cut into panes; two or three panes belong to one room. */
function createFront(): BufferGeometry {
  const quads = new QuadBuilder();
  const addWall = (floor: number, bottom: number, height: number, inset: number, panesPerRoom: number, state: (s: number) => number): void => {
    for (let pane = 0; pane < 78; pane += 1) {
      const [s0, s1] = [pane * PANE, (pane + 1) * PANE];
      const [a, b] = [frontAt(s0), frontAt(s1)].map((p) => ({ ...p, x: p.x - p.nx * inset, z: p.z - p.nz * inset })) as [FrontPoint, FrontPoint];
      const width = Math.hypot(b.x - a.x, b.z - a.z);
      const along = new Vector3(b.x - a.x, 0, b.z - a.z).normalize();
      const outward = new Vector3(along.z, 0, -along.x);
      const straight = Math.abs(a.nx - b.nx) + Math.abs(a.nz - b.nz) < 1e-6;
      const size = straight ? panesPerRoom : 1;
      const place = straight ? pane % panesPerRoom : 0;
      const seed = floor * 131 + (straight ? Math.floor(pane / panesPerRoom) : pane + 500);
      const room = [size * width, height, seed, state((s0 + s1) / 2)];
      const left = place * width;
      quads.add(
        [lift(a, bottom), lift(a, bottom + height), lift(b, bottom + height), lift(b, bottom)],
        [outward],
        {
          tangentIn: [along.toArray()],
          inRoom: [[left, 0], [left, height], [left + width, height], [left + width, 0]],
          room: [room],
        },
      );
    }
  };
  for (let floor = 1; floor <= FLOORS; floor += 1) addWall(floor, floorLevel(floor), FLOOR_HEIGHT - SLAB, 0, 3, (s) => flatAt(s, floor));
  addWall(0, 0, LOBBY - SLAB, 2.2, 6, () => LOBBY_STATE);
  return quads.build();
}

/** Glass and handrail along every balcony. */
function createRailings(): { glass: BufferGeometry; rail: BufferGeometry } {
  const glass = new QuadBuilder();
  const rail = new QuadBuilder();
  for (let floor = 1; floor <= FLOORS; floor += 1) {
    const base = floorLevel(floor);
    for (let i = 0; i < RING; i += 1) {
      const [s0, s1] = [stepAt(i), stepAt(i + 1)];
      const [a, b] = [edgeAt(s0, floor, 0.07), edgeAt(s1, floor, 0.07)];
      const [n0, n1] = [edgeNormal(s0, floor), edgeNormal(s1, floor)];
      glass.add([lift(a, base), lift(a, base + 1.05), lift(b, base + 1.05), lift(b, base)], [n0, n0, n1, n1]);
      const [outA, outB] = [edgeAt(s0, floor, 0.04), edgeAt(s1, floor, 0.04)];
      const [inA, inB] = [edgeAt(s0, floor, 0.1), edgeAt(s1, floor, 0.1)];
      const [low, high] = [base + 1.05, base + 1.08];
      rail.add([lift(outA, low), lift(outA, high), lift(outB, high), lift(outB, low)], [n0, n0, n1, n1]);
      rail.add([lift(outA, high), lift(inA, high), lift(inB, high), lift(outB, high)], [UP]);
      const [m0, m1] = [n0.clone().negate(), n1.clone().negate()];
      rail.add([lift(inA, high), lift(inA, low), lift(inB, low), lift(inB, high)], [m0, m0, m1, m1]);
    }
  }
  return { glass: glass.build(), rail: rail.build() };
}

function place(mesh: InstancedMesh, index: number, position: Vector3, facing: { nx: number; nz: number }, scale: Vector3): void {
  const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(facing.nx, 0, facing.nz));
  mesh.setMatrixAt(index, new Matrix4().compose(position, turn, scale));
}

/** Slim posts between the panes. */
function createPosts(material: MeshStandardMaterial): InstancedMesh {
  const height = FLOOR_HEIGHT - SLAB;
  const posts = new InstancedMesh(new BoxGeometry(0.06, height, 0.13), material, 78 * FLOORS);
  for (let floor = 1; floor <= FLOORS; floor += 1) {
    for (let pane = 0; pane < 78; pane += 1) {
      const front = frontAt(pane * PANE);
      place(posts, (floor - 1) * 78 + pane, lift({ x: front.x + front.nx * 0.05, z: front.z + front.nz * 0.05 }, floorLevel(floor) + height / 2), front, new Vector3(1, 1, 1));
    }
  }
  return posts;
}

const ROOM_FOR_CHAIRS = 2.7;

/** Two armchairs on every balcony that is deep enough, turned towards each other and the view. */
function createChairs(concrete: MeshStandardMaterial): InstancedMesh {
  const box = (width: number, height: number, depth: number, x: number, y: number, z: number, tilt = 0): BufferGeometry =>
    new BoxGeometry(width, height, depth).rotateX(tilt).translate(x, y, z);
  const chair = mergeGeometries([
    box(0.62, 0.14, 0.6, 0, 0.4, 0),
    box(0.62, 0.56, 0.1, 0, 0.7, -0.3, -0.2),
    box(0.07, 0.3, 0.62, -0.35, 0.52, 0),
    box(0.07, 0.3, 0.62, 0.35, 0.52, 0),
    ...[-0.3, 0.3].flatMap((x) => [-0.26, 0.26].map((z) => box(0.05, 0.34, 0.05, x, 0.17, z))),
  ]);
  const terraces = FLATS.filter((flat) => balconyDepth(standAt(flat), flat.floor) > ROOM_FOR_CHAIRS);
  const count = terraces.length * 2;
  const lamps = new Float32Array(count * 2);
  const chairs = new InstancedMesh(chair, concrete, count);
  terraces.forEach((flat, index) => {
    const s = standAt(flat);
    [-1, 1].forEach((side, which) => {
      const front = frontAt(s + side * 1.25);
      const out = Math.max(balconyDepth(s + side * 1.25, flat.floor) - 0.85, 0.45);
      const angle = Math.atan2(front.nx, front.nz) + side * 0.42;
      const at = index * 2 + which;
      place(chairs, at, lift({ x: front.x + front.nx * out, z: front.z + front.nz * out }, floorLevel(flat.floor)), { nx: Math.sin(angle), nz: Math.cos(angle) }, new Vector3(1, 1, 1));
      lamps.set([flat.index, 0.34], at * 2);
    });
  });
  chair.setAttribute('lamp', new InstancedBufferAttribute(lamps, 2));
  return chairs;
}

/** Walls between neighbouring balconies. */
function createDividers(material: MeshStandardMaterial): InstancedMesh {
  const height = FLOOR_HEIGHT - SLAB;
  const dividers = new InstancedMesh(new BoxGeometry(0.14, height, 1), material, FLATS.length);
  FLATS.forEach(({ from, floor }, index) => {
    const front = frontAt(from);
    const length = balconyDepth(from, floor) - 0.3;
    place(dividers, index, lift({ x: front.x + (front.nx * length) / 2, z: front.z + (front.nz * length) / 2 }, floorLevel(floor) + height / 2), front, new Vector3(1, 1, length));
  });
  dividers.castShadow = dividers.receiveShadow = true;
  return dividers;
}

function createColumns(material: MeshStandardMaterial): InstancedMesh {
  const count = 26;
  const columns = new InstancedMesh(new CylinderGeometry(0.34, 0.34, LOBBY, 20), material, count);
  for (let index = 0; index < count; index += 1) {
    const front = frontAt(((index + 0.5) / count) * PERIMETER);
    place(columns, index, lift({ x: front.x + front.nx * 0.4, z: front.z + front.nz * 0.4 }, LOBBY / 2 - 0.1), front, new Vector3(1, 1, 1));
  }
  columns.castShadow = columns.receiveShadow = true;
  return columns;
}

/** Concrete that also shows the light falling out of the rooms next to it. */
function createConcrete(lamps: LampUniforms, color: string): MeshStandardMaterial {
  const concrete = new MeshStandardMaterial({ color, roughness: 0.82 });
  concrete.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lamps);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 lamp;\nvarying float vLamp;\n${STATES_GLSL}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = lamp.x < 0.0 ? 0.0 : lamp.y * stateOf(lamp.x).x * uLamps;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLamp;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${LAMP_COLOR} * vLamp * vLamp * 1.5;`);
  };
  return concrete;
}

export interface Building {
  readonly group: Group;
  /** Meshes that belong to a flat, for finding the flat under the pointer. */
  readonly pickable: readonly Mesh[];
}

export function createBuilding(facade: ShaderMaterial, railing: ShaderMaterial, lamps: LampUniforms): Building {
  const metal = new MeshStandardMaterial({ color: '#4a3a2e', roughness: 0.42, metalness: 0.7 });
  const bronze = new MeshStandardMaterial({ color: '#c2a37d', roughness: 0.5, metalness: 0.35 });
  const concrete = createConcrete(lamps, '#efe5d8');
  const plain = new MeshStandardMaterial({ color: '#efe5d8', roughness: 0.82 });

  const front = new Mesh(createFront(), facade);
  front.castShadow = true;
  const slabs = new Mesh(createSlabs(), concrete);
  slabs.castShadow = slabs.receiveShadow = true;
  const railings = createRailings();
  const glass = new Mesh(railings.glass, railing);
  glass.renderOrder = 2;

  // Lifts and plant on the roof, low enough to disappear from the ground.
  const plant = new Mesh(new BoxGeometry(5, 2.2, 13), plain);
  plant.position.y = floorLevel(FLOORS + 1) + 1.1;
  plant.castShadow = plant.receiveShadow = true;

  const group = new Group();
  const details = [glass, new Mesh(railings.rail, bronze), createPosts(metal), createChairs(createConcrete(lamps, '#d6c6b2'))];
  for (const detail of details) detail.layers.set(DETAILS);
  group.add(front, slabs, createDividers(plain), createColumns(plain), plant, ...details);
  return { group, pickable: [front, slabs] };
}

/** The flat a face of a pickable mesh belongs to, or null for the lobby and the roof. */
export function flatOfFace(mesh: Mesh, vertex: number): number | null {
  const { geometry } = mesh;
  const room = geometry.getAttribute('room');
  const index = room ? room.getW(vertex) : geometry.getAttribute('lamp').getX(vertex);
  return index >= 0 && index < FLATS.length ? index : null;
}
