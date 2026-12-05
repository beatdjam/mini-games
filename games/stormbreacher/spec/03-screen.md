# 3. 画面

- ページの要素: `<canvas id="gl">` の上に `<div id="sbApp">` を重ねる。`pointer-events:none` にし、一覧へ戻るリンクと出撃のボタンだけ `pointer-events:auto` にする。
- 全画面のボタン `#sbFs`: どの画面でも右上の隅（HUD のレーダーの上、タッチの層より手前）に出す。押すと全画面を切り替え（engine の `toggleFs`）、文字は「全画面」「全画面を終了」が今の状態に合わせて変わる。
- 全画面にできないブラウザと、ホーム画面のアプリとして開いているときは `#sbFs` を出さない。
- 押した後はフォーカスを外す（タイトルの Enter で出撃しないため。`src/app/fullscreen.ts`）。
- 画面の状態は `src/app/screen.ts` の `GameState` と `src/data/states.ts` の `STATES` で持つ。`playing` は `play` のときだけ true。
- 状態は `setState` でだけ書き換え、遊んでいるかは `isPlaying()` で見る。状態の名前を直に比べない。

| 状態       | playing | 意味                                                    |
| ---------- | ------- | ------------------------------------------------------- |
| `title`    | false   | タイトル画面                                            |
| `briefing` | false   | 出撃の前のブリーフィング（下の「ブリーフィング」）      |
| `play`     | true    | 出撃中                                                  |
| `paused`   | false   | 出撃の一時停止（メニューが出ている。`step` は進まない） |
| `result`   | false   | 結果の画面                                              |

- 画面はタイトル → ブリーフィング → 出撃 → 結果と進む。タイトルの「出撃」（`#sbStart` のクリックか Enter）でブリーフィングが出る。
- ブリーフィングを抜けると `play` になり、M1 の B のマップで機体を歩かせて撃つ。目標を全部壊すと `result` の画面になる。
- 結果の画面は所要時間・報酬の内訳・所持金と「タイトルへ」を出す。内訳は「報酬と所持金」（5章）。「タイトルへ」は `location.reload()` で戻る。
- 出撃の見た目は `src/data/looks.ts` の `LOOKS` から決まる。

## 出撃中の操作

- PC では WASD が画面基準の移動（W が画面の上）。機体はマウスカーソルが指す地面の方向を向いて撃つ。
- 左クリックがメイン、右クリックがサブ。ポインタロックは使わない（カーソルは画面に出したまま遊ぶ）。
- 矢印キーの左右の視点は PC の本体では効かない。
- ジャンプは入力に無い（ロジックにだけ残り、どの入口からも出せない）。
- キー: Shift がブースト、J がメイン、K がサブ、Q が殴り（近接）、E がロック、P か Esc が一時停止。
- 使う（F）: 防風杭の線の手前の爆破点の所で長押しすると爆薬を仕掛ける（6章「爆破点と爆薬」）。長押しの間はメインもサブも撃たず、殴りもしない。地上にいるときだけ仕掛けられ、長押しの間に撃たれても進みは戻らない。
- スマホ: `#btnUse` を同じように長押しし、`#btnMelee` を押して殴る。左のスティックは PC の WASD と同じ画面基準の移動（上に倒すと画面の上へ進む）。
- スマホの照準: 右のドラッグは、指を置いた所から今の所への向きを狙う向きにする。機体の足元からその向きにある地面の点を狙い、距離は `TOUCH_TUNE.aimReach`。
- `TOUCH_TUNE.aimDeadzone` 以内の動きは右を触っていない扱い。右を触っていない間は最後に狙った向きを保つ（スティックで歩いても照準は回らないので、引き撃ちや横歩きができる）。

| 名前                       | 値  | 単位 | 意味                                   |
| -------------------------- | --- | ---- | -------------------------------------- |
| `TOUCH_TUNE.aimReach`      | 20  | m    | 狙う地面の点までの距離（仮）           |
| `TOUCH_TUNE.aimDeadzone`   | 16  | px   | 右を触っていない扱いにする動き（仮）   |

## HUD

- 出撃中は HUD を出す。部品の位置は `PLAY_HUD_PLACES` in `src/view/hud.ts` が持ち、値は `hudModel` in `src/logic/hud.ts`（純粋）が `GameModel` から作る。`src/view/hud.ts` は `HudLast` で変わった値だけ書く。
- `hudModel` が作る値: ブースト・装甲・サブの弾数・`objective`・`radio`（区画の行は `radioSector`）・`enemy` と `lock`・レーダーの点・`warning`。
- カットシーンの間は HUD ごと出ない。
- 使う・警告・指示は画面の中央から `--ring` だけ上下にずらした位置に置く（輪は無いが、位置の基準として `--ring` は残す）。
- 目標・任意の印・無線・敵の体力・見出し・警告・指示・使う・レーダー・戦線ゲージ・ロック枠は `PLAY_HUD_PLACES` の固定の位置に出す。
- 描くのは `src/view/hud.ts` で、本体の出撃中の HUD を `HudModel` から描く。`src/view/hudParts.ts` は照準のマーク・丸いレーダー・ロック枠を持つ。`src/data/colors.ts` は HUD の色（`HUD_COLOR`）も名前で持つ。

### 照準のマーク

