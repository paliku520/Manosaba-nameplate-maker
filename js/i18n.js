/* ============================================================
 * i18n.js — 纯静态名片合成器的多语言文案
 *
 * 文案取自主项目 i18n/common/{zh_CN,ja_JP,en_US}.yaml 的 np 段，
 * 并为纯静态版补充了加载状态、页脚等文案。
 * ============================================================ */
(function () {
  'use strict';

  const LANG_META = {
    zh_CN: { htmlLang: 'zh-CN' },
    ja_JP: { htmlLang: 'ja-JP' },
    en_US: { htmlLang: 'en-US' },
  };

  const DICT = {
    zh_CN: {
      'np.page_title': '魔法少女的魔女审判 · 名片合成',
      'np.game_title': '魔法少女的魔女审判',
      'np.title': '名片合成',
      'np.desc': '按游戏内规则合成角色名片：姓氏首字用大字号、名字首字用中字号、其余字用小字号。',
      'np.surname': '姓氏',
      'np.surname_ph': '例如：樱羽',
      'np.given': '名字',
      'np.given_ph': '例如：艾玛',
      'np.name_example': '示例：樱羽 艾玛',
      'np.font': '字体',
      'np.font_auto': '自动',
      'np.font_hint': '「自动」按语言选字体（当前 {font}），也可手动指定。',
      'np.font_hint_manual': '当前使用 {font}；选「自动」可跟随语言。',
      'np.cache_status': '已缓存 {size}',
      'np.cache_none': '尚未缓存',
      'np.cache_unavailable': '缓存不可用 · 浏览器缓存兜底',
      'np.cache_fallback': '缓存失败 · 已兜底加载',
      'np.cache_clear': '清除',
      'np.cache_cleared': '字体缓存已清除，下次打开会重新下载',
      'np.cache_clear_failed': '清除缓存失败：{msg}',
      'np.info_title': '更多信息',
      'np.info_close': '关闭',
      'np.info_btn': '帮助与关于',
      'np.info_tab_license': '开源协议',
      'np.info_tab_settings': '设置',
      'np.info_tab_help': '帮助',
      'np.info_tab_about': '关于',
      'np.info_license_intro': '本项目源代码遵循 MIT License 开源协议。',
      'np.info_license_note': 'MIT License 仅覆盖源代码；游戏底板、字体与标题图等素材版权归原作者所有，请勿再分发。',
      'np.info_view_license': '查看 LICENSE 文件 ↗',
      'np.info_settings_intro': '这里的设置是补充项，主界面上的语言、主题、字体与首字颜色设置均保持不变。',
      'np.info_cache_title': '字体缓存',
      'np.info_cache_hint': '清除后当前页面仍可正常出图，下次打开会重新下载字体。',
      'np.info_help_1': '填写姓氏与名字（各最多 16 个字符）。',
      'np.info_help_2': '字体默认「自动」：中文用 SourceHanSerifSC，其他语言用 TsukushiMincho，也可手动指定。',
      'np.info_help_3': '按需选择首字颜色，不选则跟随正文颜色。',
      'np.info_help_4': '点击「生成预览」，再保存或复制 PNG。',
      'np.info_help_shortcut': '快捷键：Ctrl（macOS 为 ⌘）+ Enter 生成预览。',
      'np.info_help_dirty': '修改姓名、字体或颜色后，需要重新点击「生成预览」。',
      'np.info_help_cache': '字体首次下载后会缓存到本地；缓存不可用时会自动回退，不影响出图。',
      'np.info_about_author': '作者：paliku520',
      'np.info_about_repo': '作者仓库 ↗',
      'np.info_about_origin': '原项目（桌面版）↗',
      'np.info_about_bili': 'B 站主页 ↗',
      'np.info_about_site': '在线演示 ↗',
      'np.info_about_note': '本工具为非官方同人作品，仅供学习交流与本地合成导出使用，请勿用于商业用途。',
      'np.font_loading': '正在加载字体…',
      'np.font_ready': '字体已就绪',
      'np.no_font': '未选择字体',
      'np.fonts_empty': '未找到可用字体',
      'np.color_default': '跟随文字颜色',
      'np.color_input_hint': '颜色框支持 #RGB、#RRGGBB、rgb(r,g,b) 或 R,G,B 写法；也可用下方的 R/G/B 数值框精确调整。',
      'np.head_color': '首字颜色',
      'np.palette': '角色主题色',
      'np.generate': '生成预览',
      'np.rendering': '正在生成…',
      'np.empty_preview': '填写姓名后点击「生成预览」',
      'np.save': '保存 PNG',
      'np.copy': '复制 PNG',
      'np.copied': '已复制到剪贴板',
      'np.copy_failed': '复制失败：{msg}',
      'np.copy_unsupported': '当前浏览器不支持复制图片，请使用「保存 PNG」',
      'np.size': '尺寸 {w} × {h}',
      'np.saved': '名片已保存',
      'np.save_failed': '保存失败：{msg}',
      'np.render_failed': '渲染失败：{msg}',
      'np.nothing_to_save': '请先生成预览',
      'np.lang_label': '语言',
      'np.theme_light': '切换到浅色模式',
      'np.theme_dark': '切换到深色模式',
      'np.cancel': '取消',
      'np.confirm': '确定',
      'np.loading_assets': '正在加载底板与字体…',
      'np.base_failed': '底板加载失败：{msg}',
      'np.fonts_failed': '没有可用字体，请确认 assets/fonts 中的字体文件存在。',
      'np.generate_hint': '修改姓名、字体或颜色后，请重新点击「生成预览」。',
      'np.preview_alt': '名片预览',
      'np.disclaimer': '排版参数解析自游戏文件，但不保证与游戏原作 100% 完全一致。',
      'np.footer_title': '免责声明',
      'np.footer_note': '本工具为非官方同人工具，仅供学习交流与本地合成导出使用，请勿用于商业用途。',
      'np.copyright': '© 2024 Re,AER LLC. / Acacia — 游戏名称、角色与素材版权归原作者所有。',
      'np.license': '遵循MIT License开源协议',
      'np.license_title': '查看 MIT License 全文',
      'np.repository': 'GitHub · paliku520/Manosaba-nameplate-maker',
      'np.repository_title': '在 GitHub 打开本项目仓库',
      'np.layout_note': '底板 601 × 289 · 基准字号 136',
    },

    ja_JP: {
      'np.page_title': '魔法少女ノ魔女裁判 · 名刺合成',
      'np.game_title': '魔法少女ノ魔女裁判',
      'np.title': '名刺合成',
      'np.desc': 'ゲーム内と同じルールでキャラクター名刺を合成します（姓の1字目＝大、名の1字目＝中、残り＝小）。',
      'np.surname': '姓',
      'np.surname_ph': '例：桜羽',
      'np.given': '名前',
      'np.given_ph': '例：エマ',
      'np.name_example': '例：桜羽 エマ',
      'np.font': 'フォント',
      'np.font_auto': '自動',
      'np.font_hint': '「自動」は言語に合わせて選択（現在 {font}）。手動指定もできます。',
      'np.font_hint_manual': '現在 {font}。「自動」で言語に追従します。',
      'np.cache_status': 'キャッシュ済み {size}',
      'np.cache_none': '未キャッシュ',
      'np.cache_unavailable': 'キャッシュ不可 · ブラウザキャッシュで代替',
      'np.cache_fallback': 'キャッシュ失敗 · 代替読み込み',
      'np.cache_clear': '削除',
      'np.cache_cleared': 'フォントキャッシュを削除しました。次回開くときに再ダウンロードします',
      'np.cache_clear_failed': 'キャッシュの削除に失敗しました: {msg}',
      'np.info_title': '詳細情報',
      'np.info_close': '閉じる',
      'np.info_btn': 'ヘルプと概要',
      'np.info_tab_license': 'ライセンス',
      'np.info_tab_settings': '設定',
      'np.info_tab_help': 'ヘルプ',
      'np.info_tab_about': '概要',
      'np.info_license_intro': '本プロジェクトのソースコードは MIT License の下で公開されています。',
      'np.info_license_note': 'MIT License はソースコードのみに適用されます。底板・フォント・タイトル画像などの素材は原作者に帰属し、再配布しないでください。',
      'np.info_view_license': 'LICENSE を見る ↗',
      'np.info_settings_intro': 'ここは補足設定です。言語・テーマ・フォント・1字目の色はメイン画面の設定をそのままご利用ください。',
      'np.info_cache_title': 'フォントキャッシュ',
      'np.info_cache_hint': '削除後も現在のページでは描画できます。次回開くときに再ダウンロードします。',
      'np.info_help_1': '姓と名前を入力します（各 16 文字まで）。',
      'np.info_help_2': 'フォントは既定で「自動」：中国語は SourceHanSerifSC、それ以外は TsukushiMincho。手動指定もできます。',
      'np.info_help_3': '必要に応じて1字目の色を選びます。未選択なら本文と同じ色になります。',
      'np.info_help_4': '「プレビュー生成」を押し、PNG を保存またはコピーします。',
      'np.info_help_shortcut': 'ショートカット：Ctrl（macOS は ⌘）+ Enter で生成。',
      'np.info_help_dirty': '名前・フォント・色を変更したら、もう一度「プレビュー生成」を押してください。',
      'np.info_help_cache': 'フォントは初回ダウンロード後にローカルへキャッシュされます。キャッシュ不可時は自動的に代替読み込みし、描画は続けられます。',
      'np.info_about_author': '作者：paliku520',
      'np.info_about_repo': '作者リポジトリ ↗',
      'np.info_about_origin': '元プロジェクト（デスクトップ版）↗',
      'np.info_about_bili': 'B 站（bilibili）主页 ↗',
      'np.info_about_site': 'オンラインデモ ↗',
      'np.info_about_note': '本ツールは非公式のファンメイド作品です。学習・交流およびローカルでの合成・書き出しにのみご利用ください。営利目的での使用はご遠慮ください。',
      'np.font_loading': 'フォントを読み込み中…',
      'np.font_ready': 'フォントの準備ができました',
      'np.no_font': 'フォント未選択',
      'np.fonts_empty': '利用できるフォントがありません',
      'np.color_default': '文字色に合わせる',
      'np.color_input_hint': 'カラー欄は #RGB、#RRGGBB、rgb(r,g,b)、R,G,B に対応。下の R/G/B 欄で微調整もできます。',
      'np.head_color': '1字目の色',
      'np.palette': 'キャラクターテーマ色',
      'np.generate': 'プレビュー生成',
      'np.rendering': '生成中…',
      'np.empty_preview': '名前を入力して「プレビュー生成」を押してください',
      'np.save': 'PNG を保存',
      'np.copy': 'PNG をコピー',
      'np.copied': 'クリップボードにコピーしました',
      'np.copy_failed': 'コピーに失敗しました: {msg}',
      'np.copy_unsupported': 'このブラウザは画像のコピーに対応していません。「PNG を保存」をご利用ください',
      'np.size': 'サイズ {w} × {h}',
      'np.saved': '名刺を保存しました',
      'np.save_failed': '保存に失敗しました: {msg}',
      'np.render_failed': '描画に失敗しました: {msg}',
      'np.nothing_to_save': '先にプレビューを生成してください',
      'np.lang_label': '言語',
      'np.theme_light': 'ライトモードに切り替え',
      'np.theme_dark': 'ダークモードに切り替え',
      'np.cancel': 'キャンセル',
      'np.confirm': '決定',
      'np.loading_assets': 'ベースとフォントを読み込み中…',
      'np.base_failed': 'ベースの読み込みに失敗しました: {msg}',
      'np.fonts_failed': '利用できるフォントがありません。assets/fonts のフォントファイルを確認してください。',
      'np.generate_hint': '名前・フォント・色を変更したら、もう一度「プレビュー生成」を押してください。',
      'np.preview_alt': '名刺プレビュー',
      'np.disclaimer': '組版パラメータはゲームファイルから解析していますが、原作と 100% 一致することを保証するものではありません。',
      'np.footer_title': '免責事項',
      'np.footer_note': '本ツールは非公式のファンメイドツールです。学習・交流およびローカルでの合成・書き出しにのみご利用ください。営利目的での使用はご遠慮ください。',
      'np.copyright': '© 2024 Re,AER LLC. / Acacia — ゲーム名・キャラクター・素材の権利は原作者に帰属します。',
      'np.license': 'MIT License で公開されています',
      'np.license_title': 'MIT License の全文を表示',
      'np.repository': 'GitHub · paliku520/Manosaba-nameplate-maker',
      'np.repository_title': 'GitHub でこのプロジェクトのリポジトリを開く',
      'np.layout_note': 'ベース 601 × 289 · 基準文字サイズ 136',
    },

    en_US: {
      'np.page_title': 'Magical Girl Witch Trials · Name plate maker',
      'np.game_title': 'Magical Girl Witch Trials',
      'np.title': 'Name plate',
      'np.desc': 'Compose an in-game character name plate: the surname\u2019s first glyph is large, the given name\u2019s first glyph medium, all remaining glyphs small.',
      'np.surname': 'Surname',
      'np.surname_ph': 'e.g. Sakuraba',
      'np.given': 'Given name',
      'np.given_ph': 'e.g. Ema',
      'np.name_example': 'Example: Sakuraba Ema',
      'np.font': 'Font',
      'np.font_auto': 'Auto',
      'np.font_hint': '“Auto” follows the UI language (now {font}); you can pick one manually.',
      'np.font_hint_manual': 'Using {font}; choose “Auto” to follow the language.',
      'np.cache_status': 'Cached {size}',
      'np.cache_none': 'Not cached',
      'np.cache_unavailable': 'Cache unavailable · browser cache fallback',
      'np.cache_fallback': 'Cache failed · fallback active',
      'np.cache_clear': 'Clear',
      'np.cache_cleared': 'Font cache cleared — fonts will be downloaded again next time',
      'np.cache_clear_failed': 'Failed to clear cache: {msg}',
      'np.info_title': 'More information',
      'np.info_close': 'Close',
      'np.info_btn': 'Help & about',
      'np.info_tab_license': 'License',
      'np.info_tab_settings': 'Settings',
      'np.info_tab_help': 'Help',
      'np.info_tab_about': 'About',
      'np.info_license_intro': 'The source code of this project is released under the MIT License.',
      'np.info_license_note': 'The MIT License covers source code only. Game assets (base plate, fonts, title images) belong to their original owners and must not be redistributed.',
      'np.info_view_license': 'View LICENSE ↗',
      'np.info_settings_intro': 'These are supplementary settings. Language, theme, font and first-glyph colour remain on the main screen.',
      'np.info_cache_title': 'Font cache',
      'np.info_cache_hint': 'After clearing, this page still works; fonts will be downloaded again next time.',
      'np.info_help_1': 'Enter a surname and given name (up to 16 characters each).',
      'np.info_help_2': 'Font defaults to “Auto”: Chinese uses SourceHanSerifSC, all other languages use TsukushiMincho. You can pick one manually.',
      'np.info_help_3': 'Optionally pick a first-glyph colour; otherwise it follows the text colour.',
      'np.info_help_4': 'Click “Generate preview”, then save or copy the PNG.',
      'np.info_help_shortcut': 'Shortcut: Ctrl (⌘ on macOS) + Enter to generate.',
      'np.info_help_dirty': 'Click “Generate preview” again after changing the name, font or colour.',
      'np.info_help_cache': 'Fonts are cached locally after the first download. If caching is unavailable, loading falls back automatically and rendering still works.',
      'np.info_about_author': 'Author: paliku520',
      'np.info_about_repo': 'Author repository ↗',
      'np.info_about_origin': 'Original project (desktop) ↗',
      'np.info_about_bili': 'Bilibili profile ↗',
      'np.info_about_site': 'Live demo ↗',
      'np.info_about_note': 'This is an unofficial fan tool, for learning, exchange and local composition/export only. Please do not use it commercially.',
      'np.font_loading': 'Loading fonts…',
      'np.font_ready': 'Fonts ready',
      'np.no_font': 'No font selected',
      'np.fonts_empty': 'No usable font found',
      'np.color_default': 'Follow text colour',
      'np.color_input_hint': 'Accepts #RGB, #RRGGBB, rgb(r,g,b) or R,G,B — or fine-tune with the R/G/B fields below.',
      'np.head_color': 'First glyph colour',
      'np.palette': 'Character theme colours',
      'np.generate': 'Generate preview',
      'np.rendering': 'Generating…',
      'np.empty_preview': 'Enter a name and click “Generate preview”',
      'np.save': 'Save PNG',
      'np.copy': 'Copy PNG',
      'np.copied': 'Copied to clipboard',
      'np.copy_failed': 'Copy failed: {msg}',
      'np.copy_unsupported': 'This browser cannot copy images — use “Save PNG” instead.',
      'np.size': 'Size {w} × {h}',
      'np.saved': 'Name plate saved',
      'np.save_failed': 'Save failed: {msg}',
      'np.render_failed': 'Render failed: {msg}',
      'np.nothing_to_save': 'Generate a preview first',
      'np.lang_label': 'Language',
      'np.theme_light': 'Switch to light mode',
      'np.theme_dark': 'Switch to dark mode',
      'np.cancel': 'Cancel',
      'np.confirm': 'OK',
      'np.loading_assets': 'Loading base plate and fonts…',
      'np.base_failed': 'Failed to load the base plate: {msg}',
      'np.fonts_failed': 'No usable font. Check the font files under assets/fonts.',
      'np.generate_hint': 'Click “Generate preview” again after changing the name, font or colour.',
      'np.preview_alt': 'Name plate preview',
      'np.disclaimer': 'Layout parameters are parsed from the game files, but 100% fidelity to the original game is not guaranteed.',
      'np.footer_title': 'Disclaimer',
      'np.footer_note': 'This is an unofficial fan tool, provided for learning, exchange and local composition/export only. Please do not use it commercially.',
      'np.copyright': '© 2024 Re,AER LLC. / Acacia — Game title, characters and assets belong to their respective owners.',
      'np.license': 'Released under the MIT License',
      'np.license_title': 'View the full MIT License',
      'np.repository': 'GitHub · paliku520/Manosaba-nameplate-maker',
      'np.repository_title': 'Open this project on GitHub',
      'np.layout_note': 'Base 601 × 289 · Base font size 136',
    },
  };

  let current = 'zh_CN';

  function has(lang) {
    return Object.prototype.hasOwnProperty.call(DICT, lang);
  }

  function detect() {
    const list = navigator.languages && navigator.languages.length
      ? navigator.languages
      : [navigator.language || ''];
    for (const raw of list) {
      const lang = String(raw || '').toLowerCase();
      if (lang.indexOf('zh') === 0) return 'zh_CN';
      if (lang.indexOf('ja') === 0) return 'ja_JP';
      if (lang.indexOf('en') === 0) return 'en_US';
    }
    return 'zh_CN';
  }

  /** 取文案并替换 {name} 占位符；缺失时回退中文，再回退键名 */
  function t(key, vars) {
    let text = (DICT[current] && DICT[current][key]);
    if (text == null) text = DICT.zh_CN[key];
    if (text == null) text = key;
    if (vars) {
      text = String(text).replace(/\{(\w+)\}/g, (match, name) => (
        vars[name] != null ? String(vars[name]) : match
      ));
    }
    return text;
  }

  function setLang(lang) {
    current = has(lang) ? lang : 'zh_CN';
    return current;
  }

  /** 把 data-i18n / data-i18n-placeholder / data-i18n-title / data-i18n-aria 应用到 DOM */
  function apply(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    scope.querySelectorAll('[data-i18n-title]').forEach((el) => {
      el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
    });
    scope.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
  }

  window.MCE_I18N = {
    languages: Object.keys(DICT),
    detect,
    setLang,
    t,
    apply,
    get lang() { return current; },
    get htmlLang() { return LANG_META[current].htmlLang; },
  };
})();
