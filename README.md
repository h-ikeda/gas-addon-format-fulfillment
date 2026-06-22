# gas-addon-format-fulfillment

Google ドキュメント用の拡張機能（アドオン）です。ドキュメント内の **名前付き範囲** に、
あらかじめ定義したスキーマに従ってデータを流し込みます。雛形（テンプレート）への
記入作業を効率化することを目的としています。

## 機能

拡張機能メニューに 2 つの項目を追加します。

### 雛形にデータを記入

1. メニュー **拡張機能 → gas-addon-format-fulfillment → 雛形にデータを記入** を実行します。
2. 設定済みのスキーマに従った入力フォームが表示されます
   （文字列タイプはテキスト入力、選択タイプはプルダウン）。
3. 値を入力して **ドキュメントに反映** を押すと、各名前付き範囲に内容が書き込まれます。

> フォーム上部の **設計資料から自動入力**（Gemini による自動入力）ボタンは UI のみ用意した
> プレースホルダで、現在は未実装です（[ROADMAP.md](./ROADMAP.md) 参照）。MVP では手動入力で運用します。

### 雛形を設定

1. メニュー **拡張機能 → gas-addon-format-fulfillment → 雛形を設定** を実行します。
2. ドキュメント内の名前付き範囲がフィールドとして一覧表示されます。フィールドごとに
   **タイプ・説明**・（選択タイプなら）**選択肢** を定義します。
3. **保存** を押すと、スキーマがドキュメントごとの `DocumentProperties` に保存されます。

スキーマは「名前付き範囲の名前」をフィールド名とし、各フィールドに値のタイプと説明を持つ
JSON です。説明文は入力ガイドや、将来の AI 自動入力（Gemini）のプロンプトに利用します。

### 値のタイプ

| タイプ | 挙動 |
| --- | --- |
| 文字列タイプ (`string`) | 与えられた値で名前付き範囲のテキストをそのまま置換します。 |
| 選択タイプ (`selection`) | 与えられた値に一致する選択肢だけを「選択時の表記」に切り替え、それ以外は「非選択時の表記」へ戻します。 |

選択タイプの各選択肢は「値（フォームでの選択肢） / 非選択時の表記 / 選択時の表記」で定義します。

- 例: `1 2 3 4` で値 `3` を与える → `1 2 ③ 4`
  （選択肢 `{ value: "3", off: "3", on: "③" }` など）
- 例: `◻有　◻無` で値 `無` を与える → `◻有　◼無`
  （選択肢 `{ value: "無", off: "◻無", on: "◼無" }` など）

流し込みは現在のテキストに対して「いったん全選択肢を非選択へ戻し、選択値だけを選択表記へ」
切り替えるため、再実行や選択変更にも耐えます。

### スキーマの例

```json
{
  "version": 1,
  "fields": [
    { "name": "氏名", "type": "string", "description": "申請者の氏名" },
    {
      "name": "該当の有無",
      "type": "selection",
      "description": "該当する場合は「有」",
      "options": [
        { "value": "有", "off": "◻有", "on": "◼有" },
        { "value": "無", "off": "◻無", "on": "◼無" }
      ]
    }
  ]
}
```

## 開発

### 必要環境

- Node.js 24 以上
- [clasp](https://github.com/google/clasp)（デプロイ時のみ。`npm install -g @google/clasp`）

### セットアップ

```bash
npm install
```

### テスト

[Jest](https://jestjs.io/) を使用しています。GAS のグローバル API（`DocumentApp` など）はモックに差し替え、
ダイアログ側の処理は [jsdom](https://github.com/jsdom/jsdom) で評価してテストします。

```bash
npm test
```

### ファイル構成

clasp がプッシュするのは `src/` 配下のみです（`.clasp.json` の `rootDir` を `src` に設定）。
テストやビルド設定は `src/` の外に置くため、テストファイルが Apps Script へプッシュされることはありません。

| ファイル | 役割 |
| --- | --- |
| `src/コード.js` | アドオン本体（メニュー登録・ダイアログ表示・スキーマの保存／読み出し・名前付き範囲への書き込み） |
| `src/schemaHelpers.js` | GAS API に依存しない純粋ヘルパー（スキーマ検証・選択値の反映・テキスト算出・Gemini プロンプト生成） |
| `src/namedRangeHelpers.js` | 名前付き範囲のテキスト読み取り・書き込み境界の算出ヘルパー |
| `src/FillDialog.html` / `src/FillDialogJavaScript.html` | 「雛形にデータを記入」のフォーム UI とクライアント側スクリプト |
| `src/SchemaDialog.html` / `src/SchemaDialogJavaScript.html` | 「雛形を設定」の編集 UI とクライアント側スクリプト |
| `src/appsscript.json` | Apps Script マニフェスト |
| `.clasp.json` | clasp 設定（`rootDir: src` / `scriptId` は CI で実値に置換） |
| `test/` | Jest テストとモックヘルパー |

## Google Workspace 側の設定

### 1. Apps Script プロジェクトを作成して紐付ける

1. [Google Apps Script](https://script.google.com/) で新しいプロジェクトを作成します
   （またはテスト用の Google ドキュメントから「拡張機能 → Apps Script」で作成）。
2. 作成したプロジェクトの **設定 → スクリプト ID** を控えます。
3. ローカルでは `.clasp.json` の `scriptId` をこの値に置き換えるか、`clasp clone <スクリプトID>` で取得します。
   （リポジトリ上は `SCRIPT_ID_PLACEHOLDER` のままにしておき、CI のデプロイ時に Secret から注入します。）

### 2. clasp の認証

```bash
clasp login
```

`~/.clasprc.json` に認証情報が作成されます。**このファイルはコミットしないでください**
（`.gitignore` で除外済み）。

### 3. マニフェストと OAuth スコープ

`appsscript.json` で以下を宣言済みです。

- `https://www.googleapis.com/auth/documents.currentonly` — 現在開いているドキュメントの読み書き
- `https://www.googleapis.com/auth/script.container.ui` — メニュー／ダイアログの表示

> AI 自動入力（Gemini）を実装する際は、外部リクエスト用に
> `https://www.googleapis.com/auth/script.external_request` の追加が必要になります（ロードマップ参照）。

### 4. GitHub Actions での自動デプロイ

`main` への push で `.github/workflows/deploy.yml` が `clasp push` / `clasp deploy` を実行します。
リポジトリの **Settings → Secrets and variables → Actions** に次の Secret を登録してください。

| Secret 名 | 内容 |
| --- | --- |
| `CLASPRC_JSON` | ローカルの `~/.clasprc.json` の中身（clasp 認証情報） |
| `GAS_SCRIPT_ID` | Apps Script プロジェクトのスクリプト ID |
| `GAS_DEPLOYMENT_ID` | 更新対象のデプロイ ID（`clasp deployments` で確認） |

## 開発状況

本リポジトリは **MVP（手動入力）** です。AI による自動入力やテンプレート配布など、
未実装の項目は [ROADMAP.md](./ROADMAP.md) を参照してください。
