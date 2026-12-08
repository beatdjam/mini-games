# 10. 音

出撃の効果音と浜の環境音を、engine の合成音（`@engine/audio` の `noiseBurst`・`sweepTone`・`audioNow`）だけで鳴らす。音のファイルは使わず、音楽（BGM）は無い。値はすべて仮で、`#view-sound` で聞いて決める。

## 音の表

- 表は `src/data/sounds.ts` に置く。音は `SoundName` の20種で、`SOUND_NAMES` が並び順を持つ。
- `SOUND_LAYERS` は音ごとの層の列。`tone` は `sweepTone` に、`noise` は `noiseBurst` に渡す周波数（`f0`・`f1`）・長さ（`dur`）・音量（`vol`）・遅れ（`at`）・フィルタの種類を持つ。
- `SOUND_FRAME_LIMIT` は1フレームに鳴らす上限、`SOUND_DISTANCE` は距離の扱い、`SOUND_PAN` は左右の寄せ方、`SOUND_PITCH_JITTER` は連射の高さのゆらぎ、`SOUND_TRIM` は6つの音（`impactArmor`・`shellWarn`・`mechHit`・`charge`・`radio`・`downed`）の大きさの微調整。`playSound` が層の `vol` に掛け、表に無い音は1にする。
- `SOUND_VOLUME` は全体の音量、`SOUND_AMBIENT` は環境音の間隔と音量。鳴らす所（`src/view/sound.ts` と `src/dev/views/sound.ts`）に音の値は置かない（画面の作りの数値は除く）。

## 鳴らす

- `src/view/sound.ts` の `planSounds` が、そのフレームの出来事と、増えた敵の弾から `{ name, gain, pitch, pan }` の列を返す。高さのゆらぎだけは音専用の固定シードの生成器から引き、ゲームの乱数の流れは読まない。
- `playSound` が `SOUND_LAYERS` を `audioNow()` から鳴らし、`soundFrame` を `src/app/play.ts` の `update` が `step` のあとに毎フレーム呼ぶ。
- カットシーンの間も同じように鳴らす（`update` の飛ばしの分岐の外で呼ぶ）。カットシーンの `drawCutscene` の `blast`（艇の爆破 `craft`・着弾 `large`・`water`）も、`drawPlay` の爆発と同じく `explosionLarge` をカメラからの距離で鳴らす。

## 出来事と音

- `shot` は `weapon` が `autocannon` なら `autocannon`、`heavyGun` なら `heavyGun`。
- `melee` は `hit` なら `meleeHit`（重い金属の音）、空振りなら `meleeMiss`（軽い風切りの音）。
- `hit` は機体で止まった弾（`mech`）なら `mechHit`、目標か敵に当たったら `impactArmor`、物か地面なら `impactDirt`。
- `damaged` も `mechHit`（地雷・迫撃砲は `hit` を出さないため）。弾の `hit` と `damaged` が同じフレームに来ても、1フレームの上限で1回だけ鳴る。
- 機体の `hit` はカットシーン中にも出るが、カットシーン中は金属音を鳴らさない（`SoundInput.cutscene`）。
- `destroyed` は `explosionLarge`、`enemyDown`・`propDestroyed` は `explosionSmall`。`allyDown` は `by` が `gun` なら `impactArmor`、`mortar` なら `explosionSmall`。
- 自機の弾が敵に当たったら `hitTick`、自機がその敵を倒したら `killTick`（`explosionSmall` と重なる）。当たった敵の id は play log の出どころと同じく主砲・副武器・拳のものだけを数える。
- `hitTick` は `HIT_FEEL_TUNE.tickGap`（6章の当たった手応え）より詰めない。
- `mineBlast`・`wardenDown` は `explosionLarge`、`planted` は `charge`、`blast` は `explosionLarge`。`shellWarn` は `shellWarn`、`shellLand` は `shellLand`。
- `supportFire`（歩兵の援護射撃）は `supportFire`（小さめの小銃。兵の位置から）。`downed` は `downed`、`script` の `radio` は `radio`。
- 無線の声は、画面に出ている行のオブジェクト（`stepRadio` が行を上げるたびに作り直す）が前のフレームと別のときに1回だけ鳴らす（`soundFrame` が前のフレームの `game.radio` を持つ）。
  - カットシーンの間は表示中の行の `time` が毎フレーム進むが、同じオブジェクトなので鳴らさない。同じ文の行が続けて上がれば、別のオブジェクトなので2回鳴る。
- `destroyed` の位置は目標の箱の真ん中、ほかは出来事の位置、機体の音は機体の位置。
- `damaged` は機体の被弾だけ。目標・敵への着弾は `hit` で判定する。
- 歩兵の戦死の無線は、無線の行 `m1.man-down` として既存の `radio` の音で鳴る。新しい音は足していない。

## 敵の射撃

