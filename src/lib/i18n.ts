export type Lang = 'zh' | 'en';

const DICT = {
  'app.name': { zh: '拾历 Compose', en: 'Compose Timeline' },
  'nav.list': { zh: '时间线', en: 'Timeline' },
  'nav.settings': { zh: '设置', en: 'Settings' },

  'tl.capture': { zh: '采集当前页事件', en: 'Capture event on this page' },
  'tl.capturing': { zh: '采集中…', en: 'Capturing…' },
  'tl.badge.local': { zh: '全部在本地', en: 'All on this device' },
  'tl.badge.noAccount': { zh: '无需账号', en: 'No account' },
  'tl.idle': { zh: '把网页里的事件，排成一条时间线', en: 'Turn events on web pages into one timeline' },
  'tl.idleHint': { zh: '打开带事件的页面点「采集」，或选中一段文字后右键采集。日期不明会明确标出，等你确认，不会猜测。', en: 'Capture a page with event data, or select text and use the right-click menu. Unknown dates are marked for you to confirm — never guessed.' },
  'tl.noEvent': { zh: '这页没读到事件', en: 'No event found on this page' },
  'tl.noEventHint': { zh: '试试选中事件描述文字后右键采集，或在事件卡里手动填写日期。', en: 'Try selecting the event text and capturing it, or fill in the date on a card manually.' },
  'tl.added': { zh: '已加入时间线', en: 'Added to timeline' },
  'tl.duplicate': { zh: '这条事件已在时间线中', en: 'Already in timeline' },
  'tl.words': { zh: '{n} 字', en: '{n} words' },
  'tl.captured': { zh: '采集于 {d}', en: 'Captured {d}' },

  'doc.titleLabel': { zh: '时间线标题', en: 'Timeline title' },
  'doc.titlePlaceholder': { zh: '给这条时间线起个名字', en: 'Name this timeline' },
  'doc.enabled': { zh: '事件 {n} 条', en: '{n} events' },
  'doc.empty': { zh: '还没有事件', en: 'No events yet' },
  'doc.emptyHint': { zh: '采集到的网页事件会变成一张卡片，出现在下面。', en: 'Captured events become cards here.' },
  'doc.up': { zh: '上移', en: 'Move up' },
  'doc.down': { zh: '下移', en: 'Move down' },
  'doc.toggle': { zh: '启用/停用', en: 'Enable or disable' },
  'doc.rename': { zh: '编辑', en: 'Edit' },
  'doc.remove': { zh: '移除', en: 'Remove' },
  'doc.clear': { zh: '清空事件', en: 'Clear events' },
  'doc.clearConfirm': { zh: '确定清空全部事件？此操作不可撤销。', en: 'Clear all events? This cannot be undone.' },

  'evt.date': { zh: '日期', en: 'Date' },
  'evt.dateHint': { zh: '结构化数据给出的日期会自动填入；从正文推得或缺失的日期需要你确认。', en: 'Dates from structured data are filled automatically; inferred or missing dates need your confirmation.' },
  'evt.candidates': { zh: '页面里的日期候选', en: 'Date candidates on the page' },
  'evt.useCandidate': { zh: '用这个日期', en: 'Use this' },
  'evt.noCandidates': { zh: '这页没找到日期候选，可直接在上方填写。', en: 'No candidate found on this page; enter a date above.' },
  'evt.confirm': { zh: '确认日期', en: 'Confirm date' },
  'evt.confirmed': { zh: '日期已确认', en: 'Date confirmed' },
  'evt.pending': { zh: '日期待确认', en: 'Date to confirm' },
  'evt.location': { zh: '地点', en: 'Location' },
  'evt.description': { zh: '描述', en: 'Description' },
  'evt.source': { zh: '来源', en: 'Source' },
  'evt.title': { zh: '事件标题', en: 'Event title' },
  'evt.time': { zh: '时间', en: 'Time' },

  'sort.label': { zh: '排序', en: 'Sort' },
  'sort.asc': { zh: '时间正序', en: 'Oldest first' },
  'sort.desc': { zh: '时间倒序', en: 'Newest first' },
  'sort.manual': { zh: '手动顺序', en: 'Manual' },

  'pane.events': { zh: '事件', en: 'Events' },
  'pane.preview': { zh: '预览', en: 'Preview' },
  'out.preview': { zh: '汇编预览', en: 'Compiled preview' },
  'out.back': { zh: '返回时间线', en: 'Back to timeline' },
  'out.exportMd': { zh: '导出 Markdown', en: 'Export Markdown' },
  'out.exportHtml': { zh: '导出 HTML', en: 'Export HTML' },
  'out.copy': { zh: '复制 Markdown', en: 'Copy Markdown' },
  'out.includeToc': { zh: '包含目录', en: 'Include table of contents' },
  'out.includeSources': { zh: '包含来源清单', en: 'Include source list' },
  'out.emptyExport': { zh: '至少有一条事件才能导出', en: 'Add at least one event before exporting' },
  'out.downloaded': { zh: '已下载', en: 'Downloaded' },
  'out.copied': { zh: '已复制到剪贴板', en: 'Copied to clipboard' },
  'out.previewHint': { zh: '下面是导出内容的预览。', en: 'This is a preview of the exported document.' },
  'list.save': { zh: '保存', en: 'Save' },
  'list.cancel': { zh: '取消', en: 'Cancel' },

  'settings.appearance': { zh: '外观', en: 'Appearance' },
  'settings.theme': { zh: '主题', en: 'Theme' },
  'settings.theme.auto': { zh: '跟随系统', en: 'Follow system' },
  'settings.theme.light': { zh: '浅色', en: 'Light' },
  'settings.theme.sepia': { zh: '米黄', en: 'Sepia' },
  'settings.theme.dark': { zh: '深色', en: 'Dark' },
  'settings.language': { zh: '语言', en: 'Language' },
  'settings.ads': { zh: '广告与赞助', en: 'Ads & sponsorship' },
  'settings.ads.show': { zh: '显示赞助内容', en: 'Show sponsored content' },
  'settings.ads.hint': { zh: '关掉之后功能完全不变。赞助位只出现在扩展界面内。', en: 'Turning this off changes nothing else. Sponsored slots appear only inside the extension.' },
  'settings.about': { zh: '关于', en: 'About' },
  'settings.about.body': { zh: '拾历在你自己的浏览器里完成事件读取、日期确认与时间线汇编。没有服务器，没有账号，没有统计；页面数据不上传，文档只存在本机。结构化数据给出的日期会直接使用；日期缺失或来自正文推断时，会明确标为待确认，由你决定，不自动猜测。', en: 'Compose Timeline reads events, confirms dates and assembles the timeline entirely in your browser. No server, no account, no tracking; page data is never uploaded and your document stays on this device. Dates from structured data are used directly; missing or inferred dates are marked as to-confirm for you to decide — never guessed.' },
  'settings.shortcut': { zh: '快捷键', en: 'Shortcut' },

  'ad.pro.title': { zh: 'Compose Pro 计划中', en: 'Compose Pro is planned' },
  'ad.pro.body': { zh: '更多模板、整站批量采集、站点专属规则。尚未开放购买。', en: 'More templates, site-wide batches, site-specific rules. Not for sale yet.' },
  'ad.pro.cta': { zh: '查看方案', en: 'See the plan' },
  'empty.title': { zh: '这里还空着', en: 'Nothing here yet' },
} as const;

export type TKey = keyof typeof DICT;

export function detectLang(pref: string): Lang {
  if (pref === 'zh' || pref === 'en') return pref;
  return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

export function translator(lang: Lang) {
  return (key: TKey): string => DICT[key]?.[lang] ?? key;
}
