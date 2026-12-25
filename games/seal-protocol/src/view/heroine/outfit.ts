// What she can wear: the colours of the cloth, and which pieces are put on. A new outfit is a new entry here.
import type { Look } from './sew.ts';
import { KIND } from './sew.ts';
import { GEAR } from './palette.ts';

export interface Outfit {
  id: OutfitId;
  robe: Look; // the kimono and its sleeves
  robeEdge: Look; // the cord along the cuffs, the collar underneath
  collar: Look;
  skirt: Look; // the hakama
  sash: Look;
  under: Look; // high neck, undersleeves, leggings
  glove: Look;
  wideSleeves: boolean;
  carrier: boolean; // the plates and everything on them
}
export type OutfitId = 'miko' | 'navy';

const cloth = (color: string, rough = 0.88): Look => ({ color, rough, kind: KIND.cloth });
const under = cloth('#1b1c20', 0.8);
const glove: Look = { color: '#24262a', rough: 0.7 };
export const OUTFITS: Record<OutfitId, Outfit> = {
  miko: {
    id: 'miko',
    robe: cloth('#d9d8d3'),
    robeEdge: { color: GEAR.cord, rough: 0.7 },
    collar: cloth('#e4e2dc'),
    skirt: cloth('#8c1817', 0.82),
    sash: cloth('#7e1414', 0.8),
    under,
    glove,
    wideSleeves: true,
    carrier: true,
  },
  navy: {
    id: 'navy',
    robe: cloth('#232c45'),
    robeEdge: { color: '#c8c6be', rough: 0.7 },
    collar: cloth('#dcdad3'),
    skirt: cloth('#1c2338', 0.82),
    sash: cloth('#8a1a18', 0.8),
    under,
    glove,
    wideSleeves: false,
    carrier: true,
  },
};
