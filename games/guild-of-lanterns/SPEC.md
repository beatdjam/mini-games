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
    - 傷は `BATTLE_TUNE.damageVarianceMin`〜`BATTLE_TUNE.damageVarianceMax` の間で振れる。
    - 攻撃は `CRIT_TUNE.chance` の割合で会心になり、その傷は `CRIT_TUNE.mul` 倍になる。対象は会心の印 `crit` を持ち、効き具合とは別に扱う。
    - 効き具合は傷に掛かった倍率から決める。1より大きければ `strong`、1より小さければ `weak`、それ以外は `normal`。会心の倍率と振れ幅は含めない。
    - 弓使いの飛ぶ敵への物理攻撃、硬い敵への魔法攻撃、範囲攻撃の群れへの命中、属性の相性で強い攻撃を `strong` にする。硬い敵への物理攻撃と、属性の相性で弱い攻撃を `weak` にする。
    - 近接が届かない飛ぶ敵を狙ったときは、対象を `blocked` として出来事に残す。
- 位置は前列・後列の2つだけ。攻撃の届く距離は、自分の列と相手の列の組み合わせで `ROW_REACH` の値になる。
  - 攻撃は、撃つ側の届く距離より遠い相手には届かない。判定は `reachHolds` in `src/logic/reach.ts`。
  - 職業の普通の攻撃の届く距離は `CLASS_TUNE.reach`。
  - 剣士が後列にいると、どの相手にも届かない。弓使いが前列にいると、近くを狙えるが傷が `CLASS_TUNE.frontPenalty` 倍になる。
  - 敵も種類ごとに届く距離を持ち、`ENEMIES.<kind>.reach` で決まる。
- 飛ぶ敵は、空中にいる間と降りている間を繰り返す。近接は降りている間だけ届き、そのうえで行の距離が `reach` の内側にある必要がある。
  - 空中の時間は `BATTLE_TUNE.flyingAirSec`、降りている時間は `BATTLE_TUNE.flyingLandSec`。
- 片方の前列が全員倒れたら、その側の後列の生きているキャラをすぐ前列に移す。味方も敵も同じ。
  - 後列へ下がるは、前列が空になるならできない。前列には必ず誰かがいる。
  - 押し出しは `pushFront` の出来事にし、画面では押し出されたキャラが前へ動いて短い印を出す。
- 味方は `PARTY` の4人で、遭遇が変わっても同じ。レベルは全員に同じだけ掛かる。
- 1回の戦闘は `BATTLE_TUNE.maxSec` で必ず終わる。時間切れは引き分けとして数える。

## 2. 職業

- 3つの職業は `CLASSES` in `src/data/classes.ts`。攻撃の種類は、剣士が近接、弓使いが遠距離、魔法使いが魔法。
  - 剣士は前列で近接攻撃する。届く距離は `CLASS_TUNE.reach` で、後列からは届かない。飛んでいる敵には降りている間だけ届く。
  - 弓使いは後列から遠距離で攻撃する。届く距離は `CLASS_TUNE.reach` で、前列にいると傷が `CLASS_TUNE.frontPenalty` 倍になる。飛んでいる敵への物理攻撃は `BATTLE_TUNE.archerFlyingMul` 倍になる。
  - 魔法使いは後列から魔法で攻撃する。届く距離は `CLASS_TUNE.reach`。範囲攻撃は MP を使い、次の行動までのゲージが多い。
- レベルの伸びは職業ごとに `CLASS_TUNE` in `src/data/tune.ts`。レベル1を基準に、レベルが1上がるごとに表の値を足す。
  - 伸びは、HP・攻撃・防御のどれもおおよそ1割になるようにしてある。
  - MP は魔法使いだけ、気力は剣士と弓使いだけ増える。技の費用は3章。
  - 剣士と弓使いは技に気力を使い、魔法使いは技に MP を使う。

| 職業 | 攻撃 | HP | 攻撃 | 防御 | 速さ | MP | 気力 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 剣士 `swordsman` | 近接 | 110 | 20 | 6 | 12 | 0 | 20 |
| 弓使い `archer` | 遠距離 | 80 | 19 | 4 | 11 | 0 | 18 |
| 魔法使い `mage` | 魔法 | 70 | 21 | 3 | 7 | 30 | 0 |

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

- 強い相手を攻撃すると傷が `ELEMENT_TUNE.strongMul` 倍、弱い相手だと `ELEMENT_TUNE.weakMul` 倍になる。相性の無い相手と属性の無い敵には掛からない。
- 相性は傷の効き具合 `HitEffect` にそのまま出る。`strong` と `weak` の見せ方は15章。
- 敵の属性は `ENEMIES.<kind>.element` in `src/data/enemies.ts`。属性を持たない敵も置ける。
- 魔法使いの属性攻撃は、`ELEMENT_TUNE.attackMul` を基本の倍率にし、選んだ属性で相性を見る。

### 技

- 技はガンビットの行動として選ぶ。定義は `ACTION_KINDS` in `src/ui/save.ts`、戦闘での動きは `allyAct` in `src/logic/battle.ts`。
- 剣士は挑発・強打・足払い・突撃・かばう、弓使いは狙い撃ち・連射・牽制射撃・足止めの矢、魔法使いは5属性の攻撃と小回復・範囲攻撃を持つ。費用と効果は6章の行動。
- 職業ごとに盤面を変える動詞を分ける。剣士は敵の狙いを自分へ引き、弓使いは敵の動きを遅らせて後列を崩し、魔法使いは傷と属性を扱う。
- 気力か MP が足りないときは、その技を使わず、届く敵のうち HP がいちばん低い敵を攻撃する。
- 技は自分の職業のものだけ組める。使える技の選び分けは `actionAllowed` in `src/ui/save.ts`。

## 4. 敵の性質

- 敵の種類は `ENEMIES` in `src/data/enemies.ts`。性質（`traits`）は、ガンビットの条件が探す目印になる。
  - 飛ぶ `flying`: 空中にいる間は近接が届かない。ときどき降りてくる。
  - 回復役 `healer`: ほかの敵が傷つくと、攻撃の代わりにその敵を回復する。回復する割合は `BATTLE_TUNE.healRatio`、回復を始める残り HP の割合は `BATTLE_TUNE.healerHpRatio`。
  - 硬い `tough`: 物理攻撃の傷が `BATTLE_TUNE.toughPhysicalMul` 倍になる。魔法攻撃の傷は `BATTLE_TUNE.toughMagicMul` 倍になる。
  - 群れ `horde`: 弱い敵が数を多く並ぶ。範囲攻撃が複数に当たる。
- 敵の行動には時間のかかるものがある。行動ゲージが溜まったあと、`BATTLE_TUNE.castSec` か `BATTLE_TUNE.chargeSec` だけ詠唱・溜めをしてから効く。定義は `enemyAct`・`resolveCast` in `src/logic/battle.ts`。
  - 祈祷師の回復は詠唱あり。
  - 大男の重い一撃は溜めあり。狙いは溜め始めに決まり、着弾のときに挑発が効いていれば挑発した剣士へ向く。傷は `BATTLE_TUNE.bruteHeavyMul` 倍。
  - 嵐の範囲攻撃は詠唱あり。生きている味方すべてに `BATTLE_TUNE.stormAreaMul` 倍の傷を与える。
  - 詠唱と溜めの間も行動ゲージは溜まる。止められるとゲージは空に戻る。
