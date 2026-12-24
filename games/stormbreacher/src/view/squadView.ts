// Gives each man on the field one of the figures, for as long as he is there.
import { everyone } from '../logic/combat.ts';
import type { Ctx } from './ctx.ts';
import { loadSoldiers, type Squad } from './soldiers.ts';

const FIGURES = 24;
export interface SquadView {
  draw: (c: Ctx, dt: number) => void;
}
export async function createSquadView(c: Ctx): Promise<SquadView> {
  const squad: Squad = await loadSoldiers(c.stage.scene, c.mats, FIGURES);
  return {
    draw(ctx, dt) {
      const people = new Map(everyone(ctx.g).map(p => [p.id, p]));
      for (const s of squad.list) if (!people.has(s.id)) s.id = 0;
      const drawn = new Set(squad.list.map(s => s.id));
      for (const id of people.keys()) {
        if (drawn.has(id)) continue;
        const free = squad.list.find(s => !s.id);
        if (!free) break;
        free.id = id;
        free.dead = false;
      }
      for (const s of squad.list) {
        const person = people.get(s.id);
        s.root.visible = !!person;
        if (person) squad.pose(s, person, dt);
      }
    },
  };
}
