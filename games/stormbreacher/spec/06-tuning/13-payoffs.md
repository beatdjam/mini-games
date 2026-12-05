# 節目（突破の手応え）

M1 の節目は3つで、線1の爆破（`line1-open`）、線2の爆破（`line2-open`）、トーチカ2基目が落ちた瞬間（cp1）である。トーチカ1基目にも小さめの決めを入れる。決めは大きな爆発・一瞬の溜め・低い重い音・短い見出しで、そのあとの数秒に敵が下がる・味方がなだれ込む・砲撃が弱まる・前線が動くを置く。

定義は `PAYOFFS`・`PAYOFF_TUNE` in src/data/payoff.ts、`FRONT_TUNE` in src/data/front.ts、歩兵の待ち線の区画 `SECTOR_TUNE`・`M1_SECTORS` in src/data/sectors.ts、`PILLBOX_BREAK` in src/data/pillbox.ts、爆発の `bunkerSmall`・`bunker`・`breach` in src/data/boom.ts、音の `explosionHeavy` in src/data/sounds.ts。値はどれも仮。

## 契機（SB-2010）

- 台本の cue が `payoff` の動きを出す。`line1-open` は `breach`（旗 `line1-open`）、`line2-open` は `breach2`（旗 `line2-open`）、`pillbox1`（`destroyed` の `count: 1`）は `bunker1`、`cp1` は `bunker`（旗 `pillboxes-down`）。
- `payoff` は `logic/script.ts` が検証して出来事にし、`logic/game.ts` の `applyPayoff` が溜め・砲撃の凪・敵の後退を当てる。`payoff` の出来事は、線を開けた爆発か落ちた目標の中心を場所にする。

## 値

| 名前（`PAYOFF_TUNE`）             | 値         | 単位・意味                                                                                                                                                                  |
| --------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `slowSec` / `slowScale`           | 0.25 / 0.3 | s と割合。線1と2基目の溜めの長さ（実際の秒）と、その間の時間の進み                                                                                                          |
| `firstSlowSec` / `firstSlowScale` | 0.12 / 0.5 | s と割合。1基目の小さい溜め                                                                                                                                                 |
| `calmSec` / `calmMul`             | 4 / 2      | s と倍。敵の迫撃砲の間隔をこの秒の間その倍率にする                                                                                                                          |
| `headlineSec`                     | 1.3        | s。短い見出しを出す長さ                                                                                                                                                     |
| `cheerDelay`                      | 1          | s。爆発のあと、味方の歓声を無線の帯に出すまで待つ長さ                                                                                                                       |
| `holdDelay`                       | 4          | s。爆発のあと、線2の「迎撃が来る。障害物の手前で片付けてから進め」（`m1.line2-hold`）を出すまで待つ長さ。歓声が帯に出る1秒＋最低3秒（`RADIO_TUNE.minSec`）のあと |
| `retreatSpeed`                    | 1.35       | 倍。下がる敵の速さ（歩く速さに掛ける）                                                                                                                                      |
| `retreatHold`                     | 3          | s。次の遮蔽に着いてから留まる長さ                                                                                                                                           |
| `retreatArrive`                   | 1.5        | m。遮蔽に着いたと見る距離                                                                                                                                                   |
| `surgeAllies`                     | 12         | 体。節目で戦場の層に一度足す歩兵ドロイド                                                                                                                                    |

## 溜め

- `applyPayoff` が `game.slow`（残りの実際の秒 `left` と時間の割合 `scale`）を置く。`step` はそのフレームの世界の時間を `dt * scale` にし、`left` は実際の `dt` で減らすので、`slowSec` の間で必ず戻る。入力は止めない（機体も撃もその割合で進む）。
- `timeScale` を `src/app/play.ts` の `update` が描画の `dt` にも掛けるので、爆発・煙・戦場の層も同じ割合でゆっくり動く。
- チェックポイントと中断は `slow` も持ち、`SUSPEND_VERSION`（src/logic/suspend.ts）を上げる。

## 砲撃の凪

- `game.calm`（残り秒 `left` と間隔の倍率 `mul`）を置き、`stepHazards` が敵の迫撃砲（`barrage.kind === 'mortar'` と狙う迫撃砲）だけ間隔を `mul` 倍にする。砲台の副砲は弱めない。

