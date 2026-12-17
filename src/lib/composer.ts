/**
 * 时间线汇编器：把事件卡拼成一份按年月分组的可读文档。
 * 纯函数、零网络。日期不明的事件显式进入「日期待确认」分组，绝不猜测位置。
 */
import type { DocState, TimelineEvent } from './store';
import { sortedEvents, groupKey } from './store';
import type { Lang } from './i18n';

export interface NumberedEvent {
  num: number;
  event: TimelineEvent;
}

export interface TimelineGroup {
  key: string;
  label: string;
  events: NumberedEvent[];
}

export interface TimelineModel {
  title: string;
  groups: TimelineGroup[];
  includeToc: boolean;
  includeSources: boolean;
  total: number;
  pending: number;
  lang: Lang;
}

function dateText(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function groupLabel(key: string, lang: Lang): string {
  if (key === 'pending') return lang === 'zh' ? '日期待确认' : 'Date to confirm';
  const [y, m] = key.split('-');
  if (lang === 'zh') return `${y} 年 ${Number(m)} 月`;
  const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${names[Number(m) - 1]} ${y}`;
}

export function buildTimelineModel(state: DocState, lang: Lang): TimelineModel {
  const numbered = sortedEvents(state).map((event, i) => ({ num: i + 1, event }));
  const byGroup = new Map<string, NumberedEvent[]>();
  for (const item of numbered) {
    const key = groupKey(item.event);
    const arr = byGroup.get(key) || [];
    arr.push(item);
    byGroup.set(key, arr);
  }
  const groups: TimelineGroup[] = Array.from(byGroup.entries())
    .sort((a, b) => (a[0] === 'pending' ? 1 : b[0] === 'pending' ? -1 : a[0].localeCompare(b[0])))
    .map(([key, events]) => ({ key, label: groupLabel(key, lang), events }));

  return {
    title: state.title.trim() || (lang === 'zh' ? '未命名时间线' : 'Untitled timeline'),
    groups,
    includeToc: state.includeToc,
    includeSources: state.includeSources,
    total: numbered.length,
    pending: numbered.filter((n) => !n.event.date || !n.event.confirmed).length,
    lang,
  };
}

function sourceLine(item: NumberedEvent, lang: Lang): string {
  const e = item.event;
  const host = e.siteName || e.host || (() => {
    try { return new URL(e.url).hostname; } catch { return 'source'; }
  })();
  const label = e.title || (lang === 'zh' ? '未命名来源' : 'Untitled source');
  const link = e.url ? `[${label}](${e.url})` : label;
  return `[${item.num}] ${link} — ${host} · ${lang === 'zh' ? '采集于' : 'captured'} ${dateText(e.addedAt)}`;
}

export function buildMarkdown(state: DocState, lang: Lang = 'zh'): string {
  const model = buildTimelineModel(state, lang);
  const zh = model.lang === 'zh';
  const out: string[] = [`# ${model.title}`, ''];
  out.push(`> ${zh ? '事件' : 'Events'} ${model.total} · ${zh ? '日期待确认' : 'dates to confirm'} ${model.pending}`, '');

  if (model.includeToc && model.groups.length) {
    out.push(`## ${zh ? '目录' : 'Contents'}`, '');
    model.groups.forEach((g) => out.push(`- [${g.label}](#g-${g.key})`));
    out.push('');
  }

  model.groups.forEach((g) => {
    out.push(`<a id="g-${g.key}"></a>`, '', `## ${g.label}`, '');
    g.events.forEach(({ event: e, num }) => {
      const unconfirmed = !e.date || !e.confirmed;
      const datePart = e.date || (zh ? '日期待确认' : 'Date to confirm');
      const mark = unconfirmed ? ` *(${zh ? '日期待确认' : 'date to confirm'})*` : '';
      out.push(`### ${datePart} · ${e.title}${mark}`, '');
      const detail: string[] = [];
      if (e.dateRaw && e.dateRaw !== e.date) detail.push(`${zh ? '原文日期' : 'Date in source'}：${e.dateRaw}`);
      if (e.endDate) detail.push(`${zh ? '结束' : 'End'}：${e.endDate}`);
      if (e.location) detail.push(`${zh ? '地点' : 'Location'}：${e.location}`);
      if (detail.length) out.push(detail.join(' · '), '');
      if (e.description) { out.push(e.description, ''); }
      if (model.includeSources) out.push(`> ${zh ? '来源' : 'Source'}：[${num}]`, '');
    });
  });

  if (model.includeSources && model.total) {
    out.push(`## ${zh ? '来源' : 'Sources'}`, '');
    model.groups.forEach((g) => g.events.forEach((item) => out.push(sourceLine(item, model.lang), '')));
  }

  return out.join('\n').replace(/\n{4,}/g, '\n\n\n').trim() + '\n';
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function escAttr(s: string): string {
  return escHtml(s).replace(/'/g, '&#39;');
}
function withBreaks(s: string): string {
  return escHtml(s).replace(/\r?\n/g, '<br>');
}

export function buildHtml(state: DocState, lang: Lang = 'zh'): string {
  const model = buildTimelineModel(state, lang);
  const zh = model.lang === 'zh';
  const toc = model.includeToc && model.groups.length
    ? `<nav class="toc"><h2>${zh ? '目录' : 'Contents'}</h2><ul>${model.groups
        .map((g) => `<li><a href="#g-${escAttr(g.key)}">${escHtml(g.label)}</a></li>`)
        .join('')}</ul></nav>`
    : '';

  const groups = model.groups.map((g) => {
    const items = g.events.map(({ event: e, num }) => {
      const unconfirmed = !e.date || !e.confirmed;
      const datePart = e.date || (zh ? '日期待确认' : 'Date to confirm');
      const detail: string[] = [];
      if (e.dateRaw && e.dateRaw !== e.date) detail.push(`${zh ? '原文日期' : 'Date in source'}：${e.dateRaw}`);
      if (e.endDate) detail.push(`${zh ? '结束' : 'End'}：${e.endDate}`);
      if (e.location) detail.push(`${zh ? '地点' : 'Location'}：${e.location}`);
      const src = model.includeSources
        ? `<p class="cite">${zh ? '来源' : 'Source'}：<a href="#src-${num}">[${num}]</a></p>`
        : '';
      return `<article class="event${unconfirmed ? ' unconfirmed' : ''}">
        <h3><span class="date">${escHtml(datePart)}</span> · ${escHtml(e.title)}${unconfirmed ? ` <span class="flag">${zh ? '日期待确认' : 'date to confirm'}</span>` : ''}</h3>
        ${detail.length ? `<p class="detail">${escHtml(detail.join(' · '))}</p>` : ''}
        ${e.description ? `<p class="desc">${withBreaks(e.description)}</p>` : ''}
        ${src}
      </article>`;
    }).join('\n');
    return `<section id="g-${escAttr(g.key)}"><h2>${escHtml(g.label)}</h2>${items}</section>`;
  }).join('\n');

  const sources = model.includeSources && model.total
    ? `<section class="sources"><h2>${zh ? '来源' : 'Sources'}</h2><ol>${model.groups
        .flatMap((g) => g.events)
        .map(({ event: e, num }) => {
          const host = escHtml(e.siteName || e.host || '');
          const label = escHtml(e.title || (zh ? '未命名来源' : 'Untitled source'));
          const link = e.url ? `<a href="${escAttr(e.url)}">${label}</a>` : label;
          return `<li id="src-${num}">${link}${host ? ` — ${host}` : ''} · ${zh ? '采集于' : 'captured'} ${dateText(e.addedAt)}</li>`;
        }).join('')}</ol></section>`
    : '';

  return `<!DOCTYPE html>
<html lang="${zh ? 'zh-CN' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(model.title)}</title>
<style>
:root{--ink:#1d2230;--ink2:#545c6e;--line:rgba(29,34,48,.14);--accent:#3358c4;--wash:#f4f6fb;--warn:#9a6a15}
*{box-sizing:border-box}body{margin:0 auto;padding:52px 26px 96px;max-width:780px;color:var(--ink);background:#fff;font:400 16px/1.8 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
h1{font-size:30px;margin:0 0 10px}h2{font-size:21px;margin:40px 0 16px;padding-bottom:7px;border-bottom:1px solid var(--line)}
.sub{color:var(--ink2);font-size:12.5px;margin:0 0 26px}
.toc{background:var(--wash);border-radius:10px;padding:14px 22px;margin-bottom:36px}.toc h2{font-size:14px;margin:0 0 8px;border:0;padding:0}.toc ul{margin:0;padding-left:20px}.toc a{color:var(--accent);text-decoration:none}
.event{position:relative;padding:0 0 18px 22px;margin-left:6px;border-left:2px solid var(--line);break-inside:avoid}
.event::before{content:"";position:absolute;left:-6px;top:6px;width:10px;height:10px;border-radius:50%;background:var(--accent)}
.event.unconfirmed::before{background:var(--warn)}
.event h3{font-size:15px;line-height:1.5;margin:0 0 6px;font-weight:600}.date{color:var(--accent);font-variant-numeric:tabular-nums}
.flag{font-size:11px;color:var(--warn);background:#fbf4e4;border-radius:4px;padding:1px 6px;font-weight:400}
.detail{font-size:12.5px;color:var(--ink2);margin:0 0 6px}.desc{margin:0;white-space:normal}.cite{font-size:12px;color:var(--accent);margin:8px 0 0}
.sources{font-size:12.5px;color:var(--ink2)}.sources li{margin:5px 0;word-break:break-word}.sources a{color:var(--accent)}
@media print{body{padding:0;max-width:none;font-size:11pt}.toc{break-after:page}}
</style></head><body>
<h1>${escHtml(model.title)}</h1>
<p class="sub">${zh ? '事件' : 'Events'} ${model.total} · ${zh ? '日期待确认' : 'dates to confirm'} ${model.pending}</p>
${toc}
${groups}
${sources}
</body></html>`;
}
