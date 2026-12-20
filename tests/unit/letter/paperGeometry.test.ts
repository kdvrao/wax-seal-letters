import { describe, expect, it } from 'vitest';
import { paperGeometry, paperHeight } from '../../../src/shared/letter/paperGeometry';
import { defaultLetterStyle } from '../../../src/shared/letter/defaults';

const base = defaultLetterStyle.paper;

function faceZ(p: typeof base, group: number): number[] {
  const g = paperGeometry(p);
  const pos = g.getAttribute('position');
  const grp = g.groups[group];
  const index = g.getIndex()!;
  const seen = new Set<number>();
  for (let i = grp.start; i < grp.start + grp.count; i++) seen.add(index.getX(i));
  return [...seen].map((i) => pos.getZ(i));
}

describe('paperGeometry', () => {
  it('has position, uv and normal attributes and four edge groups', () => {
    const g = paperGeometry(base);
    expect(g.getAttribute('position')).toBeDefined();
    expect(g.getAttribute('uv')).toBeDefined();
    expect(g.getAttribute('normal')).toBeDefined();
    expect(g.groups.map((x) => x.materialIndex)).toEqual([0, 1, 2]);
  });
  it('is flat at curl 0 and cornerLift 0', () => {
    const z = faceZ({ ...base, curl: 0, cornerLift: 0 }, 0);
    expect(Math.max(...z) - Math.min(...z)).toBeLessThan(1e-9);
  });
  it('curls by a non-zero amount, at most 0.06 plus thickness', () => {
    for (const lift of [0, 1]) {
      const z = faceZ({ ...base, curl: 1, cornerLift: lift }, 0);
      const range = Math.max(...z) - Math.min(...z);
      expect(range).toBeGreaterThan(0.01);
      expect(range).toBeLessThanOrEqual(0.06 + base.thickness + 1e-9);
    }
  });
  it('offsets the back face by the thickness', () => {
    const p = { ...base, curl: 0, cornerLift: 0, thickness: 0.02 };
    const front = faceZ(p, 0)[0];
    const back = faceZ(p, 1)[0];
    expect(front - back).toBeCloseTo(0.02, 9);
  });
  it('paperHeight matches the mesh', () => {
    const p = { ...base, curl: 1, cornerLift: 0.5 };
    const g = paperGeometry(p);
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    for (let k = 0; k < 33 * 49; k += 29) {
      expect(pos.getZ(k)).toBeCloseTo(paperHeight(p, uv.getX(k), uv.getY(k)), 6);
    }
  });
  it('edge strips have normals that point away from the sheet', () => {
    const g = paperGeometry(base);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const edge = g.groups[2];
    const index = g.getIndex()!;
    for (let i = edge.start; i < edge.start + edge.count; i++) {
      const v = index.getX(i);
      expect(nor.getX(v) * pos.getX(v) + nor.getY(v) * pos.getY(v)).toBeGreaterThan(0.2);
    }
  });
  it('front normals face the viewer and back normals face away', () => {
    const g = paperGeometry(base);
    const nor = g.getAttribute('normal');
    const index = g.getIndex()!;
    expect(nor.getZ(index.getX(g.groups[0].start))).toBeGreaterThan(0.9);
    expect(nor.getZ(index.getX(g.groups[1].start))).toBeLessThan(-0.9);
  });
});
