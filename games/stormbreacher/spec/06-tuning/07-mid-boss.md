# 中ボス（重装指揮機）

- 中ボス「重装指揮機」は、中庭の3つの波を片付けただけでは出ず、歩兵が区画 `yard` を確保してから出る。
- 出るときから自機を向き、歩兵の援護や味方機の弾が当たると、その味方が自機より近ければそちらへ向きを変える（攻撃の狙いは自機のまま）。
- 正面は装甲板で硬い。背中はふだん横と同じで、突進が壁か遮蔽で止まってよろけている間（`exposed`）だけ放熱板が開いて2倍になる。
- 自機が背中側の近くに `vent.after` 秒居続けると、放熱板が赤く光る `vent.telegraph` 秒の予兆のあと、背中側の扇へ排熱の爆風を1回放つ（段階 `vent`）。
- 体力の割合で段階が3つある（下の「段階」）。
- 倒れると3秒煙を上げて爆発し、出来事 `wardenDown` を1回だけ出す（扉は L7 が開ける）。
- 出ている間は画面の上に名前と段階の区切りが入った体力ゲージを出し、倒れて `dying` の間は 0 のゲージを残して `wardenDown` で消す（6章「HUD」）。
- 段階が上がったフレームには出来事 `wardenStage`（`id`・`stage`・`x`・`z`）を1回出し、排熱が吹いたフレームには、当たっても外れても出来事 `wardenVent`（`id`・背中の放熱板の `x`・`z`）を出す（避けたことが見て分かるため）。
- 値はどれも仮。

定義の場所:

- 値は `src/data/enemies.ts` の `ENEMIES.warden`（体力・高さ・半径・`navRadius`・歩き・射程・一撃の威力・弾速）。
- `src/data/warden.ts` の `WARDEN_TUNE`（段階・予兆・隙・突進・迫撃砲・排熱・装甲・味方への反応・倒れ方）・`WARDEN_INTRO`（予告）・`WARDEN_STAGE_FX`（段階が変わるときの演出）。
- 動きは `src/logic/warden.ts` の `stepWarden` と `wardenDamageMul`、`src/logic/game.ts` の `stepEnemies`・`flyBullet`・`stepSupport`・`stepAllyFire`。
- 見た目は `src/view/enemies.ts` の3つの箱と `src/view/play.ts` の赤い帯・爆風・煙・陸側の門の上の灯り・段階が変わるときの爆発、`src/view/wardenStage.ts` の肩の煙と装甲板のかけら。

## 値（`WARDEN_TUNE`）

| 名前（`WARDEN_TUNE`）                             | 値           | 単位・意味                                                                      |
| ------------------------------------------------- | ------------ | ------------------------------------------------------------------------------- |
| `turnRate`                                        | 1.2          | rad/s。機体へ向く速さ。遅いので横へ回り込める                                   |
| `walkOutSec`                                      | 3            | s。門を出てから最初の攻撃まで、撃たない                                         |
| `allyAggroSec`                                    | 2            | s。味方の弾が当たってから、その味方のほうを向いている秒数（仮）                 |
| `allyDamageMul`                                   | 0.05         | 味方の弾のダメージに掛ける倍率（正面 0.25 などと掛け合わせる。仮）               |
| `allyRefHp`                                       | 400          | 味方の弾は的の最大体力の割合で削るが、中ボスにはこの体力の割合で当てる（中ボスの体力を上げても味方の弾が強くならないため。仮） |
| `stage2At`                                        | 0.6          | 体力のこの割合以下で段階2（肩の迫撃砲と、突撃型2機の呼び出し）                 |
| `stage3At`                                        | 0.3          | 体力のこの割合以下で段階3（正面の装甲が剥がれ、速くなる）                       |
| `stage3.frontMul`                                 | 0.6          | 段階3の正面に当たったときのダメージの倍率（横・背中は `sideMul`・`backMul`）    |
| `stage3.speedMul` / `stage3.turnMul`              | 1.4 / 1.5    | 段階3の歩きと旋回の速さに掛ける倍率                                             |
| `stage3.chargeChain`                              | 2            | 段階3で、間を空けずに続けて走る突進の回数（2回目もしゃがみを入れる）           |
| `burst.shots` / `burst.interval`                  | 3 / 0.18     | 三連射の弾数と、1発から次まで（s）                                              |
| `burstTelegraph`                                  | 0.6          | s。三連射の前に肩の灯が光る                                                     |
| `burstRest`                                       | 1.5          | s。三連射のあと止まる                                                           |
| `charge.telegraph`                                | 0.8          | s。突進の前にしゃがみ、進む道へ赤い帯を出す                                     |
| `charge.distance` / `charge.speed`                | 25 / 16      | m と m/s。突進の距離と速さ                                                      |
| `charge.damage` / `charge.push`                   | 25 / 3       | 装甲と m。突進が機体に触れたときに1回だけ、装甲を減らし、走る道の横へ押しのける |
| `charge.stagger`                                  | 2            | s。突進が壁か遮蔽で止まったときのよろけ。`exposed` の間は背中が開く             |
| `mortar.count` / `mortar.radius`                  | 3 / 5        | 肩の迫撃砲の弾数と、1発の爆風（m）                                              |
| `mortar.warn` / `mortar.damage` / `mortar.spread` | 2.5 / 20 / 8 | s・装甲・m。予告、威力、機体のまわりへの散らし                                  |
| `mortarEvery`                                     | 7            | s。段階1の突進、段階2の迫撃砲の間隔                                             |
| `vent.range` / `vent.after`                       | 10 / 1.5     | m と s。背中側のこの距離に居続けると排熱が始まる                                |
| `vent.telegraph` / `vent.rest`                    | 0.7 / 1.5    | s。排熱の予兆と、排熱のあと三連射に戻るまでの休み                              |
| `vent.halfAngle` / `vent.damage` / `vent.push`     | 70 / 30 / 6  | 度・装甲・m。背中から放つ扇の半角、当たった自機の傷、離れる向きへの押し         |
| `frontMul` / `sideMul` / `backMul`                | 0.25 / 1 / 2 | 正面・横・背中に当たったときのダメージの倍率。`exposed` 中は全部 `backMul`      |
| `dieSec`                                          | 3            | s。倒れてから爆発まで                                                           |

