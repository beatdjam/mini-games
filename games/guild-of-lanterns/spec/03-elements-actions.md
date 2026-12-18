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
