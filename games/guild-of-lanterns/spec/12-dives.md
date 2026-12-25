## 12. 潜行（ダンジョンと連戦）

- ダンジョンは階が並んだもので、1つの階に遭遇が1つある。定義は `DUNGEONS` in `src/data/dungeons.ts`、潜行の仕組みは `src/logic/dive.ts` と `src/logic/guildDive.ts`。
  - ダンジョンは3つ。森 `forest` は5階で見習いリーグの制覇、洞窟の湖 `cave` は6階で群れと強風のリーグの制覇、地下墓地 `catacomb` は7階で墓所と嵐のリーグの制覇で開く（8章）。
  - 階が深いほど、遭遇の並びは手強くなる。森は空・強風・強風・護衛・主の間、洞窟の湖は空・空・強風・待ち伏せ・墓所・混成、地下墓地は空・強風・空・強風・空・空・墓所の順。
  - 階の敵のレベルは `DUNGEONS.<id>.floorLevels` で階ごとに決め、入口は `level` より2低く、最後の階は1高い。階の戦闘はそのレベルで戦い、仲間はそれぞれ自分のレベルで戦う（10章）。
  - 最後の階のあとは引き返す条件を見ない。HP が残っていれば、最後の階を抜いた時点で踏破になる。
- ギルドの潜行は、ギルドの仲間で組む。組は `GuildDive` in `src/logic/dive.ts`、始め方と終わり方は `createGuildDive`・`startGuildDiveBattle`・`finishGuildDiveFloor` in `src/logic/guildDive.ts`。
  - ギルドは `GuildProgress.dives` に複数の潜行を持てる。
  - 席と作戦は闘技場の組み方と同じ。仲間ごとのルールを読み、闘技場の組にいる仲間もそれ以外の仲間も選べる。潜る組は出発の画面で別に選び、闘技場の組は変えない。
  - 潜行は始めたときの席と作戦を `GuildDive` に持つ。潜っている間はその席と作戦で戦い、離れてから仲間のルールや最後の行の行動を変えても、その潜行の階は変わらない（票2567）。
  - 潜っている仲間は、帰るまで闘技場の試合に出さない。`deployedMembers` in `src/logic/arena.ts`。
    - 闘技場の組（`GuildProgress.arenaParty`）と席は潜っても変えない。潜行中の仲間は席に残り、試合では除く。
- ギルドは組の一覧から、複数の組をまとめてダンジョンへ出せる。まとめて出撃は組の数だけ `createGuildDive` を呼び、各組は独立して階を進む。定義は `launchGuildDives` in `src/logic/guildDive.ts`。
  - 1組だけでも出せ、組ごとに行き先のダンジョン・潜る仲間・席・引き返す条件を持つ。
  - 組の数の上限は `partyGroupCap` in `src/logic/guild/diveParty.ts`。`PARTY_GROUP_TUNE.base` 組から始まり、作戦室の段階ごとに増える（10章）。
  - 上限で「組を足す」を押せないときは、理由に「組は n組まで（作戦室で増やせる）」を出す。
  - 同じ仲間は2組に入らない。出すときに選んだ仲間がほかの組にいればその組から外し、出せない仲間は抜く。
  - 引き返し・全滅・救助は今の決まりのまま。全滅した組の遭難した階を別の組が抜けると、その組の仲間を連れ帰る。ほかの組が潜っている間は、連盟の救援は来ない。
- ギルドは組の一覧に前回の組を覚える（票2586）。保存の形は `DiveParty` in `src/logic/dive.ts` の一覧 `GuildProgress.diveParties` で、組ごとに id・行き先のダンジョン・潜る仲間・席・引き返す条件を持つ。闘技場の組も同じ形で `GuildProgress.arenaParty` に持つ。定義は `divePartyFor`・`setDiveParty`・`rememberDiveParty`・`diveDeparture` in `src/logic/guild/diveParty.ts`。
  - 組む画面で仲間・席・引き返す条件・行き先を変えると、その場でその組と保存を書き換える。潜らずに戻っても残る。定義は `syncDivePartyDraft`・`saveCurrentDivePartyDraft`。
  - 潜行が始まるときと終わるときにも、その潜行の仲間・席・引き返す条件を、出た組に覚える。
  - 次にそのダンジョンの出発を開くと、覚えている組と引き返す条件を出す。
  - 初めてのダンジョンは闘技場の組と席を下書きにし、引き返す条件は `INITIAL_RETREAT` から始める。組が空のダンジョンの出発を開いたときも、出せる仲間の闘技場の組の人（いなければ出せる人を席の数まで）を選び、選んだ人はほかの組から外す。
  - 覚えている仲間が出せないとき（遭難・倒れ・ロスト・解雇・引退・教師・見習い・ほかの潜行中）は、出すときにだけ抜いて席を空ける。潜行中・遭難・倒れた仲間は組に残す。残すのは、選んだ仲間と合わせて `partySeats` 人まで。席を選んだ仲間に取られた人は、空いている席に移す。
  - 1回の潜行に出せるのも `partySeats` 人まで。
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

