// Everything with writing or a picture on it, drawn on one sheet: posters, calligraphy, timetables, blackboards, plates,
// the backs of books, footprints. `Prints` hands out a place on the sheet by its name.
import * as THREE from 'three';
import { CSS_COLOR } from '../../data/colors.ts';
import { SIGNS } from '../../i18n/signs.ts';
import { dice } from '../geo.ts';
import { PAINT, css } from './paints.ts';

export type Roll = (from?: number, to?: number) => number;
type Ink = CanvasRenderingContext2D;
export interface Cell {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  ratio: number; // width / height
}
export interface Prints {
  texture: THREE.Texture;
  cell: (name: string) => Cell;
}

const FONT = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif';
const BOLD = '"Hiragino Sans","Yu Gothic","Noto Sans JP",sans-serif';
const INK = '#26262a';
const SIZE = 2048;

interface Entry {
  name: string;
  w: number;
  h: number;
  draw: (c: Ink, w: number, h: number, roll: Roll) => void;
}

// old paper: yellowed at the edges, folded, a little uneven
function paper(c: Ink, w: number, h: number, roll: Roll, tone = '#dcd8c8'): void {
  c.fillStyle = tone;
  c.fillRect(0, 0, w, h);
  const age = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
  age.addColorStop(0, 'rgba(120,90,40,0)');
  age.addColorStop(1, 'rgba(110,80,36,.34)');
  c.fillStyle = age;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) {
    c.fillStyle = `rgba(100,74,36,${roll(0.02, 0.09)})`;
    c.beginPath();
    c.ellipse(roll(0, w), roll(0, h), roll(4, w * 0.2), roll(4, h * 0.14), roll(0, 3), 0, 7);
    c.fill();
  }
  c.strokeStyle = 'rgba(70,60,40,.18)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(0, h / 2 + roll(-2, 2));
  c.lineTo(w, h / 2 + roll(-2, 2));
  c.stroke();
}
function text(c: Ink, words: string, x: number, y: number, size: number, font = FONT, wide?: number): void {
  c.font = `${size}px ${font}`;
  c.fillText(words, x, y, wide);
}
function upright(c: Ink, words: string, x: number, y: number, size: number, font = FONT, gap = 1.05): void {
  [...words].forEach((letter, i) => text(c, letter, x, y + i * size * gap, size, font));
}
const centred = (c: Ink): void => {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
};
// chalk is broken up by the grain of the board
function chalkDust(c: Ink, w: number, h: number, roll: Roll, amount: number): void {
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < w * h * amount; i++) {
    c.fillStyle = `rgba(0,0,0,${roll(0.2, 0.7)})`;
    c.fillRect(roll(0, w), roll(0, h), roll(0.5, 1.8), roll(0.5, 1.4));
  }
  c.globalCompositeOperation = 'source-over';
}
function board(c: Ink, w: number, h: number, roll: Roll, write: (ink: Ink) => void): void {
  c.fillStyle = '#2b4238';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {
    // swept with the eraser, again and again
    c.strokeStyle = `rgba(190,205,195,${roll(0.012, 0.05)})`;
    c.lineWidth = roll(14, 40);
    c.beginPath();
    const [x, y] = [roll(0, w), roll(0, h)];
    c.moveTo(x, y);
    c.quadraticCurveTo(x + roll(-60, 60), y + roll(-40, 40), x + roll(-180, 180), y + roll(-30, 30));
    c.stroke();
  }
  const layer = document.createElement('canvas');
  [layer.width, layer.height] = [w, h];
  const ink = layer.getContext('2d');
  if (!ink) return;
  ink.fillStyle = '#e4e6dc';
  ink.strokeStyle = '#e4e6dc';
  write(ink);
  chalkDust(ink, w, h, roll, 0.05);
  c.globalAlpha = 0.86;
  c.drawImage(layer, 0, 0);
  c.globalAlpha = 1;
}
const dateLine = (c: Ink, w: number, h: number): void => {
  centred(c);
  SIGNS.board.date.forEach((word, i) =>
    upright(c, word, w - 26 - (i > 1 ? 30 : i * 26), i > 1 ? h * (0.3 + i * 0.13) : 40, 18),
  );
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(w - 84, 14);
  c.lineTo(w - 84, h - 14);
  c.stroke();
};
function portrait(c: Ink, w: number, h: number, roll: Roll): void {
  // a painted gentleman in a wig; the eyes are the clearest thing in it
  const back = c.createRadialGradient(w * 0.5, h * 0.4, 8, w * 0.5, h * 0.45, h * 0.7);
  back.addColorStop(0, '#5c4b35');
  back.addColorStop(1, '#17120d');
  c.fillStyle = back;
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#1b1a1e';
  c.beginPath();
  c.ellipse(w / 2, h * 1.03, w * 0.46, h * 0.36, 0, 0, 7);
  c.fill();
  c.fillStyle = CSS_COLOR.oldPaper;
  c.beginPath();
  c.moveTo(w * 0.4, h * 0.66);
  c.lineTo(w * 0.6, h * 0.66);
  c.lineTo(w * 0.53, h * 0.92);
  c.lineTo(w * 0.47, h * 0.92);
  c.fill();
  const hair = ['#b8b0a0', '#4a3a2c', '#8c8478', '#33271d'][Math.floor(roll(0, 4))];
  c.fillStyle = hair;
  for (let i = 0; i < 26; i++) {
    const turn = roll(-0.3, Math.PI + 0.3);
    c.beginPath();
    c.arc(w / 2 - Math.cos(turn) * w * 0.24, h * 0.42 - Math.sin(turn) * h * 0.19 + 8, w * roll(0.06, 0.1), 0, 7);
    c.fill();
  }
  const skin = c.createLinearGradient(w * 0.3, 0, w * 0.7, 0);
  skin.addColorStop(0, '#c9a183');
  skin.addColorStop(1, '#6d4e3a');
  c.fillStyle = skin;
  c.beginPath();
  c.ellipse(w / 2, h * 0.46, w * 0.19, h * 0.2, 0, 0, 7);
  c.fill();
  c.fillStyle = '#e8e2d2';
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(w / 2 + s * w * 0.08, h * 0.44, w * 0.036, h * 0.013, 0, 0, 7);
    c.fill();
  }
  c.fillStyle = '#0d0a08';
  for (const s of [-1, 1]) {
    c.beginPath();
    c.arc(w / 2 + s * w * 0.08, h * 0.44, w * 0.017, 0, 7);
    c.fill();
    c.fillRect(w / 2 + s * w * 0.08 - w * 0.05, h * 0.413, w * 0.1, 3);
  }
  c.strokeStyle = 'rgba(50,28,18,.8)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(w * 0.5, h * 0.45);
  c.lineTo(w * 0.53, h * 0.52);
  c.lineTo(w * 0.49, h * 0.53);
  c.moveTo(w * 0.44, h * 0.572);
  c.lineTo(w * 0.56, h * 0.57);
  c.stroke();
}
const poster = (at: number, tone: string, accent: string): Entry['draw'] =>
  function drawPoster(c, w, h, roll) {
    const words = SIGNS.posters[at];
    paper(c, w, h, roll, tone);
    centred(c);
    c.fillStyle = accent;
    c.fillRect(0, h * 0.06, w, h * 0.2);
    c.fillStyle = '#e9e4d2';
    text(c, words.head, w / 2, h * 0.165, h * 0.115, BOLD, w * 0.88);
    c.strokeStyle = accent;
    c.lineWidth = 4;
    if (at === 0) {
      // someone walking, no one running
      c.beginPath();
      c.arc(w * 0.5, h * 0.38, h * 0.045, 0, 7);
      c.moveTo(w * 0.5, h * 0.43);
      c.lineTo(w * 0.49, h * 0.58);
      c.lineTo(w * 0.38, h * 0.7);
      c.moveTo(w * 0.49, h * 0.58);
      c.lineTo(w * 0.6, h * 0.7);
      c.moveTo(w * 0.36, h * 0.53);
      c.lineTo(w * 0.5, h * 0.46);
      c.lineTo(w * 0.64, h * 0.53);
      c.stroke();
    } else {
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        c.arc(w * (0.2 + i * 0.15), h * (0.42 + (i % 2) * 0.08), h * roll(0.03, 0.07), 0, 7);
        c.stroke();
      }
    }
    c.fillStyle = INK;
    words.lines.forEach((line, i) => text(c, line, w / 2, h * (0.76 + i * 0.09), h * 0.06, FONT, w * 0.86));
  };
