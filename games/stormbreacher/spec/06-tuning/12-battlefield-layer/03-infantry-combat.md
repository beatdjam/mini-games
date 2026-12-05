# 歩兵の体力と被弾

## 歩兵の体力と敵の射撃（SB-2271）

歩兵は `Soldier.hp`（`INFANTRY_TUNE.hp`）を持ち、`spawnWave` が分隊と散らばりの両方でその値で作る。体力が 0 以下になった兵は倒れ方（`alive = false`・`deadT = 0`・`crowd.fallen++`）で倒れる。

敵のうち `stepEnemy` を通る歩く敵（湧き続け・反撃・波の `grunt`/`assault`/`heavy`）、持ち場の守り兵（`stepHolder`）、機銃座（`emplacement`）は、撃つたびに `stream('infantryFire')` で `INFANTRY_TUNE.targetShare` を引き、歩兵を狙う発は弾にせず `infantryFire.ts` の `fireAtInfantry` で当てる（届く兵がいない発は機体の弾になる）。中ボス `warden`・トーチカ・砲台・要塞の機関砲は機体だけを狙う。

狙う兵は、その敵の `fireRange` 内で `game.propBoxes` に遮られていない生きている兵のうち、前進中を先に、無ければ陣取った兵から（陣取った兵は `post` があるか、`waited` で今 `crowd.holdZ` の待ち線に立っている兵。待ち線を離れて歩き出した兵は `waited` が残っていても前進中の扱い。`isPosted`）一番近い者。

`hitChance` で当たり、当たると `shotDamage[敵の種類]` だけ体力を削る。陣取った・待ち線で待つ兵は `postedMul` 倍。機銃座の1発は選んだ兵の `sweepRadius` の中の生きている兵にも、遮蔽物に遮られていなければ同じ判定をする。

狙われた兵は `Soldier.targetedT` に `targetedSec` を入れ（`stepCrowd` が毎フレーム減らす。被弾の印が読む）、狙われ始め・当たり・倒れは出来事 `infantryTargeted`・`infantryHit`・`battleFell`（`by: 'fire' | 'shell' | 'other'`、`by` は任意）に残す。

本体の `BATTLE_TUNE.allyDeathRate` と `BATTLE_TUNE.squadFallShare` は 0 なので、理由のない死と台本の死は起きない。歩兵は中断に保存しない（`Soldier` は `GameModel.battle` にあり、`restoreSuspend` が区画から作り直す）ので `SUSPEND_VERSION`（src/logic/suspend.ts）は上げず、`EnemyState` にも項目を足さない。`game.sectors` が null の広場では歩兵を狙わない。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `INFANTRY_TUNE.hp` | 28 | 体力 |
| `INFANTRY_TUNE.targetShare` | 0.6 | 敵の射のうち歩兵へ向かう割合 |
| `INFANTRY_TUNE.postedMul` | 0.2 | 陣取った・待ち線の兵が受けるダメージの割合 |
| `INFANTRY_TUNE.shellDamage` | 34 | 歩く兵が砲撃で受けるダメージ |
| `INFANTRY_TUNE.shellDamageProne` | 17 | 陣取った・待ち線の兵が砲撃で受けるダメージ |
| `INFANTRY_TUNE.hitChance` | 0.5 | 1発が当たる確率 |
| `INFANTRY_TUNE.sweepRadius` | 3 | m。機銃座の1発が選んだ兵のまわりで広がる距離 |
| `INFANTRY_TUNE.shotDamage.grunt` | 7 | 1発のダメージ |
| `INFANTRY_TUNE.shotDamage.assault` | 5 | 1発のダメージ |
| `INFANTRY_TUNE.shotDamage.heavy` | 28 | 1発のダメージ |
| `INFANTRY_TUNE.shotDamage.emplacement` | 5 | 1発のダメージ |
| `INFANTRY_TUNE.targetedSec` | 1.5 | 秒。狙われた印の残り |

## 歩兵の被弾と戦死の知らせ（SB-2272）