- 位置: 本体と広場では、マークをマウスカーソルの位置に描く。タッチでは画面の真ん中に出す（右のドラッグの狙う向きには動かさない）。
- カーソルは `PlayRead.cursor` の正規化座標（動かすまでは画面の真ん中）。画面の px に直して書き（`ndcToScreen` in `src/view/hudPlace.ts`）、画面の端に近いときはマーク全体を内側に寄せる（`setPosition` in `src/view/hudParts.ts`）。
- HUD を作り直しても最後の位置に戻す（`placeReticle` in `src/view/hud.ts`）。キャンバスの外のボタンの上でも追う（`mousemove` は `window` で受け、`#gl` の矩形で正規化する）。
- 形: 中心の点と小さな円。ロック中は色が変わる。吸着の円錐を表す大きな円は出さない（タッチもマークを画面の真ん中に出す）。
- 色と主張は仮。
- ゲージの割り当ては `HUD_RETICLE_MARK`。右の弧＝サブの弾（1発＝1こまの区切り。満タンが `HUD_RING_TUNE.reticle.bar.maxSegments` を超えるときは割合）、上の横バー＝装甲、下の横バー＝ブースト。
- 装甲の値は `armor / MECH_TUNE.armor`（数字なし）。熱は出さない。
- 見た目: 弧も横バーも太さ（`HUD_RING_TUNE.reticle.stroke`）と間隔（`HUD_RING_TUNE.reticle.gap`）を揃え、線の端を丸め、明るい地面でも読めるよう細い暗い縁（`shadow`）を付ける。弧の満タンの長さとバーの幅も揃える。
- 減る向きも揃える: 弧は水位のように、残りが画面で下の端に溜まって上から減る（`arcLowEndIsStart` in `src/view/hudRing.ts`）。横バーは左に寄せて右から減る。こま割りも同じ向き。
- 色と明滅は、置き場所ではなくゲージの種類に付いて回る（`gaugeReading` in `src/view/hudRing.ts`）。装甲は残りで3段の色に変わり、被弾の瞬間に `HUD_RING_TUNE.reticle.glowSec` の間光る。ブーストは満タンの間は薄い。
- サブの残りが `HUD_RING_TUNE.reticle.ammo.warnShare` 以下で色が変わる。弾切れはゲージが赤くゆっくり明滅する（`HUD_RING_TUNE.reticle.ammo.blinkHz` の速さで、`blinkMin` の明るさまで暗くなるだけで消えない）。リロードは無く、弾切れだけ。

| 名前                                    | 値  | 単位 | 意味                         |
| --------------------------------------- | --- | ---- | ---------------------------- |
| `HUD_RING_TUNE.reticle.ammo.warnShare`  | 1/4 | 割合 | 残りが少ない色に変わる境目   |

### 敵の体力とロック枠

- 敵の体力: ソフトロックが寄せている目標か敵の `hp / TARGET_HP[kind]` か `hp / ENEMIES[kind].hp`。
- トーチカは爆薬でしか壊れず（6章「トーチカ」）ソフトロックの候補にならないので、体力のバーも制圧の残りも出さない。制圧が効いていることは、銃眼の予兆の光が止まることと、銃眼の灰色の煙（`sb-pillbox-smoke`）で見える。
- `hudModel` は、`aimTarget` に `TARGET_CHARGE_ONLY` の目標の id が入っていても、`enemy` と `lock` を null にする（旗で開くシャッターの奥の目標、起動の前の要塞の機関砲も同じ）。
- ロック枠: ソフトロックが狙いを寄せている相手がいる間は、その相手を囲む四隅の鉤形の枠（色は `HUD_COLOR.lock`）を毎フレーム出す。`lock` は `enemy` と同じ相手の箱（目標は `box`、敵は `enemyBox` in `src/logic/game.ts`）。`enemy` が null のときは null。
- 枠の位置: 相手の箱の8隅をカメラで画面に投影した外接四角（`screenRect` in `src/view/camera.ts`）に余白を足したもの。四角は画面の内側に切る。箱の隅がカメラの後ろにあるとき、または四角が画面の外にあるときは null で、枠を出さない。
- 枠は HTML で HUD と同じ層（`#sbPlayHud` の中、`data-hud="lock"`）に描く（`lockFrame` in `src/view/hudParts.ts`）。

| 名前         | 値  | 単位 | 意味                       |
| ------------ | --- | ---- | -------------------------- |
| ロック枠の余白 | 4   | px   | 外接四角の外側に足す余白   |

### 警告

- 機体が着弾予告の円の中にいる間だけ、画面の中央から `--ring` だけ上の真ん中に警告（`hud.warn.shell`。赤い文字）を出す。着弾予告の警告が出ている間は、指示より警告を優先する。

### 目的の行

- `objective` は台本の今の目標 `game.script.objective` の言語キー `obj.<id>`。台本がまだ目標を出していないときは null で、何も出さない。
- 数える目標だけ `count: { done, total }` を持ち、画面は「目標 トーチカを2基破壊 1/2」のように数を足して書く。
- どの目標が何を数えるかは `OBJECTIVE_COUNT` in `src/data/script.ts`（目標 id → 数える目標 id の列）。`break-pillboxes` は `pillbox-1`・`pillbox-2`、`silence-battery` は `main-gun-1`・`main-gun-2`。
- 表に無い目標（`reach-pillboxes`・`stop-fortress-gun`・`bomb-fortress`）は数を出さない。`total` はマップにある目標だけ、`done` はその中で体力 0 のもの。数える目標がマップに1つも無いときも数を出さない。
- `cover-assault` は台本の目標のまま、仕掛けた数を「仕掛け 4/10」の形で足す。導火線の間は `obj.assault-clear` に切り替え、「離脱まで 0:05」のように残り秒を出す。

### 使う・爆薬

- `use` は爆破点の近くで `hud.use`（「使う」）と長押しの割合を出す。
- `charge` は仕掛けた爆薬の `hud.charge`（「爆破まで」）と残り秒・棒を出す。棒の割合は `left / total` で、`total` はその爆薬を仕掛けたときの導火線（`ChargeState.total`。線の爆薬は `CHARGE_TUNE.fuse`、要塞の爆薬は `FORT_BLAST_TUNE.fuseSec`）。
- 表示は `hud.use` と `hud.charge` の行だけを使う。

| 名前                        | 値  | 単位 | 意味               |
| --------------------------- | --- | ---- | ------------------ |
| `CHARGE_TUNE.fuse`          | 3   | 秒   | 線の爆薬の導火線   |
| `FORT_BLAST_TUNE.fuseSec`   | 3   | 秒   | 要塞の爆薬の導火線 |

### 任意の印

- `optional` は目標とは別の項目。砲撃の始まり（cue `shelling-start`）が発火済みで、`depot` が生きていて、旗 `depot-down` が無い間だけ `{ key: 'hud.optional.depot', distance: 水平距離 }` を返す。
- 画面は目標の下に「任意 敵の弾薬庫 72m」の1行を出す（`hud.optional` の文字と距離）。壊しても通り過ぎても、目標の文言は変えない。
- レーダーは今の `depot` の印（`RADAR_MARK.depot`）をそのまま使う。

