# Guild of Lanterns

試作。ページで組んで、戦闘を2Dで見られる。

ガンビットを組んでオートの戦闘を見守るゲームの試作。値はすべて仮で、名前を付けて置く（戦闘の値は `src/data/`、画面の値も `src/data/view.ts`）。

## 1. 戦闘の形

- 固定の刻みで時間を進め、味方か敵のどちらかが全滅するまで回す。上限の時間を過ぎて両方が生きていれば引き分けにする。定義は `runBattle` in `src/logic/battle.ts`。
- 画面は `createBattle` で戦闘を作り、`stepBattle` で1刻みずつ進める。`runBattle` は最後まで進めて結果を返す。どれも `src/logic/battle.ts`。
  - 各キャラは行動ゲージを持ち、速さに比例して溜まる。`BATTLE_TUNE.gaugeMax` に達したら行動を1つして、ゲージを 0 に戻す。
  - 刻みは `BATTLE_TUNE.dt`、上限は `BATTLE_TUNE.maxSec`。
  - 同じ種・同じ設定なら、勝敗・時間・残り HP は同じになる。乱数は `src/logic/battle.ts` の `battle` 列だけから引き、種は engine の `createStreams` に渡す。
  - 1刻みの出来事は `BattleEvent`。誰が・何を・どのルールで・誰に・何点を行い、対象ごとに効き具合 `HitEffect` を持つ。
    - ダメージは `BATTLE_TUNE.damageVarianceMin`〜`BATTLE_TUNE.damageVarianceMax` の間で振れる。
    - 攻撃は `CRIT_TUNE.chance` の割合で会心になり、そのダメージは `CRIT_TUNE.mul` 倍になる。対象は会心の印 `crit` を持ち、効き具合とは別に扱う。
    - 効き具合はダメージに掛かった倍率から決める。1より大きければ `strong`、1より小さければ `weak`、それ以外は `normal`。会心の倍率と振れ幅は含めない。
    - 弓使いの飛ぶ敵への物理攻撃、硬い敵への魔法攻撃、属性の相性で強い攻撃を `strong` にする。硬い敵への物理攻撃と、属性の相性で弱い攻撃を `weak` にする。
    - 近接が届かない飛ぶ敵を狙ったときは、対象を `blocked` として出来事に残す。
- 位置は `SEAT_TUNE.seats` 個の席で表す。席1から `SEAT_TUNE.frontSeats` までが前列、残りが後列。攻撃の届く距離は、自分の列と相手の列の組み合わせで `ROW_REACH` の値になる。
  - 攻撃は、撃つ側の届く距離より遠い相手には届かない。判定は `reachHolds` in `src/logic/reach.ts`。
  - 職業の普通の攻撃の届く距離は `CLASS_TUNE.reach`。
  - 剣士が後列にいると、どの相手にも届かない。弓使いが前列にいると、近くを狙えるがダメージが `CLASS_TUNE.frontPenalty` 倍になる。
  - 敵も種類ごとに届く距離を持ち、`ENEMIES.<kind>.reach` で決まる。
  - 席の番号から列と段を出す `seatRow`・`seatColumn` は `src/data/roster.ts`。列は押し出しで同じ列の前の席へ動くために使い、ほかの意味は持たせない。
- 飛ぶ敵は、空中にいる間と降りている間を繰り返す。近接は降りている間だけ届き、そのうえで行の距離が `reach` の内側にある必要がある。
  - 空中の時間は `BATTLE_TUNE.flyingAirSec`、降りている時間は `BATTLE_TUNE.flyingLandSec`。
- 片方の前列が全員倒れたら、その側の後列の生きているキャラをすぐ前列に移す。味方も敵も同じ。
  - 味方は同じ列の前の席（4→1、5→2、6→3）へ動き、列も前列になる。前の席は空いている。
  - 敵は席を持たないので、列だけが前列になる。並び順は変えない。
  - 後列へ下がるは、前列が空になるならできない。前列には必ず誰かがいる。
  - 押し出しは `pushFront` の出来事にし、動く前と後の席を持つ。画面では押し出されたキャラが前の段の席へ `VIEW_TUNE.pushSec` の時間で動く。
- 味方は `PARTY` の4人、またはギルドから出る仲間。味方のレベルは1人ずつ `BattleOptions.levels`・伸び方は `BattleOptions.growth` で渡す。敵は `BattleOptions.enemyLevel` のレベルで戦う。
- 出る仲間の席は、戦闘の入力 `BattleOptions.party` の並びで渡す。席の番号の小さい順に並べる。
  - 敵の「いちばん近い味方」は、前列を先に、同じ列では今の席の番号が小さい順に選ぶ。味方の「いちばん近い敵」も同じ。
  - 前列の人数の決まりは11章のギルドの画面。
- 1回の戦闘は `BATTLE_TUNE.maxSec` で必ず終わる。時間切れは引き分けとして数える。

## 2. 職業

- 4つの職業は `CLASSES` in `src/data/classes.ts`。攻撃の種類は、剣士が近接、弓使いが遠距離、魔法使いと僧侶が魔法。
  - 剣士は前列で近接攻撃する。届く距離は `CLASS_TUNE.reach` で、後列からは届かない。飛んでいる敵には降りている間だけ届く。
  - 弓使いは後列から遠距離で攻撃する。届く距離は `CLASS_TUNE.reach` で、前列にいるとダメージが `CLASS_TUNE.frontPenalty` 倍になる。飛んでいる敵への物理攻撃は `BATTLE_TUNE.archerFlyingMul` 倍になる。
  - 魔法使いは後列から魔法で攻撃する。届く距離は `CLASS_TUNE.reach`。範囲攻撃は MP を使い、次の行動までのゲージが多い。
  - 僧侶は後列から光の属性の魔法で攻撃する。届く距離は `CLASS_TUNE.reach`。回復・守りの祈り・浄化の光に MP を使う。
- レベルの伸びは職業ごとに `CLASS_TUNE` in `src/data/tune.ts`。レベル1を基準に、レベルが1上がるごとに表の値を足す。
  - 仲間の伸び方（早熟・普通・大器晩成）は、この伸びを各レベルに配る割合を変える（10章）。
  - 伸びは、HP・攻撃・防御のどれもおおよそ1割になるようにしてある。
  - MP は魔法使いと僧侶だけ、気力は剣士と弓使いだけ増える。技の費用は3章。
  - 剣士と弓使いは技に気力を使い、魔法使いと僧侶は技に MP を使う。

| 職業 | 攻撃 | HP | 攻撃 | 防御 | 速さ | MP | 気力 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 剣士 `swordsman` | 近接 | 110 | 20 | 6 | 12 | 0 | 20 |
| 弓使い `archer` | 遠距離 | 80 | 19 | 4 | 11 | 0 | 18 |
| 魔法使い `mage` | 魔法 | 70 | 21 | 3 | 7 | 30 | 0 |
| 僧侶 `cleric` | 魔法（光） | 70 | 15 | 3 | 7 | 30 | 0 |

`PARTY` は剣士2人を前列、弓使いと魔法使いを後列に置く。

## 3. 属性と技

- 属性は `ELEMENTS` in `src/data/elements.ts` の6つ。火・水・風・土・光を味方の技が使い、闇は敵だけが持つ。
- 相性は `ELEMENT_BEATS` in `src/data/elements.ts`。

| 属性 | 強い相手 |
| --- | --- |
| 火 `fire` | 風 `wind` |
| 風 `wind` | 土 `earth` |
| 土 `earth` | 水 `water` |
| 水 `water` | 火 `fire` |
| 光 `light` | 闇 `dark` |
| 闇 `dark` | なし |

- 強い相手を攻撃するとダメージが `ELEMENT_TUNE.strongMul` 倍、弱い相手だと `ELEMENT_TUNE.weakMul` 倍になる。相性の無い相手と属性の無い敵には掛からない。
- 相性はダメージの効き具合 `HitEffect` にそのまま出る。`strong` と `weak` の見せ方は15章。
- 敵の属性は `ENEMIES.<kind>.element` in `src/data/enemies.ts`。属性を持たない敵も置ける。
- 魔法使いの属性攻撃は、`ELEMENT_TUNE.attackMul` を基本の倍率にし、選んだ属性で相性を見る。
- 魔法使いの仲間が使える属性は `MAGE_ELEMENTS` in `src/data/roster.ts`。表に無い属性の技と、その属性を指す条件は組めない。

### 技

- 技はガンビットの行動として選ぶ。定義は `ACTION_KINDS` in `src/ui/save.ts`、戦闘での動きは `allyAct` in `src/logic/battle.ts`。
- 全員が持つ行動は `COMMON_ACTIONS` in `src/data/gambits.ts` の `attack`・`guard`・`moveFront`・`moveBack`。それ以外の `ACTION_KINDS` を技と呼び、仲間の画面と組む画面に名前のチップで並べる。
- 剣士は挑発・強打・足払い・突撃・かばう、弓使いは狙い撃ち・連射・牽制射撃・足止めの矢、魔法使いは5属性の攻撃と小回復・範囲攻撃、僧侶は回復・守りの祈り・浄化の光を持つ。費用と効果は6章の行動。
- 職業の技は、その仲間の熟練の段で覚える（10章）。作戦の一覧の報酬には含めない。
- 職業ごとに盤面を変える動詞を分ける。剣士は敵の狙いを自分へ引き、弓使いは敵の動きを遅らせて後列を崩し、魔法使いはダメージと属性を扱い、僧侶は味方を癒やして受けるダメージをやわらげる。
- 僧侶の普通の攻撃は光の属性で、ダメージの相性は `ELEMENT_BEATS` に従う。
- 気力か MP が足りない技の行は飛ばし、下の行へ進む。どの行も使えないときは、いちばん近い敵を普通の攻撃で攻撃する（6章）。
- 技は自分の職業のものだけ組める。使える技の選び分けは `actionAllowed` in `src/ui/save.ts`。

## 4. 敵の性質

- 敵の種類は `ENEMIES` in `src/data/enemies.ts`。性質（`traits`）は、ガンビットの条件が探す目印になる。
  - 飛ぶ `flying`: 空中にいる間は近接が届かない。ときどき降りてくる。
  - 回復役 `healer`: ほかの敵が傷つくと、攻撃の代わりにその敵を回復する。回復する割合は `BATTLE_TUNE.healRatio`、回復を始める残り HP の割合は `BATTLE_TUNE.healerHpRatio`。
  - 硬い `tough`: 物理攻撃のダメージが `BATTLE_TUNE.toughPhysicalMul` 倍になる。魔法攻撃のダメージは `BATTLE_TUNE.toughMagicMul` 倍になる。
- 敵の行動には時間のかかるものがある。行動ゲージが溜まったあと、`BATTLE_TUNE.castSec` か `BATTLE_TUNE.chargeSec` だけ詠唱・溜めをしてから効く。定義は `enemyAct`・`resolveCast` in `src/logic/battle.ts`。
  - 祈祷師の回復は詠唱あり。
  - 大男の重い一撃は溜めあり。狙いは溜め始めに決まり、着弾のときにその大男を挑発した剣士がいればその剣士へ向く。ダメージは `BATTLE_TUNE.bruteHeavyMul` 倍。
  - 森の主の重い一撃は溜めあり。行動 `BATTLE_TUNE.forestLordChargeEvery` 回ごとに撃ち、狙いは溜め始めに決まり、着弾のときにその主を挑発した剣士がいればその剣士へ向く。ダメージは `BATTLE_TUNE.forestLordHeavyMul` 倍。
  - 森の主は HP が最大の `BATTLE_TUNE.forestLordSummonHpRatio` の割合を切ると1度だけ、取り巻きの狼を `BATTLE_TUNE.forestLordSummonWolves` 体、敵の空いた席に呼ぶ。狼は前列の空きを先に使い、前列が埋まっていれば後列に置く。
  - 嵐の範囲攻撃は詠唱あり。生きている味方すべてに `BATTLE_TUNE.stormAreaMul` 倍のダメージを与える。
  - 狙撃手は、後列にいる生きている味方のうち HP の割合が最も低い1人を狙う。後列に誰もいなければ、前列にいる生きている味方から同じ選び方で1人を狙う。挑発されていれば挑発した剣士を狙う。
  - 詠唱と溜めの間も行動ゲージは溜まる。止められるとゲージは空に戻る。
- 物理攻撃のダメージは、攻撃側の攻撃に `BATTLE_TUNE.physicalAtkMul` を掛け、相手の防御に `BATTLE_TUNE.physicalDefMul` を掛けて引く。
- 魔法攻撃のダメージは、攻撃側の攻撃に `BATTLE_TUNE.magicAtkMul` を掛け、相手の防御に `BATTLE_TUNE.magicDefMul` を掛けて引く。
- どちらのダメージも `BATTLE_TUNE.damageVarianceMin`〜`damageVarianceMax` の幅で振れ、最低 1 になる。
- 敵の届く距離は `ENEMIES.<kind>.reach` で、行の距離より遠い相手には届かない。
- 敵の属性は `ENEMIES.<kind>.element`。相性は3章。
- 敵の値は `ENEMY_GROWTH.tableLevel` のレベルの値として `ENEMIES` の表に置く。レベルが1つ上がるごとに、表の値に `ENEMY_GROWTH` の割合を足す。計算は `enemyStats` in `src/logic/growth.ts`。

| 敵 | 性質 | 属性 | 攻撃 | 届く距離 | HP | 攻撃 | 防御 | 速さ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 兵 `grunt` | なし | 土 | 近接 | 1 | 82 | 18 | 5 | 9 |
| 狼 `wolf` | なし | 風 | 近接 | 1 | 50 | 14 | 3 | 13 |
| 鳥 `harpy` | 飛ぶ | 風 | 近接 | 2 | 70 | 17 | 4 | 12 |
| 祈祷師 `shaman` | 回復役 | 火 | 魔法 | 3 | 75 | 12 | 4 | 8 |
| ゴーレム `golem` | 硬い | 土 | 近接 | 1 | 215 | 27 | 12 | 6 |
| 大男 `brute` | 硬い | 土 | 近接 | 1 | 290 | 34 | 9 | 7 |
| アンデッド `undead` | なし | 闇 | 近接 | 1 | 95 | 19 | 5 | 9 |
| 嵐 `storm` | 飛ぶ | 風 | 近接 | 2 | 160 | 21 | 16 | 10 |
| 亡霊 `revenant` | なし | 闇 | 近接 | 1 | 230 | 28 | 16 | 8 |
| 狙撃手 `sniper` | なし | 風 | 遠距離 | 3 | 58 | 25 | 4 | 11 |
| 森の主 `forestLord` | なし | 土 | 近接 | 1 | 795 | 24 | 9 | 7 |

## 5. 遭遇

- 遭遇は `ENCOUNTERS` in `src/data/encounters.ts` の10種類。敵の並びは前列・後列で決める。
- 遭遇ごとに、狙う順や位置で結果が変わる組み合わせにする。
- 森の遭遇は風と土の敵が多く、火と水の攻撃が刺さる。

| 遭遇 | 前列 | 後列 | 属性 |
| --- | --- | --- | --- |
| `field` | 兵4・狼2 | なし | 土・風 |
| `sky` | ゴーレム1 | 鳥2 | 土・風 |
| `pack` | 狼6 | 祈祷師2 | 風・火 |
| `guard` | ゴーレム1・兵2 | 祈祷師1 | 土・火 |
| `mixed` | ゴーレム1・狼2 | 鳥2・祈祷師1 | 土・風・火 |
| `brute` | 大男1・狼2 | 鳥2 | 土・風 |
| `gale` | 嵐1 | 鳥2 | 風 |
| `crypt` | 亡霊1・アンデッド2 | 祈祷師1 | 闇・火 |
| `ambush` | 兵2 | 狙撃手2 | 土・風 |
| `lord` | 森の主1 | 鳥1 | 土・風 |

## 6. ガンビット

- 1人ごとに、条件と行動の組を上から並べた表を持つ。条件は狙う相手を1体選び、行動はその相手に何をするかだけを持つ。定義は `GAMBITS` in `src/data/gambits.ts`、読む仕組みは `chooseRule` in `src/logic/gambit.ts`（票2446）。
  - 上から見て、条件が相手を選び、その相手に行動が届く最初の行を使う。
  - 1人が持てるルールは `GAMBIT_TUNE.slots` まで。超えた分は読まない。
  - 敵を選ぶ条件は、その行の行動が届く敵の中から選ぶ。条件が誰も選ばない行と、届く敵が条件に当てはまらない行と、気力か MP が足りない行は飛ばして次の行へ進む。
  - どの行も使えないときは、作戦の一番下の固定の行「それ以外 → 行動」で動く。条件はいちばん近い届く敵か自分で、行動に合わせる。
  - 条件と行動は、条件が選ぶ相手の種類と行動が向く相手の種類が同じときだけ組める。行動によっては、組める条件をさらに絞る（範囲攻撃）。
- 相手の種類は敵・味方・自分。行動が向く相手は `ACTION_TARGET`、条件が選ぶ相手は `CONDITION_TARGET`、行動ごとに絞る条件は `ACTION_CONDITIONS` の表で持つ（`pairAllowed` in `src/data/gambits.ts`）。
- 一番下の固定の行「それ以外」は作戦の枠を使わない。消せない・動かせない。行動は `COMMON_ACTIONS` の4つから選び、最初は攻撃。条件は行動が敵に向くなら「いちばん近い届く敵」、自分に向くなら「自分」にする。判定は `fallbackChoice`・`fallbackCondition` in `src/logic/gambit.ts`。
- 同じ選び方で相手が複数いるときは、次の表の順で1体を選ぶ。前列を先に見る選び方は、前列にいなければ後列を見る。敵を選ぶ条件は、その行の行動が届く敵だけを見る。

| 条件 | 選ぶ相手 |
| --- | --- |
| いちばん近い敵 `nearestEnemy` | 生きている敵のうち、前列を先に、席の番号が小さい順に1体 |
| 敵が n 体以上 `enemyCountAtLeast` | 生きている敵が n 体以上のとき、届く敵のうちいちばん近い敵。生きている敵が n 体未満なら誰も選ばない |
| HP がいちばん低い敵 `lowestHpEnemy` | 生きている敵のうち HP が最も低い1体。同じ HP なら前列、席の番号が小さい順 |
| 回復役の敵 `healerEnemy` | 回復役の生きている敵。前列を先に、席の番号が小さい順 |
| 飛んでいる敵 `flyingEnemy` | 飛ぶ生きている敵。前列を先に、席の番号が小さい順 |
| 後列の敵 `backRowEnemy` | 後列にいる生きている敵。並び順が先の1体 |
| 硬い敵 `toughEnemy` | 硬い生きている敵。前列を先に、席の番号が小さい順 |
| 詠唱・溜め中の敵 `castingEnemy` | 詠唱か溜めをしている生きている敵。前列を先に、席の番号が小さい順 |
| この属性に弱い敵 `enemyWeakTo` | 選んだ属性に負ける生きている敵のうち HP が最も低い1体。同じなら前列、席の番号が小さい順 |
| 自分を狙っている敵 `enemyTargetingSelf` | 前回の自分の行動のあとに自分を狙った生きている敵。前列を先に、席の番号が小さい順 |
| 味方を狙っている敵 `enemyTargetingAlly` | 前回の自分の行動のあとに自分以外の生きている味方を狙った敵。前列を先に、席の番号が小さい順 |
| HP が n% 以下の味方 `allyHpBelow` | 最大 HP の n% 以下の生きている味方（自分を含む）のうち、HP の割合が最も低い1人 |
| 前列の味方 `frontAlly` | 前列の生きている味方のうち HP が最も低い1人。同じなら席の番号が小さい順 |
| HP が n% 以下の自分 `selfHpBelow` | 自分の HP が最大の n% 以下のとき、自分 |
| 毎回（自分） `alwaysSelf` | 毎回、自分 |

- `enemyCountAtLeast` の n は `GAMBIT_TUNE.enemyCounts` の2・3・4から選ぶ。
- 行動の費用（気力か MP とその量）は `ACTION_COST` in `src/data/gambits.ts` にまとめる。

| 行動 | 向く相手 | すること |
| --- | --- | --- |
| 攻撃 `attack` | 敵 | 選ばれた敵に1回攻撃する |
| 強打 `heavyBlow` | 敵 | 剣士が気力を `BATTLE_TUNE.heavyBlowSpiritCost` 使い、選ばれた敵に `BATTLE_TUNE.heavyBlowMul` のダメージを与える。使ったあと行動ゲージが `BATTLE_TUNE.heavyBlowGaugePenalty` だけ戻る |
| 足払い `trip` | 敵 | 剣士が気力を `TRIP_TUNE.spiritCost` 使い、選ばれた敵の行動ゲージを `TRIP_TUNE.gaugeLoss` だけ減らす。詠唱・溜め中なら終わりを `TRIP_TUNE.castDelaySec` だけ遅らせる |
| 突撃 `assault` | 敵 | 剣士が気力を `ASSAULT_TUNE.spiritCost` 使い、選ばれた敵に1回攻撃する。後列にも届くが飛んでいる敵には届かない。使ったあと行動ゲージが `ASSAULT_TUNE.gaugePenalty` だけ戻る |
| 挑発 `taunt` | 敵 | 剣士が気力を `BATTLE_TUNE.tauntSpiritCost` 使い、`TAUNT_TUNE.sec` の間、選ばれた敵1体の普通の攻撃と溜めの狙いを自分に向けさせる。ほかの敵の狙いは変えない |
| 狙い撃ち `aimedShot` | 敵 | 弓使いが気力を `BATTLE_TUNE.aimedShotSpiritCost` 使い、選ばれた敵に `BATTLE_TUNE.aimedShotMul` のダメージを与える。硬い敵にはさらに `BATTLE_TUNE.aimedShotToughMul` 倍。後列にも届き、前列でもダメージが落ちず、使ったあと行動ゲージが `BATTLE_TUNE.aimedShotGaugePenalty` だけ戻る |
| 連射 `doubleShot` | 敵 | 弓使いが気力を `BATTLE_TUNE.doubleShotSpiritCost` 使い、1発目は選ばれた敵に、2発目はそれ以外の生きている敵のうち HP がいちばん低い敵に `BATTLE_TUNE.doubleShotMul` の攻撃をする。ほかに生きている敵がいなければ2発目も同じ敵に撃つ |
| 牽制射撃 `interruptShot` | 敵 | 弓使いが気力を `INTERRUPT_TUNE.spiritCost` 使い、選ばれた敵を撃つ。詠唱・溜め中なら止め、行動ゲージを空に戻す |
| 足止めの矢 `slowArrow` | 敵 | 弓使いが気力を `SLOW_TUNE.spiritCost` 使い、選ばれた敵に `SLOW_TUNE.shotMul` のダメージを与え、`SLOW_TUNE.sec` の間その敵の行動ゲージの溜まりを `SLOW_TUNE.gaugeMul` 倍にする |
| 火・水・風・土・光の攻撃 `fireAttack`・`waterAttack`・`windAttack`・`earthAttack`・`lightAttack` | 敵 | 魔法使いが MP を `BATTLE_TUNE.elementMpCost` 使い、選ばれた敵をその属性で攻撃する |
| 範囲攻撃 `aoe` | 敵 | 魔法使いが MP を `AOE_TUNE.mpCost` 使い、生きている敵すべてにダメージを与える。選ばれた敵は撃つかどうかだけを決める |
| 小回復 `mend` | 味方 | 魔法使いが MP を `BATTLE_TUNE.mendMpCost` 使い、選ばれた味方の HP を `BATTLE_TUNE.mendHealRatio` だけ回復する |
| 回復 `heal` | 味方 | 僧侶が MP を `CLERIC_TUNE.healMpCost` 使い、選ばれた味方の HP を `CLERIC_TUNE.healRatio` だけ回復する |
| 守りの祈り `prayer` | 味方 | 僧侶が MP を `CLERIC_TUNE.wardMpCost` 使い、選ばれた味方が受けるダメージを `CLERIC_TUNE.wardSec` の間 `CLERIC_TUNE.wardTakenMul` 倍にする |
| 浄化の光 `purify` | 敵 | 僧侶が MP を `CLERIC_TUNE.purifyMpCost` 使い、選ばれた敵に光の属性で `CLERIC_TUNE.purifyMul` のダメージを与える |
| 守る `guard` | 自分 | 次の自分の行動まで、受けるダメージを `BATTLE_TUNE.guardTakenMul` 倍にする |
| かばう `coverFront` | 味方 | 次の自分の行動まで、選ばれた味方への攻撃を自分が受ける。剣士だけ |
| 前列へ出る `moveFront` | 自分 | 自分の列を前列にする |
| 後列へ下がる `moveBack` | 自分 | 自分の列を後列にする。前列が空になる下がり方はできない |

- 攻撃は職業の普通の攻撃で、剣士と弓使いは物理、魔法使いと僧侶は魔法になる。僧侶の普通の攻撃は光の属性を持つ。
- 範囲攻撃は、`enemyCountAtLeast` と `nearestEnemy` の条件だけと組める。条件が敵を1体選んだときに撃ち、その相手を中心にはしない。
- 気力か MP が足りない行は飛ばして下の行へ進む（6章）。
- 範囲攻撃のダメージは、総量 `AOE_TUNE.total` を当たる敵の数で分ける。1体あたりは `AOE_TUNE.minShare` 以上 `AOE_TUNE.maxShare` 以下になる。
- 範囲攻撃のあと、次の行動までのゲージは `AOE_TUNE.gaugeCost` 倍になる。
- 属性の攻撃に範囲版は無い。

### 比べる組

