# 8. 台本

ミッションの台本は「きっかけ → 動き」の行（cue）の並びで、`src/data/missions/<id>.ts` に置き、`src/logic/script.ts` が進める。台本は出来事を出すだけで、目標の文・無線の帯・地図の印・カットシーンはそれを読んで出す。`data/`・`logic/` は three も DOM も読まない。

## 台本の決まり

- どの cue も1回だけ発火する。時刻は `dt` で進む台本の秒で、`Date.now()` や実時間は使わない。
- `when`・`unless`（旗の一覧）を付けた cue も、発火は1回だけ。trigger が真でも条件が偽の間は発火せず、trigger と条件の両方が真になった最初のフレームで発火する。
- 始まりからの絶対の時刻は書かない。場所か物で区切り、その中の間合いだけ `after` で付ける。
- 迫撃砲・副砲の砲撃のような繰り返しは台本の動きにしない。敵や陣地の設定で持ち、台本は `spawn` と `flag` で始めたり変えたりする。
- 乱数は使わない（M1 の台本に要らない）。
- 種類は union 型と `Record<Kind, …>`。知らない種類や、一覧に無い id は `validateMission` が例外にする。無線の行のキーは `logic/` から言語ファイルを読めないので、テストで検査する。
- きっかけが条件を満たした cue は、無くなるまで同じフレームで続けて発火する（`after … 0` のため）。

## きっかけ

| `kind`          | 形                                       | 意味                                                                        |
| --------------- | ---------------------------------------- | --------------------------------------------------------------------------- |
| `start`         | `{ kind: 'start' }`                      | ミッションの始まり。最初の `stepScript` で発火する                          |
| `enter`         | `{ kind: 'enter', area }`                | プレイヤーが場所に入った                                                    |
| `destroyed`     | `{ kind: 'destroyed', targets, count? }` | 目標の物が壊れた。`count` を省くと全部、`count: 1` ならどれか1つ            |
| `blast`         | `{ kind: 'blast', ids }`                 | `ids` の爆破点のどれかが爆破されて、線の穴が開いた                          |
| `ashore`        | `{ kind: 'ashore' }`                     | 機体が艇を降りた（`mech.z` が `map.bounds.maxZ` 以下になった）              |
| `cleared`       | `{ kind: 'cleared', wave }`              | 出した波の敵が全部倒れた（M1 では使わないが、型と判定はある）               |
| `sectorSecured` | `{ kind: 'sectorSecured', sector }`      | 歩兵が区画を確保した                                                         |
| `after`         | `{ kind: 'after', cue, sec }`            | 別の cue が発火してから `sec` 秒後。`sec: 0` は同じフレームで続けて         |
| `flag`          | `{ kind: 'flag', name }`                 | 旗が立った（M1 では使わないが、型と判定はある）                             |
| `wardenDown`    | `{ kind: 'wardenDown' }`                 | 中ボスが倒れて爆発した                                                       |
| `fortressDown`  | `{ kind: 'fortressDown' }`               | 要塞の爆薬が爆発した（`fortressBlast` が送る）                               |

`ashore` は本体の `step` が一度だけ渡す。`sectorSecured`・`wardenDown`・`fortressDown` は本体の出来事を `sendToScript` で受ける（SB-2318・SB-1860）。

場所は四角で持つ（`{ x, z, w, d }`。中心と、x の幅・z の奥行き m）。

`when`・`unless` は `Cue` の省略できる項目で、trigger の種類ではない。

- `when: ['a', 'b']` は a と b の両方が立っているとき、`unless: ['c']` は c が立っていないときだけ発火する。両方付けたら、両方を満たすときだけ。
- 旗の名前は `MissionDef.flags` に並べる。`validateMission` が `when`・`unless`・`flag` の trigger・`flag` の action の名前をすべてその一覧と照らし、無い名前は例外にする（打ち間違いを読み込みで気づくため）。
- `start` の cue に `when`・`unless` を付けると、時刻 0 からその条件が満たされるのを待ち、満たされた最初のフレームで1回だけ発火する（条件のない `start` は時刻 0 の1フレームだけ）。
- 旗は立つだけで消えない（`ScriptState.flags` は足すだけ）。そのため `unless` は、旗が「まだ立っていない」間にだけ発火できる cue を作る。

## 動き

| `kind`       | 形                                                        | 意味                                       |
| ------------ | --------------------------------------------------------- | ------------------------------------------ |
| `objective`  | `{ kind: 'objective', id }`                               | 目標を書き換える                           |
| `radio`      | `{ kind: 'radio', line, delay?, callout? }`               | 無線の1行（言語ファイルのキー）            |
| `spawn`      | `{ kind: 'spawn', wave, dormant? }`                       | 敵の波を出す（中身はマップの側で決める）   |
| `wake`       | `{ kind: 'wake', wave }` または `{ kind: 'wake', enemy }` | 眠っている敵を起こす                       |
| `ally`       | `{ kind: 'ally', id, path }`                              | 味方の台本（6章「台本の味方の機体」）      |
| `allyMove`   | `{ kind: 'allyMove', id, path }`                          | すでに出ている味方の機体の道を差し替える   |
| `suppress`   | `{ kind: 'suppress', id, wave, sec }`                     | 味方機の援護射撃                           |
| `wardenWarn` | `{ kind: 'wardenWarn' }`                                  | 中ボスの予告の合図                         |
| `cutscene`   | `{ kind: 'cutscene', id }`                                | カットシーンに入る                         |
| `checkpoint` | `{ kind: 'checkpoint', id }`                              | 台本の状態を深いコピーで残す               |
| `flag`       | `{ kind: 'flag', name }`                                  | 旗を立てる（旗は立つだけで消えない）       |
| `map`        | `{ kind: 'map', mark, on }`                               | 戦況の地図の印を出す・消す                 |
| `payoff`     | `{ kind: 'payoff', id }`                                  | 節目の決め                                 |
| `end`        | `{ kind: 'end', result }`                                 | ミッションの終わり（`result` は `'cleared'`） |

### `radio`

`delay` の秒だけ帯に出すのを待つ（節目の歓声）。`callout` は、プレイヤーに動いてほしい行に付ける短い指示の言語キー（`m1.callout.*`。SB-2028）。その行が帯に出ている間、画面の中央から `--ring` だけ上にも出る。

### `spawn` と `wake`

- `spawn` は敵の波を出す（中身はマップの側で決める）。`dormant: true` は眠ったまま置き、`wake` まで `notice` では起きない。
- `wake` は眠っている敵を起こす。波の名前ならその波の生きている敵を全部、`enemy` なら id の1体だけ。倒れている敵は起こさない。

### `ally` と `allyMove`

- `ally` は味方の台本で、本体は味方の機体を出す（6章「台本の味方の機体」）。`path` は道の名前か `HolePaths`（最初に爆破した点の穴で道を選ぶ）。倒れる場所の指定（fate）は無い（SB-2303）。
- `allyMove` はすでに出ている味方の機体の道を、次の道に差し替える（`id` は `allies` の名前、`path` は `paths` の名前か `HolePaths`）。

### `suppress`

`suppress` は味方機 `id` の援護射撃（SB-2020）。`wave` の生きている機銃座の次の連射を `sec` 秒待たせ、その間は撃たない。体力・起こしたかは変えない。

