(() => {
  const tabs = new Map();
  let activeTabId = null;
  let tabIdCounter = 1;
  let isDarkMode = false;

  const DEFAULT_HOME = 'https://www.google.com';
  const SEARCH_ENGINE = 'https://www.google.com/search?q=';

  const el = (id) => document.getElementById(id);
  const $ = (sel, parent = document) => parent.querySelector(sel);
  const $$ = (sel, parent = document) => [...parent.querySelectorAll(sel)];

  const urlInput = el('url-input');
  const tabsContainer = el('tabs-container');
  const webviewContainer = el('webview-container');
  const statusText = el('status-text');
  const newTabBtn = el('new-tab-btn');
  const backBtn = el('back-btn');
  const forwardBtn = el('forward-btn');
  const refreshBtn = el('refresh-btn');
  const homeBtn = el('home-btn');
  const themeBtn = el('theme-btn');
  const bookmarkBtn = el('bookmark-btn');
  const minimizeBtn = el('minimize-btn');
  const maximizeBtn = el('maximize-btn');
  const closeBtn = el('close-btn');
  const urlIcon = el('url-icon');
  const themeIcon = el('theme-icon');

  /* ---- Window Controls ---- */
  minimizeBtn.addEventListener('click', () => window.electronAPI.minimize());
  maximizeBtn.addEventListener('click', () => window.electronAPI.maximize());
  closeBtn.addEventListener('click', () => window.electronAPI.close());

  /* ---- Theme ---- */
  function toggleTheme() {
    isDarkMode = !isDarkMode;
    document.documentElement.setAttribute('data-theme', isDarkMode ? 'dark' : 'light');
    themeIcon.innerHTML = isDarkMode
      ? '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>'
      : '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>';
  }
  themeBtn.addEventListener('click', toggleTheme);

  /* ---- URL Parsing ---- */
  function normalizeUrl(input) {
    const trimmed = input.trim();
    if (!trimmed) return null;
    if (trimmed.includes('.') && !trimmed.includes(' ')) {
      if (!/^https?:\/\//i.test(trimmed)) return 'https://' + trimmed;
      return trimmed;
    }
    return SEARCH_ENGINE + encodeURIComponent(trimmed);
  }

  /* ---- Tab Creation ---- */
  function createTab(url, { setActive = true } = {}) {
    const id = tabIdCounter++;

    const tabEl = document.createElement('div');
    tabEl.className = 'tab';
    tabEl.dataset.tabId = id;

    const favicon = document.createElement('img');
    favicon.className = 'tab-favicon';
    favicon.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%2398989d"%3E%3Ccircle cx="12" cy="12" r="10"/%3E%3C/svg%3E';
    favicon.alt = '';

    const loader = document.createElement('div');
    loader.className = 'tab-loader';

    const title = document.createElement('span');
    title.className = 'tab-title';
    title.textContent = 'تب جدید';

    const close = document.createElement('button');
    close.className = 'tab-close';
    close.innerHTML = '&times;';
    close.title = 'بستن تب';

    tabEl.append(favicon, loader, title, close);
    tabsContainer.appendChild(tabEl);

    tabEl.addEventListener('click', (e) => {
      if (e.target === close) return;
      switchTab(id);
    });

    close.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTab(id);
    });

    let webviewEl = null;
    let ntpEl = null;

    if (url === 'about:newtab' || !url) {
      ntpEl = createNTP(id);
      webviewContainer.appendChild(ntpEl);
    } else {
      webviewEl = createWebview(id, url);
      webviewContainer.appendChild(webviewEl);
    }

    const tabData = { id, tabEl, webviewEl, ntpEl, title: 'تب جدید', url: url || 'about:newtab', isLoading: false };
    tabs.set(id, tabData);

    if (setActive) switchTab(id);
    updateNavButtons();
    return id;
  }

  /* ---- Webview Creation ---- */
  function createWebview(id, url) {
    const wrapper = document.createElement('div');
    wrapper.className = 'webview-wrapper';
    wrapper.dataset.tabId = id;

    const wv = document.createElement('webview');
    wv.setAttribute('src', url);
    wv.setAttribute('allowpopups', '');
    wv.setAttribute('allowscripts', '');
    wv.setAttribute('autosize', 'on');

    wv.addEventListener('did-start-loading', () => {
      const data = tabs.get(id);
      if (data) { data.isLoading = true; data.tabEl.classList.add('loading'); }
      updateNavButtons();
    });

    wv.addEventListener('did-stop-loading', () => {
      const data = tabs.get(id);
      if (data) { data.isLoading = false; data.tabEl.classList.remove('loading'); }
      updateNavButtons();
    });

    wv.addEventListener('page-title-updated', (e) => {
      const data = tabs.get(id);
      if (data) {
        data.title = e.title;
        if (activeTabId === id) {
          data.tabEl.querySelector('.tab-title').textContent = e.title;
        }
      }
    });

    wv.addEventListener('update-target-url', (e) => {
      statusText.textContent = e.url || '';
    });

    wv.addEventListener('did-navigate', (e) => {
      const data = tabs.get(id);
      if (data) {
        data.url = e.url;
        if (activeTabId === id) urlInput.value = e.url;
      }
      updateNavButtons();
    });

    wv.addEventListener('did-navigate-in-page', (e) => {
      const data = tabs.get(id);
      if (data) {
        data.url = e.url;
        if (activeTabId === id) urlInput.value = e.url;
      }
      updateNavButtons();
    });

    wv.addEventListener('page-favicon-updated', (e) => {
      const data = tabs.get(id);
      if (data && e.favicons.length > 0) {
        data.tabEl.querySelector('.tab-favicon').src = e.favicons[0];
      }
    });

    wv.addEventListener('new-window', (e) => {
      e.preventDefault();
      createTab(e.url);
    });

    wrapper.appendChild(wv);
    return wrapper;
  }

  /* ---- New Tab Page ---- */
  function createNTP(id) {
    const div = document.createElement('div');
    div.id = 'ntp-' + id;
    div.className = 'ntp-page';
    div.style.cssText = 'position:absolute;top:0;left:0;right:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:var(--bg-primary);padding:40px;';

    div.innerHTML = `
      <div style="font-size:52px;font-weight:700;color:var(--accent);margin-bottom:4px;letter-spacing:1px;">سهیل بین</div>
      <div style="font-size:15px;color:var(--text-secondary);margin-bottom:28px;">مرورگر مدرن و سریع</div>
      <div style="width:100%;max-width:560px;display:flex;align-items:center;gap:12px;padding:0 18px;height:50px;background:var(--bg-secondary);border:1px solid var(--border-color);border-radius:12px;box-shadow:var(--shadow);transition:all 0.2s;" class="ntp-search-bar">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input type="text" placeholder="جستجو کنید یا آدرس بزنید..." style="flex:1;border:none;background:transparent;font-family:inherit;font-size:15px;color:var(--text-primary);outline:none;direction:rtl;" class="ntp-input">
      </div>
      <div style="display:flex;gap:16px;margin-top:36px;flex-wrap:wrap;justify-content:center;" class="ntp-shortcuts">
        <div class="ntp-sc" data-url="https://www.google.com" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px;border-radius:12px;background:var(--bg-secondary);border:1px solid var(--border-color);cursor:pointer;transition:all 0.2s;width:90px;">
          <div style="width:36px;height:36px;border-radius:8px;background:#4285f4;display:flex;align-items:center;justify-content:center;color:white;font-size:18px;font-weight:700;">G</div>
          <div style="font-size:11px;color:var(--text-secondary);">Google</div>
        </div>
        <div class="ntp-sc" data-url="https://www.youtube.com" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px;border-radius:12px;background:var(--bg-secondary);border:1px solid var(--border-color);cursor:pointer;transition:all 0.2s;width:90px;">
          <div style="width:36px;height:36px;border-radius:8px;background:#ff0000;display:flex;align-items:center;justify-content:center;color:white;font-size:18px;font-weight:700;">Y</div>
          <div style="font-size:11px;color:var(--text-secondary);">YouTube</div>
        </div>
        <div class="ntp-sc" data-url="https://github.com" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px;border-radius:12px;background:var(--bg-secondary);border:1px solid var(--border-color);cursor:pointer;transition:all 0.2s;width:90px;">
          <div style="width:36px;height:36px;border-radius:8px;background:#24292e;display:flex;align-items:center;justify-content:center;color:white;font-size:18px;font-weight:700;">G</div>
          <div style="font-size:11px;color:var(--text-secondary);">GitHub</div>
        </div>
        <div class="ntp-sc" data-url="https://www.wikipedia.org" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px;border-radius:12px;background:var(--bg-secondary);border:1px solid var(--border-color);cursor:pointer;transition:all 0.2s;width:90px;">
          <div style="width:36px;height:36px;border-radius:8px;background:#636363;display:flex;align-items:center;justify-content:center;color:white;font-size:18px;font-weight:700;">W</div>
          <div style="font-size:11px;color:var(--text-secondary);">ویکی‌پدیا</div>
        </div>
      </div>
    `;

    const input = div.querySelector('.ntp-input');
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const val = input.value.trim();
        navigateTab(id, val || DEFAULT_HOME);
      }
    });

    div.querySelectorAll('.ntp-sc').forEach(sc => {
      sc.addEventListener('click', () => navigateTab(id, sc.dataset.url));
      sc.addEventListener('mouseenter', () => { sc.style.transform = 'translateY(-2px)'; sc.style.boxShadow = 'var(--shadow)'; });
      sc.addEventListener('mouseleave', () => { sc.style.transform = ''; sc.style.boxShadow = ''; });
    });

    const searchBar = div.querySelector('.ntp-search-bar');
    searchBar.addEventListener('mouseenter', () => { searchBar.style.boxShadow = 'var(--shadow-lg)'; });
    searchBar.addEventListener('mouseleave', () => { searchBar.style.boxShadow = 'var(--shadow)'; });

    return div;
  }

  /* ---- Navigation ---- */
  function navigateTab(id, url) {
    const normalUrl = normalizeUrl(url);
    if (!normalUrl) return;
    const data = tabs.get(id);
    if (!data) return;

    data.url = normalUrl;

    if (data.webviewEl) {
      data.webviewEl.remove();
      data.webviewEl = null;
    }
    if (data.ntpEl) {
      data.ntpEl.remove();
      data.ntpEl = null;
    }

    const wv = createWebview(id, normalUrl);
    data.webviewEl = wv;
    webviewContainer.appendChild(wv);

    data.tabEl.querySelector('.tab-title').textContent = new URL(normalUrl).hostname;
    data.tabEl.querySelector('.tab-favicon').src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%2398989d"%3E%3Ccircle cx="12" cy="12" r="10"/%3E%3C/svg%3E';

    if (activeTabId === id) {
      if (data.ntpEl) data.ntpEl.classList.remove('active');
      if (data.webviewEl) data.webviewEl.classList.add('active');
      urlInput.value = normalUrl;
    }
  }

  /* ---- Switch Tab ---- */
  function switchTab(id) {
    const data = tabs.get(id);
    if (!data || id === activeTabId) return;

    if (activeTabId) {
      const old = tabs.get(activeTabId);
      if (old) {
        old.tabEl.classList.remove('active');
        if (old.webviewEl) old.webviewEl.classList.remove('active');
        if (old.ntpEl) old.ntpEl.classList.remove('active');
      }
    }

    activeTabId = id;
    data.tabEl.classList.add('active');
    if (data.webviewEl) {
      data.webviewEl.classList.add('active');
      urlInput.value = data.url;
      urlIcon.innerHTML = '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>';
    }
    if (data.ntpEl) {
      data.ntpEl.classList.add('active');
      urlInput.value = '';
      urlInput.placeholder = 'جستجو یا وارد کردن آدرس...';
      urlIcon.innerHTML = '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>';
    }
    urlInput.title = data.url || '';
    updateNavButtons();
  }

  /* ---- Close Tab ---- */
  function closeTab(id) {
    const data = tabs.get(id);
    if (!data) return;
    const tabCount = tabs.size;
    if (tabCount <= 1) { createTab(); }

    data.tabEl.remove();
    if (data.webviewEl) data.webviewEl.remove();
    if (data.ntpEl) data.ntpEl.remove();
    tabs.delete(id);

    if (activeTabId === id) {
      const remaining = [...tabs.keys()];
      if (remaining.length > 0) {
        switchTab(remaining[remaining.length - 1]);
      }
    }
    updateNavButtons();
  }

  /* ---- Update Nav Buttons ---- */
  function updateNavButtons() {
    const data = tabs.get(activeTabId);
    if (!data || !data.webviewEl) {
      backBtn.disabled = true;
      forwardBtn.disabled = true;
      return;
    }
    const wv = data.webviewEl.querySelector('webview');
    if (!wv) { backBtn.disabled = true; forwardBtn.disabled = true; return; }
    try {
      backBtn.disabled = !wv.canGoBack();
      forwardBtn.disabled = !wv.canGoForward();
    } catch { backBtn.disabled = true; forwardBtn.disabled = true; }
  }

  /* ---- URL Bar ---- */
  urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const val = urlInput.value.trim();
      if (activeTabId) navigateTab(activeTabId, val || DEFAULT_HOME);
    }
  });

  urlInput.addEventListener('focus', () => urlInput.select());

  /* ---- Nav Buttons ---- */
  backBtn.addEventListener('click', () => {
    const data = tabs.get(activeTabId);
    if (data && data.webviewEl) {
      const wv = data.webviewEl.querySelector('webview');
      if (wv && wv.canGoBack()) wv.goBack();
    }
  });

  forwardBtn.addEventListener('click', () => {
    const data = tabs.get(activeTabId);
    if (data && data.webviewEl) {
      const wv = data.webviewEl.querySelector('webview');
      if (wv && wv.canGoForward()) wv.goForward();
    }
  });

  refreshBtn.addEventListener('click', () => {
    const data = tabs.get(activeTabId);
    if (data && data.webviewEl) {
      const wv = data.webviewEl.querySelector('webview');
      if (wv) {
        if (data.isLoading) wv.stop();
        else wv.reload();
      }
    }
  });

  homeBtn.addEventListener('click', () => {
    if (activeTabId) navigateTab(activeTabId, DEFAULT_HOME);
  });

  newTabBtn.addEventListener('click', () => createTab());

  bookmarkBtn.addEventListener('click', () => {
    const data = tabs.get(activeTabId);
    if (data && data.url && data.url !== 'about:newtab') {
      statusText.textContent = 'نشانک اضافه شد: ' + data.title;
      setTimeout(() => { if (statusText.textContent.startsWith('نشانک')) statusText.textContent = ''; }, 3000);
    }
  });

  /* ---- Keyboard Shortcuts ---- */
  document.addEventListener('keydown', (e) => {
    const isCtrl = e.ctrlKey || e.metaKey;
    if (isCtrl && e.key === 't') { e.preventDefault(); createTab(); }
    if (isCtrl && e.key === 'w') { e.preventDefault(); if (activeTabId) closeTab(activeTabId); }
    if (isCtrl && e.key === 'l') { e.preventDefault(); urlInput.focus(); urlInput.select(); }
    if (isCtrl && e.key === 'r') { e.preventDefault(); refreshBtn.click(); }
    if (isCtrl && e.key === 'Tab') {
      e.preventDefault();
      const ids = [...tabs.keys()];
      const idx = ids.indexOf(activeTabId);
      const next = (idx + 1) % ids.length;
      switchTab(ids[next]);
    }
    if (e.key === 'Escape' && activeTabId) {
      const data = tabs.get(activeTabId);
      if (data && data.webviewEl) {
        const wv = data.webviewEl.querySelector('webview');
        if (wv) wv.stop();
      }
    }
  });

  /* ---- Init ---- */
  createTab('about:newtab');
})();