| 組 | 職業 | 条件 → 行動 |
| --- | --- | --- |
| 何も考えない `naive` | 全員 | いちばん近い敵 → 攻撃 |
| 飛ぶ敵を狙う `flying` | 剣士 | いちばん近い敵 → 攻撃 |
| | 弓使い | 飛んでいる敵 → 攻撃／いちばん近い敵 → 攻撃 |
| | 魔法使い | 硬い敵 → 攻撃／いちばん近い敵 → 攻撃 |
| 回復役を先に `healer` | 剣士 | 自分の HP が低い → 守る／いちばん近い敵 → 攻撃 |
| | 弓使い | 回復役の敵 → 攻撃／飛んでいる敵 → 攻撃／いちばん近い敵 → 攻撃 |
| | 魔法使い | 回復役の敵 → 攻撃／硬い敵 → 攻撃／いちばん近い敵 → 攻撃 |
| 硬い敵に魔法 `tough` | 剣士 | HP がいちばん低い敵 → 攻撃／自分の HP が低い → 守る／いちばん近い敵 → 攻撃 |
| | 弓使い | 飛んでいる敵 → 攻撃／いちばん近い敵 → 攻撃 |
| | 魔法使い | 硬い敵 → 攻撃／いちばん近い敵 → 攻撃 |
| 群れに範囲 `horde` | 剣士 | いちばん近い敵 → 攻撃 |
| | 弓使い | 回復役の敵 → 攻撃／いちばん近い敵 → 攻撃 |
| | 魔法使い | 敵が3体以上 → 範囲攻撃／硬い敵 → 攻撃／いちばん近い敵 → 攻撃 |
| 守り重視 `guard` | 剣士 | 自分の HP が低い → 守る／味方の HP が低い → かばう／いちばん近い敵 → 攻撃 |
| | 弓使い | 自分の HP が低い → 後列へ下がる／回復役の敵 → 攻撃／いちばん近い敵 → 攻撃 |
| | 魔法使い | 味方の HP が低い → 小回復／硬い敵 → 攻撃／いちばん近い敵 → 攻撃 |
| 何でも少しずつ `jack` | 剣士 | 自分の HP が低い → 守る／いちばん近い敵 → 攻撃 |
| | 弓使い | 飛んでいる敵 → 攻撃／回復役の敵 → 攻撃／いちばん近い敵 → 攻撃 |
| | 魔法使い | いちばん近い敵 → 範囲攻撃／硬い敵 → 攻撃／いちばん近い敵 → 攻撃 |
| HP が低い敵を狙う `focus` | 剣士 | 自分の HP が低い → 守る／HP がいちばん低い敵 → 攻撃 |
| | 弓使い | 回復役の敵 → 攻撃／HP がいちばん低い敵 → 攻撃 |
| | 魔法使い | 硬い敵 → 攻撃／HP がいちばん低い敵 → 攻撃 |
| 属性を合わせる `elements` | 剣士 | 自分の HP が低い → 守る／HP がいちばん低い敵 → 攻撃 |
| | 弓使い | 回復役の敵 → 攻撃／HP がいちばん低い敵 → 攻撃 |
| | 魔法使い | 火に弱い敵 → 火で攻撃／光に弱い敵 → 光で攻撃／いちばん近い敵 → 攻撃 |

## 7. 闘技場

- 闘技場は決まった順の試合を勝ち抜く本筋の遊び。試合・敵の並び・報酬は `ARENA_MATCHES` in `src/data/arena.ts`、進行は `src/logic/arena.ts`。
  - 試合はテーマ別のリーグに分かれ、リーグの中で順に開く（8章）。
  - 試合の数と並びは `ARENA_MATCHES` で決まる。勝つと次の試合が開き、開いた試合と勝った試合は何度でも戦い直せる。
  - 敵のレベルはリーグごとの `ARENA_ENEMY_LEVELS` で決める。リーグの最初の試合が `start`、次の試合ごとに `step` を足し、`max` で止める。仲間はそれぞれ自分のレベルで戦う（10章）。
  - 前半は新しい作戦で解ける相手、後半は作戦を組み合わせないと解けない相手にする。
- 条件は仲間が最初から持つ。作戦の一覧の条件は、名簿の仲間が持つ条件の合わせになる。定義は `COMMON_CONDITIONS`・`CLASS_CONDITIONS` in `src/data/roster.ts`、キャラの条件の候補は `MEMBER_CONDITION_POOL` in `src/data/memberPool.ts`、合わせ方は `arenaParts`（9章）。
  - 全員が共通の4つを持ち、職業とキャラがそれぞれ条件を足す（10章）。
  - 行動は全員が `attack`・`guard`・`moveFront`・`moveBack` を持ち、1人 `ARENA_BASE.slots` 作戦の枠。職業の技は熟練で覚える（10章）。
  - 剣士は最初から `selfHpBelow` と `guard` を組んで、HP が減ったら守るを選べる。
  - 組む欄には、その仲間が持つ条件と行動だけを出し、`memberRuleAllowed` が許さない組は保存から読み直しても落とす。
- 試合と制覇の報酬は、作戦の枠・席・仲間と、試合に初めて勝ったときのお金。条件と行動は報酬にしない。報酬が空の試合があってよい。定義は `ARENA_MATCHES`・`ARENA_WIN_TUNE` in `src/data/arena.ts`。
  - 試合に初めて勝つと、その試合の敵のレベルに `ARENA_WIN_TUNE.firstWinMoneyPerEnemyLevel` を掛けたお金が `GuildProgress.money` に入る。勝ち直しでは入らない。リーグの制覇の報酬は変えない。
  - 見習いリーグの試合の報酬はなく、2つ目以降のリーグが持つ作戦の枠と席は、その前のリーグの制覇で必ずもらう（8章）。
  - 報酬の各作戦は、使い方の例 `example` を1つ持つ。例の条件と行動は、その時点の仲間が持つ物だけを指し、組める組にする。
  - 報酬を受け取ったときは、制覇・仲間が加わる・技や作戦の枠が開く音を順に鳴らす（15章）。勝利は勝利のジングルだけを鳴らす。
- 試合は `startArenaBattle` で始め、`finishArenaMatch` で勝ち負けと次の試合・報酬・リーグの制覇を決める。
  - 戦闘は `BattleOptions.enemies`（試合の並び）、`BattleOptions.party`（出る仲間）、`BattleOptions.levels`・`BattleOptions.growth`（仲間ごとのレベルと伸び方）、`BattleOptions.enemyLevel`（試合の敵のレベル）、`BattleOptions.slotLimit`（仲間のうち一番多い作戦の枠）、`BattleOptions.masteryRanks`（出る仲間の熟練の段）を使う。
- 進み具合はギルドの保存に残す（11章）。

### 試合と報酬

| # | 試合 `id` | 前 | 後 |
| --- | --- | --- | --- |
| 1 | `yard` | 兵3 | なし |
| 2 | `sky` | 兵1・ゴーレム1 | 鳥2 |
| 3 | `healers` | ゴーレム1 | 鳥1・祈祷師2 |
| 4 | `swarm` | 狼4 | 鳥2 |
| 5 | `horde` | 狼4 | 祈祷師3 |
| 6 | `gale` | ゴーレム1・嵐1 | 狙撃手1・鳥1 |
| 7 | `wall` | ゴーレム1・狼3 | なし |
| 8 | `crypt` | 亡霊1・アンデッド1 | 祈祷師1 |
| 9 | `cryptDeep` | 亡霊1・アンデッド1 | 鳥2・祈祷師1 |
| 10 | `stormDeep` | ゴーレム1・嵐1・狼1 | 祈祷師2 |
| 11 | `mixedDeep` | 大男1・狼1 | 鳥2・祈祷師1 |
| 12 | `last` | 亡霊1・ゴーレム1 | 鳥2・祈祷師1 |
| 13 | `wornDown` | 嵐1・ゴーレム1・亡霊1 | 祈祷師1・鳥1 |
| 14 | `wingWall` | 鳥2 | ゴーレム1・祈祷師1 |
| 15 | `flood` | 大男1・狼3 | 祈祷師3 |

## 8. リーグ

- 闘技場の試合はテーマ別のリーグに分かれる。定義は `LEAGUES` in `src/data/leagues.ts`。
  - 各リーグは3〜5試合を持ち、試合は `ARENA_MATCHES` の並びのまま使う。
  - リーグの全試合に勝つと制覇する。制覇したリーグの試合は何度でも戦い直せる。
  - 最初のリーグは最初から開いている。前のリーグを制覇すると次のリーグが開く。群れと強風のリーグ `horde` は、見習いリーグの制覇に加えて森の主の討伐で開く（`League.bossGate`）。開いた・制覇・鍵の判定は `leagueOpen`・`leagueConquered` in `src/logic/arena.ts`。
  - 試合の中の開き方は7章と同じで、勝つと次の試合が開く。
- 2つ目以降のリーグの試合が持つ作戦の枠と席は、1つ前のリーグの制覇で必ずもらう。
  - 見習いリーグの制覇で `horde` の試合の作戦の枠3と席 +1、`horde` の制覇で `crypt` の試合の作戦の枠4になる。
  - 制覇の報酬は作戦の枠と席だけで、選ぶ物はない。
  - 席は出る人数の上限を増やす。見習いリーグの制覇で `PARTY_TUNE.seats` の3から4になる。
  - 制覇すると全員の熟練の段が `MASTERY_TUNE.capPerLeague` だけ上がる。段で開いた技・作戦の枠・能力値の上がりは制覇の結果として返し、制覇の報酬に1行ずつ出す（10章・11章）。
  - 見習いリーグの制覇で森 `forest`、群れと強風のリーグの制覇で洞窟の湖 `cave`、墓所と嵐のリーグの制覇で地下墓地 `catacomb` の潜行が開く（12章）。開いたダンジョンは `openDungeons` in `src/logic/arena.ts` が決める。

| リーグ | 試合 `id` | テーマ | 制覇で来る仲間 |
| --- | --- | --- | --- |
| 見習いリーグ `novice` | `yard`・`sky`・`healers` | 兵とゴーレム、最初の癒し手 | 僧侶 `cleric-1` |
| 群れと強風のリーグ `horde` | `swarm`・`horde`・`gale`・`wall` | 狼の群れ、嵐、岩の壁 | 弓使い `archer-2` |
| 墓所と嵐のリーグ `crypt` | `crypt`・`cryptDeep`・`stormDeep` | 亡霊とアンデッド、嵐の深部 | 魔法使い `mage-2` |
| 深部のリーグ `deep` | `mixedDeep`・`last`・`wornDown`・`wingWall`・`flood` | 最深部の試合、最後は群れの氾濫 | 剣士 `swordsman-3` |

| 制覇するリーグ | 必ずもらう物 |
| --- | --- |
| 見習いリーグ `novice` | 作戦の枠 3・席 +1 |
| 群れと強風のリーグ `horde` | 作戦の枠 4 |
| 墓所と嵐のリーグ `crypt` | なし |
| 深部のリーグ `deep` | なし |

試合の敵・並びは7章の表のまま。

## 9. 作戦の一覧

- 作戦の一覧は、条件・行動・作戦の枠を並べた画面。定義は `arenaParts` in `src/logic/arena.ts`。
  - 条件は仲間ごとに持ち、作戦の一覧の条件は名簿の仲間が持つ条件の合わせになる。仲間が増えるとその人の条件も加わる。まだ仲間になっていない人の条件は出さない。
  - 基本の行動は `COMMON_ACTIONS` in `src/data/gambits.ts` の `attack`・`guard`・`moveFront`・`moveBack`。職業の技は作戦の一覧に入らず、仲間の熟練で覚える（10章）。
  - 作戦の枠は制覇で必ず増える（8章）。
  - 組めるのは、その仲間が持つ条件と行動だけ。行動に合わない条件は組めない（6章）。`memberRuleAllowed` が許さない組は保存から読み直しても落とす。
- 作戦の札には、その作戦を持っている仲間の顔を小さく並べる。顔は 64 の絵をぼかさずに縮め、名前はマウスを載せたときの `title` に出す。定義は `archivePartHolders` in `src/logic/arena.ts`・`archiveItem` in `src/ui/screens/archive.ts`。
  - 条件・行動・作戦の枠の札を選ぶとチップの音を、行を入れ替えると行の音を鳴らす（15章）。
  - 条件は職業とキャラの表（10章）が持つ条件で決める。
  - 行動は、その仲間が熟練の段で組める行動で決める。
  - 今いる仲間の全員が持つ作戦は、顔を並べずに「全員」と出す。
- 条件は報酬で手に入らないので、条件の札に鍵は付かない。
- まだ持っていない作戦の枠は、報酬の表の順に鍵の札で持っている枠の後ろに並べる。札には手に入るリーグと試合を添える。手に入る所の定義は `rewardPartSources` in `src/logic/arena.ts`。
- 作戦の一覧から組み方は変えられない。組める条件と行動は、ギルドの潜行の出発の画面でも同じ（12章）。

## 10. 仲間と気質

- ギルドの仲間は、8つの枠（`ROSTER_ORDER`）と、スカウトで来る人。枠は職業・列・魔法使いの属性・熟練の技を持ち、人は顔・髪の色・名前・気質・伸び方・伸びしろ・キャラの条件を、ギルドの種からくじで決める。定義は `ROSTER` in `src/data/roster.ts`、くじの表は `FACE_POOL`・`NAME_POOL`・`MEMBER_CONDITION_POOL`・`MEMBER_GROWTH_POOL` in `src/data/memberPool.ts`、くじは `guildMembers`・`drawLook` in `src/logic/guild/memberPool.ts`。
  - 同じ種と同じ、名前に使った一覧・顔に使った一覧なら、同じ人を引く。種は `GuildProgress.guildSeed` に保存する。
  - 最初は剣士2人・弓使い1人・魔法使い1人の4人。リーグの制覇で4人来る。来る時と職業・列は枠が決める。
  - 顔は職業ごとの表から引き、見た目の性別と年を持つ。顔ごとの色の候補は元の色と3色で、元の色は `ORIGINAL_FACE_COLOR`。色はファイル名の顔 id の後ろに色の名前を付ける。色違いの絵が無い組み合わせは元の色の絵を使う。仲間は `GuildMember.face`・`GuildMember.faceColor` に保存する。
  - 名前は職業と見た目に合う候補から引く。同じギルドに同じ名前は2人出さない。
  - 前列・後列は枠の列から始め、戦う前に席を選べる。
  - 出るのは `partySeats` 人まで。誰を出すかは組む前の選択になる。
  - 最初に出るのは3人で、剣士・弓使い・魔法使いが1人ずつ。残る1人は闘技場の組に入らない。
  - 闘技場の組と潜る組は別に選び、片方を変えても他方は変わらない。闘技場の組は闘技場の組む画面で、潜る組は出発の画面で仲間のチップから選ぶ（12章・15章）。
  - 出せる人数は `PARTY_TUNE.seats` から始まり、見習いリーグの制覇で1人増える。
- 気質は `TEMPERAMENTS` in `src/data/roster.ts`。使える作戦と使えない作戦を表で持つ。
  - 慎重は守りの行動と、HP・詠唱を見る相手の選び方を使える。攻めの一部を使えない。
  - 勇敢は攻めの技を使える。守りの一部を使えない。
  - 作戦の枠は「作戦の一覧の枠 + 気質の差 + 熟練の段の差」で決める。`memberSlotsFor`。熟練は段3と段5で1つずつ増える。
- 気質で使えない作戦は、その仲間の組む欄に出さない。保存に残っていても落とす。`normalizeMemberRules` in `src/logic/arena.ts`。
- 魔法使いの仲間は、枠が使える属性を持つ。`MAGE_ELEMENTS` in `src/data/roster.ts`。
  - 使えない属性の行動と、その属性を指す `enemyWeakTo` は、その仲間の組む欄に出さない。保存に残っていても落とす。`memberActions`・`memberRuleAllowed` in `src/logic/arena.ts`。
  - 魔法使い以外の職業と、確かめの道具の固定の並びは、属性で行動を制限しない。
- ルールは仲間ごとに持つ。誰かを出し直しても、その人の組んだルールは残る。

| 気質 | 作戦の枠の差 | 使えない行動 |
| --- | --- | --- |
| 慎重 `cautious` | +1 | 突撃 `assault`・強打 `heavyBlow` |
| 勇敢 `brave` | 0 | かばう `coverFront`・後列へ下がる `moveBack` |

| 枠 `id` | 職業 | 列 | 来る時 |
| --- | --- | --- | --- |
| `swordsman-1` | 剣士 | 前列 | 最初から |
| `swordsman-2` | 剣士 | 前列 | 最初から |
| `archer-1` | 弓使い | 後列 | 最初から |
| `mage-1` | 魔法使い | 後列 | 最初から |
| `cleric-1` | 僧侶 | 後列 | 見習いリーグの制覇 |
| `archer-2` | 弓使い | 後列 | 群れと強風のリーグの制覇 |
| `mage-2` | 魔法使い | 後列 | 墓所と嵐のリーグの制覇 |
| `swordsman-3` | 剣士 | 前列 | 深部のリーグの制覇 |

- 仲間が使える条件は、全員共通・職業・キャラの3段。定義は `COMMON_CONDITIONS`・`CLASS_CONDITIONS` in `src/data/roster.ts`、キャラの条件の候補は `MEMBER_CONDITION_POOL` in `src/data/memberPool.ts`。
  - 全員共通は `nearestEnemy`・`selfHpBelow`・`alwaysSelf`・`backRowEnemy`。
  - キャラの条件は、その職業の候補から1つをくじで決め、仲間が保存する（`GuildMember.condition`）。
  - 行動に合う条件だけを組む欄に出す。`memberConditions` in `src/logic/arena.ts`。

| 職業 | 最初から持つ条件 |
| --- | --- |
| 剣士 `swordsman` | `enemyTargetingSelf`・`enemyTargetingAlly` |
| 弓使い `archer` | `flyingEnemy`・`healerEnemy`・`castingEnemy` |
| 魔法使い `mage` | `enemyCountAtLeast`・`enemyWeakTo`・`toughEnemy` |
| 僧侶 `cleric` | `allyHpBelow`・`frontAlly` |

| 職業 | キャラの条件の候補 |
| --- | --- |
| 剣士 `swordsman` | `lowestHpEnemy`・`frontAlly`・`toughEnemy` |
| 弓使い `archer` | `lowestHpEnemy`・`enemyTargetingAlly` |
| 魔法使い `mage` | `frontAlly`・`lowestHpEnemy` |
| 僧侶 `cleric` | `enemyTargetingAlly` |

| 枠 `id` | 使える属性 |
| --- | --- |
| `mage-1` | 火・水 |
| `mage-2` | 風・土・光 |

### 育成

- 仲間は経験から出るレベルを持つ。経験はダンジョンでだけ入り、闘技場では入らない（12章）。定義は `experienceForLevel`・`levelForExperience` in `src/logic/growth.ts`。
  - 次のレベルまでの経験は `GROWTH_TUNE.expBase` × レベルの `GROWTH_TUNE.expPower` 乗を四捨五入した値。
  - 経験は `GuildProgress.memberExp` に仲間ごとに貯める（11章）。
- ギルドの上限のレベルは、制覇したリーグの数で `GROWTH_TUNE.guildLevelCap` から決める。仲間のレベルはこの上限までしか上がらない。
  - 最初の仲間は、`GROWTH_TUNE.guildLevelCap` の最初のレベルに当たる経験から始める。
  - リーグの制覇で加わる仲間は、その制覇の前の上限のレベルに当たる経験を持って加わる。
  - 上限に届いた仲間には経験がそれ以上入らない。入らなかった分は捨てる。`clampExperience` in `src/logic/growth.ts`。
- 仲間ごとに伸び方と個人の成長の上限を持つ。仲間は `GuildMember.growthKind`・`GuildMember.growthCap` に保存し、くじの値は `MEMBER_GROWTH_POOL` in `src/data/memberPool.ts`、伸び方の割合は `GROWTH_PACE` in `src/data/growth.ts`。
  - 早熟は `turnAt` のレベルまで伸びが大きく、そのあとは小さい。大器晩成はその逆で、普通はどのレベルも同じ割合。
  - 伸び方は2章の職業の伸びを各レベルに配る割合になる。どの伸び方も、最も深い上限のレベルでは普通とほぼ同じ値になる。
  - 個人の成長の上限は `MEMBER_GROWTH_POOL.capMin`〜`capMax` から引く。この上限に届くと引退できる（下の「名簿・解雇・引退・スカウト」）。
- 闘技場と潜行の戦闘は、仲間それぞれのレベルと伸び方で値を出す。定義は `memberStats` in `src/logic/memberStats.ts`。
  - 仲間の詳細の画面の能力の表も、その仲間のレベルで出す（11章）。
  - 敵のレベルは、闘技場が7章、潜行が12章。

### 熟練

- 仲間の熟練の段は、制覇したリーグの数だけで決まる。試合に出ても点では変わらない。計算は `masteryRankCap` in `src/logic/mastery.ts`。
  - 段は「制覇したリーグの数 × `MASTERY_TUNE.capPerLeague` + 1」。全員が同じ段になる。
- 段でその仲間だけの技を覚える。表は `MASTERY_STEPS` in `src/data/roster.ts`。
  - 表の技も、職業・気質・使える属性に合うものだけを置く。
  - スカウトは、同じ職業の始めの枠の表（`CLASS_MASTERY_STEPS`）を持つ。
  - 前の保存で表が無いスカウトには、読むときに職業の表を入れる。
- 段が1つ上がるごとに HP と攻撃が `MASTERY_TUNE.statPerRank` だけ伸びる。戦闘へは `BattleOptions.masteryRanks` で渡す。
- 段の技・作戦の枠の増え・能力値の上がりは、制覇の結果として返し、制覇の報酬に1行ずつ出す（11章）。返す形は `MasteryUnlock` in `src/logic/arena.ts`。
  - 技は `newMasteryActions` が、段の前後で増えた分だけを返す。
- 熟練の段は画面に出さない。
- 点のしきい値と試合ごとの伸び（`MASTERY_TUNE.thresholds`・`winGain`・`loseGain`・`replayGain`・`benchShare`）は、ダンジョンで使うために残す。闘技場は読まない。

| 枠 `id` | 段1 | 段2 | 段3 | 段4 |
| --- | --- | --- | --- | --- |
| `swordsman-1` | 強打 | 足払い | 突撃 | 挑発 |
| `swordsman-2` | かばう | 足払い | 挑発 | — |
| `swordsman-3` | 突撃 | 足払い | 強打 | 挑発 |
| `archer-1` | 狙い撃ち | 連射 | 牽制射撃 | 足止めの矢 |
| `archer-2` | 足止めの矢 | 狙い撃ち | 牽制射撃 | 連射 |
| `mage-1` | 火の攻撃 | 水の攻撃 | 範囲攻撃 | 小回復 |
| `mage-2` | 風の攻撃 | 土の攻撃 | 光の攻撃 | 範囲攻撃 |
| `cleric-1` | 回復・守りの祈り | 浄化の光 | — | — |

### 名簿・解雇・引退・スカウト

- 名簿が持てる仲間の数は `GUILD_TUNE.rosterCap` と宿舎の段で決まる（下の「施設・教師・見習い」）。上限に達したらスカウトは雇えない。制覇で来る仲間は上限を超えてよい。定義は `rosterCap`・`hireScout` in `src/logic/guild/roster.ts` と `finishArenaMatch` in `src/logic/guild/arenaBattle.ts`。
- 仲間は誰でも解雇できる。定義は `dismissMember` in `src/logic/guild/roster.ts`。
  - 名簿の最後の1人、潜行中の仲間、遭難中の仲間、闘技場の組が空になる解雇は断る。
  - 解雇した仲間は名簿・闘技場の組・ルール・経験から消え、戻らない。`GuildProgress.departed` に残す。
  - 遭難の待ちが尽きてロストした仲間も、`GuildProgress.departed` に残して戻さない。
- 引退できるのは、個人の成長の上限に届いた仲間だけ。定義は `memberAtPersonalCap`・`retireMember` in `src/logic/guild/roster.ts`。
  - 引退した仲間は名簿の人数に数え、闘技場の組にも潜行にも入らない。教師にだけなれる。
  - 引退した仲間が持つルールと経験は残る。
- 受付はスカウトの候補を `SCOUT_TUNE.candidates` 人持つ。定義は `scoutCandidates`・`scoutPrice` in `src/logic/guild/scout.ts`。
  - 候補は職業・顔・名前・今のレベル・伸び方・個人の成長の上限・キャラの条件を持つ。今のレベルは今のリーグの下限から、ギルドの上限の少し下まで。
  - 候補の能力値（HP・攻撃・防御・速さ）は今のレベルと伸び方、今の熟練の段で計算する。同じ職業の仲間の今の値の一番高いものより高い能力値は色を変える。定義は `receptionModel`・`scoutStats` in `src/ui/screens/reception.ts`。
  - 顔・名前・気質・伸び方・伸びしろ・キャラの条件は、ギルドの種から枠と同じくじで引く。ギルドにいる仲間と同じ名前は候補にしない。`drawLook` in `src/logic/guild/memberPool.ts`。
  - 名前は候補が `member.name.` のキーを持ち、雇ったあともそのキーで画面に出す。`memberNameById` in `src/ui/members.ts`。
  - 値段は今のレベルと伸びしろで決まる。
  - 候補はギルドの上限が上がったときと、潜行から帰ったときに入れ替わる。同じ種と同じ、名前に使った一覧なら同じ候補になる。
  - 雇うとお金を払い、名簿に入る。作戦は職業の初めの作戦で、条件は職業のもの。
  - 候補とスカウトで来た仲間の顔は、くじで決めた顔の絵を出す。絵がまだ無い顔は職業の紋章で代わりにする。

