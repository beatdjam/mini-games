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
| 自分を狙っている敵 `enemyTargetingSelf` | 前回の自分の行動のあとに自分を狙った生きている敵。それより前の狙いは数えない。前列を先に、席の番号が小さい順 |
| 味方を狙っている敵 `enemyTargetingAlly` | 前回の自分の行動のあとに自分以外の生きている味方を狙った敵。それより前の狙いは数えない。前列を先に、席の番号が小さい順 |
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
