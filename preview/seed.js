(function () {
  const q = new URLSearchParams(location.search);
  const theme = q.get('theme') || 'light';
  const lang = q.get('lang') || 'en';
  const view = q.get('view') || 'list';

  chrome.storage.local.set({ settings: {
    theme, showAds: q.get('ads') !== '0', locale: lang,
  }});

  // 三个示例页面：结构化多事件、中文单事件、无结构化数据但有日期候选。
  const pages = [
    {
      url: 'https://example.com/events',
      title: 'Product events 2026',
      siteName: 'Example Journal',
      host: 'example.com',
      jsonLd: [
        JSON.stringify({ '@context': 'https://schema.org', '@graph': [
          { '@type': 'Event', name: 'Local-first Summit', startDate: '2026-12-15T09:00:00+08:00', location: 'Shanghai', description: 'A gathering about local-first software.' },
          { '@type': 'Event', name: 'Open Source Awards', startDate: '2027-01-20', location: 'Online', description: 'Celebrating open source maintainers.' },
        ] }),
      ],
      microdataHtml: '', og: {}, domCandidates: [], dateCandidates: [],
    },
    {
      url: 'https://zh.example.net/history',
      title: '产品发布记录',
      siteName: '中文示例',
      host: 'zh.example.net',
      jsonLd: [
        JSON.stringify({ '@type': 'Event', name: '拾文 1.0 发布', startDate: '2026年12月01日', location: '线上', description: '多网页正文汇编成一份文档。' }),
      ],
      microdataHtml: '', og: {}, domCandidates: [], dateCandidates: [],
    },
    {
      url: 'https://notes.example.org/announcement',
      title: '社区公告',
      siteName: 'Notes',
      host: 'notes.example.org',
      jsonLd: [],
      microdataHtml: '',
      og: { 'og:title': '社区公告', 'og:description': '这是一段没有结构化日期的公告正文，日期需要你确认。' },
      domCandidates: ['<div class="event"><h1>社区公告</h1><p>这是一段没有结构化日期的公告正文。</p></div>'],
      dateCandidates: ['2026年11月10日', '2026年10月02日'],
    },
  ];

  let idx = 0;
  window.__MOCK_READ__ = (selectionOnly) => {
    const p = pages[idx % pages.length];
    idx++;
    return {
      ok: true,
      jsonLd: p.jsonLd,
      microdataHtml: p.microdataHtml,
      og: p.og,
      domCandidates: p.domCandidates,
      dateCandidates: p.dateCandidates,
      selection: selectionOnly ? '社区公告发布于 2026年11月10日，主题是本地优先工具。' : '',
      host: p.host,
      siteName: p.siteName,
      title: p.title,
      url: p.url,
      at: Date.now(),
    };
  };

  const waitFor = (fn, cb, tries = 120) => {
    let n = 0;
    const timer = setInterval(() => {
      const hit = fn();
      if (hit) { clearInterval(timer); cb(hit); }
      else if (++n > tries) { clearInterval(timer); document.body.dataset.ready = 'timeout'; }
    }, 100);
  };

  function captureAll(count, cb) {
    let done = 0;
    const step = () => {
      if (done >= count) return cb();
      const btn = document.querySelector('#capture-btn');
      if (!btn) return setTimeout(step, 100);
      btn.click();
      setTimeout(() => { done++; step(); }, 180);
    };
    step();
  }

  waitFor(() => document.querySelector('.tab[data-view]'), () => {
    document.documentElement.dataset.theme = theme;
    if (view === 'settings') {
      const btn = document.querySelector('.tab[data-view="settings"]');
      if (btn) btn.click();
      document.body.dataset.ready = '1';
      return;
    }
    waitFor(() => document.querySelector('#capture-btn'), () => {
      captureAll(3, () => {
        if (view === 'preview') {
          const pv = document.querySelector('[data-act="preview"]');
          if (pv) pv.click();
          waitFor(() => document.querySelector('#md-preview'), () => {
            document.body.dataset.ready = '1';
          }, 30);
        } else {
          document.body.dataset.ready = '1';
        }
      });
    }, 40);
  });
})();
