// Every colour of the heroine and her things.
import type { AmmoId } from '../../data/ids.ts';

export const INK = {
  skin: '#e6c0a8',
  blush: '#d98876',
  socket: '#b97f6c',
  line: '#7a4236',
  lip: '#c4706a',
  lash: '#1c1214',
  brow: '#2a1f20',
  liner: '#b8332c',
  eyeWhite: '#ece6e2',
  irisTop: '#1f1110',
  irisMiddle: '#4c241c',
  irisLow: '#a0583c',
  pupil: '#0d0808',
  lidShade: 'rgba(40,20,20,0.55)',
  glint: '#fdfaf5',
  paper: '#ece5d4',
  brush: '#25201e',
  seal: '#a3241f',
  patch: '#c9c2b2',
};
export const GEAR = {
  nylon: '#2b2f34',
  webbing: '#3d4248',
  pouch: '#33383d',
  edge: '#1d2023',
  rubber: '#17181a',
  leather: '#231d1b',
  lace: '#4a4541',
  brass: '#b08a3e',
  bell: '#c89c46',
  lacquer: '#8e1f1b',
  paper: '#ded8ca',
  cord: '#a92a22',
  lens: '#cfe0ea',
  steel: '#23262a',
  worn: '#4b5056',
  wood: '#6e4226',
  woodDark: '#4a2a18',
  straw: '#b39b63',
};
export const AMMO_COLOR: Record<AmmoId, string> = {
  ball: '#b08a3e',
  salt: '#e8edf0',
  iron: '#5d6f80',
  paper: '#c1281f',
};
export const HAIR_COLOR = '#23232b';
export const NIGHT_RIM = '#9db8dc'; // the thin light along her outline
export const CHARM_GLOW = '#ff7a4a';
