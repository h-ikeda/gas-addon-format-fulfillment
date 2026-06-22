'use strict';

const { loadGasScript } = require('./helpers/loadGasScript');

const ctx = loadGasScript({});

// テスト用の RangeElement（テキスト要素を1つ持つ）を組み立てる。
function rangeElement(text, partial, startOffset, endOffsetInclusive) {
  return {
    getElement: () => ({ getText: () => text }),
    isPartial: () => !!partial,
    getStartOffset: () => startOffset,
    getEndOffsetInclusive: () => endOffsetInclusive,
  };
}

describe('extractTextFromRangeElements', () => {
  test('null の場合は空文字を返す', () => {
    expect(ctx.extractTextFromRangeElements(null)).toBe('');
  });

  test('要素全体が対象ならテキスト全体を返す', () => {
    expect(ctx.extractTextFromRangeElements([rangeElement('Hello', false)])).toBe('Hello');
  });

  test('部分選択の場合はオフセット範囲のテキストを返す', () => {
    expect(ctx.extractTextFromRangeElements([rangeElement('Hello World', true, 6, 10)])).toBe('World');
  });

  test('複数の要素を連結する', () => {
    expect(
      ctx.extractTextFromRangeElements([rangeElement('Foo', false), rangeElement('Bar', false)])
    ).toBe('FooBar');
  });

  test('テキストを取得できない要素は読み飛ばす', () => {
    const image = { getElement: () => ({}), isPartial: () => false };
    expect(ctx.extractTextFromRangeElements([rangeElement('Foo', false), image])).toBe('Foo');
  });
});

describe('getRangeElementBounds', () => {
  test('部分選択はオフセット範囲を返す', () => {
    const re = rangeElement('x', true, 2, 5);
    expect(ctx.getRangeElementBounds(re, 10)).toEqual({ start: 2, end: 5 });
  });

  test('要素全体は 0〜length-1 を返す', () => {
    const re = rangeElement('x', false);
    expect(ctx.getRangeElementBounds(re, 5)).toEqual({ start: 0, end: 4 });
  });

  test('テキストが空なら null を返す', () => {
    const re = rangeElement('', false);
    expect(ctx.getRangeElementBounds(re, 0)).toBeNull();
  });
});

describe('getNamedRangeNames', () => {
  const named = (name) => ({ getName: () => name });

  test('名前を重複なく順序を保って返す', () => {
    const ranges = [named('a'), named('b'), named('a'), named('c')];
    expect(ctx.getNamedRangeNames(ranges)).toEqual(['a', 'b', 'c']);
  });

  test('空配列・null は空配列を返す', () => {
    expect(ctx.getNamedRangeNames([])).toEqual([]);
    expect(ctx.getNamedRangeNames(null)).toEqual([]);
  });
});
