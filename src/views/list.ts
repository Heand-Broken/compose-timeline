import type { AppCtx } from '../app';
import { esc } from '../app';
import type { PageData } from '../reader';
import { parseEvents, fromSelection, parseTime, dateInputOf } from '../lib/event-parser';
import {
  getDoc, saveDoc, buildEvents, sortedEvents, pendingCount, clearDoc,
  type DocState, type TimelineEvent, type SortMode,
} from '../lib/store';
import { buildMarkdown, buildHtml } from '../lib/composer';
import { pickAd, dismissAd, trackImpression, trackClick, type AdCreative } from '../lib/ads';

type Pane = 'events' | 'preview';

interface State {
  doc: DocState;
  capturing: boolean;
  pane: Pane;
}

const state: State = {
  doc: { title: '', events: [], sortMode: 'date-asc', includeToc: true, includeSources: true, updatedAt: 0 },
  capturing: false,
  pane: 'events',
};

let editingId: string | null = null;

async function readPage(selectionOnly = false): Promise<{ data: PageData | null; error: string }> {
  const g = globalThis as unknown as { __MOCK_READ__?: (sel?: boolean) => unknown };
  if (g.__MOCK_READ__) return { data: g.__MOCK_READ__(selectionOnly) as PageData, error: '' };

  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id || !tab.url || !/^https?:\/\//.test(tab.url)) return { data: null, error: 'need-tab' };
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['reader.js'] });
    const result = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => (window as unknown as { __TIMELINE_READER__?: unknown }).__TIMELINE_READER__,
    });
    const data = result?.[0]?.result as PageData | undefined;
    if (!data?.ok) return { data: null, error: data?.error || 'read-failed' };
    return { data, error: '' };
  } catch (err) {
    return { data: null, error: err instanceof Error ? err.message : String(err) };
  }
}

function adHtml(ad: AdCreative | null, t: AppCtx['t']): string {
  if (!ad) return '';
  return `<div class="ad-card" data-ad-id="${esc(ad.id)}">
    <button class="ad-close" type="button" data-act="ad-dismiss" title="×">×</button>
    <div class="ad-sponsor">${esc(ad.sponsor)} · ${esc(t('ad.pro.title'))}</div>
    <div class="ad-body">${esc(t('ad.pro.body'))}</div>
    <a class="ad-cta" href="${esc(ad.url)}" target="_blank" rel="noopener">${esc(t('ad.pro.cta'))} →</a>
  </div>`;
}

const SOURCE_BADGE: Record<TimelineEvent['source'], string> = {
  jsonld: 'JSON-LD', og: 'META', dom: 'DOM', selection: 'SELECTION',
};