### 中ボスのゲージ

- 中ボス `warden` が門から出ている間は、画面の上の真ん中、敵の体力のバーより上（`PLAY_HUD_PLACES.boss`。`BOSS_BAR_TUNE.top`）に、名前と段階の区切りが入った横長のゲージを出す（SB-2342）。
- `HudModel.boss` は `{ name, ratio, marks }`。`name` は言語キー `hud.boss.warden`（「重装指揮機」／「Heavy Command Mech」）、`ratio` は `hp / ENEMIES.warden.hp`、`marks` は段階が上がる体力の割合 `[WARDEN_TUNE.stage2At, WARDEN_TUNE.stage3At]`。
- 出るのは `walkout` を終えてから倒れるまで。`dying` の間は 0 のゲージを残し、`dying` が −1（`wardenDown`）になったら消す。`walkout` の前と、`warden` の居ないときは null。
- ゲージの幅・高さは `BOSS_BAR_TUNE.width`・`height`。名前はバーの左外側に `BOSS_BAR_TUNE.nameGap` だけ離して置き、区切りは `BOSS_BAR_TUNE.markWidth` の縦線を各 `marks` の位置に引く。色は敵の系統の `HUD_COLOR.warn`、名前は `HUD_COLOR.text`。
- 中ボスを狙っている間は、今の敵の体力のバーに中ボスを出さない（二重にしない）。
- `HudModel.boss` は `GameModel` に持たず、中断の `SUSPEND_VERSION` も変えない。`hudModel` が毎フレーム作り、`src/view/hud.ts` は `HudLast` で変わった値だけ書く。

| 名前                | 値  | 単位 | 意味                   |
| ------------------- | --- | ---- | ---------------------- |
| `BOSS_BAR_TUNE.top` | 24  | px   | 画面の上からの位置     |

### 無線

- `radio` は今出している1行 `game.radio` の言語キー。HUD が出ている間の経過（`game.time - game.radio.time`）が `RADIO_TUNE.minSec` に届くまで出し、その後は null。
- 同時に来た行は列で待ち、1フレームに1行だけ出す（`stepRadio`）。帯のラベルは `hud.radio`。
- カットシーンの間は HUD を隠すので、`stepRadio` は表示中の行の経過を数えず、列の次の行も上げない。終わってから残りの秒を出し、次の行へ進む。
- 待たせる行は出してよい時刻 `at` を持てる。その時刻までは列の先頭でも、その後ろで出せる行を先に出す（`queueRadio` の遅れ）。
- 無線の値は `radio`、区画の行は `radioSector`。文に区画の名前を差し込めるよう `radio.sector`（`HudModel.radioSector`）を持つ。
- 重さ: 行の重さは `RADIO_WEIGHT` の `high`・`normal`・`low` で、表に無いキーは `normal`。
- `high` にする行: 中ボス・要塞の機関砲・門・爆破（`m1.bomb-armed`）・弾薬庫の突入（`m1.assault-go`・`m1.assault-half`・`m1.assault-clear`）・脅威の予告・区画の確保（`m1.sector-secured`・`m1.sector-secured-counter`）・中庭へ入る指示（`m1.fortress-yard`）・閉じた線を開けろの指示（`m1.sector-line-closed`）。
- `callout` を持つ指示も `high`。味方の損耗と歓声は `low`、ほかは `normal`（仮）。
- `high` は待ちの列の `high` の後ろ、ほかの行より前に入る。
- あふれ: 列が `RADIO_TUNE.maxPending` まで埋まったら、新しい行を捨てるのではなく、待っている中でいちばん軽くていちばん古い行を捨てる（`high` は捨てず、全部が `high` のときだけ新しい `normal`・`low` を捨てる）。
- 古さ: 待っている行は、出してよい時刻（`at` があれば `at`、なければ積んだ時刻）から `RADIO_TUNE.staleSec`（`normal` と `low` で別。仮）を過ぎたら捨てる。`high` は時間では捨てない。
- 区画の行: 積んだときの前線の区画（`frontAt` が最後に立った区画）を覚え、前線がその先へ進んだら（次に区画が確保されて `frontAt` が進んだら）捨てる。確保は次の区画をその場で前線にするので、確保の行はすぐには古くならず、次の区画を確保するまで残る（時間で捨てる `staleSec` は効く）。
- 区画の掃討（`m1.sector-cleared`）と安定（`m1.sector-stable`）は無線を出さない。
- 確保は、反撃がある区画なら `m1.sector-secured-counter`「{sector}を確保。反撃が来るぞ！」、無ければ `m1.sector-secured`「{sector}を確保」の1本だけを区画の名前を入れて出す（`sectorCounter` の event は無線を積まない）。
- 閉じた線（`m1.sector-line-closed`）と弱い支配（`m1.sector-weak`）は残す。

| 名前                                | 値  | 単位 | 意味                           |
| ----------------------------------- | --- | ---- | ------------------------------ |
| `RADIO_TUNE.minSec`                 | 3   | 秒   | 1行を出す長さ                  |
| `RADIO_TUNE.staleSec`（`normal`）   | 4   | 秒   | 待ちの行を捨てるまで（仮）     |
| `RADIO_TUNE.staleSec`（`low`）      | 3   | 秒   | 待ちの行を捨てるまで（仮）     |

### 指示

- 戦闘中は視線が照準のまわりから動かず、下の無線の帯は読めない。そこで、プレイヤーに動いてほしい無線の行（台本の `radio` の `callout`。ゲーム本体が出す行は `queueRadio` の第4引数）には短い指示を付ける（SB-2028）。
- 指示の例: `m1.callout.line2-support` 今だ、爆薬を仕掛けろ／`m1.callout.line2-ammo` 援護が切れる、急げ／`m1.callout.line2-hold` 手前で迎え撃て／`m1.callout.pillbox-charge` 横か後ろから爆薬を。
- 表示: その行が帯に上がってから `CALLOUT_TUNE.sec` の間、`HudModel.callout`（言語キー。なければ null）として画面の中央から `--ring` だけ上に大きめ（`PLAY_HUD_TEXT.callout`。琥珀色）の1行で出す。
- 位置は `PLAY_HUD_PLACES.callout`（`top: calc(50% - var(--ring) - 120px)`）で、着弾予告の警告（`-40px`）のさらに上。
- 着弾予告の警告が出ている間（`warning` が `shell`）は `callout` は null で警告が優先し、警告が消えれば指示の残りの秒だけ戻る。無線の帯には、指示のある行もそのまま出す。
- カットシーンの間は HUD ごと出ない。雰囲気の会話（歓声・損害の報告）には付けない。
- `radio` 項目（`game.radio`・`radioQueue`）に任意の `callout` が増えるが、無いものは同じ扱い。