- `ENEMIES.warden` は `hp` 1500・`height` 6・`radius` 2.5・`navRadius` 0.75・`speed` 4・`notice` 120・`stopDist` 12・`fireRange` 90・`fireInterval` 2.6・`damage` 6・`bulletSpeed` 150・`spread` 2。
- 三連射の1発の威力は `ENEMIES.warden.damage` だけに置き、`WARDEN_TUNE` には置かない。
- `navRadius` は敵の道の格子を塞ぐ半径で、当たり半径 2.5 ではなく 0.75 を使う（`NAV_RADIUS` が広がらず、既存3種の道が変わらないため）。

## 出る（`WARDEN_INTRO`）

- 確保の `WARDEN_INTRO.warnDelay` 後に陸側の門の上の灯りが回り始め、警報が鳴り、無線「門の向こうに大物だ！」（`m1.warden-warn`、重さ `high`）が流れる。
- `WARDEN_INTRO.warnSec` のあと陸側の門の内側から中ボス「重装指揮機」が出る。

| 名前（`WARDEN_INTRO`） | 値  | 単位・意味                  |
| ---------------------- | --- | --------------------------- |
| `warnDelay`            | 1.5 | s。確保から予告まで         |
| `warnSec`              | 2.5 | s。予告の長さ               |
| `sirenEvery`           | 0.9 | s。警報の間隔               |
| `beaconTurnRate`       | 3.2 | rad/s。門の上の灯りの回る速さ |

- 台本の `yard-secured`（`sectorSecured yard`・動作なし）から `after warnDelay` で `warden-warn`（`wardenWarn`・無線 `m1.warden-warn`）が立つ。
- そこから `after warnSec` で `warden-out`（無線 `m1.warden`・`spawn warden`・味方機の `yard-front-*`）が立つ。
- 区画の無い出撃（広場やボットの通し）では、`game.ts` が中庭の3つの旗が揃ったときに `sectorSecured yard` を台本へ渡す。
- `spawnWave` が中ボスを置くとき、向き `yaw` を自機のほう（`atan2(enemy.x - mech.x, enemy.z - mech.z)`）にする。
- `stepEnemies` は `walkout` の最初のフレームから自機のほうを向いたまま出てくる。

## 段階（SB-2340）

