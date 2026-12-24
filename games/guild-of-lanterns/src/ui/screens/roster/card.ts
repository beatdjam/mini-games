// Draws one roster card from its model.
import { t } from '@engine/core/index.ts';
import { WIPE_TUNE } from '../../../data/dive.ts';
import type { GuildMember } from '../../../data/roster.ts';
import type { GuildProgress } from '../../../logic/arena.ts';
import { memberNameText, memberPortraitUrl } from '../../members.ts';
import { emblemImage } from '../../parts/emblems.ts';
import { faceImage } from '../../parts/faces.ts';
import { shortageDungeonLink } from '../../reasons.ts';
import { actionWithReason } from './actionReason.ts';
import type { RosterCardModel } from './cardModel.ts';

// One roster card: the face, name, class and level against the cap, then the member's state marks and buttons. The face
// and the name open the detail panel; the numbers, skills and conditions wait there. A member at its own growth cap
// wears the cap's hint on its level.
export function rosterCard(card: RosterCardModel, member: GuildMember, arena: GuildProgress): HTMLElement {
  const item = document.createElement('div');
  item.className = 'roster-member gl-panel';
  item.dataset.rosterMember = member.id;
  // The arena mark takes a prefixed class: a bare `arena` would pick up the build screen's `.arena` box.
  for (const mark of card.marks) item.classList.add(mark.kind === 'arena' ? 'roster-in-arena' : mark.kind);
  // The portrait is the card's way into the detail panel.
  const memberName = memberNameText(member);
  const portrait = document.createElement('button');
  portrait.type = 'button';
  portrait.className = 'roster-open roster-open-face';
  portrait.dataset.rosterOpen = member.id;
  portrait.setAttribute('aria-label', memberName);
  portrait.append(
    faceImage({
      className: 'roster-emblem',
      src: memberPortraitUrl(member) ?? emblemImage(member.classKind),
      hidden: true,
    }),
  );
  const body = document.createElement('div');
  body.className = 'roster-body';
  const head = document.createElement('div');
  head.className = 'roster-head';
  const name = document.createElement('button');
  name.type = 'button';
  name.className = 'roster-name';
  name.dataset.rosterOpen = member.id;
  name.textContent = memberName;
  head.append(name);
  const meta = document.createElement('div');
  meta.className = 'roster-meta';
  meta.textContent = t(`class.${member.classKind}`);
  const tags = document.createElement('div');
  tags.className = 'roster-tags';
  const level = document.createElement('span');
  level.className = 'roster-level';
  level.dataset.level = String(card.level);
  level.textContent = t('guild.levelOfCap', { n: card.level, cap: card.cap });
  if (card.atPersonalCap) {
    level.classList.add('at-personal-cap');
    level.title = t('guild.personalCapHint');
  }
  tags.append(level);
  body.append(head, meta, tags);
  if (card.marks.length > 0) {
    const marks = document.createElement('div');
    marks.className = 'roster-marks';
    for (const mark of card.marks) {
      if (mark.kind === 'equipReady') {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `roster-mark roster-mark-${mark.kind}`;
        button.dataset.mark = mark.kind;
        button.dataset.rosterOpen = member.id;
        button.dataset.rosterEquipMark = member.id;
        button.textContent = mark.text;
        marks.append(button);
      } else {
        const node = document.createElement('span');
        node.className = `roster-mark roster-mark-${mark.kind}`;
        node.dataset.mark = mark.kind;
        node.textContent = mark.text;
        marks.append(node);
      }
    }
    body.append(marks);
  }
  if (card.inheritance) {
    const line = document.createElement('span');
    line.className = 'roster-inheritance';
    line.dataset.rosterInheritance = card.id;
    line.textContent = card.inheritance;
    body.append(line);
  }
  const controls = document.createElement('div');
  controls.className = 'roster-controls';
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'roster-dismiss';
  dismiss.dataset.dismiss = member.id;
  dismiss.textContent = card.dismiss.label;
  dismiss.disabled = card.dismiss.disabled;
  const dismissAction = actionWithReason(dismiss, card.dismiss.reason);
  controls.append(dismissAction);
  if (card.retire) {
    const retire = document.createElement('button');
    retire.type = 'button';
    retire.className = 'roster-retire';
    retire.dataset.retire = member.id;
    retire.textContent = card.retire.label;
    retire.disabled = card.retire.disabled;
    controls.append(actionWithReason(retire, card.retire.reason));
  }
  if (card.makeTeacher) {
    const teacher = document.createElement('button');
    teacher.type = 'button';
    teacher.className = 'roster-teach';
    teacher.dataset.rosterMakeTeacher = member.id;
    teacher.textContent = card.makeTeacher.label;
    controls.append(teacher);
  }
  body.append(controls);
  if (card.revive) {
    const revive = document.createElement('button');
    revive.type = 'button';
    revive.className = 'roster-revive gl-btn';
    revive.dataset.revive = member.id;
    revive.textContent = card.revive.label;
    revive.disabled = card.revive.disabled;
    const reviveLink = shortageDungeonLink(arena, {
      materials: { have: arena.materials, need: WIPE_TUNE.reviveMaterials },
    });
    body.append(actionWithReason(revive, card.revive.reason, reviveLink));
  }
  item.append(portrait, body);
  return item;
}
