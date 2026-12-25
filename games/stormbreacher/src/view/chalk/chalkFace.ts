// Chalk on the front of the shield: the names appear stroke by stroke. A sheet lies over each of its three panels; the
// chalk is drawn on it grain by grain, and only while someone writes.
import { createRng, type Rng } from '@engine/core/index.ts';
import * as THREE from 'three';
import { clamp, fbm, lerp, noise } from '../../logic/math.ts';
import { NOISE_GLSL } from '../geo.ts';
import { type Point, seedOf } from './hand.ts';
import { type ChalkName, placeNames } from './places.ts';

export interface ChalkFace {
  panel: (side: number) => THREE.Mesh; // -1 the wing on the viewer's left, 0 the middle plate, 1 the other wing
  // `sec` since the writing began; below 0 there is nothing
  write: (men: readonly string[], fallen: readonly string[], sec: number) => void;
}
const WRITE_SEC = 4.6; // for all the names together
const DRAWS_A_SEC = 24;
const DOTS = 250; // of a sheet in a metre
const [SHEET_LOW, SHEET_HIGH] = [0.5, 4.2]; // m above the shield's lower edge
const MIDDLE_WIDE = 2.1;
const WING_WIDE = 1.62;
const ABOVE_PLATE = 0.25; // m, over the thickest of the plates
const ABOVE_WING = 0.21;
const CHALK = '#f3efe4';

interface Sheet {
  mesh: THREE.Mesh;
  context: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  x0: number; // of its left edge on the shield (m)
}
// One short piece of a stroke, or a rub of the palm.
interface Mark {
  at: number; // 0..1 of the whole writing
  side: number;
  a: Point; // on the shield (m), y up
  b: Point;
  thick: number; // m
  press: number;
  rub: boolean;
}