### 施設・教師・見習い

- 施設（票2569・票2638）は宿舎と作戦室と訓練所。建てる・増やす段ごとにお金と素材を払う。値は `FACILITY_TUNE` in `src/data/guild.ts`、仕組みは `buildFacility`・`facilityCost`・`facilityStage` in `src/logic/guild/facility.ts`。
  - 宿舎は段ごとに名簿の上限を増やす。上限は `rosterCap` in `src/logic/guild/roster.ts`。
  - 作戦室は段ごとに、ダンジョンへまとめて出せる組の数を増やす。組の数の上限は `PARTY_GROUP_TUNE.base` に作戦室の段を足した数で、`partyGroupCap` in `src/logic/guild/diveParty.ts`。作戦室は最初から建てられる。
  - 訓練所は段ごとに教師の数を増やす。訓練所を建てるまで教師は置けない。`teacherCap`。
  - 訓練所は、ギルドに初めて個人の成長の上限に届いた仲間が出たときに開く（票2600）。開いたことはギルドの進み具合に覚え、その仲間がいなくなっても閉じない。定義は `trainingHallOpen`・`openTrainingHall`。
  - 訓練所が開く前は、施設のタブに訓練所の札を出さない。鍵の札も出さない。`facilityCards`。
  - 段は表の最後で止まる。お金か素材が足りないときは建てない。訓練所が開く前は建てない。
- 教師は、個人の成長の上限に届いた仲間か、引退した仲間から置く。定義は `teacherEligible`・`appointTeacher` in `src/logic/guild/facility.ts`。
  - 訓練所の段の数まで置ける。潜行中・遭難中・倒れている仲間は置かない。
  - 教師は闘技場の組にも潜行にも入らない。置くと闘技場の組から外す。
- 見習いは教師1人につき1人置ける。定義は `appointApprentice` in `src/logic/guild/facility.ts`。
  - 見習いは出せる仲間から置く。置くと闘技場の組から外す。
  - 見習いは闘技場の組にも潜行にも入らない。潜行か試合が1回終わるたびに経験が入る。`trainApprentices`。
  - 経験は `APPRENTICE_TUNE.expBase` に、教師のレベル × `APPRENTICE_TUNE.expPerTeacherLevel` を足した値。`apprenticeExperience`。
  - ギルドの上限と個人の成長の上限で止まり、入らない分は捨てる。

## 11. ギルドの画面

- 開いたときの最初の画面はホーム。枠（タブとクリアの画面）の定義は `src/ui/screens/guild.ts`、ホームの札は `src/ui/screens/home.ts`、リーグのタブの一覧は `src/ui/screens/leagues.ts`、仲間のタブの一覧は `src/ui/screens/roster.ts`、作戦の一覧のタブの一覧は `src/ui/screens/archive.ts`、ダンジョンのタブの一覧は `src/ui/screens/dungeons.ts`、ダンジョンの出発の組む画面の選択は `src/ui/screens/departure.ts`、複数の組の眺める画面は `src/ui/screens/watch.ts` と `src/ui/fight/miniStage.ts`、施設のタブの一覧は `src/ui/screens/facilities.ts`、ほかの一覧は `src/ui/app/boot.ts`、保存は `src/ui/arenaSave.ts`。
  - 画面共通の上の帯のタブはホーム・出撃・ギルドの3つ。出撃の小さいタブは闘技場・ダンジョン、ギルドの小さいタブは仲間・作戦の一覧・受付・施設で、開いた親の小さいタブを画面の上の段に並べる。どの画面も同じ高さに収める。定義は `renderGuild`・`renderGuildTabs`・`setGuildParentTab`・`setGuildTab`。
    - 縦持ちでは、開いた親の小さいタブを親のタブの上に横スクロールできる1列で置く（票2590）。
  - 親のタブを切り替えると、その親で前に開いていた小さいタブを開く。小さいタブを開くと親もそのタブの親になる。定義は `guildTabsFor`・`guildParentOf` in `src/ui/app/state.ts`。
  - ホームの画面は、左に受付嬢の絵、右に掲示板の札を上から縦に並べ、札の下に闘技場とダンジョンへの小さめの入口を2つ置く。札の高さは中身に合わせる。定義は `src/ui/screens/home.ts`。
    - 縦持ちでは、上に受付嬢の胸から上を左、掲示板の見出しと札の数の吹き出しを右に並べ、その下に札を詰めて並べる。入口は札の直後に横に2つ並べた大きめのボタンにし、画面が余るときは入口の下を空ける。
    - 札は今の状態だけを出し、命令や勧める言い方はしない。並びは訓練所の知らせ・遭難・潜行・次の試合・仲間・借りの順。
      - 訓練所の知らせは、訓練所が開いてまだ建てていないとき、いちばん先に「訓練所を建てられる」と値段を出し、施設のタブへ行く。その札を押すか訓練所を建てると消え、そのあと出さない。定義は `homeCards`・`dismissTrainingNotice`。
      - 遭難は遭難した組ごとに、ダンジョンと階・人数・ロストまでの残りを出し、`--gl-danger` の色で目立たせる。残りの少ない組を先に並べ、受付のタブへ行く。
      - 潜行は潜行中の組ごとに、ダンジョンと今の階を「森 3階で潜行中」の形で出し、ダンジョンのタブへ行く。定義は `homeCards`。
      - 次の試合は、まだ制覇していない最初のリーグの次の試合の名前と敵のレベルを出し、その試合の組む画面へ行く。関所の主を討伐していなければ、敵のレベルの代わりに「森の主を討伐すると開く」の形で主の討伐を出す。全リーグを制覇したギルドには出さない。
      - 仲間は、ギルドの仲間全体（闘技場の組・潜行中・遭難・倒れた人を含み、引退・教師・見習いは除く）の人数とレベルを「仲間: n人・Lv(低い)〜(高い)（上限 (上限)）」の形で出し、仲間のタブへ行く。全員が同じレベルなら「Lv(n)」と出す。仲間がいなければ出さない。定義は `companionLevels`・`homeCards`。
      - 借りは、お金がマイナスのときだけ借りの額を出す。受付のタブへ行く。
    - 候補が無いときは札と見出しを出さず、入口だけを残す。
    - 入口は闘技場（次の試合のリーグと試合の名前）とダンジョン（選ぶダンジョンの階の数とレベル）を出し、それぞれの小さいタブを開く。ダンジョンは、開いているダンジョンのうち上限以下で最もレベルの高いものを選び、開いていなければ森を出して開くリーグの条件を添える。
    - 受付嬢の絵は受付のタブと同じ部品 `paintReceptionist` in `src/ui/parts/receptionist.ts` で描く。
    - ホームの札と入口は 1280×800 でスクロールしない。
  - ギルドの画面の地に、ギルドホールのドット絵 `assets/backdrops/bg-guild-hall.png` を `cover` で敷き、ぼかさない。絵の上に藍の幕 `--gl-guild-hall-veil` を1枚かけ、札・文字・タブを今と同じように読めるままにする。定義は `#glGuild` in `src/styles/guild.css`。
  - タブの手前に、ギルドのお金と素材の数を出す。お金がマイナスのときは `--gl-danger` の色で出す。タブの隣に、今のギルドの上限のレベルを「上限 Lv（レベル）」の形で出す。定義は `renderGuildPurse`・`renderGuildCap`。
  - 新しいギルドは `START_TUNE.money` のお金から始める。`createGuildProgress` in `src/logic/guild/progress.ts`。
  - 闘技場のタブにリーグの一覧を2列に並べる。縦持ちでは1列に並べる。定義は `renderLeagues`。
    - 札の上の帯に、そのリーグの既定の戦場の絵（`BATTLE_LEAGUE_BACKDROPS`）を敷く。挑めるリーグは明るく、未開放のリーグは灰色に暗くする。
    - 帯の下に、灯り・名前・状態・説明・敵の顔・試合の数・敵のレベル・制覇の報酬を出す。状態は挑める・制覇・未開放。
      - 敵のレベルは、低い方と高い方が同じなら「敵 Lv（レベル）」、違えば「敵 Lv（低い方）〜（高い方）」の形で、制覇で上がるギルドの上限は「制覇で上限（レベル）」の形で、制覇の報酬の行に並べる。制覇済みのリーグは上限を出さない。定義は `leagueCardsModel`・`leagueCard` in `src/ui/screens/leagues.ts`。
    - 敵の顔は `assets/foes/` の絵をぼかさずに縮める。未開放のリーグも暗く沈めた絵で出し、黒いシルエットにしない。
    - 制覇の報酬は、加わる仲間の肖像を伏せて「？」を重ね、作戦の枠と席の名前を並べる。名前は省略せず、1行に収まらないときは「制覇の報酬」と「？」の次の行へ折り返す。
    - 札の高さは中身に合わせる。4つの札は 1280×800 で縦のスクロールを出さない。
    - 画面の高さが低いときはギルドの画面を縦にスクロールし、札の下の「1戦だけ試す」を札に重ねず押せるまま残す。
    - 未開放のリーグの札は押せず、足りない条件（前のリーグを制覇すると開く・主を討伐する）を札に1行で出す。
    - 札を押すと、そのリーグの試合の一覧が右の欄に開く。定義は `renderLeagueMatches`。
      - 一覧は試合の番号・名前・敵の顔・状態を出し、報酬のある試合だけ報酬の行を添える。まだ勝っていない次の試合は細いアンバーの線で示す。試合ごとの敵と報酬は7章のとおり。
      - 挑める試合と済みの試合を押すと、その試合の組む画面（15章）へ移る。未開放の試合は押せない。未開放の試合には「前の試合に勝つと開く」と出す。
      - 一覧の下に主ボタン「（試合の名前）へ」と副ボタン「最初からやり直す」を並べる。主ボタンは次の試合の組む画面を開き、副ボタンは確かめてから最初の状態に戻す。
      - その下に遊び方の1行を置く。
  - 4つのリーグをすべて制覇し、深部の制覇の報酬を受け取ったあと、一度だけクリアの画面を出す。定義は `showClearIfWon`・`renderClearScreen`。
    - 「クリア」の見出し、制覇した4つのリーグの名、仲間の肖像（15章）を並べ、ひとことを添える。
    - 閉じるとギルドへ戻る。出したことは保存し、次に開いたときは勝手に出さない。
    - すべてのリーグを制覇したギルドには、クリアの画面を開き直す「クリアの記録」のボタンを置く。
  - 仲間のタブは、名簿の全員を1人1枚の札で並べる。縦持ちでは札を1列に並べる。定義は `rosterModel`・`renderRoster`・`rosterCard` in `src/ui/screens/roster.ts`。
    - 札には肖像・名前・職業・レベル・状態の印・操作のボタンを出し、能力値・技・作戦の要約は札に出さない。
    - 札のレベルは「Lv n / m」の形で出す。n は今のレベル、m は今育てられる上限で、ギルドの上限と個人の上限の小さい方。個人の上限で止まっている仲間は数字の色を変え、`title` に「伸びしろの上限」を出す。`rosterCardModel`。
    - 札の顔か名前を押すと、その仲間の詳細の画面を開く。横持ちでは中央のパネル、縦持ちでは全画面に出す。閉じるボタンで閉じる。定義は `rosterDetail`・`rosterDetailModel`。
      - 詳細には能力値（HP・攻撃・防御・速さ・気力か MP）を出し、数字の説明は `title` に置く。値はその仲間のレベルと伸び方（10章）の職業の伸びと熟練の伸びで計算する。定義は `memberStats` in `src/logic/memberStats.ts`・`memberStatValues`・`rosterStats`。
      - 詳細には伸び方・伸びしろの上限・経験の帯を出す。上限に届いた仲間は帯の代わりに「上限」と出す。
      - 覚えている技は名前のチップで並べ、押すと効き目の1行を出す。まだ開いていない技はここに出さない。
      - 持っている条件は名前で並べ、説明は `title` に置く。
      - これから覚える技は名前を「？」にし、その段に要る制覇の数だけを「制覇であと n」で出す。`conquestsUntilRank` in `src/logic/mastery.ts`。
      - 受付のスカウトの候補の札の顔か名前を押すと、同じ詳細の画面を開く。経験の帯の代わりに「雇う前」と出し、画面の下に「雇う」を置く。押せないときは札と同じく理由を出し、雇うと画面を閉じて名簿に入る。定義は `openScoutDetail`・`chooseScoutSkill`・`closeScoutDetail` in `src/ui/screens/reception.ts`。
    - 状態の印は「闘技場の組」・入っている潜る組の名前・「潜行中」「遭難」「倒れた」「引退」「教師」「見習い」。闘技場の組にいる仲間は他の印も並べて出し、遭難にはダンジョンと階・残りの回数も添える。定義は `rosterCardModel`。
    - 倒れた仲間の印には休養の残りを「倒れた（休養 あと n）」の形で添える（`GuildProgress.downedRest`）。
    - 倒れた仲間の札には、`WIPE_TUNE.reviveMaterials` の素材を払う蘇生のボタンを出す。定義は `reviveGuildMember`。
    - 札には「解雇」のボタンを出す。押すと確認を1回出し、確かめたら名簿から消える。定義は `dismissRosterMember`。
    - 個人の成長の上限に届いた仲間の札には「引退」のボタンを出す。引退した仲間は名簿に残り、闘技場の組にも潜行にも入らず、教師にだけなれる。定義は `retireRosterMember`。
    - 押せないボタンの下か横に、押せない理由を1行で出す。理由はお金・素材・名簿の上限の不足（`reason.moneyShort`・`reason.materialsShort`・`reason.rosterFull`）と、操作ごとの決まり（最後の1人・潜行中・遭難中・組が空になる・教師がまだいない・組が無い・組の上限・潜る仲間がいない・前のリーグが未制覇）を文にする。タップの環境でも読めるよう、印は `title` に頼らず画面に出す。定義は `src/ui/reasons.ts` の `shortageReason`・`reasonNode`。
    - 札は4列に並べ、仲間が多いときも 1280×800 ではみ出さない。遭難・倒れた仲間の肖像は `--gl-roster-portrait-small` に縮める。
  - 作戦の一覧のタブは、条件・行動・作戦の枠に分けて並べ、作戦の説明と持っている仲間の顔を出す。まだ持っていない作戦の枠は鍵の札で手に入る所を添える。縦持ちでは札を1列に並べる。並び順と印の決まりは9章。定義は `renderArchive` in `src/ui/screens/archive.ts`。
  - ダンジョンのタブは、ギルドが覚えている組の一覧、開いているダンジョンの札と、鍵のダンジョンの条件を並べる。縦持ちでは札を1列に並べる。定義は `renderDungeons` in `src/ui/screens/dungeons.ts`。
    - 組の一覧は、組ごとに名前と人数・行き先のダンジョンと階の数・潜る仲間（席番号と前後）・引き返す条件を出す。潜行中・遭難・倒れた仲間も組に残し、顔と名前を出す。出すときにだけ外す。
    - 組が潜行中のときは「潜行中（n階）」と「続きを見る」「帰還させる」を出す。それ以外は「この組を組む」と「この組だけ出撃」を出す。「この組だけ出撃」は潜る仲間がいないとき押せず、理由を出す。
      - 「続きを見る」はその潜行の戦う画面に戻り、2組以上なら眺める画面に戻る。「帰還させる」はその場で潜行を終え、引き返す条件で帰ったときと同じ精算をする。戦闘の途中の階は抜けていない扱いにする。
      - 定義は `divePartyModels`・`divePartyCard`・`resumeGuildDive`・`returnGuildDive`。
    - 「組を足す」は作戦室の段で決まる数まで組を足し、開いていてまだ組の無いダンジョンから始める。「まとめて出撃」は覚えている組を全部送り、仲間がいない組は飛ばす（12章）。組が無いときの「まとめて出撃」と上限に届いたときの「組を足す」は押せず、それぞれ理由を出す。定義は `nextDivePartyDungeon`。
      - 仲間がいない組の札には「仲間がいない」と出す。
    - 札はそのダンジョンの戦場の絵・名前・階の数・荒れの3段と報酬の倍率・出てくる敵の顔を出す。荒れの3段は「静か」「荒れ気味」「荒れている」で、倍率は「報酬 70%」の形にする。鍵の札は開くリーグを1行で添える。出し分けは `dungeonCardsModel`。
    - 開いた札の「出発」で出発の画面（12章）を開く。遭難した仲間がいるダンジョンには「救助に行く」も置く。
    - 札の下に、潜っている組と遭難した組をダンジョンと階ごとに並べる。潜っている組は「潜行中（n階）」と「続きを見る」「帰還させる」を出す。定義は `renderDiveStates`・`resumeGuildDive`・`returnGuildDive`。
  - 受付のタブは、左に受付嬢の絵、右にスカウトの候補と救助の依頼を並べる。縦持ちでは受付嬢を上に小さく置き、その下に候補と依頼を1列に並べる。定義は `renderReception` in `src/ui/screens/reception.ts`。
    - 受付嬢の絵は `assets/ui/receptionist.png` があれば出し、無ければ左の欄を空けておく。定義は `paintReceptionist`。
    - 受付嬢の絵の下端は左の欄の下端にそろえ、左の欄の地は透明にしてホールの絵を見せる。枠は付けない。定義は `.receptionist` in `src/styles/guild.css`。
    - スカウトの候補の札は、くじで決めた顔・名前・職業・レベル・個人の成長の上限・伸び方（普通以外）・今のレベルの能力値（HP・攻撃・防御・速さ）・覚えている技の名前のチップ・値段・「雇う」を出す。技のチップは1行に並べ、多いときは「ほか n」にまとめる。お金が足りないときと名簿が満員のときは「雇う」を押せず、不足額と満員（使っている数/上限）を理由としてボタンの下に出す。定義は `receptionModel`・`scoutCard`。
    - 救助の依頼は、遭難した組ごとにダンジョンと階・人数・値段・「依頼する」を出す。お金が足りないときは「依頼する」を押せず、不足額を理由としてボタンの下に出す。依頼したあとは、その救助で無事に戻った仲間と倒れて戻った仲間を依頼の下に1行ずつ出す。定義は `rescueCard`。
    - 受付の札と一覧は 1280×800 で縦のスクロールを出さない。
  - 施設のタブは、宿舎と作戦室と訓練所の札を2列に並べる。縦持ちでは1列に並べる。定義は `renderFacilities`。
    - 札には名前・今の段・効き目の数字・次の段の値段・「建てる」か「増築する」を出す。最後の段では次の値段の代わりに「最上段」を出し、ボタンを置かない。お金か素材が足りないときはボタンを押せず、足りないお金と素材の額を理由としてボタンの下に出す。定義は `facilityCards`。
    - 作戦室の札は、今の組の数の上限と、次の段で増える組の数も出す。
    - 訓練所の札には、段の数だけ教師の枠と見習いの枠を並べる。枠を押すと、置ける仲間だけを並べた一覧を開き、置いた枠では「外す」も出す。教師の枠を空にすると、その見習いも外れ、見習いの枠は押せない見た目と「教師を先に置く」の理由になる。定義は `facilitySlots`・`facilityTeacherChoices`・`facilityApprenticeChoices`。
    - 施設の札は 1280×800 で縦のスクロールを出さない。
- 出る仲間の席は、組む画面の盤面に置く（15章）。盤面は前列1〜3と後列4〜6の2段3列の味方のマスと、向かい合う相手の2段3列のマスを持つ。空いた席も点線で出す。
  - 仲間の駒を押して選び、空いた席か他の仲間の席を押すと、選んだ仲間がそこへ動く。他の仲間がいれば入れ替える。
  - 前列は `FORMATION_TUNE.frontMin` 人以上、出せる人数に応じた `formationFrontMax` 人以下。空にする下げ方と、上限を超える上げ方はできない。決まりは `normalizeFormation`・`setMemberSeat` in `src/logic/arena.ts`。
  - 後列の剣士には「後列では届く敵がいない」、前列の弓使いには「前列ではダメージが減る」の印を駒に添える。
  - 魔法使いの駒には使える属性の色の印を出す。今の相手の弱点を突く属性を持つ魔法使いには「弱点」の印を添える。
  - 戦場の並びは、選んだ席にする。1章の戦闘の入力へそのまま渡す。
  - 席にいる出せない仲間（遭難・倒れ・潜行中）も席に置いたまま印を添え、試合では戦わない。全員が出せないときは「この試合を戦う」と「試し撃ち」を押せず、理由を出す。ダンジョンの出発でも潜る仲間がいなければ「潜る」を押せず、理由を出す。
- リーグを制覇したときは、来た仲間・増えた席・上がった熟練を結果の上に同じ枠で出す。
  - 報酬の枠は、戦う画面と同じ配色・枠にそろえる。新しく来た仲間は、灯りが点く短い動きで出す。
  - 席が増えたときは、その枠に「席が1つ増えた」と出す。
  - 制覇で開いた技は「新しい技: 名前 技／名前 技」の1つの段にまとめ、多いときは折り返す。
  - 全員に同じく付く作戦の枠と能力値は「全員: 作戦の枠 +1・能力 +3%」の1行にまとめる。仲間ごとに違う作戦の枠は前と後の数で1行にし、能力値は全員に付かないときだけ仲間ごとに1行で出す。
  - 行は名前と変わった物と数字だけにし、説明は付けない。ギルドの上限が上がったときは「ギルドの上限 Lv（前） → （後）」も1行で出す。
- 組む欄のルールは仲間ごとに保存し、出す仲間を入れ替えても残る。
- 「1戦だけ試す」は、確かめの道具としてギルドから開ける。ダンジョンへの潜行はギルドのダンジョンのタブから開く（12章）。
- 保存は `ARENA_SAVE_KEY`。作戦の一覧・仲間ごとの最後の行の行動・制覇したリーグ・倒した主（`GuildProgress.bosses`）・ダンジョンごとの荒れ（`GuildProgress.dungeonWear`）・ギルドの種・仲間（枠とスカウトで来た人）・闘技場の組とその席・仲間ごとのルール・開いているダンジョン・潜行の状態・精算した組の結果・組の一覧・遭難した仲間・倒れた仲間と休養の残り・救助の種・仲間ごとの経験・お金・素材・スカウトの候補・去った仲間・引退した仲間・施設（宿舎と作戦室と訓練所）の段・教師・見習い・訓練所が開いたか・訓練所の知らせを消したか・クリアを出したかを持つ。「最初からやり直す」で新しい種のギルドを始める。
  - 潜行の状態は `GuildProgress.dives` に複数持てる。組んだ仲間と席・始めたときの作戦・今の階・HP・MP・気力・生死・引き返す条件の行・出た組の id を持つ（12章）。
  - ダンジョンごとの荒れは `GuildProgress.dungeonWear` に、3つのダンジョンそれぞれの0から上限までの値を持つ。版19の保存は荒れを0として読み替える。
  - 版20の保存は、群れと強風のリーグの試合に勝っていれば森の主を討伐済みとして読み替える。
  - 版21の保存は、訓練所の段と同じ数だけ作戦室の段を建てた扱いにする。
  - 精算した組の結果は `GuildProgress.settledDives` に、全部の組が帰るまで持つ（12章）。
  - 組の一覧は `GuildProgress.diveParties` に持つ。組ごとの id・行き先のダンジョン・潜る仲間・席・引き返す条件を持つ。組は作戦室の段で決まる数まで持て、同じ仲間は1つの組にだけ入る（12章）。
  - 闘技場の組は `GuildProgress.arenaParty` に、組の一覧と同じ形で持つ。組ごとの id・行き先（闘技場）・仲間・席を持つ。
  - 遭難した仲間は `GuildProgress.stranded` に、ダンジョン・階・残りの回数を持つ。倒れた仲間は `GuildProgress.downed` に、休養の残りを `GuildProgress.downedRest` に持つ。救助の種は `GuildProgress.rescueSeed` に持つ（12章）。
  - お金（`GuildProgress.money`）は借りでマイナスになる。保存もマイナスのまま読み戻す。
  - 保存の版は `ARENA_SAVE_VERSION`。保存の版から今の版まで、版 n の保存を n+1 の形にする段を `SAVE_MIGRATIONS` に置いて順に当ててから読む。版を上げる票は段を1つ足す。
  - 起点の版 `ARENA_SAVE_BASE_VERSION` より前の版の保存と、段が足りない版の保存は読まずに、最初から始める。
  - 仲間とスカウトの候補は顔と色を持つ。色を持たない版19の保存は `SAVE_MIGRATIONS[19]` が全員の色を元の色にし、古い色の接尾辞が付いた顔は元の顔 id に戻す。
  - 闘技場の組が空の保存は、空のまま読み戻す。遭難・倒れた仲間が多く、まだ誰も闘技場の組を組み直していない状態を保つため。

## 12. 潜行（ダンジョンと連戦）

- ダンジョンは階が並んだもので、1つの階に遭遇が1つある。定義は `DUNGEONS` in `src/data/dungeons.ts`、潜行の仕組みは `src/logic/dive.ts` と `src/logic/guildDive.ts`。
  - ダンジョンは3つ。森 `forest` は5階で見習いリーグの制覇、洞窟の湖 `cave` は6階で群れと強風のリーグの制覇、地下墓地 `catacomb` は7階で墓所と嵐のリーグの制覇で開く（8章）。
  - 階が深いほど、遭遇の並びは手強くなる。森は空・強風・強風・護衛・主の間、洞窟の湖は空・空・強風・待ち伏せ・墓所・混成、地下墓地は空・強風・空・強風・空・空・墓所の順。
  - 階の敵のレベルは `DUNGEONS.<id>.floorLevels` で階ごとに決め、入口は `level` より2低く、最後の階は1高い。階の戦闘はそのレベルで戦い、仲間はそれぞれ自分のレベルで戦う（10章）。
  - 最後の階のあとは引き返す条件を見ない。HP が残っていれば、最後の階を抜いた時点で踏破になる。