- 黙らせるのは `EnemyState.wait`・`burstLeft` で、見せるための `GameModel.cover` を足す（SB-2024）。
- `suppress` の間、`stepCover` in `src/logic/game.ts` が `COVER_TUNE.fireEvery` ごとに生きている機銃座を1基ずつ順に選び、出来事 `coverFire`（撃つ側 `x,y,z`・機銃座 `tx,ty,tz`）を出す。
- 撃つ側は `COVER_TUNE.allyRange` 以内でいちばん近い生きている味方機、いなければ機銃座の `seaDist` 海側（左右に `seaSpread`）。
- `drawCoverFire` in `src/view/play.ts` が `Battle.tracer` で曳光弾を飛ばし、着くころに火花と砂ぼこりを機銃座の上に出す。
- 黙っている間は `drawNestSmoke` が機銃座ごとに煙を出し、窓が終わると消える（撃ち直しの合図）。
- 窓が終わる `COVER_TUNE.warnBefore` 秒前に、無線 `m1.line2-ammo`（「味方機の弾が切れる。急げ」）を `radioQueue` に積む。窓の間は毎秒 `coverFire` が出て、終わると出ない。
- 見た目だけで、当たり判定とダメージは `suppress` のまま。値は `COVER_TUNE` in `src/data/allies.ts`（仮）。テストは `test/integration/rhythm.test.ts`。

### `wardenWarn`

`wardenWarn` は中ボスの予告の合図（SB-2318）。本体が出来事 `wardenWarn`（陸側の門の位置と `WARDEN_INTRO.warnSec`）にし、画面が門の上の灯りを回し、音が警報（`shellWarn` を使い回す）を鳴らす。

### `payoff`

`payoff` は節目の決め（SB-2010・SB-2020）。`id` は `PAYOFFS` の名前（`breach`・`breach2`・`bunker1`・`bunker`）で、溜め・砲撃の凪・敵の後退を本体が当て、見出しと前線は旗から読む。

### `cutscene`

`cutscene` はカットシーンに入る。`CUTSCENE_SEC` の秒だけ経つか、読み飛ばすまで、カットシーン中の状態にする。

### `checkpoint`・`flag`・`map`・`end`

- `checkpoint` は台本の状態を深いコピーで残す（詳しくは「チェックポイント」）。
- `flag` は旗を立てる。旗は立つだけで消えない。
- `map` は戦況の地図の印を出す・消す。
- `end` はミッションの終わり（`result` は `'cleared'`）。

### カットシーンの長さ

| カットシーン      | 秒  |
| ----------------- | --- |
| `landing`         | 12  |
| `wave2-sinks`     | 6   |
| `beach-held`      | 8   |
| `fortress-blast`  | 10  |

`CUTSCENE_SEC` in `src/data/script.ts`。値は仮。カットシーンの中でも台本の時間は進み、`after` の秒は数える。

### 道の選び方（`HolePaths`）

`HolePaths` は `{ lines, paths }`。`lines` は道が渡る線ごとの爆破点の id の列（渡る順）、`paths` は各線で最初に爆破された点の id を `+` でつないだ key から道の名前への表。`validateMission` は全組み合わせの key と、指す道の名前を確かめる。

まだ爆破されていない線は、その線の先頭の id で道を選ぶ（dev とテストのための逃げ道。本編の cue はその線の爆破後にしか出ない）。

### 無線の並び

無線が重なったら、順番に積んで1行ずつ出す。1行は最低 `RADIO_TUNE.minSec`（3 秒）出す（画面の側の決まり）。

- `RADIO_TUNE.maxPending` を超えたら、待っている中でいちばん軽くて古い行を捨てる。新しい行のほうが軽ければ新しい行を捨てる。
- 重さと捨てる決まりは「HUD の無線」。

### 浜の脅威の予告

その出撃で初めて敵の迫撃砲の着弾予告（`shells` に入る）が出たフレームに無線 `m1.threat-mortar`（ja「迫撃砲だ。散れ」／en「Mortar fire. Spread out」）を、初めて機銃の巣（`emplacement`）が掃射を始めたフレームに `m1.threat-gun`（ja「機銃だ。遮蔽から出るな」／en「Machine gun. Stay behind cover」）を、`queueRadio` で1回ずつ積む（SB-2311）。

どちらも台本の cue ではなくゲームの出来事で、言ったかは `threatMortarCalled`・`threatGunCalled` に持つ（チェックポイントと中断に入る）。

### 報酬

報酬は扱わない。ミッションの終わりでまとめて決める。

## M1「強襲上陸」の cue

M1 の台本は `src/data/missions/m1.ts` に置く。場所は手書きのマップ `M1B_HAND`（奥行き 470m・幅 200m、z −300〜170）に合わせた座標で、+z が海（マップの形と目標の座標は9章「マップ」）。

### 導入と浜（SB-2303）

| cue      | きっかけ | 動き                                                                                                                                                                                             |
| -------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `intro`  | `start`  | `cutscene landing`・`ally buddy beach-run`・`ally cover-b1 b1-wait`・`ally cover-b2 b2-wait`・`ally cover-b3 b3-wait`・`ally gunner gunner-wait`（5機は両隣の艇の甲板に乗って導入から出て、操作を渡されると艇を降りる。倒れる指定は無く、倒れるかどうかは敵の弾で決まる） |
| `beach`  | `after intro 0` | `objective reach-pillboxes`・`spawn beach-mortar`（狙う迫撃砲も始まる）・`spawn b-emplacements dormant`（機銃座6基を眠ったまま置く）                                                                |
| `ashore` | `ashore` | `wake b-emplacements-1`（一番手前の機銃座1基を起こす。味方は導入の終わりにすでに自分のランプを降り始めている）                                                                                   |

### 線1

| cue          | きっかけ            | 動き                                                                                                                                                                                                                                                       |
| ------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `line1-open` | `blast l1-a / l1-b` | `payoff breach`・`flag line1-open`・`allyMove cover-b1 B1_WAYS`・`allyMove cover-b2 B2_WAYS`・`allyMove cover-b3 B3_WAYS`・`allyMove gunner GUNNER_WAYS`（線1の最初の穴を通る道へ進ませる）・`radio m1.line1-cheer`                                     |
| `pillboxes`  | `enter b-line`      | `objective break-pillboxes`・`spawn b-squad`・`wake b-emplacements`（残り5基を起こす）・`radio m1.depot-hint`（`gunner` は出さない。線1の爆破で動く）                                                                                                      |

### 線2（SB-2044）

| cue               | きっかけ               | 動き                                                                                                                                                                                                                                                                                            |
| ----------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `line2-approach`  | `enter line2-approach` | `suppress cover-b2 b-emplacements 9`（味方機の援護射撃。機銃座が9秒黙る）・`radio m1.line2-support`（指示 `m1.callout.line2-support`。窓が終わる2秒前に `m1.line2-ammo` が出る（指示 `m1.callout.line2-ammo`））                                                                                    |
| `line2-open`      | `blast l2-a / l2-b`    | `payoff breach2`・`flag line2-open`・`allyMove cover-b1 C1_WAYS`・`allyMove cover-b2 C2_WAYS`・`allyMove cover-b3 C3_WAYS`（線2の最初の穴を通ってトーチカ線の手前の投稿へ）・`radio m1.line2-cheer`・`radio m1.line2-hold`（指示 `m1.callout.line2-hold`。歓声のあと `PAYOFF_TUNE.holdDelay` 秒後。「迎撃が来る。障害物の手前で片付けてから進め」）（近い点でも遠い点でも開く。味方機の道は最初に爆破した点で決まる） |

