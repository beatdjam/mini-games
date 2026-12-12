// The audition page (?sound): a development screen with every effect and every song or jingle, a Stop for the music
// and the two volumes. It is not part of the game screens; main.ts opens it only when the URL asks for it.
import { audioInit, setMusic, setRoom, sfx, stopMusic, unlockAudio } from '@engine/audio/index.ts';
import { BATTLE_FIELDS } from '../data/music.ts';
import { AUDITION_MUSIC, AUDITION_SFX } from '../data/sound.ts';
import { SOUND_ROOM } from '../data/sfx.ts';
import { soundVolumes } from './parts/soundSettings.ts';

export function startSoundPage(): void {
  setRoom(SOUND_ROOM);
  const app = document.getElementById('glApp');
  if (app) app.hidden = true;
  const page = document.createElement('section');
  page.className = 'sound-page';
  const head = document.createElement('div');
  head.className = 'sound-head';
  head.append(soundVolumes(), musicStop(), soundFile());
  page.append(head);
  page.append(soundGroup('SFX', 'sfx', AUDITION_SFX, name => sfx(name)));
  page.append(soundGroup('MUSIC', 'music', AUDITION_MUSIC, name => setMusic(name)));
  page.append(soundBattle());
  document.body.append(page);
  unlockAudio();
}

function soundGroup(label: string, kind: 'sfx' | 'music', names: readonly string[], play: (name: string) => void) {
  const group = document.createElement('section');
  group.className = 'sound-group';
  const title = document.createElement('h2');
  title.textContent = label;
  const list = document.createElement('div');
  list.className = 'sound-list';
  for (const name of names) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sound-button';
    button.dataset[kind] = name;
    button.textContent = name;
    button.addEventListener('click', () => {
      audioInit();
      play(name);
    });
    list.append(button);
  }
  group.append(title, list);
  return group;
}

// The fight's battlefield colour and strength: six fields times normal and strong, without listing all twelve twice.
function soundBattle(): HTMLElement {
  const box = document.createElement('div');
  box.className = 'sound-battle';
  const field = document.createElement('select');
  field.dataset.soundField = '';
  for (const id of BATTLE_FIELDS) field.append(option(id, id));
  const strength = document.createElement('select');
  strength.dataset.soundStrength = '';
  strength.append(option('battle', 'NORMAL'), option('strong', 'STRONG'));
  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'sound-button';
  play.dataset.soundBattlePlay = '';
  play.textContent = 'PLAY';
  play.addEventListener('click', () => {
    audioInit();
    setMusic(`gl.${strength.value}.${field.value}`);
  });
  box.append(field, strength, play);
  return box;
}

function option(value: string, label: string): HTMLOptionElement {
  const item = document.createElement('option');
  item.value = value;
  item.textContent = label;
  return item;
}

// A local audio file to compare with the rebuilt sounds: the file is chosen on this device and never added to the repo.
function soundFile(): HTMLElement {
  const box = document.createElement('div');
  box.className = 'sound-file';
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'audio/*';
  input.dataset.soundFile = '';
  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'sound-button';
  play.dataset.soundFilePlay = '';
  play.textContent = 'PLAY';
  const audio = new Audio();
  let url: string | null = null;
  input.addEventListener('change', () => {
    if (url) URL.revokeObjectURL(url);
    const file = input.files?.[0];
    url = file ? URL.createObjectURL(file) : null;
    if (url) audio.src = url;
    play.disabled = !url;
  });
  play.disabled = true;
  play.addEventListener('click', () => {
    audioInit();
    if (!url) return;
    audio.currentTime = 0;
    void audio.play();
  });
  box.append(input, play);
  return box;
}

function musicStop(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sound-button sound-stop';
  button.dataset.soundStop = '';
  button.textContent = 'STOP';
  button.addEventListener('click', () => {
    audioInit();
    stopMusic();
  });
  return button;
}
