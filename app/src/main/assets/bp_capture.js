(() => {
  if (window.__bpCaptureInstalled) return;
  window.__bpCaptureInstalled = true;
  window.__bpCapture = { requests: [], matches: [], responses: [], unreadServerLogs: [] };

  const safePath = (raw) => {
    try {
      const u = new URL(raw, location.href);
      const keep = new URLSearchParams();
      for (const [k, v] of u.searchParams.entries()) {
        if (/^(inplay|sport_id|type|page|limit)$/i.test(k)) keep.set(k, v);
      }
      return u.pathname + (keep.toString() ? '?' + keep.toString() : '');
    } catch (e) {
      return String(raw || '').split('?')[0];
    }
  };

  const pushNative = (msg) => {
    try {
      if (window.AndroidBridge && window.AndroidBridge.onServerLog) {
        window.AndroidBridge.onServerLog(String(msg).slice(0, 600));
      }
    } catch (e) {}
  };

  const save = (url, method, data) => {
    try {
      const path = safePath(url);
      const inplay = /inplay\s*[=:]\s*true/i.test(String(url));
      window.__bpCapture.requests.push({ path, method: String(method || 'GET'), inplay });
      if (window.__bpCapture.requests.length > 150) window.__bpCapture.requests.shift();

      const walk = (node, depth) => {
        if (!node || depth > 8) return;
        if (Array.isArray(node)) { node.forEach(x => walk(x, depth + 1)); return; }
        if (typeof node !== 'object') return;
        const id = node.match_id ?? node.matchId;
        const title = node.match_title ?? node.title ?? node.name;
        if (id !== undefined && title && /^\d+$/.test(String(id))) {
          const item = {
            match_id: String(id),
            match_title: String(title),
            starts_on: node.starts_on || node.start_time || ''
          };
          if (!window.__bpCapture.matches.some(x => x.match_id === item.match_id)) {
            window.__bpCapture.matches.push(item);
          }
        }
        Object.keys(node).forEach(k => walk(node[k], depth + 1));
      };
      walk(data, 0);

      const rawMsg = typeof data === 'string' ? data.slice(0, 300) : JSON.stringify(data || {}).slice(0, 300);
      if (/bet|place|order|fancy|market|trade|done|error|fail|status|msg|message/i.test(path + rawMsg)) {
        const line = `[${new Date().toLocaleTimeString()}] ${method} ${path}: ${rawMsg}`;
        window.__bpCapture.unreadServerLogs.push(line);
        pushNative(line);
      }
    } catch (e) {}
  };

  const origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function(input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const method = (init && init.method) || 'GET';
      return origFetch.apply(this, arguments).then(res => {
        try {
          res.clone().text().then(txt => {
            if (!txt) return;
            try { save(url, method, JSON.parse(txt)); } catch (e) { save(url, method, txt); }
          });
        } catch (e) {}
        return res;
      });
    };
  }

  window.__bpScanMatches = async () => {
    const found = new Map();
    const add = (id, label) => {
      id = String(id || '').trim();
      if (/^\d+$/.test(id) && !found.has(id)) {
        found.set(id, String(label || '').replace(/\s+/g, ' ').trim().slice(0, 140));
      }
    };
    document.querySelectorAll('a[href], [data-href], [onclick]').forEach(el => {
      const raw = el.getAttribute('href') || el.getAttribute('data-href') || el.getAttribute('onclick') || '';
      const m = String(raw).match(/match_id[=:'"\s]+(\d+)/i);
      if (m) add(m[1], el.innerText || el.textContent || ('Match ' + m[1]));
    });
    (window.__bpCapture.matches || []).forEach(m => add(m.match_id, m.match_title));
    return Array.from(found.entries()).map(([id, title]) => ({
      match_id: id,
      title,
      url: `${location.origin}/user/match?match_id=${id}`
    }));
  };

  window.__bpClickDoneOnce = () => {
    const norm = v => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const els = Array.from(document.querySelectorAll('button, a, [role="button"], div, span'));
    const target = els.find(el => {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      const txt = norm(el.innerText || el.textContent);
      return r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden' && txt === 'done';
    });
    if (!target) return { clicked: false, reason: 'Visible Done button nahi mila' };
    target.click();
    return { clicked: true, tag: target.tagName };
  };
})();
