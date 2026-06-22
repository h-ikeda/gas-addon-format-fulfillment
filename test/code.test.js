'use strict';

const { loadGasScript } = require('./helpers/loadGasScript');
const { createGasEnv, makeTextNamedRange } = require('./helpers/mockGas');

// テスト対象の Apps Script 関数を、モック GAS 環境を差し込んで読み込むヘルパー。
function load(envOptions) {
  const env = createGasEnv(envOptions);
  const ctx = loadGasScript(env.globals);
  return { env, ctx };
}

const KEY = 'formatFulfillmentSchema';

describe('onOpen / onInstall', () => {
  test('onOpen はメニューに2項目を登録する', () => {
    const { env, ctx } = load();
    ctx.onOpen({});
    expect(env.ui.createAddonMenu).toHaveBeenCalledTimes(1);
    expect(env.menu.addItem).toHaveBeenCalledWith('雛形にデータを記入', 'showFillDialog');
    expect(env.menu.addItem).toHaveBeenCalledWith('雛形を設定', 'showSchemaDialog');
    expect(env.menu.addToUi).toHaveBeenCalledTimes(1);
  });

  test('onInstall は onOpen と同じ登録を行う', () => {
    const { env, ctx } = load();
    ctx.onInstall({});
    expect(env.menu.addItem).toHaveBeenCalledWith('雛形にデータを記入', 'showFillDialog');
  });
});

describe('include', () => {
  test('指定 HTML ファイルの中身を返す', () => {
    const { env, ctx } = load();
    expect(ctx.include('FillDialogJavaScript')).toBe('<included-content>');
    expect(env.globals.HtmlService.createHtmlOutputFromFile).toHaveBeenCalledWith('FillDialogJavaScript');
  });
});

describe('showFillDialog / showSchemaDialog', () => {
  test('showFillDialog はテンプレートを評価しモーダルを表示する', () => {
    const { env, ctx } = load();
    ctx.showFillDialog();
    expect(env.globals.HtmlService.createTemplateFromFile).toHaveBeenCalledWith('FillDialog');
    expect(env.htmlOutput.setTitle).toHaveBeenCalledWith('雛形にデータを記入');
    expect(env.ui.showModalDialog).toHaveBeenCalledWith(env.htmlOutput, '雛形にデータを記入');
  });

  test('showSchemaDialog はテンプレートを評価しモーダルを表示する', () => {
    const { env, ctx } = load();
    ctx.showSchemaDialog();
    expect(env.globals.HtmlService.createTemplateFromFile).toHaveBeenCalledWith('SchemaDialog');
    expect(env.ui.showModalDialog).toHaveBeenCalledWith(env.htmlOutput, '雛形を設定');
  });
});

describe('getSchemaForEditing', () => {
  test('名前付き範囲と保存済みスキーマをマージして返す', () => {
    const existing = { version: 1, fields: [{ name: '氏名', type: 'string', description: '名前' }] };
    const { namedRange: r1 } = makeTextNamedRange('田中', '氏名');
    const { namedRange: r2 } = makeTextNamedRange('◻有', '有無');
    const { ctx } = load({
      namedRanges: [r1, r2],
      documentProperties: { [KEY]: JSON.stringify(existing) },
    });

    const schema = ctx.getSchemaForEditing();
    expect(schema.fields).toEqual([
      { name: '氏名', type: 'string', description: '名前' },
      { name: '有無', type: 'string', description: '' },
    ]);
  });
});

describe('saveSchema', () => {
  test('妥当なスキーマを保存しメッセージを返す', () => {
    const { env, ctx } = load();
    const schema = { fields: [{ name: '氏名', type: 'string', description: '' }] };
    const msg = ctx.saveSchema(schema);
    expect(msg).toBe('雛形を保存しました。');
    expect(JSON.parse(env.propsStore[KEY]).fields[0].name).toBe('氏名');
    expect(JSON.parse(env.propsStore[KEY]).version).toBe(1);
  });

  test('不正なスキーマはエラーを投げ、保存しない', () => {
    const { env, ctx } = load();
    const schema = { fields: [{ name: '', type: 'string' }] };
    expect(() => ctx.saveSchema(schema)).toThrow();
    expect(env.propsStore[KEY]).toBeUndefined();
  });
});

