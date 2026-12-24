# OpenCode の起動と、そのログの読み方。tools/run_queue.sh（まとめて回す）と tools/oc_start.sh（1本だけ回す）が読み込む。
# 単独では動かさない

# QUEUE_OPENCODE・OPENCODE_BIN は、テストで偽の実行役に替えるため
OC=${QUEUE_OPENCODE:-${OPENCODE_BIN:-${OC:-$HOME/.opencode/bin/opencode}}}
# 混雑・枠切れかどうかを見るログの末尾の行数
BUSY_TAIL=10
# プロンプトに足す決まり。時間切れが裏に回ると、待っている間にセッションが終わって result が書かれない
OC_FOREGROUND_RULE="テスト・e2e・撮影は、裏（バックグラウンド）に回さず、前で流して終わるまで待つ。1回のコマンドが2分を超えそうなら、コマンドの時間の上限（timeout）を 600000 ms に延ばして呼ぶか、unit と integration に分ける・ファイルを半分ずつに分けるなど、2分以内で終わる単位に分けて流す。裏に回ったと出たら、その場で止めて、同じテストを分けて前で流し直す"

# 作業ツリーで opencode run に入れ替わる（exec。裏なら `oc_exec … &` の $! が opencode の PID になる。前なら ( ) で囲む）
# --standalone と PWD が無いと、共有のサービスにつながって、起動した場所で作業してしまう（--dir は無い）
# 標準入力を /dev/null につながないと、起動したきり止まることがある
oc_exec() { # 作業ツリー opencode run の引数...
  local wt=$1
  shift
  exec env -C "$wt" PWD="$wt" OPENCODE_DISABLE_CLAUDE_CODE=1 "$OC" run --standalone "$@" </dev/null
}

log_tail() { tail -n "$BUSY_TAIL" "$1" 2>/dev/null | sed 's/\x1b\[[0-9;]*m//g'; }
# ログの末尾が、サーバーの混雑で落ちたときのものか
busy_log() {
  local tail; tail=$(log_tail "$1")
  printf '%s\n' "$tail" | grep -q 'Upstream request failed' || return 1
  printf '%s\n' "$tail" | grep -qE 'overloaded|at capacity'
}
# ログの末尾が、OpenCode の使える量が尽きたときのものなら、その理由（「usage limit reached (monthly, resets in 5d 11h)」）を出す
limit_log() { log_tail "$1" | grep -m1 -oE 'usage limit reached( \([^)]*\))?'; }
