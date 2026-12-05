# 機体の動き

機体の動きの出発点は `MOVE_TUNE`。速さは m/s、加速は m/s²。

| 名前         | 値    | 単位・意味                                                                                   |
| ------------ | ----- | -------------------------------------------------------------------------------------------- |
| `walk`       | 8     | m/s。歩く速さ                                                                                |
| `stepHeight` | 0.75  | m。跳ばずに歩いて乗れる段差の高さ（仮）                                                       |
| `accel`      | 40    | m/s²。歩きの加速                                                                             |
| `decel`      | 90    | m/s²。入力が無いときの減速                                                                   |
| `jump`       | 10    | m/s。ジャンプの初速（最高点は約 2.5m）。本体の操作からは出せない。ロジックにだけ残す         |
| `gravity`    | 20    | m/s²。空中の落下                                                                             |
| `airControl` | 0.4   | 空中で歩きの加速が効く割合（0〜1）                                                           |
| `boost`      | 25    | m/s。ブーストの速さ                                                                          |
| `boostAccel` | 80    | m/s²。ブーストの加速                                                                         |
| `boostDrain` | 0.3   | ゲージ/秒。ブーストで減るゲージ                                                              |
| `boostRegen` | 0.35  | ゲージ/秒。地上でキーを離したときに戻るゲージ                                                |
| `boostLift`  | 0     | m/s²。空中でブーストしたときの上向きの加速（0 なら落ちながら進む）                           |
| `hoverFall`  | 1.5   | m/s。滞空中に落ちる速さの上限。入力には滞空も無い                                            |
| `hoverDrain` | 0.3   | ゲージ/秒。滞空で減るゲージ。入力には滞空も無い                                              |
| `landStop`   | 0.12  | s。着地の硬直。この間は歩けない                                                              |
| `turn`       | 2.6   | rad/s。キーで向きを変える速さ                                                                |
| `faceRate`   | 30    | rad/s。指した点の方へ向き直る速さ（60fps で1コマ 0.5 rad、真後ろへ約6コマ）                  |
| `maxStep`    | 1/120 | s。1フレームを分ける刻みの最大                                                               |

## 脚の種類

脚の種類ごとの動きの値（値は全部仮）。

- 脚の部品は動きの種類 `gait`（`GaitKind` = `biped`・`reverse`・`multi`）を持ち、種類ごとに `MOVE_TUNE` の変える項目だけを `LEG_MOVE_TUNE` の上書きで持つ。
- 機体の組から実際の値を作るのは `moveTuneOf`（`MOVE_TUNE` に脚の上書きを重ねる。純粋）で、`step` in `src/logic/game.ts` が `M1_MECH` から作った値を `stepMech` に渡す。
- 定義場所は `GaitKind`・`PartDef.gait` in `src/data/mech.ts`、`LEG_MOVE_TUNE` in `src/data/tune.ts`、`moveTuneOf` in `src/logic/mechTune.ts`。

| 種類      | 脚の部品                           | 上書き                                                                   |
| --------- | ---------------------------------- | ------------------------------------------------------------------------ |
| `biped`   | `stoutLegs`・`midLegs`・`longLegs` | なし（`MOVE_TUNE` のまま）                                               |
| `reverse` | `reverseLegs`                      | `walk` 8.5・`accel` 44・`jump` 10.4・`boostDrain` 0.25・`stepHeight` 0.6 |
| `multi`   | `quadLegs`                         | `walk` 6.2・`jump` 7.05・`stepHeight` 0.6                                |

- `biped` は重ための2脚で標準。M1 の機体はこれ
- `reverse` は軽量の逆関節で、速く、高く跳び、ブーストが長い。段差には弱い
- `multi` は多脚で、遅く、低く跳ぶ
- 多脚の「揺れが少なく狙いがぶれにくい」は、揺れの値（`FEEL_TUNE`）の脚ごとの上書きが無いので、動きに出ていない

## 動きの見た目