### 集積所と砲撃（SB-2046）

| cue             | きっかけ                                            | 動き                                                                                                                                                             |
| --------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shelling-start`| `after cp1 10`                                      | `spawn shelling`（砲撃が始まる。問いはない）                                                                                                                     |
| `depot-guard`   | `enter depot-approach`（`unless depot-down`）       | `spawn depot-guard`・`map depot on`                                                                                                                             |
| `depot`         | `destroyed depot`                                   | `flag depot-down`・`radio m1.depot-down`                                                                                                                        |
| `pillbox1`      | `destroyed pillbox-1, pillbox-2`（どれか1つ）       | `payoff bunker1`（1基目だけの小さい決め）                                                                                                                       |
| `cp1`           | `destroyed pillbox-1, pillbox-2`                    | `radio m1.pillboxes-down`・`flag pillboxes-down`・`payoff bunker`・`checkpoint cp1`・`allyMove cover-b1/b2/b3 c-front-1/2/3`（C の前、機体の通り道の先の投稿へ） |

`cp1` の動きは無線 → 旗 → チェックポイントの順で、チェックポイントのコピーは cue の全部の動きの後に取るので、旗 `pillboxes-down` もコピーに入る（8章「チェックポイント」）。

味方の `allyMove` はチェックポイントの後に置いてあるが、同じく全部の動きの後にコピーを取るのでコピーに入り、やり直しで同じ道を二度走らない。旗は段階3の歩兵ドロイドの前進（s3-3）が読む。

### 要塞の門と中庭（SB-2045・SB-2051・SB-2300・SB-2318）

| cue                  | きっかけ                                                                 | 動き                                                                                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fortress-gun-wake`  | `enter fortress-approach`                                                | `flag fortress-gun-awake`（要塞の機関砲のシャッターが開き、撃ち始める）・`radio m1.fortress-gun-wake`                                                                                                                                  |
| `fortress-gate`      | `enter fortress-gate`                                                    | `checkpoint cp2`・`objective stop-fortress-gun`・`radio m1.fortress-gate`・`spawn fortress-drop`（壁の上の3体を機体の後ろに降らせる）                                                                                                  |
| `gate-open`          | `destroyed fortress-gun`                                                 | `radio m1.gate-open`・`allyMove cover-b1/b2/b3 yard-run-1/2/3`（海側の門のシャッターが巻き上がり、中庭へなだれ込む）                                                                                                                   |
| `fortress-yard`      | `enter fortress-yard`                                                    | `radio m1.fortress-yard`・`radio m1.yard-trap`・`spawn yard-1`・`assist ['yard-1','yard-2','yard-3']`・`allyMove cover-b1/b2/b3 yard-cover`（三方から囲まれ、生き残った味方機が門で撃ち始める）                                      |
| `yard-drop`          | `after fortress-yard 6`                                                  | `spawn yard-2`（中庭の奥から2機）                                                                                                                                                                                                      |
| `yard-gate`          | `cleared yard-1`                                                         | `flag yard-1-clear`・`spawn yard-3`（海側の門の脇から2機、退路を塞ぐ）                                                                                                                                                                  |
| `yard-2-clear`       | `cleared yard-2`                                                         | `flag yard-2-clear`                                                                                                                                                                                                                     |
| `yard-3-clear`       | `cleared yard-3`                                                         | `flag yard-3-clear`                                                                                                                                                                                                                     |
| `yard-clear`         | `flag yard-3-clear`（`when yard-1-clear / yard-2-clear / yard-3-clear`） | `radio m1.yard-clear`（3波を片付けた。中ボスはまだ出ない）                                                                                                                                                                             |
| `yard-secured`       | `sectorSecured yard`                                                     | 動作なし（歩兵が中庭を確保した時刻を、予告の待ちの起点にする）                                                                                                                                                                          |

### 中ボスと要塞の爆破（SB-1850・SB-1860・SB-2044・SB-2307）

| cue              | きっかけ                                                 | 動き                                                                                                                                                                                                                                                                    |
| ---------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `warden-warn`    | `after yard-secured WARDEN_INTRO.warnDelay`              | `wardenWarn`（陸側の門の上の灯りと警報。`WARDEN_INTRO.warnSec` のあいだ）・`radio m1.warden-warn`（「門の向こうに大物だ！」。重さ `high`）                                                                                                                              |
| `warden-out`     | `after warden-warn WARDEN_INTRO.warnSec`                 | `radio m1.warden`・`spawn warden`（陸側の門から中ボスが出る。出るとき自機を向く）・`allyMove cover-b1/b2/b3 yard-front-1/2/3`（中庭の真ん中へ）                                                                                                                        |
| `fortress-bomb`  | `wardenDown`                                             | `objective bomb-fortress`・`radio m1.bomb-armed`（陸側の壁に仕掛けられる）                                                                                                                                                                                              |
| `fortress-down`  | `fortressDown`                                           | `flag fortress-down`・`cutscene fortress-blast`・`checkpoint cp3`・`objective silence-battery`・`spawn battery`（爆発で壁が崩れ、奥の超重砲が目標になる）・`allyMove cover-b1/b2/b3 field-run-1/2/3`（壊れた陸側の門を抜けて砲台の手前の野原へ）                         |
| `fortress-out`   | `enter fortress-out`                                     | `radio m1.get-out`（cp3 と目標と砲台の波は `fortress-down` へ移した）                                                                                                                                                                                                    |

### 砲台と弾薬庫（SB-2306）

| cue                  | きっかけ                                             | 動き                                                                                                                |
| -------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `gun1`               | `destroyed main-gun-1, main-gun-2`（どれか1つ）      | `radio m1.gun1-down`                                                                                                |
| `shutter`            | `destroyed main-gun-1, main-gun-2`（全部）           | `flag shutter-open`                                                                                                 |
| `magazine-front`     | `front magazine`（手前の区画が `stable`）            | `objective plant-magazine`                                                                                          |
| `magazine-planting`  | `plant magazine-charge`（進みが 0 より大きい最初のフレーム） | `radio m1.magazine-planting`                                                                                |
| `magazine-armed`     | `planted magazine-charge`                            | `radio m1.magazine-armed`                                                                                           |
| `win`                | `destroyed magazine`                                 | `cutscene beach-held`・`end cleared`                                                                                |

### 場所と名前

`b-line` は中心 z 135・奥行き 30（z 120〜150）、`line2-approach` は中心 z 91・奥行き 18（z 82〜100、線2の近い点の手前。ここに入ると味方機の援護射撃が始まる）、幅はどれも 200。

- `depot-approach` は中心 (77.5, −40)・幅 35・奥行き 40（x 60〜95・z −60〜−20。右の崖下、集積所へ下りる窪地）。
- `fortress-approach` は中心 (0, −61.5)・幅 70・奥行き 13（z −68〜−55、海側の門の手前）。
- `fortress-gate` は中心 (0, −65)・幅 14・奥行き 10（x −7〜7・z −70〜−60、海側の門）。
- `fortress-yard` は中心 (0, −98)・幅 58・奥行き 48（z −122〜−74、三方の壁の内側）。
- `fortress-out` は中心 (0, −140)・幅 70・奥行き 20（z −150〜−130、陸側の門を抜けた野）。

