# このリポジトリで作業するとき

詳しいルールは README.md。**コードや文書を書く前に STYLE.md（書き方の決まり）を読む。** コミットの前に必ず次を守る。

- **更新履歴**: ゲームのフォルダ（`games/<game-id>/`）を触るコミットには、末尾に `Changelog: 追加|調整|修正 | 本文`（遊ぶ人に関係しない変更は `Changelog: なし`）を書く。書き方は README「更新履歴のルール」。`python3 tools/check_changelog.py origin/master HEAD` で確かめられる
- **仕様書**: 数値・ルール・操作・表示を変えたら、同じコミットで `games/<game-id>/SPEC.md` も直す。章を `spec/` に分けたゲーム（今は stormbreacher・guild-of-lanterns・sector-dive-ex）は、`spec/` の該当の章のファイルを直す。SPEC.md は目次
- **確認**: `npm run typecheck`、`npm run lint`（スタイルと文言）、変更が届く範囲のテスト（Chrome は `CHROME=` で指定）を通してから push する
  - 範囲の目安: 足したテスト・変えたファイルを import しているテスト・広く効く変更ならそのゲームの project（`npx vitest run --project '<id>-*'`）。engine・tools・設定を触るときは、触った所のテストと、影響が届きそうなゲームの project
  - リポジトリ全体の `npm test` は手元で毎回流さない。PR の CI が、変えたファイルに合わせた範囲を流す（README の「CI と公開」）
  - 手元で待つ必要のない変更（積み直しで版の番号やコメントだけがぶつかった、テストの期待を1行直した、など）は、`typecheck`・`lint` だけ流して push し、テストは CI に任せる
- **テストの置き場**: ページ（three の描画・DOM・ゲームの状態の全体）が要らないテストは node の層（`games/<id>/test/unit/`・`test/integration/`）に置く。Chromium のテストは CPU を食い合うので遅い。node で動くかは、import をたどって決める（`@engine/ui` は import しただけで `document` に触る。それを import している `src/core/` や `src/flow/` も node では読めない）
- **バランスの調整**（敵・ボス・武器・チップの数値、体力や被ダメージに関わる変更）: 変える前と後に `npm run sim`（ボットによる試行。`games/sector-dive-ex/sim/README.md`）を同じシードで流し、プレイヤーの型ごとの差を PR の説明に書く。数字そのものではなく、前後の差と、狙っていない型への影響を見る
- **PR**: 1つの修正・調整につき1本。PR の CI（Checks・Changelog）が通ってから、マージをユーザーに頼む

## 読む量を抑える

読んだものは会話に残り、そのあとのやり取りで毎回読み直される。質を落とさない範囲で、要る所だけを読む。

- **SPEC.md**: 数万字あるので丸ごと読まない。`grep -n '^#' games/<game-id>/SPEC.md` で見出しを出すか、用語で grep して、関係する章だけを行を指定して読む（章を `spec/` に分けたゲームは `grep -rn '^#' games/<game-id>/spec/`）。サブエージェントに渡すときも、読む章を指示に書く
- **確認のコマンド**: テストは1件ずつ結果が出るので、出力をファイルに書いて末尾の集計だけを見る（全体を流すなら `npm test > "${TMPDIR:-/tmp}/test.log" 2>&1; tail -n 15 "${TMPDIR:-/tmp}/test.log"`。範囲を絞ったときも同じ形で、`npm test` を `npx vitest run --project '<id>-*'` に替える）。失敗したら `grep -n FAIL` で場所を探し、その周りだけを読む。`npm run sim` は、画面の出力ではなく `sim-results/` の集計（`*-summary.tsv`）を読む

## 作業の進め方（サブエージェントへの振り分け）

メインのセッションが計画とレビューを受け持ち、決まった作業は安いモデルのサブエージェントに任せる。