function eventCardHtml(e: TimelineEvent, idx: number, ctx: AppCtx): string {
  const t = ctx.t;
  const pending = !e.date || !e.confirmed;
  const sourceName = e.siteName || e.host || (() => {
    try { return new URL(e.url).hostname; } catch { return ''; }
  })();
  if (editingId === e.id) {
    return `<div class="event-card is-editing" data-id="${esc(e.id)}">
      <label class="edit-field"><span>${esc(t('evt.title'))}</span><input type="text" data-edit="title" value="${esc(e.title)}" /></label>
      <label class="edit-field"><span>${esc(t('evt.location'))}</span><input type="text" data-edit="location" value="${esc(e.location)}" /></label>
      <label class="edit-field"><span>${esc(t('evt.description'))}</span><textarea data-edit="description" rows="4">${esc(e.description)}</textarea></label>
      <div class="edit-actions">
        <button class="primary-btn" type="button" data-act="save-edit">${esc(t('list.save'))}</button>
        <button class="ghost-btn" type="button" data-act="cancel-edit">${esc(t('list.cancel'))}</button>
      </div>
    </div>`;
  }
  const candidates = (!e.date && e.candidates.length)
    ? `<div class="evt-candidates"><span>${esc(t('evt.candidates'))}</span>${e.candidates.slice(0, 4).map((v) =>
        `<button class="chip" type="button" data-act="candidate" data-value="${esc(v)}">${esc(v)} · ${esc(t('evt.useCandidate'))}</button>`).join('')}</div>`
    : '';
  return `<div class="event-card ${e.enabled ? '' : 'is-disabled'}" data-id="${esc(e.id)}">
    <div class="event-head">
      <span class="event-num">${idx + 1}</span>
      <button class="clip-check" type="button" data-act="toggle" title="${esc(t('doc.toggle'))}">${e.enabled ? '✓' : ''}</button>
      <div class="event-main">
        <div class="event-title">${esc(e.title)}</div>
        <div class="event-meta">${esc(sourceName)} · ${esc(SOURCE_BADGE[e.source])} · ${esc(t('tl.captured', { d: new Date(e.addedAt).toLocaleDateString() }))}</div>
      </div>
      <div class="event-ops">
        <button class="mini-btn" type="button" data-act="edit" title="${esc(t('doc.rename'))}">✎</button>
        <button class="mini-btn" type="button" data-act="up" ${state.doc.sortMode !== 'manual' || idx === 0 ? 'disabled' : ''} title="${esc(t('doc.up'))}">↑</button>
        <button class="mini-btn" type="button" data-act="down" ${state.doc.sortMode !== 'manual' || idx === sortedEvents(state.doc).length - 1 ? 'disabled' : ''} title="${esc(t('doc.down'))}">↓</button>
        <button class="mini-btn danger" type="button" data-act="remove" title="${esc(t('doc.remove'))}">×</button>
      </div>
    </div>
    <div class="event-body">
      <label class="edit-field"><span>${esc(t('evt.date'))}</span><input class="evt-date" type="date" data-date-id="${esc(e.id)}" value="${esc(e.date)}" /></label>
      <div class="date-status ${pending ? 'pending' : 'confirmed'}">
        ${pending ? esc(t('evt.pending')) : esc(t('evt.confirmed'))}
        ${e.dateRaw && e.dateRaw !== e.date ? ` · ${esc(e.dateRaw)}` : ''}
        ${!pending ? '' : `<button class="link-btn" type="button" data-act="confirm" data-id="${esc(e.id)}">${esc(t('evt.confirm'))}</button>`}
      </div>
      ${candidates}
      ${e.location ? `<div class="event-detail">${esc(t('evt.location'))}：${esc(e.location)}</div>` : ''}
      ${e.description ? `<div class="event-desc">${esc(e.description)}</div>` : ''}
      <a class="event-source" href="${esc(e.url)}" target="_blank" rel="noopener">${esc(t('evt.source'))} ↗</a>
    </div>
  </div>`;
}