マップに置く目標の一覧と座標は9章「マップ」。

| 種類 | 名前 |
| ---- | ---- |
| 波   | `beach-mortar`・`b-squad`・`b-emplacements`・`depot-guard`・`shelling`・`fortress-drop`・`yard-1`・`yard-2`・`yard-3`・`warden`・`warden-adds`・`battery` |
| 旗   | `depot-down`・`line1-open`・`line2-open`・`pillboxes-down`・`fortress-down`・`shutter-open`・`yard-1-clear`・`yard-2-clear`・`yard-3-clear` |
| 目標 | `reach-pillboxes`・`break-pillboxes`・`stop-fortress-gun`・`bomb-fortress`・`silence-battery`・`plant-magazine` |
| 印   | `depot` |
| 味方 | `buddy`・`cover-b1`・`cover-b2`・`cover-b3`・`gunner` |

道は `beach-run`・`b1-wait`・`b2-wait`・`b3-wait`・`gunner-wait`・`b1-run-l1a`・`b2-run-l1a`・`b3-run-l1a`・`b1-run-l1b`・`b2-run-l1b`・`b3-run-l1b`・`gunner-run-l1a`・`gunner-run-l1b`・`c1-run-l2a`・`c1-run-l2b`・`c2-run-l2a`・`c2-run-l2b`・`c3-run-l2a`・`c3-run-l2b`・`boss1-run`・`boss2-run`・`boss3-run`・`yard-cover`。

道の座標は `M1` の `paths`（`MissionDef`）に置く。

| 道 | 点（x, z） |
| -- | ---------- |
| `beach-run` | (-13.3,177)・(-13.3,170.2)・(10,166)・(24,156)・(44,156)・(44,151) |
| `b1-wait` | (-12,177)・(-12,170.2)・(0,166)・(24,156) |
| `b2-wait` | (-10.7,177)・(-10.7,170.2)・(-5,164)・(20,156) |
| `b3-wait` | (10.7,177)・(10.7,170.2)・(20,164)・(28,156) |
| `gunner-wait` | (13.3,177)・(13.3,170.2)・(47,154) |
| `b1-run-l1a` | (24,156)・(-48,156)・(-55,146)・(-55,106)・(-48,106)・(0,110)・(20,110) |
| `b2-run-l1a` | (20,156)・(-48,156)・(-55,146)・(-55,122)・(0,122)・(30,118) |
| `b3-run-l1a` | (28,156)・(-48,156)・(-55,146)・(-55,122)・(0,122)・(40,126)・(55,129) |
| `b1-run-l1b` | (24,156)・(36,156)・(40,150)・(40,122)・(20,120)・(20,110) |
| `b2-run-l1b` | (20,156)・(36,156)・(40,150)・(40,122)・(30,118) |
| `b3-run-l1b` | (28,156)・(36,156)・(40,150)・(40,122)・(55,129) |
| `gunner-run-l1a` | (47,154)・(47,158)・(-48,158)・(-55,146)・(-55,106)・(-48,106)・(-30,106)・(0,120)・(45,112) |
| `gunner-run-l1b` | (47,154)・(40,146)・(40,122)・(45,112) |
| `boss1-run` | (0,6)・(35,-4)・(35,-20)・(35,-30)・(35,-46)・(35,-58)・(20,-60)・(0,-62)・(0,-68)・(0,-95) |
| `boss2-run` | (-7,1)・(-7,8)・(35,-4) から同じ道を通って (0,-95) |
| `boss3-run` | (45,9)・(35,9)・(35,-20) から同じ道を通って (0,-95) |

`beach-run` の最初の2点が左舷の艇の甲板とランプの下、残りは z 154 の低い壁を避ける。終わりの (44,151) が元の `beach-mid`。

- `b1-wait`・`b2-wait`・`b3-wait` で3機は線1の海側で待つ。`gunner` は `gunner-wait` で4機と待つ。
- 甲板とランプの下の点は仮（艇の寸法は `CRAFT_TUNE`。両隣の艇の中心は x −12 と 12、甲板の3機は 1.3m 間隔）。
- 線1の道は最初の穴で選ぶ。l1-a（x -55）は `b1-run-l1a`・`b2-run-l1a`・`b3-run-l1a`、l1-b（x 40）は `b1-run-l1b`・`b2-run-l1b`・`b3-run-l1b`。
- `gunner-run-l1a`・`gunner-run-l1b` は終わりが元の `b-mid`。
- C への道は線2の最初の穴の x（l2-a は -10、l2-b は 50）で決まり、投稿（`cover-b1` は (20,110)、`cover-b2` は (30,118)、`cover-b3` は (55,129)）から (0,98)・(l2x,98)・(l2x,58) を通る（(30,110) の残骸と (20,104) の塊を海側でよける。`cover-b3` だけは (20,118) を先に通る）。
- 穴を抜けたあとは、l2-a は `cover-b1` が (0,44)・(0,20)・(0,6)、`cover-b2` が (0,44)・(0,20)・(-7,6)・(-7,1)、`cover-b3` が (40,46)・(40,20)・(45,9) へ、l2-b は (10,40)・(0,20)（c1・c2。c2 はさらに (-7,6)・(-7,1)）と (40,46)・(40,20)（c3）を通って C の投稿へ走る（(30,54) の塊、(10,44) の塊、(0,0) の塊、(45,3) の残骸を避ける）。
- (35,-4) は、沈んだ pillbox-2 の箱（x 16〜28・z −19〜−11）を避けて x 35 の開けた所へ出る点。ボスの道は C の x 35 の突破口から海側の門（x 0, z −68）を抜けて中庭（x 0, z −95）へ入る。座標は仮。

## 集積所（道の上の目標）

弾薬庫は道の上の普通の目標で、問いも選択も損耗も無い（SB-2046）。cp1 の10秒後に `shelling-start` が砲撃を始める。寄り道の選択は無い（SB-1820）。

- 守り: 右の `depot-approach`（x 60〜95・z −60〜−20）に入ると、cue `depot-guard` が `depot-guard`（量産機3・機銃座1）の波を出し、`depot` の印を地図に出す。入る時が cp1 の前でも後でも同じ。
- `depot` を壊すと `depot-down` が立つ（立った後は入っても出ない）。効くのはこの旗だけで、入っただけでは弱くならない。
- 通り過ぎる道: 壊さずに要塞へ進んでもよい。何も失わず、要塞の門（`fortress-gate`）は機関砲を倒すと開く（SB-2300。旗は待たない）。味方機の `cover-b3` も倒れない。
- `depot-down` の効き: `BARRAGES.shelling` の間隔が1.6倍（`slow`）、弾薬庫の報酬 2,000cr が付く。沈む艇の数は L10、中庭の援護は L5。報酬の式は変えない。
- 台本の仕組みで残したもの: action `rearm`（area に入った記録を忘れる。今の M1 は使わない）と、cue の `when`・`unless`。ほかの場面で使える。
- 値: `DEPOT_CHOICE_TUNE` in `src/data/fortress.ts`（`shellingSec` 10。仮）。`#view-breach` の調整パネルで触る。

## チェックポイント