- 帰還か踏破なら、抜けた階の数（深さ）に応じた経験値と、潜行に貯めた持ち帰りのお金・素材をギルドに持ち帰る。全滅なら持ち帰らない。`settleGuildDive` in `src/logic/guildDive.ts`。
  - 組を帰還させたときは、そのとき戦っていた階を抜けていない扱いで、そこまで抜いた階の数だけを持ち帰る。`withdrawGuildDive` in `src/logic/guildDive.ts`。
  - 経験値は、潜った仲間それぞれに同じ量が入る。人数で割らない。量は `guildDiveExperience` in `src/logic/guildDive.ts`。
    - 抜けた階ごとの量は `DIVE_EXP_TUNE.floorExp` を深さの順に足し、ダンジョンのレベルを掛けた値。
    - ダンジョンのレベルより `DIVE_EXP_TUNE.lowLevelGap` 以上高い仲間には、`DIVE_EXP_TUNE.lowLevelMul` を掛ける。
    - 上限に届いた仲間には経験が入らず、その分は捨てる。
  - 階を抜けるたびに、`DIVE_TUNE.moneyPerFloor` をお金、`DIVE_TUNE.materialsPerFloor` を素材として潜行の持ち帰りに足す。持ち帰りはお金と素材×`DIVE_TUNE.carryMaterialWeight` の合計が `DIVE_TUNE.carryCapacity` を超えない範囲で貯め、入らない増分は容量が満杯で置いてきた分として潜行に残す。定義は `addDiveCarry` in `src/logic/guild/carry.ts`。
  - 帰還か踏破では、貯めた持ち帰りのお金を `GuildProgress.money` に、素材を `GuildProgress.materials` に足す。
  - 最後の階の主を倒した踏破では、その潜行のお金と素材に主の報酬を足す。初めて倒した主は `GuildProgress.bosses` に記録して初回の報酬を、2回目以降は繰り返しの報酬を足す。報酬の値は `BOSSES` in `src/data/bosses.ts`。
  - お金と素材には、そのダンジョンの荒れに応じた倍率を掛けて切り捨てる。倍率は荒れ0で100%、上限で `DUNGEON_WEAR_TUNE.minRewardPct`% の間を荒れの割合でつなぐ。経験には掛けない。
  - ダンジョンの荒れは0から `DUNGEON_WEAR_TUNE.max` までで、`GuildProgress.dungeonWear` に持つ。開いているダンジョンが1つだけでも荒れは付く。報酬は `DUNGEON_WEAR_TUNE.minRewardPct` を下回らないので、稼ぎが遅くなるだけで止まらない。
  - 2つ以上のダンジョンが開いているとき、そのダンジョンの潜行が終わるたびに、抜けた階の数だけ `DUNGEON_WEAR_TUNE.risePerFloor` 上がる。
  - ほかのダンジョンの潜行が1回終わるたびに、そのダンジョンの荒れは `DUNGEON_WEAR_TUNE.fallPerOther` 下がる。試合が1回終わるたびに、`DUNGEON_WEAR_TUNE.fallPerMatch` 下がる。
  - 全滅した潜行も1回と数え、抜けた階の数をそのダンジョンの荒れに足す。試合の試し撃ちは数えない。
  - 荒れの3段は `DUNGEON_WEAR_TUNE.quietBelow` より下で「静か」、`roughBelow` より下で「荒れ気味」、それ以上で「荒れている」とする。割合の表示は `dungeonWearRewardPct` in `src/logic/guild/diveWear.ts`。
  - ダンジョンごとの到達の記録は `GuildProgress.dungeonRecords` に持つ（11章）。最深の抜けた階 `deepest` は階を抜けるたびに更新し、踏破した回数 `clears` は潜行の精算で1つ足す。定義は `recordClearedFloor` in `src/logic/guild/floorOmen.ts`・`recordDiveDepth` in `src/logic/guild/depthRecord.ts`。
  - 出発の画面は、入口と `DIVE_TUNE.omenFloorsAhead` 階先、組にアーチャーがいればさらに `DIVE_TUNE.omenArcherBonus` 階、最深の抜けた階までの階を全部出し、倒した主のいるダンジョンはすべての階を出す。それより先の階は気配の言葉だけを出し、押せない。定義は `floorRevealed`・`deepestClearedFloor` in `src/logic/guild/floorOmen.ts`。