- 物理攻撃の傷は、攻撃側の攻撃に `BATTLE_TUNE.physicalAtkMul` を掛け、相手の防御に `BATTLE_TUNE.physicalDefMul` を掛けて引く。
- 魔法攻撃の傷は、攻撃側の攻撃に `BATTLE_TUNE.magicAtkMul` を掛け、相手の防御に `BATTLE_TUNE.magicDefMul` を掛けて引く。
- どちらの傷も `BATTLE_TUNE.damageVarianceMin`〜`damageVarianceMax` の幅で振れ、最低 1 になる。
- 敵の届く距離は `ENEMIES.<kind>.reach` で、行の距離より遠い相手には届かない。
- 敵の属性は `ENEMIES.<kind>.element`。相性は3章。

| 敵 | 性質 | 属性 | 攻撃 | 届く距離 | HP | 攻撃 | 防御 | 速さ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 兵 `grunt` | なし | 土 | 近接 | 1 | 82 | 18 | 5 | 9 |
| 狼 `wolf` | 群れ | 風 | 近接 | 1 | 50 | 14 | 3 | 13 |
| 鳥 `harpy` | 飛ぶ | 風 | 近接 | 2 | 70 | 17 | 4 | 12 |
| 祈祷師 `shaman` | 回復役 | 火 | 魔法 | 3 | 75 | 12 | 4 | 8 |
| ゴーレム `golem` | 硬い | 土 | 近接 | 1 | 215 | 27 | 12 | 6 |
| 大男 `brute` | 硬い | 土 | 近接 | 1 | 290 | 34 | 9 | 7 |
| アンデッド `undead` | なし | 闇 | 近接 | 1 | 95 | 19 | 5 | 9 |
| 嵐 `storm` | 飛ぶ | 風 | 近接 | 2 | 160 | 21 | 16 | 10 |
| 亡霊 `revenant` | なし | 闇 | 近接 | 1 | 230 | 28 | 16 | 8 |

## 5. 遭遇

- 遭遇は `ENCOUNTERS` in `src/data/encounters.ts` の8種類。敵の並びは前列・後列で決める。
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

## 6. ガンビット

- 1人ごとに、条件と行動の組を上から並べた表を持つ。条件は狙う相手を1体選び、行動はその相手に何をするかだけを持つ。定義は `GAMBITS` in `src/data/gambits.ts`、読む仕組みは `chooseRule` in `src/logic/gambit.ts`（票2446）。
  - 上から見て、条件が相手を選び、その相手に行動が届く最初の行を使う。
  - 1人が持てるルールは `GAMBIT_TUNE.slots` まで。超えた分は読まない。
  - 条件が誰も選ばない行と、選んだ相手に届かない行は飛ばして次の行へ進む。
  - どの行も使えないときは、いちばん近い敵を普通の攻撃で攻撃する。
  - 条件と行動は、条件が選ぶ相手の種類と行動が向く相手の種類が同じときだけ組める。
- 相手の種類は敵・味方・自分。行動が向く相手は `ACTION_TARGET`、条件が選ぶ相手は `CONDITION_TARGET` の表で持つ。
- 同じ選び方で相手が複数いるときは、次の表の順で1体を選ぶ。前列を先に見る選び方は、前列にいなければ後列を見る。

| 条件 | 選ぶ相手 |
| --- | --- |
| いちばん近い敵 `nearestEnemy` | 生きている敵のうち、前列を先に、並びの先頭から1体 |
| HP がいちばん低い敵 `lowestHpEnemy` | 生きている敵のうち HP が最も低い1体。同じ HP なら前列、並びの先頭 |
| 回復役の敵 `healerEnemy` | 回復役の生きている敵。前列を先に、並びの先頭 |
| 飛んでいる敵 `flyingEnemy` | 飛ぶ生きている敵。前列を先に、並びの先頭 |
| 硬い敵 `toughEnemy` | 硬い生きている敵。前列を先に、並びの先頭 |
| 詠唱・溜め中の敵 `castingEnemy` | 詠唱か溜めをしている生きている敵。前列を先に、並びの先頭 |
| この属性に弱い敵 `enemyWeakTo` | 選んだ属性に負ける生きている敵のうち HP が最も低い1体。同じなら前列、並びの先頭 |
| 自分を狙っている敵 `enemyTargetingSelf` | 前回の自分の行動のあとに自分を狙った生きている敵。前列を先に、並びの先頭 |
| 味方を狙っている敵 `enemyTargetingAlly` | 前回の自分の行動のあとに自分以外の生きている味方を狙った敵。前列を先に、並びの先頭 |
| HP が n% 以下の味方 `allyHpBelow` | 最大 HP の n% 以下の生きている味方（自分を含む）のうち、HP の割合が最も低い1人 |
| 前列の味方 `frontAlly` | 前列の生きている味方のうち HP が最も低い1人。同じなら並びの先頭 |
| HP が n% 以下の自分 `selfHpBelow` | 自分の HP が最大の n% 以下のとき、自分 |
| いつでも自分 `alwaysSelf` | いつでも自分 |

