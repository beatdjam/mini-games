#!/usr/bin/env bash
# OpenCode に票を1本渡して裏で動かし、動き出したのを確かめてから戻る。終わりは --wait で待つ。
# 何本もまとめて回すなら tools/run_queue.sh。
#
#   tools/oc_start.sh [-C 作業ツリー] [-m モデル] [-p プロンプト] [-t 題名] [-r result] <票>
#   tools/oc_start.sh --wait [-C 作業ツリー] [--max 分] <票か題名>
#
#   <票>  作業ツリーの .tasks/ にある票の名前（20-refactor-foo。パスや .md 付きでもよい）
#   -C    作業ツリー（既定は今いる所の作業ツリー）
#   -m    モデル（既定は opencode.json の model）
#   -p    プロンプト（既定は「票をやって。結果は result に書く」と、テストを裏に回さない決まり）
#   -t    題名（既定は票の名前）。セッションの名前と、.tasks/oc-<題名>.log・.run の名前になる
#         同じ票を別の役（一次レビューなど）で回すときに変え、--wait にはこの題名を渡す
#   -r    出来上がるファイル（作業ツリーからのパス。既定は .tasks/<票>.result.md）
#   --max 待つ時間の上限（分。既定 60）
#
# 起動
# - 票が作業ツリーに無い（空のときも）なら、起動しない
# - 同じ題名のものがまだ動いていれば、起動しない
# - ログに1行でも出たら動き出したと見る。OC_START_SEC 秒（既定 30）出なければ、止めて起動し直す（OC_START_TRIES 回まで。既定 4）
# - 終了コード: 0 動き出した / 1 起動できない・すぐ終わった / 2 使い方の誤り・票が無い・もう動いている
#
# --wait（起動したあと、裏で流しておく。終わると理由を1行出して戻る）
# - 終了コード: 0 result ができた / 1 result が無いままプロセスが消えた（ログの末尾を出す） / 2 起動していない題名
#   / 3 時間の上限（プロセスは止めない）
# - result は、今回の起動より新しいものだけを見る（前の回の残りを、できたと読み違えない）
# - result ができてもプロセスが OC_GRACE_SEC 秒（既定 120）残っていたら、そう書いて 0 で戻る
. "$(dirname "$0")/oc_common.sh"
START_SEC=${OC_START_SEC:-30}
START_TRIES=${OC_START_TRIES:-4}
GRACE_SEC=${OC_GRACE_SEC:-120}
POLL_SEC=${OC_POLL_SEC:-5} # --wait が見に行く間隔（秒）

fail() { echo "$1" >&2; exit "${2:-2}"; }
usage() { fail "使い方: tools/oc_start.sh [-C 作業ツリー] [-m モデル] [-p プロンプト] [-t 題名] [-r result] <票>
        tools/oc_start.sh --wait [-C 作業ツリー] [--max 分] <票か題名>"; }

waiting=0 wt= model= prompt= title= result= max=60 ticket=
while [ $# -gt 0 ]; do
  case "$1" in
    --wait) waiting=1; shift; continue ;;
    -C | -m | -p | -t | -r | --max) [ $# -ge 2 ] && [ -n "$2" ] || usage ;;
    -*) usage ;;
    *) [ -z "$ticket" ] || usage; ticket=$1; shift; continue ;;
  esac
  case "$1" in
    -C) wt=$2 ;;
    -m) model=$2 ;;
    -p) prompt=$2 ;;
    -t) title=$2 ;;
    -r) result=$2 ;;
    --max) max=$2 ;;
  esac
  shift 2