- ギルドの潜行は、ギルドの仲間で組む。組は `GuildDive` in `src/logic/dive.ts`、始め方と終わり方は `createGuildDive`・`startGuildDiveBattle`・`finishGuildDiveFloor` in `src/logic/guildDive.ts`。
  - ギルドは `GuildProgress.dives` に複数の潜行を持てる。
  - 席と作戦は闘技場の組み方と同じ。仲間ごとのルールを読み、闘技場の組にいる仲間もそれ以外の仲間も選べる。潜る組は出発の画面で別に選び、闘技場の組は変えない。
  - 潜行は始めたときの席と作戦を `GuildDive` に持つ。潜っている間はその席と作戦で戦い、離れてから仲間のルールを変えても、その潜行の階は変わらない（票2567）。
  - 潜っている仲間は、帰るまで闘技場の試合に出さない。`deployedMembers` in `src/logic/arena.ts`。
    - 闘技場の組（`GuildProgress.arenaParty`）と席は潜っても変えない。潜行中の仲間は席に残り、試合では除く。
- ギルドは組の一覧から、複数の組をまとめてダンジョンへ出せる。まとめて出撃は組の数だけ `createGuildDive` を呼び、各組は独立して階を進む。定義は `launchGuildDives` in `src/logic/guildDive.ts`。
  - 1組だけでも出せ、組ごとに行き先のダンジョン・潜る仲間・席・引き返す条件を持つ。
  - 組の数の上限は `partyGroupCap` in `src/logic/guild/diveParty.ts`。`PARTY_GROUP_TUNE.base` 組から始まり、作戦室の段ごとに増える（10章）。
  - 上限で「組を足す」を押せないときは、理由に「組は n 組まで（作戦室で増やせる）」を出す。
  - 同じ仲間は2組に入らない。出すときに `readyMemberIds` が、ほかの組にいる仲間と出せない仲間を抜く。
  - 引き返し・全滅・救助は今の決まりのまま。全滅した組の遭難した階を別の組が抜けると、その組の仲間を連れ帰る。ほかの組が潜っている間は、連盟の救援は来ない。
- ギルドは組の一覧に前回の組を覚える（票2586）。保存の形は `DiveParty` in `src/logic/dive.ts` の一覧 `GuildProgress.diveParties` で、組ごとに id・行き先のダンジョン・潜る仲間・席・引き返す条件を持つ。闘技場の組も同じ形で `GuildProgress.arenaParty` に持つ。定義は `divePartyFor`・`setDiveParty`・`rememberDiveParty`・`diveDeparture` in `src/logic/guild/diveParty.ts`。
  - 組む画面で仲間・席・引き返す条件・行き先を変えると、その場でその組と保存を書き換える。潜らずに戻っても残る。定義は `syncDivePartyDraft`・`saveCurrentDivePartyDraft`。
  - 潜行が始まるときと終わるときにも、その潜行の仲間・席・引き返す条件を、出た組に覚える。
  - 次にそのダンジョンの出発を開くと、覚えている組と引き返す条件を出す。
  - 初めてのダンジョンは闘技場の組と席を下書きにし、引き返す条件は `INITIAL_RETREAT` から始める。
  - 覚えている仲間が出せないとき（遭難・倒れ・ロスト・解雇・引退・教師・見習い・ほかの潜行中）は、出すときにだけ抜いて席を空ける。潜行中・遭難・倒れた仲間は組に残す。
  - 仲間ごとの作戦は闘技場と共通で、ダンジョン用には分けない。
- HP・MP・気力は階を進んでも戻らない。階の間で `DIVE_TUNE.restHp`・`DIVE_TUNE.restMp`・`DIVE_TUNE.restSpirit` の割合だけ戻る。
  - 倒れた味方は、その潜行の間は倒れたまま。
  - 各階の戦闘は、前の階の HP・MP・気力・生死を `BattleOptions.start` で受け取る。
- 潜行の終わりは次の3つ。`DiveEnd` で表す。

| 終わり | 成り立つとき |
| --- | --- |
| 帰還 `return` | 引き返す条件が階の間で当てはまった、階の戦闘が時間切れで終わった、または組を帰還させた |
| 踏破 `clear` | 最後の階を抜けた |
| 全滅 `wipe` | 味方が全員倒れた |

- 帰還か踏破なら、抜けた階の数（深さ）に応じた経験値とお金・素材をギルドに持ち帰る。全滅なら持ち帰らない。`settleGuildDive` in `src/logic/guildDive.ts`。
  - 組を帰還させたときは、そのとき戦っていた階を抜けていない扱いで、そこまで抜いた階の数だけを持ち帰る。`withdrawGuildDive` in `src/logic/guildDive.ts`。
  - 経験値は、潜った仲間それぞれに同じ量が入る。人数で割らない。量は `guildDiveExperience` in `src/logic/guildDive.ts`。
    - 抜けた階ごとの量は `DIVE_EXP_TUNE.floorExp` を深さの順に足し、ダンジョンのレベルを掛けた値。
    - ダンジョンのレベルより `DIVE_EXP_TUNE.lowLevelGap` 以上高い仲間には、`DIVE_EXP_TUNE.lowLevelMul` を掛ける。
    - 上限に届いた仲間には経験が入らず、その分は捨てる。
  - `DIVE_TUNE.moneyPerFloor` × 深さをお金として `GuildProgress.money` に、`DIVE_TUNE.materialsPerFloor` × 深さを素材として `GuildProgress.materials` に足す。
  - 最後の階の主を倒した踏破では、その潜行のお金と素材に主の報酬を足す。初めて倒した主は `GuildProgress.bosses` に記録して初回の報酬を、2回目以降は繰り返しの報酬を足す。報酬の値は `BOSSES` in `src/data/bosses.ts`。
  - お金と素材には、そのダンジョンの荒れに応じた倍率を掛けて切り捨てる。倍率は荒れ0で100%、上限で `DUNGEON_WEAR_TUNE.minRewardPct`% の間を荒れの割合でつなぐ。経験には掛けない。
  - ダンジョンの荒れは0から `DUNGEON_WEAR_TUNE.max` までで、`GuildProgress.dungeonWear` に持つ。開いているダンジョンが1つだけでも荒れは付く。報酬は `DUNGEON_WEAR_TUNE.minRewardPct` を下回らないので、稼ぎが遅くなるだけで止まらない。
  - 2つ以上のダンジョンが開いているとき、そのダンジョンの潜行が終わるたびに、抜けた階の数だけ `DUNGEON_WEAR_TUNE.risePerFloor` 上がる。
  - ほかのダンジョンの潜行が1回終わるたびに、そのダンジョンの荒れは `DUNGEON_WEAR_TUNE.fallPerOther` 下がる。試合が1回終わるたびに、`DUNGEON_WEAR_TUNE.fallPerMatch` 下がる。
  - 全滅した潜行も1回と数え、抜けた階の数をそのダンジョンの荒れに足す。試合の試し撃ちは数えない。
  - 荒れの3段は `DUNGEON_WEAR_TUNE.quietBelow` より下で「静か」、`roughBelow` より下で「荒れ気味」、それ以上で「荒れている」とする。割合の表示は `dungeonWearRewardPct` in `src/logic/guild/diveWear.ts`。
- 階の戦闘の種は、潜行の種と階の番号から `floorSeed` で決める。同じ種と設定なら同じ潜行になる。
- 精算した組の結果は、全部の組が帰るまで `GuildProgress.settledDives` に取っておく。全部帰ったら `guildBatchResult` in `src/logic/guildDive.ts` が、組ごとの終わり方・深さ・経験・お金と素材・遭難と、合計を返す。
- 試作の画面は `createDive` で潜行を作り、`startDiveBattle` で階の戦闘を始め、`finishFloor` で次の階へ進む。`runDive` は最後まで回して `DiveResult` を返す。
  - 試作の画面の潜行は、味方のレベルを画面から選び、敵は敵表のレベルで戦う。ギルドの潜行は `floorLevels` の階ごとのレベルで戦う。

### 潜行の画面

- ギルドのダンジョンのタブから「出発」を押すと、組む画面をダンジョンの出発の形で開く。画面は闘技場の試合と同じで、上の段と主ボタンだけが変わる（15章）。潜行の始め方と終わり方は12章の仕組みを使う。
  - 潜る組は、出せる仲間（潜行中・遭難・倒れていない人）から `partySeats` 人まで選ぶ。初めてのダンジョンでは闘技場の組を下書きにし、2回目からは覚えている組を出す。チップと選んだ状態は `departureModel`。潜る組のチップの見出しは「潜る組」、闘技場の組む画面のチップの見出しは「闘技場の組」。
  - チップは、この組の仲間 → どの組にも入っていない仲間 → ほかの組の仲間 → 出せない仲間の順に並べる。今組んでいる組以外の組に入っていればその組の名前（闘技場の組は「闘技場」）の印を付け、潜行中・遭難・倒れた仲間には状態の印を付けて押せない見た目にする。
  - ほかの潜る組に入っている仲間のチップを押すと、その組から外してこの組に入れ、外した組の名前で「（組名）から外した」と1行で知らせる。闘技場の組と潜る組は重なってよい。
  - 選んだ組は、盤面の味方の席と、その上の名前のチップの両方で変えられる。チップを押すと出し入れし、組が満員なら選んでいる仲間と入れ替える。決め方は `chooseDepartureMember`。
  - 席を押すと席を入れ替える。席の入り方は闘技場の並びと同じ決まり（10章）。決め方は `normalizeDepartureChoice`。
  - 盤面の相手には、選んだ階の敵の並びを出す。階のチップを押すとその階の並びに切り替わる。最初は1階。
  - 最後の階に主がいるダンジョンでは、最後の階のチップに「主の間」と出し、主の名前と型を1行で添える。倒したことがある主には「討伐済み」の印を付ける。定義は `bossOnEncounter` in `src/data/bosses.ts`・`renderDiveBoss`・`renderDungeonFloors` in `src/ui/screens/departure.ts`。
  - 作戦は仲間ごとのルールをその場で組み、闘技場と同じ保存に残す。
  - 引き返す条件の行は複数置け、上の行から見る。行は上の段にチップで並べ、押すと条件と値の選択欄が開き、「＋」で足し、「×」で消す。条件と値は `RETREAT_KINDS` と `fillRetreatValue` in `src/ui/screens/departure.ts` で選ぶ。
  - 救助のときは、遭難した仲間が待ついちばん深い階を画面に1行で出す。定義は `deepestStrandedFloor` in `src/ui/screens/dungeons.ts`。
  - 出発の画面には、そのダンジョンの荒れの3段と報酬の倍率を「荒れ: 荒れ気味・報酬 82%」の形で1行出す。定義は `renderDiveWear` in `src/ui/screens/departure.ts`。
  - 主ボタン「潜る」で潜行を始める。上の段の「この組を覚えて戻る」は、今の組を保存してダンジョンのタブへ戻る。
  - 階を抜けるたびに潜行の状態を保存し、画面を離れてもダンジョンのタブから続きを再生できる。1組なら戦う画面に、2組以上なら眺める画面に戻る。定義は `writeGuildProgress`・`resumeGuildDive`・`resumeGuildBatch`。
- 潜行の再生は戦う画面を使う。定義は `startGuildDiveRun`・`startGuildDiveFloor`・`endGuildDiveFloor`。
  - 複数の組を同時に潜らせるときは、組ごとに1つの `FightSession` を持つ。速さは全部の組で共通にし、上の帯の1つで決める。定義は `src/ui/app/runtime.ts`。
  - 2組以上を送ると眺める画面を開く。組ごとに、戦う画面の背景と敵の絵を小さい大きさで描いた舞台・組の名前・ダンジョンと階・仲間の HP の細い帯・印を並べる。定義は `MiniStage` in `src/ui/fight/miniStage.ts`・`renderWatch` in `src/ui/screens/watch.ts`。
  - 印は、最後に抜けた階（`{n} 階 突破`）・引き返し・踏破・全滅。階を抜けた組は次の階へ進み、引き返し・踏破・全滅の組はその印のまま残る。
  - 組の表示を押すと、その組の戦う画面を大きく開く。上の帯の「組の様子へ」で眺める画面に戻り、「ギルドへ戻る」でギルドへ戻る。定義は `focusWatchParty`・`leaveFight` in `src/ui/app/navigation.ts`。
  - 縦持ちでは、眺める画面の組を縦に1列に並べる。
  - 画面の上に「森 3 / 5 階」の形で、潜っているダンジョンと階を出す。
  - 階を抜けるたびに、抜けた階と残り HP、引き返す条件のどの行で引き返したか（どの行も当てはまらなければ進んだこと）を1行で出す。
  - 速さは闘技場と同じ。開発用の「すぐ結果」では階を続けて回す。「結果へ」は潜行では出さない。
  - 潜行は一度きりなので、再生の画面には「もう一度」も「組み直す」も出さない。終わった潜行は `finishGuildDiveFloor` が最後の階のまま返し、決着をやり直さない。
- 潜行の終わりは結果の枠に、終わり方（帰還・踏破・全滅）・抜けた階・素材・仲間ごとの経験・階ごとの残り HP を出す。定義は `showGuildDiveResult`。
  - 荒れでお金か素材が減ったときは、「荒れで減った分: お金 -6・素材 -2」の形で1行出す。複数の組の結果では減った分の合計を出す。
  - 主を初めて倒した踏破では、見出しの下に主を討伐した文と初回の報酬の行を出す。2回目以降の踏破では出さない。主がリーグの関所なら、そのリーグに挑めるようになった文も添える。定義は `guildDiveResultModel` in `src/ui/screens/result.ts`。
  - 帰還と踏破では、`DIVE_TUNE.moneyPerFloor` × 深さを素材として出し、仲間ごとに入った経験を名前の横に出す。全員の経験が0のときは経験の行を出さない。経験の行には、レベルが上がった仲間は「Lv（前） → （後）」、上限に届いた仲間は「上限」を添える。
  - 全滅では素材と経験は0になり、遭難した階を1行で出す。連盟の救援が来たときは遭難の行の代わりに、手当てを受けて戻ったことと、払ったお金か借りの額を1行で出す。救助で戻った仲間がいるときは、無事に戻った仲間と倒れて戻った仲間を1行ずつ出す。
- 2組以上をまとめて送ったときは、全部の組が帰るまで組ごとの結果を保持し、1枚の結果の枠に組ごとの終わり方・深さ・経験・お金と素材・遭難と合計を出す。定義は `guildBatchResult` in `src/logic/guildDive.ts`・`showGuildBatchResult` in `src/ui/screens/result.ts`。
  - ボタンは「ホームへ」と、遭難した組があれば「救助へ」。「救助へ」は受付のタブを開く。
  - 1組だけ送ったときは、今の潜行と同じ戦う画面と結果の枠を使い、眺める画面は出さない。

### 遭難・救助・ロスト・蘇生

- 潜行で全滅すると、その組の仲間は遭難する。遭難した仲間はダンジョンと階を覚え、闘技場にもほかの潜行にも出せない。定義は `strandParty` in `src/logic/arena.ts`（票2510）。
  - 遭難した組は潜行の一覧から外れ、経験も素材も持ち帰らない。
  - 遭難した仲間は闘技場の組の席に残り、仲間の画面と盤面に「遭難」の印を出す。
- 別の組が同じダンジョンに潜り、遭難した階まで抜けると、その階までの遭難した仲間を連れ帰る。連れ帰った仲間は、遭難してから経った回数で1人ずつ無事か倒れたかに決まる。定義は `rescueStranded`・`bringHomeMembers` in `src/logic/arena.ts`（票2605）。
  - 無事に戻る割合は `WIPE_TUNE.safeAtOnce` から、遭難してから終わった潜行か試合の回数（`WIPE_TUNE.lostAfter` − `left`）1つにつき `WIPE_TUNE.safeDropPerWait` だけ下がる。
  - 無事に戻った仲間はすぐ出せる。倒れて戻った仲間は休養か蘇生まで出せない。
  - 乱数は `GuildProgress.rescueSeed` と、その救助で連れ帰る仲間の順から決まる。救助のたびに種が1つ進む。
- 遭難した仲間は、受付に救助の依頼を出すことでも連れ帰れる。定義は `rescueRequests`・`requestRescue` in `src/logic/guild/rescue.ts`。
  - 依頼はダンジョンと階ごとの組に分かれ、値段はダンジョンのレベルと遭難した階・人数で決まる（`RESCUE_TUNE`）。深いダンジョンほど高い。自分で救助に行くより高い。
  - お金を払うとその組は戻り、無事か倒れたかは自分で救助に行ったときと同じ決まりで1人ずつ決まる。
- 遭難したまま、ほかの潜行か試合が終わるたびに、仲間ごとの残りの回数が1つ減る。`WIPE_TUNE.lostAfter` 回でロストし、名簿・闘技場の組・ルール・経験から消える。最初の仲間（`INITIAL_MEMBERS`）も同じくロストする。定義は `endStrandedWait` in `src/logic/arena.ts`。
- 連盟の救援は、潜行の決着のあとでギルドに出せる仲間が1人もいないときに来る。定義は `leagueRescue` in `src/logic/arena.ts`。
  - 遭難している仲間が全員、手当てを受けて蘇生した状態でギルドに戻り、すぐ出せる。蘇生の素材は払わない。
  - 代金は、遭難していた仲間1人につき、その仲間が待っていたダンジョンのレベル×`LEAGUE_RESCUE_TUNE.moneyPerMemberLevel`。ダンジョンごとに足し合わせる。
  - お金が足りなければ、支払ったあとの `GuildProgress.money` はマイナスになる。マイナスの分を借りと呼ぶ。
  - 決着をした潜行は救援の内容を `GuildDive.leagueRescue` に持ち、結果の枠が読む。
- お金がマイナスの間は、スカウトを雇えない。宿舎と訓練所も建てられず、増やせない。値段を払えないときと同じく、ボタンを押せない見た目にする。
- 倒れた仲間は、ほかの潜行か試合が終わるたびに休養の残りが1つ減り、`WIPE_TUNE.restAfter` 回で自然に戻る。残りは `GuildProgress.downedRest` に持つ。定義は `endDownedWait` in `src/logic/arena.ts`。
- 倒れた仲間は、ギルドで `WIPE_TUNE.reviveMaterials` の素材を払うとすぐ蘇生する。定義は `reviveMember` in `src/logic/arena.ts`。
- 遭難した仲間と倒れた仲間は、闘技場の組（`GuildProgress.arenaParty`）の席に残し、試合には出さない。`readyMemberIds`・`deployedMembers`・`normalizeFormation` in `src/logic/arena.ts`。
  - 闘技場の試合は、出せる仲間だけで戦う。全員が出せないときは試合を始められない。
  - 無事に戻った仲間と蘇生で戻った仲間は、その席のまま出せる。
  - ロストした仲間と解雇した仲間だけが席から外れる。`removeMember` in `src/logic/guild/roster.ts`。

### 引き返す条件

- 潜行の組は「引き返す条件」の行を複数持てる。キャラの作戦の枠とは別にする。
- 出発の画面の1行目は「味方の誰かが倒れた」から始まる。条件は下の表から選び直せ、行は消せる。
- 階を抜けて次の階へ入る前に、行を上から順に見て、最初に当てはまった行で帰還する。戦闘の途中では評価しない。
- 条件は `RetreatCondition`・`retreatHolds`・`retreatRowHolds` in `src/logic/retreat.ts`。キャラのガンビットと同じく、条件を表に足せる。

| 条件 | 成り立つとき |
| --- | --- |
| なし `never` | 常に成り立たない。行けるところまで行く |
| n 階を突破した `reachedFloor` | 抜けた階が n 以上 |
| 味方の誰かが倒れた `allyFell` | 倒れている味方が1人以上いる |
| 味方の合計 HP が n% 以下 `allyHpBelow` | 倒れた味方を 0 とした合計が、合計の最大 HP の n% 以下 |
| 誰か1人の HP が n% 以下 `anyAllyHpBelow` | 生きている味方のうち1人でも、自分の最大 HP の n% 以下。倒れた味方は数えない |
| 魔法使いの MP が n% 以下 `mageMpBelow` | 魔法使いの合計 MP が、合計の最大 MP の n% 以下（倒れていれば 0） |

- 最後の階を n にすると、その階を抜けた時点で潜行が終わるので、踏破と同じになる。選択欄に出す n は最後の階より1つ手前まで。
- 「誰か1人の HP が n% 以下」の n は `DIVE_TUNE.retreatAnyHpPctSteps` から選ぶ。

## 13. 比べる道具

- 表を作るテスト（`test/integration/compare.test.ts`・`arena.test.ts`）は、何千回も戦闘を回して数分かかるので、`GL_TABLES=1` を付けたときだけ流す。CI では流さない。表は `.tasks/guild-compare.table.md`・`.tasks/guild-arena.table.md` に書く。
- `src/dev/compare.ts` が、遭遇ごとに同じ種を何百回か回し、勝率と平均の残り HP を出す。
  - 組は `LOGIC_IDS` の9つ。すべての組をレベル1で回す。
  - 遭遇ごとに一番勝率が高い組を選び、その組と `naive` をレベル1〜5でも回す。勝率が並んだときは、平均の残り HP が多い組を強い組とする。
  - 結果は、組 × 遭遇の表と、レベルの効きの表にする。ダメージの振れ幅だけを変えた表も同じ道具で回す。
  - レベルの効きの表には、隣り合うレベルの勝率の一番大きい跳びも出す。
  - 値を1つずつ変えた表も出す。変えるのはダメージの振れ幅・1レベルの伸び・HP・攻撃で、何も考えない組の曲線と跳びを並べる。
  - 1戦の勝率の表は物差しとして出し、1レベルの跳びが大きくても失敗にはしない。
  - 一番強い組が3つ以上に分かれること、ロジックの差がレベルの差より大きい遭遇が半分以上あることを狙う。
  - 属性を合わせた組 `elements` が、属性の合う `gale` と `crypt` で一番勝率が高いことも狙う。
- 同じ道具が、潜行の表も出す。森を決めたレベルで、同じ種を何百回か潜る。
  - 組は `DIVE_LOGIC_IDS`、引き返す条件は `DIVE_RETREATS` の組み合わせ。どちらも `src/dev/compare.ts`。
  - 表は、帰還・踏破・全滅の割合、抜けた階の平均、持ち帰った経験値とお金の平均（期待値）を並べる。
  - 狙いは、欲張りな条件ほど深く行けるが全滅が増え、持ち帰る物の期待値は欲張りすぎない所で一番高くなること。
- 深さの表も出す。森をレベル1〜5で、各セル同じ種を何百回か潜る。
  - 組は `DEPTH_LOGIC_IDS`（何も考えない組と、一番強い組を2〜3）。引き返す条件は `DIVE_RETREATS` の「HP 50%」で固定する。
  - 表は、着いた深さの平均、踏破の割合、深さの分布を並べる。
  - 狙いは、深さが坂になること（どの組も1レベルごとに伸び、1レベルで `DEPTH_MAX_RISE` 階を超えて跳ばない）、同じレベルで一番強い組が何も考えない組より `DEPTH_LOGIC_GAP` 階以上深いこと、どこかのレベルと組で踏破が出ること。
  - 深さの坂を出すため、ダンジョンの階の並びと長さを調整してよい。
- 同じ道具が、闘技場の表も出す。各試合を `ARENA_SEEDS` の種で、その時点の作戦と熟練で組める一番強い組・段の上限まで育てた組・何も考えない組・範囲攻撃を撃ち続ける組で回す。仲間はその時点のギルドの上限のレベル、敵は `ARENA_ENEMY_LEVELS` のレベルで回す。
  - 組は、その試合までに開いた席の数だけ、`INITIAL_PARTY` の順に、そのあと `INITIAL_MEMBERS` の残りを続けて出す。
  - 一番強い組は、いくつかの答えの並びから始めて1枠ずつ差し替え、勝率が上がる組を探す。勝率が並んだときは、残った HP の割合が多い組を採る。探索は表と別の種で行い、最後は表の種で選ぶ。
  - 熟練は、その試合までを初めて勝ち進んだときの点から段を決め、制覇したリーグの上限で切る。段の上限の組は、その試合の上限の段を全員に使う。
  - 範囲攻撃を撃ち続ける組は、魔法使いの1行目を「いちばん近い敵 → 範囲攻撃」にした組。
  - 表の魔法使いは最初の仲間 `mage-1` とし、`MAGE_ELEMENTS` の属性だけを組む。
  - 表は、試合ごとの敵の並び・報酬・一番強い組の勝率・段の上限の勝率・何も考えない組・範囲攻撃を撃ち続ける組を並べ、一番強い組の中身も下に出す。
  - 狙いは、一番強い組がどの試合も `ARENA_TARGET_WIN` 以上、何も考えない組が `ARENA_EASY_MATCHES` より後は `ARENA_NAIVE_MAX` 未満、普通に遊んだ熟練でどの試合も `ARENA_MASTERY_MIN_WIN` 以上。
  - 詰む試合があるときは、`ARENA_ENEMY_LEVELS` のレベルを下げるか、`MASTERY_STEPS` の技の段を1回だけ前に寄せ、表を出し直す。
  - 偏りの確かめとして、一番強い組から職業ごとに普通の攻撃以外の行動を普通の攻撃に置き換え、試合ごとの勝率の下がり方を出す。3職業の平均を比べ、一番大きいものが一番小さいものの `ARENA_BIAS_RATIO` 倍以下であることを狙う。
  - 一番強い組で、剣士と弓使いの行動のうち普通の攻撃以外が占める割合を試合ごとに出し、`ARENA_SKILL_SHARE`% 以上の試合が半分以上あることを狙う。
  - 一番強い組の魔法使いを僧侶に替えた組も同じ手順で探し、試合ごとの勝率と、僧侶入りが僧侶なしを上回った試合の数を出す。