- `checkpoint` は台本の状態を深いコピーで残す。コピーを取るのは、その cue の動きを全部当て終わってから（M1 の `fortress-gate` は cp2 のあとに味方機の次の道を出すので、途中で取ると戻したときに出ない）。
- コピーの `cutscene` は null にする（`fortress-down` はカットシーンのあとに cp3 を取るので、そのまま戻すと `fortress-blast` を再生してしまう）。保存しない項目はチェックポイント自身だけで、前のチェックポイントを入れ子にしない。
- `restoreCheckpoint` は最後のチェックポイントの深いコピーを返す。取った時点より後の cue は発火していない状態に戻る。戻した状態も同じチェックポイントを持つので、戻ったあとにまたやられても同じ所へ戻れる。
- `checkpointReplay` は、戻したあとに画面を組み直す出来事（今の目標、出ている地図の印、出してまだ倒していない波）を返す。状態は出した波を `spawned` に持つ。
- 報酬はチェックポイントで確定しない（ミッションの終わりでまとめて決める）。

### 本体のチェックポイントとやり直し

台本が `checkpoint` を出すと、本体も自分の状態を残す。やられたら、そこからか最初からやり直せる。定義場所は `GameSnapshot`・`retryFromCheckpoint`・`restartGame` in src/logic/game.ts。

- 取る所: `applyScriptOut` が、そのフレームの台本の出来事を全部当て終えたあとに、`checkpoint` の出来事があれば `GameModel.checkpoint` に深いコピー（`structuredClone`）を取る。cue の `spawn` が同じフレームにあっても、出した敵がコピーに入るため。
- コピーの形: `GameSnapshot` は `GameModel` から保存しない項目を除いたもの + 取った id。除く項目は `events`（空）・`bullets`（飛んでいる弾は持ち越さない）・`checkpoint`（入れ子にしない）・`battle`・`battleTune`（戦場の層。区画の待ち線から作り直す）。
- 項目を足したときは、除く項目に書かない限りコピーされる。区画 `sectors` はコピーに残る。`map` と `mission` は書き換えない定義なので、コピーせず同じものを指す。
- 爆破点 `blasts`・仕掛けた爆薬 `charges`（導火線の残り）・長押しの途中 `plant` もコピーに残る（SB-1500）。要塞の爆破で崩れた物 `brokenProps` も残り、戻すと壁は崩れたまま（SB-1860）。
- `retryFromCheckpoint(game)` は、コピーをもう一度深くコピーして新しい `GameModel` を返す（元は変わらない）。
  - 戻る: 機体の位置・時計・敵（波は出し直さない）・目標・壊せる物・台本（`restoreCheckpoint` と同じ中身）・無線（今出している行 `radio` と、その次に出す列 `radioQueue` を同じ順で戻す）。
  - 戻る: 味方の機体 `allies`（走っている位置・足元の高さ `y`・道と次の点・叫んだか `called`・落ちた印。取ったときが走っている途中なら、そこからまた走って落ちる）。
  - 戻る: 爆破点 `blasts`・仕掛けた爆薬 `charges`（導火線は取ったときの残りから続く）・長押しの途中 `plant`（そこから押し続けると仕掛かる）・狙う迫撃砲 `aimed`（`anchor`・`still`）・崩れた物 `brokenProps`（壁は崩れたまま）。
  - 満タンに戻る: 装甲（`MECH_TUNE.armor`）、メインとサブの弾数と待ち（`M1_LOADOUT` の表）。`downed`・`cleared` は false、`fcs` は新しく、`aimTarget` は null、`bullets` と `shells` は空（着弾予告は持ち越さない）。
  - チェックポイントのまま: 砲撃 `barrages`・地雷 `mines`・砲台の状態（`shutters`・`battery`。機銃の待ちと動き出したか）・トーチカの状態（`pillboxes`。待ち `wait` はコピーのまま、予兆 `warn`・連射 `shots`・`shotWait`・制圧 `suppress` は 0 に戻す）。
  - `retries` は前の値 + 1（やり直した回数。修理費と弾の積み直しの請求は SB-210 が使う）。`checkpoint` は同じものを持つので、続けてやられても同じ所へ戻る。`events` は `{ kind: 'retried', from: <id> }`。
  - チェックポイントが無いときは例外。
- `restartGame(game)` は `newGame(game.map, game.mission, { battleTune: game.battleTune })` で最初から。`retries` は前の値 + 1、`events` は `{ kind: 'retried', from: null }`、`checkpoint` は null。

## 本体とのつながり

- 本体が台本に渡す入力: 壊れた目標の `destroyed`、入った場所の `enter`、爆破点の `blast`、機体が艇を降りたとき一度だけの `ashore`、波の敵が全部倒れたときの `cleared`、区画を確保したときの `sectorSecured`（区画の無い出撃では中庭の3つの旗が揃ったときに `yard` として渡す）、中ボスの爆発の `wardenDown`（出来事から1回）、要塞の爆薬の `fortressDown`（`fortressBlast` から）。
- 台本の出来事を本体が受ける所: `radio` は最後の1行を覚える、`spawn` は波の敵を出す、`ally` は味方の機体を出す、`allyMove` は出ている味方機の道を替える、`end` で出撃が終わる、ほかは出来事に残すだけ。
- 味方の機体が落ちたことは台本に返さない（台本の trigger に味方の種類が無い）。本体の出来事 `allyDown`（`id`・`x`・`z`・`by`）で画面に知らせる。
- 体力の無線は `allyCall`（`id`・`line`。被弾と、倒れたとき）で、これも画面には使わない（`queueRadio` が無線の列に積む）。
- M1 の `main-gun-1`・`main-gun-2`・`magazine` は `M1B_HAND` の要塞の先（z −235・−250）にあり、撃って壊すと台本に `destroyed` が渡る。
- `fortress-gate` は海側の門（x 0, z −68）、`fortress-yard` は三方の壁の内側、`fortress-out` は陸側の門を抜けた野（z −150〜−130）で、x 0 を歩いて門を抜けると入る。海側の門から台本の終わりまでは `test/integration/battery.test.ts` が入力で通す。
- カットシーンの間の入力と、カットシーンの画面は8章「カットシーンの演出」。

## カットシーンの演出

台本の `cutscene` の間、カメラの通り道・文・見た目の出来事・戦場の時計を止めるか（`holdsBattle`。`landing` だけが持つ）を表で持ち、上下に黒い帯を出して流す。

### 定義場所

- 表: `CUTSCENES` in src/data/cutscenes.ts
- 時刻から引く純粋な関数: `cutscenePose`・`keyPose`・`cutsceneLine`・`cutsceneEvents`・`cutsceneMech`・`cutsceneSail`・`cutsceneElapsed`・`sinkBlastZ`・`riderFall`・`hasCutscene` in src/logic/cutscene.ts
- 帯・カメラ・艇・着弾・砲台の崩れ・同乗者: `buildCutsceneView`・`drawCutscene` in src/view/cutscene.ts
- 甲板の同乗者ドロイド（形は浜の歩兵と同じ）: `buildRiders`・`drawRiders` in src/view/riders.ts
- 同乗者の一覧: `LANDING_RIDERS` in src/data/landing.ts
- 浜の歩兵ドロイドと共通の姿: `SOLDIER_POSE` in src/data/soldiers.ts（体の高さと頭の高さ、仰向けに倒れたときの体の高さ。頭は首の上に載ったまま一緒に倒れる）
- 飛ばす: `armSkip`・`takeSkip` in src/app/skip.ts

### 表（`CutsceneDef`）

カットシーンの id ごとに、時刻は流し始めからの秒で持つ。

