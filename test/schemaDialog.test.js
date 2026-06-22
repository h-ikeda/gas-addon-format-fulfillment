'use strict';

const { loadDialog } = require('./helpers/loadDialog');

function flush() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function saveCall(runState) {
  return runState.calls.filter((c) => c.method === 'saveSchema').pop();
}

const schema = {
  version: 1,
  fields: [
    { name: '氏名', type: 'string', description: '申請者' },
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

describe('renderSchema', () => {
  test('各フィールドにタイプ選択・説明・選択肢を描画する', () => {
    const { window } = loadDialog('SchemaDialog.html');
    window.renderSchema(schema);

    const blocks = window.document.querySelectorAll('.field[data-field]');
    expect(blocks.length).toBe(2);

    const nameBlock = window.document.querySelector('.field[data-field="氏名"]');
    expect(nameBlock.querySelector('.type-select').value).toBe('string');
    // 文字列タイプは選択肢エディタを隠す
    expect(nameBlock.querySelector('.options').style.display).toBe('none');

    const selBlock = window.document.querySelector('.field[data-field="有無"]');
    expect(selBlock.querySelector('.type-select').value).toBe('selection');
    expect(selBlock.querySelector('.options').style.display).toBe('block');
    expect(selBlock.querySelectorAll('.option-row').length).toBe(2);
  });
});

describe('collectSchema', () => {
  test('UI からスキーマを組み立てる', () => {
    const { window } = loadDialog('SchemaDialog.html');
    window.renderSchema(schema);

    expect(window.collectSchema()).toEqual(schema);
  });

  test('値が空の選択肢行は無視する', () => {
    const { window } = loadDialog('SchemaDialog.html');
    window.renderSchema({
      version: 1,
      fields: [
        {
          name: 's',
          type: 'selection',
          description: '',
          options: [{ value: '', off: '', on: '' }],
        },
      ],
    });

    expect(window.collectSchema().fields[0].options).toEqual([]);
  });
});

describe('type 切り替え', () => {
  test('選択→文字列に変えると選択肢エディタが隠れる', () => {
    const { window } = loadDialog('SchemaDialog.html');
    window.renderSchema(schema);

    const selBlock = window.document.querySelector('.field[data-field="有無"]');
    const typeSelect = selBlock.querySelector('.type-select');
    typeSelect.value = 'string';
    typeSelect.dispatchEvent(new window.Event('change'));

    expect(selBlock.querySelector('.options').style.display).toBe('none');
  });
});

describe('submitSchema', () => {
  test('組み立てたスキーマを saveSchema へ送り、成功時に閉じる', async () => {
    const { window, runState } = loadDialog('SchemaDialog.html', {
      serverMethods: {
        saveSchema: (args, state) => state.successHandler('雛形を保存しました。'),
      },
    });
    window.renderSchema(schema);

    window.submitSchema();
    await flush();

    expect(saveCall(runState).args[0]).toEqual(schema);
    expect(window.document.getElementById('status').innerText).toBe('雛形を保存しました。');
    expect(window.google.script.host.close).toHaveBeenCalledTimes(1);
  });
});