- `WardenPhase` は `walkout`・`burst`・`charge`・`stagger`・`mortar`・`vent`・`dying`。
- `WardenStage` は 1・2・3 で、体力の割合が `stage2At` 以下で 2、`stage3At` 以下で 3 になる（毎フレーム体力から出し、`WardenState.stage` に持って上がる一方）。
- 段階が上がったフレームに `stepWarden` の結果へ `stageUp`（2 か 3）を返す（下がることは無い）。
- 段階1は三連射と突進、段階2は三連射と肩の迫撃砲（入ったフレームに突撃型2機を1回呼ぶ）、段階3は正面の装甲が剥がれて `stage3.frontMul` になり、歩きと旋回が速くなり、突進を `stage3.chargeChain` 回続ける。
- 突進を壁か遮蔽で止めると `charge.stagger` 秒よろけて背中を出す。
- `WardenState` は `phase`・`stage`・`timer`・`burstLeft`・`chargeLeft`・`chainLeft`・`exposed`・`mortarT`・`ventT`・`rammed`・`called`・`dying`（`allyT`・`allyX`・`allyZ` も持つ）。
- `walkout` は `walkOutSec` 歩いて近づき、撃たない。
- `burst` は `burstTelegraph` ののち `burst.shots` 発を `burst.interval` ごとに撃ち、`burstRest` 休む。
- 休みのあと、`ventT` が `vent.after` 以上なら排熱、そうでなければ `mortarT` が 0 のとき段階1・3は突進、段階2は迫撃砲を始め、`mortarT` が残っていれば三連射に戻る。

## 味方への反応（SB-2318）

- `stepSupport`（歩兵の援護）と `stepAllyFire`（味方機の弾）が中ボスに当たると、`game.ts` が `allyT` を `allyAggroSec` にし、撃った兵／味方機の地面の位置を `allyX`・`allyZ` に残す。
- `stepWarden` は毎フレーム `allyT` を減らし、`allyT > 0` かつその味方が自機より近いときは `turnToward` の向き先を味方にする（`walkout`・`burst`・`mortar`）。
- 突進のしゃがみは自機へ向き、突進・三連射・迫撃砲の狙いは自機のまま。

## 突進

- `charge.telegraph` しゃがんで機体へ向き、`charge.speed` で前へ `charge.distance` まで走る。
- 1フレームで `pushOutCircle` の前後を見て、進んだ距離が歩幅の半分未満なら壁か遮蔽で止まったとみなし、`charge.stagger` 秒 `stagger` にして `exposed` を同じ秒にし、連続の突進もそこで終える。
- `exposed` の間は向きを変えず、撃たない。
- 走っている間に機体の円と中ボスの円（`radius` 2.5 + 機体の半径）が触れたら、その突進で1回だけ（`rammed`）`stepWarden` が `ram`（走る向き）を返す。
- `stepEnemies` の `ramMech` が `charge.damage` を `damageMech` で引き（出来事 `damaged`）、機体を走る道に直角な向きの、機体のいる側へ `charge.push` m 押して壁と遮蔽の外へ出す（カットシーン中は押さない）。
- 突進はそのまま走り続ける。
- 段階3では、1回走り終えたら間を空けずに `charge.telegraph` のしゃがみからもう1回走り、`stage3.chargeChain` 回で終わる（`chainLeft` が残りの回数）。

## 迫撃砲

- `mortar` は `burstTelegraph` ののち `mortar.count` 発の `ShellState` を返す。
- 各弾は機体のまわり `mortar.spread` 以内に落ち、`mortar.warn` 秒の予告の輪を `src/view/hazards.ts` の `drawHazards` がそのまま描く。型は増やさない。

## 排熱（SB-2360）

- 自機が中ボスの背中側（自機への向きと中ボスの前 `-sin yaw, -cos yaw` の内積が `-BACK_DOT` 以下）で `vent.range` 以内に居る間、`ventT` を毎フレーム `dt` だけ増やす。
- 背中側でない・`vent.range` より遠い・`exposed > 0` のフレームは 0 に戻す。
- `ventT` が `vent.after` 以上になったあと、次に行動を選ぶとき（`burstRest` が明けたとき）に、突進・迫撃砲より先に `vent` を選ぶ。三連射・突進・迫撃砲・よろけの途中では割り込まない。
- `vent` は `vent.telegraph` 秒の予兆のあと、背中を向いた半角 `vent.halfAngle` 度・距離 `vent.range` の扇の中に居る自機へ1回だけ、`vent.damage` の装甲と、中ボスから離れる向きへ `vent.push` m の押しを与える（歩兵・味方機には与えない）。
- 扇の外・遠くに居れば爆風は外れる。そのあと `vent.rest` 秒休み、三連射に戻る。
- 吹いたフレームに `stepWarden` は `vent`（扇の中に居て当たるか `hit` と、中ボスから自機への地面の向き）を返し、`stepEnemies` の `ventMech` が出来事 `wardenVent` を出す。
- `hit` のときだけ `damageMech` で装甲を引き（出来事 `damaged`）、突進の押しと同じく壁と遮蔽の外へ出す（カットシーン中は押さない）。
- 見た目は、予兆の間は背中の放熱板が突進の赤い帯と同じ `SHELL_LAND_COLOR` で光り、当たったフレームは `src/view/play.ts` が小さい爆風を出す。

## 突撃型の呼び出し