- 階の戦闘の種は、潜行の種と階の番号から `floorSeed` で決める。同じ種と設定なら同じ潜行になる。
- 各階の `DiveFloor` は、その階で最初に倒れた味方と、その階で一度も当たらなかった作戦の行を持つ。ギルドの潜行では仲間の id を `GuildDiveMember.id` で持ち、試作の潜行では戦闘の味方の id のままにする。
  - `DiveResult` は潜行全体で一度も当たらなかった行を `unusedRules` にまとめる。どの階でも0回だった行だけを残す。定義は `unusedRulesAcross` in `src/logic/battle/report.ts`。
  - これらの報告の材料は保存に含めない。結果の枠に出すまでの材料として、`BattleResult`・`DiveFloor`・`DiveResult` が持ち、全滅した潜行の階の理由は `GuildDive.lossReasons` が持つ。
- 精算した組の結果は、全部の組が帰るまで `GuildProgress.settledDives` に取っておく。全部帰ったら `guildBatchResult` in `src/logic/guildDive.ts` が、組ごとの終わり方・深さ・経験・お金と素材・遭難と、合計を返す。
- 試作の画面は `createDive` で潜行を作り、`startDiveBattle` で階の戦闘を始め、`finishFloor` で次の階へ進む。`runDive` は最後まで回して `DiveResult` を返す。
  - 試作の画面の潜行は、味方のレベルを画面から選び、敵は敵表のレベルで戦う。ギルドの潜行は `floorLevels` の階ごとのレベルで戦う。

### 潜行の画面

- ギルドのダンジョンのタブから「出発」を押すと、組む画面をダンジョンの出発の形で開く。画面は闘技場の試合と同じまとまり並びで、行き先の階と敵・引き返す条件・主ボタンが変わる（15章）。潜行の始め方と終わり方は12章の仕組みを使う。
  - 潜る組は、出せる仲間（潜行中・遭難・倒れていない人）から `partySeats` 人まで選ぶ。初めてのダンジョンでは闘技場の組を下書きにし、2回目からは覚えている組を出す。覚えている組が空なら、出発を開いたときに闘技場の組の人（無ければ出せる人）を選び直す。チップと選んだ状態は `departureModel`。潜る組のチップの見出しは「潜る組」、闘技場の組む画面のチップの見出しは「闘技場の組」。
  - チップは、この組の仲間 → どの組にも入っていない仲間 → ほかの組の仲間 → 出せない仲間の順に並べる。今組んでいる組以外の組に入っていればその組の名前（闘技場の組は「闘技場」）の印を付け、潜行中・遭難・倒れた仲間には状態の印を付けて押せない見た目にする。
  - ほかの潜る組に入っている仲間のチップを押すと、その組から外してこの組に入れ、外した組の名前で「（組名）から外した」と1行で知らせる。闘技場の組と潜る組は重なってよい。
  - 選んだ組は、盤面の味方の席と、その上の名前のチップの両方で変えられる。チップを押すと出し入れし、組が満員なら選んでいる仲間と入れ替える。決め方は `chooseDepartureMember`。
  - 席を押すと席を入れ替える。席の入り方は闘技場の並びと同じ決まり（10章）。決め方は `normalizeDepartureChoice`。
  - 盤面の相手には、選んだ階の敵の並びを出す。階のチップを押すとその階の並びに切り替わる。最初は1階。
  - 最後の階に主がいるダンジョンでは、最後の階のチップに「主の間」と出し、主の名前と型を1行で添える。倒したことがある主には「討伐済み」の印を付ける。定義は `bossOnEncounter` in `src/data/bosses.ts`・`renderDiveBoss`・`renderDungeonFloors` in `src/ui/screens/departure.ts`。
  - 作戦は仲間ごとのルールをその場で組み、闘技場と同じ保存に残す。
  - 引き返す条件の行は複数置け、上の行から見る。行は「引き返す条件」のまとまりに札で並べ、押すと条件と値の選択欄が開き、「＋」で足し、「×」で消す。条件と値は `RETREAT_KINDS` と `fillRetreatValue` in `src/ui/screens/departure.ts` で選ぶ。
  - 救助のときは、遭難した仲間が待ついちばん深い階を画面に1行で出す。定義は `deepestStrandedFloor` in `src/ui/screens/dungeons.ts`。
  - 出発の画面には、そのダンジョンの荒れの3段と報酬の倍率を「荒れ: 荒れ気味・報酬 82%」の形で1行出す。定義は `renderDiveWear` in `src/ui/screens/departure.ts`。
  - 出発の画面には、そのダンジョンの最深の抜けた階と踏破した回数を「最深 n階／踏破 m回」の形で1行出す。定義は `renderDiveRecord` in `src/ui/screens/departure.ts`。
  - 主ボタン「潜る」で潜行を始める。上の段の「この組を覚えて戻る」は、今の組を保存してダンジョンのタブへ戻る。
  - 階を抜けるたびに潜行の状態を保存し、画面を離れてもダンジョンのタブから続きを再生できる。1組なら戦う画面に、2組以上なら眺める画面に戻る。定義は `writeGuildProgress`・`resumeGuildDive`・`resumeGuildBatch`。