| 行動 | 向く相手 | すること |
| --- | --- | --- |
| 攻撃 `attack` | 敵 | 選ばれた敵に1回攻撃する |
| 強打 `heavyBlow` | 敵 | 剣士が気力を `BATTLE_TUNE.heavyBlowSpiritCost` 使い、選ばれた敵に `BATTLE_TUNE.heavyBlowMul` の傷を与える。使ったあと行動ゲージが `BATTLE_TUNE.heavyBlowGaugePenalty` だけ戻る |
| 足払い `trip` | 敵 | 剣士が気力を `TRIP_TUNE.spiritCost` 使い、選ばれた敵の行動ゲージを `TRIP_TUNE.gaugeLoss` だけ減らす。詠唱・溜め中なら終わりを `TRIP_TUNE.castDelaySec` だけ遅らせる |
| 突撃 `assault` | 敵 | 剣士が気力を `ASSAULT_TUNE.spiritCost` 使い、選ばれた敵に1回攻撃する。後列にも届くが飛んでいる敵には届かない。使ったあと行動ゲージが `ASSAULT_TUNE.gaugePenalty` だけ戻る |
| 挑発 `taunt` | 自分 | 剣士が気力を `BATTLE_TUNE.tauntSpiritCost` 使い、`TAUNT_TUNE.sec` の間、敵の普通の攻撃と溜めの狙いを自分に引きつける |
| 狙い撃ち `aimedShot` | 敵 | 弓使いが気力を `BATTLE_TUNE.aimedShotSpiritCost` 使い、選ばれた敵に `BATTLE_TUNE.aimedShotMul` の傷を与える。硬い敵にはさらに `BATTLE_TUNE.aimedShotToughMul` 倍。後列にも届き、前列でも傷が落ちず、使ったあと行動ゲージが `BATTLE_TUNE.aimedShotGaugePenalty` だけ戻る |
| 連射 `doubleShot` | 敵 | 弓使いが気力を `BATTLE_TUNE.doubleShotSpiritCost` 使い、選ばれた敵に `BATTLE_TUNE.doubleShotMul` の攻撃を2回する |
| 牽制射撃 `interruptShot` | 敵 | 弓使いが気力を `INTERRUPT_TUNE.spiritCost` 使い、選ばれた敵を撃つ。詠唱・溜め中なら止め、行動ゲージを空に戻す |
| 足止めの矢 `slowArrow` | 敵 | 弓使いが気力を `SLOW_TUNE.spiritCost` 使い、選ばれた敵に `SLOW_TUNE.shotMul` の傷を与え、`SLOW_TUNE.sec` の間その敵の行動ゲージの溜まりを `SLOW_TUNE.gaugeMul` 倍にする |
| 火・水・風・土・光の攻撃 `fireAttack`・`waterAttack`・`windAttack`・`earthAttack`・`lightAttack` | 敵 | 魔法使いが MP を `BATTLE_TUNE.elementMpCost` 使い、選ばれた敵をその属性で攻撃する |
| 範囲攻撃 `aoe` | 敵 | 魔法使いが MP を `AOE_TUNE.mpCost` 使い、生きている敵すべてに傷を与える。選ばれた敵は撃つかどうかだけを決める |
| 小回復 `mend` | 味方 | 魔法使いが MP を `BATTLE_TUNE.mendMpCost` 使い、選ばれた味方の HP を `BATTLE_TUNE.mendHealRatio` だけ回復する |
| 守る `guard` | 自分 | 次の自分の行動まで、受ける傷を `BATTLE_TUNE.guardTakenMul` 倍にする |
| かばう `coverFront` | 味方 | 次の自分の行動まで、選ばれた味方への攻撃を自分が受ける。剣士だけ |
| 前列へ出る `moveFront` | 自分 | 自分の列を前列にする |
| 後列へ下がる `moveBack` | 自分 | 自分の列を後列にする。前列が空になる下がり方はできない |

- 攻撃は職業の普通の攻撃で、剣士と弓使いは物理、魔法使いは魔法になる。
- 範囲攻撃は、敵を選ぶ条件すべてと組める。条件が敵を1体選んだときに撃ち、その相手を中心にはしない。
- 行動のプールが足りないときは、同じ相手を普通の攻撃で攻撃する。範囲攻撃は普通の攻撃に変わり、出来事に `noMp` の印を付ける。
- 範囲攻撃の傷は、総量 `AOE_TUNE.total` を当たる敵の数で分ける。1体あたりは `AOE_TUNE.minShare` を下回らない。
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
| | 魔法使い | いちばん近い敵 → 範囲攻撃／硬い敵 → 攻撃／いちばん近い敵 → 攻撃 |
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
  - レベルは全試合 `ARENA_TUNE.level` に固定し、勝ち負けは組んだガンビットだけで決める。
  - 前半は新しい部品で解ける相手、後半は部品を組み合わせないと解けない相手にする。
- 組める部品は、見習いリーグの試合の報酬と、リーグの制覇で選んだ部品で増える。手に入れた部品はギルドの書庫に残り、`arenaParts` が返す（9章）。
  - 最初は条件 `nearestEnemy`・`selfHpBelow`、行動 `attack`・`guard`、1人 `ARENA_BASE.slots` 枠。
  - 剣士は最初から `selfHpBelow` と `guard` を組んで、HP が減ったら守るを選べる。
  - 試合の報酬は見習いリーグの試合だけ。2つ目以降の試合の部品は、その前のリーグの制覇の候補になる（8章）。
  - 報酬と候補は相手の選び方か行動。同じ部品は重ねて増やさない。ルールの枠は制覇で必ずもらう。
  - 報酬と候補の各部品は、使い方の例 `example` を1つ持つ。定義は `ARENA_MATCHES` in `src/data/arena.ts`。
  - 剣士と弓使いの動詞は序盤から順に渡す。足止めの矢と牽制射撃は祈祷師が出る前に、挑発は大男が出る前に渡す。
  - 組む欄には手に入れた部品だけを出し、`memberRuleAllowed` が許さない組は保存から読み直しても落とす。
- 試合は `startArenaBattle` で始め、`finishArenaMatch` で勝ち負けと次の試合・報酬・リーグの制覇を決める。
  - 戦闘は `BattleOptions.enemies`（試合の並び）、`BattleOptions.party`（出る仲間）、`BattleOptions.slotLimit`（仲間のうち一番多いルールの枠）を使う。
- 進み具合はギルドの保存に残す（11章）。

### 試合と報酬

| # | 試合 `id` | 前 | 後 | 試合の報酬 |
| --- | --- | --- | --- | --- |
| 1 | `yard` | 兵3 | なし | `flyingEnemy` |
| 2 | `sky` | ゴーレム1 | 鳥2 | `healerEnemy`・`castingEnemy`・`interruptShot`・`slowArrow` |
| 3 | `healers` | ゴーレム1 | 鳥1・祈祷師2 | `aoe`・`trip` |
| 4 | `swarm` | 狼4 | 鳥2 | なし |
| 5 | `horde` | 狼4 | 祈祷師3 | なし |
| 6 | `gale` | ゴーレム1・嵐1 | 鳥1 | なし |
| 7 | `wall` | ゴーレム1・狼3 | なし | なし |
| 8 | `crypt` | 亡霊1・アンデッド1 | 祈祷師1 | なし |
| 9 | `cryptDeep` | 亡霊1・アンデッド1 | 鳥2・祈祷師1 | なし |
| 10 | `stormDeep` | ゴーレム1・嵐1・狼1 | 祈祷師2 | なし |
| 11 | `mixedDeep` | 大男1・狼1 | 鳥2・祈祷師1 | なし |
| 12 | `last` | 亡霊1・ゴーレム1 | 鳥2・祈祷師1 | なし |
| 13 | `wornDown` | 嵐1・ゴーレム1・亡霊1 | 祈祷師1・鳥1 | なし |
| 14 | `wingWall` | 鳥2 | ゴーレム1・祈祷師1 | なし |
| 15 | `flood` | 大男1・狼3 | 祈祷師3 | なし |

## 8. リーグ

- 闘技場の試合はテーマ別のリーグに分かれる。定義は `LEAGUES` in `src/data/leagues.ts`。
  - 各リーグは3〜5試合を持ち、試合は `ARENA_MATCHES` の並びのまま使う。
  - リーグの全試合に勝つと制覇する。制覇したリーグの試合は何度でも戦い直せる。
  - 最初のリーグは最初から開いている。制覇すると次のリーグが開く。開いた・制覇・鍵の判定は `leagueOpen`・`leagueConquered` in `src/logic/arena.ts`。
  - 試合の中の開き方は7章と同じで、勝つと次の試合が開く。
