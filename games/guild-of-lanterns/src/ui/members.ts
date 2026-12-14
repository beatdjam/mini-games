// The guild members' pixel-art faces: one 96x96 portrait and one 64x64 face per member, loaded once and drawn without
// smoothing. Everything here is provisional (仮). A member with no entry is a type-level gap only when a test compares
// the table against ROSTER_ORDER (test/unit/members.test.ts).
import { t } from '@engine/core/index.ts';
import type { GuildMember } from '../data/roster.ts';
import { memberDef, type GuildProgress } from '../logic/arena.ts';
import { imageFor } from './assets.ts';
import faceArcher1 from '../../assets/members/face-archer-1.png';
import faceArcher2 from '../../assets/members/face-archer-2.png';
import faceCleric1 from '../../assets/members/face-cleric-1.png';
import faceMage1 from '../../assets/members/face-mage-1.png';
import faceMage2 from '../../assets/members/face-mage-2.png';
import faceSwordsman1 from '../../assets/members/face-swordsman-1.png';
import faceSwordsman2 from '../../assets/members/face-swordsman-2.png';
import faceSwordsman3 from '../../assets/members/face-swordsman-3.png';
import portraitArcher1 from '../../assets/members/portrait-archer-1.png';
import portraitArcher2 from '../../assets/members/portrait-archer-2.png';
import portraitCleric1 from '../../assets/members/portrait-cleric-1.png';
import portraitMage1 from '../../assets/members/portrait-mage-1.png';
import portraitMage2 from '../../assets/members/portrait-mage-2.png';
import portraitSwordsman1 from '../../assets/members/portrait-swordsman-1.png';
import portraitSwordsman2 from '../../assets/members/portrait-swordsman-2.png';
import portraitSwordsman3 from '../../assets/members/portrait-swordsman-3.png';

export interface MemberArt {
  portrait: string;
  face: string;
}

export const MEMBER_ART: Readonly<Record<string, MemberArt>> = {
  'swordsman-1': { portrait: portraitSwordsman1, face: faceSwordsman1 },
  'swordsman-2': { portrait: portraitSwordsman2, face: faceSwordsman2 },
  'swordsman-3': { portrait: portraitSwordsman3, face: faceSwordsman3 },
  'archer-1': { portrait: portraitArcher1, face: faceArcher1 },
  'archer-2': { portrait: portraitArcher2, face: faceArcher2 },
  'mage-1': { portrait: portraitMage1, face: faceMage1 },
  'mage-2': { portrait: portraitMage2, face: faceMage2 },
  'cleric-1': { portrait: portraitCleric1, face: faceCleric1 },
};

export function memberFaceUrl(id: string): string | null {
  return MEMBER_ART[id]?.face ?? null;
}

// The name a member shows. A fixed member's id names its row in the language file; a scouted member carries the key of
// its own name.
export function memberNameText(member: GuildMember): string {
  return t(member.name ?? `member.${member.id}`);
}

// The name of a member the guild holds by id: a scouted member reads the key it carries instead of an id the language
// file does not name. An id the guild no longer holds falls back to its own key.
export function memberNameById(progress: GuildProgress, id: string): string {
  const member = memberDef(progress, id);
  return member ? memberNameText(member) : t(`member.${id}`);
}

export function memberPortraitUrl(id: string): string | null {
  return MEMBER_ART[id]?.portrait ?? null;
}

export function memberFaceImage(id: string): HTMLImageElement | null {
  const url = memberFaceUrl(id);
  return url ? imageFor(url) : null;
}

// Draw the small face centred on (x, y), filling a circle of radius r without smoothing. Returns false until the
// picture has loaded, so the caller can ask for a redraw then.
export function drawMemberFace(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, r: number): boolean {
  const image = memberFaceImage(id);
  if (!image || !image.complete || image.naturalWidth <= 0) return false;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, x - r, y - r, r * 2, r * 2);
  ctx.restore();
  return true;
}