- 見習いリーグを3人で回す表も出す。最初の3人とその時点の作戦で組める一番強い組で、3試合の勝率を並べる。
  - 表は `.tasks/guild-party-three.table.md` に書く。狙いは、一番強い組がどの試合も `ARENA_TARGET_WIN`% 以上。

比べる道具の闘技場の値は `src/dev/compare.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `ARENA_SEEDS` | 300 | 回; 各試合を回す種の数 |
| `ARENA_TRIAL_SEEDS` | 50 | 回; 一番強い組を探すときに使う種の数 |
| `ARENA_TARGET_WIN` | 70 | %; 一番強い組の狙う勝率 |
| `ARENA_MASTERY_MIN_WIN` | 50 | %; 普通に遊んだ熟練で、どの試合も下回らないようにする勝率 |
| `ARENA_NAIVE_MAX` | 30 | %; 何も考えない組の上限 |
| `ARENA_EASY_MATCHES` | 2 | 試合; 何も考えない組が勝ってよい試合の数 |
| `ARENA_SKILL_SHARE` | 30 | %; 剣士と弓使いの技が当たる割合の狙い |
| `ARENA_BIAS_RATIO` | 2 | 倍; 職業を抜いたときの勝率の下がり方の、一番大きいものと一番小さいものの比の上限 |

## 14. 値

定義場所は `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `BATTLE_TUNE.dt` | 0.1 | s; 1刻みの時間 |
| `BATTLE_TUNE.maxSec` | 90 | s; 戦闘の上限。過ぎたら引き分け |
| `BATTLE_TUNE.gaugeMax` | 30 | 行動ゲージの満タン |
| `BATTLE_TUNE.gaugePerSpeed` | 1 | 速さ1あたり、1秒に溜まるゲージ |
| `BATTLE_TUNE.physicalAtkMul` | 1 | 物理攻撃の攻撃側の倍率 |
| `BATTLE_TUNE.physicalDefMul` | 1 | 物理攻撃の防御側の倍率 |
| `BATTLE_TUNE.magicAtkMul` | 1.2 | 魔法攻撃の攻撃側の倍率 |
| `BATTLE_TUNE.magicDefMul` | 0.5 | 魔法攻撃の防御側の倍率 |
| `BATTLE_TUNE.toughPhysicalMul` | 0.65 | 硬い敵が受ける物理攻撃の倍率 |
| `BATTLE_TUNE.toughMagicMul` | 1.2 | 硬い敵が受ける魔法攻撃の倍率 |
| `BATTLE_TUNE.archerFlyingMul` | 1.8 | 弓使いが飛ぶ敵に与える物理攻撃の倍率 |
| `BATTLE_TUNE.guardTakenMul` | 0.4 | 守っている間に受けるダメージの倍率 |
| `BATTLE_TUNE.healerHpRatio` | 0.5 | 回復役が回復を始める、相手の残り HP の割合 |
| `BATTLE_TUNE.healRatio` | 0.18 | 回復役が与える、相手の最大 HP に対する割合 |
| `BATTLE_TUNE.flyingAirSec` | 3 | s; 飛ぶ敵が空中にいる時間 |
| `BATTLE_TUNE.flyingLandSec` | 0.8 | s; 飛ぶ敵が降りている時間 |
| `BATTLE_TUNE.damageVarianceMin` | 0.85 | ダメージの振れの下限 |
| `BATTLE_TUNE.damageVarianceMax` | 1.15 | ダメージの振れの上限 |
| `BATTLE_TUNE.tauntSpiritCost` | 7 | 挑発の気力 |
| `BATTLE_TUNE.heavyBlowSpiritCost` | 7 | 強打の気力 |
| `BATTLE_TUNE.heavyBlowMul` | 2.2 | 強打の、普通の攻撃に対する倍率 |
| `BATTLE_TUNE.heavyBlowGaugePenalty` | 6 | 強打のあと、行動ゲージが戻る量 |
| `BATTLE_TUNE.aimedShotSpiritCost` | 6 | 狙い撃ちの気力 |
| `BATTLE_TUNE.aimedShotMul` | 1.5 | 狙い撃ちの、普通の攻撃に対する倍率 |
| `BATTLE_TUNE.aimedShotToughMul` | 1.5 | 狙い撃ちの、硬い敵に足す倍率 |
| `BATTLE_TUNE.aimedShotGaugePenalty` | 6 | 狙い撃ちのあと、行動ゲージが戻る量 |
| `BATTLE_TUNE.doubleShotSpiritCost` | 5 | 連射の気力 |
| `BATTLE_TUNE.doubleShotMul` | 0.75 | 連射の、1回あたりの倍率 |
| `BATTLE_TUNE.elementMpCost` | 8 | 属性の攻撃の MP |
| `BATTLE_TUNE.mendMpCost` | 6 | 小回復の MP |
| `BATTLE_TUNE.mendHealRatio` | 0.16 | 小回復が与える、相手の最大 HP に対する割合 |
| `BATTLE_TUNE.castSec` | 1.6 | s; 詠唱の長さ |
| `BATTLE_TUNE.chargeSec` | 1.4 | s; 溜めの長さ |
| `BATTLE_TUNE.bruteHeavyMul` | 1.7 | 大男の溜めた一撃の、普通の攻撃に対する倍率 |
| `BATTLE_TUNE.forestLordHeavyMul` | 1.9 | 森の主の溜めた一撃の、普通の攻撃に対する倍率 |
| `BATTLE_TUNE.forestLordChargeEvery` | 3 | 回; 森の主が重い一撃を放つ間隔（行動回数） |
| `BATTLE_TUNE.forestLordSummonHpRatio` | 0.5 | 割合; 森の主が狼を呼ぶ、残り HP が最大を下回る割合 |
| `BATTLE_TUNE.forestLordSummonWolves` | 2 | 体; 森の主が呼ぶ狼の数 |
| `BATTLE_TUNE.stormAreaMul` | 0.55 | 嵐の範囲攻撃が、味方1人に与えるダメージの倍率 |
| `GAMBIT_TUNE.slots` | 3 | 1人が持てるルールの数 |
| `GAMBIT_TUNE.lowSelfHpPct` | 30 | %; 自分の HP が低いと見る割合 |
| `GAMBIT_TUNE.lowAllyHpPct` | 30 | %; 味方の HP が低いと見る割合 |

熟練の値は `MASTERY_TUNE` in `src/data/tune.ts`。すべて仮。段は `capPerLeague` で決まり、点の値と試合ごとの伸びはダンジョンで使うために残す。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `MASTERY_TUNE.thresholds` | 0 / 4 / 10 / 18 / 28 | 点; 段1〜5が始まる点 |
| `MASTERY_TUNE.winGain` | 4 | 点; 開いた試合に勝ったときの伸び |
| `MASTERY_TUNE.loseGain` | 1 | 点; 負けか引き分けのときの伸び |
| `MASTERY_TUNE.replayGain` | 1 | 点; 勝ち直しの試合で上がる伸び |
| `MASTERY_TUNE.benchShare` | 0.5 | 倍; 制覇で控えがもらう、`winGain` に対する割合 |
| `MASTERY_TUNE.capPerLeague` | 1 | 段; 制覇したリーグ1つで上がる段の上限 |
| `MASTERY_TUNE.slotRanks` | 3 / 5 | 段; 作戦の枠が1つ増える段 |
| `MASTERY_TUNE.statPerRank` | 0.03 | 倍; 段が1つ上がるごとに足す HP と攻撃の割合 |

範囲攻撃の値は `AOE_TUNE` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `AOE_TUNE.total` | 2.1 | 倍; 範囲攻撃のダメージの総量（普通の攻撃に対する倍率） |
| `AOE_TUNE.minShare` | 0.3 | 倍; 範囲攻撃で敵1体が受けるダメージの下限 |
| `AOE_TUNE.maxShare` | 0.8 | 倍; 範囲攻撃で敵1体が受けるダメージの上限 |
| `AOE_TUNE.mpCost` | 15 | 範囲攻撃の MP |
| `AOE_TUNE.gaugeCost` | 1.5 | 倍; 範囲攻撃のあと、次の行動までのゲージ |

剣士の技の値は `TAUNT_TUNE`・`TRIP_TUNE`・`ASSAULT_TUNE` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `TAUNT_TUNE.sec` | 4 | s; 挑発が敵の狙いを引きつける時間 |
| `TRIP_TUNE.spiritCost` | 6 | 足払いの気力 |
| `TRIP_TUNE.gaugeLoss` | 15 | 足払いが奪う行動ゲージ |
| `TRIP_TUNE.castDelaySec` | 0.6 | s; 足払いが詠唱・溜めの終わりを遅らせる量 |
| `ASSAULT_TUNE.spiritCost` | 6 | 突撃の気力 |
| `ASSAULT_TUNE.gaugePenalty` | 6 | 突撃のあと、行動ゲージが戻る量 |

弓使いの技の値は `INTERRUPT_TUNE`・`SLOW_TUNE` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `INTERRUPT_TUNE.spiritCost` | 5 | 牽制射撃の気力 |
| `SLOW_TUNE.spiritCost` | 6 | 足止めの矢の気力 |
| `SLOW_TUNE.shotMul` | 0.7 | 足止めの矢の、普通の攻撃に対する倍率 |
| `SLOW_TUNE.sec` | 3 | s; 足止めの矢が敵のゲージの溜まりを遅くする時間 |
| `SLOW_TUNE.gaugeMul` | 0.7 | 倍; 遅くなっている間の、敵の行動ゲージの溜まり |

僧侶の技の値は `CLERIC_TUNE` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `CLERIC_TUNE.healMpCost` | 7 | 回復の MP |
| `CLERIC_TUNE.healRatio` | 0.28 | 回復が与える、相手の最大 HP に対する割合 |
| `CLERIC_TUNE.wardMpCost` | 6 | 守りの祈りの MP |
| `CLERIC_TUNE.wardSec` | 5 | s; 守りの祈りがダメージを減らす時間 |
| `CLERIC_TUNE.wardTakenMul` | 0.6 | 守りの祈りを受けた味方が受けるダメージの倍率 |
| `CLERIC_TUNE.purifyMpCost` | 8 | 浄化の光の MP |
| `CLERIC_TUNE.purifyMul` | 1.5 | 浄化の光の、普通の攻撃に対する倍率 |

属性の相性の倍率は `ELEMENT_TUNE` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `ELEMENT_TUNE.strongMul` | 1.6 | 強い属性で攻撃したときの倍率 |
| `ELEMENT_TUNE.weakMul` | 0.7 | 弱い属性で攻撃したときの倍率 |
| `ELEMENT_TUNE.attackMul` | 1 | 属性の攻撃の、普通の魔法攻撃に対する倍率 |

会心の値は `CRIT_TUNE` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `CRIT_TUNE.chance` | 0.1 | 攻撃が会心になる割合 |
| `CRIT_TUNE.mul` | 2 | 会心のダメージの倍率 |

行の距離は `ROW_REACH` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `ROW_REACH.frontFront` | 1 | 前列から相手の前列までの距離 |
| `ROW_REACH.frontBack` | 2 | 前列から相手の後列までの距離 |
| `ROW_REACH.backFront` | 2 | 後列から相手の前列までの距離 |
| `ROW_REACH.backBack` | 3 | 後列から相手の後列までの距離 |

職業の普通の攻撃の届く距離と、前列にいるときのダメージの倍率は `CLASS_TUNE` in `src/data/tune.ts`。すべて仮。

| 職業 | `reach` | `frontPenalty` |
| --- | --- | --- |
| 剣士 `swordsman` | 1 | 1 |
| 弓使い `archer` | 3 | 0.7 |
| 魔法使い `mage` | 3 | 1 |
| 僧侶 `cleric` | 3 | 1 |

レベルの伸びは `CLASS_TUNE` in `src/data/tune.ts`。1レベルあたりに足す値。すべて仮。

| 職業 | HP | 攻撃 | 防御 | 速さ | MP | 気力 |
| --- | --- | --- | --- | --- | --- | --- |
| 剣士 `swordsman` | 11 | 2 | 0.6 | 0.05 | 0 | 2 |
| 弓使い `archer` | 8 | 1.9 | 0.4 | 0.05 | 0 | 1.5 |
| 魔法使い `mage` | 7 | 2.4 | 0.3 | 0.05 | 2 | 0 |
| 僧侶 `cleric` | 7 | 1.8 | 0.3 | 0.05 | 2 | 0 |

育成の値は `GROWTH_TUNE` in `src/data/growth.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `GROWTH_TUNE.expBase` | 20 | 経験; 次のレベルまでの経験の基準 |
| `GROWTH_TUNE.expPower` | 1.5 | べき; 次のレベルまでの経験に掛けるレベルの指数 |
| `GROWTH_TUNE.maxLevel` | 30 | レベル; 経験から出せる最も高いレベル |
| `GROWTH_TUNE.guildLevelCap` | 5 / 10 / 15 / 20 / 30 | レベル; 制覇したリーグの数ごとのギルドの上限 |

伸び方は `GROWTH_PACE` in `src/data/growth.ts`。すべて仮。

| 伸び方 | `first` | `after` | `turnAt` |
| --- | --- | --- | --- |
| 早熟 `early` | 1.4 | 0.6 | 10 |
| 普通 `normal` | 1 | 1 | 10 |
| 大器晩成 `late` | 0.6 | 1.4 | 10 |

`first`・`after` は、レベルごとに足す職業の伸びの倍率。`turnAt` は `first` を使う最後のレベル。

仲間ごとの伸び方と個人の成長の上限は `GuildMember.growthKind`・`GuildMember.growthCap`。くじの値は `MEMBER_GROWTH_POOL` in `src/data/memberPool.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `MEMBER_GROWTH_POOL.kinds` | 早熟 / 普通 / 大器晩成 | 伸び方; くじが引く伸び方の一覧 |
| `MEMBER_GROWTH_POOL.capMin` | 24 | レベル; 個人の成長の上限の最も低い値 |
| `MEMBER_GROWTH_POOL.capMax` | 30 | レベル; 個人の成長の上限の最も高い値 |

敵の値の伸びは `ENEMY_GROWTH` in `src/data/growth.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `ENEMY_GROWTH.tableLevel` | 3 | レベル; `ENEMIES` の表の値のレベル |
| `ENEMY_GROWTH.hp` | 0.19 | 倍; 1レベルごとに足す、表の HP に対する割合 |
| `ENEMY_GROWTH.atk` | 0.13 | 倍; 1レベルごとに足す、表の攻撃に対する割合 |
| `ENEMY_GROWTH.def` | 0.05 | 倍; 1レベルごとに足す、表の防御に対する割合 |
| `ENEMY_GROWTH.speed` | 0.005 | 倍; 1レベルごとに足す、表の速さに対する割合 |

闘技場の敵のレベルは `ARENA_ENEMY_LEVELS` in `src/data/growth.ts`。すべて仮。

| リーグ | `start` | `step` | `max` |
| --- | --- | --- | --- |
| 見習いリーグ `novice` | 3 | 1 | 5 |
| 群れと強風のリーグ `horde` | 8 | 1 | 10 |
| 墓所と嵐のリーグ `crypt` | 14 | 0 | 14 |
| 深部のリーグ `deep` | 13 | 1.7 | 18 |

潜行の値は `DIVE_TUNE` in `src/data/dive.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `DIVE_TUNE.restHp` | 0.15 | 階の間で、生きている味方が最大 HP に対して取り戻す割合 |
| `DIVE_TUNE.restMp` | 0.2 | 階の間で、生きている味方が最大 MP に対して取り戻す割合 |
| `DIVE_TUNE.restSpirit` | 0.2 | 階の間で、生きている味方が最大の気力に対して取り戻す割合 |
| `DIVE_TUNE.expPerFloor` | 10 | 抜けた1階あたりの経験値（試作の潜行） |
| `DIVE_TUNE.moneyPerFloor` | 6 | お金; 抜けた1階あたりの `GuildProgress.money` |
| `DIVE_TUNE.materialsPerFloor` | 2 | 素材; 抜けた1階あたりの `GuildProgress.materials` |
| `DIVE_TUNE.defaultRetreatFloor` | 5 | 引き返す条件の「n 階を突破した」が最初に選ぶ階（最後の階の1つ手前まで） |
| `DIVE_TUNE.defaultRetreatHpPct` | 50 | %; 引き返す条件の「味方の合計 HP」が最初に選ぶ割合 |
| `DIVE_TUNE.defaultRetreatAnyHpPct` | 50 | %; 引き返す条件の「誰か1人の HP」が最初に選ぶ割合 |
| `DIVE_TUNE.defaultRetreatMpPct` | 30 | %; 引き返す条件の「魔法使いの MP」が最初に選ぶ割合 |
| `DIVE_TUNE.retreatAnyHpPctSteps` | 30・50・70 | %; 引き返す条件の「誰か1人の HP」で選べる割合 |

ギルドの潜行の経験は `DIVE_EXP_TUNE` in `src/data/dive.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `DIVE_EXP_TUNE.floorExp` | 10 / 12 / 14 / 16 / 18 / 22 / 26 / 30 / 35 / 40 | 経験; 1階から順に、抜けたその階が1人に払う量（ダンジョンのレベル1あたり） |
| `DIVE_EXP_TUNE.lowLevelGap` | 5 | レベル; ダンジョンのレベルよりこれだけ上の仲間は経験を減らす |
| `DIVE_EXP_TUNE.lowLevelMul` | 0.5 | 倍; その仲間の経験に掛ける割合 |

ダンジョンの荒れの値は `DUNGEON_WEAR_TUNE` in `src/data/dive.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `DUNGEON_WEAR_TUNE.max` | 20 | 荒れ; ダンジョンが持てる荒れの上限 |
| `DUNGEON_WEAR_TUNE.risePerFloor` | 1 | 荒れ; そのダンジョンの潜行が抜けた1階あたりに上がる分 |
| `DUNGEON_WEAR_TUNE.fallPerOther` | 1 | 荒れ; ほかのダンジョンの潜行が1回終わるたびに下がる分 |
| `DUNGEON_WEAR_TUNE.fallPerMatch` | 2 | 荒れ; 試合が1回終わるたびに下がる分 |
| `DUNGEON_WEAR_TUNE.minRewardPct` | 50 | %; 荒れが上限のときに残るお金と素材の割合 |
| `DUNGEON_WEAR_TUNE.quietBelow` | 5 | 荒れ; これより下は「静か」 |
| `DUNGEON_WEAR_TUNE.roughBelow` | 13 | 荒れ; これより下（`quietBelow` 以上）は「荒れ気味」、以上は「荒れている」 |

遭難の値は `WIPE_TUNE` in `src/data/dive.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `WIPE_TUNE.lostAfter` | 5 | 回; 遭難した仲間がロストするまでに、ほかの潜行か試合が終わってよい回数 |
| `WIPE_TUNE.reviveMaterials` | 10 | 素材; 倒れた仲間1人を蘇生する費用 |
| `WIPE_TUNE.safeAtOnce` | 0.8 | 割合; 遭難した直後に助けたときに無事に戻る仲間の割合 |
| `WIPE_TUNE.safeDropPerWait` | 0.175 | 割合; 遭難してから終わった潜行か試合1回につき下がる無事の割合 |
| `WIPE_TUNE.restAfter` | 3 | 回; 倒れた仲間が自然に戻るまでに終わってよい潜行か試合の回数 |
| `WIPE_TUNE.rescueSeed` | 1 | 種; 最初の救助の無事と倒れを決める種 |

連盟の救援の値は `LEAGUE_RESCUE_TUNE` in `src/data/dive.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `LEAGUE_RESCUE_TUNE.moneyPerMemberLevel` | 2 | お金; 遭難した仲間1人と、その仲間が待っていたダンジョンのレベル1つあたりの代金 |

ボスの値は `BOSSES` in `src/data/bosses.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `BOSSES.forestLord.enemy` | `forestLord` | 森の主の敵の種類 |
| `BOSSES.forestLord.encounter` | `lord` | 森の主が待つ遭遇 |
| `BOSSES.forestLord.first.money` | 60 | お金; 初めて倒したときに足す額 |
| `BOSSES.forestLord.first.materials` | 20 | 素材; 初めて倒したときに足す数 |
| `BOSSES.forestLord.repeat.money` | 12 | お金; 2回目以降に倒したときに足す額 |
| `BOSSES.forestLord.repeat.materials` | 4 | 素材; 2回目以降に倒したときに足す数 |

名簿・スカウト・救助・施設・始めのお金・組の数の値は `GUILD_TUNE`・`SCOUT_TUNE`・`RESCUE_TUNE`・`FACILITY_TUNE`・`START_TUNE`・`PARTY_GROUP_TUNE` in `src/data/guild.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `GUILD_TUNE.rosterCap` | 8 | 人; 宿舎を建てる前の名簿の上限 |
| `PARTY_GROUP_TUNE.base` | 2 | 組; 作戦室を建てる前に持てる組の数 |
| `SCOUT_TUNE.candidates` | 3 | 人; 受付が持つスカウトの候補の数 |
| `SCOUT_TUNE.seed` | 1 | 種; 最初の候補の組 |
| `SCOUT_TUNE.minLevel` | 1 | レベル; 候補の今のレベルの下限 |
| `SCOUT_TUNE.levelBelowGuildCap` | 1 | レベル; 候補の今のレベルをギルドの上限より下に置く幅 |
| `SCOUT_TUNE.mageElements` | 2 | 属性; スカウトの魔法使いが使える属性の数 |
| `SCOUT_TUNE.price.base` | 20 | お金; スカウトの値段の基準 |
| `SCOUT_TUNE.price.perLevel` | 4 | お金; 候補の今のレベル1あたりに足す値段 |
| `SCOUT_TUNE.price.perGrowth` | 1 | お金; 伸びしろ1レベルあたりに足す値段 |
| `RESCUE_TUNE.base` | 3 | お金; 救助の依頼の基準の値段 |
| `RESCUE_TUNE.perDungeonLevel` | 2 | お金; ダンジョンのレベル1つあたりに足す値段 |
| `RESCUE_TUNE.perFloor` | 1 | お金; 遭難した階1つあたりに足す値段 |
| `RESCUE_TUNE.perMember` | 3 | お金; 遭難した仲間1人あたりに足す値段 |
| `START_TUNE.money` | 30 | お金; 新しいギルドが持つお金 |
| `FACILITY_TUNE.barracks.placesPerStage` | 2 | 人; 宿舎の段ごとに増える名簿の上限 |
| `FACILITY_TUNE.warRoom.placesPerStage` | 1 | 組; 作戦室の段ごとに増える組の数 |
| `FACILITY_TUNE.training.placesPerStage` | 1 | 人; 訓練所の段ごとに増える教師の数 |

施設の段ごとの値段は `FACILITY_TUNE.<施設>.costs` in `src/data/guild.ts`。すべて仮。

| 施設 | 段1 | 段2 | 段3 |
| --- | --- | --- | --- |
| 宿舎 `barracks` | お金 30・素材 10 | お金 60・素材 20 | お金 100・素材 40 |
| 作戦室 `warRoom` | お金 30・素材 10 | お金 60・素材 20 | お金 100・素材 40 |
| 訓練所 `training` | お金 24・素材 8 | お金 48・素材 16 | お金 80・素材 30 |

見習いの値は `APPRENTICE_TUNE` in `src/data/guild.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `APPRENTICE_TUNE.expBase` | 10 | 経験; 潜行か試合が1回終わるたびに入る経験 |
| `APPRENTICE_TUNE.expPerTeacherLevel` | 1 | 経験; 教師のレベル1あたりに足す経験 |

ダンジョンの値は `DUNGEONS` in `src/data/dungeons.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `DUNGEONS.forest.level` | 5 | レベル; 森のダンジョンのレベル（報酬と救助の値段） |
| `DUNGEONS.forest.floorLevels` | 3 / 3 / 4 / 5 / 6 | レベル; 森の1階から順の敵のレベル |
| `DUNGEONS.forest.openLeague` | `novice` | 森を開くリーグ |
| `DUNGEONS.cave.level` | 10 | レベル; 洞窟の湖のダンジョンのレベル（報酬と救助の値段） |
| `DUNGEONS.cave.floorLevels` | 8 / 8 / 9 / 10 / 10 / 11 | レベル; 洞窟の湖の1階から順の敵のレベル |
| `DUNGEONS.cave.openLeague` | `horde` | 洞窟の湖を開くリーグ |
| `DUNGEONS.catacomb.level` | 15 | レベル; 地下墓地のダンジョンのレベル（報酬と救助の値段） |
| `DUNGEONS.catacomb.floorLevels` | 13 / 13 / 14 / 14 / 15 / 15 / 16 | レベル; 地下墓地の1階から順の敵のレベル |
| `DUNGEONS.catacomb.openLeague` | `crypt` | 地下墓地を開くリーグ |

