/**
 * （ロードマップ）設計資料を Gemini に分析させ、入力フォームを自動で埋める機能。
 *
 * MVP では未実装。スキーマの description を使って Gemini へ渡すプロンプトを組み立て、
 * 抽出結果を { フィールド名: 値 } の形で返す想定。
 *
 * 実装時に必要になるもの:
 *   - OAuth スコープ: https://www.googleapis.com/auth/script.external_request
 *   - Gemini API キー（PropertiesService 等に保存）
 *   - 設計資料のアップロード/参照手段（テキスト貼り付け、Drive ファイル ID など）
 *
 * 詳細は ROADMAP.md を参照。
 */

/**
 * スキーマの説明文から、Gemini へ渡すプロンプトを組み立てる。
 * 自動入力機能の実装時に再利用できるよう、プロンプト生成のみ先に用意しておく。
 *
 * @param {{fields: Object}} schema 雛形スキーマ
 * @param {string} sourceText 設計資料のテキスト
 * @return {string} Gemini へ渡すプロンプト
 */
function buildExtractionPrompt(schema, sourceText) {
  const lines = [];
  lines.push('あなたは設計資料から必要な情報を抽出するアシスタントです。');
  lines.push('以下のフィールド定義に従い、資料から各フィールドの値を抽出してください。');
  lines.push('出力は JSON オブジェクト { "フィールド名": "値" } のみとします。');
  lines.push('');
  lines.push('# フィールド定義');

  Object.keys(schema.fields).forEach(function (name) {
    const field = schema.fields[name];
    let desc = '- ' + name + ' (' + field.type + '): ' + (field.description || '');
    if (field.type === 'selection') {
      const values = (field.options || []).map(function (o) {
        return o.value;
      });
      desc += ' / 候補: ' + values.join(', ');
    }
    lines.push(desc);
  });

  lines.push('');
  lines.push('# 設計資料');
  lines.push(sourceText || '');

  return lines.join('\n');
}

/**
 * （未実装）設計資料を分析してフォーム値を返す。
 *
 * @return {never}
 */
function autoFillFromDocument() {
  throw new Error('AI 自動入力は未実装です。ROADMAP.md を参照してください。');
}