// lit like the paint under it, and missing where that is chipped
function chalkMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 1, metalness: 0 });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOP;' + NOISE_GLSL)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float chip=smoothstep(.8,.9,n3(vOP*15.)*.72+n3(vOP*3.1+7.)*.36);
        diffuseColor.a*=(1.-chip*.85)*mix(.62,1.,smoothstep(.25,.5,f3(vOP*6.)));`,
      );
  };
  return mat;
}
// `hinge`: from the middle of the shield to a wing's hinge, where a wing's own x begins
function sheet(side: number, hinge: number): Sheet {
  const wide = side ? WING_WIDE : MIDDLE_WIDE;
  const tall = SHEET_HIGH - SHEET_LOW;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(wide * DOTS);
  canvas.height = Math.round(tall * DOTS);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2d canvas is not available');
  const texture = new THREE.CanvasTexture(canvas);
  texture.encoding = THREE.sRGBEncoding;
  texture.anisotropy = 4;
  const x = side * (wide / 2);
  const geometry = new THREE.PlaneGeometry(wide, tall);
  geometry.translate(x, (SHEET_LOW + SHEET_HIGH) / 2, side ? ABOVE_WING : ABOVE_PLATE);
  const mesh = new THREE.Mesh(geometry, chalkMaterial(texture));
  mesh.receiveShadow = true;
  mesh.visible = false;
  return { mesh, context, texture, x0: side * hinge + x - wide / 2 };
}

function marksOf(name: ChalkName): Mark[] {
  const { hand, ink, area } = name;
  const onShield = ([x, y]: Point): Point => [name.x + x, name.y - y];
  const lengths = ink.strokes.map(points => points.length - 1);
  const total = lengths.reduce((sum, n) => sum + n, 0);
  const marks: Mark[] = [];
  const add = (a: Point, b: Point, u: number, press: number, o: Partial<Mark> = {}): void => {
    marks.push({
      at: lerp(name.from, name.to, u),
      side: area.panel,
      a: onShield(a),
      b: onShield(b),
      thick: hand.thick,
      press,
      rub: false,
      ...o,
    });
  };
  if (hand.rubbed) rubbedOut(name, add);
  let done = 0;
  ink.strokes.forEach((points, i) => {
    for (let j = 1; j < points.length; j++) {
      const u = j / lengths[i];
      // it lands hard and leaves lightly
      const press = hand.press * (1.06 - 0.34 * u * u);
      add(points[j - 1], points[j], (0.08 + (done + j) / total) / 1.08, press);
    }
    done += lengths[i];
  });
  return marks;
}
// a first try, wiped away with the palm: what is left of it is a pale cloud under the name
function rubbedOut({ ink }: ChalkName, add: (a: Point, b: Point, u: number, press: number, o: Partial<Mark>) => void) {
  add([-ink.w * 0.5, ink.h * 0.14], [ink.w * 0.42, -ink.h * 0.1], 0, 0.012, { rub: true, thick: ink.h * 1.15 });
}

// Chalk stays on the high spots of the paint: the harder the hand, the more of them it reaches.
function draw({ context, x0 }: Sheet, mark: Mark, rng: Rng): void {
  const toDots = ([x, y]: Point): Point => [(x - x0) * DOTS, (SHEET_HIGH - y) * DOTS];
  const [ax, ay] = toDots(mark.a);
  const [bx, by] = toDots(mark.b);
  const long = Math.hypot(bx - ax, by - ay) || 1;
  const [nx, ny] = [-(by - ay) / long, (bx - ax) / long];
  const half = (mark.thick * DOTS) / 2;
  const grain = mark.rub ? 3 : 1.5;
  for (let along = 0; along < long; along += grain * 0.8) {
    for (let across = -half; across <= half; across += grain * 0.8) {
      const u = along / long;
      const x = lerp(ax, bx, u) + nx * across + rng.rand(-0.8, 0.8);
      const y = lerp(ay, by, u) + ny * across + rng.rand(-0.8, 0.8);
      const edge = Math.abs(across) / half;
      const high = noise(x / 2.3, y / 2.3) * 0.6 + fbm(x / 13, y / 13) * 0.4;
      const reach = mark.rub ? 0.62 * (1 - edge * edge) : mark.press * 0.62 + 0.27 - edge * edge * 0.24;
      if (high > reach) continue;
      context.globalAlpha = mark.rub ? mark.press : clamp((reach - high) * 3.4, 0.16, 0.92);
      context.fillRect(x - grain / 2, y - grain / 2, grain, grain);
    }
  }
  if (mark.rub) return;
  // the powder that fills the paint between the grains
  context.globalAlpha = 0.2 * mark.press;
  context.lineWidth = half * 2;
  context.beginPath();
  context.moveTo(ax, ay);
  context.lineTo(bx, by);
  context.stroke();
  // grains that fell off the line
  for (let i = 0; i < 3; i++) {
    context.globalAlpha = rng.rand(0.08, 0.35);
    context.fillRect(ax + rng.rand(-3, 3) * half, ay + rng.rand(-1.5, 6) * half, 1.3, 1.3);
  }
}

export function chalkFace(hinge: number): ChalkFace {
  const sheets = new Map([-1, 0, 1].map(side => [side, sheet(side, hinge)]));
  const sheetOf = (side: number): Sheet => sheets.get(side)!; // the three sides there are
  let written = '';
  let marks: Mark[] = [];
  let next = 0; // the first mark that is not drawn yet
  let drawnAt = 0; // s
  let rng = createRng(0);

  function wipe(): void {
    for (const { context, texture, mesh } of sheets.values()) {
      context.clearRect(0, 0, context.canvas.width, context.canvas.height);
      context.fillStyle = CHALK;
      context.strokeStyle = CHALK;
      texture.needsUpdate = true;
      mesh.visible = false;
    }
    marks = [];
    next = 0;
    drawnAt = -1;
  }
  function drawUpTo(k: number): void {
    const touched = new Set<Sheet>();
    for (; next < marks.length && marks[next].at <= k; next++) {
      const on = sheetOf(marks[next].side);
      draw(on, marks[next], rng);
      touched.add(on);
    }
    for (const { texture, mesh } of touched) {
      texture.needsUpdate = true;
      mesh.visible = true;
    }
  }
  return {
    panel: side => sheetOf(side).mesh,
    write(men, fallen, sec) {
      const all = sec < 0 ? '' : `${men.join()}|${fallen.join()}`;
      if (all !== written) {
        written = all;
        wipe();
        if (all) marks = placeNames(men, fallen).flatMap(marksOf);
        rng = createRng(seedOf(all));
      }
      if (next >= marks.length || sec - drawnAt < 1 / DRAWS_A_SEC) return;
      drawnAt = sec;
      drawUpTo(sec / WRITE_SEC);
    },
  };
}