ダンジョンの戦場は `BATTLE_DUNGEON_BACKDROPS` in `src/data/view.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `BATTLE_DUNGEON_BACKDROPS.forest` | `forest` | 森の札と潜行の戦場 |
| `BATTLE_DUNGEON_BACKDROPS.cave` | `cave` | 洞窟の湖の札と潜行の戦場 |
| `BATTLE_DUNGEON_BACKDROPS.catacomb` | `crypt` | 地下墓地の札と潜行の戦場 |

森の階の並びは `DUNGEONS.forest.floors` in `src/data/dungeons.ts`。1階から順に、空・強風・強風・護衛・主の間。

洞窟の湖の階の並びは `DUNGEONS.cave.floors`。1階から順に、空・空・強風・待ち伏せ・墓所・混成。

地下墓地の階の並びは `DUNGEONS.catacomb.floors`。1階から順に、空・強風・空・強風・空・空・墓所。

闘技場の値は `ARENA_BASE`・`ARENA_WIN_TUNE` in `src/data/arena.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `ARENA_BASE.slots` | 2 | 作戦の枠; 1人が最初に持てるルールの数 |
| `ARENA_WIN_TUNE.firstWinMoneyPerEnemyLevel` | 2 | お金; 試合に初めて勝ったとき、敵のレベル1あたりに入るお金 |
| `PARTY_TUNE.seats` | 3 | 人; 見習いリーグの制覇前に出せる仲間の数 |
| `TEMPERAMENTS.cautious.bonusSlots` | 1 | 作戦の枠; 慎重の仲間が作戦の一覧に足す数 |
| `TEMPERAMENTS.brave.bonusSlots` | 0 | 作戦の枠; 勇敢の仲間が作戦の一覧に足す数 |

並びと席の値は `FORMATION_TUNE`・`SEAT_TUNE` in `src/data/roster.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `SEAT_TUNE.seats` | 6 | 席; 並びに置ける席の数 |
| `SEAT_TUNE.frontSeats` | 3 | 席; そのうち前列になる席の数 |
| `SEAT_TUNE.columns` | 3 | 列; 席の図の列数 |
| `FORMATION_TUNE.frontMin` | 1 | 人; 前列に置く仲間の数の下限 |
| `FORMATION_TUNE.frontMaxBySeats` | 3人なら2、4人なら3 | 人; 出せる人数ごとの、前列に置ける仲間の数の上限 |

## 15. 画面（試作）

- ページは `games/guild-of-lanterns/index.html` と `src/main.ts`。開発サーバーでは `http://localhost:8765/games/guild-of-lanterns/` で開く。トップページの一覧にはまだ出さない。
- 画面はギルド・組む・戦うの3つ。ギルドでリーグの試合かダンジョンを選ぶか、確かめの道具を開くと組む画面、組む画面の「戦う」か「潜る」で戦う画面へ移る。画面の移り変わりは `src/ui/app/boot.ts`、戦う画面の枠は `src/ui/screens/fight.ts`、保存は `src/ui/save.ts` と `src/ui/arenaSave.ts`。
  - 3つの画面は、藍の地と枠に灯りの金を差し色として使う配色に、同じ枠・ボタン・タブ・札でそろえる。灯りの金は印・枠・主なボタンの点に使い、面には使わない。
  - 3つの画面の上に共通の帯を置く。左に灯りの印と2色の題名、題名の下に小さい「一覧へ」のリンク、右に今の文脈（リーグと試合）とその画面の主なボタンを出す。定義は `src/styles/base.css` の `.topbar`、文脈とボタンの出し分けは `renderLocation` in `src/ui/app/boot.ts`。
    - 「一覧へ」は枠も地の色も付けない小さい文字のリンクにし、操作のボタンの並びには置かない。リンク先はゲームの一覧。
    - 戦闘を再生している途中（結果を出す前）に「一覧へ」を押したときは、ブラウザの確認を1回出し、取り消したら画面に残る。判定は `battleInProgress` in `src/ui/app/boot.ts`。
    - 題名は「GUILD OF」を白、「LANTERNS」を灯りの金で出す。
    - 枠は細い1本にし、パネルの中に枠付きの箱を重ねない。区切りは線と余白で示す。
    - 光るのは戦う画面でいま動いている作戦のチップだけにする。選んでいる物は細いアンバーの線で示し、光らせない。
    - 共通の部品はパネル・副ボタン・主ボタン・チップ（ふつう・動いている・0回）・HP の帯・行動ゲージ・小さい金の見出し。定義は `src/styles/base.css` の `.gl-panel`・`.gl-btn`・`.gl-btn-main`・`.gl-chip`・`.gl-chip-run`・`.gl-chip-zero`・`.gl-bar`・`.gl-head` と、`src/styles/fight.css` の `.gl-bar-hp`・`.gl-bar-action`。
    - 字は 700〜800 の太さにし、見出しは小さめの字間を空けた金にする。HP の帯は `--gl-hp-bar`、行動ゲージは `--gl-action-bar` の太さにする。
  - スマホを縦に持った画面（票2589）
    - 縦持ちは、幅が `PORTRAIT_MAX_WIDTH` 以下の画面か、縦が横より長い画面にする。メディア条件は `src/styles/responsive.css`、JS の判定は `isPortraitView` in `src/ui/layout.ts`。
    - 上の帯は題名と音のボタンを並べ、ギルドではお金・素材・上限を題名の下の段に置く。題名の下の「一覧へ」は出さない。親のタブは画面の下に固定し、押す所は44px以上にする。
    - 縦持ちでは画面を縦にスクロールしてよい。結果の枠だけは枠の中をスクロールし、横スクロールはどの画面にも出さない。
    - 舞台と盤面の px は、縦持ちでは `layoutScale` が `PORTRAIT_MIN_SCALE` まで下げる。それ以外の画面は `LAYOUT_MIN_SCALE` を下限にする。
    - `title` を持つ部品を指で `HOLD_HINT_MS` 押すと、その文を小さい吹き出しで出す。指を離すか別の所を触ると消え、マウスでは `title` を出す。
    - 組む画面（票2591）は、盤面を上に置き、組む仲間の顔をその下に1列で並べる。顔を押すと、その仲間の作戦の板が盤面の下から開く。定義は `renderFaces` in `src/ui/screens/rules.ts` と `#glBuild` in `src/styles/responsive.css`。
      - 作戦の板は、番号と掴みを小さくし、条件と行動のチップを折り返す。高さは `100dvh` と `env(safe-area-inset-bottom)` から決まる可視の高さの中で決め、行が多いときは板の中を縦にスクロールして最後の行まで届く。
      - 板の上端に「作戦を組む」と主ボタンを置く。主ボタンは上の帯にも残し、板が閉じていても押せる。主ボタンはブラウザの帯に隠れない。
      - 条件と行動のチップは、指の環境（`pointer: coarse`、または縦持ち）では画面の下から候補の板を開く（票2606）。候補の並びは今の選択欄と同じで、条件は数込み、行動は「この人の技」と「共通」に分ける。
      - 候補を押すとその行の条件か行動が変わって板が閉じ、板の外か「閉じる」を押すと変えずに閉じる。候補の押す所は `--gl-portrait-tap` 以上にし、ブラウザの `select` の選ぶ画面は使わない。
      - ダンジョンの引き返す条件のチップも同じ板を使い、条件と値のまとまりを並べる。
      - マウスの環境では、チップを押すと選択欄がその場で開く。
      - ダンジョンの出発では、階のチップ・潜る仲間・引き返す条件のチップを盤面の上に折り返して並べる。
    - 戦う画面（票2592）は、舞台を上に、その下に「仲間」「ログ」の切り替えを置く。はじめは仲間の札を出し、切り替えるとログを出す。上の帯の速さ・情報・音は1行にまとめ、「結果へ」はその下の操作の列に置く。
      - 仲間の札は2列に並べ、作戦のチップと状態の印は出さない。
      - 結果の枠は画面の幅いっぱいに広げ、ボタンを枠の下に寄せる。見出しとボタンは画面の上下に固定し、中だけをスクロールする。押す所は `--gl-portrait-tap` 以上にする。勝った結果の変わった物の欄は、上の行とボタンの間の高さを使って画面の下半分が空かないように並べる。
      - 定義は `showFightTab` in `src/ui/screens/fight.ts` と `#glBattle` in `src/styles/responsive.css`。
  - 属性のチップはパネルより明るい面にし、属性の文字色で見分ける。
  - 色・字・余白・動きの共有の変数は `src/styles/tokens.css` の `:root`、画面ごとの寸法は各画面の根（`#glGuild`・`#glBuild`・`#glBattle`）の CSS 変数（`--gl-*`）にまとめる。
  - 共通の帯の両端に階段状の細い線、帯の下に細い2本の線を引く。色は `--gl-top-brass`・`--gl-top-brass-line`・`--gl-top-brass-line-faint`、形は `src/styles/base.css` の `.topbar-brass`。
  - 仲間の顔を出す所（戦う画面の札、組む画面の盤面の駒と肖像、仲間の札、作戦の一覧の札、制覇の画面の肖像、リーグの報酬の肖像）は、角を少し丸めた四角に切り抜き、細い金の縁を付ける。角の丸みは `--gl-face-radius`、縁の太さは `--gl-face-frame`、色は `--gl-face-frame-top`・`--gl-face-frame-bottom`。丸い枠は使わない。
  - 戦う画面の下段（仲間の札とログの欄を含む帯）の地に、`games/guild-of-lanterns/assets/ui/panel-emblem.webp` の紋章を帯の真ん中に `cover` で敷く。紋章がうっすら見えるよう、地は `--gl-fight-emblem-veil-top`・`--gl-fight-emblem-veil-bottom` の膜を重ねる。敵の名札・チップ・ボタンの地は透かさない。
- 音（票2515・2519・2522・2527）
  - 最初の操作で音を始める。開始は `unlockAudio` in `src/ui/app/boot.ts` が engine の音を開く。
  - マスターは、合成したインパルスのリバーブ（送り）と軽いコンプレッサーを通る。値は `SOUND_ROOM` in `src/data/sfx.ts`。
  - 効果音は名前ごとに層の表を持ち、engine の `playLayers` が各行を鳴らす。行は `type`・`filter`・`pitch`・`gain`・`start`・`dur`・`reverb` を持ち、定義は `SFX_LAYERS` in `src/data/sfx.ts`。
  - 層の `type` は `noise`・`sine`・`triangle`・`fm`・`ks`・`grain`。`grain` は決めた種で置いたノイズの短い破片を並べ、`ks` は音程ごとに1回計算した爪弾く音のバッファを使う。
  - `filter` は種類・開始と終わりの周波数・Q を持ち、指数で動かす。`gain` は立ち上がり・減衰の時定数・山なりの形を持ち、指数で減衰する。`noise` 層は `tremolo` で羽ばたきの振幅変調を付けられる。
  - 組み替えの音は元の音の表を参照して組み立てる。強打は剣の表、狙い撃ち・連射・牽制射撃・足止めの矢は矢の表、範囲攻撃は属性の表、全滅は敗北の表を使い、値は写さない。
  - 弱点と会心は、当たった音の表に低いサインを1層足し、`SFX_ACCENT` の倍率で全体の音量と長さを上げる。別の音は作らない。
  - 詠唱・溜めの音は `playHeldLayers` で上がりきった後も保持する。`stopCast` が急に止め、`gl.castStop` を鳴らす。
  - 画面のボタン・タブ・チップ・行の入れ替えは短いサイン1層、押せない操作は低い三角波にする。値は `SFX_UI`、音量はすべて 0.10〜0.15 の間に置く。
  - 上の帯に音のボタンを置き、押すと効果音と BGM の音量（0〜1）と消音の小さいポップアップが開き、画面やタブを移ると閉じる。消音のときはボタンの印に斜線を出す。値はページの保存 `PageSave.settings` に残し、最初の値は `SOUND_DEFAULT` in `src/data/sfx.ts`。
  - 剣で斬る音は、下降するバンドパスの風切り・固定した3つの部分音の金属音・低い芯・刃の重さの低いノイズの4層にする。金属音はピッチを動かさず、部分音ごとの速い減衰で作る。送りは `SOUND_WET.sword`。
  - 魔法の当たる音は、属性ごとに `ELEMENT_VOICES` の行を選ぶ。行はうねりのフィルター、パッドの和音、きらめきの3音と減衰を変え、水はパチパチの代わりに水滴を3個、土はきらめきの代わりに低いサインを置く。パッドの和音の根音は火が Dm、水が Gm、風が C、土が G、光が D。送りは `SOUND_WET.element`。
  - 剣の金属音と魔法のパッド・きらめきはピッチを動かさない。動きはノイズのフィルターで作り、金属は整数倍でない固定した部分音と速い減衰で作る。
  - 倒れる音は、下降する低いノイズと低いサインのドスンで作る。トーンの下降は `SFX_FALL_TONE` の peak と長さの範囲にだけ残す。
  - 敗北は、固定した A2 の三角波と静かなパッドで作り、ピッチを動かさない。
  - 詠唱が止まる音は、短いノイズと固定した低いサインで作る。
  - 浄化と新しい技の音は、和音のスウェルときらめきで作り、ピッチを動かさない。きらめきは小さく短くする。
  - 狙い撃ちの照準は、固定した極小のサインを矢の前に置く。
  - ピッチを動かすのは、行の入れ替え・詠唱の上昇・水の水滴・倒れる音の短い下降だけにする。ほかの純音は音程を保つ。
  - ノイズとトーンを重ねる効果音は、トーン成分の peak をノイズ成分の 1/3 以下にする。
  - 音程のある効果音は Dドリアンの音を使い、押せない音だけ低く濁らせる。
  - 戦闘の音はイベントの対応表 `EVENT_SFX` in `src/logic/sfx.ts` で決める。味方の攻撃は職業の攻撃の種類、属性の技は属性の色付け、弱点と会心は当たった音に倍率をかける。
  - 「結果へ」と、開発用の「一瞬」の速さでは戦闘の音を鳴らさず、結果の音だけにする。4倍では技の音を残し、普通の攻撃の音を間引く。
  - 当たる・倒れる・詠唱・飛ぶ・降りる・空振りの音は `SFX_GAP` の間隔で重なりを抑える。
  - 勝利・敗北・制覇・全リーグのクリアのジングルは効果音の表で作り、鳴っている間は画面の曲を下げる。曲と長さは `JINGLES`・`JINGLE_MS` in `src/data/music.ts`。
  - 敗北・時間切れ、階を抜ける・引き返す・全滅・帰還、制覇・仲間・技の報酬にはそれぞれ音を鳴らす。制覇のファンファーレはジングルと同じ音なので、報酬では重ねない。
  - 音は合成だけで作る。定義は `src/data/sfx.ts`、鳴らす所は `src/ui/app/boot.ts` と `src/ui/app/wiring.ts`。
- 試聴のページ（票2519）
  - `?sound` を付けて開くと、ゲームの代わりに音の一覧を出す。ふだんの画面には出さない。
  - 効果音と曲を1つずつ鳴らすボタン、曲を止めるボタン、効果音と BGM の音量を置く。一覧は `AUDITION_SFX`・`AUDITION_MUSIC` in `src/data/sound.ts`。ジングルは効果音の側に並ぶ。
  - 戦場6つと強さ（普通・強い）を選ぶ欄と鳴らすボタンを置き、戦闘の曲を色付けごとに鳴らせる。選ぶ値は `BATTLE_FIELDS` in `src/data/music.ts`。
  - 手元の音源ファイルを選ぶ欄と鳴らすボタンを置き、作り直した音と並べて聴き比べられるようにする。ファイルは選んだ端末の中だけにあり、リポジトリには置かない。
- 音楽（票2523）
  - 曲は engine の合成で作る。定義は `src/data/music.ts`、鳴らす所は `src/ui/app/boot.ts`。音のファイルは持たない。
  - 主題は Dドリアンのギルド曲 `GUILD_MELODY` と和音 `GUILD_PROG_CHORDS`。組む画面・戦闘・強い試合・ダンジョンは、この主題の旋律と和音から作る。
  - 旋律は `mel` 層に置き、和音の音を刻むアルペジオ（`arp`）は使わない。声部は旋律・ベース・パッド・打楽器の4つまで。
  - 曲は32小節でループし、継ぎ目の前の1小節は旋律を休ませる。ギルドだけは8小節でループし、最後の小節も旋律を鳴らす。ループの長さは `mel.loop`（16分音符の刻み）が持つ。
  - 音ごとに `MUSIC_TUNE.humanGain`・`MUSIC_TUNE.humanTime` の揺れを、曲ごとの種 `human` で付ける。
  - ギルドは `gl.guild`。和音は Dm Dm C B♭ Dm Dm G C を `GUILD_PROG_CHORDS` で持ち、パッドは FM、ベースはサインと三角、旋律は爪弾く音のバッファにする。値は `GUILD_TUNE`。
  - ギルドのパッドは小節ごとに予約し、`GUILD_TUNE.padLead` だけ小節より先に重ねて継ぎ目を消す。
  - 組む画面は `gl.build`。ギルドと同じテンポで、旋律を半分に間引き、パッドと打楽器を置かず、ベースは小節頭だけにする。
  - 戦闘は `gl.battle.<戦場>`。テンポと打楽器は `BATTLE_TUNE`・`BATTLE_KIT`、旋律は主題のモチーフを8分音符に刻み、ベースは8分、和音の進行はギルドと同じ。
  - 6つの戦場は戦闘の曲1つを共有し、`FIELD_COLORS` の表だけで色を変える。表が持つのは環境レイヤー・リバーブ・パッドの FM と LP・撥弦の LP・打楽器の強さ・ベルのきらめき。戦場ごとに別の曲は作らない。
  - 戦場の id は `yard`（演武場）・`forest`（森）・`highland`（風の台地）・`crypt`（地下墓地）・`storm`（嵐の荒地）・`cave`（洞窟の湖）。
  - 強い試合は `gl.strong.<戦場>`。戦闘と同じ旋律・進行・テンポのまま、スネアを毎拍にし、パッドを戻し、全体の peak を `BATTLE_TUNE.strongPeakMul` 倍にする。engine の `bossArrangement` は使わない。
  - ダンジョンの出発は `gl.dungeon`。主題の最初の2音を4小節ごとに置き、パッドは Dm と B♭ を往復し、水音と風を薄く敷く。
  - 潜行の戦闘は `gl.battle.<戦場>`。戦場はそのダンジョンの戦場（`BATTLE_DUNGEON_BACKDROPS`）にし、戦場ごとの色付けをそのまま使う。
  - 環境レイヤーの不定期の音（鳥・水滴・雷・ベル）は、曲の `ambience.seed` で並べる。
  - 場面から曲を引く関数は `sceneMusic`。場面は `MUSIC_SCENES` の5つで、ギルド・組む・戦闘・強い試合・ダンジョン。
  - 全リーグのクリアは、リーグ制覇と同じ制覇のファンファーレにする。曲と長さは `JINGLES`・`JINGLE_MS`。
  - 結果の枠を開いている間は、曲を `MUSIC_TUNE.resultDuck` まで下げる。枠を閉じたら戻す。
  - 音量は音の設定の BGM の値に従う。切り替えの速さは `MUSIC.fadeOf` で決める。
- 文字は見出し・本文・小・極小の段に分け、日本語は本文を大きめにして読めるようにする。
  - 組む画面と戦う画面は 1280×800 で縦のスクロールが出ない。幅 900 未満では中身を縦に並べる。
  - ギルドの作戦の一覧・リーグの一覧・仲間の一覧は上のタブで切り替える（11章）。
- 組む画面
  - 組む画面は、闘技場の試合・ギルドのダンジョンの出発・確かめの道具で同じ画面を使う。違うのは上の段と主ボタンだけで、盤面と作戦の欄は同じ。定義は `buildScreenParts` in `src/ui/build/model.ts`。
  - 上の帯と上の段に、何のために組んでいるかを出す。闘技場ではリーグと第何試合、ダンジョンでは潜るダンジョン。定義は `buildHeading`・`buildPurpose` in `src/ui/build/model.ts`。
  - 闘技場の試合では、上の段に相手の並びを名前のチップで並べ、その下に「闘技場の組」の仲間のチップを並べる。チップと盤面で誰が出るかと席を決め、闘技場の組として保存する。席は `partySeats` 人まで。「リーグへ戻る」「試し撃ち」（副）と「この試合を戦う」（主）を上の帯に並べる。
  - ギルドのダンジョンの出発では、潜る場所と遭遇とレベルとプリセットの欄を隠し、階の一覧・潜る組のチップ・引き返す条件の複数行を出す。救助のときは目当ての階を1行で添える。主ボタンは「潜る」。
    - 上の段の見出しは階の一覧と同じ行に置き、潜る組のチップの段と左端をそろえる。
    - 引き返す条件は上の段に「引き返す条件」の小見出しと条件のチップを横に並べ、1行に収まらないときは2行まで折り返す。右の列は作戦の欄だけにし、盤面の味方の席は闘技場の組む画面と同じ高さを保つ。
  - 確かめの道具では、潜る場所・遭遇・レベル・プリセット・引き返す条件を出す。
  - 中央に盤面を出す。盤面は相手の2段3列のマスを上に、味方の2段3列のマスを下に向かい合わせ、canvas と DOM で描く。描画は `src/ui/build/board.ts` の `BuildBoard` が行い、席の配置は `boardLayout` in `src/ui/build/layout.ts` が盤面の幅と高さから出す。px は `BOARD_VIEW` を基準に `boardMetrics(w, h)` in `src/ui/layout.ts` が画面の大きさから出す。
    - 相手の席は敵の絵（`assets/foes` のドット絵、ぼかさない）を出し、下に名前と属性の札・数を出す。席の番号はマスの角に出す。
    - 味方の席は大きい顔（`--gl-build-face`）を出し、下に名前・職・気質を出す。確かめの並びのように仲間でない味方は職業の紋章を出す。空いた席は点線にし、席の番号と「空き」を出す。
    - 相手は1体ずつ別の駒に置き、同じ種類が複数いるときは名前に番号を添える（兵1・兵2）。席が足りないほど多い行は、同じ種類を1つの駒にまとめて数を添える。駒の `title` に名前・属性・性質・弱点・耐性を出す。
    - 味方の駒を押すと選び、選んだ席を細いアンバーの線で囲む。空いた席か他の仲間の席を押すと、選んだ仲間がそこへ動く。
    - 敵の駒も押せる。押すとその席を細いアンバーの線で囲み、右の欄にその敵の説明を出す。
    - 敵の説明は、見出しに名前・属性・数を出し、その下に性質と個別の動き、弱点の属性を1行ずつ出す。性質の無い敵は「特別な性質は無い」と出す。
    - 説明の文は `describeEnemy` in `src/ui/describe.ts` が `ENEMIES` と `BATTLE_TUNE` の値から作る。
    - 押せる敵の駒はカーソルを変える。
  - 盤面の右の欄は、上に選んだ1人の肖像（`--gl-build-portrait`）・名前・職と列と気質と作戦の枠の数・レベルと経験の帯、その人の作戦の見出しを出す。その下にルールの行を並べる。敵の駒を押すと、この欄はその敵の説明に変わり、味方の駒を押すと選んだ人のルール欄に戻る。
    - 行は、枠なしの番号の丸、条件のチップ、矢印、行動のチップ、右に平均の発火回数の順に並べる。番号の丸は塗りなしにし、1行目の縁を細いアンバーにする。
    - 行と行の間に、当てはまらなければ下の行へ進む流れを示す下向きの矢印つきの細い線を出す。文は矢印の `title` に置く。
    - 読まれない行は薄く取り消し線にし、右上に「届かない」の札を出す。札を押すと、その理由を出す。
  - 行の説明は、その行をフォーカスかクリックしたときだけ、欄の下の1か所に出す。説明は `describeCondition` と `describeAction` in `src/ui/describe.ts` が表の値から作る。
    - 範囲攻撃の説明には、今の相手の数での1体あたりのダメージも出す。数は選んだ試合か遭遇の敵の数を使う。
  - 「戦う」で戦う画面へ移る。確かめの道具は、潜る場所・遭遇・レベル・プリセット・引き返す条件を組む画面に置く。
  - リーグの試合では「この試合を戦う」の隣に「試し撃ち」を置く。押すと今の組み方のままその試合を `VIEW_TUNE.batchRuns` 回回し、右の欄の下に勝率と平均の時間を出す。行ごとの平均の発火回数は行の右に出す。盤面には重ねず、制覇・報酬・進み具合は動かさない。
- 届く範囲の表示
  - 組む画面で仲間を選ぶと、その人の普通の攻撃が届く相手のうち、いちばん近い1体の駒へ矢印を引く。届かない駒は薄くし、近接が飛ぶ敵に届かないときは「×」を重ね、その敵の説明に「飛んでいる間は剣が届かない。降りた時だけ届く」と出す。
  - ルールの行にフォーカスかクリックをすると、その行の条件が実際に選ぶ1体の駒へ矢印が変わる。狙い撃ちと突撃は後列にも届き、近接の突撃は飛ぶ敵に届かない。範囲攻撃はすべての敵に、足払いと牽制射撃は位置を問わず届く。
  - 相手の駒は、リーグは選んだ試合、確かめの道具は選んだ遭遇のものを使う。潜行では相手のマスだけを空ける。
  - 判定は `reachHolds`・`actionReaches`・`reachMark` in `src/logic/reach.ts` を使い、画面で計算し直さない。届くかの規則は1章。