| 名前                                | 値  | 単位 | 意味                               |
| ----------------------------------- | --- | ---- | ---------------------------------- |
| 指示の長さ                          | 12  | 文字 | 目安                               |
| `CALLOUT_TUNE.sec`                  | 2.5 | 秒   | 指示を出す長さ（`RADIO_TUNE.minSec` より短い）|
| `PLAY_HUD_TEXT.callout`             | 26  | px   | 指示の文字の大きさ                 |

### 前線

- 丸いレーダーに、味方が押さえている地面の端（前線）を破線で描く（SB-2010）。`HudModel.front` が前線の両端をレーダーの角度と距離で持ち、`roundRadar` が円で切り抜いて線を引く。
- 位置は台本の旗から `frontOf` が決める（6章「節目」）。角度は、呼び元が画面の向き `viewYaw` を渡したときは画面の上（本体と広場は `QUARTER_TUNE.azimuth`）を 0 度にし、渡さないときは機体の正面を 0 度にする。

### 戦線ゲージ

- 浜から一番奥の弾薬庫までの全長を、右端の縦1本のゲージにする（`PLAY_HUD_PLACES.gauge`。レーダーの下）。全長は `M1_SECTORS` の区画の表から出るので（`gaugeSpan`）、区画を足すと自動で延びる。
- 下が海、上が陸なので、前進すると自機の印が上へ動く（見下ろしの前進が画面の右上であることと向きが近い）。
- 高さは `GAUGE_TUNE.height` を `window.innerHeight / GAUGE_TUNE.baseHeight` で伸ばす（`ringRadius` と同じ考え方）。タッチの右手のボタンとは重ならない高さにする。
- 縮尺は線形のまま（区画ごとに等分しない）。`cband`・`gate` は短く、`yard`・`magazine` は長い。
- 戦線の太い横線（`GAUGE_TUNE.frontThickness`）と自機の菱形（`GAUGE_TUNE.mechSize`。回した対角は最小の区画より大きいので、菱形は隣の区画の境目を覆うことがある。実画面で見て決める）は、縮尺によらず px の大きさを変えない。
- 区画の境目は `GAUGE_TUNE.boundaryThickness` の短い横線で、色は塗りより少し明るい `HUD_COLOR.gaugeBoundary`。暗い敵の土地の隣でも消えない。
- 区画の塗りは `sectorFills`（`src/logic/frontGauge.ts`）が決める: 敵の土地（`idle`・`advancing`）は暗い赤灰 `HUD_COLOR.gaugeEnemy`、確保（`secured`・`counter`。反撃を凌ぐまで）は琥珀 `HUD_COLOR.gaugeSecured`、安定（`stable`）は明るいシアン `HUD_COLOR.gaugeStable`。3色は色だけでなく明るさでも区別できる（暗い→中→明るい）。
- 戦線（`sectorHold` の `holdZ`）は太い横線（`HUD_COLOR.bar`）で出す。数字（m・人数）は出さない。
- 自機の印は戦線から内陸へ出た距離で色を変える（`isolation`）: `GAUGE_TUNE.warnGap` 未満は通常（`HUD_COLOR.text`）、そこから `GAUGE_TUNE.isolatedGap`（援護射撃の届く `SUPPORT_TUNE.range`）未満は琥珀、以上は孤立として赤（明るい縁を付けて、敵の土地の暗い赤の上でも読めるようにする）。点滅はさせない。
- 広場（`game.sectors === null`）では出さない。値は `HudModel.gauge`（`mech`・`front`・`fills`・`isolation`・`marks`）が毎フレームの状態から作り、`src/view/hud.ts` は変わった値だけ書く。
- 孤立の段階は遊びにも効く（SB-2315。値は `ISOLATION_TUNE` in src/data/tune.ts、仮）。`warn` では敵の弾が歩兵・味方機へ行く割合を `warnShareMul` 倍にし、残りを自機へ寄せる。
- `isolated` では歩兵・味方機への振り分けをやめて敵の弾をすべて自機へ向け、撃つ間隔を `fireMul` 倍に縮め、狙い撃ちの迫撃砲は止まっていなくても `mortarEvery` ごとに自機の足元へ予告（`warn`）を出す。
- `near` は通常の段階で、何も変えない。
- `isolated` に入った瞬間に無線 `m1.isolated`（「突出しすぎだ、下がれ！」。重さは `RADIO_WEIGHT` の `high`）を一度だけ出し、`near` に戻るまで繰り返さない。区画の無い広場（`game.sectors === null`）では段階を持たず（`near`）、何も変えない。
- 段階 `isolation`・無線を出したか `isolatedCalled`・孤立中の迫撃砲の待ち `isolatedMortarT` を `GameModel` に持つので、中断の `SUSPEND_VERSION` は 44。