## 爆発と崩れ

- 線1の爆破は `breach`、2基目のトーチカは `bunker`、1基目は `bunkerSmall` の爆発にする（`drawPlay`）。`bunker` は破片と煙の柱が多く、揺れも大きい。
- 揺れは `boomShakeAt` が距離で弱める。

| 名前            | 値               | 単位・意味                                          |
| --------------- | ---------------- | --------------------------------------------------- |
| `PILLBOX_BREAK` | 1.6 / 2.3 / 0.36 | s・m・rad。沈む秒数・沈む深さ・傾く角度（強く・速く） |

## 音

- `payoff` の出来事が `explosionHeavy`（低く長い爆発）を鳴らす。
- `m1.line1-cheer`（「線が開いた！続け！」）・`m1.line2-cheer`（「第二線も開いた！押し上げろ！」）と `m1.pillboxes-down`（「トーチカ沈黙！押し上げろ！」）は言語ファイルの無線で、`radio` の `delay` に `PAYOFF_TUNE.cheerDelay` を渡す。`queueRadio` がその秒まで帯に出さず、前の行が残っていればそのあとに出る。

## 短い見出し

- `HudModel.headline` が `m1.breach`・`m1.breach2`・`m1.bunker-down` を `PAYOFF_TUNE.headlineSec` の間だけ返し、`src/view/hud.ts` が画面の上の方に出す。時刻は台本の `fired` から読むので、チェックポイントで戻っても同じように出る。

## 前線

- `frontOf` が旗から `beach`・`line1`・`line2`・`pillboxes` のどれかを返す（`FRONT_TUNE` の z と `FRONT_HOLD` の待ち線）。旗はチェックポイント・中断に入るので、前線も戻る。HUD はレーダーに破線で描く。
- 歩兵の待ち線は戦線の区画で決まり（6章「戦場の層」）、この旗の前線とは別に動く。

## 戦場の層

- 歩兵ドロイド・区画・湧き続け・確保・反撃の値と動きは 6章「戦場の層」のとおり。`payoff` は前線の旗だけを動かす。

## 敵

- `applyPayoff` が、その線より海側（`fallback.lineZ` より +z）にいる生きている歩く敵（`static` でない敵）に、いちばん近い次の遮蔽の点 `EnemyState.fallback` と `fallbackHold` を置く。
- `stepEnemy` は着くまで mech に背を向けて走り、撃たず、着いたら向きを戻して `fallbackHold` の間そこに留まって撃つ。機銃座は固定なので下がらず、壊れていなければ撃ち続ける。

| 節目 | 下がる先                  |
| ---- | ------------------------- |
| 線1  | 線2の後ろ（z 58）         |
| 線2  | トーチカ線の後ろ（z -22） |
| cp1  | トーチカ線の後ろ          |

## 守備の崩れ（SB-2015）

- 持ち場の敵（6章「敵」の `post`）は `routeDefenders` が動かす。線1の爆破で `line1` の5体が、線2の爆破で `line2` の5体（線1から来て線2の後ろに着いた5体）が、cp1 で `pillbox` の5体が一斉に `post.next` へ走る。トーチカ1基目だけはその周り（`firstRout` の2体）だけが走る。
- 走る間は撃たず、着いた持ち場で隠れる/身を出すをやり直す。`PAYOFF_TUNE.retreatSpeed`・`retreatArrive` は歩く敵と共通。値の表は `DEFENDER_TUNE` in `src/data/defenders.ts`、調整は `#view-pillbox`・`#view-map` のパネル。

## 流れ

- 線1の爆破では、線1の向こうの持ち場の5体が一斉に線2の後ろへ走るので、下がる敵が画面に残る。線1の先は機銃座（線2の海側）が撃ち、機体が B に入ると `b-squad` が起きて近づくので、押し進む間の撃ち合いは途切れない。
- 線2の手前では味方機の援護射撃が機銃座を一時黙らせる（8章）。線2の爆破でも、その後ろの5体がトーチカ線の後ろへ走る。
- cp1 では、B の持ち場の5体（と線1・線2から来た10体）がトーチカ線の後ろへ下がる。持ち場の敵は幅 200m に散っているので、一度に見えるのは数体だけ。