- 戦う画面
  - 上の帯に、リーグの名前と何試合目か、試合の名前、速さのボタン、小さい「情報」のボタン、戦い方のボタンを並べる。「情報」のボタンはポップアップを開く。
  - ポップアップに、属性の相性の早見表と戦闘の種を出す。早見表は `ELEMENT_BEATS` をたどった4属性の輪を1行に並べ、光→闇の組をその下に置く。
  - 戦い方のボタンは、試合が終わるまでは「もう一度」と「組み直す」を、1戦と潜行では「100回」も出し、試合が終わったら「もう一度」を押せる。ギルドの潜行では「100回」も「もう一度」も「組み直す」も出さず、終わったら「ギルドへ戻る」を出す。
  - ギルドの潜行では、舞台の上に「森 3 / 5 階」の形で今の階を出し、階を抜けるたびに引き返す条件の結果を1行で出す。
  - 真ん中を1枚の canvas の舞台にする。背景は戦場6種類（訓練場・森・高原・墓所・嵐・洞窟）のドット絵 `games/guild-of-lanterns/assets/backdrops/bg-<戦場の ID>.png`（416×134）で描く。`src/ui/fight/backdrop.ts` が戦場の ID から URL を引き、`src/ui/assets.ts` が URL ごとに1回だけ画像を読む。
  - 画像は舞台を覆う大きさ（幅と高さの大きい方に合わせる）に拡大し、ぼかさない。はみ出す分は切り、画像の下端を舞台の下端に合わせて地面を残す。
  - 画像の上には `STAGE_VIEW.backdropFilm` の薄い膜を1枚かける。下からの灯りの光・霧・周囲の暗さは、画像の上では重ねない。
  - 背景の絵はページを開いたときに6種類とも読み込み、`decode()` まで済ませる。`preloadBackdrops` in `src/ui/fight/backdrop.ts`。
  - 画像を読み終える前は、コードで描く背景を出さず、舞台の地の色の一色のまま待つ。読み込み終わったら絵を描く。
  - 画像を読めないときだけ、`BATTLE_BACKDROPS` の色と奥のシルエットで描いた背景を使う。階やダンジョンで背景が変わるときも同じ。
  - 戦場は試合ごとに `BATTLE_MATCH_BACKDROPS` で決め、割り当ての無い試合はリーグの既定（`BATTLE_LEAGUE_BACKDROPS`）にする。1戦は遭遇ごと（`BATTLE_ENCOUNTER_BACKDROPS`）、潜行はそのダンジョンの戦場（`BATTLE_DUNGEON_BACKDROPS`）にする。
  - 背景は大きさか戦場が変わったときだけ描き直す。画像が後から届いたときも描き直す。
  - 開発用の見本は `?dev=fields` で開き、6種類の背景を並べて見られる。トップや本編からは行けない。
  - 敵は前列を手前（下寄り・大きく）、後列を奥（上寄り・小さく、少し暗く）に並べる。飛ぶ敵は画像ごと浮かせ、足元の影も一緒に動く（票2495）。
    - 後列の敵は、前列の敵の間へ `STAGE_VIEW.backShift` だけずらして置き、前列の敵の真上には置かない。前列と後列の数が違うときも、後列の敵はなるべく前列の敵どうしの間へ寄せる。
  - 敵の絵は `games/guild-of-lanterns/assets/foes/foe-<種類>.png` のドット絵（128×128、背景は透明、種類の名前は `EnemyKind` と同じ）。`src/ui/monsters.ts` が種類の URL を引き、`src/ui/assets.ts` が URL ごとに1回だけ画像を読む。拡大・縮小はぼかさずに描く。読み終わる前はその敵を描かず、名札だけ出す。
  - 仲間の顔は `games/guild-of-lanterns/assets/members/portrait-<id>.png` の肖像（96×96）と `face-<id>.png` の小さい顔（64×64）のドット絵（背景は透明、胸から上）。`src/ui/members.ts` が仲間の ID から URL を引き、`src/ui/assets.ts` が URL ごとに1回だけ画像を読む。拡大・縮小はぼかさずに描く。
  - 敵の下に名札を出す。名前・HP の帯と数字・行動ゲージ・属性と性質の印・弱点を並べ、幅が足りない印は落とす。名前と HP の数字は太く、読める大きさにする。
  - 詠唱・溜めは、敵の周りの点線の輪と、狙っている味方の札への線で見せる。倒れた敵は短く沈んで消え、灰色の名札だけ残す。
  - 下の段の左に仲間の札を並べる欄を出す。前列の仲間を上の段、後列を下の段に並べ、段の横幅を人数で等分する。ただし1人の段は2人の段と同じ幅までにし、席の順に左から並べる。席は動かせない。
    - 仲間1人につき、64px の小さい顔・名前と席・HP の帯と数字・行動ゲージ・その人の作戦の行のチップを出す。顔は `--gl-battle-seat-emblem` の大きさで、職業は札の文字で分かる。確かめの並びのように仲間でない札は職業の紋章を出す。
      - 帯には HP・MP（魔法使いと僧侶）・気力（剣士と弓使い）・行動までの短い名前を添え、HP・MP・気力には数字も出す。帯の太さは HP が `--gl-hp-bar`、行動が `--gl-action-bar`。定義は `seatBar` in `src/ui/parts/bars.ts`。
    - チップは行の番号と行動を短く出し、その横にこの戦闘で選ばれた回数を「×n」で出す。一番下の固定の行のチップは「それ以外」と行動を出し、回数は出さない。条件を含む「条件 → 行動」の全文は `title` に置く。戦闘の始まりは0で、0回の行のチップは薄い色のまま残す。戦闘が終わったあとも、その戦闘の最後の回数と HP をそのまま残し、次の戦闘の始まりで0に戻す。
    - 光るのはいま動いた行のチップだけにし、動いた仲間の札の左に細いアンバーの線を出す。
    - チップは折り返して並べる。5行の札が4人いても、どのチップも札と欄の中に全部収まり、欄はスクロールしない。HP と名前は小さくしない。
    - 札には、最後に読まれたルールの番号と、続いている印も出す。
    - 倒れた札は元の席に薄く残し、押し出された仲間と同じ席になったときは、その札を押し出された札の上の薄い1行に縮めて、小さい顔・名前・「倒れた」の印だけを出す（票2482）。押し出された札はふつうの札と同じ大きさで出し、2人の名前は重ならない。
      - その席の全員が倒れたときは、小さい札どうしを横に並べる。札どうしは重ならず、名前は切らない。
  - 下の段の右に文字のログを出す。行動のたびに、誰が誰に何をしたかと、当たった行の番号を出す。一番下の固定の行で動いたときは番号の代わりに「それ以外」を出す。
    - ダメージは「〈名前〉に n ダメージ」、回復は「〈名前〉の HP が n 回復」と書く。名前の後ろの数字は同じ種類の敵の中での番号を表す。
    - 弱点・会心・中断は色を変え、古い行は薄くする。
  - 味方が行動したときは札から舞台の敵へ、敵が攻撃したときは敵から狙われた札へ、線か弾を引く。ダメージと回復の数字は狙われた側の上に浮かべる。
  - 押し出された仲間の札は、同じ列の前の席へ `VIEW_TUNE.pushSec` の時間で動く。押し出された敵は前の列へ移り、短い印を出す。
  - 試合・1戦・潜行の終わりの結果は、戦う画面の真ん中に1枚の枠で出す（票2490）。画面は `--gl-result-film` の膜で少し暗くし、枠の幅は `--gl-result-width`、高さは中身に合わせて画面の高さに収め、横に `--gl-result-margin` だけ空けて戦う画面の内側に置く。収まらないときは見出しとボタンを枠の上下に固定し、中だけをスクロールする。
    - 枠は上から、勝敗の見出し、試合の名前、要点、作戦の札、ボタンの順に並べる。見出しは `--gl-result-headline` の大きさで、勝利は `--gl-result-win`、敗北は `--gl-result-lose`、引き分けは藍灰にする。
    - 要点は時間と味方・敵の残り HP の2行に、勝って次の試合があるときは「次は〈試合の名前〉」を足す。潜行では着いた深さと持ち帰った経験値・お金を出す。ギルドの潜行では着いた深さと素材を出し、その下に仲間ごとの経験と階ごとの残り HP を並べる。
    - 試合と潜行の結果には、所持金の前後を「所持金 a → b」の1行で出し、変化が無くても出す。次の目標の1行を「次の目標: 〜」で出し、勝って残りが減ったときは「あと n 戦 → あと m 戦」、変わらないときは「（変わらず）」を添える。並びは `resultProgressModel` in `src/ui/screens/result.ts`。
    - 闘技場の試合に勝ったときは、要点の下に変わった物を置く（票2617）。戦った仲間ごとに経験の帯を前後の位置から伸ばして出し、レベルが上がったら「Lv（前） → （後）」、上限に届いた仲間は「上限」を添える（経験が入らない仲間は数字を出さず、帯を満ちた形にする）。お金と素材は増えたときだけ行を出し、制覇の報酬はその下に出す。並びは `arenaGainsModel` in `src/ui/screens/result.ts`。
    - 勝ったときの文は、その試合の精算より前に勝っていたかで決める。初めて勝ったときは「もう一度勝った」を出さない。前にも勝っていたときは「もう一度勝った」を出す。
    - 報酬を持つ試合を勝ち直したときは、「報酬は受け取り済み」を添える。報酬の無い試合では報酬の段を出さない。勝ち負けの文の決め方は `arenaResultModel` in `src/ui/screens/result.ts`。
    - 報酬の作戦は、種類・名前・1行の説明・使える職を札にして別の段に出す。制覇の仲間もこの段にまとめる。
    - ボタンは枠の下に並べ、主なボタンを1つだけ灯りの色にし、ほかは藍の副ボタンにする。結果を出している間、上の帯の同じボタンは出さない。
    - 枠の「閉じる」で枠と膜を消し、舞台とログを見られる。小さい「結果をもう一度見る」で同じ枠を開き直せる。
  - 結果のボタンは、勝ち・負け・制覇で出し分ける。決め方は `arenaActionsModel`・`resultNextModel` in `src/ui/screens/result.ts`。
    - 勝って同じリーグに次の試合があるときは、主ボタン「次の試合へ」で次の試合の組む画面へ移り、副ボタン「もう一度」でさっき戦った試合をやり直す。
    - 負けたときは、主ボタン「組み直す」で同じ試合の組む画面へ移り、副ボタン「もう一度」で同じ試合をやり直す。
    - リーグを制覇したときは、主ボタン「ギルドへ戻る」でギルドの画面へ移る。副ボタンは「ダンジョンへ」で出撃のダンジョンのタブへ移る。
    - ギルドの潜行の結果は、主ボタン「ギルドへ戻る」にする。副ボタンは、全滅したときは「救助へ」で受付へ、闘技場の組の全員が上限に届いたときは「次の試合へ」で次の試合の組む画面へ、それ以外は「ホームへ」でホームへ移る。
    - 1戦と試作の潜行の結果の副ボタンは「ホームへ」にする。
    - 副ボタンの行き先は、ホームの掲示板の札と同じ決まりと行き先を使う（11章）。
- 組む欄（票2475・2581）
  - 1人につき、リーグでは `memberSlots` の作戦の枠、それ以外は `GAMBIT_TUNE.slots` 行の条件と行動を上から番号つきで並べる。行は上から評価される。
  - 欄の頭の見出しは「〈名前〉の作戦」だけを出し、「上から順に、最初に当てはまった行で動く」は見出しの `title` に置いて、マウスを載せたときだけ出す。
  - 選んだ仲間の名前の下に、その人が今覚えている技を名前のチップで並べる。4つの共通の行動は並べない。
  - 行は「番号・条件のチップ・→・行動のチップ」の1行の文として読める。チップを押すと、マウスではその選択欄がその場で開き、指では画面の下から候補の板が開く。選び直すと閉じる。
  - 行と行の間には下向きの矢印つきの細い縦線を引き、当てはまらなければ下の行へ進む流れを見せる。
  - 行の左端に、つまみと上へ・下へのボタンを並べる。つまみをドラッグすると行を上下に動かせ、動かしている行は少し持ち上がり、落とす位置に細いアンバーの線を出す。一番上の行の「上へ」と一番下の行の「下へ」は押せない。
  - その下に、番号の無い固定の行「それ以外 → 行動」を出す。つまみと上下のボタンは無く、消せない・動かせない。行動のチップを押すと、共通の4つの行動から選ぶ。
  - ドラッグは Pointer Events で扱い、マウスとタッチの両方で動く。条件と行動の語の上ではドラッグを始めない。行の並べ替えは、その仲間の作戦の配列の順番を変えるだけにする。
  - 並べ替えたら保存し、行の番号・読まれない行の印と理由・届く範囲の矢印・行ごとの平均の回数を新しい順番で出し直す。値は `VIEW_TUNE.ruleDragLift`・`VIEW_TUNE.ruleDropLine`・`VIEW_TUNE.ruleDropColor`・`VIEW_TUNE.ruleDragShadow`・`VIEW_TUNE.ruleDragThreshold`。
  - 条件のチップには、選んだ値も入れた文を出す。値は HP の割合なら `VIEW_TUNE.hpPctSteps`、敵の数なら `GAMBIT_TUNE.enemyCounts`、属性ならその仲間の使える属性（魔法使い以外は火・水・風・土・光）から選ぶ。
  - 条件の選択欄には、数を持つ条件を数の候補ごとに1つずつ並べる。1つ選ぶと条件と数が同時に決まり、行に数の選択欄は無い。
  - 条件の選択欄には、その職業が使える行動が1つ以上ある相手の選び方だけを出す。
  - 行動のチップは、選んでいる条件が選ぶ相手と同じ種類に向く行動だけを出す。条件を変えて合わなくなった行動は、その条件で使える最初の行動に置き換える。
  - 行動の選択欄は「この人の技」と「共通」の2つのまとまりに分ける。共通は `COMMON_ACTIONS` の4つ。
  - 行動は職業ごとに使えないものを出さない。リーグでは、そのうえで作戦の一覧の行動、気質の許す行動、魔法使いの使える属性の行動だけを出す。
  - 読まれない行は藍灰にし、文に取り消し線を引いて「届かない」の印を付ける。条件が毎回自分を選び（`alwaysSelf`）、行動がいつでも実行できる（プールを使わない）行より下と、条件がいちばん近い敵を選び（`nearestEnemy`）、行動がどの敵の位置にも届く行より下、同じ条件と行動の行が上にある行がこれに当たる。印を押すと、その行に来ない理由（上で必ず止まるため、または同じ組が上にあるため）をその場に出す。判定は `deadRules` in `src/logic/gambit.ts`。
  - 行の文は、戦う画面の作戦のチップの `title` に出す「条件 → 行動」と同じ文言にする。
  - 1戦を見たあと（「すぐ結果」も含む）、各行の右端にその戦闘で当たった回数を出す。0 回の行は色を変え、組み替えると消す。「100回」と「試し撃ち」では行ごとの平均を出す。
  - 当たった回数の横に、技を撃ったが対象がいなかった回数を「空振り n」と出す。
  - 選択肢を開いたときにも、同じ説明を `title` で出す。
  - 属性の技は、行動を選ぶと属性の色が付く。属性の攻撃には、今の相手への効き目の印を付ける。弱点の敵がいれば◎、効きにくい敵だけなら△、どちらでもなければ印を付けない。
  - プリセットは `GAMBITS` の9つを読み込める。短い組は、最後に「いちばん近い敵 → 攻撃」を足して作戦の枠を埋める。リーグでは出さない。
  - 試作の画面の引き返す条件は、組む画面に1行だけ置く。条件は `RETREAT_KINDS` から選び、階は `1`〜選んだダンジョンの階数、割合は `VIEW_TUNE.hpPctSteps` から選ぶ。
  - 遊び方・遭遇・レベル・4人分のルール・引き返す条件・音の設定は `core/store.ts` に保存し、開き直しても残す。保存のキーは `src/ui/save.ts` の `SAVE_KEY`。ギルドの保存は11章。
  - ページの保存の版は `SAVE_VERSION`。版を上げる票は `SAVE_MIGRATIONS` に読み替えの段を1つ足し、版 n の保存を n+1 の形にしてから読む。起点の版 `SAVE_BASE_VERSION` より前の版と段が足りない版は最初から始める。
- 相手の一覧と戦場の敵のカードには、属性の印に加えて、その敵に強い属性を「弱点」、その敵が効きにくくする属性を「効きにくい」として出す。属性の無い敵には出さない。
- 戦闘は `createBattle` で作り、`stepBattle` を固定の刻みで呼んで進める。刻み・種・集計・音の合図・光は `src/ui/fight/session.ts` の `FightSession` が持ち、戦場の敵は `src/ui/fight/stage.ts` の `BattleField` が1枚の canvas に描き、敵の絵は `src/ui/monsters.ts`、メンバーの札は `src/ui/fight/seats.ts`、ログの行は `src/ui/fight/events.ts` が描く。
  - 画面は4人分のルールを `BattleOptions.partyGambits` で渡す。比べる道具は職業ごとの `GAMBITS` を渡す。
  - 「戦う」は新しい種で1回回す。「もう一度」は直前の種で、さっき戦った試合を同じ設定で回す。種は「情報」のポップアップに出す。森を選んでいるときは「潜る」と「100回潜る」になり、リーグでは「この試合を戦う」になる。
  - 試作の画面の潜るは、`createDive` で潜行を作り、階ごとに `startDiveBattle` の戦闘を同じ戦場で再生する。階を抜けたら `finishFloor` で次へ進む。
  - ギルドの潜行は、`createGuildDive` でギルドの仲間の潜行を作り、階ごとに `startGuildDiveBattle` の戦闘を再生し、`finishGuildDiveFloor` で次の階へ進む。終わりの結果は `showGuildDiveResult` が `guildDiveResult` から作る（12章）。
  - 階の間は `VIEW_TUNE.betweenSec` だけ止め、「n 階を抜けた。HP の残り」と、引き返す条件を評価した結果を出す。条件が当てはまったら、組む画面の引き返す条件の行を光らせる。
  - 戦場の敵は、`src/ui/monsters.ts` の種類ごとの画像を `STAGE_VIEW.frontHeight`・`STAGE_VIEW.backHeight` と `MONSTER_SCALE` の大きさで描く。前列を大きく手前に、後列を小さく暗く置く。
    - 飛ぶ敵は、飛んでいる間は `STAGE_VIEW.flyLift` だけ浮かせ、降りている間は地面に下ろす。上がり下がりは `STAGE_VIEW.flyMoveSec` かけて補間し、足元の影は地面に残す。
    - 降りている飛ぶ敵の名札には「降りた」の札を出す。
  - 敵の名札には、名前・HP の帯と数字・行動ゲージ・属性と性質の印・弱点を描く。名前と HP の数字は `STAGE_VIEW.plateNameSize`・`STAGE_VIEW.plateHpSize` の大きさにし、幅が足りない印は右から落とす。詠唱・溜め中は敵の周りに点線の輪を描き、狙っている味方の札へ線を引く。
    - 主の名札は普通の名札より少し大きくし、`STAGE_VIEW.plateBossBorder` の枠と `STAGE_VIEW.plateBossRadius` の角で主だと分かるようにする。
    - 縦持ちでも名札の高さは `STAGE_VIEW.plateHeight`、主の名札は `STAGE_VIEW.plateBossHeight` を下回らず、HP の数字と行動ゲージが名札の中に入る。
    - 名札の地と文字は暗い階でも読める明るさにし、倒れた敵の名札も同じく読める明るさにする。地と文字のコントラストは `STAGE_VIEW.plateFill` の値以上にする。
    - 後列の敵の名札か絵が、前列の敵の絵の頭（絵の上から `STAGE_VIEW.plateArtHeadRatio` の高さまで）にかかるときは、その敵の名札だけ絵の上側に出す。名札と絵の間は `STAGE_VIEW.plateAboveGap`。
    - 名札どうしは重ねない。同じ列の名札の幅は、隣の敵との間隔から `STAGE_VIEW.plateSideGap` を引いた幅までに収める。配置は `stageLayout` in `src/ui/fight/layout.ts` が舞台の幅と高さから出す。
  - 倒れた敵は `STAGE_VIEW.sinkSec` かけて沈んで消え、灰色の名札だけを残す。当たった敵は画像の形のまま白く光らせ、当たりに星形の火花を出す。
  - メンバーの札には、その仲間の小さい顔・名前・席・HP の帯と数字・行動ゲージ・作戦の行の番号と行動と回数のチップを出す。魔法使いと僧侶は MP、それ以外は気力の帯も名前と数字を添えて出す。動いた行のチップは灯りの色で `VIEW_TUNE.ruleFlashSec` だけ光り、札の左に細いアンバーの線が出る。
  - MP が足りなくて範囲攻撃の代わりに近い敵を攻撃したときは、その仲間の札に短く「MP 不足」と出す。
  - 状態が続いている間は、その仲間の札の名前の行の右に小さな印を出す。挑発中は「挑発」、守る中は「守」、かばう中は「かばう」、足止め中は「遅」、守りの祈り中は「祈り」で、足止め中は行動ゲージの色も変える。
    - 印は2つまで出し、それより多いときは残りを「+2」のように1つの印にまとめる。全部の印は `title` に出す。
    - 印がいくつ付いても札の高さは変わらない。
  - 挑発中は、挑発した敵の名札から剣士の札へ薄い線を引く。
  - 弓使いの札には、その戦闘で詠唱を止めた回数を状態の印と同じ列に「止 n」で出す。
  - 行動のたびに、撃った側から狙った側へ線か弾を出す。味方は札から戦場の敵へ、敵は戦場から狙われた札へ引く。
  - 近接は狙われた側へ短い斬撃の線、弓は矢の線、魔法は属性の色の弾、範囲は全員へ、回復と小回復は緑の線にする。
  - ダメージと回復の数字は狙われた側の上に浮かべ、黒い縁取りを付ける。`strong` は属性の色で大きく「弱点！」、`weak` は小さく灰色にする。`blocked` は、飛んでいる敵なら「飛んでいて届かない」、それ以外は「届かない」にする。
  - 会心は数字を金色で大きくし、「会心」を別の札で添える。弱点と会心が重なっても、両方の札を出す。
  - 技が効いた瞬間に、短い言葉をダメージの数字と同じように浮かべる。牽制射撃で詠唱を止めたときは水色の火花と「中断！」、足払いで行動を遅らせたときは「遅延」、挑発で溜めの狙いが移ったときは「狙いが移った」を出す。
  - 会心か弱点のときだけ、舞台を `STAGE_VIEW.shakeSec` の時間 `STAGE_VIEW.shakeAmp` だけ揺らす。
  - ログの行にも、弱点は緑、会心は金、中断は水色で書く。
  - 戦場の敵かメンバーの札をクリックすると、そのキャラが今届く相手を薄く示す。もう一度クリックすると消す。
  - 押し出された味方は前の列の札へ動き、`VIEW_TUNE.pushSec` かけて前へ寄る。押し出された敵は前の列へ移り、上に `VIEW_TUNE.pushMarkSec` だけ短い印を出す。
  - 当たったルールの行を組む欄で一瞬光らせ、当たらなかったときはキャラの名前を光らせる。戦場の敵の名札とメンバーの札には、そのキャラが当てたルールの番号を出す。
  - 誰かが倒れたフレームだけ、再生を `VIEW_TUNE.downSlowSec` だけ長く止める。
  - 速さは `VIEW_TUNE.speeds` の倍率から選ぶ。1倍は `BATTLE_TUNE.dt` ごとに1刻み。
  - 一度勝った闘技場の試合と「もう一度」の再生では、再生中に「結果へ」を押すと残りを飛ばして結果を出す。乱数の順番は変えない。
  - 「結果へ」は初めての試合と潜行では出さない。開発用に `?dev` を付けたときとページのテストでは、速さに「すぐ結果」も出す。
- 「100回」は同じ設定で種を変えて `VIEW_TUNE.batchRuns` 回回し、勝率と平均の残り HP を出す。描画しない。
- 「100回潜る」は選んだダンジョンを `VIEW_TUNE.batchRuns` 回潜り、帰還・踏破・全滅の割合、着いた深さの平均と分布、持ち帰った物の平均を出す。描画しない。
- ページの e2e は `games/guild-of-lanterns/test/e2e/` の各ファイル。ギルドが開くこと、闘技場の組の仲間をチップで選べること、仲間の画面に「出場」の言葉と席の並びが無いこと、組む画面と戦う画面が 1280×800 に収まり、戦場・メンバー・相手の並び・席の図・ルールの欄の枠の中にもスクロールが出ないこと、組む画面で仲間を選ぶとルールと届く範囲の印が出ること、席を変えて（空いた席への移動と入れ替え）メンバーの札に反映されること、見習いリーグを制覇して仲間と席が増えること、1戦の再生と潜行、情報のポップアップの相性の早見表と種、どの画面の音のボタンからも消音を切り替えられて保存に残ること、属性の弾、詠唱のバー、`elements` 組の条件と行動、森の階の一覧・引き返す条件の行・潜行の結果・100回潜る、魔法使いの札に MP バーが出ること、組む画面の行が文で出てチップで選び直せること、読まれない行の印から理由が出ること、戦闘のチップが行の番号と行動と回数で出て、`title` に組む画面の行と同じ文が入り、戦闘の始まりは回数が0で、動いた行のチップが光って回数が増えること、リーグの試合の試し撃ちで行ごとの平均と勝率が出て制覇が増えないこと、開いているリーグの札に敵の顔が出ること、後列が前に押し出された席で倒れた仲間と押し出された仲間の名前の箱が重ならないこと、ギルドでリーグの札を押すと試合の一覧が開き試合を押すとその試合の組む画面になること、組む画面に試合の札が無いこと、勝った結果の部品の名前が1回だけ出ること、戦う画面の下段の地に紋章の絵が読み込まれていること、仲間の顔の枠に `clip-path` が無いこと、色違いの仲間の札の顔のファイル名に色の名前が入り元の色の仲間は元のファイル名のままであること、「一覧へ」が題名の近くにあり操作のボタンの並びに無いことを見る。初めての試合には「すぐ結果」と「結果へ」が無く、一度勝った試合には「結果へ」が出て押すと結果の枠が出ることも見る（`test/e2e/skip-to-result.test.ts`）。お金が足りないとき雇うボタンの下に理由が出て、スカウトの札に能力の行が出ることも見る（`test/e2e/reception-disabled-reasons.test.ts`）。ギルドのダンジョンの札から出発して一瞬の速さで潜ると結果の枠に経験と素材が出ること、出発の盤面に1階の敵が出ること、控えの仲間を出発の画面で選んで潜れること、決めた種で全滅すると経験の行が出ず、仲間の画面に闘技場の組と遭難の印が出てはみ出さないことも見る（`test/e2e/dungeon.test.ts`）。群れと強風のリーグを制覇した保存で洞窟の湖の札が開き、3つの札が1列に収まり、6階の出発から潜れることも見る（`test/e2e/dungeon-cave.test.ts`）。制覇したときの結果の枠が 1280×800・1000×600・390×844 で見出しとボタンが画面の中に見えること、全員に付く報酬が1行にまとまっていること、上限の仲間に「上限」と出ることも見る（`test/e2e/conquest-result.test.ts`）。

