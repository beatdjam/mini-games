// The current mech (#view-mech): the prototype (data/mechProto.ts) on the M1 B beach, spun to look around. It never
// reads the game's state and never takes input. The buttons act out walking, boosting and firing for the body's motion,
// and the panels write the prototype's stance, colours and materials.
import { addSystem, el } from '@engine/core/index.ts';
import { camera, cullChunks, renderer, scene } from '@engine/render/index.ts';
import { PROTO_PALETTES } from '../../data/colors.ts';
import { lookOf } from '../../data/looks.ts';
import { M1B_HAND } from '../../data/maps/m1b-hand.ts';
import { meleeBlowSec } from '../../data/melee.ts';
import { PROTO_KIT_IDS, PROTO_KITS, PROTO_MATERIALS, PROTO_TUNE, type ProtoKitId } from '../../data/mechProto.ts';
import { MECH_TUNE, MOVE_TUNE } from '../../data/tune.ts';
import { moveTuneOf } from '../../logic/mechTune.ts';
import { applyLookTo } from '../../view/look.ts';
import { animateProtoMech, buildProtoMech, countProtoDraws, disposeProtoMech } from '../../view/mechProtoModel.ts';
import { protoTextureBytes } from '../../view/mechProtoSurfaces.ts';
import { addProtoStage, stageFlag, type ProtoStage } from '../../view/protoStage.ts';
import { PATTERN_IDS, PATTERN_LABELS, PATTERNS, type PatternId } from '../mech/patterns.ts';
import { createTunePanel, type TunePanel } from '../tunePanel.ts';
import { buildMapScene, MAP_FOG } from './mapView.ts';

declare global {
  interface Window {
    sbMechReport?: () => string;
  }
}

const BUTTON_TEXT = '#ffcf6a';
const BUTTON_BACK = 'rgba(10,17,25,.85)';
const BUTTON_ON_TEXT = '#10161d';
const BUTTON_ON_BACK = 'rgba(255,207,106,.85)';
const BUTTON =
  'pointer-events:auto;min-height:30px;padding:0 8px;border-radius:4px;font:inherit;font-size:12px;white-space:nowrap;' +
  `border:1px solid rgba(255,207,106,.55);background:${BUTTON_BACK};color:${BUTTON_TEXT}`;

// How far inside the map's front edge the mech stands (m); showMap's MECH_MARGIN is not exported.
const MECH_MARGIN = 4;

// The spin's speed (rad/s; 仮).
const SPIN_RATE = 0.6;

const KEY_PATTERN: Record<string, PatternId> = { '1': 'a', '2': 'e', '3': 'f', '4': 'b', '5': 'd' };

// The kits of #view-mech?kit: the player's prototype, the friendly paint, and the three views' variants. The labels stay
// in src/dev/, where screen text is allowed.
const KIT_LABELS: Record<ProtoKitId, string> = {
  player: '自機（白・黄）',
  ally: '味方（明るい黄・橙）',
  sniper: '狙撃',
  scout: '偵察',
  enemy: '敵（灰・赤）',
  enemyRifle: '敵・小銃',
  enemyGunner: '敵・ガンナー',
  enemyHeavy: '敵・重装',
  boss: 'ボス（黒・赤）',
};

// The motions the buttons act out; each stays on until pressed again.
const ACTS = ['walk', 'boost', 'fire'] as const;
type Act = (typeof ACTS)[number];
const ACT_LABELS: Record<Act, string> = { walk: '歩く', boost: 'ブースト', fire: '撃つ' };
const KEY_ACT: Record<string, Act> = { w: 'walk', b: 'boost', f: 'fire' };
const FIRE_INTERVAL = 0.125; // the time between the acted shots (s)

interface MechState {
  pattern: PatternId;
  spin: boolean;
  kit: ProtoKitId; // the parts and palette the prototype wears (?kit=player, sniper, scout, enemy)
  on: Record<Act, boolean>;
  fireT: number; // the time left to the next acted shot (s)
  punchT: number | null; // the seconds since the acted blow began; null between blows
}

function paintButton(node: HTMLButtonElement, on: boolean) {
  node.setAttribute('aria-pressed', String(on));
  node.style.background = on ? BUTTON_ON_BACK : BUTTON_BACK;
  node.style.color = on ? BUTTON_ON_TEXT : BUTTON_TEXT;
}