- 潜行の再生は戦う画面を使う。定義は `startGuildDiveRun`・`startGuildDiveFloor`・`endGuildDiveFloor`。
  - 複数の組を同時に潜らせるときは、組ごとに1つの `FightSession` を持つ。速さは全部の組で共通にし、上の帯の1つで決める。定義は `src/ui/app/runtime.ts`。
  - 2組以上を送ると眺める画面を開く。組ごとに、戦う画面の背景と敵の絵を小さい大きさで描いた舞台・組の名前・ダンジョンと階・仲間の HP の細い帯・印を並べる。定義は `MiniStage` in `src/ui/fight/miniStage.ts`・`renderWatch` in `src/ui/screens/watch.ts`。
  - 印は、最後に抜けた階（`{n}階 突破`）・引き返し・踏破・全滅。階を抜けた組は次の階へ進み、引き返し・踏破・全滅の組はその印のまま残る。
  - 組の表示を押すと、その組の戦う画面を大きく開く。上の帯の「組の様子へ」で眺める画面に戻り、「ギルドへ戻る」でギルドへ戻る。定義は `focusWatchParty`・`leaveFight` in `src/ui/app/navigation.ts`。
  - 縦持ちでは、眺める画面の組を縦に1列に並べる。
  - 画面の上に「森 3階 / 5階」の形で、潜っているダンジョンと階を出す。
  - 戦う画面と眺める画面の組の欄の上の段に、持ち帰りの量を「荷 42/60」の形で出す。定義は `renderGuildDiveStatus` in `src/ui/app/run.ts`・`watchPartyModel` in `src/ui/screens/watch.ts`。
  - 階を抜けるたびに、抜けた階と残り HP、引き返す条件のどの行で引き返したか（どの行も当てはまらなければ進んだこと）を1行で出す。
  - 速さは闘技場と同じ。開発用の「すぐ結果」では階を続けて回す。「結果へ」は潜行では出さない。
  - 潜行は一度きりなので、再生の画面には「もう一度」も「作戦を直す」も出さない。終わった潜行は `finishGuildDiveFloor` が最後の階のまま返し、決着をやり直さない。
