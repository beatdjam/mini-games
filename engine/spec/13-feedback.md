# 13. 感想フォーム（core/feedback.ts）

- 全ゲームで Google フォームを1つ共有する。記入済みにする質問は「ゲーム」「ビルド」「プレイ情報」の3つで、残り（感想・不具合など）はプレイヤーが書く
- フォームの場所と3つの質問の ID は `FEEDBACK_FORM`（`url` は `.../viewform` のアドレス）
  - フォームの「事前入力したURLを取得」で3つを埋めてリンクを作ると、`entry.<ID>=<値>` として ID が分かる
  - `url` が空の間は `feedbackReady()` が false で、`openFeedback` は何もしない
- ゲームは起動時に `FEEDBACK.game` に自分の ID を入れ、`feedbackReady()` のときだけ送信の導線を出す
  - 押されたら今の状況（到達地点・装備・強化など）をテキストにして `openFeedback(info)` に渡す
  - ビルドはページの `<meta name="build">`（開発サーバーでは `dev`）
- `info` は `FEEDBACK_INFO_MAX`（1500文字）で切る（アドレスが長くなりすぎないように）。個人を特定できる値は入れない
- 送られた内容はフォームの回答（スプレッドシート）にたまる。プライバシーポリシー（`privacy.html`）に記載済み
