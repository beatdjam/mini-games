// Gives each man on the field one of the figures, for as long as he is there.
import { everyone } from '../logic/combat.ts';
import type { Ctx } from './ctx.ts';
import { loadSoldiers } from './soldiers.ts';

const FIGURES = 24;
export interface SquadView {
  draw: (c: Ctx, dt: number) => void;
}
export async function createSquadView(c: Ctx): Promise<SquadView> {
  const squad = await loadSoldiers(c.stage.scene, c.mats, FIGURES);
  const wornBy = squad.list.map(() => 0); // the id of the man each figure stands for (0: free)
  return {
    draw(ctx, dt) {
      const people = new Map(everyone(ctx.g).map(p => [p.id, p]));
      wornBy.forEach((id, i) => {
        if (!people.has(id)) wornBy[i] = 0;
      });
      for (const id of people.keys()) {
        if (wornBy.includes(id)) continue;
        const free = wornBy.indexOf(0);
        if (free < 0) break;
        wornBy[free] = id;
        squad.list[free].dead = false;
      }
      squad.list.forEach((figure, i) => {
        const person = people.get(wornBy[i]);
        figure.root.visible = !!person;
        if (person) squad.pose(figure, person, dt);
      });
      squad.finish();
    },
  };
}
