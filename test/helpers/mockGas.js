'use strict';

// コード.js が利用する Google Apps Script のグローバル API を再現する軽量モック群。
// jest.fn() で各呼び出しを記録し、テストから引数・呼び出し回数を検証できるようにする。

// テキスト要素のモック。editAsText は自身を返し、テキスト編集（insertText / deleteText）と
// getText を備える。insertText / deleteText は内部のテキストを実際に書き換えて getText に反映する
// （流し込みでの置き換えをテストで検証できるようにするため）。
function makeTextElement(text) {
  let current = text;
  const element = {
    getText: jest.fn(() => current),
    editAsText: jest.fn(() => element),
    insertText: jest.fn((offset, s) => {
      current = current.slice(0, offset) + s + current.slice(offset);
      return element;
    }),
    deleteText: jest.fn((start, endInclusive) => {
      current = current.slice(0, start) + current.slice(endInclusive + 1);
      return element;
    }),
  };
  return element;
}

// 名前付き範囲を構成する RangeElement のモック。element は makeTextElement 等。
function makeNamedRangeElement(element, partial, startOffset, endOffsetInclusive) {
  return {
    getElement: jest.fn(() => element),
    isPartial: jest.fn(() => !!partial),
    getStartOffset: jest.fn(() => startOffset || 0),
    getEndOffsetInclusive: jest.fn(() => endOffsetInclusive),
  };
}

// 名前付き範囲（NamedRange）のモック。getName() で名前、
// getRange().getRangeElements() で構成要素を返す。
function makeNamedRange(rangeElements, name) {
  const range = { getRangeElements: jest.fn(() => rangeElements) };
  return {
    getName: jest.fn(() => (name == null ? 'range' : name)),
    getRange: jest.fn(() => range),
    _range: range,
  };
}

// テキスト要素を1つだけ含む名前付き範囲（要素全体を対象）を作る簡易ヘルパー。
function makeTextNamedRange(text, name) {
  const element = makeTextElement(text);
  const namedRange = makeNamedRange([makeNamedRangeElement(element, false)], name);
  return { namedRange, element };
}

/**
 * GAS 環境一式を生成する。
 *
 * options:
 *   namedRanges          ドキュメント内の名前付き範囲（NamedRange モックの配列）
 *   documentProperties   DocumentProperties の初期内容（{ key: value }）
 */
function createGasEnv(options) {
  const opts = options || {};
  const namedRanges = opts.namedRanges || [];

  const doc = {
    getNamedRanges: jest.fn(() => namedRanges),
  };

  // UI / メニュー。チェーン呼び出しを再現する。
  const menu = {
    addItem: jest.fn(() => menu),
    addToUi: jest.fn(() => menu),
  };
  const ui = {
    createAddonMenu: jest.fn(() => menu),
    showModalDialog: jest.fn(),
    alert: jest.fn(),
  };

  const DocumentApp = {
    getActiveDocument: jest.fn(() => doc),
    getUi: jest.fn(() => ui),
  };

  // HtmlService。setter はチェーンのため自身を返す。
  const htmlOutput = {
    setWidth: jest.fn(() => htmlOutput),
    setHeight: jest.fn(() => htmlOutput),
    setTitle: jest.fn(() => htmlOutput),
    getContent: jest.fn(() => '<included-content>'),
  };
  const template = {
    evaluate: jest.fn(() => htmlOutput),
  };
  const HtmlService = {
    createTemplateFromFile: jest.fn(() => template),
    createHtmlOutputFromFile: jest.fn(() => htmlOutput),
  };

  // PropertiesService。内部ストアを介して get / set / delete を再現する。
  const propsStore = opts.documentProperties || {};
  const documentProperties = {
    getProperty: jest.fn((key) => (key in propsStore ? propsStore[key] : null)),
    setProperty: jest.fn((key, value) => {
      propsStore[key] = value;
      return documentProperties;
    }),
    deleteProperty: jest.fn((key) => {
      delete propsStore[key];
      return documentProperties;
    }),
  };
  const PropertiesService = {
    getDocumentProperties: jest.fn(() => documentProperties),
  };

  const globals = { DocumentApp, HtmlService, PropertiesService };

  return {
    globals,
    doc,
    namedRanges,
    menu,
    ui,
    htmlOutput,
    template,
    documentProperties,
    propsStore,
  };
}

module.exports = {
  createGasEnv,
  makeTextElement,
  makeNamedRange,
  makeNamedRangeElement,
  makeTextNamedRange,
};