- 2つ目以降のリーグの試合は部品を落とさない。その部品は1つ前のリーグの制覇の候補になる。
  - 見習いリーグの制覇は `horde` の試合の部品、`horde` の制覇は `crypt` の試合の部品、`crypt` の制覇は `deep` の試合の部品を候補にする。
  - 候補はテーブルの並び順で先頭から `REWARD_OFFER_COUNT` 個を出し、`REWARD_PICK_COUNT` 個を選ぶ。選ばなかった部品は次の制覇の候補に残る。
  - 候補が `REWARD_OFFER_COUNT` より少ないときは、全部もらう。
  - 選んだ部品は書庫に入る。選ぶ前の候補は保存に残り、あとで選べる（11章）。
- ルールの枠は候補に混ぜず、制覇で必ずもらう。見習いリーグの制覇で枠3、`horde` の制覇で枠4になる。
- 候補の並びは `CANDIDATE_ORDER` in `src/data/leagues.ts`。次のリーグの試合が使う部品を先に置く。

| リーグ | 試合 `id` | テーマ | 制覇で来る仲間 |
| --- | --- | --- | --- |
| 見習いリーグ `novice` | `yard`・`sky`・`healers` | 兵とゴーレム、最初の癒し手 | 弓使い `archer-2` |
| 群れと強風のリーグ `horde` | `swarm`・`horde`・`gale`・`wall` | 狼の群れ、嵐、岩の壁 | 魔法使い `mage-2` |
| 墓所と嵐のリーグ `crypt` | `crypt`・`cryptDeep`・`stormDeep` | 亡霊とアンデッド、嵐の深部 | 剣士 `swordsman-3` |
| 深部のリーグ `deep` | `mixedDeep`・`last`・`wornDown`・`wingWall`・`flood` | 最深部の試合、最後は群れの氾濫 | なし |

| 制覇するリーグ | 候補（前の試合の部品） | 必ずもらう物 |
| --- | --- | --- |
| 見習いリーグ `novice` | `enemyWeakTo`・`fireAttack`・`alwaysSelf`・`lightAttack`・`heavyBlow`・`toughEnemy`・`taunt` | ルールの枠 3 |
| 群れと強風のリーグ `horde` | `allyHpBelow`・`coverFront`・`assault` | ルールの枠 4 |
| 墓所と嵐のリーグ `crypt` | `lowestHpEnemy`・`doubleShot`・`frontAlly`・`mend`・`aimedShot`・`windAttack`・`waterAttack`・`earthAttack`・`enemyTargetingSelf`・`enemyTargetingAlly` | なし |
| 深部のリーグ `deep` | 前の制覇で選ばなかった部品だけ | なし |

試合の敵・並びは7章の表のまま。

## 9. 書庫

- 手に入れた部品（相手の選び方・行動・ルールの枠）は、ギルドの書庫に残り、リーグをまたいでも消えない。定義は `arenaParts` in `src/logic/arena.ts`。
  - 書庫は見習いリーグの試合の報酬と、制覇で選んだ部品を足す。選ばなかった部品は次の制覇の候補に残る。
  - 同じ部品は重ねて増やさない。
  - 組めるのは書庫にある部品だけ。`memberRuleAllowed` が許さない組は保存から読み直しても落とす。
- 新しく手に入れた条件と行動は NEW を付ける。一度その条件か行動を組むと消える。判定は `arenaFresh`・`markArenaUsed` in `src/logic/arena.ts`。
- 古い保存の部品名は読み替えて残す。読み替えられない部品は捨てる。読み替えは `LEGACY_SKILL_KEYS` in `src/ui/arenaSave.ts`。

## 10. 仲間と気質

- ギルドの仲間は `ROSTER` in `src/data/roster.ts`。名前は i18n、職業・初期の列・気質を持つ。
  - 最初は剣士2人・弓使い1人・魔法使い1人の4人。
  - リーグの制覇で3人来る。職業と気質がばらけるように置く。
  - 前列・後列は職業の初期の列のまま。
  - 出るのは `PARTY_MAX` 人まで。誰を出すかは組む前の選択になる。
- 気質は `TEMPERAMENTS` in `src/data/roster.ts`。使える部品と使えない部品を表で持つ。
  - 慎重は守りの行動と、HP・詠唱を見る相手の選び方を使える。攻めの一部を使えない。
  - 勇敢は攻めの技を使える。守りの一部を使えない。
  - ルールの枠は「書庫の枠 + 気質の差」で決める。`memberSlots`。
- 気質で使えない部品は、その仲間の組む欄に出さない。保存に残っていても落とす。`normalizeMemberRules` in `src/logic/arena.ts`。
- ルールは仲間ごとに持つ。誰かを出し直しても、その人の組んだルールは残る。

| 気質 | 枠の差 | 使えない行動 |
| --- | --- | --- |
| 慎重 `cautious` | +1 | 突撃 `assault`・強打 `heavyBlow` |
| 勇敢 `brave` | 0 | かばう `coverFront`・後列へ下がる `moveBack` |

| 仲間 `id` | 名前 | 職業 | 列 | 気質 | 来る時 |
| --- | --- | --- | --- | --- | --- |
| `swordsman-1` | ラン | 剣士 | 前列 | 勇敢 | 最初から |
| `swordsman-2` | コウ | 剣士 | 前列 | 慎重 | 最初から |
| `archer-1` | ユナ | 弓使い | 後列 | 勇敢 | 最初から |
| `mage-1` | ミオ | 魔法使い | 後列 | 慎重 | 最初から |
| `archer-2` | ユイ | 弓使い | 後列 | 慎重 | 見習いリーグの制覇 |
| `mage-2` | セラ | 魔法使い | 後列 | 勇敢 | 群れと強風のリーグの制覇 |
| `swordsman-3` | ガイ | 剣士 | 前列 | 勇敢 | 墓所と嵐のリーグの制覇 |

## 11. ギルドの画面

- 開いたときの最初の画面はギルド。定義は `src/ui/page.ts`、保存は `src/ui/arenaSave.ts`。
  - リーグの一覧を並べ、開いた・制覇・鍵を出す。選ぶとそのリーグの試合の一覧（7章の闘技場の画面）へ移る。
  - 仲間の一覧に名前・職業・気質・使える枠の数を出し、出る仲間を選ぶ。
  - 書庫に手に入れた部品の一覧と説明を出し、新しく手に入れた物に NEW を付ける。
- リーグの試合の一覧は、そのリーグの試合だけを番号つきで並べる。勝った試合に印、まだの試合に鍵を出す。選んだ試合の敵と報酬は7章のとおり。
- リーグを制覇したときは、来た仲間と3つの候補を結果の上に同じ枠で出す。2つ選んで受け取る（7章の報酬の枠と同じ形）。
  - 選ぶ前に閉じたときは、ギルドの画面に「未受け取りの報酬」として残し、あとで選べる。
  - 候補が3つより少ないときは、受け取った部品を結果に並べる。
