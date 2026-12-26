// Owns the scene and its parts: calls them in order every frame, and hands every event of the rules to all of them.
import { clamp, wrapAngle } from '@engine/core/index.ts';
import * as THREE from 'three';
import type { School } from '../data/school/types.ts';
import type { Game, GameEvent } from '../logic/types.ts';
import { createSound } from '../sound/index.ts';
import { createRig } from './camera.ts';
import type { Part } from './contract.ts';
import type { Ctx, Mode } from './ctx.ts';
import { createCues } from './cues.ts';
import { createFed } from './fed.ts';
import { createFx } from './fx.ts';
import { createHaunt } from './haunt/haunt.ts';
import { createHeroine } from './heroine/index.ts';
import { createHud, type Hud, type HudHooks } from './hud/hud.ts';
import { createSchoolView } from './school/schoolView.ts';
import { createStage } from './stage.ts';
import { createWard } from './ward.ts';

const DREAD_NEAR = 3; // m: the picture is torn the most
const DREAD_FAR = 15; // m: and not at all
const DREAD_SEEN = ['roam', 'hunt', 'strike', 'reel'];
const DREAD_SIGN = 0.3;
const DREAD_RAGE = 0.12; // the school itself, at the highest taint
const HURT_FADE = 1.6; // 1/s
const HURT_LOW = 35; // hp: below this the edges stay red
const BLINK_SEC = 0.35;

// The title: she stands inside the gate with the school behind her, to the right of the words
const TITLE = { side: -0.88, up: 1.24, ahead: 2.5, turn: 0.42, fov: 40, sway: 0.03 };
const TITLE_LIGHT = 0xcfdcf2;

export interface View {
  ctx: Ctx;
  stage: ReturnType<typeof createStage>;
  sound: ReturnType<typeof createSound>;
  hud: Hud;
  emit: (e: GameEvent) => void;
  begin: (g: Game, mode: Mode) => void;
  draw: (dt: number) => void;
}
export async function createView(
  canvas: HTMLCanvasElement,
  school: School,
  first: Game,
  hooks: Omit<HudHooks, 'spoke' | 'denied'>,
): Promise<View> {
  const stage = createStage(canvas);
  const { camera, feel, scene } = stage;
  const heroine = await createHeroine();
  scene.add(heroine.root);
  stage.holdTorch(heroine.torch);
  const sound = createSound();
  const parts: Part[] = [
    createSchoolView(stage, school),
    heroine,
    createHaunt(scene),
    createFx(stage),
    createWard(scene),
    createCues(scene),
    createFed(scene),
    sound,
  ];
  const rig = createRig(camera);
  const ctx: Ctx = { g: first, mode: 'title', look: { yaw: 0, pitch: 0 }, book: false, calm: false };
  const hud = createHud(ctx, camera, {
    ...hooks,
    spoke: () => sound.screen('radio'),
    denied: () => sound.screen('deny'),
  });
  const lamp = titleLamp();
  stage.prepare();
  let hurt = 0;
  let dread = 0;
  let blink = 0;
  let t = 0;

  function titleLamp(): THREE.SpotLight {
    const light = new THREE.SpotLight(TITLE_LIGHT, 0.8, 9, 0.5, 0.9);
    scene.add(light, light.target);
    return light;
  }
  function pose(g: Game): void {
    const { start } = g.school;
    g.p.yaw = start.yaw + Math.PI + TITLE.turn; // she faces the gate, a little past the viewer
    g.p.torch = false;
  }
  function placeTitle(g: Game): void {
    const { p, school: s } = g;
    const { yaw } = s.start;
    // the viewer stands between her and the gate and looks at the school
    const back = { x: Math.sin(yaw), z: Math.cos(yaw) };
    const right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    const sway = Math.sin(t * 0.25) * TITLE.sway;
    camera.position.set(
      p.x + back.x * TITLE.ahead + right.x * (TITLE.side + sway),
      p.y + TITLE.up,
      p.z + back.z * TITLE.ahead + right.z * (TITLE.side + sway),
    );
    camera.rotation.order = 'YXZ';
    camera.rotation.set(0.02, yaw, 0);
    if (camera.fov !== TITLE.fov) {
      camera.fov = TITLE.fov;
      camera.updateProjectionMatrix();
    }
    lamp.position.set(p.x + back.x * 2.4 + right.x * 1.9, p.y + 2.7, p.z + back.z * 2.4 + right.z * 1.9);
    lamp.target.position.set(p.x, p.y + 1.2, p.z);
  }
  function dreadOf(g: Game): number {
    const a = g.anomaly;
    const base = g.taint >= 65 ? DREAD_RAGE : 0;
    if (a.state === 'sign') return Math.max(base, DREAD_SIGN);
    if (!DREAD_SEEN.includes(a.state)) return base;
    const d = Math.hypot(a.x - g.p.x, (a.y - g.p.y) * 2, a.z - g.p.z);
    return Math.max(base, clamp((DREAD_FAR - d) / (DREAD_FAR - DREAD_NEAR), 0, 1));
  }
  function fade(g: Game, dt: number): void {
    hurt *= Math.exp(-HURT_FADE * dt);
    dread += (dreadOf(g) - dread) * (1 - Math.exp(-3 * dt));
    blink = Math.max(0, blink - dt);
    const low = g.stage === 'dead' ? 1 : clamp((HURT_LOW - g.p.hp) / HURT_LOW, 0, 1) * (0.45 + 0.1 * Math.sin(t * 5));
    feel.hurt = Math.max(hurt, low);
    feel.dread = dread;
    // the lids fall fast and rise slower
    const k = blink / BLINK_SEC;
    feel.blink = k > 0.75 ? (1 - k) * 4 : Math.min(1, k / 0.45);
  }
  return {
    ctx,
    stage,
    sound,
    hud,
    emit(e) {
      const { g } = ctx;
      for (const part of parts) part.on(e, g);
      rig.on(e);
      hud.on(e, g);
      if (e.type === 'hurt') {
        hurt = Math.min(1, hurt + 0.35 + e.damage / 60);
        hud.hurtFrom(wrapAngle(Math.atan2(-(e.from.x - g.p.x), -(e.from.z - g.p.z)) - ctx.look.yaw));
      }
      if (e.type === 'blink') blink = BLINK_SEC;
    },
    begin(g, mode) {
      ctx.g = g;
      ctx.mode = mode;
      ctx.book = false;
      ctx.calm = false;
      ctx.look.yaw = g.school.start.yaw;
      ctx.look.pitch = 0;
      hurt = 0;
      dread = 0;
      blink = 0;
      rig.snap();
      hud.reset();
    },
    draw(dt) {
      const { g, mode } = ctx;
      const still = mode === 'pause' || ctx.calm ? 0 : dt;
      t += still;
      const atTitle = mode === 'title' || mode === 'brief';
      if (atTitle) pose(g);
      for (const part of parts) part.update(g, still);
      stage.lightTorch(g.p.torch && !atTitle);
      lamp.visible = atTitle;
      if (atTitle) placeTitle(g);
      else rig.place(g, ctx.look, dread, still);
      heroine.root.visible = atTitle || !rig.tooNear();
      if (atTitle) Object.assign(feel, { hurt: 0, dread: 0, blink: 0 });
      else fade(g, still);
      hud.draw(mode === 'pause' ? 0 : dt);
      stage.render(still);
    },
  };
}
