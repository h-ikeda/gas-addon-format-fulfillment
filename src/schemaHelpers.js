// 雛形（テンプレート）スキーマを扱う純粋ヘルパー群。
// GAS では各 .js ファイルがグローバルスコープを共有するため、ここで宣言した関数・定数は
// コード.js からそのまま参照できる。GAS の API には依存させず、入力と出力だけで完結させて
// 単体テストしやすくしている（module.exports は使わない）。

// スキーマのバージョン。将来スキーマ構造を変更したときの移行判定に使う。
const SCHEMA_VERSION = 1;

// フィールドのタイプ。
//   string    … 与えられた値で名前付き範囲のテキストをそのまま置き換える
//   selection … 選択肢ごとに「非選択時の表記(off)」「選択時の表記(on)」を持ち、
//               選ばれた値の表記だけを on に、それ以外を off に切り替える
//               （例: "1 2 3 4" で 3 を選ぶと "1 2 ③ 4"、
//                     "◻︎有 ◻︎無" で 無 を選ぶと "◻︎有 ◼︎無"）
const FIELD_TYPE_STRING = 'string';
const FIELD_TYPE_SELECTION = 'selection';

// 空のスキーマを作る。
function createEmptySchema() {
  return { version: SCHEMA_VERSION, fields: [] };
}

// フィールド名（= 名前付き範囲の名前）として妥当かを判定する。空文字・空白のみ・文字列以外は不可。
function isValidFieldName(name) {
  return typeof name === 'string' && name.trim().length > 0;
}

// 1つの選択肢が妥当かを判定する。value（フォームでの選択値）と、
// off/on（ドキュメント上の表記）が揃っている必要がある。
function isValidSelectionOption(option) {
  return (
    option &&
    typeof option.value === 'string' &&
    option.value.length > 0 &&
    typeof option.off === 'string' &&
    typeof option.on === 'string'
  );
}

// スキーマを検証する。問題があればエラーメッセージの配列を返す（空配列なら妥当）。
function validateSchema(schema) {
  const errors = [];
  if (!schema || !Array.isArray(schema.fields)) {
    errors.push('スキーマの形式が正しくありません。');
    return errors;
  }

  const seen = {};
  for (let i = 0; i < schema.fields.length; i++) {
    const field = schema.fields[i];
    const label = isValidFieldName(field && field.name) ? field.name : `#${i + 1}`;

    if (!field || !isValidFieldName(field.name)) {
      errors.push(`フィールド ${label} の名前が正しくありません。`);
      continue;
    }
    if (seen[field.name]) {
      errors.push(`フィールド名「${field.name}」が重複しています。`);
    }
    seen[field.name] = true;

    if (field.type !== FIELD_TYPE_STRING && field.type !== FIELD_TYPE_SELECTION) {
      errors.push(`フィールド「${label}」のタイプが不正です。`);
      continue;
    }

    if (field.type === FIELD_TYPE_SELECTION) {
      if (!Array.isArray(field.options) || field.options.length === 0) {
        errors.push(`選択タイプのフィールド「${label}」には選択肢が必要です。`);
        continue;
      }
      for (let j = 0; j < field.options.length; j++) {
        if (!isValidSelectionOption(field.options[j])) {
          errors.push(`フィールド「${label}」の選択肢 #${j + 1} が正しくありません。`);
        }
      }
    }
  }
  return errors;
}

// 既存スキーマと、現在ドキュメントに存在する名前付き範囲の名前一覧をマージして、
// 設定ダイアログで編集するためのフィールド配列を作る。
//   - まだ定義の無い名前は、既定で文字列タイプのフィールドとして追加する
//   - 既に定義のある名前は、その定義（タイプ・説明・選択肢）を引き継ぐ
//   - ドキュメントに存在しなくなった名前のフィールドは取り除く
// names の順序を尊重しつつ、重複した名前は最初の1つだけを残す。
function buildFieldsFromNames(names, existingSchema) {
  const existing = {};
  if (existingSchema && Array.isArray(existingSchema.fields)) {
    for (const field of existingSchema.fields) {
      if (field && isValidFieldName(field.name)) {
        existing[field.name] = field;
      }
    }
  }

  const fields = [];
  const added = {};
  for (const rawName of names || []) {
    if (!isValidFieldName(rawName) || added[rawName]) {
      continue;
    }
    added[rawName] = true;
    if (existing[rawName]) {
      fields.push(existing[rawName]);
    } else {
      fields.push({ name: rawName, type: FIELD_TYPE_STRING, description: '' });
    }
  }
  return fields;
}