function button(parent: HTMLElement, label: string, onClick: () => void): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = label;
  node.style.cssText = BUTTON;
  node.addEventListener('click', onClick);
  parent.appendChild(node);
  return node;
}

function stateOf(params: URLSearchParams): MechState {
  const asked = params.get('pattern');
  const pattern = asked !== null && (PATTERN_IDS as readonly string[]).includes(asked) ? (asked as PatternId) : 'a';
  const askedKit = params.get('kit');
  const kit =
    askedKit !== null && (PROTO_KIT_IDS as readonly string[]).includes(askedKit) ? (askedKit as ProtoKitId) : 'player';
  return {
    pattern,
    spin: params.get('spin') !== '0',
    kit,
    on: { walk: false, boost: false, fire: false },
    fireT: 0,
    punchT: null,
  };
}

export function showMech(_hash: string) {
  el('#sbApp').hidden = true;

  const { built } = buildMapScene(M1B_HAND);
  // the sortie's own look (M1), so a pale palette is judged against the sand it will stand on; full resolution, to see
  // the parts' edges
  applyLookTo({ ...lookOf('m1'), pixel: 1 }, built.group);

  const x = (M1B_HAND.bounds.minX + M1B_HAND.bounds.maxX) / 2;
  const z = M1B_HAND.bounds.maxZ - MECH_MARGIN;
  const height = MECH_TUNE.height;
  const state = stateOf(new URLSearchParams(location.search));

  let protoMech = buildProtoMech(height, state.kit);
  protoMech.position.set(x, 0, z);
  scene.add(protoMech);
  // the stage's light and shadow come with the prototype; ?shadow=0 and ?env=0 start with that light off, for a picture
  // of what it adds
  let stage: ProtoStage = addProtoStage(protoMech, built.group, x, z);
  if (stageFlag('shadow') === '0') stage.setShadow(false);
  if (stageFlag('env') === '0') stage.setEnv(false);

  document.getElementById('sbMechBar')?.remove();
  document.getElementById('sbKitBar')?.remove();
  const bar = document.createElement('div');
  bar.id = 'sbMechBar';
  bar.style.cssText =
    'position:fixed;left:50%;top:0;transform:translateX(-50%);height:28px;z-index:8;' +
    'pointer-events:auto;display:flex;gap:4px';
  document.body.appendChild(bar);

  const patternButtons = new Map<PatternId, HTMLButtonElement>();
  for (const id of PATTERN_IDS)
    patternButtons.set(
      id,
      button(bar, `${id.toUpperCase()} ${PATTERN_LABELS[id]}`, () => setPattern(id)),
    );
  const spinButton = button(bar, '回転', () => {
    state.spin = !state.spin;
    paintButtons();
  });

  const actButtons = new Map<Act, HTMLButtonElement>();
  for (const act of ACTS)
    actButtons.set(
      act,
      button(bar, ACT_LABELS[act], () => toggleAct(act)),
    );
  // A blow is one swing, not a switch: the prototype's free arm and torso move through it on the mech's own clock.
  button(bar, '殴る', () => startPunch());

  // The prototype's switches: its shadow and surroundings' light can be turned off to see what each adds.
  const shadowButton = button(bar, '影', () => {
    stage.setShadow(!stage.shadowOn);
    paintButtons();
  });
  const envButton = button(bar, '環境の光', () => {
    stage.setEnv(!stage.envOn);
    paintButtons();
  });

  // The kit's switches: a named set of parts and colours (?kit=player, ally, sniper, scout, enemy). The row sits under
  // the main bar, so the pattern buttons keep their place.
  const kitButtons = new Map<ProtoKitId, HTMLButtonElement>();
  const kitBar = document.createElement('div');
  kitBar.id = 'sbKitBar';
  kitBar.style.cssText =
    'position:fixed;left:50%;top:30px;transform:translateX(-50%);height:28px;z-index:8;' +
    'pointer-events:auto;display:flex;gap:4px';
  document.body.appendChild(kitBar);
  for (const id of PROTO_KIT_IDS)
    kitButtons.set(
      id,
      button(kitBar, KIT_LABELS[id], () => setKit(id)),
    );

  // The prototype's numbers: the stance, the colours, the materials and the body's proportions. A stance change is read
  // every frame; the rest need the model (or its materials) remade, so they wait for the slider to be let go. A colour
  // row writes the whole 0xRRGGBB number the table holds. The colour table is the selected kit's row, so another kit
  // shows (and edits) its own palette.
  createProtoPanel();

  function createProtoPanel(): TunePanel {
    const palette = PROTO_PALETTES[PROTO_KITS[state.kit].palette];
    const panel = createTunePanel({
      id: 'sbProtoPanel',
      title: `試作の調整 #view-mech?kit=${state.kit}`,
      groups: [
        {
          name: 'PROTO_TUNE',
          table: PROTO_TUNE,
          ranges: {
            'pose.knee': { min: 0, max: 1.7, step: 0.01 },
            'pose.lean': { min: -0.6, max: 0, step: 0.01 },
            'pose.hip': { min: 0.32, max: 0.56, step: 0.005 },
            'pose.elbow': { min: 0, max: 1.2, step: 0.01 },
            'build.legLength': { min: 0.8, max: 1.25, step: 0.01 },
            'build.torsoWidth': { min: 0.8, max: 1.3, step: 0.01 },
            'build.limbGirth': { min: 0.8, max: 1.4, step: 0.01 },
            'light.env': { min: 0, max: 2.5, step: 0.05 },
          },
          labels: {
            'pose.knee': '膝の曲げ',
            'pose.lean': '前傾',
            'pose.hip': '腰の高さ',
            'pose.elbow': '肘の曲げ',
            'build.legLength': '脚の長さ',
            'build.torsoWidth': '胸と肩の幅',
            'build.limbGirth': '四肢の太さ',
            'light.env': '環境の光',
          },
        },
        {
          name: 'PROTO_MATERIALS',
          table: PROTO_MATERIALS,
          ranges: {
            'armor.metalness': { min: 0, max: 1, step: 0.01 },
            'armor.roughness': { min: 0, max: 1, step: 0.01 },
            'armor.envMapIntensity': { min: 0, max: 2.5, step: 0.05 },
            'frame.metalness': { min: 0, max: 1, step: 0.01 },
            'frame.roughness': { min: 0, max: 1, step: 0.01 },
            'frame.envMapIntensity': { min: 0, max: 2.5, step: 0.05 },
            'accent.metalness': { min: 0, max: 1, step: 0.01 },
            'accent.roughness': { min: 0, max: 1, step: 0.01 },
            'accent.envMapIntensity': { min: 0, max: 2.5, step: 0.05 },
            'glow.metalness': { min: 0, max: 1, step: 0.01 },
            'glow.roughness': { min: 0, max: 1, step: 0.01 },
            'glow.envMapIntensity': { min: 0, max: 2.5, step: 0.05 },
            'glow.emissive': { min: 0, max: 3, step: 0.05 },
          },
          labels: {
            'armor.metalness': '装甲の金属度',
            'armor.roughness': '装甲の粗さ',
            'armor.envMapIntensity': '装甲の環境の光',
            'frame.metalness': '骨格の金属度',
            'frame.roughness': '骨格の粗さ',
            'frame.envMapIntensity': '骨格の環境の光',
            'accent.metalness': '差し色の金属度',
            'accent.roughness': '差し色の粗さ',
            'accent.envMapIntensity': '差し色の環境の光',
            'glow.metalness': '発光の金属度',
            'glow.roughness': '発光の粗さ',
            'glow.envMapIntensity': '発光の環境の光',
            'glow.emissive': '発光の明るさ',
          },
        },
        {
          name: `PROTO_PALETTES.${PROTO_KITS[state.kit].palette}`,
          table: palette,
          ranges: {},
          colors: { armor: '装甲', frame: '関節', accent: '差し色', glow: '発光', mark: '味方の印' },
        },
      ],
      onCommit: (group, key) => {
        // the stance is read every frame; the rest remakes the model
        if (group === 'PROTO_TUNE' && key.startsWith('pose.')) return;
        rebuildProto();
      },
    });
    panel.element.style.left = '8px';
    panel.element.style.right = 'auto';
    return panel;
  }

  function toggleAct(act: Act) {
    state.on[act] = !state.on[act];
    paintButtons();
  }

  function startPunch() {
    state.punchT = 0;
  }

  function paintButtons() {
    for (const [id, node] of patternButtons) paintButton(node, id === state.pattern);
    for (const [act, node] of actButtons) paintButton(node, state.on[act]);
    for (const [id, node] of kitButtons) paintButton(node, id === state.kit);
    paintButton(spinButton, state.spin);
    paintButton(shadowButton, stage.shadowOn);
    paintButton(envButton, stage.envOn);
  }

  // Remakes the prototype after a colour, material or proportion change: the pictures, the materials and the shapes are
  // made once when the mech is built, so the model and its light are rebuilt where it stands.
  function rebuildProto() {
    const shadow = stage.shadowOn;
    const env = stage.envOn;
    const position = protoMech.position.clone();
    const yaw = protoMech.rotation.y;
    const visible = protoMech.visible;
    scene.remove(protoMech);
    disposeProtoMech(protoMech);
    stage.dispose();
    const next = buildProtoMech(height, state.kit);
    next.position.copy(position);
    next.rotation.y = yaw;
    next.visible = visible;
    scene.add(next);
    protoMech = next;
    // the stage is remade with the model, where the mech stands
    const rebuilt = addProtoStage(protoMech, built.group, x, z);
    rebuilt.setShadow(shadow);
    rebuilt.setEnv(env);
    stage = rebuilt;
    paintButtons();
  }

  function setPattern(next: PatternId) {
    if (next === state.pattern) {
      paintButtons();
      return;
    }
    state.pattern = next;
    paintButtons();
    const query = new URLSearchParams(location.search);
    query.set('pattern', next);
    history.replaceState(null, '', `${location.pathname}?${query.toString()}${location.hash}`);
  }

  // Switches the prototype's kit: the model, the palette shown in the panel and ?kit all follow. The old panel is
  // replaced, so its colour rows point at the new kit's palette.
  function setKit(next: ProtoKitId) {
    if (next === state.kit) {
      paintButtons();
      return;
    }
    state.kit = next;
    rebuildProto();
    createProtoPanel();
    paintButtons();
    const query = new URLSearchParams(location.search);
    query.set('kit', next);
    history.replaceState(null, '', `${location.pathname}?${query.toString()}${location.hash}`);
  }

  window.sbMechReport = () => {
    return JSON.stringify({
      pattern: state.pattern,
      kit: state.kit,
      spin: state.spin,
      acts: state.on,
      proto: { ...countProtoDraws(protoMech), textureBytes: protoTextureBytes() },
      light: { shadow: stage.shadowOn, env: stage.envOn },
      frame: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles },
    });
  };

  // Acts the motions out: the speeds are the pattern's own legs' (moveTuneOf).
  const actMotion = (dt: number) => {
    const tune = moveTuneOf(PATTERNS[state.pattern].build, MOVE_TUNE);
    let fired = false;
    state.fireT = Math.max(0, state.fireT - dt);
    if (state.on.fire && state.fireT === 0) {
      fired = true;
      state.fireT = FIRE_INTERVAL;
    }
    const speed = state.on.boost ? tune.boost : state.on.walk ? tune.walk : 0;
    if (state.punchT !== null) {
      state.punchT += dt;
      if (state.punchT >= meleeBlowSec()) state.punchT = null;
    }
    const input = { speed, grounded: true, boosting: state.on.boost, landSpeed: null, fired, meleeT: state.punchT };
    animateProtoMech(protoMech, input, dt);
  };

  const update = (dt: number) => {
    actMotion(dt);
    if (state.spin) protoMech.rotation.y += SPIN_RATE * dt;
    camera.position.set(x + height, height * 0.9, z + height * 2.4);
    camera.lookAt(x, height * 0.5, z);
    cullChunks(built.chunks, built.group, camera, MAP_FOG.far);
  };
  addSystem({ name: 'sb-mech', update });
  update(0);

  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const next = KEY_PATTERN[event.key];
    if (next !== undefined) setPattern(next);
    if (event.key === 'q') startPunch();
    const act = KEY_ACT[event.key];
    if (act !== undefined) toggleAct(act);
  });

  paintButtons();
}