function eventsPaneHtml(ctx: AppCtx): string {
  const t = ctx.t;
  const list = sortedEvents(state.doc);
  const sorts: Array<{ id: SortMode; label: string }> = [
    { id: 'date-asc', label: t('sort.asc') },
    { id: 'date-desc', label: t('sort.desc') },
    { id: 'manual', label: t('sort.manual') },
  ];
  return `<div class="doc-meta">
      <label class="edit-field"><span>${esc(t('doc.titleLabel'))}</span><input id="doc-title" type="text" placeholder="${esc(t('doc.titlePlaceholder'))}" value="${esc(state.doc.title)}" /></label>
      <div class="doc-stat">${esc(t('doc.enabled', { n: list.length }))} · ${esc(t('evt.pending'))} ${pendingCount(state.doc)}</div>
    </div>
    <div class="sort-row"><span>${esc(t('sort.label'))}</span>${sorts.map((s) =>
      `<button class="chip ${state.doc.sortMode === s.id ? 'is-active' : ''}" type="button" data-sort="${s.id}">${esc(s.label)}</button>`).join('')}</div>
    <div class="event-list">${list.length
      ? list.map((e, i) => eventCardHtml(e, i, ctx)).join('')
      : `<div class="idle"><div class="idle-title">${esc(t('doc.empty'))}</div><div class="idle-hint">${esc(t('tl.idleHint'))}</div></div>`}</div>
    <div class="list-actions">
      <label class="switch-row"><span>${esc(t('out.includeToc'))}</span><input id="opt-toc" type="checkbox" ${state.doc.includeToc ? 'checked' : ''} /></label>
      <label class="switch-row"><span>${esc(t('out.includeSources'))}</span><input id="opt-src" type="checkbox" ${state.doc.includeSources ? 'checked' : ''} /></label>
      <div class="action-row"><button class="primary-btn" type="button" data-act="preview">${esc(t('out.preview'))}</button></div>
      <div class="action-row">
        <button class="ghost-btn" type="button" data-act="export-md">${esc(t('out.exportMd'))}</button>
        <button class="ghost-btn" type="button" data-act="export-html">${esc(t('out.exportHtml'))}</button>
        <button class="ghost-btn" type="button" data-act="copy">${esc(t('out.copy'))}</button>
      </div>
      ${state.doc.events.length ? `<button class="ghost-btn danger wide" type="button" data-act="clear">${esc(t('doc.clear'))}</button>` : ''}
    </div>`;
}

function previewPaneHtml(ctx: AppCtx): string {
  const md = buildMarkdown(state.doc, ctx.lang);
  return `<div class="preview-head">
      <button class="ghost-btn" type="button" data-act="back">← ${esc(ctx.t('out.back'))}</button>
      <span class="preview-label">${esc(ctx.t('out.previewHint'))}</span>
    </div>
    <pre class="md-preview" id="md-preview">${esc(md)}</pre>
    <div class="list-actions"><div class="action-row">
      <button class="primary-btn" type="button" data-act="export-md">${esc(ctx.t('out.exportMd'))}</button>
      <button class="ghost-btn" type="button" data-act="export-html">${esc(ctx.t('out.exportHtml'))}</button>
      <button class="ghost-btn" type="button" data-act="copy">${esc(ctx.t('out.copy'))}</button>
    </div></div>`;
}