- 組む欄のルールは仲間ごとに保存し、出す仲間を入れ替えても残る。
- 「1戦だけ試す」と森の潜行は、確かめの道具としてギルドから開ける（12章）。
- 保存は `ARENA_SAVE_KEY`。書庫・制覇したリーグ・仲間・出る仲間・仲間ごとのルール・制覇の選択を持つ。「最初からやり直す」で最初の状態に戻す。
  - 前の版の保存は、勝った試合から制覇したリーグと書庫を作り直す。仲間は制覇したリーグの表から作る。制覇済みのリーグに未受け取りの報酬は無い扱いにする。
  - 前の版のルールは、同じ職業の最初の仲間に読み替える。読めない行は落として、その人の初期の組に戻す。

## 12. 潜行（ダンジョンと連戦）

- ダンジョンは階が並んだもので、1つの階に遭遇が1つある。定義は `DUNGEONS` in `src/data/dungeons.ts`、潜行の仕組みは `src/logic/dive.ts`。
  - 最初のダンジョンは森 `forest` で、5階。
  - 階が深いほど、遭遇の並びは手強くなる。森は空・強風・強風・護衛・大男の順。
  - 最後の階のあとは引き返す条件を見ない。HP が残っていれば、最後の階を抜いた時点で踏破になる。
- HP・MP・気力は階を進んでも戻らない。階の間で `DIVE_TUNE.restHp`・`DIVE_TUNE.restMp`・`DIVE_TUNE.restSpirit` の割合だけ戻る。
  - 倒れた味方は、その潜行の間は倒れたまま。蘇生は無い。
  - 各階の戦闘は、前の階の HP・MP・気力・生死を `BattleOptions.start` で受け取る。
- 潜行の終わりは次の3つ。`DiveEnd` で表す。

| 終わり | 成り立つとき |
| --- | --- |
| 帰還 `return` | 引き返す条件が階の間で当たった、または階の戦闘が時間切れで終わった |
| 踏破 `clear` | 最後の階を抜けた |
| 全滅 `wipe` | 味方が全員倒れた |

- 帰還か踏破なら、抜けた階の数（深さ）に応じた経験値とお金を持ち帰る。全滅なら持ち帰らない。
  - 経験値は `DIVE_TUNE.expPerFloor` × 深さ、お金は `DIVE_TUNE.moneyPerFloor` × 深さ。
  - 経験値とお金は数字として出すだけで、育成には使わない。
- 階の戦闘の種は、潜行の種と階の番号から `floorSeed` で決める。同じ種と設定なら同じ潜行になる。
- 画面は `createDive` で潜行を作り、`startDiveBattle` で階の戦闘を始め、`finishFloor` で次の階へ進む。`runDive` は最後まで回して `DiveResult` を返す。

### 引き返す条件

- パーティに1つ「引き返す条件」の枠がある。キャラのガンビットの枠とは別にする。
- 階を抜けて次の階へ入る前に評価し、当たったら帰還する。戦闘の途中では評価しない。
- 条件は `RetreatCondition`・`retreatHolds` in `src/logic/retreat.ts`。キャラのガンビットと同じく、条件を表に足せる。

| 条件 | 成り立つとき |
| --- | --- |
| 何も無い `never` | 常に成り立たない。行けるところまで行く |
| n 階に着いた `reachedFloor` | 次に入る階が n 以上 |
| 味方の誰かが倒れた `allyFell` | 倒れている味方が1人以上いる |
| 味方の合計 HP が n% 以下 `allyHpBelow` | 倒れた味方を 0 とした合計が、合計の最大 HP の n% 以下 |
| 魔法使いの MP が n% 以下 `mageMpBelow` | 魔法使いの合計 MP が、合計の最大 MP の n% 以下（倒れていれば 0） |

## 13. 比べる道具

- 表を作るテスト（`test/integration/compare.test.ts`・`arena.test.ts`・`leagueRewards.test.ts`）は、何千回も戦闘を回して数分かかるので、`GL_TABLES=1` を付けたときだけ流す。CI では流さない。表は `.tasks/guild-compare.table.md`・`.tasks/guild-arena.table.md`・`.tasks/guild-league.table.md` に書く。
- `src/dev/compare.ts` が、遭遇ごとに同じ種を何百回か回し、勝率と平均の残り HP を出す。
  - 組は `LOGIC_IDS` の9つ。すべての組をレベル1で回す。
  - 遭遇ごとに一番勝率が高い組を選び、その組と `naive` をレベル1〜5でも回す。勝率が並んだときは、平均の残り HP が多い組を強い組とする。
  - 結果は、組 × 遭遇の表と、レベルの効きの表にする。傷の振れ幅だけを変えた表も同じ道具で回す。
  - レベルの効きの表には、隣り合うレベルの勝率の一番大きい跳びも出す。
  - 値を1つずつ変えた表も出す。変えるのは傷の振れ幅・1レベルの伸び・HP・攻撃で、何も考えない組の曲線と跳びを並べる。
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
- 同じ道具が、闘技場の表も出す。各試合を `ARENA_SEEDS` の種で、その時点の部品で組める一番強い組・何も考えない組・範囲攻撃を撃ち続ける組で回す。
  - 一番強い組は、いくつかの答えの並びから始めて1枠ずつ差し替え、勝率が上がる組を探す。探索は表と別の種で行い、最後は表の種で選ぶ。
  - 範囲攻撃を撃ち続ける組は、魔法使いの1行目を「いちばん近い敵 → 範囲攻撃」にした組。
  - 表は、試合ごとの敵の並び・報酬・3つの組の勝率を並べ、一番強い組の中身も下に出す。
  - 狙いは、一番強い組がどの試合も `ARENA_TARGET_WIN` 以上、何も考えない組が `ARENA_EASY_MATCHES` より後は `ARENA_NAIVE_MAX` 未満。
  - 偏りの確かめとして、一番強い組から職業ごとに普通の攻撃以外の行動を普通の攻撃に置き換え、試合ごとの勝率の下がり方を出す。3職業の平均を比べ、一番大きいものが一番小さいものの `ARENA_BIAS_RATIO` 倍以下であることを狙う。
  - 一番強い組で、剣士と弓使いの行動のうち普通の攻撃以外が占める割合を試合ごとに出し、`ARENA_SKILL_SHARE`% 以上の試合が半分以上あることを狙う。
- リーグの報酬の表も出す。各リーグの制覇で3つから2つを選ぶ全組み合わせを試し、各試合の一番強い組の勝率を出す。
  - 試合は最初の4人で回す。後から来る仲間は出る人の選択肢を増やすだけなので、この4人で勝てれば詰まらない。
  - 一番強い組は、いくつかの答えの並びから短い種で1つ選び、1枠ずつ差し替えてから表の種で選ぶ。それで `LEAGUE_REWARD_MIN_WIN` に届かないセルだけ、`ARENA_TRIAL_SEEDS` を使う完全な探索で回し直す。
  - 狙いは、どの組み合わせでも各試合の一番強い組が `LEAGUE_REWARD_MIN_WIN`% 以上。届かないセルは表と結果に残す。
  - 組み合わせが `LEAGUE_REWARD_MAX_COMBOS` を超えるときは、先頭から50通りまでにしてよい。