- 段階2に入ったフレームに `M1_WAVE_ENEMY['warden-adds'] = ['assault', 'assault']` と `map.spawns['warden-adds']`（中庭の左右の扉 x −22・22, z −95）で2機を1回だけ出す（`spawnWave` と同じ形。`called` で1回にする）。

## 装甲（`wardenDamageMul`）

- `wardenDamageMul(yaw, dx, dz, exposed, stage)`。`exposed` なら `backMul`。
- そうでなければ弾の水平の向きと中ボスの前（`-sin yaw, -cos yaw`）の内積が −0.5 以下なら正面（`stage` 3 は `stage3.frontMul`、それ以外は `frontMul`）、それ以外（横と背中）は `sideMul`（背中が2倍になるのは `exposed` の間だけ）。
- `flyBullet` が敵に当たったとき、`warden` だけこの倍率を掛けて `damageEnemy` に渡す（他の敵と目標の扱いは変えない）。
- 歩兵の援護と味方機の弾も `warden` には同じ向き・段階の倍率を掛け、さらに `allyDamageMul` を掛ける（撃った側から中ボスへの向きで、正面 0.25 × 0.05。段階3の正面は 0.6 × 0.05。歩兵12人だけで正面から撃つと倒すのに約40秒かかる値で、味方は正面を引きつけるだけにして、倒すのは自機にする）。

## 倒れる

- 体力 0 で `dying` を `dieSec` から数え、煙を出しながら低い姿になり、`dieSec` 後に `wardenDown`（`id`・`x`・`z`）を1回だけ出す。
- `enemyDown` は体力 0 のフレームに従来どおり出るが、`warden` のとき `drawPlay` はその場の小爆発を描かず、煙と `wardenDown` の大爆発に任せる。
- 音は `enemyDown` が `explosionSmall`（体力 0 の一撃）、`wardenDown` が `explosionLarge`（3秒後の大爆発）。
- 殴りは `MELEE_DAMAGE_MUL.warden`（0.0625、仮）でほとんど効かず、正面・背中の倍率は掛けない。
- `enemyBox` は倒れている3秒の間も残るが、`hp` 0 なので弾も FCS も当たらない。

## 乱数

- `stepWarden` の散らしと迫撃砲の落ちる所は既存の `stream('enemies')` から引く。新しい `StreamName` は足さない。

## 保存

- `EnemyState.warden` はチェックポイントと中断に入る。
- `SUSPEND_VERSION`（`src/logic/suspend.ts`）は、段階と連続の突進・味方への反応・排熱の `ventT` を足すたびに上げる（5章）。
- 戻したとき（`retryFromCheckpoint`・`restoreSuspend`）は、飛んでいた弾と予告の弾が消えるので、`restartWarden` が途中の三連射・突進・よろけ・迫撃砲・排熱を捨て、`burstRest` 休んでから選び直す。
- その形は `phase` `burst`・`burstLeft` 0・`chargeLeft` 0・`chainLeft` 0・`exposed` 0・`ventT` 0・`mortarT` は `mortarEvery`・`allyT` 0 にする。
- 体力・`stage`・`walkout`・倒れている途中・突撃型を呼んだか（`called`）はそのまま。
- 予告の残り時間は `GameModel` に持たず台本の `fired` の時刻と `script.time` から決まるので、中断をまたいでも `warnSec` の残りで中ボスが出る（灯りは画面を作り直すと消える）。

## 段階が変わるときの演出（`WARDEN_STAGE_FX`）

- `slowSec` 0.35 秒・`slowScale` 0.25 の短いスローを `game.slow` に立てる（より強いスローが走っていれば残す。確保の `applySecure` と同じ扱い）。
- 中ボスの位置に `blast`（`small`。`wardenDown` の `large` より小さい）を出し、その距離の揺れだけを足す（自機の近くの大きな爆発のような白い画面フラッシュは出さない）。
- 段階2では肩の迫撃砲が開く合図に、両肩から `shoulderSmoke` の煙を一度出す（爆発と同じ煙のプールを使う。高さ `shoulderLift`・横 `shoulderSide`）。
- 段階3では正面の装甲が剥がれ、`fragment` の板 `count` 枚（6）が体の `lift` の高さから `speed`・`up`・`gravity` で弧を描いて飛び、`life` 秒か地面に着いたところで消える（view だけ。1つの `InstancedMesh` で、走っていなければ描かない）。
- 無線は段階2が `m1.warden-stage2`「肩の砲が開いた、迫撃砲が来るぞ！」、段階3が `m1.warden-stage3`「装甲が剥がれた、今だ！」で、重さはどちらも `high`。ja・en 両方にある。

## テスト

- テストは `test/unit/warden.test.ts` ほか。