const sheetOf =
  (words: { head: string; lines: readonly string[] }, tone: string, head: string): Entry['draw'] =>
  (c, w, h, roll) => {
    paper(c, w, h, roll, tone);
    centred(c);
    c.fillStyle = head;
    text(c, words.head, w / 2, h * 0.17, h * 0.13, BOLD, w * 0.86);
    c.fillRect(w * 0.08, h * 0.27, w * 0.84, 3);
    c.fillStyle = INK;
    words.lines.forEach((line, i) => text(c, line, w / 2, h * (0.4 + i * 0.14), h * 0.075, FONT, w * 0.86));
  };
const note = (seed: number): Entry['draw'] =>
  function drawNote(c, w, h, roll) {
    paper(c, w, h, roll, seed % 2 ? '#e2dfd0' : '#d8d3bd');
    c.strokeStyle = 'rgba(60,80,120,.35)';
    c.lineWidth = 1;
    for (let x = w - 16; x > 12; x -= 13) {
      c.beginPath();
      c.moveTo(x, 12);
      c.lineTo(x, h - 12);
      c.stroke();
      // lines of handwriting too small to read
      c.strokeStyle = 'rgba(30,30,40,.8)';
      for (let y = 16; y < h * roll(0.4, 0.95); y += roll(6, 10)) {
        c.beginPath();
        c.moveTo(x - 10 + roll(0, 3), y);
        c.lineTo(x - 4 + roll(-2, 2), y + roll(-3, 4));
        c.lineTo(x - 7 + roll(-2, 2), y + roll(2, 7));
        c.stroke();
      }
      c.strokeStyle = 'rgba(60,80,120,.35)';
    }
  };