比べる道具の闘技場とリーグの報酬の値は `src/dev/compare.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `ARENA_SEEDS` | 300 | 回; 各試合を回す種の数 |
| `ARENA_TRIAL_SEEDS` | 50 | 回; 一番強い組を探すときに使う種の数 |
| `ARENA_TARGET_WIN` | 70 | %; 一番強い組の狙う勝率 |
| `ARENA_NAIVE_MAX` | 30 | %; 何も考えない組の上限 |
| `ARENA_EASY_MATCHES` | 2 | 試合; 何も考えない組が勝ってよい試合の数 |
| `ARENA_SKILL_SHARE` | 30 | %; 剣士と弓使いの技が当たる割合の狙い |
| `ARENA_BIAS_RATIO` | 2 | 倍; 職業を抜いたときの勝率の下がり方の、一番大きいものと一番小さいものの比の上限 |
| `LEAGUE_REWARD_SEEDS` | 200 | 回; リーグの報酬の表で各セルを回す種の数 |
| `LEAGUE_REWARD_MIN_WIN` | 50 | %; どの選び方でも各試合で狙う一番強い組の勝率 |
| `LEAGUE_REWARD_MAX_COMBOS` | 1000 | 通り; 表に出す組み合わせの上限 |
| `LEAGUE_REWARD_TRIAL_SEEDS` | 40 | 回; 一番強い組の出発点を選ぶ種の数 |
| `LEAGUE_REWARD_POLISH_SEEDS` | 12 | 回; 出発点を1枠ずつ差し替えるときの種の数 |
| `LEAGUE_REWARD_POLISH_OFFSET` | 5000 | 番; 差し替えで使う種の先頭 |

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
| `BATTLE_TUNE.guardTakenMul` | 0.4 | 守っている間に受ける傷の倍率 |
| `BATTLE_TUNE.healerHpRatio` | 0.5 | 回復役が回復を始める、相手の残り HP の割合 |
| `BATTLE_TUNE.healRatio` | 0.18 | 回復役が与える、相手の最大 HP に対する割合 |
| `BATTLE_TUNE.flyingAirSec` | 3 | s; 飛ぶ敵が空中にいる時間 |
| `BATTLE_TUNE.flyingLandSec` | 0.8 | s; 飛ぶ敵が降りている時間 |
| `BATTLE_TUNE.damageVarianceMin` | 0.85 | 傷の振れの下限 |
| `BATTLE_TUNE.damageVarianceMax` | 1.15 | 傷の振れの上限 |
| `BATTLE_TUNE.tauntSpiritCost` | 7 | 挑発の気力 |
| `BATTLE_TUNE.heavyBlowSpiritCost` | 7 | 強打の気力 |
| `BATTLE_TUNE.heavyBlowMul` | 2.2 | 強打の、普通の攻撃に対する倍率 |
| `BATTLE_TUNE.heavyBlowGaugePenalty` | 6 | 強打のあと、行動ゲージが戻る量 |
| `BATTLE_TUNE.aimedShotSpiritCost` | 6 | 狙い撃ちの気力 |
| `BATTLE_TUNE.aimedShotMul` | 1.5 | 狙い撃ちの、普通の攻撃に対する倍率 |
| `BATTLE_TUNE.aimedShotToughMul` | 1.5 | 狙い撃ちの、硬い敵に足す倍率 |
| `BATTLE_TUNE.aimedShotGaugePenalty` | 6 | 狙い撃ちのあと、行動ゲージが戻る量 |
| `BATTLE_TUNE.doubleShotSpiritCost` | 5 | 連射の気力 |
| `BATTLE_TUNE.doubleShotMul` | 0.65 | 連射の、1回あたりの倍率 |
| `BATTLE_TUNE.elementMpCost` | 8 | 属性の攻撃の MP |
| `BATTLE_TUNE.mendMpCost` | 6 | 小回復の MP |
| `BATTLE_TUNE.mendHealRatio` | 0.16 | 小回復が与える、相手の最大 HP に対する割合 |
| `BATTLE_TUNE.castSec` | 1.6 | s; 詠唱の長さ |
| `BATTLE_TUNE.chargeSec` | 1.4 | s; 溜めの長さ |
| `BATTLE_TUNE.bruteHeavyMul` | 1.7 | 大男の溜めた一撃の、普通の攻撃に対する倍率 |
| `BATTLE_TUNE.stormAreaMul` | 0.55 | 嵐の範囲攻撃が、味方1人に与える傷の倍率 |
| `GAMBIT_TUNE.slots` | 3 | 1人が持てるルールの数 |
| `GAMBIT_TUNE.lowSelfHpPct` | 30 | %; 自分の HP が低いと見る割合 |
| `GAMBIT_TUNE.lowAllyHpPct` | 30 | %; 味方の HP が低いと見る割合 |

範囲攻撃の値は `AOE_TUNE` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `AOE_TUNE.total` | 2.1 | 倍; 範囲攻撃の傷の総量（普通の攻撃に対する倍率） |
| `AOE_TUNE.minShare` | 0.3 | 倍; 範囲攻撃で敵1体が受ける傷の下限 |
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
| `CRIT_TUNE.mul` | 2 | 会心の傷の倍率 |

行の距離は `ROW_REACH` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `ROW_REACH.frontFront` | 1 | 前列から相手の前列までの距離 |
| `ROW_REACH.frontBack` | 2 | 前列から相手の後列までの距離 |
| `ROW_REACH.backFront` | 2 | 後列から相手の前列までの距離 |
| `ROW_REACH.backBack` | 3 | 後列から相手の後列までの距離 |

職業の普通の攻撃の届く距離と、前列にいるときの傷の倍率は `CLASS_TUNE` in `src/data/tune.ts`。すべて仮。

| 職業 | `reach` | `frontPenalty` |
| --- | --- | --- |
| 剣士 `swordsman` | 1 | 1 |
| 弓使い `archer` | 3 | 0.7 |
| 魔法使い `mage` | 3 | 1 |

レベルの伸びは `CLASS_TUNE` in `src/data/tune.ts`。1レベルあたりに足す値。すべて仮。

| 職業 | HP | 攻撃 | 防御 | 速さ | MP | 気力 |
| --- | --- | --- | --- | --- | --- | --- |
| 剣士 `swordsman` | 11 | 2 | 0.6 | 0.05 | 0 | 2 |
| 弓使い `archer` | 8 | 1.9 | 0.4 | 0.05 | 0 | 1.5 |
| 魔法使い `mage` | 7 | 2.4 | 0.3 | 0.05 | 2 | 0 |

潜行の値は `DIVE_TUNE` in `src/data/dive.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `DIVE_TUNE.restHp` | 0.15 | 階の間で、生きている味方が最大 HP に対して取り戻す割合 |
| `DIVE_TUNE.restMp` | 0.2 | 階の間で、生きている味方が最大 MP に対して取り戻す割合 |
| `DIVE_TUNE.restSpirit` | 0.2 | 階の間で、生きている味方が最大の気力に対して取り戻す割合 |
| `DIVE_TUNE.expPerFloor` | 10 | 抜けた1階あたりの経験値 |
| `DIVE_TUNE.moneyPerFloor` | 6 | 抜けた1階あたりのお金 |
| `DIVE_TUNE.defaultRetreatFloor` | 5 | 引き返す条件の「n 階に着いた」が最初に選ぶ階 |
| `DIVE_TUNE.defaultRetreatHpPct` | 50 | %; 引き返す条件の「味方の合計 HP」が最初に選ぶ割合 |
| `DIVE_TUNE.defaultRetreatMpPct` | 30 | %; 引き返す条件の「魔法使いの MP」が最初に選ぶ割合 |

