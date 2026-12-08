# 5. セーブ

## キャンペーンの進み

- 保存キー: キャンペーンの進みは `SAVE_KEY = 'stormbreacher-v1'`、設定（言語）は全モード共通で `SETTINGS_KEY = 'stormbreacher-settings'`、タッチのボタンの配置は `TOUCH_LAYOUT_KEY = 'stormbreacher-touch-layout'`
- `SAVE_VERSION = 2`。形を変えたら版を上げ、`MIGRATIONS` に `[to, migrate]` を足す。1 → 2 は `funds` を `ECONOMY.startFunds` で作る
- `SaveData` は `v`・所持金 `funds`（cr）と `records.missions` を持つ。`MissionRecord` は `cleared` と `bestSec`（秒、無ければ null）
- 古いセーブは `v`（無ければ 0）から今の版まで `MIGRATIONS` を順に流す（変換は engine の `migrateStore` in `@engine/core`）。読むのは `initSave()`（起動時）で、モジュールの読み込み時には読まない
- 書くのはクリアしたときだけ（`recordClear` in src/logic/save.ts を結果画面の `settle` in src/app/play.ts が1回呼ぶ）。やられた・やり直しでは書かない。同じ結果画面で `showResult` を2回呼んでも、二重には足さない。報酬を判定する粒度（クリア1回）にそろえてある

## 中断

- 中断のスナップショット: 一時停止の「中断」で `SUSPEND_KEY = 'stormbreacher-suspend'` に1つだけ書く（キャンペーンの進みとは別のキー）。形は `SuspendData`（`v`・`map` と `mission` の id・`game`・`checkpoint`）。形を変えたら `SUSPEND_VERSION`（src/logic/suspend.ts）を上げる。定義場所は `suspendOf`・`restoreSuspend` in src/logic/suspend.ts、読み書きは `loadSuspend`・`writeSuspend`・`clearSuspend` in src/app/storage.ts
- 深いコピー: `structuredClone` で `GameModel` を写し、保存しない項目を名前で並べる。`events`（そのフレームの出来事）・`bullets`（飛んでいる弾）・`shells`（落ちる前の着弾予告。チェックポイントと同じく持ち越さず、再開で消える）・`battle`・`battleTune`（戦場の層。復帰のときに区画の待ち線で作り直す）
- `map` と `mission` は id で持ち、読むときに `MAPS`・`MISSIONS` の表から引き直す。`checkpoint` は `map`・`mission` を除いた形で一緒に保存し、再開したあとにやられてもそこからやり直せる
- `GameModel` に項目を足すと、保存しない項目に書かない限り保存される（読み込みの検査表 `GAME_SHAPE` が項目の抜けを型で知らせる）
- 保存する項目は次のとおり:
  - 区画と湧き: 区画 `sectors`（反撃 `counterLeft`・`counterT`・`counterIds`・着いた兵 `arrived`・弱い支配 `weak`、確保した時刻 `securedAt`・前線になった時刻 `frontAt`、待ち線が前線の区画へ出た深さ `sweptZ`）。湧き続け `trickle`（次の敵までの秒 `t`・区画ごとに出した数 `spent`）は11区画分。確保後の湧きの凪 `secureCalmT`
  - 予備兵力: 残りの数 `reserve` と、尽きたあとの細い補充までの待ち `reserveT`
  - 味方: 味方の機体 `allies`（体力 `hp`・倒れる前に無線で叫んだか `called`・「被弾」の無線を言ったか `hurtCalled`・次の一撃までの待ち `fireT`・道を走り終えて戦線へ歩いている途中か `following`）。中庭の援護 `assist`（`waves`・`left`）・援護射撃の途中 `cover`・歩兵の援護の残り時間 `supportT`
  - 敵: 敵 `enemies`（持ち場 `post`・逃げる先 `fallbackPost`・隠れ/身を出す残り・壁の上で飛び降りるまで待つ `perchT`・制圧 `suppressT`・台本の `wake` まで眠る `dormant`）。中ボス `warden`（段階 `stage`・連続の突進の残り `chainLeft`・最後に撃たれた味方 `allyT`・`allyX`・`allyZ`・背中側に居続けられた秒 `ventT`）。野1の死守と援軍の一斉前進の残り `lastStand`
  - トーチカ: `pillboxes`（待ち・予兆・連射・制圧の残り `suppress`・一度撃たれたか `shot`）
  - 爆破: 爆破点 `blasts`（爆破済みの印を含み、壊す目標の id は `map.blasts` の `target` から引く。`BlastState` の形は変えないので版は上げない）。仕掛けた爆薬 `charges`（導火線の残りと、仕掛けたときの長さ `total`）・長押しの途中 `plant`・崩れた物 `brokenProps`。導火線は 3 秒で、中にいる機体を傷つけない（6章「爆発」）
  - 弾薬庫の突入: 突入中か・仕掛けた数・導火線の残り・中にいる歩兵（仕掛けの残り秒）`assault`（`active`・`planted`・`fuseLeft`・`inside`）
  - 砲撃と殴り: 狙う迫撃砲 `aimed`（`anchor`・`still`）・要塞の機関砲の掃射の途中 `fortressGun`（`wait`・`burstLeft`）・殴りの待ち `wait`・踏み込み `lunge`・途中の一撃 `blow`・節目の溜め `slow`・砲撃の凪 `calm`
  - 無線: 今出している無線 `radio` と次に出す列 `radioQueue`（積んだ時刻 `queuedAt`・積んだときの前線の区画 `front`）。結果画面のプレイの記録 `playLog`（無線は 80 行まで持ち、超えた分は数 `radioOmitted` だけ）
  - 浜と孤立: 浜の脅威の予告を言ったか `threatMortarCalled`・`threatGunCalled`。自機の孤立の段階 `isolation`・無線を出したか `isolatedCalled`・孤立中の迫撃砲の待ち `isolatedMortarT`
  - マップ: `rects` は艇の四角を含み、マップは z −300 まで奥へ広がる
  - 艇と導入: 五機の味方機がプレイヤーの艇の両隣の艇に乗って導入から始まり、3隻の艇の間は船体の幅＋5m。機体は甲板から始まり、導入は 12 秒（`script.cutscene.left`）で、操作を渡した所で味方機は甲板を降りる
  - 台本: 機体が艇を降りたことと、線を開けた爆破点を覚える