function entries(): Entry[] {
  const list: Entry[] = [];
  const add = (name: string, w: number, h: number, draw: Entry['draw']): void => {
    list.push({ name, w, h, draw });
  };
  add('board-farewell', 1000, 330, (c, w, h, roll) =>
    board(c, w, h, roll, ink => {
      centred(ink);
      const [head, ...rest] = SIGNS.board.farewell;
      text(ink, head, w * 0.42, h * 0.3, 74, BOLD);
      rest.forEach((line, i) => {
        ink.save();
        ink.translate(w * (0.14 + i * 0.2), h * (0.62 + (i % 2) * 0.16));
        ink.rotate(roll(-0.16, 0.16));
        ink.fillStyle = ['#e4e6dc', '#e3cf9a', '#c9dbe6', '#e4e6dc'][i];
        text(ink, line, 0, 0, 27);
        ink.restore();
      });
      for (let i = 0; i < 8; i++) {
        // flowers around the words
        const [x, y] = [w * roll(0.03, 0.85), h * (i % 2 ? 0.92 : 0.09)];
        for (let k = 0; k < 5; k++) {
          ink.beginPath();
          ink.arc(x + Math.cos(k * 1.257) * 10, y + Math.sin(k * 1.257) * 10, 6, 0, 7);
          ink.stroke();
        }
      }
      dateLine(ink, w, h);
    }),
  );
  add('board-lesson', 1000, 330, (c, w, h, roll) =>
    board(c, w, h, roll, ink => {
      ink.textBaseline = 'middle';
      SIGNS.board.lesson.forEach((line, i) => text(ink, line, 40, 50 + i * 66, i ? 34 : 26));
      ink.lineWidth = 3;
      for (const x of [600, 740]) {
        ink.beginPath();
        ink.moveTo(x, 80);
        ink.lineTo(x, 130);
        ink.lineTo(x - 44, 240);
        ink.lineTo(x + 84, 240);
        ink.lineTo(x + 40, 130);
        ink.lineTo(x + 40, 80);
        ink.moveTo(x - 24, 196);
        ink.lineTo(x + 64, 196);
        ink.stroke();
      }
      dateLine(ink, w, h);
    }),
  );
  add('board-plain', 1000, 330, (c, w, h, roll) =>
    board(c, w, h, roll, ink => {
      dateLine(ink, w, h);
      ink.globalAlpha = 0.16;
      ink.textBaseline = 'middle';
      text(ink, SIGNS.board.lesson[0], 60, 70, 30);
      ink.globalAlpha = 0.75;
      ink.save();
      ink.translate(w * 0.42, h * 0.58);
      ink.rotate(-0.05);
      centred(ink);
      text(ink, SIGNS.board.warning, 0, 0, 58);
      ink.restore();
    }),
  );
  add('board-music', 1000, 330, (c, w, h, roll) =>
    board(c, w, h, roll, ink => {
      ink.lineWidth = 2;
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 5; i++) {
          ink.beginPath();
          ink.moveTo(30, 30 + row * 100 + i * 14);
          ink.lineTo(w * 0.62, 30 + row * 100 + i * 14);
          ink.stroke();
        }
      for (let i = 0; i < 13; i++) {
        const [x, y] = [90 + i * 40, 30 + 7 * Math.floor(roll(0, 9))];
        ink.beginPath();
        ink.ellipse(x, y, 8, 6, -0.4, 0, 7);
        ink.fill();
        ink.fillRect(x + 6, y - 40, 2, 40);
      }
      ink.textBaseline = 'middle';
      SIGNS.board.music.forEach((line, i) => text(ink, line, w * 0.66, 70 + i * 74, 32, FONT, 210));
      dateLine(ink, w, h);
    }),
  );
  SIGNS.calligraphy.forEach((words, i) =>
    add(`brush${i}`, 150, 210, (c, w, h, roll) => {
      paper(c, w, h, roll, '#e6e2d4');
      centred(c);
      c.fillStyle = '#131316';
      c.strokeStyle = '#131316';
      c.lineWidth = 5;
      c.lineJoin = 'round';
      [...words].forEach((letter, k) => {
        c.font = `900 ${78}px ${FONT}`;
        c.fillText(letter, w * 0.55 + roll(-3, 3), h * (0.27 + k * 0.4));
        c.strokeText(letter, w * 0.55, h * (0.27 + k * 0.4));
      });
      upright(c, SIGNS.names[i], 16, h * 0.52, 13);
      if (i === 1) {
        c.strokeStyle = '#a8483c';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(w * 0.55, h * 0.5, 62, 0.3, 6.1);
        c.stroke();
      }
    }),
  );
  add('timetable', 260, 190, (c, w, h, roll) => {
    paper(c, w, h, roll, '#dfe0d2');
    centred(c);
    c.fillStyle = INK;
    text(c, SIGNS.timetable.title, w / 2, 18, 20, BOLD);
    c.strokeStyle = 'rgba(30,40,60,.7)';
    const [x0, y0, cw, ch] = [24, 34, (w - 34) / 5, (h - 44) / 7];
    SIGNS.timetable.days.forEach((day, i) => {
      text(c, day, x0 + cw * (i + 0.5), y0 + ch * 0.55, 15, BOLD);
      for (let k = 1; k < 7; k++)
        text(c, SIGNS.timetable.lessons[Math.floor(roll(0, 10))], x0 + cw * (i + 0.5), y0 + ch * (k + 0.55), 14);
    });
    for (let i = 0; i <= 5; i++) c.strokeRect(x0 + cw * Math.min(i, 4), y0, cw, ch * 7);
    for (let k = 0; k <= 7; k++) c.strokeRect(x0, y0 + ch * Math.min(k, 6), cw * 5, ch);
  });
  add('poster0', 190, 268, poster(0, '#d8d6c4', '#3f5a72'));
  add('poster1', 190, 268, poster(1, '#dcd9c6', '#56705a'));
  add('poster2', 190, 268, poster(2, '#dfd6bc', '#6b4f38'));
  add('poster3', 190, 268, poster(3, '#d5d2c6', '#4b4a63'));
  add('poster4', 190, 268, poster(4, '#e0dccb', '#33383e'));
  add('closed', 300, 210, sheetOf(SIGNS.closed, '#e4e2d6', '#26262a'));
  add('work', 220, 290, sheetOf(SIGNS.work, '#e2e2da', '#2f4d6e'));
  add('patrol', 160, 220, sheetOf(SIGNS.patrol, '#dcd6bf', INK));
  add('elements', 420, 230, (c, w, h, roll) => {
    paper(c, w, h, roll, '#d9d9c9');
    centred(c);
    c.fillStyle = INK;
    text(c, SIGNS.elementsHead, w / 2, 20, 22, BOLD);
    const tints = ['#b7c6cf', '#cfc7a8', '#b9c9b0', '#cdb8ae'];
    for (let row = 0; row < 7; row++)
      for (let i = 0; i < 18; i++) {
        if (row < 3 && i > 1 && i < 12) continue;
        if (row === 0 && i > 0 && i < 17) continue;
        c.fillStyle = tints[(i + row) % 4];
        c.fillRect(12 + i * 22, 40 + row * 25, 21, 24);
        c.fillStyle = INK;
        text(c, SIGNS.elements[(row * 18 + i) % SIGNS.elements.length], 22 + i * 22, 53 + row * 25, 12);
      }
  });
  for (let i = 0; i < 4; i++) add(`portrait${i}`, 150, 200, portrait);
  add('clock', 160, 160, (c, w, h) => {
    c.fillStyle = '#d9d7ca';
    c.beginPath();
    c.arc(w / 2, h / 2, w / 2 - 1, 0, 7);
    c.fill();
    centred(c);
    c.fillStyle = INK;
    for (let i = 1; i <= 12; i++) {
      const turn = (i / 12) * Math.PI * 2;
      text(c, String(i), w / 2 + Math.sin(turn) * 58, h / 2 - Math.cos(turn) * 58, 20, BOLD);
    }
    c.lineCap = 'round';
    for (const [turn, long, wide] of [
      [2.02, 34, 7],
      [4.45, 52, 5],
    ]) {
      c.lineWidth = wide;
      c.beginPath();
      c.moveTo(w / 2, h / 2);
      c.lineTo(w / 2 + Math.sin(turn) * long, h / 2 - Math.cos(turn) * long);
      c.stroke();
    }
  });
  add('song', 420, 280, (c, w, h, roll) => {
    paper(c, w, h, roll, '#d8ccac');
    centred(c);
    c.fillStyle = '#1c1a18';
    upright(c, SIGNS.song.head, w - 44, 60, 38);
    SIGNS.song.lines.forEach((line, i) => upright(c, line.replaceAll(' ', ''), w - 112 - i * 62, 34, 21, FONT, 1));
  });
  add('name', 90, 420, (c, w, h) => {
    c.fillStyle = '#5d4a34';
    c.fillRect(0, 0, w, h);
    centred(c);
    c.fillStyle = '#14110d';
    upright(c, SIGNS.school, w / 2, 40, 46);
  });
  for (const [id, words] of Object.entries(SIGNS.plates))
    add(`plate-${id}`, 190, 62, (c, w, h) => {
      c.fillStyle = '#d9d8cb';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(40,40,40,.35)';
      c.lineWidth = 3;
      c.strokeRect(2, 2, w - 4, h - 4);
      centred(c);
      c.fillStyle = '#1f2226';
      text(c, words, w / 2, h / 2 + 2, 36, BOLD, w * 0.88);
    });
  add('hydrant', 130, 60, (c, w, h) => {
    c.fillStyle = '#c6c3b6';
    c.fillRect(0, 0, w, h);
    centred(c);
    c.fillStyle = '#33302c';
    text(c, SIGNS.hydrant, w / 2, h / 2, 32, BOLD);
  });
  add('extinguisher', 60, 160, (c, w, h) => {
    c.fillStyle = '#c9c6b8';
    c.fillRect(0, 0, w, h);
    centred(c);
    c.fillStyle = '#33302c';
    upright(c, SIGNS.extinguisher, w / 2, 32, 42, BOLD);
  });
  // two rows of the backs of books
  for (let row = 0; row < 3; row++)
    add(`books${row}`, 640, 110, (c, w, h, roll) => {
      c.fillStyle = '#0c0b0a';
      c.fillRect(0, 0, w, h);
      const tones = [
        css(PAINT.bookRed),
        css(PAINT.bookBlue),
        css(PAINT.bookGreen),
        css(PAINT.bookBrown),
        '#7c786a',
        '#2c2a2e',
        '#8a7f66',
        '#4c3a52',
        '#a59c82',
      ];
      for (let x = 0; x < w;) {
        const [bw, bh] = [roll(8, 24), h * roll(0.7, 0.97)];
        if (roll() > 0.93) {
          x += roll(10, 40);
          continue;
        }
        c.fillStyle = tones[Math.floor(roll(0, tones.length))];
        c.fillRect(x, h - bh, bw - 1, bh);
        c.fillStyle = 'rgba(255,255,255,.12)';
        c.fillRect(x + 1, h - bh, 2, bh);
        c.fillStyle = 'rgba(226,216,180,.75)';
        c.fillRect(x + bw * 0.3, h - bh + 9, bw * 0.4, bh * roll(0.2, 0.5));
        c.fillRect(x + 1, h - 22, bw - 3, 9);
        x += bw;
      }
    });
  for (let i = 0; i < 4; i++) add(`note${i}`, 150, 200, note(i));
  // ---- marks without a ground
  add('ears', 320, 320, (c, w, h, roll) => {
    // the same ear, over and over, by a hand that could not stop
    c.lineCap = 'round';
    for (let i = 0; i < 11; i++) {
      const s = roll(0.5, 1.25) * (i ? 0.62 : 1.5);
      const [x, y] = i ? [roll(50, w - 50), roll(50, h - 50)] : [w * 0.5, h * 0.5];
      c.strokeStyle = `rgba(226,226,216,${roll(0.65, 0.95)})`;
      c.lineWidth = roll(2, 4);
      c.save();
      c.translate(x, y);
      c.rotate(roll(-0.35, 0.35));
      c.scale(s * (roll() > 0.5 ? 1 : -1), s);
      for (let k = 0; k < 2; k++) {
        const j = roll(-2, 2);
        c.beginPath();
        c.moveTo(-12 + j, 26);
        c.bezierCurveTo(-34, 6, -26, -42, 4 + j, -42);
        c.bezierCurveTo(34, -40, 32, -6, 14, 8 + j);
        c.bezierCurveTo(6, 18, 12, 36, -4, 38);
        c.bezierCurveTo(-12, 38, -14, 32, -12, 26);
        c.moveTo(-6, 6);
        c.bezierCurveTo(-18, -8, -10, -28, 4, -27);
        c.bezierCurveTo(20, -25, 18, -6, 4, 0);
        c.stroke();
      }
      c.restore();
    }
    chalkDust(c, w, h, roll, 0.06);
  });
  for (const foot of ['left', 'right'])
    add(`foot-${foot}`, 60, 130, (c, w, h, roll) => {
      const s = foot === 'left' ? 1 : -1;
      c.translate(w / 2, 0);
      c.scale(s, 1);
      c.fillStyle = 'rgba(10,10,14,.92)';
      c.beginPath();
      c.ellipse(0, h * 0.34, 16, 22, 0.08, 0, 7);
      c.ellipse(4, h * 0.6, 9, 26, 0.05, 0, 7);
      c.ellipse(3, h * 0.82, 12, 15, 0, 0, 7);
      c.fill();
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        c.ellipse(-13 + i * 7, h * (0.13 + Math.abs(i - 1) * 0.018), 5.5 - i * 0.6, 7 - i * 0.7, 0, 0, 7);
        c.fill();
      }
      chalkDust(c, w, h, roll, 0.05);
    });
  add('scorch', 220, 220, (c, w, h, roll) => {
    for (let i = 0; i < 130; i++) {
      const [turn, far] = [roll(0, 6.3), roll(0, 1) ** 1.6 * w * 0.4];
      const [x, y, r] = [w / 2 + Math.cos(turn) * far, h / 2 + Math.sin(turn) * far, roll(10, 34)];
      const spot = c.createRadialGradient(x, y, 0, x, y, r);
      spot.addColorStop(0, `rgba(8,7,8,${0.34 * (1 - far / (w * 0.5))})`);
      spot.addColorStop(1, 'rgba(8,7,8,0)');
      c.fillStyle = spot;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  add('talisman', 64, 190, (c, w, h, roll) => {
    paper(c, w, h, roll, '#ece8da');
    centred(c);
    c.strokeStyle = '#a3241c';
    c.fillStyle = '#a3241c';
    c.lineWidth = 3;
    c.strokeRect(5, 5, w - 10, h - 10);
    c.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(w / 2, 34 + i * 30, 10 + (i % 2) * 5, 0.4, 5.6);
      c.stroke();
    }
    upright(c, SIGNS.shrine, w / 2, h - 56, 26);
  });
  return list;
}

let made: Prints | null = null; // the sheet is drawn once
export function createPrints(size: number, sharp: number): Prints {
  if (made) return made;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('no 2d canvas');
  const cells = new Map<string, Cell>();
  const GAP = 4;
  let [x, y, row] = [GAP, GAP, 0];
  // the tallest first, row by row
  const list = entries()
    .map((entry, i) => ({ ...entry, i }))
    .sort((a, b) => b.h - a.h);
  for (const { name, w, h, draw, i } of list) {
    if (x + w + GAP > SIZE) {
      y += row + GAP;
      x = GAP;
      row = 0;
    }
    if (y + h + GAP > SIZE) throw new Error(`the sheet of prints is full at ${name}`);
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.translate(x, y);
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    draw(c, w, h, dice(i + 3));
    c.restore();
    cells.set(name, { u0: x / SIZE, u1: (x + w) / SIZE, v0: 1 - (y + h) / SIZE, v1: 1 - y / SIZE, ratio: w / h });
    x += w + GAP;
    row = Math.max(row, h);
  }
  let source = canvas;
  if (size < SIZE) {
    source = document.createElement('canvas');
    source.width = size;
    source.height = size;
    source.getContext('2d')?.drawImage(canvas, 0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(source);
  texture.encoding = THREE.sRGBEncoding;
  texture.anisotropy = sharp;
  made = {
    texture,
    cell(name) {
      const found = cells.get(name);
      if (!found) throw new Error(`no print called ${name}`);
      return found;
    },
  };
  return made;
}

// Prints put up on walls and laid on desks, merged like everything else.
export class Sheets {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly uv: number[] = [];
  private readonly rooms: number[] = [];
  private readonly prints: Prints;
  room = 0;

  constructor(prints: Prints) {
    this.prints = prints;
  }
  // `place` puts a print that looks to -z and stands around its middle; `lift` is how far its foot hangs off the wall
  put(
    name: string,
    place: THREE.Matrix4,
    w: number,
    h?: number,
    o: { lift?: number; tone?: number; part?: [number, number] } = {},
  ): this {
    const cell = this.prints.cell(name);
    const high = h ?? w / cell.ratio;
    const [from, to] = o.part ?? [0, 1];
    const lift = o.lift ?? 0;
    const n = new THREE.Vector3(0, 0, -1).transformDirection(place);
    const p = new THREE.Vector3();
    const parts = lift ? 3 : 1;
    const put = (u: number, v: number): void => {
      const curl = lift * (1 - v) ** 2;
      p.set((0.5 - u) * w, (v - 0.5) * high, -curl).applyMatrix4(place);
      this.position.push(p.x, p.y, p.z);
      this.normal.push(n.x, n.y, n.z);
      const k = (o.tone ?? 1) * (1 - curl * 2);
      this.color.push(k, k, k);
      this.uv.push(cell.u0 + (cell.u1 - cell.u0) * (from + (to - from) * u), cell.v0 + (cell.v1 - cell.v0) * v);
      this.rooms.push(this.room);
    };
    for (let j = 0; j < parts; j++) {
      const [a, b] = [j / parts, (j + 1) / parts];
      for (const [u, v] of [
        [0, a],
        [1, a],
        [1, b],
        [0, a],
        [1, b],
        [0, b],
      ])
        put(u, v);
    }
    return this;
  }
  // on a wall or a floor, by its middle; yaw as everywhere, a quarter turn of pitch lies on its back
  hang(
    name: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    w: number,
    o: { pitch?: number; roll?: number; lift?: number; tone?: number; h?: number; part?: [number, number] } = {},
  ): this {
    const place = new THREE.Matrix4()
      .makeRotationFromEuler(new THREE.Euler(o.pitch ?? 0, yaw, o.roll ?? 0, 'YXZ'))
      .setPosition(x, y, z);
    return this.put(name, place, w, o.h, o);
  }
  get empty(): boolean {
    return !this.position.length;
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aRoom', new THREE.Float32BufferAttribute(this.rooms, 1));
    return g;
  }
}
