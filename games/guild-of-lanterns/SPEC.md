# Guild of Lanterns

試作。ページで組んで、戦闘を2Dで見られる。

ガンビットを組んでオートの戦闘を見守るゲームの試作。値はすべて仮で、名前を付けて置く（戦闘の値は `src/data/`、画面の値も `src/data/view.ts`）。

本文は章ごとに `spec/` のファイルへ分けてある。章の番号は見出しの番号のままなので、「SPEC 4章」「12章」の参照はこの目次で対応するファイルを引く。

- [1. 戦闘の形](spec/01-battle.md): 固定の刻みで進む戦闘・届く距離・飛ぶ敵・席の押し出し
- [2. 職業](spec/02-classes.md): 4つの職業の攻撃の種類・役割・レベル1の値
- [3. 属性と技](spec/03-elements-actions.md): 属性の相性・技の一覧・各職業の技
- [4. 敵の性質](spec/04-enemies.md): 敵の性質・詠唱と溜め・敵の表
- [5. 遭遇](spec/05-encounters.md): 10種類の遭遇と敵の並び
- [6. ガンビット](spec/06-gambits.md): 条件と行動の組・選び方・行動の一覧・比べる組
- [7. 闘技場](spec/07-arena.md): 試合の進み方・条件と報酬・試合の表
- [8. リーグ](spec/08-leagues.md): リーグの開き方・制覇の報酬・リーグの表
- [9. 作戦の一覧](spec/09-archive.md): 作戦の一覧の札と並び
- [10. 仲間と気質](spec/10-members.md): 仲間の枠と気質・育成・熟練・スカウト・施設
- [11. ギルドの画面](spec/11-guild-screens.md): ホーム・リーグ・仲間・作戦の一覧・ダンジョン・受付・施設の画面
- [12. 潜行（ダンジョンと連戦）](spec/12-dives.md): 潜行と階の進み方・潜行の画面・遭難と救助・引き返す条件
- [13. 比べる道具](spec/13-compare-tools.md): 比べる道具の表と闘技場の比較の値
- [14. 値](spec/14-values.md): 戦闘とガンビットの値
  - [技・熟練・成長の値](spec/14-values/01-skills-growth.md): 熟練・範囲攻撃・技・属性・会心・距離・職業の伸び・育成・敵の伸び
  - [ギルドと潜行の値](spec/14-values/02-guild.md): 潜行・経験・荒れ・遭難・救助・ボス・スカウト・施設・見習い
  - [ダンジョンと画面の値](spec/14-values/03-dungeon-view.md): ダンジョン・戦場・闘技場・並びと席の値
- [15. 画面（試作）](spec/15-screens/01-overview.md): 画面の構成と共通の見た目
  - [音](spec/15-screens/02-sound.md): 効果音と試聴のページ
  - [音楽](spec/15-screens/03-music.md): 曲と文字の決まり
  - [組む画面](spec/15-screens/build.md): 組む画面と届く範囲の表示
  - [戦う画面](spec/15-screens/fight.md): 戦う画面・結果の枠・組む欄・戦闘の再生
  - [画面の値](spec/15-screens/values.md): `VIEW_TUNE`・`STAGE_VIEW`・`BOARD_VIEW` などの値
