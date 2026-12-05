# 歩兵の援護射撃（SB-2240）

待ち線に着いた歩兵だけが撃つ（走っている兵は撃たない）。待ち線が無い（`sectorHold` の `held` が偽）ときは撃たない。撃つ兵は `min(着いた兵, SUPPORT_TUNE.shooters 12)` 人で、強さの係数は `f = clamp(着いた兵 / factorPer 12, minFactor 0.35, maxFactor 1.15)`。

1秒あたり `n × f / ((intervalMin 1.1 + intervalMax 1.7) / 2)` 発を、残り時間 `GameModel.supportT` に溜めて撃つ。

1発ごとに着いた兵から1人を `stream('support')` で選び（歩兵の波・砲撃の乱数列 `crowd` を動かさない）、その兵から `range` 以内の、生きていて `awake` で `dormant` でない一番近い敵を狙う（中ボス `warden` は眠らないので `awake` でなくても狙う。持ち場の守り兵は `holdOut` のときだけ。隠れている守り兵と眠っている機銃座、トーチカ `game.targets` は狙わない）。

当たると `ENEMIES[kind].hp × (damageBase 0.07 + damagePer 0.17 × f)` の体力を `damageEnemy` で減らし（倒れたら `enemyDown`）、`suppressSec` の制圧を置く。制圧の間は敵の撃つ間隔が `suppressFire` 倍に伸び（`enemy.wait` を `1/2.5` の速さで数える）、歩く速さが `suppressMove` 倍になる。機銃座も `stepEnemy` を通るので射撃が鈍り、持ち場の守り兵は `stepHolder` の待ちと歩きが鈍る。

中ボス `warden` には向きの倍率（正面 0.25 など）と `allyDamageMul` を掛け、`allyT` に撃った兵の位置を残して中ボスの向きを引きつける。曳光は出来事 `supportFire`（兵の位置 `from` と敵の胸 `to`）で、`src/view/play.ts` が `Battle.tracer` で兵の胸 1.2m から描く。

計算は `SUPPORT_TUNE` と `src/logic/support.ts` の純粋な `stepSupport` が持ち、`game.ts` の `stepBattleLayer` が `stepBattle` のあとに呼ぶ（カットシーン中・`downed`・クリア後は呼ばない）。

音は `src/view/sound.ts` が同じ出来事で `supportFire`（小さい小銃。兵の位置から。`SOUND_FRAME_LIMIT` で1フレーム2発までに間引く）を鳴らす。

値は `SUPPORT_TUNE`（すべて仮）。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `shooters` | 12 | 体。撃つ兵の上限 |
| `minFactor` | 0.35 | 強さの係数の下限 |
| `maxFactor` | 1.15 | 強さの係数の上限 |
| `factorPer` | 12 | 体。強さの係数 `f = clamp(着いた兵 / factorPer, minFactor, maxFactor)` の分母 |
| `intervalMin` | 1.1 | 秒。1人あたりの撃つ間隔の下限（`f` で割る） |
| `intervalMax` | 1.7 | 秒。1人あたりの撃つ間隔の上限（`f` で割る） |
| `range` | 57 | m。届く距離（スパイクの 240px を本家の縮尺に直した値） |
| `damageBase` | 0.07 | 的の最大体力に対する1発の割合（`damageBase + damagePer × f`。スパイクの `(2 + 5f) / 30` と同じ） |
| `damagePer` | 0.17 | 係数が足す割合（ダメージは `damageBase + damagePer × f`） |
| `suppressSec` | 2.6 | 秒。制圧の残り |
| `suppressFire` | 2.5 | 倍。制圧中の射撃の間隔 |
| `suppressMove` | 0.55 | 倍。制圧中の動く速さ |
