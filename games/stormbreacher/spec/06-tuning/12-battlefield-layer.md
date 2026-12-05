# 戦場の層

本体の出撃と `#view-fx` は同じ層を出す。歩兵ドロイド・砲撃・煙・曳光弾・飛行機・砲弾穴を描く。
歩兵の援護射撃は敵の体力と動き・射撃に効き（「歩兵の援護射撃」）、本体では敵の射撃の一部が歩兵の体力を削って倒す（「歩兵の体力と敵の射撃」）。それ以外は見た目だけで、機体にも弾にも当たらない。

`#view-fx` は歩兵の体力も敵の歩兵への射撃も持たず、歩兵は着弾と分隊で即死する。本体では状態を `GameModel`（`battle`・`sectors`・`battleTune`）が持ち、`step` が回し、view は描くだけ。`#view-fx` は `buildBattle` が自分で状態を持つ。

値は `FX_TUNE`（段階 2）で、本体は `PLAY_BATTLE_TUNE`（`FX_TUNE` に `BATTLE_TUNE` の戦場の値だけを重ねたもの）を使う。`#view-fx` は `FX_TUNE`（歩兵ドロイド 300体・5秒おき・2m/s・分隊なし）を使う。

`BATTLE_TUNE` の戦場の値は次のとおり。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `BATTLE_TUNE.allies` | 20 | 体。本体の1波の歩兵ドロイド |
| `BATTLE_TUNE.allyWaves` | 10 | 秒おき。波の間隔 |
| `BATTLE_TUNE.allySpeed` | 3.5 | m/s。歩く速さ |
| `BATTLE_TUNE.allyDeathRate` | 0 | 毎秒の割合。理由のない抽選で倒れる兵（0 なので抽選では倒れない） |
| `BATTLE_TUNE.allyCatchGap` | 15 | m。機体より海側へこれだけ遅れると急ぐ |
| `BATTLE_TUNE.allyCatchMul` | 4 | 倍。`allyCatchGap` の2倍遅れたときの速さ |
| `BATTLE_TUNE.allySpawnBehind` | 60 | m。新しい波を機体のこれだけ後ろから出す |
| `BATTLE_TUNE.holdLossRate` | 0 | 毎秒の割合。待ち線で待つ兵が倒れる（`#view-fx` 用の仕組み） |
| `BATTLE_TUNE.holdLossRamp` | 0 | 待つ時間で `holdLossRate` が増える量 |
| `BATTLE_TUNE.holdLossMax` | 0 | `holdLossRate` の上限 |
| `BATTLE_TUNE.squads` | 2 | 隊。波のうち分隊の数 |
| `BATTLE_TUNE.squad` | 5 | 体。1隊の人数 |
| `BATTLE_TUNE.squadFallShare` | 0 | 割合。分隊のうち機銃座の手前で倒れる兵 |
| `BATTLE_TUNE.squadFallRadius` | 10 | m。分隊が倒れる機銃座からの距離 |
| `BATTLE_TUNE.shellFallRadius` | 10 | m。着弾が兵に当たる範囲 |
| `BATTLE_TUNE.shellFallShare` | 0.5 | 割合。範囲内の兵に当たる確率 |

`BATTLE_TUNE`・`PLAY_BATTLE_TUNE` の定義は src/data/tune.ts（`FX_TUNE` の隣。値のファイルは `src/data/tune.ts`）。

層の定義場所は `buildBattle` in src/view/battle/index.ts（描く。外から `BattleState` を受け取ったときは状態を持たず、`draw` で描くだけ）、`newBattle`・`stepBattle` in src/logic/battle.ts（進行）、`spawnWave`・`stepCrowd`・`fallNear`・`hurtNear` in src/logic/crowd.ts、`pickInfantry`・`fireAtInfantry` in src/logic/infantryFire.ts、`stepPlane` in src/logic/planes.ts、`scatterCraters` in src/logic/craters.ts。機銃座の場所は `M1_NEST_WAVE`（`b-emplacements`）の `map.spawns` から取る。

## 目次

- [歩兵ドロイド](12-battlefield-layer/01-infantry.md): 進行・追い付き・分隊・着弾・待ち線・陣取り
- [要塞の壁と門](12-battlefield-layer/02-walls.md): 歩兵が壁を回り、海の門を通る
- [歩兵の体力と被弾](12-battlefield-layer/03-infantry-combat.md): 敵の射撃・被弾の印・戦死の知らせ
- [歩兵の援護射撃](12-battlefield-layer/04-support.md): 待ち線の兵が敵を撃つ
- [区画](12-battlefield-layer/05-sectors.md): 掃討・確保・反撃・安定と、区画の値
- [野1の死守と援軍](12-battlefield-layer/06-last-stand.md): 持ちこたえて援軍を待つ
- [湧き続け](12-battlefield-layer/07-trickle.md): 区画の奥から敵を出し続ける
- [予備兵力](12-battlefield-layer/08-reserve.md): 増援と尽きたあとの細い補充
- [見た目と状態](12-battlefield-layer/09-presentation.md): 味方の土地・前線・乱数・描く回数
