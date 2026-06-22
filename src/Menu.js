/**
 * アドオンのエントリーポイントとメニュー定義。
 *
 * ドキュメントを開いたとき、拡張機能メニューに本アドオンの項目を追加する。
 */

/**
 * ドキュメントを開いたときに呼ばれる。拡張機能メニューを構築する。
 *
 * @param {GoogleAppsScript.Events.DocsOnOpen} e イベントオブジェクト
 */
function onOpen(e) {
  DocumentApp.getUi()
    .createAddonMenu()
    .addItem('雛形にデータを記入', 'showFillDialog')
    .addItem('雛形を設定', 'showConfigSidebar')
    .addToUi();
}

/**
 * アドオンをインストールした直後に呼ばれる。
 *
 * @param {GoogleAppsScript.Events.AddonOnInstall} e イベントオブジェクト
 */
function onInstall(e) {
  onOpen(e);
}

/**
 * 「雛形を設定」: スキーマ定義用のサイドバーを表示する。
 */
function showConfigSidebar() {
  const html = HtmlService.createHtmlOutputFromFile('ConfigSidebar')
    .setTitle('雛形を設定');
  DocumentApp.getUi().showSidebar(html);
}

/**
 * 「雛形にデータを記入」: 入力フォームのダイアログを表示する。
 */
function showFillDialog() {
  const schema = getTemplateSchema();
  if (!schema.fields || Object.keys(schema.fields).length === 0) {
    DocumentApp.getUi().alert(
      '雛形が未設定です',
      '先に「雛形を設定」からフィールドを定義してください。',
      DocumentApp.getUi().ButtonSet.OK
    );
    return;
  }
  const html = HtmlService.createHtmlOutputFromFile('FillDialog')
    .setWidth(420)
    .setHeight(560);
  DocumentApp.getUi().showModalDialog(html, '雛形にデータを記入');
}
