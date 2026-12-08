// The soft contact shadows (SB-2401): one flat round plate on the ground under the player's mech, the allied mechs, the
// infantry, the enemies, the mid boss and the map's large things. The engine's render/groundShadow.ts draws them; this
// file says what gets one, how big each shadow is and where the map's large things stand. The values come from
// data/groundShadow.ts. This file only draws: it reads the game's state and never writes it.
import {
  buildGroundShadow as buildShadowView,
  drawGroundShadow as drawShadowSpots,
  groundShadowMeshName as shadowMeshName,
  removeGroundShadowView as removeShadowView,
  type GroundShadowDef,
  type GroundShadowSpot,
  type GroundShadowView as EngineGroundShadowView,
} from '@engine/render/index.ts';
import { GROUND_SHADOW_COLOR } from '../data/colors.ts';
import type { EnemyKind } from '../data/enemies.ts';
import { GROUND_SHADOW, type GroundShadowKind } from '../data/groundShadow.ts';
import type { MapDef, PropKind, TargetKind } from '../data/types.ts';
import { MAX_SOLDIERS } from '../logic/crowd.ts';
import { softDiscTexture } from './puff.ts';

const MAX_ALLY_SHADOWS = 16; // the room for the script's allied mechs
const MAX_ENEMY_SHADOWS = 256; // the same room the enemy view builds (view/enemies.ts); 仮
const MAX_WARDEN_SHADOWS = 4; // the room for mid bosses; 仮

export type GroundShadowMeshKind = GroundShadowKind | 'enemy';

// The kinds that follow a moving thing; the other kinds stand where the map put them.
const MOVING_KINDS: readonly GroundShadowMeshKind[] = ['mech', 'ally', 'infantry', 'enemy', 'warden'];

// The large targets and props a shadow is drawn under.
const TARGET_SHADOW: Partial<Record<TargetKind, GroundShadowKind>> = {
  pillbox: 'pillbox',
  gun: 'gun',
  magazine: 'magazine',
};
const PROP_SHADOW: Partial<Record<PropKind, GroundShadowKind>> = {
  fortWall: 'fortWall',
  wreck: 'wreck',
};

export const GROUND_SHADOW_GROUP = 'sbGroundShadow';

// The name of a kind's mesh in the scene, for the tests and the dev screens.
export const groundShadowMeshName = (kind: GroundShadowMeshKind): string => shadowMeshName(GROUND_SHADOW_GROUP, kind);

export type GroundShadowView = EngineGroundShadowView<GroundShadowMeshKind>;

// A thing the shadow follows: its place and the height of the ground it stands on (m).
export interface ShadowUnit {
  x: number;
  y: number;
  z: number;
}

export interface ShadowEnemy extends ShadowUnit {
  kind: EnemyKind;
}

// What one frame of the sortie puts shadows under. The mech is left out while it is hidden (a cutscene in the boat).
export interface GroundShadowUnits {
  mech: ShadowUnit & { visible: boolean };
  allies: readonly ShadowUnit[];
  soldiers: readonly { x: number; z: number }[];
  enemies: readonly ShadowEnemy[];
}

const kinds = Object.keys(GROUND_SHADOW.radius) as GroundShadowKind[];
const meshKinds: readonly GroundShadowMeshKind[] = [...kinds, 'enemy'];

function shadowKindOfTarget(kind: TargetKind): GroundShadowKind | null {
  return TARGET_SHADOW[kind] ?? null;
}

function shadowKindOfProp(kind: PropKind): GroundShadowKind | null {
  return PROP_SHADOW[kind] ?? null;
}

// The places the map puts a static kind at, with the ground height the blob lies on. The enemy mesh follows the game's
// enemies, so it has no static place.
function staticSpots(kind: GroundShadowMeshKind, map: MapDef): GroundShadowSpot[] {
  if (kind === 'enemy') return [];
  const places: GroundShadowSpot[] = [];
  const radius = GROUND_SHADOW.radius[kind];
  for (const target of map.targets) {
    if (shadowKindOfTarget(target.kind) !== kind) continue;
    places.push({ x: target.x, y: target.y ?? 0, z: target.z, radius });
  }
  for (const prop of map.props) {
    if (shadowKindOfProp(prop.kind) !== kind) continue;
    places.push({ x: prop.x, y: 0, z: prop.z, radius });
  }
  return places;
}

// The most copies a kind may draw: one for the mech, the room the pools make for the moving crowds, and one per static
// thing the map holds (the static set never grows in play).
function capacityOf(kind: GroundShadowMeshKind, map: MapDef): number {
  switch (kind) {
    case 'mech':
      return 1;
    case 'ally':
      return MAX_ALLY_SHADOWS;
    case 'infantry':
      return MAX_SOLDIERS;
    case 'enemy':
      return MAX_ENEMY_SHADOWS;
    case 'warden':
      return MAX_WARDEN_SHADOWS;
    default:
      return Math.max(1, staticSpots(kind, map).length);
  }
}

function shadowDef(map: MapDef): GroundShadowDef<GroundShadowMeshKind> {
  return {
    name: GROUND_SHADOW_GROUP,
    kinds: meshKinds,
    moving: MOVING_KINDS,
    opacity: GROUND_SHADOW.opacity,
    lift: GROUND_SHADOW.lift,
    color: GROUND_SHADOW_COLOR,
    disc: softDiscTexture(),
    capacity: kind => capacityOf(kind, map),
    staticSpots: kind => staticSpots(kind, map),
  };
}

// Builds one plate per kind into the scene and puts the map's large things on their shadows at once.
export function buildGroundShadow(map: MapDef): GroundShadowView {
  return buildShadowView(shadowDef(map));
}

// Puts every shadow under the thing it belongs to this frame. Call it once a frame, after the units have moved.
export function drawGroundShadow(view: GroundShadowView, units: GroundShadowUnits): void {
  const enemySpots: GroundShadowSpot[] = [];
  const wardenSpots: GroundShadowSpot[] = [];
  for (const enemy of units.enemies) {
    const spot = { x: enemy.x, y: enemy.y, z: enemy.z, radius: GROUND_SHADOW.radius[enemy.kind] };
    (enemy.kind === 'warden' ? wardenSpots : enemySpots).push(spot);
  }
  drawShadowSpots(view, {
    mech: units.mech.visible
      ? [
          {
            x: units.mech.x,
            y: units.mech.y,
            z: units.mech.z,
            radius: GROUND_SHADOW.radius.mech,
          },
        ]
      : [],
    ally: units.allies.map(ally => ({
      x: ally.x,
      y: ally.y,
      z: ally.z,
      radius: GROUND_SHADOW.radius.ally,
    })),
    infantry: units.soldiers.map(soldier => ({
      x: soldier.x,
      y: 0,
      z: soldier.z,
      radius: GROUND_SHADOW.radius.infantry,
    })),
    enemy: enemySpots,
    warden: wardenSpots,
  });
}

// Takes the shadows out of the scene and frees the plate and the patch they share.
export function removeGroundShadowView(view: GroundShadowView): void {
  removeShadowView(view);
}
