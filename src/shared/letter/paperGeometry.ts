import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { LetterStyle } from './types';

const NX = 32;
const NY = 48;
const CURL_AMPLITUDE = 0.06;

/**
 * Height of the front face at (u, v), both 0..1 (v up). The shape is a bow across the height plus a lifted
 * top-right corner, normalised to 0..1 so the whole curl never exceeds 0.06.
 */
export function paperHeight(p: LetterStyle['paper'], u: number, v: number): number {
  const bow = 1 - (2 * v - 1) ** 2;
  // A dog-eared top-right corner: a tight bump that lifts well clear of the bow.
  const corner = Math.exp(-(((1 - u) ** 2 + (1 - v) ** 2) / 0.05));
  const w = 0.7 * p.cornerLift;
  const shape = (1 - w) * bow + w * corner;
  return p.curl * CURL_AMPLITUDE * shape;
}

/**
 * Curled sheet with thickness. Groups: 0 front, 1 back, 2 the four edge strips.
 * The back follows the same curl, offset by `thickness`.
 */
export function paperGeometry(p: LetterStyle['paper']): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const front: number[] = [];
  const back: number[] = [];
  const at = (i: number, j: number): number => j * (NX + 1) + i;

  const surface = (i: number, j: number): [number, number, number, number, number] => {
    const u = i / NX;
    const v = j / NY;
    return [(u - 0.5) * p.width, (v - 0.5) * p.height, paperHeight(p, u, v), u, v];
  };

  for (let j = 0; j <= NY; j++) {
    for (let i = 0; i <= NX; i++) {
      const [x, y, z, u, v] = surface(i, j);
      pos.push(x, y, z);
      uv.push(u, v);
    }
  }
  const backBase = pos.length / 3;
  for (let j = 0; j <= NY; j++) {
    for (let i = 0; i <= NX; i++) {
      const [x, y, z, u, v] = surface(i, j);
      pos.push(x, y, z - p.thickness);
      uv.push(1 - u, v);
    }
  }
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NX; i++) {
      const a = at(i, j);
      const b = at(i + 1, j);
      const c = at(i + 1, j + 1);
      const d = at(i, j + 1);
      front.push(a, b, d, b, c, d);
      back.push(backBase + a, backBase + d, backBase + b, backBase + b, backBase + d, backBase + c);
    }
  }
  idx.push(...front, ...back);

  const edgeStart = idx.length;
  // Each edge is its own strip of vertices so its normals stay flat and point outward.
  const edges: Array<Array<[number, number]>> = [
    Array.from({ length: NX + 1 }, (_, i): [number, number] => [i, 0]), // bottom, runs left to right
    Array.from({ length: NY + 1 }, (_, j): [number, number] => [NX, j]), // right, runs bottom to top
    Array.from({ length: NX + 1 }, (_, i): [number, number] => [NX - i, NY]), // top, runs right to left
    Array.from({ length: NY + 1 }, (_, j): [number, number] => [0, NY - j]), // left, runs top to bottom
  ];
  for (const edge of edges) {
    const base = pos.length / 3;
    for (const [i, j] of edge) {
      const [x, y, z] = surface(i, j);
      pos.push(x, y, z, x, y, z - p.thickness);
      uv.push(0.5, 0.5, 0.5, 0.5);
    }
    for (let k = 0; k < edge.length - 1; k++) {
      const f0 = base + k * 2;
      const b0 = f0 + 1;
      const f1 = f0 + 2;
      const b1 = f0 + 3;
      // Travelling counter-clockwise around the sheet, so the outward side is on the right.
      idx.push(f0, b0, f1, b0, b1, f1);
    }
  }

  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.addGroup(0, front.length, 0);
  g.addGroup(front.length, back.length, 1);
  g.addGroup(edgeStart, idx.length - edgeStart, 2);
  g.computeVertexNormals();
  return g;
}