// 文字列をすべて置換する（String.prototype.replaceAll に依存しないため自前で実装）。
// search が空文字の場合は無限ループを避けて元の文字列を返す。
function replaceAllOccurrences(text, search, replacement) {
  if (search === '') {
    return text;
  }
  return text.split(search).join(replacement);
}

// 選択タイプの値をテキストに反映する。
//   1) いったん全選択肢を「非選択(off)」状態へ戻す（on→off）。再実行や選択変更に強くするため。
//   2) 選択された値に対応する選択肢があれば、その off を最初の1か所だけ on に切り替える。
// selectedValue が空・該当なしの場合は、全選択肢が off の状態になる。
function applySelectionValue(text, options, selectedValue) {
  let result = typeof text === 'string' ? text : '';
  if (!Array.isArray(options)) {
    return result;
  }

  // 1) リセット: 選択時の表記を非選択時の表記へ戻す
  for (const option of options) {
    if (isValidSelectionOption(option) && option.on !== option.off) {
      result = replaceAllOccurrences(result, option.on, option.off);
    }
  }

  // 2) 選択された値を on にする（最初の1か所のみ）
  for (const option of options) {
    if (isValidSelectionOption(option) && option.value === selectedValue) {
      if (option.on !== option.off) {
        const index = result.indexOf(option.off);
        if (index !== -1) {
          result =
            result.slice(0, index) + option.on + result.slice(index + option.off.length);
        }
      }
      break;
    }
  }
  return result;
}

// 1つのフィールドについて、与えられた値と現在のテキストから、書き込むべき新しいテキストを求める。
//   string    … 値が空なら現在のテキストを保持（誤って消さない）、値があればその値で置換
//   selection … applySelectionValue で選択状態を反映
function computeFieldText(field, value, currentText) {
  const current = typeof currentText === 'string' ? currentText : '';
  if (!field) {
    return current;
  }
  if (field.type === FIELD_TYPE_SELECTION) {
    return applySelectionValue(current, field.options, value);
  }
  // 文字列タイプ
  if (value == null || value === '') {
    return current;
  }
  return String(value);
}

// 設計資料を Gemini に分析させてフォームを自動入力する機能のためのプロンプトを組み立てる。
// （API 連携自体は未実装。ロードマップ参照。プロンプト生成だけ先に純粋関数として用意しておく。）
// スキーマのフィールド名・タイプ・説明・選択肢を、抽出してほしい項目として列挙し、
// JSON で返すよう指示する。
function buildGeminiPrompt(schema, designText) {
  const lines = [];
  lines.push('あなたは書類作成を支援するアシスタントです。');
  lines.push('以下の「設計資料」を読み、指定された各フィールドの値を抽出してください。');
  lines.push('');
  lines.push('# 抽出するフィールド');
  const fields = schema && Array.isArray(schema.fields) ? schema.fields : [];
  for (const field of fields) {
    if (!field || !isValidFieldName(field.name)) {
      continue;
    }
    const description = field.description ? `: ${field.description}` : '';
    if (field.type === FIELD_TYPE_SELECTION && Array.isArray(field.options)) {
      const values = field.options
        .filter(isValidSelectionOption)
        .map((o) => o.value)
        .join(' / ');
      lines.push(`- ${field.name}（選択）${description}　選択肢: ${values}`);
    } else {
      lines.push(`- ${field.name}（文字列）${description}`);
    }
  }
  lines.push('');
  lines.push('# 出力形式');
  lines.push('各フィールド名をキー、抽出した値を値とする JSON オブジェクトだけを出力してください。');
  lines.push('選択フィールドは、必ず提示した選択肢の中から1つを選んでください。');
  lines.push('該当する情報が無いフィールドは省略して構いません。');
  lines.push('');
  lines.push('# 設計資料');
  lines.push(typeof designText === 'string' ? designText : '');
  return lines.join('\n');
}
