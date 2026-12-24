// The whole picture: builds the parts once, then draws the sortie it is given.
import { t } from '@engine/core/index.ts';
import { clamp } from '../logic/math.ts';
import { lookBetween } from '../logic/dice.ts';
import type { Emit, Game } from '../logic/types.ts';
import { createBigGuns } from './bigGuns.ts';
import { createCameraView } from './camera.ts';
import type { Ctx } from './ctx.ts';
import { createEvents } from './events.ts';
import { fadeFeel, newFeel } from './feel.ts';
import { createFoeView } from './foeView.ts';
import { makeFx } from './fx.ts';
import { createHud } from './hud/hud.ts';
import { createMaterials } from './materials.ts';
import { createMechView } from './mechView.ts';
import { createScenery } from './scenery.ts';
import { createSkyView } from './sky.ts';
import { makeAudio } from './sound.ts';
import { createSquadView, type SquadView } from './squadView.ts';
import { createStage } from './stage.ts';
import { makeWorld, U } from './world.ts';

const INTRO = { sec: 5.8, skipTo: 5.7, radio: 0.5, hit: 1.7 }; // the landing craft's approach (s)
const NIGHT_MUSIC = [1, 2, 2, 1, 3]; // how strong the music is in each part of the night

export interface View {
  ctx: Ctx;
  emit: Emit;
  load: () => Promise<void>; // the men's figures
  begin: (g: Game, fallen?: readonly string[]) => void; // `fallen`: those lost before this mission
  draw: (dt: number) => void;
  render: (dt: number) => void;
  skipIntro: () => void;
}
export function createView(canvas: HTMLCanvasElement, first: Game): View {
  const stage = createStage(canvas);
  const mats = createMaterials();
  const { steel, concrete, glow, rubble } = mats;
  const world = makeWorld(stage.scene, { steelMat: steel, conc: concrete, glow });
  const ctx: Ctx = {
    g: first,
    mode: 'title',
    t: 0,
    introT: 0,
    yaw: 0,
    pitch: 0,
    dawn: 0,
    fallen: [],
    dark: 0,
    stage,
    mats,
    world,
    fx: makeFx(stage.scene, rubble, 1),
    sound: makeAudio(),
    feel: newFeel(),
  };
  const hud = createHud();
  const sky = createSkyView();
  const mech = createMechView(ctx);
  const foes = createFoeView(ctx);
  const guns = createBigGuns(ctx);
  const scenery = createScenery(ctx);
  const camera = createCameraView(foes);
  const events = createEvents({ hud, foes, guns, scenery, camera });
  let squad: SquadView | null = null;

  function drawIntro(dt: number): void {
    const was = ctx.introT;
    ctx.introT += dt;
    const passed = (at: number): boolean => was < at && ctx.introT >= at;
    if (passed(INTRO.radio)) hud.messages.radio({ who: 'sergeant', key: 'intro', sec: 2.6, now: false });
    if (passed(INTRO.hit)) {
      for (let i = 0; i < 4; i++) {
        const [x, y, z] = [-17 + lookBetween(-3, 3), lookBetween(1, 4), 13 + lookBetween(-4, 4)];
        ctx.fx.boom(x, y, z, lookBetween(2, 3.2), { shake: 1.2, air: true, chunks: 14, metal: true });
      }
      ctx.sound.boom(3, 1, -0.6);
      ctx.feel.flash = 0.5;
      scenery.loseCraft();
      foes.wrecks.push({ x: -17, y: 0.5, z: 12, t: 0 });
    }
    if (ctx.introT > INTRO.sec) ctx.mode = 'play';
  }
  function musicLevel(): number {
    const { g, mode } = ctx;
    if (mode === 'title') return 0;
    if (g.mission === 'drill') return 1;
    if (g.phase === 'won' && g.gun.st === 'done') return 4;
    if (mode === 'intro') return 1;
    if (g.mission === 'church') return NIGHT_MUSIC[g.night.part] ?? 2;
    if (g.march) return g.march.cannons.some(o => o.st !== 'dead') || g.mech.press > 55 ? 3 : 2;
    if (g.gun.st === 'aim' || g.gun.st === 'catch' || g.gun.st === 'hold') return 1;
    return g.zone >= 2 || g.mech.press > 55 ? 3 : 2;
  }
  function drawSound(): void {
    const { sound, g } = ctx;
    sound.level = musicLevel();
    if (!sound.rainBed || !sound.hum) return;
    sound.rainBed.gain.gain.value = 0.035 * (1 - ctx.dawn);
    sound.hum.gain.gain.value = g.mech.guard * g.mech.press * 0.0022;
    sound.hum.filter.frequency.value = 80 + g.mech.press * 2.2;
  }
  return {
    ctx,
    emit: (type, data) => events.handle(type, data, ctx),
    async load() {
      squad = await createSquadView(ctx);
    },
    begin(g, fallen = []) {
      ctx.g = g;
      ctx.fallen = fallen;
      Object.assign(ctx, { mode: g.mission === 'beach' ? 'intro' : 'play', introT: 0, yaw: 0, pitch: -0.04, dawn: 0 });
      Object.assign(ctx.feel, newFeel());
      events.newSortie();
      hud.reset();
      guns.reset(ctx);
      scenery.reset(ctx);
      for (const w of world.walls) for (const p of w.parts) if (p.mesh) p.mesh.visible = true;
      camera.start(ctx);
      if (g.march) {
        hud.messages.big(t(`big.${g.march.id}`), t(`big.${g.march.id}Sub`));
        ctx.dawn = 0.1;
      }
    },
    draw(dt) {
      const { g, feel, fx } = ctx;
      ctx.t += dt;
      U.time.value = ctx.t;
      if (ctx.mode === 'intro') drawIntro(dt);
      drawSound();
      fadeFeel(feel, g.mech.press >= 100 && g.mech.guard > 0.5, dt);
      sky.draw(ctx, dt);
      mech.draw(ctx, dt);
      foes.draw(ctx, dt);
      guns.draw(ctx, dt);
      squad?.draw(ctx, dt);
      scenery.draw(ctx, dt);
      camera.draw(ctx, dt);
      fx.update(dt, ctx.t, stage.camera);
      hud.draw(ctx, dt);
      fx.flush();
    },
    render(dt) {
      const { g, feel } = ctx;
      const dying = g.mech.hp < 30 && ctx.mode === 'play' && g.phase === 'play';
      const hurt = feel.hurt * 0.5 + (dying ? 0.14 + 0.1 * Math.sin(ctx.t * 6) : 0);
      stage.render({ ...feel, hurt: clamp(hurt, 0, 1) }, ctx.t, dt);
    },
    skipIntro() {
      if (ctx.mode === 'intro' && ctx.introT > 1) ctx.introT = Math.max(ctx.introT, INTRO.skipTo);
    },
  };
}