async function download(text: string, filename: string, mime: string): Promise<void> {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  await chrome.downloads.download({ url, filename, conflictAction: 'uniquify' });
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function commit(): Promise<void> {
  state.doc = await saveDoc(state.doc);
}

function findEvent(id: string | undefined): TimelineEvent | undefined {
  return id ? state.doc.events.find((e) => e.id === id) : undefined;
}

export async function mountList(root: HTMLElement, ctx: AppCtx): Promise<void> {
  const t = ctx.t;
  state.doc = await getDoc();
  state.pane = 'events';
  editingId = null;

  root.innerHTML = `
    <div class="grocery-toolbar">
      <button class="scan-btn" id="capture-btn" type="button">${esc(t('tl.capture'))}</button>
      <div class="pane-chips" id="pane-chips">
        <button class="chip is-active" type="button" data-pane="events">${esc(t('pane.events'))}</button>
        <button class="chip" type="button" data-pane="preview">${esc(t('pane.preview'))}</button>
      </div>
      <div class="tool-badges">
        <span class="tool-badge">${esc(t('tl.badge.local'))}</span>
        <span class="tool-badge">${esc(t('tl.badge.noAccount'))}</span>
      </div>
    </div>
    <div class="grocery-scroll" id="compose-scroll">
      <div id="clips-slot"></div>
      <div id="ad-slot"></div>
    </div>`;

  const slot = root.querySelector<HTMLElement>('#clips-slot')!;
  const adSlot = root.querySelector<HTMLElement>('#ad-slot')!;
  const captureBtn = root.querySelector<HTMLButtonElement>('#capture-btn')!;
  const paneChips = root.querySelector<HTMLElement>('#pane-chips')!;
  const scroll = root.querySelector<HTMLElement>('#compose-scroll')!;

  function render() {
    slot.innerHTML = state.pane === 'preview' ? previewPaneHtml(ctx) : eventsPaneHtml(ctx);
    captureBtn.style.display = state.pane === 'preview' ? 'none' : '';
    paneChips.querySelectorAll<HTMLButtonElement>('[data-pane]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.pane === state.pane);
    });
  }

  const ad = await pickAd('list-footer', ctx.settings.showAds);
  adSlot.innerHTML = adHtml(ad, t);
  if (ad) trackImpression(ad.id).catch(() => {});
  render();

  async function capture(selectionOnly: boolean) {
    if (state.capturing) return;
    state.capturing = true;
    captureBtn.disabled = true;
    captureBtn.textContent = t('tl.capturing');
    const { data } = await readPage(selectionOnly);
    captureBtn.disabled = false;
    captureBtn.textContent = t('tl.capture');
    state.capturing = false;
    if (!data) {
      slot.insertAdjacentHTML('afterbegin', `<div class="no-article"><div class="idle-title">${esc(t('tl.noEvent'))}</div><div class="idle-hint">${esc(t('tl.noEventHint'))}</div></div>`);
      return;
    }
    let parsed = parseEvents(data.jsonLd, data.microdataHtml, data.og, data.domCandidates, data.title, data.url);
    if (selectionOnly && data.selection) {
      const sel = fromSelection(data.selection, data.title, data.url);
      if (sel) parsed = [sel];
    }
    if (!parsed.length) {
      slot.insertAdjacentHTML('afterbegin', `<div class="no-article"><div class="idle-title">${esc(t('tl.noEvent'))}</div><div class="idle-hint">${esc(t('tl.noEventHint'))}</div></div>`);
      return;
    }
    const additions = buildEvents(parsed, data.url, {
      host: data.host, siteName: data.siteName, candidates: data.dateCandidates,
    }, state.doc.events);
    state.doc = { ...state.doc, events: [...state.doc.events, ...additions] };
    await commit();
    state.pane = 'events';
    render();
    ctx.toast(t(additions.length ? 'tl.added' : 'tl.duplicate'));
  }

  captureBtn.addEventListener('click', () => { void capture(false); });

  paneChips.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-pane]');
    if (!btn?.dataset.pane) return;
    state.pane = btn.dataset.pane as Pane;
    render();
    scroll.scrollTop = 0;
  });

  type RuntimeWithListener = typeof chrome.runtime & {
    onMessage: { addListener: (fn: (m: { action?: string }) => void) => void };
  };
  try {
    (chrome.runtime as RuntimeWithListener).onMessage.addListener((msg) => {
      if (msg?.action === 'capture-selection') void capture(true);
    });
  } catch { /* 预览环境无 runtime */ }

  scroll.addEventListener('click', async (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-act],[data-sort]');
    if (!target) return;

    if (target.dataset.sort) {
      state.doc = { ...state.doc, sortMode: target.dataset.sort as SortMode };
      await commit(); render(); return;
    }
    const act = target.dataset.act;
    const id = target.closest<HTMLElement>('[data-id]')?.dataset.id || target.dataset.id;
    const ev = findEvent(id);

    if (act === 'toggle' && ev) { ev.enabled = !ev.enabled; await commit(); render(); return; }
    if (act === 'remove' && ev) {
      state.doc = { ...state.doc, events: state.doc.events.filter((x) => x.id !== ev.id) };
      await commit(); render(); return;
    }
    if (act === 'up' || act === 'down') {
      const list = sortedEvents(state.doc);
      const i = list.findIndex((x) => x.id === id);
      const j = i + (act === 'up' ? -1 : 1);
      if (state.doc.sortMode === 'manual' && i >= 0 && j >= 0 && j < list.length) {
        const a = state.doc.events.findIndex((x) => x.id === list[i].id);
        const b = state.doc.events.findIndex((x) => x.id === list[j].id);
        [state.doc.events[a], state.doc.events[b]] = [state.doc.events[b], state.doc.events[a]];
        await commit(); render();
      }
      return;
    }
    if (act === 'edit' && ev) { editingId = ev.id; render(); return; }
    if (act === 'cancel-edit') { editingId = null; render(); return; }
    if (act === 'save-edit' && ev) {
      const card = target.closest<HTMLElement>('[data-id]');
      const get = (name: string) => card?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-edit="${name}"]`)?.value.trim() || '';
      ev.title = get('title') || ev.title;
      ev.location = get('location');
      ev.description = get('description');
      editingId = null;
      await commit(); render(); return;
    }
    if (act === 'confirm' && ev) { ev.confirmed = true; await commit(); render(); return; }
    if (act === 'candidate' && ev) {
      const value = target.dataset.value || '';
      const parsedDate = parseTime(value);
      if (parsedDate) {
        ev.date = dateInputOf(parsedDate);
        ev.dateRaw = parsedDate.raw;
        ev.confirmed = true;
        await commit(); render();
      }
      return;
    }
    if (act === 'clear') {
      if (!window.confirm(t('doc.clearConfirm'))) return;
      state.doc = await clearDoc(); render(); return;
    }
    if (act === 'preview') { state.pane = 'preview'; render(); scroll.scrollTop = 0; return; }
    if (act === 'back') { state.pane = 'events'; render(); scroll.scrollTop = 0; return; }

    if (act === 'export-md' || act === 'export-html' || act === 'copy') {
      if (!sortedEvents(state.doc).length) { ctx.toast(t('out.emptyExport')); return; }
      if (act === 'export-html') {
        await download(buildHtml(state.doc, ctx.lang), '拾历/时间线.html', 'text/html;charset=utf-8');
        ctx.toast(t('out.downloaded'));
      } else {
        const md = buildMarkdown(state.doc, ctx.lang);
        if (act === 'copy') {
          try { await navigator.clipboard.writeText(md); }
          catch {
            const ta = document.createElement('textarea');
            ta.value = md; document.body.appendChild(ta); ta.select();
            document.execCommand('copy'); ta.remove();
          }
          ctx.toast(t('out.copied'));
        } else {
          await download(md, '拾历/时间线.md', 'text/markdown;charset=utf-8');
          ctx.toast(t('out.downloaded'));
        }
      }
      return;
    }
    if (act === 'ad-dismiss') {
      const card = target.closest<HTMLElement>('[data-ad-id]');
      if (card?.dataset.adId) { await dismissAd(card.dataset.adId); card.remove(); }
      return;
    }
    if (act === 'ad-cta') {
      const card = target.closest<HTMLElement>('[data-ad-id]');
      if (card?.dataset.adId) trackClick(card.dataset.adId).catch(() => {});
    }
  });

  const timers = new Map<string, number>();
  function scheduleSave(key: string, save: () => Promise<void>): void {
    const prev = timers.get(key);
    if (prev) window.clearTimeout(prev);
    timers.set(key, window.setTimeout(() => { void save(); }, 300));
  }

  scroll.addEventListener('change', async (e) => {
    const el = e.target as HTMLInputElement;
    if (el.dataset.dateId) {
      const ev = findEvent(el.dataset.dateId);
      if (!ev) return;
      ev.date = el.value;
      ev.dateRaw = el.value ? el.value : '';
      ev.confirmed = !!el.value;
      await commit(); render(); return;
    }
    if (el.id === 'doc-title') { state.doc = { ...state.doc, title: el.value }; await commit(); }
    else if (el.id === 'opt-toc') { state.doc = { ...state.doc, includeToc: el.checked }; await commit(); }
    else if (el.id === 'opt-src') { state.doc = { ...state.doc, includeSources: el.checked }; await commit(); }
  });

  scroll.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id !== 'doc-title') return;
    state.doc = { ...state.doc, title: el.value };
    scheduleSave('title', () => commit());
  });

  (ctx as unknown as { _rerun?: () => void })._rerun = () => { render(); };
}