- 台本の cue は旗の条件 `when`・`unless` を持てる
- 読み込み: 版が違う・JSON として壊れている・map や mission の id が表に無い・項目の型が違うときは捨てて（キーを消す）、「続きから」を出さない。例外では落ちない
- 再開すると中断のキーを消す。報酬を判定する粒度（クリア1回）より前に保存し、再開した出撃のクリアで1回だけ書くので、同じ中断から報酬を二重に取れない。やり直しの回数 `retries` も保存するので、再開しても費用と戦果は中断しなかったときと同じ

## 報酬と所持金

クリアしたときに結果画面で報酬をまとめて計算し、所持金に足す。出撃からクリアまでお金は動かさず、所持金から引くこともない。単位は cr（仮）。値は全部仮。定義場所は `ECONOMY`・`MISSION_ECONOMY`・`AMMO_COST`・`M1_MECH_REPAIR_FULL`・`DEPOT_FLAG` in src/data/economy.ts（表）、`payoutOf`・`Payout` in src/logic/economy.ts（式。純粋）。

| 名前                               | 値     | 意味                                                         |
| ---------------------------------- | ------ | ------------------------------------------------------------ |
| `startFunds`                       | 0      | 最初の所持金（cr）                                           |
| `rewardFloor`                      | 0      | 手取りの下限（cr）                                           |
| `roundTo`                          | 10     | 修理費を丸める単位（cr）                                     |
| `baseReward`                       | 10,000 | M1 の基本報酬（cr）                                          |
| `parTimeSec`                       | 720    | `par` の秒（s）                                              |
| `depot`                            | 2,000  | 弾薬集積所を壊した（台本の印 `depot-down` が立っている）     |
| `par`                              | 1,000  | ゲームの中の時計 `time` が `parTimeSec` 以内                 |
| `noRetry`                          | 1,000  | `retries` が 0                                               |
| `AMMO_COST`（重い砲）              | 300    | サブの弾薬費（M1 も同じ）                                    |
| `M1_MECH_REPAIR_FULL`              | 1,500  | 修理費の満額                                                 |
| `M1_MECH_REPAIR_FULL`（やり直し）  | 1,800  | やり直し1回の修理費（M1）                                    |

- 式: 手取り = 基本報酬 ＋ 戦果 − 弾薬費 − 修理費 − やり直しの費用 × やり直した回数。`ECONOMY.rewardFloor` を下回ったら 0
- 戦果は3つで、撃破の数は入れない。クリアの時点の状態から1回だけ数えるので、チェックポイントを何度通っても増えない
- 修理費: `M1_MECH_REPAIR_FULL` × 失った装甲 ÷ `MECH_TUNE.armor`（クリアした出撃の分）を `roundTo` に丸めたもの
- やり直しの費用: 1回につき 弾薬費 ＋ `M1_MECH_REPAIR_FULL`（表）。チェックポイントからも最初からも1回と数える
- 初回だけ: そのミッションを前にクリアしていなければ（`records.missions[id].cleared`）手取りを `funds` に足す（`Payout.credited`）。2回目からも内訳は出すが、足さない
- 結果画面（`#sbResultPay`。クリアのときだけ。やられたときは出さない）: 基本報酬・取れた戦果だけ・弾薬費・修理費・やり直しの費用（やり直した回数があるとき、回数つき）・手取り・所持金。足さないときは「所持金には足さない」（`result.noCredit`）。数は桁区切り（`toLocaleString`。言語に合わせる）
