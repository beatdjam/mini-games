# 8. 確認用の入口

開発サーバーだけで使える（`src/dev/dev.ts`）。公開のビルドには入らない。

- `#view-auto-<ミッションの id>`（`MISSIONS` in `src/data/areas.ts`）: 自動操縦がミッションを通しで遊ぶ
- `?fps`: 1秒に描いたコマ数を出す
- `window.__sb`: `App`（`src/app/boot.ts`）。`pilot` に関数を入れると、操作を代わりに受け持つ