- `camera`: キーフレームの列 `{ at, pos, look, rel? }`（時刻・カメラの位置・見る点。マップの座標）。最初のキーより前は最初の姿勢、最後のキーより後は最後の姿勢。
- `rel: true` のキーは、`pos` と `look` の x・z が機体の x・z からの差（y は高さのまま）。
  - 機体がどこにいるか決まっていないカットシーン（`wave2-sinks`・`fortress-blast`）で機体の位置から始めて機体の位置に戻すためと、艇が浜へ進む `landing` で絵を艇に合わせるために使う。
  - `cutscenePose(id, elapsed, mech)` が `keyPose` でマップの座標にしてから混ぜる（`rel` のキーがあるのに `mech` を渡さなければ例外）。
  - 画面は、機体の道があれば `cutsceneMech` の描く位置（導入では艇と一緒に進む）、なければ `game.mech` を渡す。
- `mech`（省略可）: 機体の道 `{ at, pos }` の列（時刻・足元の位置。マップの座標）。キーとキーの間は直線を一定の速さで歩く。最初のキーより前は最初の位置、最後のキーより後は最後の位置に立つ。省くと機体を描かない。
  - `landing` だけが持つ。その道は甲板の1点（x 0・y 1.8・z 177、`newGame` の `game.mech` と同じ位置）だけで、`sail` の間は `cutsceneSail` のぶんだけ海側へずらして描くので、機体は甲板に立ったまま艇と一緒に浜へ進む。脚は振らない（速さ 0。unit テストが比べる）。
- `lines`: 文の時間割 `{ from, to, key }`（出す秒・消す秒・言語キー）。重ならない。間は何も出ない。
- `events`: 見た目の出来事。座標はマップの座標。
  - `sail`: 始まりの艇と両隣の2隻が、`from` m 海側から `sec` 秒かけて今の場所（浜）へ同じ速さで進む。`cutsceneSail` が経過秒から海側への残り距離を返し、艇・ランプ・同乗者・味方機・機体の絵がそろって進む。
  - `sink`: `x`・`z`（艇の船体の始まり。省くと始まりの艇の z）の艇が `sec` 秒かけて傾いて沈む。沈み始めに艇の中ほどで爆発する。`sail` のある表では、`at` まで3隻と同じ列を同じ速さで進み、`at` の場所で止まって沈む。
  - `arrive`: `x`・`z` の艇が、`from` の z から `sec` 秒かけて進んで着く。
  - `burst`: `x`・`z` に砲弾が落ちて爆発する（`spawnBoom('large', ...)` in src/view/boom.ts）。
  - `collapse`: `targets`（ミッションの物の id）が `sec` 秒かけて沈んで傾く。
  - `ramp`: 始まりの艇のランプが `sec` 秒かけて上がった形から下りる。
  - `riders`: `ids`（`LANDING_RIDERS` の id）の同乗者が `sec` 秒かけて甲板に倒れる。
  - `tracers`: `(x, z)` へ `n` 本の機銃の曳光が飛び込む（出どころ・高さ・速さ・散らばりは `LANDING_TUNE.tracer`）。

### 表の時刻

表の時刻は `CUTSCENE_SEC`（8章「動き」）を超えない。

- `landing` の最後のキーは `CUTSCENE_SEC` ちょうどにして、機体の始まりの位置から x +2.15・y +4.4（足元から）・z +8.6、見る点 x +2.15・y +2.9・z 0 に固定する（unit テストが定数と比べる）。操作が戻ると、その姿勢から `followQuarter` が見下ろしへ寄せる。
- `wave2-sinks` は防波堤の上を見せるため合わせず、最後のキーで止めて終わると、その姿勢から本体の見下ろしへ切り替わる。
- `beach-held` は結果の画面へ進むので合わせない。
- `fortress-blast` の最後のキーは三人称の姿勢のままにしてあるが、本体は見下ろしなので 0.5m の比較はしない（実装して絵で見る）。

### カメラ

キーとキーの間は、時刻をなめらかに（`u*u*(3-2u)`）して位置と見る点を線形に混ぜる。そのためキーの時刻ちょうどは、そのキーの値で、前後で速さが 0 になる。

- 画角は `FOV_TUNE.cutscene`。カットシーンが終わると、次のコマから本体のカメラに戻る。
- カットシーンの間、本体のカメラの追従の始まり（`view.quarter.pose`）はカットシーンが今映している三人称の姿勢にしておき、操作が戻った最初のコマから `followQuarter` で見下ろしの位置へ寄せる。そのため三人称の姿勢から見下ろしへ跳ばず、`lag` の速さで動く。

### 文

`cutsceneLine` が今の秒の言語キーを返す（なければ null）。下の帯の中に、`t(key)` の文字で出す。

### 見た目の出来事

`cutsceneEvents(id, from, to)` は `from` より後で `to` 以前の出来事を返すので、コマごとに呼ぶと各出来事は1回だけ出る。画面はこれで爆発を出す。

- 爆発は `explosionLarge` を、カットシーンのカメラからその場所までの距離の gain と pitch で鳴らす（艇の爆破・着弾・水柱とも。`blast` in src/view/cutscene.ts）。
- `tracers` は `view/battle` の `Battle.tracer(at, velocity)` を呼び、`view/battle` が持つ線（`tracerMesh`）を使い回す（新しい線・材質を作らない）。
- `riders` は `view/riders.ts` が読み、音も出さない。文が変わったフレームは `radio` を1回鳴らす。`SoundName` は増やさない。
- 艇の沈み方・着き方・ランプの角度・物の崩れ方・同乗者の倒れ方は、経過秒と表の `at`・`sec` から毎コマ決める（見た目だけで、当たり判定・マップの検査には入らない）。

### 帯

上下に高さ 12vh の黒い帯（`#sbCutscene`）。文は下の帯の中の真ん中。カットシーンの間は HUD（`#sbPlayHud`）とタッチの層（`#touch`。タッチの端末で出している間だけ）を隠し、終わると出す。

隠すときに押しっぱなしのスティック・視点・ボタンは離した扱いにする（`releaseTouch` in `src/app/touch.ts`。終わった瞬間に歩いたり撃ったりしない）。タップで飛ばすのは window で受けるので、隠れていても飛ばせる。帯は `pointer-events:none`。

### 海の艇

表の `sink`・`arrive` の数だけ、始まりの艇と同じ作り（`buildCraft` in src/view/shore.ts）の艇を置く。そのカットシーンの間だけ見え、`sink` は沈み終えると消える。

- プレイヤーの艇の両隣の、味方機を乗せた艇は `buildShore` が同じ `buildCraft` で置き、導入の外の画にも見え、沈まずに浜に残る（艇の名は `craftAllyPort`・`craftAllyStarboard`）。
- `sail` の間は `drawCutscene` が3隻の艇の z を同じだけ動かし、両隣のランプも始まりの艇と同じ角度にする（導入の外では3隻とも下りた形）。
- 物の崩れ（`collapse`）は、`buildCutsceneView` が渡された `world.targets` の模型の高さと傾きを動かす（`COLLAPSE_DEPTH` 3m・`COLLAPSE_TILT` 0.35 rad。1つおきに逆へ傾く。崩す物の id が無ければ例外）。
- 始まりの艇のランプは別のメッシュ（`${CRAFT_NAME}Ramp`）で、カットシーンの外では下りた形。

### 入力