1. **計画**: 何をどう変えるかをメインのセッションで決める。設計の判断・バランスの調整・原因の調査はメインで行う
2. **振り分け**: 変更内容がはっきりしている作業や、独立して並行に進められる作業はサブエージェントに渡す
   - `worker`（Sonnet）: 決まった仕様のコード変更、文言・文書の書き換え、テストの追加、複数ファイルへの同じ形の修正
   - `scout`（Haiku）: 広く読んで調べるだけの作業（定義場所、使われ方、文書とコードの食い違い探し）
   - どちらも、範囲が決まっていて結果を待てる作業は、先に OpenCode に渡す（下の「OpenCode に実装を渡すとき」。Claude の枠を使わずに済む）。調査は票にして、結果を `.tasks/<名前>.result.md` に書かせる
   - `worker`・`scout` に残すのは、作業の途中ですぐ答えや変更が要る小さいもの（OpenCode は起動に手間があり、起動したきり止まることもあるため）
   - OpenCode が書いた下書きや結果の事実確認は、OpenCode に渡さない。書いたのと同じモデルで確かめても漏れが見つかりにくいので、Claude のサブエージェントでやる
   - 渡す指示には、目的、触るファイル、具体的な変更内容、完了の条件、実行する確認を書く。サブエージェントはこの会話を知らないので、前提も書く。STYLE.md を読んでから作業するよう指示する
   - 互いに独立した変更を並行で走らせるときは、同じファイルを触らないように分ける（重なるなら `isolation: "worktree"`）
   - 小さすぎる作業（数行の修正など）は、渡す手間のほうが大きいのでメインで直す
3. **レビュー**: 戻ってきたら、メインで `git diff` を読み、STYLE.md に沿っているかを見て、確認（型チェック・lint・テスト）を実行する。足りない点は指示を直して再実行するか、小さければメインで直す
4. **まとめ**: コミット（`Changelog:` 行を含む）・push・PR はメインで行う

## OpenCode に実装を渡すとき

`worker` の代わりに、実装を OpenCode に任せることがある。Claude が票を書き、OpenCode は票とコードだけを読んで作業する。

### 手順

1. **票を書く**: 作業ブランチを切ってから、`.tasks/<番号>-<名前>.md` に書く。書く前に `.opencode/ticket-guide.md` を読む
2. **渡す**: `tools/oc_start.sh` で起動し、`--wait` を裏で流して終わりを待つ。まとめて回すなら `tools/run_queue.sh`。動かす前に `.opencode/run-guide.md` を読む。OpenCode は編集と確認だけを行い、結果を `.tasks/<番号>-<名前>.result.md` に書く
3. **一次レビュー**: Haiku に `.opencode/review-guide.md` を観点として渡す。実装した本人の自動操縦では見つからなかった詰み（やられて再出撃したあと）を、これが見つけた
4. **レビュー**: Claude が result を読み、`git diff` と確認の実行で見る。直しが要るときは、票に「差し戻し」の節を足して渡し直すか、小さければメインで直す
5. **まとめ**: コミット・push・PR はメインで行う。OpenCode の結果をコミットするときも、`games/<id>/` を触るコミットには `Changelog:` 行を付ける（CI が PR の全部のコミットを1本ずつ見る）。済んだら票と result を片づける（キューの票は `tools/queue_mark.sh <番号> done`）。残したい学びは Obsidian のメモに書く

### 決まり

- 並べる票は、触るファイルが重ならない形に切る。Chromium のテストを流す票は一度に1本
- 票には、置いてはいけない範囲（「歩く所に置かない」など）を寸法で書く
- result を読む前に、更新時刻が今回の実行より新しいかを見る（`--wait` は確かめている）。前の回の result が残っていると、やっていない票を「完了」と読み違える
- モデルは Flash（`opencode.json` の既定）。Pro は約2〜4.5倍遅く、出来は少し丁寧な程度だった。Flash で回して、レビューで差し戻す
- 既にある PR に直しを push する前に、`gh pr view <番号> --json state` でマージ済みでないかを見る。マージ済みなら、master から新しいブランチを切って別の PR にする（#512 は、マージ後に push して直しが載らなかった）

### 道具と文書

| 何 | どこ |
|---|---|
| 票の書き方・分け方 | `.opencode/ticket-guide.md`、形は `.opencode/task-template.md` |
| 起動・キュー・票の状態・止まったときの対処 | `.opencode/run-guide.md` |
| レビューの観点 | `.opencode/review-guide.md` |
| OpenCode 側の決まり | `.opencode/rules.md`（下書きは `.opencode/draft-guide.md`）、モデルと権限は `opencode.json` |

止まったら（何も出ない・混雑・枠切れ・result が無い）、`.opencode/run-guide.md` の「止まったとき」を見る。
