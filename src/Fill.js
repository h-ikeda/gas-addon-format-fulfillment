/**
 * スキーマに沿って、入力値をドキュメントの名前付き範囲へ流し込む処理。
 *
 * 名前付き範囲の内容置換には Docs 高度なサービス (advanced service) の
 * batchUpdate / replaceNamedRangeContent を用いる。
 */

/**
 * フォームへ渡すためのスキーマを返す。
 *
 * @return {{fields: Object}}
 */
function getSchemaForForm() {
  return getTemplateSchema();
}

/**
 * 選択タイプのフィールドについて、与えられた値から表示テキストを組み立てる。
 *
 * 例: options が 1〜4 で value="3" のとき "1 2 ③ 4"。
 *     options が 有/無 で value="無" のとき "◻有 ◼無"。
 *
 * @param {Object} field 選択タイプのフィールド定義
 * @param {string} value 選択された値
 * @return {string}
 */
function renderSelection(field, value) {
  const separator = field.separator != null ? field.separator : ' ';
  const options = field.options || [];
  return options
    .map(function (opt) {
      const isSelected = String(opt.value) === String(value);
      return isSelected ? opt.selected : opt.unselected;
    })
    .join(separator);
}

/**
 * フィールド定義と入力値から、ドキュメントへ書き込むテキストを返す。
 *
 * @param {Object} field フィールド定義
 * @param {*} value 入力値
 * @return {string}
 */
function buildFieldText(field, value) {
  if (field.type === 'selection') {
    return renderSelection(field, value);
  }
  return value == null ? '' : String(value);
}

/**
 * 入力値をドキュメントへ流し込む。
 *
 * @param {Object} values { 名前付き範囲名: 入力値 } の形のオブジェクト
 * @return {{filled: number, skipped: string[]}} 反映件数とスキップしたフィールド名
 */
function fillDocument(values) {
  const schema = getTemplateSchema();
  const doc = DocumentApp.getActiveDocument();
  const docId = doc.getId();

  // 現在ドキュメントに存在する名前付き範囲だけを対象にする。
  // （存在しない名前を batchUpdate に渡すと全体が失敗するため）
  const existing = {};
  doc.getNamedRanges().forEach(function (nr) {
    existing[nr.getName()] = true;
  });

  const requests = [];
  const skipped = [];

  Object.keys(schema.fields).forEach(function (name) {
    const field = schema.fields[name];
    const value = values ? values[name] : undefined;
    const text = buildFieldText(field, value);

    // 空文字は replaceNamedRangeContent がエラーになるためスキップする。
    if (text === '') {
      skipped.push(name);
      return;
    }
    if (!existing[name]) {
      skipped.push(name);
      return;
    }
    requests.push({
      replaceNamedRangeContent: {
        namedRangeName: name,
        text: text
      }
    });
  });

  if (requests.length > 0) {
    Docs.Documents.batchUpdate({ requests: requests }, docId);
  }

  return { filled: requests.length, skipped: skipped };
}
