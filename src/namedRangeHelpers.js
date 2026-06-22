// 名前付き範囲のテキスト読み取り・書き込み境界の算出に使う純粋ヘルパー群。
// GAS の API には直接依存させず、入力と出力だけで完結させて単体テストしやすくしている
// （GAS では全 .js がグローバルスコープを共有するため、ここで宣言した関数は コード.js から
// そのまま参照できる。module.exports は使わない）。

// 名前付き範囲（や選択範囲）を構成する RangeElement 群から、対象テキストを連結して返す。
// 部分選択の要素はそのオフセット範囲だけを切り出す。テキストを持たない要素（画像など）は読み飛ばす。
function extractTextFromRangeElements(rangeElements) {
  if (!rangeElements) {
    return '';
  }
  let text = '';
  for (let i = 0; i < rangeElements.length; i++) {
    const rangeElement = rangeElements[i];
    const element = rangeElement.getElement();

    // getText を持たない要素（インライン画像・水平線など）はテキスト化できないので無視する
    if (!element || typeof element.getText !== 'function') {
      continue;
    }
    const fullText = element.getText();
    if (rangeElement.isPartial()) {
      // getEndOffsetInclusive は「含む」末尾位置なので +1 して substring に渡す
      text += fullText.substring(
        rangeElement.getStartOffset(),
        rangeElement.getEndOffsetInclusive() + 1
      );
    } else {
      text += fullText;
    }
  }
  return text;
}

// RangeElement が指すテキストのうち、書き換え対象となる開始・終了オフセット（両端含む）を求める。
// 部分選択ならそのオフセット範囲を、要素全体ならテキスト全体（0〜length-1）を返す。
// 対象テキストが空（length が 0 以下）の場合は null を返す。
function getRangeElementBounds(rangeElement, textLength) {
  if (rangeElement.isPartial()) {
    return {
      start: rangeElement.getStartOffset(),
      end: rangeElement.getEndOffsetInclusive(),
    };
  }
  if (textLength <= 0) {
    return null;
  }
  return { start: 0, end: textLength - 1 };
}

// 名前付き範囲オブジェクトの配列から、名前の一覧を重複なしで返す（順序は保持）。
function getNamedRangeNames(namedRanges) {
  const names = [];
  const seen = {};
  if (!namedRanges) {
    return names;
  }
  for (let i = 0; i < namedRanges.length; i++) {
    const name = namedRanges[i].getName();
    if (typeof name === 'string' && name.length > 0 && !seen[name]) {
      seen[name] = true;
      names.push(name);
    }
  }
  return names;
}
