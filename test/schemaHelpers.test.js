'use strict';

const { loadGasScript } = require('./helpers/loadGasScript');

// 純粋ヘルパーは GAS API に依存しないが、GAS と同じくグローバル関数として読み込まれるため、
// 共通ローダー経由で取り出して直接テストする。
const ctx = loadGasScript({});

describe('createEmptySchema', () => {
  test('version と空の fields を持つスキーマを返す', () => {
    expect(ctx.createEmptySchema()).toEqual({ version: 1, fields: [] });
  });
});

describe('isValidFieldName', () => {
  test('通常の文字列は有効', () => {
    expect(ctx.isValidFieldName('氏名')).toBe(true);
  });
  test('空文字・空白のみ・文字列以外は無効', () => {
    expect(ctx.isValidFieldName('')).toBe(false);
    expect(ctx.isValidFieldName('   ')).toBe(false);
    expect(ctx.isValidFieldName(null)).toBe(false);
    expect(ctx.isValidFieldName(undefined)).toBe(false);
  });
});

describe('validateSchema', () => {
  test('妥当なスキーマはエラーなし', () => {
    const schema = {
      version: 1,
      fields: [
        { name: '氏名', type: 'string', description: '申請者' },
        {
          name: '有無',
          type: 'selection',
          options: [
            { value: '有', off: '◻有', on: '◼有' },
            { value: '無', off: '◻無', on: '◼無' },
          ],
        },
      ],
    };
    expect(ctx.validateSchema(schema)).toEqual([]);
  });

  test('fields が配列でない場合はエラー', () => {
    expect(ctx.validateSchema({}).length).toBeGreaterThan(0);
    expect(ctx.validateSchema(null).length).toBeGreaterThan(0);
  });

  test('名前が空・タイプ不正・選択肢なしを検出する', () => {
    const schema = {
      fields: [
        { name: '', type: 'string' },
        { name: 'x', type: 'unknown' },
        { name: 'y', type: 'selection', options: [] },
      ],
    };
    const errors = ctx.validateSchema(schema);
    expect(errors.length).toBe(3);
  });

  test('フィールド名の重複を検出する', () => {
    const schema = {
      fields: [
        { name: 'dup', type: 'string' },
        { name: 'dup', type: 'string' },
      ],
    };
    const errors = ctx.validateSchema(schema);
    expect(errors.some((e) => e.indexOf('重複') !== -1)).toBe(true);
  });

  test('選択肢に off/on/value が欠けていると検出する', () => {
    const schema = {
      fields: [{ name: 's', type: 'selection', options: [{ value: '有' }] }],
    };
    expect(ctx.validateSchema(schema).length).toBe(1);
  });
});

describe('buildFieldsFromNames', () => {
  test('未定義の名前は文字列タイプの既定フィールドとして追加する', () => {
    const fields = ctx.buildFieldsFromNames(['氏名', '住所'], { fields: [] });
    expect(fields).toEqual([
      { name: '氏名', type: 'string', description: '' },
      { name: '住所', type: 'string', description: '' },
    ]);
  });

  test('既存定義は引き継ぎ、存在しない名前は除外する', () => {
    const existing = {
      fields: [
        { name: '氏名', type: 'string', description: '名前' },
        { name: '旧項目', type: 'string', description: '' },
      ],
    };
    const fields = ctx.buildFieldsFromNames(['氏名', '新項目'], existing);
    expect(fields).toEqual([
      { name: '氏名', type: 'string', description: '名前' },
      { name: '新項目', type: 'string', description: '' },
    ]);
  });

  test('重複した名前は最初の1つだけを残す', () => {
    const fields = ctx.buildFieldsFromNames(['a', 'a', 'b'], { fields: [] });
    expect(fields.map((f) => f.name)).toEqual(['a', 'b']);
  });
});

describe('applySelectionValue', () => {
  const circled = [
    { value: '1', off: '1', on: '①' },
    { value: '2', off: '2', on: '②' },
    { value: '3', off: '3', on: '③' },
    { value: '4', off: '4', on: '④' },
  ];
  const checkbox = [
    { value: '有', off: '◻有', on: '◼有' },
    { value: '無', off: '◻無', on: '◼無' },
  ];

  test('丸数字: 3 を選ぶと該当箇所だけ変換する', () => {
    expect(ctx.applySelectionValue('1 2 3 4', circled, '3')).toBe('1 2 ③ 4');
  });

  test('チェックボックス: 無 を選ぶと無だけが選択表記になる', () => {
    expect(ctx.applySelectionValue('◻有　◻無', checkbox, '無')).toBe('◻有　◼無');
  });

  test('選択を変更すると以前の選択は非選択へ戻る', () => {
    const once = ctx.applySelectionValue('1 2 3 4', circled, '3'); // '1 2 ③ 4'
    expect(ctx.applySelectionValue(once, circled, '2')).toBe('1 ② 3 4');
  });

  test('値が空なら全選択肢が非選択へ戻る', () => {
    expect(ctx.applySelectionValue('◻有　◼無', checkbox, '')).toBe('◻有　◻無');
  });

  test('該当しない値ならリセットのみ', () => {
    expect(ctx.applySelectionValue('1 2 ③ 4', circled, 'x')).toBe('1 2 3 4');
  });
});

describe('computeFieldText', () => {
  test('文字列タイプ: 値があれば置換する', () => {
    const field = { name: 'a', type: 'string' };
    expect(ctx.computeFieldText(field, '新しい値', '古い値')).toBe('新しい値');
  });

  test('文字列タイプ: 値が空なら現在のテキストを保持する', () => {
    const field = { name: 'a', type: 'string' };
    expect(ctx.computeFieldText(field, '', '古い値')).toBe('古い値');
    expect(ctx.computeFieldText(field, null, '古い値')).toBe('古い値');
  });

  test('選択タイプ: applySelectionValue の結果を返す', () => {
    const field = {
      name: 's',
      type: 'selection',
      options: [{ value: '無', off: '◻無', on: '◼無' }],
    };
    expect(ctx.computeFieldText(field, '無', '◻無')).toBe('◼無');
  });
});

describe('buildGeminiPrompt', () => {
  test('フィールド名・タイプ・説明・選択肢と設計資料を含むプロンプトを組み立てる', () => {
    const schema = {
      fields: [
        { name: '氏名', type: 'string', description: '申請者の氏名' },
        {
          name: '有無',
          type: 'selection',
          description: '該当の有無',
          options: [
            { value: '有', off: '◻有', on: '◼有' },
            { value: '無', off: '◻無', on: '◼無' },
          ],
        },
      ],
    };
    const prompt = ctx.buildGeminiPrompt(schema, '設計資料の本文');
    expect(prompt).toContain('氏名（文字列）: 申請者の氏名');
    expect(prompt).toContain('有無（選択）: 該当の有無');
    expect(prompt).toContain('選択肢: 有 / 無');
    expect(prompt).toContain('設計資料の本文');
  });
});
