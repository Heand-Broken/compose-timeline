/** 时间线事件的本地持久化。所有数据留在本机 chrome.storage.local。 */
import type { CalEvent } from './event-parser';
import { dateInputOf } from './event-parser';

export interface TimelineEvent {
  id: string;
  title: string;
  /** input[type=date] 形式；空串表示日期未知。 */
  date: string;
  /** 页面给出的原始日期文字，保留供核对。 */
  dateRaw: string;
  endDate: string;
  location: string;
  description: string;
  url: string;
  host: string;
  siteName: string;
  addedAt: number;
  enabled: boolean;
  /** 结构化数据给出的日期视为已确认；推断或缺失的日期需用户确认。 */
  confirmed: boolean;
  source: CalEvent['source'];
  /** 页面文本里扫到的日期片段，仅作提示。 */
  candidates: string[];
}

export type SortMode = 'date-asc' | 'date-desc' | 'manual';

export interface DocState {
  title: string;
  events: TimelineEvent[];
  sortMode: SortMode;
  includeToc: boolean;
  includeSources: boolean;
  updatedAt: number;
}

const KEY = 'compose-timeline-doc';
const EMPTY: DocState = {
  title: '',
  events: [],
  sortMode: 'date-asc',
  includeToc: true,
  includeSources: true,
  updatedAt: 0,
};

export async function getDoc(): Promise<DocState> {
  const got = await chrome.storage.local.get(KEY);
  const raw = got[KEY] as Partial<DocState> | undefined;
  if (!raw || !Array.isArray(raw.events)) return { ...EMPTY, events: [] };
  return { ...EMPTY, ...raw, events: raw.events };
}

export async function saveDoc(state: DocState): Promise<DocState> {
  const next = { ...state, updatedAt: Date.now() };
  await chrome.storage.local.set({ [KEY]: next });
  return next;
}

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeUrl(url: string): string {
  if (!url) return '';
  try {
    const u = new URL(url);
    u.hash = '';
    for (const k of Array.from(u.searchParams.keys())) {
      if (/^(utm_|fbclid|gclid|ref$|source$|tracking$)/i.test(k)) u.searchParams.delete(k);
    }
    u.searchParams.sort();
    return `${u.origin}${u.pathname.replace(/\/$/, '')}${u.search}`;
  } catch {
    return url.replace(/#.*$/, '').replace(/\/$/, '');
  }
}

function eventKey(e: TimelineEvent): string {
  return `${normalizeUrl(e.url)}|${e.title}|${e.date}`;
}

export interface CaptureMeta {
  host: string;
  siteName: string;
  candidates: string[];
}

/** 纯函数：把解析结果转成事件卡并按「URL+标题+日期」去重。内存状态为唯一真源。 */
export function buildEvents(
  parsed: CalEvent[],
  url: string,
  meta: CaptureMeta,
  existing: TimelineEvent[],
): TimelineEvent[] {
  const seen = new Set(existing.map(eventKey));
  const additions: TimelineEvent[] = [];
  for (const e of parsed) {
    const date = dateInputOf(e.start);
    const item: TimelineEvent = {
      id: makeId(),
      title: e.name,
      date,
      dateRaw: e.start?.raw || '',
      endDate: dateInputOf(e.end),
      location: e.location,
      description: e.description,
      url: e.url || url,
      host: meta.host,
      siteName: meta.siteName,
      addedAt: Date.now(),
      enabled: true,
      confirmed: e.source === 'jsonld' && !!date,
      source: e.source,
      candidates: meta.candidates,
    };
    if (seen.has(eventKey(item))) continue;
    seen.add(eventKey(item));
    additions.push(item);
  }
  return additions;
}

/** 兼容旧调用：从 storage 读取后并入。界面代码应使用 buildEvents + saveDoc。 */
export async function addEvents(
  parsed: CalEvent[],
  url: string,
  meta: CaptureMeta,
): Promise<{ state: DocState; added: number }> {
  const cur = await getDoc();
  const additions = buildEvents(parsed, url, meta, cur.events);
  if (!additions.length) return { state: cur, added: 0 };
  return {
    state: await saveDoc({ ...cur, events: [...cur.events, ...additions] }),
    added: additions.length,
  };
}

export async function clearDoc(): Promise<DocState> {
  return saveDoc({ ...EMPTY, events: [] });
}

/** 排序：无日期的事件始终排在末尾，不猜测其位置。 */
export function sortedEvents(state: DocState): TimelineEvent[] {
  const list = state.events.filter((e) => e.enabled);
  if (state.sortMode === 'manual') {
    return [...list.filter((e) => e.date), ...list.filter((e) => !e.date)];
  }
  const sign = state.sortMode === 'date-desc' ? -1 : 1;
  return [...list].sort((a, b) => {
    if (!a.date && !b.date) return 0;
    if (!a.date) return 1;
    if (!b.date) return -1;
    if (a.date === b.date) return 0;
    return (a.date < b.date ? -1 : 1) * sign;
  });
}

export function groupKey(e: TimelineEvent): string {
  return e.date ? e.date.slice(0, 7) : 'pending';
}

export function pendingCount(state: DocState): number {
  return state.events.filter((e) => e.enabled && (!e.date || !e.confirmed)).length;
}