森の階の並びは `DUNGEONS.forest.floors` in `src/data/dungeons.ts`。1階から順に、空・強風・強風・護衛・大男。

闘技場の値は `ARENA_TUNE` と `ARENA_BASE` in `src/data/arena.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `ARENA_TUNE.level` | 3 | レベル; 闘技場の全試合のレベル |
| `ARENA_BASE.slots` | 2 | 枠; 1人が最初に持てるルールの数 |
| `REWARD_OFFER_COUNT` | 3 | 個; 制覇で出す候補の数 |
| `REWARD_PICK_COUNT` | 2 | 個; 制覇で選ぶ部品の数 |
| `PARTY_MAX` | 4 | 人; 一度に出る仲間の数 |
| `TEMPERAMENTS.cautious.bonusSlots` | 1 | 枠; 慎重の仲間が書庫の枠に足す数 |
| `TEMPERAMENTS.brave.bonusSlots` | 0 | 枠; 勇敢の仲間が書庫の枠に足す数 |

## 15. 画面（試作）

- ページは `games/guild-of-lanterns/index.html` と `src/main.ts`。開発サーバーでは `http://localhost:8765/games/guild-of-lanterns/` で開く。トップページの一覧にはまだ出さない。
- 組む画面は、ギルドから開く。リーグでは試合の一覧と相手の編成を出し、確かめの道具では遭遇・レベル・パーティ・引き返す条件を置く。定義は `src/ui/page.ts`、保存は `src/ui/save.ts` と `src/ui/arenaSave.ts`。
  - ギルドは11章。確かめの道具は「1戦だけ試す」`single` と森 `forest`。遭遇は「1戦だけ試す」のときだけ `ENCOUNTERS` の8つから選ぶ。敵は名前と数、属性、性質（`traits`）を並べる。
  - パーティは、リーグでは出る仲間、それ以外は `PARTY` の4人を職業と前列・後列つきで出す。
  - レベルは1〜5から1つ選び、パーティ全体に掛ける。リーグでは `ARENA_TUNE.level` に固定するので出さない。
  - 1人につき、リーグでは `memberSlots` の枠、それ以外は `GAMBIT_TUNE.slots` 行の条件と行動を上から番号つきで並べる。行は上から評価される。
  - 条件のプルダウンは、選んだ文が途中で切れない幅にする。
  - HP の割合の条件は `VIEW_TUNE.hpPctSteps` の段階から選ぶ。属性の条件は火・水・風・土・光から選ぶ。
  - 条件のプルダウンには、その職業が使える行動が1つ以上ある相手の選び方だけを出す。
  - 行動は職業ごとに使えないものを出さない。リーグでは、そのうえで書庫の行動と気質の許す行動だけを出す。
  - 行動のプルダウンには、選んでいる条件が選ぶ相手と同じ種類に向く行動だけを出す。条件を変えて合わなくなった行動は、その条件で使える最初の行動に置き換える。
  - 条件がいちばん近い敵を選び（`nearestEnemy`）、行動がいつでも実行できる（プールを使わない）行より下は、薄く出して「上の n 行目で必ず止まるため、ここには来ません」と添える。同じ条件と行動の行が上にある行も薄く出し、その行を指す。判定は `deadRules` in `src/logic/gambit.ts`（票2442）。
  - 1戦を見たあと（「すぐ結果」も含む）、各行の横にその戦闘で当たった回数を出す。0 回の行は色を変え、組み替えると消す。「100回」では行ごとの平均を出す。
  - 当たった回数の横に、技を撃ったが対象がいなかった回数を「空振り n」と出す。
  - 各行の下に、選んでいる条件と行動を「〈相手〉に〈行動〉」の形で小さく出し、続けてそれぞれの説明を出す。説明は1行で省略し、押すと全文を出す。
  - プルダウンを開いたときの選択肢にも、同じ説明を `title` で出す。
  - 説明の文に入る秒数・コスト・倍率は、`describeCondition` と `describeAction` in `src/ui/describe.ts` が表の値から作る。
  - 属性の技は、行動を選ぶと属性の色が付く。
  - 組む欄の上に、相性の早見表を常に出す。`ELEMENT_BEATS` をたどった4属性の輪と光→闇の組を、属性の色の印と矢印で描く。矢印の先が強い相手。
  - 相手の一覧と戦場の敵のカードには、属性の印に加えて、その敵に強い属性を「弱点」、その敵が効きにくくする属性を「効きにくい」として出す。属性の無い敵には出さない。
  - 属性の攻撃には、今の相手（リーグは選んだ試合、1戦は選んだ遭遇）への効き目の印を付ける。弱点の敵がいれば◎、効きにくい敵だけなら△、どちらでもなければ印を付けない。印は行動のプルダウンの選択肢と、選んでいる行動のプルダウンの横に出す。
  - 用意した組は `GAMBITS` の9つを読み込める。短い組は、最後に「いちばん近い敵 → 攻撃」を足して枠を埋める。リーグでは出さない。
  - 引き返す条件は、パーティの下に1行だけ置く。条件は `RETREAT_KINDS` から選び、階は `1`〜森の階数、割合は `VIEW_TUNE.hpPctSteps` から選ぶ。
  - 遊び方・遭遇・レベル・4人分のルール・引き返す条件は `core/store.ts` に保存し、開き直しても残す。保存のキーは `src/ui/save.ts` の `SAVE_KEY`。ギルドの保存は11章。
- リーグの試合の一覧は、番号と試合名を並べ、勝った試合に印、まだの試合に鍵を出す。選んだ試合の敵を前列と後列に分け、名前・数・属性・性質つきで並べ、その試合の報酬は名前だけを1行で出す。
- 初めて勝った試合では、結果の上に手に入れた部品の枠を出す。部品ごとに種類・名前・`describeCondition` と `describeAction` の説明・使い方の例・「組む」を並べる。
  - 使い方の例は、その時点で持っている部品だけで作った1つの組で、職業と「〈相手〉に〈行動〉」の形で出す。
  - 「組む」は、例の職業のいちばん上の空いた行（無ければいちばん下の行）に例の組を入れる。
  - 枠は閉じるボタンか組む欄を触ると閉じる。2回目以降の勝利では出さず、「受け取り済み」だけを出す。
