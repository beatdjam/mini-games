import { describe, expect, it } from 'vitest';
import { createStage, standIn } from '../../../src/dev/soundStage.ts';
import { echoLevel, echoOf, floorOf, heard, roomAt, wallsBetween } from '../../../src/sound/space.ts';

const at = (x: number, z: number, y = 0) => ({ x, y, z });

describe('heard', () => {
  it('puts a sound on its side, whichever way the player looks', () => {
    const g = createStage('mikaeri');
    standIn(g, 'yard');
    const east = at(g.p.x + 4, g.p.z);
    expect(heard(g.school, g.p, east, 4).x).toBeCloseTo(4);
    g.p.yaw = Math.PI / 2; // looks to -x: east is behind
    expect(heard(g.school, g.p, east, 4).x).toBeCloseTo(0);
    expect(heard(g.school, g.p, east, 4).z).toBeCloseTo(4);
    g.p.yaw = Math.PI; // looks to +z: east is on the left
    expect(heard(g.school, g.p, east, 4).x).toBeCloseTo(-4);
  });
  it('is quieter with distance and duller behind the head', () => {
    const g = createStage('mikaeri');
    standIn(g, 'yard');
    const near = heard(g.school, g.p, at(g.p.x, g.p.z - 3), 4);
    const far = heard(g.school, g.p, at(g.p.x, g.p.z - 9), 4);
    const behind = heard(g.school, g.p, at(g.p.x, g.p.z + 3), 4);
    expect(far.gain).toBeLessThan(near.gain * 0.7);
    expect(behind.lowpass).toBeLessThan(near.lowpass * 0.7);
  });
  it('is muffled by a wall, less by a window, and not through a doorway', () => {
    const g = createStage('mikaeri');
    g.p.x = -8;
    const inside = at(-8, -5);
    expect(wallsBetween(g.school, g.p, inside)).toBe(1);
    expect(heard(g.school, g.p, inside, 4).lowpass).toBeLessThan(2000);
    expect(wallsBetween(g.school, at(-5, 0), at(-5, -5))).toBe(0);
    g.school.walls = g.school.walls.map(w => ({ ...w, window: true }));
    const window = heard(g.school, g.p, inside, 4).lowpass;
    expect(window).toBeGreaterThan(3000);
    expect(window).toBeLessThan(12000);
  });
  it('is muffled by the floor above', () => {
    const g = createStage('mikaeri');
    expect(wallsBetween(g.school, at(0, 0), at(1, 0, 3.6))).toBe(2);
  });
});

describe('rooms', () => {
  it('gives each room its floor and its echo', () => {
    const g = createStage('mikaeri');
    const look = (id: string) => {
      standIn(g, id);
      const room = roomAt(g.school, g.p);
      return [floorOf(room), echoOf(room)];
    };
    expect(look('corridor')).toEqual(['resin', 'corridor']);
    expect(look('class')).toEqual(['board', 'class']);
    expect(look('gym')).toEqual(['gym', 'gym']);
    expect(look('yard')).toEqual(['soil', 'none']);
  });
  it('answers louder in a larger room, and not at all under the sky', () => {
    const g = createStage('mikaeri');
    const level = (id: string) => {
      standIn(g, id);
      return echoLevel(roomAt(g.school, g.p));
    };
    expect(level('gym')).toBeGreaterThan(level('class'));
    expect(level('yard')).toBe(0);
  });
});
