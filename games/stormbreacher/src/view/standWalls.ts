// The picture of a line follows its rules: which model belongs to which part of a wall, and whether it stands.
import type { Wall, WallPart } from '../logic/types.ts';
import type { WorldWall, WorldWallPart } from './world.ts';

export const modelOf = (models: readonly WorldWall[], wall: Wall, part: WallPart): WorldWallPart | undefined =>
  models.find(w => w.id === wall.id)?.parts.find(p => p.need && Math.abs((p.cx ?? 0) - part.cx) < 0.5);
// at the start of a sortie, and when a defeat has closed the lines again
export function standWalls(models: readonly WorldWall[], walls: readonly Wall[]): void {
  for (const w of walls)
    for (const part of w.parts) {
      const mesh = modelOf(models, w, part)?.mesh;
      if (mesh && part.alive) mesh.visible = true;
    }
}
