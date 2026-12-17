/**
 * 注入到当前标签页的只读读取器。只读页面里已有的结构化数据原文与元信息，
 * 不 fetch、不上传、不改动页面 DOM。日期候选只作为提示，是否采用由用户决定。
 * 执行后把原文挂到 window.__TIMELINE_READER__，由侧边栏读取。
 */

export interface PageData {
  ok: boolean;
  error?: string;
  jsonLd: string[];
  microdataHtml: string;
  og: Record<string, string>;
  domCandidates: string[];
  dateCandidates: string[];
  selection: string;
  host: string;
  siteName: string;
  title: string;
  url: string;
  at: number;
}

const OG_KEYS = [
  'og:title',
  'og:description',
  'og:site_name',
  'og:url',
  'article:published_time',
];

/** 取事件相关容器的 outerHTML 片段，作为 JSON-LD 缺失时的启发式回退材料。 */
function collectDomCandidates(): string[] {
  const keywords = ['event', 'agenda', 'schedule', 'conference', 'meetup', 'timeline', '活动', '日程', '会议', '报名', '发布'];
  const picked: { html: string; el: Element }[] = [];
  let all: Element[];
  try {
    all = Array.from(document.querySelectorAll('[class],[id]'));
  } catch {
    return [];
  }
  for (const el of all) {
    const marker = `${typeof el.className === 'string' ? el.className : ''} ${el.id || ''}`.toLowerCase();
    if (!keywords.some((k) => marker.includes(k))) continue;
    const text = (el.textContent || '').trim();
    if (text.length < 30 || text.length > 20000) continue;
    if (picked.some((p) => p.el.contains(el) || el.contains(p.el))) continue;
    picked.push({ html: el.outerHTML.slice(0, 40000), el });
    if (picked.length >= 8) break;
  }
  return picked.map((p) => p.html);
}

/** 只收集日期片段作为候选提示；不判断哪个是事件日期。 */
function collectDateCandidates(): string[] {
  const text = (document.body?.innerText || '').replace(/\s+/g, ' ');
  const patterns = [
    /\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?(?:\s+\d{1,2}:\d{2})?/g,
    /[A-Za-z]+\s+\d{1,2},?\s+\d{4}(?:\s+\d{1,2}:\d{2}\s*(?:AM|PM)?)?/gi,
  ];
  const out: string[] = [];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const v = m[0].trim();
      if (v.length < 40 && !out.includes(v)) out.push(v);
      if (out.length >= 6) return out;
    }
  }
  return out;
}

function read(): PageData {
  const jsonLd: string[] = [];
  for (const s of Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]'))) {
    const text = (s.textContent || '').trim();
    if (text) jsonLd.push(text.slice(0, 200000));
  }

  const og: Record<string, string> = {};
  for (const key of OG_KEYS) {
    const meta = document.querySelector<HTMLMetaElement>(`meta[property="${key}"], meta[name="${key}"]`);
    const v = meta?.getAttribute('content')?.trim();
    if (v) og[key] = v.slice(0, 2000);
  }

  let microdataHtml = '';
  const node = document.querySelector('[itemtype*="schema.org/Event"]');
  if (node) microdataHtml = node.outerHTML.slice(0, 200000);

  return {
    ok: true,
    jsonLd,
    microdataHtml,
    og,
    domCandidates: collectDomCandidates(),
    dateCandidates: collectDateCandidates(),
    selection: (window.getSelection?.()?.toString() || '').trim().slice(0, 20000),
    host: location.hostname,
    siteName: og['og:site_name'] || location.hostname.replace(/^www\./, ''),
    title: document.title,
    url: location.href,
    at: Date.now(),
  };
}

try {
  (window as unknown as { __TIMELINE_READER__: PageData }).__TIMELINE_READER__ = read();
} catch (err) {
  (window as unknown as { __TIMELINE_READER__: PageData }).__TIMELINE_READER__ = {
    ok: false,
    error: err instanceof Error ? err.message : String(err),
    jsonLd: [], microdataHtml: '', og: {}, domCandidates: [], dateCandidates: [], selection: '',
    host: location.hostname, siteName: location.hostname, title: document.title, url: location.href, at: Date.now(),
  };
}