### 画面の値

`VIEW_TUNE` in `src/data/view.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `VIEW_TUNE.speeds` | 1・2・4 | 倍; 再生の速さ |
| `VIEW_TUNE.batchRuns` | 100 | 回; 「100回」と「試し撃ち」で回す数 |
| `VIEW_TUNE.hpPctSteps` | 25・30・50・75 | %; HP と MP（気力）の条件で選べる段階 |
| `VIEW_TUNE.attackSec` | 0.22 | s; 撃つ線か弾の長さ |
| `VIEW_TUNE.floatSec` | 0.7 | s; ダメージと回復の数字が浮かんで消えるまで |
| `VIEW_TUNE.downSlowSec` | 0.45 | s; 誰かが倒れたフレームに足す待ち |
| `VIEW_TUNE.ruleFlashSec` | 0.9 | s; 当たったルールの行と、戦う画面で動いた作戦のチップが光っている時間 |
| `VIEW_TUNE.betweenSec` | 1.1 | s; 階と階の間で、抜けた階と引き返す条件の評価を出しておく時間 |
| `VIEW_TUNE.pushSec` | 0.4 | s; 押し出されたキャラが前列へ動く時間 |
| `VIEW_TUNE.pushDist` | 56 | px; 押し出しの動きが始まる、前列より後ろの位置 |
| `VIEW_TUNE.pushMarkSec` | 0.8 | s; 押し出しの短い印が出ている時間 |
| `VIEW_TUNE.deadRuleOpacity` | 0.45 | 倍; 一度も読まれない行の薄さ |
| `VIEW_TUNE.deadRuleColor` | `#8aa0b3` | 一度も読まれない行に添える文の色 |
| `VIEW_TUNE.zeroHitColor` | `#ff9a8a` | 直近の戦闘で0回だった行の回数の色 |
| `VIEW_TUNE.missColor` | `#d8b36a` | 技を撃ったが対象がいなかった回数の色 |
| `VIEW_TUNE.statusMarkColor` | `#ffcf6a` | カードの状態の印と、効いた瞬間に浮かべる言葉の色 |
| `VIEW_TUNE.slowGaugeColor` | `#b58cff` | 足止め中の敵の行動ゲージの色 |
| `VIEW_TUNE.tauntLineColor` | `#ff9a8a` | 挑発中の剣士へ引く線の色 |
| `VIEW_TUNE.tauntLineOpacity` | 0.35 | 倍; その線の薄さ |
| `VIEW_TUNE.effectMarkSec` | 0.8 | s; 効いた瞬間の言葉が浮かんで消えるまで |
| `VIEW_TUNE.reachColor` | `#54c8ff` | 届く敵の枠の色 |
| `VIEW_TUNE.outReachColor` | `#33475b` | 届かない敵の枠の色 |
| `VIEW_TUNE.outReachOpacity` | 0.45 | 倍; 届かない敵の薄さ |
| `VIEW_TUNE.airReachColor` | `#ff9a8a` | 近接が飛ぶ敵に届かないときの「×」の色 |
| `VIEW_TUNE.memberEmblemColor` | `#e8c98f` | 確かめの並びの味方の駒と札に出す職業の紋章の色 |
| `VIEW_TUNE.critColor` | `#ffd25a` | 会心の数字と「会心」の札の色 |
| `VIEW_TUNE.weakColor` | `#9aa7b3` | いまひとつの数字と札の色 |
| `VIEW_TUNE.interruptColor` | `#7fd8ff` | 中断の火花と「中断！」の色 |
| `VIEW_TUNE.ruleDragLift` | 4 | px; ドラッグ中の行を持ち上げる高さ |
| `VIEW_TUNE.ruleDropLine` | 2 | px; 落とす位置の線の太さ |
| `VIEW_TUNE.ruleDropColor` | `#ffc46b` | 落とす位置の線の色 |
| `VIEW_TUNE.ruleDragShadow` | `0 8px 18px rgba(4,7,16,0.55)` | ドラッグ中の行の影 |
| `VIEW_TUNE.ruleDragThreshold` | 3 | px; 線を出し始めるまでに動かす距離 |

`LAYOUT_MIN_SCALE`・`PORTRAIT_MIN_SCALE`・`PORTRAIT_MAX_WIDTH` in `src/ui/layout.ts`、`HOLD_HINT_MS` in `src/ui/longPressHints.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `LAYOUT_MIN_SCALE` | 0.75 | 倍; 横長の画面で縮める下限 |
| `PORTRAIT_MIN_SCALE` | 0.5 | 倍; 縦持ちの画面で縮める下限 |
| `PORTRAIT_MAX_WIDTH` | 600 | px; 縦持ちとみなす幅の上限 |
| `HOLD_HINT_MS` | 500 | ms; 長押しで説明の吹き出しを出すまで |

`MUSIC_TUNE` in `src/data/music.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `MUSIC_TUNE.resultDuck` | 0.55 | 倍; 結果の枠を開いている間の曲の音量 |
| `MUSIC_TUNE.humanGain` | 0.1 | 倍; 音ごとの音量の揺れ（±10%） |
| `MUSIC_TUNE.humanTime` | 0.005 | s; 音ごとの開始の揺れ（±5ms） |

`JINGLE_MS` in `src/data/music.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `JINGLE_MS.win` | 1200 | ms; 勝利のジングルの長さと、曲を下げている時間 |
| `JINGLE_MS.lose` | 1400 | ms; 敗北のジングルの長さと、曲を下げている時間 |
| `JINGLE_MS.conquest` | 2000 | ms; 制覇と全リーグのクリアのジングルの長さ |

`BATTLE_TUNE` in `src/data/music.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `BATTLE_TUNE.bpm` | 112 | BPM; 戦闘と強い試合のテンポ |
| `BATTLE_TUNE.padCut` | 900 | Hz; パッドのローパスの基準値 |
| `BATTLE_TUNE.padPeak` | 0.026 | 強い試合のパッドの音量 |
| `BATTLE_TUNE.padAttack` | 0.6 | s; パッドの立ち上がり |
| `BATTLE_TUNE.melodyCut` | 3400 | Hz; 旋律のローパスの基準値 |
| `BATTLE_TUNE.melodyPeak` | 0.17 | 旋律の音量 |
| `BATTLE_TUNE.melodySend` | 0.16 | 旋律のリバーブの送り |
| `BATTLE_TUNE.bassCut` | 360 | Hz; ベースのローパス |
| `BATTLE_TUNE.bassPeak` | 0.13 | ベースの音量 |
| `BATTLE_TUNE.strongPeakMul` | 1.2 | 倍; 強い試合の全体の音量 |

`FIELD_COLORS` in `src/data/music.ts`。すべて仮。値は戦場ごとの倍率か送り。

| 戦場 | `send` | `padFmMul` | `padCutMul` | `pluckCutMul` | `drumGain` | `bell` |
| --- | --- | --- | --- | --- | --- | --- |
| 演武場 `yard` | 0.18 | 1 | 1 | 1 | 1 | 0 |
| 森 `forest` | 0.22 | 0.5 | 0.9 | 1 | 1 | 0 |
| 風の台地 `highland` | 0.2 | 1 | 1 | 1.15 | 1 | 0 |
| 地下墓地 `crypt` | 0.45 | 1 | 0.65 | 0.9 | 0.7 | 0 |
| 嵐の荒地 `storm` | 0.25 | 1 | 1 | 1 | 1.15 | 0 |
| 洞窟の湖 `cave` | 0.5 | 1 | 1 | 1 | 1 | 1 |

`SFX_UI` in `src/data/sfx.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `SFX_UI.button.hz` | 660 | Hz; ボタン |
| `SFX_UI.tab.hz` | 520 | Hz; タブ |
| `SFX_UI.chip.hz` | 780 | Hz; チップを選ぶ |
| `SFX_UI.row.from` / `SFX_UI.row.to` | 520 / 780 | Hz; 行を入れ替えるときのスライド |
| `SFX_UI.disabled.hz` | 180 | Hz; 押せない操作 |
| `SFX_UI.disabled.lowpass` | 900 | Hz; 押せない音のローパス |
| `SFX_UI.button.dur` ほか | 0.04〜0.07 | s; 音の長さ |
| `SFX_UI.button.tau` ほか | 0.015〜0.03 | s; 減衰の時定数 |
| `SFX_UI.button.peak` ほか | 0.12 | 倍; 画面の音の音量 |

`SFX_ACCENT` in `src/data/sfx.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `SFX_ACCENT.lowHz` | 90 | Hz; 弱点・会心で足す低いサイン |
| `SFX_ACCENT.lowTau` | 0.08 | s; その減衰の時定数 |
| `SFX_ACCENT.lowPeak` | 0.35 | 倍; その音量 |
| `SFX_ACCENT.peakMul` | 1.3 | 倍; 当たった音の全体の音量 |
| `SFX_ACCENT.durMul` | 1.5 | 倍; 当たった音の全体の長さ |

`SOUND_ROOM` in `src/data/sfx.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `SOUND_ROOM.seconds` | 1.6 | s; 合成するインパルスの長さ |
| `SOUND_ROOM.decay` | 2.6 | 指数; インパルスが減る速さ（大きいほど速い） |
| `SOUND_ROOM.damping` | 6000 | Hz; リバーブの戻りに掛けるローパス |
| `SOUND_ROOM.wet` | 0.32 | 倍; リバーブの戻りの音量 |
| `SOUND_ROOM.musicSend` | 0.22 | 倍; 曲からリバーブへ送る量 |

`GL_MUSIC_STYLES` in `src/data/music.ts`。すべて仮。`root` は MIDI の音の番号。全曲 `scale` は `dorian`、和音の巡りは `THEME_PROG`。

| 曲 | bpm | root | 旋律 | パッド | ベース | 打楽器・環境音 |
| --- | --- | --- | --- | --- | --- | --- |
| `gl.guild` | 80 | 50 | 爪弾く音（バッファ方式）、3.2kHz、8小節の主題、やや左 | FM、900Hz、アタック 0.4s、0.7s 先行 | サイン0.7＋三角0.3、300Hz、小節頭と3拍目 | なし |
| `gl.build` | 72 | 50 | 笛（サインとビブラート）、2.2kHz、主題を間引き | なし | サイン、280Hz、根音 | なし |
| `gl.fieldYard` | 112 | 50 | 爪弾く音、3.4kHz、主題を8分に刻む | 三角波2声、850Hz | サイン、360Hz、8分 | 同期のキック、ノイズ、8分ハイハット |
| `gl.fieldForest` | 100 | 50 | 爪弾く音、2.6kHz、F と A の断片 | 三角波2声、700Hz | サイン、260Hz、根音 | 1小節1回のキック、風 |
| `gl.fieldHighland` | 118 | 50 | 笛、2.4kHz、主題を8分に刻む | 三角波2声、1kHz | サイン、340Hz、同期 | キック、ノイズ、8分ハイハット |
| `gl.fieldCrypt` | 104 | 50 | 爪弾く音、2.2kHz、主題を1オクターブ下で刻む | 三角波2声、520Hz | サイン、240Hz、根音 | まばらなキック、金属、低いドローン |
| `gl.fieldStorm` | 120 | 50 | 笛、2.8kHz、主題を8分に刻む | 三角波2声、900Hz | サイン、420Hz、8分 | 同期のキック、オフのノイズ、忙しいハイハット、強い風 |
| `gl.fieldCave` | 100 | 50 | 爪弾く音、2kHz、主題を1オクターブ下で刻む | 三角波2声、600Hz | サイン、240Hz、根音 | 1小節1回のキック、水滴、低いドローン |

`STAGE_VIEW` in `src/data/view.ts`。すべて仮。px の値は 1280×800 の画面を基準にし、`stageMetrics(w, h)` in `src/ui/layout.ts` が画面の大きさから出す。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `STAGE_VIEW.horizonY` | 0.62 | 倍; 舞台の高さのうち、地面が始まる位置 |
| `STAGE_VIEW.frontY` | 0.78 | 倍; 前列が立つ地面の位置 |
| `STAGE_VIEW.backY` | 0.44 | 倍; 後列が立つ地面の位置 |
| `STAGE_VIEW.frontMargin` | 64 | px; 前列の左右に空ける幅 |
| `STAGE_VIEW.backMargin` | 96 | px; 後列の左右に空ける幅 |
| `STAGE_VIEW.frontHeight` | 128 | px; 前列の体の高さの上限 |
| `STAGE_VIEW.backHeight` | 96 | px; 後列の体の高さの上限 |
| `STAGE_VIEW.spacingFill` | 0.78 | 倍; 体が使ってよい、等間隔に対する幅 |
| `STAGE_VIEW.backShift` | 0.5 | 倍; 後列の敵を、前列の敵の横へずらす幅（前列の体の間隔に対して） |
| `STAGE_VIEW.flyLift` | 0.42 | 倍; 飛ぶ敵が地面から浮く高さ（体の高さに対して） |
| `STAGE_VIEW.flyMoveSec` | 0.18 | s; 飛ぶ敵が浮くか降りるのに掛ける時間 |
| `STAGE_VIEW.flyShadowWidth` | 0.5 | 倍; 飛ぶ敵の足元の影の幅（体の高さに対して） |
| `STAGE_VIEW.flyShadowHeight` | 0.13 | 倍; 飛ぶ敵の足元の影の高さ（体の高さに対して） |
| `STAGE_VIEW.plateGap` | 5 | px; 地面と名札の間 |
| `STAGE_VIEW.plateHeight` | 44 | px; 名札の高さ（縦持ちでも縮めない） |
| `STAGE_VIEW.plateBossHeight` | 50 | px; 主の名札の高さ（縦持ちでも縮めない） |
| `STAGE_VIEW.plateBossExtraWidth` | 24 | px; 主の名札の幅に足す幅 |
| `STAGE_VIEW.plateBossRadius` | 0 | px; 主の名札の角の丸み |
| `STAGE_VIEW.plateMinWidth` | 120 | px; 名札の最小の幅 |
| `STAGE_VIEW.plateMaxWidth` | 196 | px; 名札の最大の幅 |
| `STAGE_VIEW.plateSideGap` | 4 | px; 同じ列の名札どうしの間 |
| `STAGE_VIEW.plateAboveGap` | 5 | px; 絵の上側に出した名札と、絵の上端の間 |
| `STAGE_VIEW.plateArtHeadRatio` | 0.5 | 倍; 前列の敵の絵の上から、後列の名札がかかってはいけない高さまでの割合 |
| `STAGE_VIEW.platePad` | 6 | px; 名札の内側の余白 |
| `STAGE_VIEW.plateNameSize` | 13 | px; 敵の名前 |
| `STAGE_VIEW.plateTagSize` | 10 | px; 属性と性質の印 |
| `STAGE_VIEW.plateHpSize` | 11 | px; HP の数字 |
| `STAGE_VIEW.plateHpHeight` | 6 | px; HP の帯の高さ |
| `STAGE_VIEW.plateGaugeHeight` | 3 | px; 行動ゲージの帯の高さ |
| `STAGE_VIEW.plateFill` | `rgba(30,42,82,0.94)` | 色; 名札の地。文字と地のコントラストを 4.5:1 以上にする |
| `STAGE_VIEW.plateName` | `#fffdf5` | 色; 名札の名前と HP の数字 |
| `STAGE_VIEW.plateTag` | `#dfe7fb` | 色; 名札の HP の見出しと性質の印の地 |
| `STAGE_VIEW.downedPlate` | `rgba(48,57,88,0.92)` | 色; 倒れた敵の名札の地 |
| `STAGE_VIEW.plateDownedName` | `#cdd5ea` | 色; 倒れた敵の名札の文字 |
| `STAGE_VIEW.plateDownedBar` | `#7a84a4` | 色; 倒れた敵の HP の帯 |
| `STAGE_VIEW.sparkSec` | 0.34 | s; 当たりの火花が広がって消えるまで |
| `STAGE_VIEW.sinkSec` | 0.45 | s; 倒れた敵が沈んで消えるまで |
| `STAGE_VIEW.sinkDrop` | 26 | px; 倒れた敵が沈む距離 |
| `STAGE_VIEW.shakeSec` | 0.24 | s; 会心か弱点で舞台が揺れる時間 |
| `STAGE_VIEW.shakeAmp` | 5 | px; その揺れの大きさ |
| `STAGE_VIEW.backdropFilm` | `rgba(8,12,24,0.14)` | 仮; 背景の画像の上にかける薄い膜 |

`STAGE_VIEW` の色（名札・HP・ゲージ・詠唱の輪・火花）も同じ表にあり、すべて仮。

`BOARD_VIEW` in `src/data/view.ts`。すべて仮。px の値は 1280×800 の画面を基準にし、`boardMetrics(w, h)` in `src/ui/layout.ts` が画面の大きさから出す。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `BOARD_VIEW.pad` | 12 | px; 盤面の外側に空ける幅 |
| `BOARD_VIEW.gutter` | 46 | px; 左右の見出しを置く幅 |
| `BOARD_VIEW.gapX` | 10 | px; 列と列の間 |
| `BOARD_VIEW.gapY` | 8 | px; 同じ側の段と段の間 |
| `BOARD_VIEW.middleGap` | 22 | px; 相手のマスと味方のマスの間 |
| `BOARD_VIEW.tokenCenterRatio` | 0.38 | 倍; マスの高さのうち、駒の中心を置く位置 |
| `BOARD_VIEW.tokenRadiusRatio` | 0.36 | 倍; マスの高さに対する駒の半径 |
| `BOARD_VIEW.tokenWidthRatio` | 0.22 | 倍; マスの幅に対する駒の半径 |
| `BOARD_VIEW.tokenMaxRadius` | 34 | px; 駒の半径の上限 |
| `BOARD_VIEW.nameSize` | 12 | px; 駒の名前 |
| `BOARD_VIEW.nameHpGap` | 9 | px; 名前の基準線から HP の帯の上辺までの間 |
| `BOARD_VIEW.seatSize` | 10 | px; 席の番号 |
| `BOARD_VIEW.markSize` | 10 | px; 属性と性質の印 |
| `BOARD_VIEW.countSize` | 11 | px; 相手の数 |
| `BOARD_VIEW.sideSize` | 11 | px; 敵・味方の見出し |
| `BOARD_VIEW.hpBarHeight` | 5 | px; HP の帯の高さ |
| `BOARD_VIEW.hpBarBottom` | 3 | px; HP の帯とマスの下辺の間 |
| `BOARD_VIEW.hpBarPad` | 18 | px; HP の帯の左右に空ける幅 |
| `BOARD_VIEW.hpLowRatio` | 0.3 | 倍; HP の帯が赤になる割合 |
| `BOARD_VIEW.selectedRing` | 3 | px; 選んだ駒の輪の太さ |
| `BOARD_VIEW.selectedGap` | 4 | px; 駒と選んだ輪の間 |
| `BOARD_VIEW.arrowWidth` | 3 | px; 届く範囲の矢印の太さ |
| `BOARD_VIEW.arrowHead` | 12 | px; 矢印の先の大きさ |
| `BOARD_VIEW.arrowGap` | 7 | px; 矢印と駒の間 |
| `BOARD_VIEW.dimAlpha` | 0.32 | 倍; 届かない駒の薄さ |
| `BOARD_VIEW.airAlpha` | 0.8 | 倍; 近接が飛ぶ敵に届かないときの薄さ |
| `BOARD_VIEW.airMarkScale` | 1.4 | 倍; 駒の半径に対する「×」の大きさ |
| `BOARD_VIEW.airMarkWidth` | 4 | px; 「×」の線の太さ |
| `BOARD_VIEW.emptyDash` | 5 | px; 空いた席の点線の刻み |

`BOARD_VIEW` の色（盤面・マス・駒・HP・矢印・印）も同じ表にあり、すべて仮。

`BATTLE_BACKDROPS` in `src/data/view.ts`。すべて仮。背景の画像を読み終える前と読めないときに描く、代わりの色。

| 名前 | 値 | 意味 |
| --- | --- | --- |
| `BATTLE_BACKDROPS.yard.shape` | `wall` | 訓練場の奥（石の闘技場の壁） |
| `BATTLE_BACKDROPS.forest.shape` | `forest` | 森の奥（木） |
| `BATTLE_BACKDROPS.highland.shape` | `highland` | 風の高原の奥（雲と崖） |
| `BATTLE_BACKDROPS.crypt.shape` | `crypt` | 地下墓所の奥（木と墓石） |
| `BATTLE_BACKDROPS.storm.shape` | `storm` | 嵐の荒野の奥（稲光） |
| `BATTLE_BACKDROPS.cave.shape` | `cave` | 洞窟の奥（岩と地底湖） |
| `BATTLE_BACKDROPS.<id>.skyTop`・`skyMid`・`ground` | 色 | 空と地面の縦のグラデーション |
| `BATTLE_BACKDROPS.<id>.far`・`farOpacity` | 色・倍 | 奥のシルエットの色と薄さ |
| `BATTLE_BACKDROPS.<id>.fog`・`fogOpacity` | 色・倍 | 地面の境目の霧 |
| `BATTLE_BACKDROPS.<id>.light`・`lightOpacity` | 色・倍 | 下からの灯りの色と強さ |
| `BATTLE_BACKDROPS.<id>.detail`・`detailOpacity` | 色・倍 | 雲・稲光・地底湖の色と強さ |

戦場の割り当ては `BATTLE_MATCH_BACKDROPS`・`BATTLE_LEAGUE_BACKDROPS`・`BATTLE_ENCOUNTER_BACKDROPS` in `src/data/view.ts`。すべて仮。

| 名前 | 値 | 意味 |
| --- | --- | --- |
| `BATTLE_MATCH_BACKDROPS.yard`・`healers` | `yard` | 訓練場の試合 |
| `BATTLE_MATCH_BACKDROPS.sky`・`gale` | `highland` | 高原の試合 |
| `BATTLE_MATCH_BACKDROPS.swarm`・`horde`・`wall` | `forest` | 森の試合 |
| `BATTLE_MATCH_BACKDROPS.crypt`・`cryptDeep` | `crypt` | 墓所の試合 |
| `BATTLE_MATCH_BACKDROPS.stormDeep` | `storm` | 嵐の試合 |
| `BATTLE_MATCH_BACKDROPS.mixedDeep`・`last`・`wornDown`・`wingWall`・`flood` | `cave` | 洞窟の試合 |
| `BATTLE_LEAGUE_BACKDROPS.novice` | `yard` | 見習いリーグの既定 |
| `BATTLE_LEAGUE_BACKDROPS.horde` | `forest` | 群れのリーグの既定 |
| `BATTLE_LEAGUE_BACKDROPS.crypt` | `crypt` | 墓所のリーグの既定 |
| `BATTLE_LEAGUE_BACKDROPS.deep` | `cave` | 深部のリーグの既定 |
| `BATTLE_ENCOUNTER_BACKDROPS.field`・`guard` | `yard` | 1戦の訓練場の遭遇 |
| `BATTLE_ENCOUNTER_BACKDROPS.sky`・`gale` | `highland` | 1戦の高原の遭遇 |
| `BATTLE_ENCOUNTER_BACKDROPS.pack`・`mixed` | `forest` | 1戦の森の遭遇 |
| `BATTLE_ENCOUNTER_BACKDROPS.crypt` | `crypt` | 1戦の墓所の遭遇 |
| `BATTLE_ENCOUNTER_BACKDROPS.brute`・`ambush` | `cave` | 1戦の洞窟の遭遇 |

属性の色は `ELEMENT_VIEW.colors` in `src/data/view.ts`。すべて仮。

| 名前 | 値 | 意味 |
| --- | --- | --- |
| `ELEMENT_VIEW.colors.fire` | `#ff8a5a` | 火の印・弾・技の名前・早見表の色 |
| `ELEMENT_VIEW.colors.water` | `#5ec8e6` | 水の色 |
| `ELEMENT_VIEW.colors.wind` | `#7ee0a8` | 風の色 |
| `ELEMENT_VIEW.colors.earth` | `#d8b36a` | 土の色 |
| `ELEMENT_VIEW.colors.light` | `#ffe27a` | 光の色 |
| `ELEMENT_VIEW.colors.dark` | `#b58cff` | 闇の色 |
