/**
 * 雛形スキーマの保存・読み出しと、ドキュメント内の名前付き範囲の取得。
 *
 * スキーマはドキュメントごとのプロパティ (DocumentProperties) に JSON で保存する。
 *
 * スキーマの形:
 * {
 *   "fields": {
 *     "<名前付き範囲の名前>": {
 *       "type": "string" | "selection",
 *       "description": "AI 抽出や入力ガイドに使う説明文",
 *       // type === "selection" のとき:
 *       "separator": " ",
 *       "options": [
 *         { "value": "有", "unselected": "◻有", "selected": "◼有" },
 *         { "value": "無", "unselected": "◻無", "selected": "◼無" }
 *       ]
 *     }
 *   }
 * }
 */

var SCHEMA_KEY = 'templateSchema';

/**
 * 保存済みの雛形スキーマを返す。未設定なら空のスキーマを返す。
 *
 * @return {{fields: Object}}
 */
function getTemplateSchema() {
  const raw = PropertiesService.getDocumentProperties().getProperty(SCHEMA_KEY);
  if (!raw) {
    return { fields: {} };
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed.fields) {
      parsed.fields = {};
    }
    return parsed;
  } catch (err) {
    return { fields: {} };
  }
}

/**
 * 雛形スキーマを保存する。
 *
 * @param {{fields: Object}} schema 保存するスキーマ
 * @return {boolean} 常に true
 */
function saveTemplateSchema(schema) {
  if (!schema || typeof schema !== 'object') {
    throw new Error('スキーマが不正です。');
  }
  PropertiesService.getDocumentProperties()
    .setProperty(SCHEMA_KEY, JSON.stringify(schema));
  return true;
}

/**
 * ドキュメント内に存在する名前付き範囲の名前一覧を返す（重複排除・昇順）。
 *
 * @return {string[]}
 */
function listNamedRanges() {
  const doc = DocumentApp.getActiveDocument();
  const seen = {};
  doc.getNamedRanges().forEach(function (nr) {
    seen[nr.getName()] = true;
  });
  return Object.keys(seen).sort();
}

/**
 * 設定サイドバーの初期表示に必要な情報をまとめて返す。
 *
 * @return {{schema: Object, namedRanges: string[]}}
 */
function getConfigContext() {
  return {
    schema: getTemplateSchema(),
    namedRanges: listNamedRanges()
  };
}