| 名前                                | 値   | 単位  | 意味                                   |
| ----------------------------------- | ---- | ----- | -------------------------------------- |
| 戦線ゲージの右端                    | 24   | px    | 画面の右端から                         |
| 戦線ゲージの幅                      | 12   | px    |                                        |
| `GAUGE_TUNE.height`（`baseHeight` で伸ばす） | — | px | 戦線ゲージの高さ |
| 全長                                | 425  | m     | `M1_SECTORS` の `seaZ` 170 から `landZ` -255 |
| `cband`・`gate` の区画              | 15   | m     | 約5px                                  |
| `yard`・`magazine` の区画           | 30   | m     | 約11px                                 |
| 縮尺                                | 0.35 | px/m  | `GAUGE_TUNE.height` が `height 150` のとき（約） |
| `GAUGE_TUNE.frontThickness`         | 3    | px    | 戦線の線の太さ                         |
| `GAUGE_TUNE.mechSize`               | 6    | px    | 自機の菱形の大きさ                     |
| 自機の菱形の対角                    | 8.5  | px    | 回したときの対角（約）                 |
| 最小の区画の長さ                    | 5    | px    | `cband`・`gate` の 15m が約5px         |
| `GAUGE_TUNE.boundaryThickness`      | 1    | px    | 区画の境目の線の太さ                   |
| `GAUGE_TUNE.warnGap`（`warnGap`）   | 30   | m     | 通常から琥珀に変わる戦線からの距離     |
| `GAUGE_TUNE.isolatedGap`（`isolatedGap`） | 57 | m  | 孤立に変わる戦線からの距離             |
| `ISOLATION_TUNE.warnShareMul`       | 0.5  | 倍    | `warn` のときの敵弾の歩兵・味方機への割合 |
| `ISOLATION_TUNE.fireMul`            | 0.7  | 倍    | `isolated` のときの撃つ間隔            |
| `ISOLATION_TUNE.mortarEvery`        | 4    | 秒    | `isolated` の迫撃砲の予告の間隔        |
| `ISOLATION_TUNE.warn`               | 2.5  | 秒    | 予告の長さ                             |

### 歩兵と味方機のポップ

- 歩兵の戦死のポップ（SB-2272）: 戦線ゲージの下端から `FEEDBACK_TUNE.popGap` 下、右端からゲージと揃えた位置に、右寄せで「歩兵 戦死 ×N」（`hud.infantryFall`、`HUD_COLOR.amber`。赤は弾切れ・被弾に使うので分ける）を出す。
- 数は短い間に続けて倒れた歩兵の数（`battleFell` の `by` が `fire` か `shell`。間引かれた無線の分も数える）で、1体なら「×N」を付けない。
- `FEEDBACK_TUNE.popSec`（続けて倒れるたびに延びる）で消え、消えてから数が 0 に戻る。タッチの右下のボタンとは重ならない高さ。
- 残り秒と数は view だけが持ち（`PlayHud.pop`）、`GameModel` には入れない。カットシーンの間は HUD ごと隠れ、広場（`game.sectors === null`）では出さない。
- 味方機のポップ（SB-2323）: 味方機が倒れた（`allyDown`。台本の `allyFall` で倒れた分も含む）ときは、同じ場所に「狙撃機 撃破」「偵察機 撃破」（`hud.allyDown.sniper`・`hud.allyDown.scout`、`HUD_COLOR.warn` の赤）を kit ごとに `FEEDBACK_TUNE.allyPopSec` 出す。
- 味方機のポップは歩兵のポップより優先する。その間の歩兵の損耗は数えておき、味方機のポップが消えてから `popSec` のあいだ出す（両方を重ねない）。
- 味方機のポップの残り秒と kit は view だけが持ち（`PlayHud.allyPop`）、`GameModel` には入れない。カットシーンの間と広場では出さない。

| 名前                          | 値   | 単位 | 意味                                 |
| ----------------------------- | ---- | ---- | ------------------------------------ |
| `FEEDBACK_TUNE.popGap`        | 6    | px   | 戦線ゲージの下端からポップまで       |
| `FEEDBACK_TUNE.popSec`        | 2.5  | 秒   | 歩兵のポップの長さ                   |
| `FEEDBACK_TUNE.allyPopSec`    | 3.5  | 秒   | 味方機のポップの長さ                 |
| 歩兵のポップの右端            | 24   | px   | 戦線ゲージと揃える                   |

### 短い見出し

- 節目の間だけ、画面の上の方に「突破」「第二線突破」「トーチカ沈黙」のような短い見出しを出す（`HudModel.headline`。言語キーは `m1.breach`・`m1.breach2`・`m1.bunker-down`）。
- 出るのはその cue が発火してから `PAYOFF_TUNE.headlineSec` の間で、時刻は台本の `fired` から読む。

## 撃たれている感

撃たれている感（SB-1380）は `src/view/hurt.ts` が画面の縁に出す。要素 `#sbPlayHurt`（`z-index: 4`。キャンバスの上、HUD とカットシーンの帯の下）は出撃を作るときに1度だけ作り、カットシーンの間は HUD と同じく隠す。

- 毎フレームは縁と白みの `opacity`、色を抜く層の `backdrop-filter` を書き換えるだけ（変わるまで書かない）。
- 値は `HURT_TUNE` in `src/data/tune.ts`（すべて仮。`#view-hurt` の調整パネルで決める）。

- 被弾の方向: 出来事 `damaged` の `fromX`・`fromZ`（機体から撃った側への向き）と、画面の向き（本体と広場は画面の上 `QUARTER_TUNE.azimuth`。渡さないときは機体の `yaw`）から、その向きを 0 度とする角度を `hurtAngle` で出す。
- 画面の縁を8方向（正面・右前・右・右後ろ・後ろ・左後ろ・左・左前。`hurtEdge`）に分け、その方向の縁を `HURT_TUNE.edgeFade` 秒かけて赤く光らせる。同じ方向に重ねて受けたら消えるまでの時間を戻し、別の方向は同時に出る。
- 近い着弾: 爆発が機体から `HURT_TUNE.flashNear` m 以内で起きたら、`HURT_TUNE.flashFade` 秒かけて画面を白ませる。強さは近いほど強く、0m で `flashAlpha`、`flashNear` で 0。
- 爆発は迫撃砲・地雷のほか、自分が壊した目標・敵・物の爆発も同じに扱い（どれも「爆発」）、カットシーン中に着弾した砲弾でも白む。揺れは6章の爆発の `boomShakeAt` が近いほど強くする（ここでは足さない）。
- 装甲の減り: 装甲が `HURT_TUNE.armorDarkFrom` を下回ると、画面の縁を暗くし、`backdrop-filter` の `saturate()` で色を抜く。強さは減るほど強く、装甲 0 で `armorDarkMax`・`armorDrain`。
- 暗くする層と色を抜く層は分け、色を抜く層の `opacity` は 1 のままにする（同じ層に置くと暗さの `opacity` が抜けも弱めるため）。色を抜くのは縁だけで、画面の真ん中は残す。出撃を作り直す（やり直し）と戻る。

