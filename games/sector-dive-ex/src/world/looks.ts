import type { Biome } from '../data/types.ts';
import type { Look } from './looks/common.ts';
import { cityPictures } from './looks/city/pictures.ts';
import { cityProps } from './looks/city/props.ts';
import { officeDeckTex } from './looks/city/cutouts.ts';
import { plantDeckTex } from './looks/forge/cutouts.ts';
import { shopDeckTex } from './looks/kwln/cutouts.ts';
import { floorDeckTex } from './looks/data/cutouts.ts';
import { stageDeckTex } from './looks/noise/cutouts.ts';
import { slabDeckTex } from './looks/ruin/cutouts.ts';
import { mallDeckTex, mallSunkTex } from './looks/mall/cutouts.ts';
import { mallCover } from './looks/mall/cover.ts';
import { hospDeckTex } from './looks/hosp/cutouts.ts';
import { hospCover } from './looks/hosp/cover.ts';
import { hospPictures } from './looks/hosp/pictures.ts';
import { hospProps } from './looks/hosp/props.ts';
import { dataPictures } from './looks/data/pictures.ts';
import { dataProps } from './looks/data/props.ts';
import { forgePictures } from './looks/forge/pictures.ts';
import { forgeProps } from './looks/forge/props.ts';
import { kwlnPictures } from './looks/kwln/pictures.ts';
import { kwlnProps } from './looks/kwln/props.ts';
import { mallPictures } from './looks/mall/pictures.ts';
import { mallProps } from './looks/mall/props.ts';
import { noisePictures } from './looks/noise/pictures.ts';
import { noiseProps } from './looks/noise/props.ts';
import { ruinPictures } from './looks/ruin/pictures.ts';
import { ruinProps } from './looks/ruin/props.ts';
// A sector's own look: its wall, floor, deck and ceiling pictures (painted on canvases, a few variants each so the
// same picture is not on every tile) and the things fixed to its walls and ceilings (props; none of them is in the
// way, so the tile world is not touched). A sector without a look is drawn with the plain line pattern in its colours
// (world/render.ts). The pictures and the props are drawn from a seed, so a floor looks the same every time.
// Each look is in a folder of its own in world/looks/, in two files: its pictures (pictures.ts) and its props
// (props.ts). What they share is in world/looks/ itself: the shape of a look and which picture a tile gets
// (common.ts), the painters' tools (paint.ts), the tools for the props (props.ts), the numbers of the boss room's walls
// and floors (hallWalls.ts). To add one: make its folder and write the two files, add its line to MAKERS here, put its
// words in i18n/signs.ts and describe it in spec/12-looks/.
export type { Look, WallPics } from './looks/common.ts';
export {
  FLOOR_PLAIN_SHARE,
  WALL_PLAIN_SHARE,
  facesWest,
  floorPic,
  patchOf,
  roomKindOf,
  variantOf,
  wallHall,
  wallKinds,
  wallPic,
  wallPicsOf,
} from './looks/common.ts';

// dev only (?plain): every sector drawn the plain way, to compare a look with what was there before
let plain = false;
export function devPlainLooks(on: boolean) {
  plain = on;
}
// are the plain looks on (dev): the enemies are drawn the plain way too (world/models.ts)
export const plainLooks = (): boolean => plain;

// the looks, made the first time a sector is drawn (the pictures stay for the life of the page)
const MAKERS: Record<string, () => Look> = {
  DATA: () => ({ ...dataPictures(), deckSide: floorDeckTex(), props: dataProps }),
  KWLN: () => soot({ ...kwlnPictures(), deckSide: shopDeckTex(), props: kwlnProps }),
  FORGE: () => ({ ...forgePictures(), deckSide: plantDeckTex(), props: forgeProps }),
  NOISE: () => ({ ...noisePictures(), deckSide: stageDeckTex(), props: noiseProps }),
  RUIN: () => ({ ...ruinPictures(), deckSide: slabDeckTex(), props: ruinProps }),
  CITY: () => ({ ...cityPictures(), deckSide: officeDeckTex(), props: cityProps }),
  MALL: () => ({
    ...mallPictures(),
    deckSide: mallDeckTex(),
    sunkSide: mallSunkTex(),
    cover: mallCover,
    props: mallProps,
  }),
  HOSP: () => ({ ...hospPictures(), deckSide: hospDeckTex(), cover: hospCover, props: hospProps }),
  MIX: () => mixedLook(),
};
const MIXED_SECTORS = ['DATA', 'FORGE', 'NOISE', 'RUIN', 'KWLN', 'CITY', 'MALL', 'HOSP'];
// The deepest place, where the sectors run into each other: the boss rooms' walls and floors of all of them (the
// ordinary ones where a sector has none of its own), in patches (common.ts patchPic). Their props stay at home. The rest
// is the city's
function mixedLook(): Look {
  const looks = MIXED_SECTORS.map(code => (made[code] ??= MAKERS[code]!())),
    walls: Look['walls'] = [],
    floors: Look['floors'] = [],
    wallPatches = looks.map(l => {
      const set = l.roomWalls?.hall ?? l.roomWalls?.common ?? l.walls.map((_, v) => v);
      const special = [...(l.wallSides?.outer ?? []), ...(l.wallSides?.inner ?? []), ...(l.liftWalls ?? [])];
      if (l.wallSides?.yard !== undefined) special.push(l.wallSides.yard);
      return set.filter(v => !special.includes(v)).map(v => walls.push(l.walls[v]!) - 1);
    }),
    patches = looks.map(l =>
      (l.roomFloors?.hall ?? Array.from({ length: l.roomFloors?.plain ?? l.floors.length }, (_, v) => v)).map(
        v => floors.push(l.floors[v]!) - 1,
      ),
    ),
    city = looks[MIXED_SECTORS.indexOf('CITY')]!;
  return {
    walls,
    floors,
    wallPatches,
    ceilingPatches: looks.map(l => l.hall?.ceiling ?? l.ceiling),
    upperPatches: looks.map(l => l.hall?.upper ?? l.walls[0]!),
    roomFloors: { plain: floors.length, shops: [], patches },
    deck: city.deck,
    deckSide: city.deckSide,
    ceiling: city.ceiling,
    door: city.door,
    bossDoor: city.bossDoor,
    fog: city.fog,
    props: () => {},
  };
}
// The walled city is a canyon: bright where people walk, black overhead. Its walls are darkened toward their tops
// and its ceiling nearly put out, once, when the look is made; the signs, lamps and cables stand out against that
function soot(look: Look): Look {
  const over = (t: { image: unknown; needsUpdate: boolean }, top: number, foot: number) => {
    const c = t.image as HTMLCanvasElement,
      g = c.getContext('2d')!,
      dark = g.createLinearGradient(0, 0, 0, c.height);
    dark.addColorStop(0, `rgba(6,5,8,${top})`);
    dark.addColorStop(0.55, `rgba(6,5,8,${foot})`);
    dark.addColorStop(1, `rgba(6,5,8,${foot})`);
    g.fillStyle = dark;
    g.fillRect(0, 0, c.width, c.height);
    t.needsUpdate = true;
  };
  for (const t of [...look.walls, look.door, look.bossDoor]) over(t, 0.72, 0.08);
  over(look.ceiling, 0.7, 0.7);
  return look;
}
const made: Record<string, Look> = {};
// the sector's look, or null when it has none (or ?plain is on): it is drawn the plain way then
export function lookOf(b: Biome): Look | null {
  if (plain || !MAKERS[b.code]) return null;
  return (made[b.code] ??= MAKERS[b.code]!());
}