狙われている歩兵（`Soldier.targetedT > 0`）の頭上の `FEEDBACK_TUNE.markLift` に、下向きの三角（▼）の印を出す。見下ろしでは足元が群れや遮蔽物と重なるので、印は空間の頭の上に出し、煙と同じくカメラを向けた板（`camera.quaternion`）にする。

色は体力が満タンなら琥珀 `FEEDBACK_COLOR.mark`、当たって減ると `FEEDBACK_TUNE.markRedShare` 以下で赤 `FEEDBACK_COLOR.markHit` へ直線で寄る（点滅しない）。出すのは狙われた兵だけで、画面でカメラに近い順に `FEEDBACK_TUNE.maxMarks` まで。大きさは `FEEDBACK_TUNE.markSize`（既定の見下ろしカメラで約24px）。

最初に当たったフレーム（`infantryHit`）は兵の頭の高さ `sparkHeight` にオレンジの粒 `sparkCount` つを、既定の `sparkSize` 倍の大きさで `burst` で出し、同じ兵は `sparkGap` 以内に続けて出さない。

倒れた兵（`battleFell` の `by` が `fire` か `shell`）は、`Crowd.manDownAt` の区画ごとの時刻を見て `downRadioGap` に1回だけ無線 `m1.man-down`（ja「歩兵がやられた！」／en「Man down!」）を `queueRadio` する（死んだ z で区画を決め、区画の外は最後の区画にまとめる。`by: 'other'` は出さない）。

同じ秒に続けて倒れた分も、画面の右端の戦線ゲージの下 `FEEDBACK_TUNE.popGap` に「歩兵 戦死 ×N」（`hud.infantryFall`。色は琥珀 `HUD_COLOR.amber`）として `popSec` 出し（新しく死ぬたびに延び、数が増える）、間引かれた死も数に入れる。

ポップの残り秒と数は view（`PlayHud.pop`）だけが持ち、`GameModel` にも中断にも入れない。カットシーンの間と広場（`game.sectors === null`）は出さない。`#view-fx` は歩兵が狙われないので印もポップも出ない。

値は `FEEDBACK_TUNE`（仮）、色は `FEEDBACK_COLOR`、色と大きさと火花の間隔は純粋な `src/view/battleMarks.ts`、印と火花は `src/view/battle/index.ts`、無線の間引きは `queueManDownRadio` in src/logic/game.ts、ポップは `src/view/hud.ts`（`stepFallPop`）が `src/view/play.ts` の数えた `battleFell` から受ける。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `FEEDBACK_TUNE.maxMarks` | 24 | 個。一度に出す印の上限（カメラに近い順） |
| `FEEDBACK_TUNE.markSize` | 1.2 | m。印の幅と高さ（既定の見下ろしカメラで約24px） |
| `FEEDBACK_TUNE.markLift` | 0.4 | m。印の先を歩兵の頭の上に置く高さ |
| `FEEDBACK_TUNE.markRedShare` | 0.5 | 体力の割合。これ以下で印が赤、満タンで琥珀 |
| `FEEDBACK_TUNE.sparkHeight` | 1.6 | m。被弾の火花を出す高さ（足元から。兵の頭の高さ） |
| `FEEDBACK_TUNE.sparkSize` | 2.5 | 倍。火花の粒の大きさ（エンジンの既定の粒に掛ける） |
| `FEEDBACK_TUNE.sparkGap` | 0.4 | 秒。同じ兵の火花を続けて出さない間隔 |
| `FEEDBACK_TUNE.sparkCount` | 3 | 個。1回の被弾の火花の数 |
| `FEEDBACK_TUNE.downRadioGap` | 15 | 秒。同じ区画で歩兵の戦死の無線を続けて出さない間隔 |
| `FEEDBACK_TUNE.popSec` | 2.5 | 秒。戦死のポップが消えるまでの秒（続けて死ぬたびに延びる） |
| `FEEDBACK_TUNE.popGap` | 6 | px。戦線ゲージの下端からポップまでの距離 |
