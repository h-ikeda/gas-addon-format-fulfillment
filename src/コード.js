// アドオンが初回インストールされたときに実行される必須処理
function onInstall(e) {
  onOpen(e);
}

// ドキュメントが開かれたときに「拡張機能」の中にメニューを追加する
function onOpen(e) {
  DocumentApp.getUi()
    .createAddonMenu()
    .addItem('雛形にデータを記入', 'showFillDialog')
    .addItem('雛形を設定', 'showSchemaDialog')
    .addToUi();
}

// HTMLファイルの内容を別のHTMLテンプレートに取り込むためのヘルパー。
// 各ダイアログの HTML から <?!= include('～JavaScript') ?> として呼び出される。
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// 雛形スキーマを保存する DocumentProperties のキー。
const SCHEMA_PROPERTY_KEY = 'formatFulfillmentSchema';

// 保存済みのスキーマを読み込む。未設定・壊れている場合は空のスキーマを返す。
function loadSchema() {
  const raw = PropertiesService.getDocumentProperties().getProperty(SCHEMA_PROPERTY_KEY);
  if (!raw) {
    return createEmptySchema();
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.fields)) {
      return createEmptySchema();
    }
    return parsed;
  } catch (e) {
    return createEmptySchema();
  }
}

// スキーマを DocumentProperties に保存する。
function saveSchemaToProperties(schema) {
  PropertiesService.getDocumentProperties().setProperty(
    SCHEMA_PROPERTY_KEY,
    JSON.stringify(schema)
  );
}

// === 雛形を設定（スキーマ編集）===

// スキーマ編集ダイアログを表示する。
function showSchemaDialog() {
  const htmlOutput = HtmlService.createTemplateFromFile('SchemaDialog')
    .evaluate()
    .setWidth(560)
    .setHeight(620)
    .setTitle('雛形を設定');
  DocumentApp.getUi().showModalDialog(htmlOutput, '雛形を設定');
}

// 編集用スキーマを返す。現在ドキュメントに存在する名前付き範囲と、保存済みスキーマをマージする。
function getSchemaForEditing() {
  const doc = DocumentApp.getActiveDocument();
  const names = getNamedRangeNames(doc.getNamedRanges());
  const schema = loadSchema();
  return { version: SCHEMA_VERSION, fields: buildFieldsFromNames(names, schema) };
}

// ダイアログから受け取ったスキーマを検証して保存する。
function saveSchema(schema) {
  const errors = validateSchema(schema);
  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }
  schema.version = SCHEMA_VERSION;
  saveSchemaToProperties(schema);
  return '雛形を保存しました。';
}

// === 雛形にデータを記入 ===

// データ記入ダイアログを表示する。
function showFillDialog() {
  const htmlOutput = HtmlService.createTemplateFromFile('FillDialog')
    .evaluate()
    .setWidth(560)
    .setHeight(620)
    .setTitle('雛形にデータを記入');
  DocumentApp.getUi().showModalDialog(htmlOutput, '雛形にデータを記入');
}

// 記入フォーム用スキーマを返す。現在ドキュメントに実在する名前付き範囲のフィールドだけに絞る。
function getSchemaForFilling() {
  const doc = DocumentApp.getActiveDocument();
  const names = getNamedRangeNames(doc.getNamedRanges());
  const schema = loadSchema();
  const fields = schema.fields.filter((field) => names.indexOf(field.name) !== -1);
  return { version: SCHEMA_VERSION, fields };
}

// フォームで入力された値（{ フィールド名: 値 }）をドキュメントの名前付き範囲に反映する。
// 同名の名前付き範囲が複数あれば、そのすべてに反映する。
function fillData(values) {
  const schema = loadSchema();
  const namedRanges = DocumentApp.getActiveDocument().getNamedRanges();
  let count = 0;

  for (const field of schema.fields) {
    const value = values ? values[field.name] : undefined;
    for (let i = 0; i < namedRanges.length; i++) {
      const namedRange = namedRanges[i];
      if (namedRange.getName() !== field.name) {
        continue;
      }
      const currentText = extractTextFromRangeElements(namedRange.getRange().getRangeElements());
      const newText = computeFieldText(field, value, currentText);
      if (newText !== currentText) {
        writeTextToNamedRange(namedRange, newText);
        count++;
      }
    }
  }
  return `${count}個の範囲に記入しました。`;
}

// 名前付き範囲のテキストを newText に置き換える。
// 範囲が複数のテキスト要素にまたがる場合は、先頭の編集可能なテキスト要素にだけ newText を挿入し、
// 残りの要素からは対象テキストを削除する（範囲全体を1か所のテキストにまとめる）。
function writeTextToNamedRange(namedRange, newText) {
  const rangeElements = namedRange.getRange().getRangeElements();
  let written = false;
  for (let i = 0; i < rangeElements.length; i++) {
    const rangeElement = rangeElements[i];
    const element = rangeElement.getElement();

    // テキストとして編集できない要素（インライン画像・水平線など）は置き換えられないので飛ばす。
    if (!element || typeof element.editAsText !== 'function') {
      continue;
    }
    const text = element.editAsText();
    const bounds = getRangeElementBounds(rangeElement, text.getText().length);
    if (!bounds) {
      continue;
    }

    // 既存テキストを削除し、先頭要素にだけ新しいテキストを挿入する。
    if (bounds.end >= bounds.start) {
      text.deleteText(bounds.start, bounds.end);
    }
    if (!written && newText.length > 0) {
      text.insertText(bounds.start, newText);
    }
    if (!written) {
      written = true;
    }
  }
  return written;
}
