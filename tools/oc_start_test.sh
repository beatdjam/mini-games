#!/usr/bin/env bash
# tools/oc_start.sh のテスト: bash tools/oc_start_test.sh
# 一時の git リポジトリに票を置き、偽の opencode（OPENCODE_BIN）を起動する。本物の OpenCode も .tasks/ も使わない
set -u
SRC=$(cd "$(dirname "$0")" && pwd)
D=$(mktemp -d "${TMPDIR:-/tmp}/oc_start_test.XXXXXX") || exit 1
D=$(cd "$D" && pwd -P)
trap 'for p in $(cat "$D"/pids 2>/dev/null); do kill -9 "$p" 2>/dev/null; done; rm -rf "$D"' EXIT
fail=0
ok() { if eval "$2"; then echo "ok   $1"; else echo "FAIL $1"; fail=1; fi; }

W=$D/wt
git init -q "$W"
mkdir -p "$W/.tasks"
printf '# タスク: ひとつめ\n' >"$W/.tasks/10-one.md"
: >"$W/.tasks/20-empty.md"

# 偽の opencode。MODE で動きを変える
#   work    1行出し、FAKE_SEC 秒働いて result を書いて終わる
#   silent  何も出さずに止まる（SILENT_TRIES 回まで。その後は work）
#   noresult 1行出し、少しして result を書かずに終わる
#   limit   使える量が尽きたエラーを出してすぐ終わる
#   linger  result を書いたあとも残る
export FAKE=$D
cat >"$D/opencode" <<'EOS'
#!/usr/bin/env bash
echo $$ >>"$FAKE/pids"
n=$(wc -l <"$FAKE/pids")
printf '%s\n' "$PWD" "$@" >"$FAKE/args"
[ -t 0 ] || [ -n "$(cat)" ] || echo closed >"$FAKE/stdin"
if [ "$MODE" = silent ] && [ "$n" -le "${SILENT_TRIES:-99}" ]; then sleep 300; fi
if [ "$MODE" = limit ]; then
  printf '\033[91mError: \033[0mOpenCode Go usage limit reached (monthly, resets in 5d 11h).\n'
  exit 1
fi
echo '> build'
sleep "${FAKE_SEC:-2}"
[ "$MODE" = noresult ] && { echo 'gave up'; exit 0; }
echo '# result' >.tasks/10-one.result.md
[ "$MODE" = linger ] && sleep 300
exit 0
EOS
chmod +x "$D/opencode"
export OPENCODE_BIN=$D/opencode OC_START_SEC=2 OC_START_TRIES=3 OC_POLL_SEC=1 OC_GRACE_SEC=2
unset QUEUE_OPENCODE
start() { # MODE 引数...
  export MODE=$1
  shift
  rm -f "$D/pids" "$D/args" "$D/stdin"
  bash "$SRC/oc_start.sh" -C "$W" "$@" >"$D/out" 2>&1
}
await() { bash "$SRC/oc_start.sh" --wait -C "$W" "$@" >"$D/out" 2>&1; }
launches() { [ -f "$D/pids" ] && wc -l <"$D/pids" | tr -d ' ' || echo 0; }
all_dead() { local p; for p in $(cat "$D/pids"); do kill -0 "$p" 2>/dev/null && return 1; done; return 0; }

# 票が無い
start work 99-none
ok "票が無ければ、起動せずに終了コード 2" "[ $? = 2 ] && [ \$(launches) = 0 ] && grep -q '票が無いので起動しない' '$D/out'"
start work 20-empty
ok "票が空でも起動しない" "[ $? = 2 ] && [ \$(launches) = 0 ]"
start work -m
ok "引数の値が抜けていれば使い方を出す" "[ $? = 2 ] && [ \$(launches) = 0 ] && grep -q '使い方' '$D/out'"

# 起動する。前の回の result が残っていても、できたと読み違えない
echo old >"$W/.tasks/10-one.result.md"
touch -t 202001010000 "$W/.tasks/10-one.result.md"
export FAKE_SEC=4
start work .tasks/10-one.md
ok "起動したら終了コード 0" "[ $? = 0 ] && [ \$(launches) = 1 ] && grep -q '動き出した' '$D/out'"
ok "作業ツリーで、票の名前を題名にして起動する" "[ \"\$(head -1 '$D/args')\" = '$W' ] && grep -qx -- '--standalone' '$D/args' && grep -A1 -x -- '--title' '$D/args' | grep -qx 10-one"
ok "既定のプロンプトに票・result・裏に回さない決まりが入る" "grep '.tasks/10-one.md の票をやって。結果は .tasks/10-one.result.md' '$D/args' | grep -q '裏（バックグラウンド）に回さず'"
ok "モデルは opencode.json に任せる" "! grep -qx -- -m '$D/args'"
ok "標準入力は空" "[ -f '$D/stdin' ]"
bash "$SRC/oc_start.sh" -C "$W" 10-one >"$D/out" 2>&1
ok "動いている間は、同じ題名を2本起動しない" "[ $? = 2 ] && [ \$(launches) = 1 ] && grep -q 'まだ動いている' '$D/out'"
await --max 0 10-one
ok "時間の上限で戻り、プロセスは止めない（終了コード 3）" "[ $? = 3 ] && ! all_dead && grep -q '終わらない' '$D/out'"
await 10-one
ok "result ができるまで待つ" "[ $? = 0 ] && all_dead && grep -qx '# result' '$W/.tasks/10-one.result.md'"

# 引数で変える
export FAKE_SEC=1
start work -m some/model -p 'レビューして' -t review-10 -r .tasks/review-10.md 10-one
ok "モデル・プロンプト・題名を変えられる" "grep -A1 -x -- -m '$D/args' | grep -qx some/model && grep -qx 'レビューして' '$D/args' && [ -f '$W/.tasks/oc-review-10.log' ]"
await review-10
ok "-r のファイルができなければ、終わったと見ない" "[ $? = 1 ] && grep -q 'review-10: result が無いまま終わった' '$D/out'"

# 黙って止まる
start silent 10-one
ok "黙って止まり続けたら、決めた回数で諦める（終了コード 1）" "[ $? = 1 ] && [ \$(launches) = 3 ] && grep -q '3 回とも動き出さなかった' '$D/out'"
ok "止まったプロセスを残さない" "all_dead"
await 10-one
ok "起動できなかったものは待てない" "[ $? = 2 ]"
SILENT_TRIES=1 start silent 10-one
ok "1回目が黙って止まったら、起動し直す" "[ $? = 0 ] && [ \$(launches) = 2 ] && grep -q '2 回目' '$D/out'"
await 10-one
ok "起動し直したものも待てる" "[ $? = 0 ]"

# 終わり方
rm -f "$W/.tasks/10-one.result.md"
start noresult 10-one
await 10-one
ok "result が無いまま消えたら、ログの末尾を出す（終了コード 1）" "[ $? = 1 ] && grep -q 'gave up' '$D/out'"
start limit 10-one
ok "使える量が尽きていれば、起動し直さずに理由を出す" "[ $? = 1 ] && [ \$(launches) = 1 ] && grep -q '使える量が尽きた（usage limit reached (monthly' '$D/out'"
start linger 10-one
await 10-one
ok "result のあとプロセスが残っていれば、そう書いて戻る" "[ $? = 0 ] && grep -q 'まだ残っている' '$D/out'"

[ $fail = 0 ] && echo "全部通った" || echo "失敗あり"
exit $fail