describe('getSchemaForFilling', () => {
  test('実在する名前付き範囲のフィールドだけに絞る', () => {
    const schema = {
      version: 1,
      fields: [
        { name: '氏名', type: 'string', description: '' },
        { name: '削除済', type: 'string', description: '' },
      ],
    };
    const { namedRange } = makeTextNamedRange('x', '氏名');
    const { ctx } = load({
      namedRanges: [namedRange],
      documentProperties: { [KEY]: JSON.stringify(schema) },
    });

    const result = ctx.getSchemaForFilling();
    expect(result.fields.map((f) => f.name)).toEqual(['氏名']);
  });

  test('スキーマ未設定なら空の fields を返す', () => {
    const { ctx } = load();
    expect(ctx.getSchemaForFilling()).toEqual({ version: 1, fields: [] });
  });
});

describe('fillData', () => {
  test('文字列タイプ: 名前付き範囲のテキストを置き換える', () => {
    const schema = { version: 1, fields: [{ name: '氏名', type: 'string', description: '' }] };
    const { namedRange, element } = makeTextNamedRange('（未記入）', '氏名');
    const { ctx } = load({
      namedRanges: [namedRange],
      documentProperties: { [KEY]: JSON.stringify(schema) },
    });

    const msg = ctx.fillData({ 氏名: '田中太郎' });
    expect(element.getText()).toBe('田中太郎');
    expect(msg).toBe('1個の範囲に記入しました。');
  });

  test('選択タイプ: 選択値に応じて該当箇所だけ変換する', () => {
    const schema = {
      version: 1,
      fields: [
        {
          name: '点数',
          type: 'selection',
          options: [
            { value: '1', off: '1', on: '①' },
            { value: '2', off: '2', on: '②' },
            { value: '3', off: '3', on: '③' },
            { value: '4', off: '4', on: '④' },
          ],
        },
      ],
    };
    const { namedRange, element } = makeTextNamedRange('1 2 3 4', '点数');
    const { ctx } = load({
      namedRanges: [namedRange],
      documentProperties: { [KEY]: JSON.stringify(schema) },
    });

    ctx.fillData({ 点数: '3' });
    expect(element.getText()).toBe('1 2 ③ 4');
  });

  test('同名の名前付き範囲すべてに反映する', () => {
    const schema = { version: 1, fields: [{ name: '氏名', type: 'string', description: '' }] };
    const a = makeTextNamedRange('x', '氏名');
    const b = makeTextNamedRange('y', '氏名');
    const { ctx } = load({
      namedRanges: [a.namedRange, b.namedRange],
      documentProperties: { [KEY]: JSON.stringify(schema) },
    });

    const msg = ctx.fillData({ 氏名: '共通' });
    expect(a.element.getText()).toBe('共通');
    expect(b.element.getText()).toBe('共通');
    expect(msg).toBe('2個の範囲に記入しました。');
  });

  test('変化が無ければ書き込まない', () => {
    const schema = { version: 1, fields: [{ name: '氏名', type: 'string', description: '' }] };
    const { namedRange, element } = makeTextNamedRange('既存', '氏名');
    const { ctx } = load({
      namedRanges: [namedRange],
      documentProperties: { [KEY]: JSON.stringify(schema) },
    });

    // 空入力は現在のテキストを保持 → 変化なし
    const msg = ctx.fillData({ 氏名: '' });
    expect(element.deleteText).not.toHaveBeenCalled();
    expect(msg).toBe('0個の範囲に記入しました。');
  });
});