機体の動き（見た目だけ。当たりと `stepMech` の値は変えない）は、機体の速さ・接地・ブーストと出来事から、骨の角度を毎フレーム書き直す。

- 状態と角度の定義は `MotionState`・`stepMotion`・`legAngle`・`leanAngle`・`recoilBack`・`dipDepth`・`flameLength`（状態と、状態から角度や長さを出す純粋な関数）in `src/view/mechMotion.ts`。
- 骨を動かすのは `animateProtoMech`・`buildProtoMech` in `src/view/mechProtoModel.ts`。
- 描くのは `drawMechMotion` in `src/view/mechDrive.ts`（`GameModel` から速さ・接地・ブースト・着地・撃った出来事を読んで渡す。`drawPlay` が呼ぶ）。
- 値と見た目は `MOTION_TUNE` in `src/data/tune.ts`、`GAIT_LOOK`・`PartDef.exhaust` in `src/data/mech.ts`、`MECH_FLAME_COLOR` in `src/data/colors.ts`。
- 歩く: 脚が股関節のまわりを前後に振れる。振りの位相は進んだ距離で進み（1周期の距離は `GAIT_LOOK` の `stride` × 機体の高さ）、振れ幅は速さに比例して `MOTION_TUNE.walkSpeed` で最大（`swing`）になる。
  - 左右は逆位相。`multi` は対角の脚が組になる。
  - 止まると（`idleSpeed` 以下、空中、ブースト中）振れ幅が `walkRate` で 0 に戻る
- ブースト: 体が股関節を軸に `MOTION_TUNE.lean` だけ前に傾き、背中の部品の後ろ（`PartDef.exhaust`）に噴射の箱が長さ `flameLength` まで伸びる。色は `MECH_FLAME_COLOR`。
  - 噴射の箱は `frame` の色の `InstancedMesh` の末尾に置き、ブーストの間だけ `count` に入れるので、描く回数は変わらず、止まっているときの箱と三角形の数も変わらない。色は箱ごとの色（`instanceColor`）で、材質の色との比で表す。
- ジャンプ・空中: 空中にいる間、脚が `GAIT_LOOK` の `bend` だけ後ろへ曲がる。着地の出来事で、落ちる速さに応じて体が最大 `landDip`（機体の高さの割合）沈み、`landTime` で戻る。
- 射撃: 主武器が撃つたびに、腕と主武器が `recoilBack` だけ後ろへ引かれ、`recoilTime` で戻る。サブ武器は引かない
- 脚の動き方は `GAIT_LOOK`（`stride`・`swing`・`bend`。値は仮）が種類ごとに持つ。体と脚の動きの数は `MOTION_TUNE`

| 名前          | 値    | 単位・意味                               |
| ------------- | ----- | ---------------------------------------- |
| `walkSpeed`   | 6     | m/s。脚の振りが最大になる速さ            |
| `idleSpeed`   | 0.3   | m/s。これ以下では脚は止まる              |
| `walkRate`    | 6     | 1/s。振りが増減する速さ                  |
| `airRate`     | 12    | 1/s。脚が曲がる・戻る速さ                |
| `boostRate`   | 8     | 1/s。傾きと噴射が出入りする速さ          |
| `lean`        | 0.2   | rad。ブーストで前に傾く角度              |
| `flameLength` | 0.22  | 噴射の長さ（機体の高さの割合）           |
| `flameSize`   | 0.035 | 噴射の太さ（同）                         |
| `flameShow`   | 0.02  | ブーストの割合がこれを超えると噴射を描く |
| `recoilBack`  | 0.06  | 撃った腕が引かれる距離（同）             |
| `recoilTime`  | 0.16  | s。腕が戻る時間                          |
| `landDip`     | 0.05  | 着地で沈む深さ（同）                     |
| `landSpeed`   | 10    | m/s。この落ちる速さで最大に沈む          |
| `landTime`    | 0.2   | s。沈んだ体が戻る時間                    |
