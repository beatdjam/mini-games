// The guild members' pixel-art faces: one 96x96 portrait and one 64x64 face per face id, loaded once and drawn without
// smoothing. A face id comes from the member pool; the pictures are optional, so a face whose art is not in place yet
// falls back to the class emblem. Everything here is provisional (仮).
import { t } from '@engine/core/index.ts';
import { faceArtId } from '../data/memberPool.ts';
import type { GuildMember } from '../data/roster.ts';
import { imageFor } from './assets.ts';

interface MemberArt {
  portrait: string;
  face: string;
}

const pictures = import.meta.glob('../../assets/members/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const art: Record<string, Partial<MemberArt>> = {};
for (const [path, url] of Object.entries(pictures)) {
  const file =
    path
      .split('/')
      .pop()
      ?.replace(/\.png$/, '') ?? '';
  if (file.startsWith('face-')) {
    const id = file.slice('face-'.length);
    art[id] = { ...art[id], face: url };
  } else if (file.startsWith('portrait-')) {
    const id = file.slice('portrait-'.length);
    art[id] = { ...art[id], portrait: url };
  }
}

// A saved face id from before the colour table (a scout face named with its colour, such as scout-archer-3-chestnut)
// falls back to the face's base picture when that name has no art.
const SCOUT_COLOUR_SUFFIX = /^(scout-[a-z]+-\d+)-[a-z]+$/;

function baseArt(faceId: string): Partial<MemberArt> | undefined {
  if (art[faceId]) return art[faceId];
  const base = SCOUT_COLOUR_SUFFIX.exec(faceId)?.[1];
  return base ? art[base] : undefined;
}

// The picture a face id and colour name, falling back to the face's original picture when that colour has no art. It is
// null until the face's art is in place.
export function faceUrl(faceId: string | null | undefined, faceColor?: string | null): string | null {
  if (!faceId) return null;
  return art[faceArtId(faceId, faceColor)]?.face ?? baseArt(faceId)?.face ?? null;
}

export function portraitUrl(faceId: string | null | undefined, faceColor?: string | null): string | null {
  if (!faceId) return null;
  return art[faceArtId(faceId, faceColor)]?.portrait ?? baseArt(faceId)?.portrait ?? null;
}

export function memberFaceUrl(member: GuildMember | null | undefined): string | null {
  return faceUrl(member?.face, member?.faceColor);
}

export function memberPortraitUrl(member: GuildMember | null | undefined): string | null {
  return portraitUrl(member?.face, member?.faceColor);
}

// The name a member shows. The member carries the key of its name.
export function memberNameText(member: GuildMember): string {
  return t(member.name);
}

// The name of a member the guild holds by id. An id the guild no longer holds falls back to its own key.
export function memberNameById(progress: { members: Record<string, GuildMember> }, id: string): string {
  const member = progress.members[id];
  return member ? memberNameText(member) : t(`member.${id}`);
}

export function memberFaceImage(member: GuildMember | null | undefined): HTMLImageElement | null {
  const url = memberFaceUrl(member);
  return url ? imageFor(url) : null;
}

// Draw the small face centred on (x, y), filling a circle of radius r without smoothing. Returns false until the
// picture has loaded, so the caller can ask for a redraw then.
export function drawMemberFace(
  ctx: CanvasRenderingContext2D,
  member: GuildMember | null | undefined,
  x: number,
  y: number,
  r: number,
): boolean {
  const image = memberFaceImage(member);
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
