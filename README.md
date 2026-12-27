# R80 音声習慣化ノート

音声入力と60の思考の型、予習カード120枚（リフレーミング支援）、AI判定・採点（Gemini Decision 2）で毎日の **R80（80字構造化メモ）** を習慣化する、オフライン対応・ローカルファースト記録ノートです。

## 主な機能

- **ローカルファースト設計**: ログイン不要。記録・お気に入り・カスタム型・予習カード・設定は端末内（`localStorage`）に保存されます。
- **フリー入力 → あとから型分類**: まず声や文字で残し、後から60の思考の型へ整理できます。
- **70〜90字の感覚が身につく UI**: 4段階の文字数カウンターと進捗バー、2層型バー（`フリー`・`★ お気に入り`・`最近使った5件`）。
- **予習カード120枚（リフレーミング支援）**: 大人・仕事60枚／こども・学生30枚／くらし・健康30枚（気づき・確認／伸びしろ・予防／いたわり・調整 各40枚）。対象キット絞り込み、テーマ別見出し ON/OFF、並び替え（標準順／よく使う順／未体験を先に）に対応。
- **使用回数バッジ**: 1回以上使った型・予習カードに控えめな深緑トーンの丸バッジ（100回以上は `99+`）を表示。
- **オフライン連携**:
  - 履歴に `未判定` ラベル・フィルタを追加し、オンライン復帰時に **`未判定を開く`** ワンタップ導線を表示。
  - まとめて判定（直列実行・最大10件上限・実行前確認・途中停止対応）。
  - オフライン時の端末内「簡易セルフチェック」（文字数／理由・接続語／文末の3項目）。
- **家族共有・アクセシビリティ**: 「文字を大きくする」「やさしい言葉で表示する」、全ボタンの機能説明ツールチップ（`HoverTooltip`）。
- **PWA 対応**: ホーム画面に追加でき、オフラインでも起動・入力・保存・予習・検索・エクスポートが可能です。

## クイックスタート（ローカル実行）

前提: Node.js（v22 推奨）

```bash
# 1. 依存パッケージをインストール
npm install

# 2. 開発サーバーを起動（API キーなしでも AI 判定以外はすべて利用できます）
npm run dev
```

ブラウザで `http://127.0.0.1:3000` を開きます。

### AI判定・採点（`POST /api/decide`）を使う場合

ワークスペース直下に `.env.local` を作成し、[.env.example](./.env.example) を参考に `GEMINI_API_KEY` を設定してサーバーを再起動してください。

> [!IMPORTANT]
> **セキュリティ注意**: ソフトウェア単体で「100%絶対に漏れない」と保証することはできません。`.env.local` は絶対に Git コミット・チャット・スクリーンショットに含めず、Google AI Studio / Google Cloud 側でも API 制限と予算アラートを設定してください。詳細は [docs/gemini-api-key-security.md](./docs/gemini-api-key-security.md) を参照してください。

## 開発・検証コマンド

| コマンド | 内容 |
| --- | --- |
| `npm run dev` | 開発サーバー起動（`http://127.0.0.1:3000`） |
| `npm run lint` | TypeScript 型チェック（`tsc --noEmit`） |
| `npm test` | 純粋ロジックの単体テスト（`node:test` + `tsx`） |
| `npm run test:api` | 実 API キー不要の API ガード検証（`400` / `503` / `429`） |
| `npm run build` | 本番ビルド・PWA 生成 |

## キーボードショートカット

- `Ctrl + Enter`（Mac: `Cmd + Enter`）: メイン入力欄でメモを保存
- `Esc`: 開いているモーダルを閉じる

## ドキュメント目次

- [要件・実装要項（最新統合版）](./.aistudio/artifacts/brain/071296ef-b5c8-4528-895b-2cb721e55a80/implementation_plan.md)
- [GEMINI_API_KEY 保護・安全運用チェックリスト](./docs/gemini-api-key-security.md)
- [強みとオフライン時連携レビュー](./docs/r80-strengths-and-offline-review.md)
- [オフライン連携・R80体験強化 実装計画](./docs/offline-enhancement-plan.md)
- [AI Studio チャット記録（全14ターン）](./docs/aistudio-chat-history.md)
- [作業ログ（2026-12-25）](./docs/work-log-2026-12-25.md)

## GitHub Pages 公開手順（リポジトリ名: `r80-voice-habit-note`）

静的サイトホスティングのため、**`GEMINI_API_KEY` は不要（漏洩リスクゼロ）** です。アプリ内 `AI判定・採点` は初期状態で OFF になり、音声入力・60の型・予習120枚・履歴・`AI用コピー`・JSON取込・PWAホーム画面追加がそのまま動作します。

1. GitHub で新規リポジトリ **`r80-voice-habit-note`** を作成する。
2. ローカルから `main` ブランチをプッシュする:
   ```bash
   git remote add origin https://github.com/<あなたのGitHubユーザー名>/r80-voice-habit-note.git
   git push -u origin main
   ```
3. GitHub リポジトリの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** に切り替える。
4. Actions タブの **Deploy to GitHub Pages** が完了すると、`https://<あなたのGitHubユーザー名>.github.io/r80-voice-habit-note/` で公開されます。
5. スマホで URL を開き、iPhone（Safari）は「共有 → ホーム画面に追加」、Android（Chrome）は「ホーム画面に追加」でアプリとして使えます。
