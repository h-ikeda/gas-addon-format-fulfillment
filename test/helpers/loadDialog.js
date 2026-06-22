'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const srcDir = path.resolve(__dirname, '..', '..', 'src');

// GAS のテンプレート展開を再現する。
// 1) <?!= include('X') ?> を X.html の中身に置き換える。
// 2) サーバ側で値が差し込まれる印字スクリプトレット <?= ... ?> はテスト用に空文字へ落とす。
function resolveTemplate(html) {
  return html
    .replace(/<\?!=\s*include\('([^']+)'\)\s*\?>/g, (_, name) =>
      fs.readFileSync(path.join(srcDir, name + '.html'), 'utf8')
    )
    .replace(/<\?=[\s\S]*?\?>/g, '');
}

// ダイアログ HTML を jsdom で読み込み、取り込んだ <script> を実行する。
// google.script.run はソースを変更せずにテストするため、window 上のグローバルを差し替えて制御する。
//
//   htmlFile … 読み込むダイアログ HTML のファイル名（例: 'FillDialog.html'）
//   config.serverMethods … { メソッド名: (args, runState) => void } でサーバ応答を模擬する
//
// google.script.run.<method>(...args) は runState に呼び出しを記録し、config.serverMethods に
// 対応関数があれば実行する（その中で runState.successHandler / failureHandler を呼べる）。
function loadDialog(htmlFile, config) {
  const cfg = config || {};
  const html = resolveTemplate(fs.readFileSync(path.join(srcDir, htmlFile), 'utf8'));
  const dom = new JSDOM(html, { runScripts: 'dangerously' });
  const win = dom.window;

  const runState = { successHandler: null, failureHandler: null, calls: [] };
  const serverMethods = cfg.serverMethods || {};

  // withSuccessHandler / withFailureHandler はチェーン継続のため proxy 自身を返す。
  let runProxy;
  const run = {
    withSuccessHandler(fn) {
      runState.successHandler = fn;
      return runProxy;
    },
    withFailureHandler(fn) {
      runState.failureHandler = fn;
      return runProxy;
    },
  };
  // サーバ関数呼び出しを動的に受ける（任意のメソッド名に対応）。
  const handler = {
    get(target, prop) {
      if (prop in target) {
        return target[prop];
      }
      return function () {
        const args = Array.prototype.slice.call(arguments);
        runState.calls.push({ method: prop, args });
        runState.lastMethod = prop;
        runState.lastArgs = args;
        if (serverMethods[prop]) {
          serverMethods[prop](args, runState);
        }
        return runProxy;
      };
    },
  };
  runProxy = new Proxy(run, handler);

  win.google = {
    script: {
      run: runProxy,
      host: { close: jest.fn() },
    },
  };

  // 成功ハンドラ内の setTimeout(close, ...) は遅延だけスキップし、実行順序は保つ。
  win.setTimeout = (fn) => setTimeout(fn, 0);

  return { dom, window: win, config: cfg, runState };
}

module.exports = { loadDialog };