- 潜行の終わりは結果の枠に、終わり方（帰還・踏破・全滅）・抜けた階・素材・仲間ごとの経験・階ごとの残り HP を出す。定義は `showGuildDiveResult`。
  - 荒れでお金か素材が減ったときは、「荒れで減った分: お金 -6・素材 -2」の形で1行出す。複数の組の結果では減った分の合計を出す。
  - 容量が満杯で置いてきた分があるときは、「容量が満杯で置いてきた分: お金 -6・素材 -2」の形で1行出す。複数の組の結果では置いてきた分の合計を出す。全滅した潜行では出さない。
  - 最深の抜けた階の記録を更新したときは、「記録更新: 森 最深 3階 → 最深 5階」の形で1行出す。潜行の始まりの `deepest` と終わりの `deepest` を比べ、踏破で更新したときは末尾に「（踏破）」を添える。記録が変わらなかった潜行と、ほかの組のほうが深く潜っていた潜行では出さない。
  - 主を初めて倒した踏破では、見出しの下に主を討伐した文と初回の報酬の行を出す。2回目以降の踏破では出さない。主がリーグの関所なら、そのリーグに挑めるようになった文も添える。定義は `guildDiveResultModel` in `src/ui/result/diveModel.ts`。
  - 帰還と踏破では、`DIVE_TUNE.moneyPerFloor` × 深さを素材として出し、仲間ごとに入った経験を名前の横に出す。全員の経験が0のときは経験の行を出さない。経験の行には、レベルが上がった仲間は「Lv（前） → （後）」、上限に届いた仲間は「上限」を添える。
  - 全滅では素材と経験は0になり、遭難した階を「遭難: 森 2階」の形で1行出す。連盟の救援が来たときは遭難の行の代わりに、手当てを受けて戻ったことと、払ったお金か借りの額を1行で出す。救助で戻った仲間がいるときは、無事に戻った仲間と倒れて戻った仲間を1行ずつ出す。
  - 全滅のときは、要点の下に最後の階で最初に倒れた味方と、全階で一度も当たらなかった作戦の行を出す。最初に倒れた味方は「最初に倒れた: 〈職業〉（〈列〉）」、行は「動かなかった行: 〈職業〉 n行目」の形で、職業が分からなければ「味方」と書く。定義は `resultReportModel`・`diveReportModel` in `src/ui/result/reportModel.ts`。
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
- 遭難したまま、ほかの潜行か試合が終わるたびに、仲間ごとの残りの回数が1つ減る。`WIPE_TUNE.lostAfter` 回でロストし、仲間・闘技場の組・ルール・経験から消える。最初の仲間（`INITIAL_MEMBERS`）も同じくロストする。定義は `endStrandedWait` in `src/logic/arena.ts`。
- 連盟の救援は、潜行の決着のあとでギルドに出せる仲間が1人もいないときに来る。定義は `leagueRescue` in `src/logic/arena.ts`。
  - 遭難している仲間が全員、手当てを受けて蘇生した状態でギルドに戻り、すぐ出せる。蘇生の素材は払わない。
  - 代金は、遭難していた仲間1人につき、その仲間が待っていたダンジョンのレベル×`LEAGUE_RESCUE_TUNE.moneyPerMemberLevel`。ダンジョンごとに足し合わせる。
  - お金が足りなければ、支払ったあとの `GuildProgress.money` はマイナスになる。マイナスの分を借りと呼ぶ。
  - 決着をした潜行は救援の内容を `GuildDive.leagueRescue` に持ち、結果の枠が読む。
- お金がマイナスの間は、スカウトを雇えない（無料のスカウトは10章）。宿舎と訓練所も建てられず、増やせない。値段を払えないときと同じく、ボタンを押せない見た目にする。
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
| n階を突破した `reachedFloor` | 抜けた階が n 以上 |
| 味方の誰かが倒れた `allyFell` | 倒れている味方が1人以上いる |
| 味方の合計 HP が n% 以下 `allyHpBelow` | 倒れた味方を 0 とした合計が、合計の最大 HP の n% 以下 |
| 誰か1人の HP が n% 以下 `anyAllyHpBelow` | 生きている味方のうち1人でも、自分の最大 HP の n% 以下。倒れた味方は数えない |
| 魔法使いの MP が n% 以下 `mageMpBelow` | 魔法使いの合計 MP が、合計の最大 MP の n% 以下（倒れていれば 0） |
| 持ち帰りが容量の n% 以上 `carryAtLeast` | 貯めた持ち帰りの重さが容量の n% 以上、または入らない分を置いてきた |


- 最後の階を n にすると、その階を抜けた時点で潜行が終わるので、踏破と同じになる。選択欄に出す n は最後の階より1つ手前まで。
- 「誰か1人の HP が n% 以下」の n は `DIVE_TUNE.retreatAnyHpPctSteps` から選ぶ。
- 「持ち帰りが容量の n% 以上」の n は `DIVE_TUNE.retreatCarryPctSteps` から選ぶ。
  - 1階分の増分はまとめてしか積めないので、入らない分を置いてきたら満杯（100%）とみなす。画面の「荷」も容量いっぱいで出す。定義は `diveCarryAmount` in `src/logic/guild/carry.ts`。
  - 100% の行は「持ち帰りが満杯（入らない荷が出た）」と出す。
