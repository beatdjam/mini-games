// engine/render: the public entry for the render folder. Games import from here, not from the files inside.
// The names a game may use are re-exported below; types come from the module that owns them.

export { batcher } from './batch.ts';
export type { Batch } from './batch.ts';
export { cameraBoxesOfRect, screenRect, screenXOf } from './camera.ts';
export type { ScreenRect } from './camera.ts';
export { insideQuad, viewGround } from '../world/viewGround.ts';
export type { GroundPoint2, Quad, ViewGroundTune } from '../world/viewGround.ts';
export { chunkInstances, cullChunks } from './chunks.ts';
export type { Chunk } from './chunks.ts';
export { hideInFog } from './fogcull.ts';
export { FX, burst, clearFx, fireball, parts } from './fx.ts';
export { addShake, addShakeCapped, extendHitStop, feelStep, newFeel, playerHits, setHitStop } from './feel.ts';
export type { FeelState, FeelStepTune, HitEvent, PlayerHits } from './feel.ts';
export { buildGroundShadow, drawGroundShadow, groundShadowMeshName, removeGroundShadowView } from './groundShadow.ts';
export type { GroundShadowDef, GroundShadowSpot, GroundShadowView } from './groundShadow.ts';
export { mergeParts } from './merge.ts';
export { mergeFlat } from './mergeflat.ts';
export {
  bakeGeometry,
  boltsGeometry,
  flameGeometry,
  mergeShapes,
  pistonGeometry,
  plateGeometry,
  projectUV,
  ringGeometry,
  tubeGeometry,
} from './mechShapes.ts';
export type { PlateTaper, ShapeAxis } from './mechShapes.ts';
export { createKit, sequence } from './modelKit.ts';
export type { Face, Kit, V } from './modelKit.ts';
export {
  block,
  canvasTex,
  grain,
  grime,
  oval,
  paintRand,
  paintTex,
  poolTex,
  smudge,
  soil,
  stripes,
  words,
} from './paint.ts';
export type { Paint } from './paint.ts';
export { defineMaterial, defineTexture, material, ownMaterial } from './materials.ts';
export type { MaterialDef, TextureDef, TextureSource } from './materials.ts';
export { followQuarter, groundPoint, quarterPose, quarterPoseFromCutscene, quarterTuneFrom } from './quarterCamera.ts';
export type { QuarterPose, QuarterTune } from './quarterCamera.ts';
export { at, ballGeo, boxGeo, cylGeo } from './parts.ts';
export {
  UP,
  V3,
  basicMat,
  buildViewmodel,
  camera,
  drawStats,
  dynGroup,
  gun,
  initRender,
  lineMat,
  renderer,
  resize,
  scene,
  shared,
  textSprite,
} from './render.ts';
export type { ViewmodelDef } from './render.ts';
export { disposeTree } from '../core/world.ts';
export {
  addCeiling,
  addDecks,
  addFloor,
  addRamps,
  addSunkSides,
  addTilePlanes,
  addWalls,
  touchesFloor,
  wallTiles,
} from './tilemesh.ts';
export { Backdrop, buildBackdrop } from './windowBackdrop.ts';
export { buildOutsideBlocks, buildOutsideCards } from './windowOutside.ts';
export type { OutsideBlock, OutsideLook, OutsideCard } from './windowOutside.ts';
export {
  WINDOW_ORDER,
  buildWindowFrames,
  buildWindowGlass,
  buildWindowPanes,
  keepOutOfPanes,
  seenThrough,
  windowGlassTex,
} from './windowPanes.ts';
export type { WindowFace } from './windowPanes.ts';
