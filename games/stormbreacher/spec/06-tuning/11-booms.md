# 爆発

敵や物が壊れたとき・目標・地雷・迫撃砲の着弾・艇の爆破・海に落ちた砲弾を、火球 → 黒い煙の柱 → 破片 → 砂柱（海の上では水柱）で出す（SB-1340）。見た目だけで、当たり・体力・音は変えない。

定義は `BoomKind`・`BOOM_DEFS`・`BOOM_CAP`・`BOOM_LOOK`・`BOOM_SHAKE`・`boomShakeAt` in `src/data/boom.ts`（表）、`spawnBoom`・`drawBooms`・`buildBooms`・`clearBooms`・`removeBooms`・`boomCounts`・`freeSlot` in `src/view/boom.ts`（描く）、`feelBoom` in `src/view/feel.ts`（揺れ）。色は `BOOM_COLOR` in `src/data/colors.ts`。

## 種類

- `small`（敵・物が壊れる）・`large`（目標・地雷・迫撃砲の着弾・カットシーンの着弾）・`craft`（艇の爆破・沈む艇）・`water`（海に落ちた着弾。本体の着弾とカットシーンの着弾の両方で、z がマップの `maxZ` より先ならこれを使う）。
- 節目の爆発（`PAYOFFS[].boom` in src/data/payoff.ts）: `bunkerSmall`（1基目のトーチカが倒れる。`small` より少し大きく、壁の破片と砂ぼこり）・`bunker`（2基目のトーチカが倒れる。節目の大きな爆発）・`breach`（爆薬で線が開く。地上で一番大きく、穴が読めるだけ煙が残る。閃光の届く広さは爆薬の当たる広さ `CHARGE_TUNE.blastRadius` と同じ）。
- 表の行は火球（`radius`・`life`・`color`）、煙の柱（`count`・`rise`・`spread`・`size`・`grow`・`life`・`color`・`fade`）、破片（`count`・`speed`・`gravity`・`life`・`size`・`color`）、柱（`height`・`radius`・`life`・`color`）、揺れ（`shake`）を持つ。煙の寿命は `BOOM_DEFS` の `smoke.life` で決める。
- 値はどれも仮で、`#view-boom` で決める。粒ごとのばらつき・火球が縮み始める割合・破片の跳ね返り・柱が残る割合は種類に依らないので `BOOM_LOOK` に置く。

## 値

| 名前               | 値   | 単位・意味                             |
| ------------------ | ---- | -------------------------------------- |
| `BOOM_CAP.fire`    | 20   | 個。同時に描く火球                     |
| `BOOM_CAP.smoke`   | 520  | 個。同時に描く煙                       |
| `BOOM_CAP.debris`  | 560  | 個。同時に描く破片                     |
| `BOOM_CAP.column`  | 36 / 36 | 個。同時に描く砂柱 / 水柱          |
| `BOOM_DEFS.*.smoke.life` | 6〜12 | s。種類ごとの煙が残る長さ        |
| `SMOKE_EMIT`       | 1.6  | s。煙が地面を離れて柱になるまで        |
| 煙の不透明度       | 0.42 | 煙の球の不透明度                       |
| `BOOM_SHAKE.near`  | 10   | m。揺れが行の値になる距離              |
| `BOOM_SHAKE.far`   | 90   | m。揺れが 0 になる距離                 |
| `BLAST_LIFT.small` | 0.6  | m。平地に出す砂ぼこりの高さ            |

## 上限

- 粒は種類ごとに1つの `InstancedMesh`（火球・煙・破片・砂柱・水柱の5つ。名前は `sb-boom-fire` など）。
- 上限は `BOOM_CAP`（表）。空いている枠を先に使い（`freeSlot`）、全部埋まっているときだけ古いものから使い回す。出ていない種類は描かないので、爆発で増える描く回数は最大5。

## 煙と柱

- 煙は半透明で `depthWrite: false`。色は黒から灰へ変わる。煙は `SMOKE_EMIT` の間に少しずつ地面を離れ、柱になって上がる。
- 火球と閃光（`sb-boom-fire`）だけ `toneMapped: false` にして表の色をそのまま出し、煙・破片・柱はページのトーンマッピングを通す（ACES を通すと火球が暗くくすむため）。
- `spawnBoom` の z が海（マップの `maxZ` より先）なら水柱、そうでなければ砂柱。`water` はいつでも水柱。水柱の根元は渡された高さではなく、海面（`SEA_LEVEL` in `src/view/shore.ts`）に置く。

## 揺れ

- `boomShakeAt(kind, distance)` が `BOOM_SHAKE.near` で行の `shake`、`BOOM_SHAKE.far` で 0 になる（距離の2乗で弱まる）。本体は機体から、カットシーンはそのカメラからの距離で `feelBoom` に足す。カットシーンのカメラにも同じ揺れを足す。

## つなぐ所（`drawPlay`）

- `destroyed` は目標の箱の真ん中で `large`、`enemyDown` と `propDestroyed` はその場所で `small`、`shellLand` と `mineBlast` はその場所で、z が海なら `water`、そうでなければ `large`。
- `hit` は砂ぼこりを、`x` `z` の面の高さ（`blastFaceHeight`）に出す。敵や壁の側面に当たっても、砂ぼこりは空中に出ず、平地では `BLAST_LIFT.small` の高さのまま。
- 味方機の `allyDown` は `by` が `mortar` なら `shellBurst` と砂煙（`BLAST_DUST`）、`gun` なら砂煙（`HIT_DUST`）だけ。戦場の層の砲撃は `shellBurst` で出す。

## カットシーン（`drawCutscene`）

- `burst` は着弾点が海なら `water`、陸なら `large`、`sink` は艇の中ほどで `craft`。ランプの砂ぼこりは `spawnDust`。

## 確認用の入口 `#view-boom`

- 浜と海の境を固定カメラで見て、爆発の見た目と揺れを試す。
- 種類 `small`・`large`・`craft`・`water` のボタン（とキー 1〜4）でその種類を選んで出し、右上の調整パネル（`BOOM_DEFS.<種類>` の行）で「大きさ（火球の半径）」「煙の数」「煙の寿命」「揺れ」をその場で書き換える（保存しない。「値をコピー」で `BOOM_DEFS.large.fire.radius: 6.4` の形になる）。
- 今の値を文字で出し、`window.sbBoomReport()` が同じ値と粒の数・描く回数・三角形を JSON の文字列で返す。土の上は砂柱、海の上は水柱。