台本の `cutscene` の間（`game.script.cutscene` が null でない間）は、`step` が機体に何も押していない入力を渡す。動かず、撃たず（メインもサブも）、ジャンプもブーストもしない。台本が最初の `stepScript` でカットシーンに入るので、出撃の最初の1コマだけは入力が通る。

### 止まるものと進むもの

`stepEnemies`・`stepPillboxes`・`stepBattery`・`stepHazards`・`stepAllies`・`stepBullets` in `src/logic/game.ts`。表にあるどのカットシーンの間も、次のとおり。

- 台本の時間: 止まらず進む（`after` の秒も数える）。
- 砲撃の予告: `game.barrages` と狙う迫撃砲（`game.aimed`）は数えず、着弾予告を出さない（`stepHazards` in `src/logic/game.ts`）。もう予告した砲弾は落ちる。
- 機体が艇の上（`mech.z` が `map.bounds.maxZ` より大きい）間も同じく数えず、ランプを降りた所から数え始める（機体が動けない間や艇の上にいる間に被弾しないため）。
- 敵: `stepEnemies` は止まり、歩かず撃たない（`y` が 0 より大きい敵も、カットシーンの終わりまで降りない）。
- トーチカ: `stepPillboxes` は止まり、予兆も撃ちもしない。
- 砲台: `stepBattery` は止まり、機銃を撃たない。
- 味方機: `stepAllies` は止まり、その場に立つ。
- 弾: `stepBullets` は止まらず進む。機体で止まった弾は装甲を減らさず（`damageMech` in `src/logic/game.ts`。機体が動けない間に倒されないため）、被弾の音（`mechHit`）も鳴らさない。

### 機体

表に `mech`（機体の道）があるカットシーン（`landing`）の間は、模型を道に沿って描く。`landing` の道は甲板の1点（x 0・y 1.8・z 177、`newGame` の機体と同じ所）だけで、`sail` の間は `cutsceneMech` が `cutsceneSail` のぶんだけ z を海側へずらす。

- 機体は甲板に立ったまま艇と一緒に浜へ進み、ランプが下りるのを見る。歩かないので脚も振らない（`cutsceneMech` in `src/logic/cutscene.ts` が位置と地面の上の速さを返し、`drawMechWalk` in `src/view/mechDrive.ts` が `mechMotion` の歩きにその速さを渡す）。
- 見た目だけの動きで、ゲームの機体（`game.mech`）は始まりの位置のまま動かさない。飛ばし・チェックポイント・中断で整合を取る必要がなく、飛ばすと次のコマから模型はゲームの機体（始まりの位置）に戻る。
- 機体の道が無いカットシーン（`wave2-sinks`・`beach-held`・`fortress-blast`）の間は、模型を描かない（`drawPlay` in `src/view/play.ts`）。

### 飛ばし方

クリック・タップ（`pointerdown`）・Enter・Space・Esc のどれでも飛ばせる。出撃の開始より前の押し込み（出撃を始めたクリックや Enter）と、押しっぱなしの繰り返し（`repeat`）は数えない。

- 始まって `CUTSCENE_SKIP_GUARD_SEC`（0.4 秒）の間は飛ばさず、その間の押し込みは捨てる（同じフレームの Space・射撃・Enter が始めたカットシーンを1コマで飛ばさないため。`CUTSCENE_SKIP_GUARD_SEC` in `src/data/script.ts`、`update` in `src/app/play.ts`）。
- ポインターロックは使わないので、Esc の `keydown` がそのまま飛ばしの要求になる。`update` が `step` の後に要求を取り、`game.script.cutscene` があれば台本に `skip` を渡す（`cutsceneEnd` が出て、次のコマから本体のカメラと HUD）。
- 飛ばしても台本の状態は、最後まで見たときと同じ（台本の時計だけ、見た秒の分だけ小さい）。飛ばしたマウスの押し下げは、離すまで撃つ入力にしない（`holdMouseFireUntilRelease` in `src/app/keyboard.ts`）。

### 中断から戻ったとき

カットシーンの途中なら、`CutsceneView` をその秒から始めるので、過ぎた見た目の出来事は出し直さない（`buildPlayView` in `src/view/play.ts`、`elapsed` in `buildCutsceneView` in `src/view/cutscene.ts`）。始まったばかりのカットシーンは -1 から始め、0 秒の出来事を1回出す（`cutsceneElapsed` in `src/logic/cutscene.ts`）。

### 表に無いカットシーン

表の無い id は流さず、`update` が `step` の直後に台本へ `skip` を渡すので、描かれる前に終わる。台本の出来事（`cutscene` と `cutsceneEnd`）は出る。

### やり直し

最初からのやり直し（`restartGame`）は台本が最初に戻るので、また流れる。チェックポイントからのやり直しは、`intro` が済んだ状態に戻るので流れない。

### 文言

`cutscene.landing.wave`・`cutscene.landing.hit`・`cutscene.landing.shell`・`cutscene.landing.ramp`・`cutscene.landing.sweep`・`cutscene.wave2.hit`・`cutscene.wave2.none`・`cutscene.held.silent`・`cutscene.held.landing`・`cutscene.blast.fall`・`cutscene.blast.gun`（ja・en）。

### `landing`

`landing`（12 秒）は 0〜5.4 秒が艇の外の画。カメラのキーはすべて機体（甲板の x 0・z 177）からの相対で、`sail` の間は3隻と一緒に浜へ進む。