| 名前                          | 値   | 単位     | 意味                           |
| ----------------------------- | ---- | -------- | ------------------------------ |
| `HURT_TUNE.armorDarkFrom`     | 0.5  | 割合     | 縁を暗くし始める装甲（50%）    |

## 浜の空気感

上陸の戦場の空気（SB-1440）。煙と砂ぼこりと炎で視界が濁り、光が鈍い画面にする。見た目だけで、当たり・体力・動き・台本は変えない。値はすべて仮で、`#view-map` の調整パネル（`ATMOSPHERE_TUNE` の行）でその場で決める。

- 定義場所: 表は `ATMOSPHERE_TUNE`・`ATMOSPHERE_PLUMES`・`ATMOSPHERE_FIRES`・`ATMOSPHERE_LIGHT` in `src/data/atmosphere.ts`。
- 描くのは `buildAtmosphere`・`drawAtmosphere`・`applyAtmosphereLight`・`applyAtmosphereScreen`・`burnAtmosphere`・`removeAtmosphere`・`gradeFilterCss` in `src/view/atmosphere.ts`。
- ぼけた丸い質感の1枚の絵は `softDiscTexture` in `src/view/puff.ts`。
- 色は `PLUME_SMOKE_COLOR`・`PLUME_FADE_COLOR`・`HAZE_COLOR`・`FIRE_CORE_COLOR`・`FIRE_FLAME_COLOR`・`FIRE_GLOW_COLOR`・`LIGHT_SKY_COLOR`・`LIGHT_GROUND_COLOR`・`LIGHT_SUN_COLOR` in `src/data/colors.ts`。
- `buildWorld` がマップを作るときに `buildAtmosphere(map)` を呼び、出撃・`#view-map`・`#view-fx` などの同じマップが同じ空気を持つ（`#view-fx` のステージ 0 は効果なしの基準なので、空気も建てない）。
- 出撃の残骸の煙は空気の柱に一本化し、戦闘側の `wreckSmoke` は `PLAY_BATTLE_TUNE` で 0 にしている。

### 煙の柱

- `ATMOSPHERE_PLUMES` の置き場所（地図の残骸と砲撃の跡。上部 `columns` 本を使う。8〜12本が目安）から、`columnEvery` 秒ごとに1粒ずつ上がる。
- 粒は `rise` で上り、`windX`・`windZ` の一方向の風で流れ、上へ行くほど `plumeGrow` で大きくなりながら `PLUME_FADE_COLOR` へ薄れる。
- 粒は上限 `plumeCap` で、空いている枠を先に使い、枠が全部埋まっているときは新しい粒を捨てる（生きている粒は上書きしない）。粒は寿命の最後の2割（`PLUME_FADE_FROM`）で大きさを縮めて消える（`plumeFade`）。

### 低いかすみ

- 地面から高さ 0〜3m のあいだに、大きな半透明の板を `hazeSheets` 枚、カメラの方を向けて置く（`hazeWidth`・`hazeHeight`・`hazeY`）。
- `hazeDrift` でゆっくり流れ、地図の端で折り返す。今の距離の霧（`MAP_FOG`）と重なって奥行きを出す。

### 燃える残骸

- `ATMOSPHERE_FIRES` の数だけ残骸が燃える。炎は `flameEvery` 秒ごとに `flameCap` の枠へ上がり、`flameFlicker` で揺れ、明るい中心 `FIRE_CORE_COLOR` から橙 `FIRE_FLAME_COLOR` へ変わる（加算）。
- 足元には点光源を足さず、加算の板（`glowSize`・`glowOpacity`）で周りを照らす。
- 出撃中に壊れた物（`propDestroyed`・`destroyed`）は `burnAtmosphere` で自分の炎を持ち、その煙は `burnSmokeEvery` ごとに1粒上がる（上限 `burnFires`）。

### 光

- マップを作るとき、`applyAtmosphereLight` がシーンの半球光と向きのある光をその場で書き換える（ライトは増やさない）。
- 半球光は曇り空の `LIGHT_SKY_COLOR` と地面の `LIGHT_GROUND_COLOR`、強さ `ATMOSPHERE_LIGHT.hemi`。低い日の光は `LIGHT_SUN_COLOR`、強さ `ATMOSPHERE_LIGHT.sun`、向きは `BASE_LIGHTS.sunAt`（`src/data/looks.ts`）。物の面ごとに明暗が付く。
- 影（shadow map）は入れず、描く回数と時間の測定も並列作業のため未実施。

### 画面

- canvas に CSS の `filter`（`grade`。彩度を少し落とし、コントラストを上げ、少し暖色へ）、画面の端を暗くするビネット（`vignette`）、`GRAIN_TILE` のノイズ画像を重ねて毎フレーム位置をずらす粒状感（`grain`。`transform` で動かす）。
- 0 でその層を消す。
- canvas の `filter` は `view/look.ts` が look の項の後ろに `gradeFilterCss()` を足す。ビネットは `#sbAtmosphere`、粒状感は `body` 直下の `#sbAtmosphereGrain`（どちらも `z-index: 4`。canvas の上、HUD の下）に置く（粒状感の `overlay` を canvas と混ぜるため、ビネットの親の中には入れない）。
- `grade` は空気を建てたあいだだけ掛け、`removeAtmosphere` で look の `filter` だけに戻す。空気はポーズ中（`paused`）は動かない（`modes: ['play', 'title', 'result']`）。

### 爆発の形

- `view/boom.ts` の火球と煙は、`view/puff.ts` の同じ丸い板（カメラを向くビルボード）で描く。火球は加算で明るい中心と橙のふち、煙は中心が濃く外が透明。
- 数・寿命・色は `BOOM_DEFS`・`BOOM_CAP`・`BOOM_LOOK` が持つ。

### 描く回数

- 空気で増える描く回数は、煙・炎・照り返し・かすみの4つ（それぞれ1つの `InstancedMesh`）。粒の数は表の上限で決まる。

### 確認用の入口

- `#view-map` の調整パネルに `ATMOSPHERE_TUNE` の行（柱の本数・風・煙の寿命と濃さ・かすみの枚数と濃さ・燃える残骸の数・照り返し・画面の色・ビネット・粒状感）を出す。
- シーンの値は毎フレーム読み直し、画面の層と光は変更時（`onChange`）に `applyAtmosphere` で入れ直す。