- 新しく手に入れた条件と行動には、組む欄の選択肢に「NEW」を付ける。一度その条件か行動を組むと消える。
- 戦闘は `createBattle` で作り、`stepBattle` を固定の刻みで呼んで進める。戦場は `src/ui/field.ts` の `BattleField` が描く。
  - 味方を左、敵を右に置く。それぞれ前列を中央寄り、後列を外側に並べ、1280×800 で組む欄と戦場の両方が見えるようにする。
  - 画面は4人分のルールを `BattleOptions.partyGambits` で渡す。比べる道具は職業ごとの `GAMBITS` を渡す。
  - 「戦う」は新しい種で1回回す。「もう一度」は直前の種で同じ設定を回す。種は画面に出す。森を選んでいるときは「潜る」と「100回潜る」になり、リーグでは「この試合を戦う」になる。
  - 潜るは、`createDive` で潜行を作り、階ごとに `startDiveBattle` の戦闘を同じ戦場で再生する。階を抜けたら `finishFloor` で次へ進む。
  - 階の間は `VIEW_TUNE.betweenSec` だけ止め、「n 階を抜けた。HP の残り」と、引き返す条件を評価した結果を出す。条件が当たったら、組む欄の引き返す条件の行を光らせる。
  - 各キャラは職業や種類の記号を入れた形、名前、HP バー、行動ゲージで出す。飛ぶ敵は浮かせ、倒れたキャラは暗くして横にする。
  - MP を持つキャラには MP バーを、HP と行動ゲージとは別の色で出す。MP を持たない職業には出さない。
  - MP が足りなくて範囲攻撃の代わりに近い敵を攻撃したときは、そのキャラのカードに短く「MP 不足」と出す。
  - 敵のカードには属性の印と、飛ぶ・回復役・硬い・群れの小さな印を出す。
  - 状態が続いている間は、カードの上に小さな印を出す。挑発中は「挑発」、守る中は「守」、かばう中は「かばう」、足止め中は「遅」で、足止め中は行動ゲージの色も変える。
  - 挑発中は、生きている敵のカードから剣士へ薄い線を引く。
  - 詠唱・溜め中の敵のカードには、残り時間のバーを出す。バーには狙っている相手の名前を添え、その相手への線も出す。
  - 弓使いのカードには、その戦闘で詠唱を止めた回数を出す。
  - 行動のたびに、撃った側から狙った側へ線か弾を出す。近接は踏み込み、弓は線、魔法は光る弾、範囲は全員へ、回復と小回復は緑の線にする。属性の技の弾は属性の色にする。
  - 傷と回復の数字は狙われた側の上に浮かべる。`strong` は大きく明るく、`weak` は小さく灰色、`blocked` は「届かない」にする。会心は傷の数字をさらに大きく白く縁取り、「会心」を付ける。会心の見た目は効き具合とは別にし、`strong` と重なっても会心と分かるようにする。
  - 技が効いた瞬間に、短い言葉を傷の数字と同じように浮かべる。牽制射撃で詠唱を止めたときは「中断！」、足払いで行動を遅らせたときは「遅延」、挑発で溜めの狙いが移ったときは「狙いが移った」を出す。
  - `strong` の傷の数字には、属性の色と「弱点」を添える。`weak` の傷には「いまひとつ」を添える。ログの行にも、弱点といまひとつを書く。
  - 戦場のキャラをクリックすると、そのキャラが今届く相手を薄く示す。もう一度クリックすると消す。
  - 押し出されたキャラは `VIEW_TUNE.pushSec` かけて前へ動き、上に `VIEW_TUNE.pushMarkSec` だけ短い印を出す。
  - 当たったルールの行を組む欄で一瞬光らせ、当たらなかったときはキャラの名前を光らせる。戦場のキャラの横にはルールの番号を出す。
  - 誰かが倒れたフレームだけ、再生を `VIEW_TUNE.downSlowSec` だけ長く止める。
  - 速さは `VIEW_TUNE.speeds` の倍率と「すぐ結果」から選ぶ。1倍は `BATTLE_TUNE.dt` ごとに1刻み。
  - 1戦の終わりには、勝ち・負け・引き分け、時間、味方と敵の残り HP を出す。
  - リーグの1試合の終わりには、勝ち負けと、勝ったときに増えた部品を短く出す。負けたときは、どの味方がどう崩れたかをログで振り返れる。
  - リーグを制覇した試合では、結果の上に来た仲間を短く出す。
  - 潜行の終わりには、帰還・踏破・全滅、着いた深さ、持ち帰った経験値とお金、階ごとの残り HP の棒を出す。
- 文字のログは戦場の下に小さく置く。行動のたびに、誰が誰に何をしたかと、当たったルールの番号を出す。牽制射撃で止めた詠唱、足払いで遅らせた行動、挑発で移った狙いも書く。
- 「100回」は同じ設定で種を変えて `VIEW_TUNE.batchRuns` 回回し、勝率と平均の残り HP を出す。描画しない。
- 「100回潜る」は森を `VIEW_TUNE.batchRuns` 回潜り、帰還・踏破・全滅の割合、着いた深さの平均と分布、持ち帰った物の平均を出す。描画しない。
- ページの e2e は `games/guild-of-lanterns/test/e2e/page.test.ts`。ギルドが開くこと、出る仲間を選べること、見習いリーグを制覇して3つの候補から2つ選べること、1戦の再生と届く相手の表示、相性の早見表、属性の弾、詠唱のバー、`elements` 組の条件と行動、森の階の一覧・引き返す条件の行・潜行の結果・100回潜る、魔法使いのカードに MP バーが出ることを見る。

### 画面の値

`VIEW_TUNE` in `src/data/view.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `VIEW_TUNE.speeds` | 1・2・4 | 倍; 再生の速さ |
| `VIEW_TUNE.batchRuns` | 100 | 回; 「100回」で回す数 |
| `VIEW_TUNE.hpPctSteps` | 25・30・50・75 | %; HP と MP（気力）の条件で選べる段階 |
| `VIEW_TUNE.attackSec` | 0.22 | s; 撃つ線か弾の長さ |
| `VIEW_TUNE.floatSec` | 0.7 | s; 傷と回復の数字が浮かんで消えるまで |
| `VIEW_TUNE.downSlowSec` | 0.45 | s; 誰かが倒れたフレームに足す待ち |
| `VIEW_TUNE.ruleFlashSec` | 0.9 | s; 当たったルールの行が光っている時間 |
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

属性の色は `ELEMENT_VIEW.colors` in `src/data/view.ts`。すべて仮。

| 名前 | 値 | 意味 |
| --- | --- | --- |
| `ELEMENT_VIEW.colors.fire` | `#ff8a5a` | 火の印・弾・技の名前・早見表の色 |
| `ELEMENT_VIEW.colors.water` | `#5ab0ff` | 水の色 |
| `ELEMENT_VIEW.colors.wind` | `#7ee0a8` | 風の色 |
| `ELEMENT_VIEW.colors.earth` | `#d8b36a` | 土の色 |
| `ELEMENT_VIEW.colors.light` | `#ffe27a` | 光の色 |
| `ELEMENT_VIEW.colors.dark` | `#b58cff` | 闇の色 |