- 敵・砲台・トーチカの弾には `shot` の出来事が無いので、`soundFrame` が前のフレームで聞いていない敵の弾を見つけたら `enemyGun` を鳴らす。
- 弾のオブジェクトを `WeakSet` で覚えるので、同じフレームに古い弾が消えても新しい弾を見落とさない。

## 上限

- 1フレームに同じ種類の音を `SOUND_FRAME_LIMIT` までしか鳴らさない（機関砲2・敵の射撃2・歩兵の援護射撃2・着弾2・小爆発2・大爆発1・迫撃砲の予告2・着弾2、ほかは1）。
- 多数の着弾や連射が1つの大きな音に重ならないため、上限を超えた分は出来事の順に捨てる。

## 距離

- 機体からの水平距離で、`SOUND_DISTANCE.near` までが音量1・高さ1、`far` から先が音量 `minGain`・高さ `farPitch`。その間は直線で下げる。
- 音量は層の `vol` と `SOUND_TRIM`（表にある音だけ）に掛け、高さは `f0`・`f1` に掛けるので、遠い音は小さく、低くこもる（`soundMix` in `src/view/sound.ts`）。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `SOUND_DISTANCE.near` | 12 | m。ここまで音量1・高さ1 |
| `SOUND_DISTANCE.far` | 200 | m。ここから先が最小の音量・高さ |
| `SOUND_DISTANCE.minGain` | 0.12 | 遠くの音量 |
| `SOUND_DISTANCE.farPitch` | 0.55 | 遠くの高さ |

## 左右

- 音の出どころの世界の位置を、カメラで画面の x に直す（`screenXOf` in engine の `render/camera.ts`）。画面の幅の真ん中からのずれを `pan`（−1が左端・1が右端）とし、`SOUND_PAN.width` を掛けて `playSound` に渡す。
- 画面の端より外の音は端に切り、カメラの後ろの音は真ん中にする。
- 自機の音（射撃・近接・被弾・撃破）、無線、UI の音、環境音は真ん中のまま。
- `pan` は engine の `noiseBurst`・`sweepTone` の最後の引数で、層ごとの音を `StereoPannerNode` に通す。無い環境では真ん中で鳴らす。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `SOUND_PAN.width` | 0.7 | 画面の端の音を寄せる割合（1で片側いっぱい） |

## 連射の高さ

- `SOUND_PITCH_JITTER_NAMES` の音（`autocannon`・`heavyGun`・`enemyGun`・`supportFire`）は、1発ごとに高さを ±`SOUND_PITCH_JITTER` の範囲でずらす。
- 乱数は環境音とは別の、音だけの固定シードの生成器（`SOUND_AMBIENT.seed`）から引く。`resetSound` が出撃の頭で戻すので、同じ出撃は同じ高さの並びになる。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `SOUND_PITCH_JITTER` | 0.04 | 1発ごとの高さのゆらぎ（±の割合） |

## 環境音

- 出撃の間、波のうねり（`wave`）と、遠い砲声（`distantBoom`）を流す。間隔と距離は `SOUND_AMBIENT` に置く。
- `wave` は低いノイズを重ねる。`distantBoom` は 90〜200m の距離として鳴らす。

| 名前 | 間隔 | 距離 |
| --- | --- | --- |
| `wave` | 2.6〜3.4秒 | — |
| `distantBoom` | 4〜11秒 | 90〜200m |

- 乱数は音だけの固定シードの生成器（`createRng(SOUND_AMBIENT.seed)`。`logic/rng.ts` の `createRng` と同じ形）から引く。`Math.random` も `logic/rng.ts` の `stream` も使わない（ゲームの乱数の流れを変えず、同じ出撃は同じ環境音になるため）。
- `soundFrame` が `update` から呼ばれた分だけ進むので、一時停止・結果・タイトルでは呼ばれず、音も止まる。

## 音量と解錠

- `src/app/boot.ts` が起動時に `setVolumes(SOUND_VOLUME.sfx, SOUND_VOLUME.bgm)` を1回呼び、`unlockAudio()` で最初のクリック・キー・タップから音を出せるようにする。
- `SOUND_VOLUME` は効果音0.75・BGM0。タイトルに音量の設定は無い。

## 確認用

- `#view-sound`（`src/dev/views/sound.ts`）。音の表の全部（`SOUND_NAMES`）をボタンで並べ、押すとその音を鳴らす。
- 距離のつまみ（0〜200m）が `SOUND_DISTANCE` の距離の扱い（`soundMix`）を通すので、遠い音の小ささ・こもり方も試せる。
- 右上の調整パネルで `SOUND_DISTANCE`（近い・遠い・遠くの音量と高さ）・`SOUND_TRIM`（6つの音の大きさ）・`SOUND_VOLUME.sfx`（効果音の音量）も変えられる。`#sbSound` に並び、ボタンは `data-sound` に音の名前を持つ（7章）。