done
[ -n "$ticket" ] || usage
case "$max" in *[!0-9]*) usage ;; esac
wt=$(git -C "${wt:-.}" rev-parse --show-toplevel 2>/dev/null) || fail "作業ツリーが無い"
name=$(basename "$ticket" .md)
title=${title:-$name}
case "$title" in */*) fail "題名に / は使えない: $title" ;; esac
log=$wt/.tasks/oc-$title.log
run=$wt/.tasks/oc-$title.run # 1行目が PID、2行目が result のパス。更新時刻が起動した時刻

# サンドボックスの中からは、ほかのコマンドが起動したプロセスが「Operation not permitted」になる。生きていると見る
alive() {
  local err
  err=$(LC_ALL=C; kill -0 "$1" 2>&1) && return 0
  case "$err" in *"not permitted"*) return 0 ;; esac
  return 1
}
# 今回の起動でできた result か
fresh() { [ -s "$result" ] && ! [ "$result" -ot "$run" ]; }
# result が無いまま終わった理由とログの末尾
why_ended() {
  local why
  if why=$(limit_log "$log"); then
    echo "$title: OpenCode の使える量が尽きた（${why}）。待っても戻らない"
  elif busy_log "$log"; then
    echo "$title: サーバーの混雑で落ちた。少し待って、続きから回す（opencode run --session <ID>）"
  else
    echo "$title: result が無いまま終わった"
  fi
  echo "--- $log の末尾"
  log_tail "$log"
}

if [ $waiting = 1 ]; then
  [ -f "$run" ] || fail "$title: 起動した記録が無い（${run}）"
  pid=$(sed -n 1p "$run")
  result=$(sed -n 2p "$run")
  begun=$(date +%s)
  written=
  while :; do
    now=$(date +%s)
    # 生きているかを先に見る（result を書いてすぐ終わったものを「無いまま終わった」にしない）
    if ! alive "$pid"; then
      fresh && { echo "$title: 終わった（${result}）"; exit 0; }
      why_ended
      exit 1
    fi
    if fresh; then
      written=${written:-$now}
      [ $((now - written)) -ge "$GRACE_SEC" ] && {
        echo "$title: result はできたが、プロセス $pid がまだ残っている（${result}）"
        exit 0
      }
    fi
    [ $((now - begun)) -ge $((max * 60)) ] && {
      echo "$title: ${max}分たっても終わらない（プロセス $pid は動いたまま）"
      echo "--- $log の末尾（$(date -r "$log" '+%H:%M:%S') に更新）"
      log_tail "$log"
      exit 3
    }
    sleep "$POLL_SEC"
  done
fi

[ -s "$wt/.tasks/$name.md" ] || fail "票が無いので起動しない: $wt/.tasks/$name.md"
[ -x "$OC" ] || fail "opencode が無い: $OC"
[ -f "$run" ] && alive "$(sed -n 1p "$run")" && fail "$title: まだ動いている（PID $(sed -n 1p "$run")）"
result=${result:-.tasks/$name.result.md}
prompt=${prompt:-.tasks/$name.md の票をやって。結果は $result に書く。$OC_FOREGROUND_RULE}
case "$result" in /*) ;; *) result=$wt/$result ;; esac

for ((try = 1; try <= START_TRIES; try++)); do
  : >"$log"
  set -m # 別のプロセスグループにする（止めるときに子ごと止める。呼んだシェルが終わっても残る）
  (
    trap '' HUP
    oc_exec "$wt" --title "$title" ${model:+-m "$model"} "$prompt"
  ) >"$log" 2>&1 &
  pid=$!
  set +m
  printf '%s\n%s\n' "$pid" "$result" >"$run"
  for ((i = 0; i < START_SEC; i++)); do
    sleep 1
    [ -s "$log" ] && break
    alive "$pid" || break
  done
  if [ -s "$log" ]; then
    if alive "$pid" || fresh; then
      disown "$pid" 2>/dev/null
      echo "$title: 動き出した（PID ${pid}、$try 回目、ログ ${log}）"
      exit 0
    fi
    why_ended >&2 # 設定の誤りや枠切れ。起動し直しても同じ
    rm -f "$run"
    exit 1
  fi
  echo "$title: 何も出てこないので止める（$try 回目）" >&2
  kill -TERM -- "-$pid" 2>/dev/null
  for i in 1 2 3; do alive "$pid" && sleep 1; done
  kill -KILL -- "-$pid" 2>/dev/null
  wait "$pid" 2>/dev/null
done
rm -f "$run"
fail "$title: $START_TRIES 回とも動き出さなかった" 1
