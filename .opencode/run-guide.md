# OpenCode を動かすとき（Claude 向け）

票を OpenCode に渡して動かす手順と、止まったときの対処。道具の細かい仕様（引数・環境変数・終了コード）は、それぞれの先頭のコメントにある。

## 1本だけ回す（`tools/oc_start.sh`）

1. 票を作業ツリーの `.tasks/` に置く（本体の `.tasks/` にあるだけでは起動しない）
2. `tools/oc_start.sh -C <作業ツリー> <票の名前>` を前で流す。動き出したのを確かめて戻る。出てこなければ、止めて起動し直す
3. `tools/oc_start.sh --wait -C <作業ツリー> <票の名前>` を裏で流しておく。result ができた・プロセスが消えた・時間の上限（既定 60 分）のどれかで戻り、理由を出す
4. 終わったら result を読む。OpenCode の出力（`.tasks/oc-<題名>.log`）は、失敗したときに末尾だけ見る

- 何本か並べるときも、1本ずつ 2 で確かめてから次を起動する。4本を続けて裏で起動したら、全部が起動したきり止まり、30分気づかなかった
- 並べてよいのは、作業ツリーを分けた、テストに Chromium を使わない票（文書・下書き・調査・node の層だけの実装）。Chromium のテストを流す票は一度に1本
- キューが回している票を、`oc_start.sh` で起動しない（同じ作業ツリーに2本が書く）。引き取るなら、先に `tools/queue_mark.sh <番号> claude`
- 並べて動かすときの一時ファイルは、作業ツリーの `.tasks/tmp/` に置く。`$TMPDIR` は共有で、同じ名前のスクリプトが上書きし合い、別の作業ツリーで動いたことがある
- `opencode run` をじかに起動しない（標準入力・`--standalone`・`PWD` のどれかが抜けると、止まるか、別の場所で作業する）
- 一次レビュー（Haiku）も同じ道具で回せる: `-m opencode-go/claude-haiku-5-5 -t review-<番号> -r .tasks/review-<番号>.md -p '<プロンプト>'`。待つときは題名（`review-<番号>`）を渡す

## まとめて回す（`tools/run_queue.sh`）

Claude の枠が切れているあいだは、ユーザーが `tools/run_queue.sh` で `.tasks/queue.txt` の票を回す。変更は「WIP（未レビュー）」のコミットになり、push はしない。

- Claude は票を上げたら、`queue.txt` に順番・土台・レーンの印を足しておく。例: `1455 master @browser`、`1460 1455 @node`、`1460 1455 @review`
  - 回している途中で順を入れ替えても、次に選ぶ票から反映される（止めて起動し直さなくてよい）
- 実行役は `RUNNER=claude` で Claude Code の CLI に替えられる（OpenCode の枠が尽きたとき）
- `--dry-run` で、何をどの順に回すかだけを見られる。回している最中に流してよい
- 戻ったら、`.tasks/queue.log` と result を見て、WIP のコミットを番号の順にレビューする。枠切れで止まった票は、「WIP（途中・枠切れで止めた）」と続きの「WIP（未レビュー）」を合わせて見る

### 票の状態を伝える（`tools/queue_mark.sh`）

| いつ | コマンド |
|---|---|
| Claude がキューの票を引き取った | `tools/queue_mark.sh <番号> claude`（キューはその票を飛ばす） |
| Claude が回し終えた | `tools/queue_mark.sh <番号> review`（result を `.tasks/` に写し、レビュー待ちにする） |
| レビューを始めた（キューの外で） | `tools/queue_mark.sh <番号> reviewing`（キューは一次レビューを重ねて起動しない） |
| PR に出した・マージされた | `tools/queue_mark.sh <番号> done [PR 番号]`（票・result・review を `.tasks/done/` に移し、`queue.txt` から消す） |

- 環境変数 `QUEUE_STATUS_FILE` に書き出す先を渡すと、キューと `queue_mark.sh` が票の状態のページを書き直す。外から見るためのページなので、Claude が票を上げたり PR を出したりしたときも `python3 tools/queue_status.py --out <同じ先>` で書き直す
- 休止中のゲームは `.tasks/paused.txt` に「票のファイル名に入る短い名前 理由」と1行ずつ書く。その票は、状態のページで別の節に出る

## 止まったとき

| 様子 | すること |
|---|---|
| 起動したきり何も出ない | `oc_start.sh` もキューも、自分で起動し直す。それでも駄目なら、`opencode session list` と `ps` を見る |
| サーバーの混雑で落ちた（`overloaded`・`at capacity`） | 少し待って、同じセッションの続きから回す（下の「再開」）。キューは自分でやる |
| 使える量が尽きた（`usage limit reached`） | 待っても戻らない。キューは途中の変更を WIP のコミットにして、全体で止まる。枠が戻ったら、そのまま起動し直してよい |
| result が無いまま終わった | ログの末尾と `git status` を見る。テストが裏に回って、待っている間にセッションが終わったことが多い。票の完了条件のテストを2分以内の単位に分けて、続きから回す |
| キューの1つの票だけ止まった | ほかの票は進む。`queue.log` の理由を見て直し、起動し直す。その票を土台にした票も、そのとき回る |
| キューを Ctrl-C・`kill` で止めた | 作業ツリー（`.wt/t<番号>`）に途中の変更が残り、起動し直すと「未コミットの変更がある。止める」で止まる。`git -C .wt/t<番号> status` で見て、要らなければ `stash` か `reset --hard` してから回す |
| キューが `kill -9`・メモリ不足で死んだ | 後始末が走らず、子（opencode・claude）が残る。`ps` で探して止め、`.tasks/.*.lock` を消してから起動し直す |

- 再開: セッションはリポジトリ単位で残る。ID は `opencode session list` で題名から探す。`--continue` は、並べているときに別の票を拾うので使わない

  ```
  env -C <作業ツリー> PWD=<作業ツリー> OPENCODE_DISABLE_CLAUDE_CODE=1 ~/.opencode/bin/opencode run --standalone --session <ID> "続きをやって" </dev/null
  ```