## ブリーフィング

出撃の前に、上から見た地図と1行ずつの文で作戦を告げる画面（`briefing`）。画面は `src/app/briefing.ts`、地図の絵は `src/view/briefing.ts`、地図の記号と時計は `src/logic/briefing.ts`（純粋）、行と時間割の表は `src/data/briefings.ts`（型 `BriefingLine`・`BriefingSymbol` は `src/data/types.ts`）、色は `BRIEFING_COLOR` in `src/data/colors.ts`。声はなし。

- 入口: タイトルの「出撃」（`pressStart` in `src/app/play.ts`）だけ。中断があるときの確認（2回押し）を済ませたあとで開く。
- 「続きから」とやり直し（チェックポイントから・最初から）では出さない。出撃（`startSortie`）はブリーフィングを抜けたときに呼ばれ、そのあと導入のカットシーン（`landing`）が流れる。
- 流れ:
  1. 開くと `#sbApp`（タイトル）を隠して `#sbBriefing` を出し、`briefing` にする。時計は 0 から `update`（システム `sb-briefing`）で進む。
  2. 行は表（`M1_BRIEFING`）の `at` の秒に1行ずつ左から積まれ、最新の行だけ明るく出る。行が出ると、その行の `show` の記号が地図に出る。
  3. 最新の行が出した記号は点滅し、前の行の記号は点いたままになる。矢印は出てから `BRIEFING_TUNE.arrowSec` 秒かけて尾から頭へ伸びる。
  4. 全部の行が出ると「出撃」（`#sbBriefingGo`）が出て、「飛ばす」（`#sbBriefingSkip`）が消える。
- 操作: タップ・クリック（ボタン以外）・Enter・Space で次の行がすぐ出る（時計がその行の `at` になる）。全部出たあとの同じ操作か「出撃」で出撃へ進む。Esc か「飛ばす」はいつでも出撃へ進む。
- 開いたときの押下（タイトルの「出撃」のクリックと Enter）は数えない（`event.timeStamp` が開いた時刻より前のものは捨てる）。キーは capture 段階で受けて止める（同じ Esc が出撃を一時停止にしないため）。ボタンにフォーカスがあるときの Enter・Space はボタンのクリックとして1回だけ数える。
- 行の表（`M1_BRIEFING`）: 一巡は約 13 秒（最後の行の `at` 10 + `holdSec`）。`at` は 0 から増えていく。

| キー             | `at`（秒） | 出す記号             | 文（ja）                                       |
| ---------------- | ---------- | -------------------- | ---------------------------------------------- |
| `briefing.goal`  | 0          | `battery`            | 要塞の機関砲を黙らせろ                         |
| `briefing.enemy` | 4          | `pillboxes`・`squad` | 浜にトーチカと迫撃砲陣地がある                 |
| `briefing.wave1` | 7          | `wave1`              | 第1波の機体と共に上陸する                      |
| `briefing.depot` | 10         | `depot`              | 右手に敵の弾薬集積所がある。潰すと砲撃が弱まる |

- 地図: 手書きマップ（`M1B_HAND`）の範囲を canvas に上から描く。上が陸（−z）、下が海（+z。前の縁から `seaMargin` m 分の海も描く）。
- `briefingMap(map, path)` が `MapDef` から次を作る（座標を手で写さない）。
  - 地面の点: 防風杭・防波堤・崖の props（`BRIEFING_TERRAIN_KINDS`）
  - `site`: マップの目標1つにつき四角1つ。記号は `BRIEFING_TARGET_SYMBOL`（トーチカ → `pillboxes`、集積所 → `depot`、主砲と弾薬庫 → `battery`）
  - `dot`: 波 `b-squad`（`M1_BRIEFING_SQUAD_WAVE`）の出る場所。記号は `squad`。マップに迫撃砲陣地の場所は無いので、敵の行ではこの点で敵の居場所を示す
  - `arrow`: `wave1` はミッションの道 `beach-run`（`M1_BRIEFING_WAVE_PATH`）の前に、海の側の尾（前の縁から `waveStartGap` m 沖）を足したもの。第2波の矢印は無い（M1 のブリーフィングは第2波の行を持たない）
- 崩れる作戦（柱2）: M1 のブリーフィングは第2波の約束を見せない。
- 作戦が崩れて第2波の艇が沈む場面は、今の M1 の台本には無い（無線 `m1.wave2-lost` とカットシーン `wave2-sinks` の表だけが残る。8章）。ブリーフィング側に出撃中の表示は無い。
- 数値: `BRIEFING_TUNE` in `src/data/briefings.ts`（`holdSec`・`arrowSec`・`blinkHz`・`seaMargin`・`waveStartGap`）。

| 名前                  | 値  | 単位 | 意味                             |
| --------------------- | --- | ---- | -------------------------------- |
| `BRIEFING_TUNE.holdSec` | 3 | 秒   | 最後の行を出してから出撃までの待ち |

## 一時停止と中断

出撃を止めて、あとで続けられる（中断）か、やめる（放棄）ための仕組み。画面は `src/app/pause.ts`、中断と放棄の中身は `suspendSortie`・`abandonSortie`・`returnToTitle` in `src/app/play.ts`、保存は 5章。