- カメラ: 0 秒 自分の艇を画の真ん中に置いた後ろ斜め上（x 7・y 12・z +47、見る点 x 0・y 2.4・z +3）→ 2 秒 左へ振って艇の列（x −1・y 11・z +41、見る点 x −30・y 2・z +1）→ 4 秒 左舷の艇が沈む所（x −8・y 10・z +31、見る点 x −42・y 2・z +2）→ 5.4 秒 自分の艇へ戻る（x 1・y 8.8・z +23、見る点 x 0・y 2.8・z +3）。
- カメラ: 切らずに 6.6 秒 船尾の上（x 0.9・y 7・z +12、見る点 x 0.3・y 3.2・z +1）→ 7.4 秒 艇の中の機体の後ろ・少し上（x 0.9・y 4.9・z +4.2、見る点 x 0.4・y 3.4・z −2.4）へ入り、8.4 秒 少し寄る（x 0.6・y 4.7・z +4.5、見る点 x 0.2・y 3.2・z −2.8）→ 10.8 秒 ランプが下りきる（x 2・y 4.6・z +4.2、見る点 x 0.8・y 3.2・z −2.4）→ 12 秒 最後のキー（x 2.15・y 6.2・z +8.6、見る点 x 2.15・y 4.7・z 0）。
- 中に入ってからは前（ランプ）を向いたままで、真横を向くキーは無い。
- 艇は3隻が x −12・0・12（船体の間 5m）で同じ列に並び、0 秒から 8.4 秒まで 45m 海側から同じ速さで進んで同時に浜へ着く。
- カメラは操舵室の箱（艇の x ±1.5・z 182.5〜185.5・y 1.7〜4.3。`CRAFT_TUNE.wheelhouse` と `craftZ`）と船尾の壁（上端 4.7m）に入らない。艇の中のキーは機体の胸から 4m 以上離し、0.05 秒ごとに動く艇の箱でも外れないようにする（機体が半透明にならない）。
- 文: 0.4〜2.8 秒「第1波、上陸」、3.6〜5.4 秒「2番艇、被弾」、6.6〜8.0 秒「至近弾」、8.6〜10.2 秒「ランプ、下ろせ」、10.9〜11.8 秒「機銃、掃射」。
- 出来事: 列の3隻が x −36（z 171）・x −48（z 173）・x −24（z 175）で、1.2 秒に x −36・z 215.6 へ、2.2 秒に x −48・z 212.2 へ着弾して、それぞれ 1.3 秒から 1.8 秒、2.3 秒から 2.0 秒かけて沈み、3.2 秒に左舷のすぐ横の艇（x −24）が 2.2 秒かけて沈む（3隻とも外の画の中で沈み終わる。着弾と沈みの z は 3隻の z に合わせた仮の値）。
- 乗員: 沈む3隻には乗員が乗る（`SINKING_CREWS`・`SINKING_CREW_TUNE` in `src/data/landing.ts`。値は仮）。歩兵ドロイドが x −36 の艇に 6 体・x −48 に 7 体・x −24 に 8 体と、x −24 の艇に味方機 1 機（型は `allyKit`。台本で決まっていないので、味方の既定の `sniper`）。
- 歩兵は遠い形（`soldierMeshes` の `far`）の1組の `InstancedMesh` を全艇で分け合い、艇の甲板の上で、艇の沈み（y）と傾き（`rotation.z`）に付いて動く。
- 着弾のとき、船体の中ほどから `blastRadius`（2.8m）以内の歩兵は海へ投げ出され（横・上・少し舳先へ。落ちながら回る）、残りは艇と一緒に沈む。味方機は着弾のあと傾いて舷の外へ滑り、艇の沈みに付いて下りる。
- 歩兵は頭の上端（体の傾きで回した先）が水面（`SEA_LEVEL`）の下に入るまで描き、全員が沈んだら描かない。味方機は水に隠れたら `visible = false` にする。
- 導入（`landing`）の間だけ描く見た目だけの動きで、ゲームの状態は書かない（`drawSinkingCrews` in `src/view/sinkingCrews.ts`。カットシーンの view を外すとき `removeSinkingCrews` が geometry と材質を `dispose` する）。
- ランプ: 9.2 秒から3隻のランプが 1.6 秒かけて同時に下りる。
- 同乗者: ドロイドは甲板の前寄りに6体（`LANDING_RIDERS`）いて、6.4 秒に左舷の舳先の海（x −6・z 185.7）へ着弾すると r1・r5 が倒れる。この着弾は上がったランプの陰で見えず、揺れ・音・同乗者の倒れで伝える。
- 同乗者: ランプが下りきったあとの 11.0〜11.4 秒に機銃の曳光（`tracers`）が艇の中へ飛び込み、r2・r3 が倒れ、11.2 秒の曳光が着いたあとの 11.6 秒に r4 が倒れる。r6 は立ったまま。倒れ方は `riderFall` が決め、浜の歩兵ドロイドと同じ `SOLDIER_POSE` を使う（見た目だけで、機体は傷つかない）。
- 最後の1.5秒（10.5〜12 秒）には着弾（`burst`）も沈む艇（`sink`）も置かない（揺れが残ると最後のキーとの差が 0.5m を超える）。機銃の曳光と同乗者の倒れは揺れないので、ランプが下りきったあとの 11.0〜11.9 秒に置き、11.5 秒以降には爆発も曳光も置かない。
- 終わり: 機体は 12 秒まで甲板（x 0・y 1.8・z 177、`newGame` の機体と同じ所）に立ったままで、操作はランプが下りたあとの 12 秒に渡る。味方機5機は両隣の艇の甲板にいて、操作を渡したフレームから自分のランプを降りて道に入る。

### `wave2-sinks`

`wave2-sinks`（6 秒）は表だけがあり、M1 の台本のどの cue も流さない。

- カメラ: 0 秒 機体の後ろ（x 0・z +10・高さ 7、相対）から海を見る → 1.8 秒 浜の端（z 150）から沖の艇の列 → 3.6 秒 浜の端（z 165）でさらに近く → 5.2 秒 機体の後ろ（x 2.15・z +14・高さ 9、相対）から防波堤の方（z −50）を見て、6 秒まで止まる。
- 艇は4隻（x −40・−14・16・42、z 205・222・208・226）で、1.4・1.9・2.4・2.9 秒に 1.8 秒かけて沈み、その 0.2 秒前に近くへ着弾する。
- 文は 0.6〜3.2 秒「第2波、被弾」、3.4〜5.9 秒「後続、来ず」。

### `beach-held`

`beach-held`（8 秒）は台本の `win`（弾薬庫を壊した）で流れ、終わると結果の画面。

- カメラ: 0 秒 要塞の陸側の門の先（x 0・z −140・高さ 14）から砲台（z −235〜−250）→ 3 秒 少し進んで（z −145）砲台 → 5 秒 浜（z 140）から海 → 8 秒 浜の上（z 110）から浜の奥（z 40）。最後のキーは結果の画面へ進むので本体のカメラに合わせない。
- 出来事: 0.3・0.6・1 秒に主砲 2 基（x −45・45, z −235）と弾薬庫（x 0, z −250）へ着弾、0.8 秒から 2.2 秒かけて主砲 2 基（`main-gun-1`・`main-gun-2`）と弾薬庫（`magazine`）が沈む、3.2 秒に x −35（2.5 秒かけて z 230 から）、3.6 秒に x 40（z 240 から）の艇が浜（z 175）へ着く。
- 文は 0.5〜3.5 秒「砲台、沈黙」、4.5〜7.5 秒「上陸、再開」。
- 浜の歩兵ドロイドは戦場の層（`view/battle/`）の味方が歩いているのをそのまま映す。

### `fortress-blast`

`fortress-blast`（10 秒）は台本の `fortress-down`（要塞の爆薬が爆発した）で流れ、終わると操作に戻る。

- カメラのキーはすべて `rel: true`（機体の x・z からの差。機体は海側の門の外 z −58 あたり）。
- カメラ: 0 秒 海側の門の外から要塞（x 0・y 18・z −8、見る点は z −128）→ 3 秒 奥の砲座へ（y 14・z −14、見る点は z −240）→ 4 秒 海へ切り（y 16・z +178、見る点は z +258）、4.02 秒まで同じ姿勢を保つ（飛びにしない）→ 7 秒 海の艇（y 14・z +198、見る点は z +278）→ 10 秒 機体の後ろの三人称の姿勢（x +2.15・y 4.4・z +8.6、見る点は x +2.15・y 2.9・z 0）。
- 最後のキーと本体カメラの 0.5m 比較はしない（`landing` のテストだけ）。
- 出来事: 0.2〜2.8 秒に壁の3か所（x −30・0・30, z −120）・海側の壁（x ±24, z −71）・陸側の壁（x ±12, z −125）・中庭（x 0・±32, z −100）への `burst`、2.5 秒に海の艇（x 0, z 180）が 2 秒かけて沈む、6 秒に仮の超重砲（x 0, z −265）の `burst` と海の艇（x 30, z 184）の `sink`。
- 文は 0.5〜3.6 秒「要塞、崩壊」、6.2〜9.4 秒「奥に大型砲」。
- 崩れた壁は `game.brokenProps` から `syncWorld` が描き、カットシーンの `collapse` では動かさない。海の艇はカメラの z から 260m 以内に置く。
