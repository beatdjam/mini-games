// The plan of the school: what the rules walk on and collide with, and what the view builds. Plain numbers, no three.
import type { PlaceId, RoomId } from '../ids.ts';

export type Level = 0 | 1; // the ground floor (y 0) and the upper floor (y 3.6)
export const LEVEL_HEIGHT = 3.6;
export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
export type RoomKind =
  | 'corridor'
  | 'class'
  | 'office'
  | 'infirmary'
  | 'science'
  | 'music'
  | 'library'
  | 'art'
  | 'broadcast'
  | 'toilet'
  | 'entrance'
  | 'gym'
  | 'stairs'
  | 'yard';
export interface Room extends Rect {
  id: RoomId;
  kind: RoomKind;
  level: Level;
  high: number; // floor to ceiling (m); 0 under the open sky
  lamps: boolean; // the switch works
  start: boolean; // lit when the dive begins
}
// A straight wall between two points along x or z. Openings are left out of it: a door is a gap between two walls.
export interface Wall {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  level: Level;
  low: number; // from the level's floor (m)
  high: number;
  window: boolean; // light and sight pass, people and rounds do not
}
export interface Door {
  id: string;
  x: number; // the middle of the gap
  z: number;
  along: 'x' | 'z'; // the wall it is in
  wide: number;
  level: Level;
}
// A ramp for the feet; the view draws steps on it. It climbs from y0 at its `from` side to y1 at the other.
export interface Stair extends Rect {
  axis: 'x' | 'z';
  up: 1 | -1; // which way along the axis it climbs
  y0: number;
  y1: number;
}
// Furniture that stops people. Below `top` it stops rounds and sight too.
export interface Block extends Rect {
  level: Level;
  top: number; // above the level's floor (m)
  look: string; // what the view puts there: 'desk', 'shelf', 'piano', 'locker', 'vault', ...
  yaw: number;
}
export interface Spot {
  x: number;
  z: number;
  level: Level;
  yaw: number;
  room: RoomId;
}
export interface School {
  rooms: Room[];
  walls: Wall[];
  doors: Door[];
  stairs: Stair[];
  blocks: Block[];
  places: Record<PlaceId, Spot>;
  // where things may be put; the rules draw from them
  spots: {
    trace: Spot[]; // on floors and walls that are passed by
    pool: Spot[]; // on an open floor, 1.2 m across
    paper: Spot[]; // on desks and boards
    relic: Spot[]; // in cupboards, drawers and corners
    supply: Spot[];
    loot: Spot[];
    foe: Spot[]; // where a shade may rise: never in the open middle of a room's door
    anomaly: Spot[];
    switch: Spot[]; // one by the door of every room with lamps
  };
  start: Spot;
  exits: { gate: Spot; back: Spot }; // the back one opens after the sealing
}