- 止める: 出撃中（`play`）に P か Esc（`PAUSE_KEYS` in `src/data/keys.ts`）、または左上の「一時停止」（`#sbPauseBtn`。HUD の目標の上、右上の全画面のボタンと重ならない）で `paused` になる。
- ポインターロックを使わないので、Esc はそのまま `keydown` で届いて止まる。`paused` の間は `sb-play` のシステムが走らず、`step` も時計も進まない。
- カットシーンの間の Esc は飛ばしが先で、止めない（P は止める）。本体と広場では Esc の `keydown` がそのまま飛ばしの要求になる。止めている間に来た押し込みとメニューのクリック（`data-noskip` の要素）は飛ばしの要求に数えず、再開のときに溜まった要求も捨てる。
- メニュー（`#sbPause`。タッチの層より手前）: 「再開」「中断」「放棄」。再開は `play` に戻り、P か Esc でも戻る。
- 中断: 今の `GameModel` を `SUSPEND_KEY` に書き（5章）、タイトルへ戻って「続きから」（`#sbContinue`）を出す。
- 放棄: 押すと確認に変わる（「放棄する（報酬なし）」`#sbAbandonYes` と「やめる」`#sbAbandonNo`。確認の間の Esc は確認を閉じる）。
- 確定すると中断（あれば）も消してタイトルへ戻る。報酬もセーブも書かない。
- タイトルの「続きから」: 中断があるときだけ出す。押すと中断から `GameModel` を組み直し（`beginPlay`）、中断を消す。同じ中断から2回再開できない。
- タイトルの「出撃」: 中断があるときは1回目の押下で文字が「出撃する（中断を消す）」に変わり、2回目でブリーフィングを開く（ブリーフィングを抜けて出撃を始めると中断は消える）。Enter も同じ。ボタンにフォーカスがあるときの Enter はボタンのクリックとして1回だけ数える。
- タイトルへの戻り方: 中断・放棄はページを読み込み直してタイトルに戻る（結果の「タイトルへ」と同じ）。読み直さないと、出撃の見た目（光・色の膜・霧・地面の色）がタイトルの地面に残って白く飛ぶため。中断はセーブにあるので、読み直したタイトルに「続きから」が出る。
- 確認用: `titleReturn.reload` を切ると、ページを読み直さずにページの中でタイトルへ戻る（`returnToTitle` in `src/app/play.ts`）。

## 結果

- 機体の装甲が 0 になる（`downed`）と、`src/app/play.ts` の `update` が結果の画面（`showResult`）へ移す。
- 見出しは、やられたときが `result.downed`（「やられた」/ Downed）、台本の終わりのときが `result.title`（「突破」/ Breakthrough）。どちらも所要時間と「タイトルへ」が出る。
- やられたときだけ、さらに「チェックポイントから」（`#sbResultCheckpoint`。チェックポイントがあるときだけ）と「最初から」（`#sbResultRestart`）が出る。台本の終わりのときは出ない。
- 押すと、`beginPlay`（`startSortie` と同じ片付けと組み直し）で新しい `GameModel` を描き直し、結果の画面を消して `play` に戻る。やり直しの中身は 8章「チェックポイント」。
- 結果の画面はタッチの層（`#touch`）より上（z-index 6）に出し、出すときに `#touch` を隠す（スマホでボタンを押せるように）。

### 部隊

- `#sbResultRoster`: 所要時間の下、報酬の内訳の上に出す。見出しは `result.roster`（「部隊」/ Squad）。クリア・やられたのどちらでも出す。
- 歩兵は「生還した歩兵 N / 失った歩兵 M（予備 K）」（`result.roster.infantry`）。生きている数は `battle.crowd.soldiers` の `alive` な数（砲弾で倒れた兵は体力が残っていても `alive` が false）、失った数は `playLog.infantry`、予備は `GameModel.reserve`。
- 広場（`game.sectors === null`）では歩兵を数えないので、この行を出さない。
- 味方機は「生還した味方機 N / M」（`result.roster.allies`）と、倒れた味方機の kit と時刻（`result.roster.allyLost`・`result.roster.allyLoss`）。今の回で倒れている味方機だけを、`playLog.allies` のその機の最後の倒れた時刻の順に出す。記録はチェックポイントからのやり直しの前に倒れた分も持つので、そのまま並べると生還の数と合わない。
- 失った歩兵はやり直しをまたいで数える。数え方は `src/logic/roster.ts` の純粋な `resultRoster`。

### プレイの記録をコピー

- `#sbResultLog`（ja/en は `result.log`・`result.logCopied`）: クリア・やられたのどちらでも出す。押すと出撃の記録を Markdown のテキストにしてクリップボードに書き、書けたらボタンを「コピーした」に変える。書けない（安全でないページ・権限が無い）ときは `#sbResultLogText` の箱にテキストを出して選ぶ（`dev/tunePanel.ts` と同じ）。
- 記録の中身は、見出し（版・ミッション・クリア/撃破・所要時間・リトライ回数）、区画ごとの前線/確保/安定の時刻と秒・倒した数・自機の傷、倒した者（自機の主砲・副武器・拳・味方機・歩兵・台本・爆破・ほか）の数、失った歩兵の数と味方機の id・時刻・区画、予備兵力の終わりの数と尽きた時刻（SB-2320）、やり直しの時刻とチェックポイント、無線の積んだ時刻・出た時刻・遅れ・キー。
- 無線は最大 80 行で、超えた分は記録にも持たず数だけ数え（`radioOmitted`。長い出撃で記録・チェックポイント・中断が膨らまないように）、「ほか N 行（省略）」とだけ書く。
- 区画・倒した者・無線の表には単位と数え方の注を1行ずつ付ける。コピーできないときはボタンを「下の枠から選んでコピーする」に変える。
- 捨てられた無線は「捨てた（理由）」と書く（理由は、古さ・前線が先へ進んだ・列があふれた。`stepRadio` の古さ判定と `queueRadio` のあふれの所で記録し、遅れの欄には捨てるまで待った秒を出す）。
- やり直しでは、チェックポイントの列に残っていた無線を積み直した行として記録する。
- 記録は `src/logic/playLog.ts`（純粋。乱数を引かない）が持ち、`GameModel.playLog` に置く。
- 敵が倒れたら、`damageEnemy` の呼び出し元が渡す出どころ（`mech-main`・`mech-sub`・`mech-melee`・`ally`・`infantry`・`assist`・`blast`・`other`）で、倒れたときの前線の区画と全体の両方に数える。
- 無線は `queueRadio` が積んだ時刻とキー、`stepRadio` が帯に出た時刻を記録する（キーは `radioQueue` の `log`）。自機の傷は `damageMech` が実際に減った装甲で数える。歩兵は `battleFell`、味方機は `allyDown` の出来事から `step` の終わりに数える。
- チェックポイントからのやり直しは記録を消さず、やり直しの時刻とチェックポイントを足して続ける（区画の時刻はそのとき遊んでいる回のもので上書きする）。「最初から」は新しい記録にする。
- `playLog` は中断に保存する（`SUSPEND_VERSION = 44`）。
