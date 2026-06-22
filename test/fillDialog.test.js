'use strict';

const { loadDialog } = require('./helpers/loadDialog');

// 保留中のタイマー（成功ハンドラの close は setTimeout 経由で発火する）を消化するまで待つ。
function flush() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

// fillData 呼び出しを runState.calls から取り出す。
function fillCall(runState) {
  return runState.calls.filter((c) => c.method === 'fillData').pop();
}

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

describe('renderFields', () => {
  test('文字列はテキスト入力、選択はプルダウンを生成する', () => {
    const { window } = loadDialog('FillDialog.html');
    window.renderFields(schema);

    const inputs = window.document.querySelectorAll('[data-field]');
    expect(inputs.length).toBe(2);

    const name = window.document.querySelector('[data-field="氏名"]');
    expect(name.tagName).toBe('INPUT');

    const select = window.document.querySelector('[data-field="有無"]');
    expect(select.tagName).toBe('SELECT');
    // 先頭の「（未選択）」＋ 2 つの選択肢
    expect(select.querySelectorAll('option').length).toBe(3);
  });

  test('フィールドが無ければ案内を表示し送信ボタンを無効化する', () => {
    const { window } = loadDialog('FillDialog.html');
    window.renderFields({ version: 1, fields: [] });
    expect(window.document.getElementById('empty').style.display).toBe('block');
    expect(window.document.getElementById('submitBtn').disabled).toBe(true);
  });
});

describe('collectValues', () => {
  test('入力値を { フィールド名: 値 } で集める', () => {
    const { window } = loadDialog('FillDialog.html');
    window.renderFields(schema);
    window.document.querySelector('[data-field="氏名"]').value = '田中';
    window.document.querySelector('[data-field="有無"]').value = '無';

    expect(window.collectValues()).toEqual({ 氏名: '田中', 有無: '無' });
  });
});

describe('submitFill', () => {
  test('収集した値を fillData へ送り、成功時に閉じる', async () => {
    const { window, runState } = loadDialog('FillDialog.html', {
      serverMethods: {
        fillData: (args, state) => state.successHandler('1個の範囲に記入しました。'),
      },
    });
    window.renderFields(schema);
    window.document.querySelector('[data-field="氏名"]').value = '田中';

    window.submitFill();
    await flush();

    const call = fillCall(runState);
    expect(call.args[0]).toEqual({ 氏名: '田中', 有無: '' });
    expect(window.document.getElementById('status').innerText).toBe('1個の範囲に記入しました。');
    expect(window.google.script.host.close).toHaveBeenCalledTimes(1);
  });

  test('失敗時はエラーを表示しボタンを再有効化する', async () => {
    const { window } = loadDialog('FillDialog.html', {
      serverMethods: {
        fillData: (args, state) => state.failureHandler(new Error('反映に失敗')),
      },
    });
    window.renderFields(schema);

    window.submitFill();
    await flush();

    expect(window.document.getElementById('status').innerText).toBe('エラー: 反映に失敗');
    expect(window.document.getElementById('submitBtn').disabled).toBe(false);
  });
});

describe('autoFillFromDesign', () => {
  test('未実装の案内を表示する（ロードマップ）', () => {
    const { window } = loadDialog('FillDialog.html');
    window.autoFillFromDesign();
    expect(window.document.getElementById('status').innerText).toContain('準備中');
  });
});
