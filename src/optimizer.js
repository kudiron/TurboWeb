(() => {
  'use strict';

  // Windows WebView2 üzerinde Tauri v2 initialization_script alt çerçevelere (iframe)
  // de enjekte edildiği için sadece üst çerçevede (top-level frame) çalış.
  try {
    if (window.top !== window.self) return;
  } catch (_) {
    return;
  }

  const AUTH_PATH_RE = /(^|[\/_-])(log-?in|sign-?in|servicelogin|oauth2?|auth|sso)([\/._-]|$)/;
  const AUTH_HOST_RE = /accounts\.google\.com|login|signin|auth/;

  // Yalnızca host ve path incelenir; arama sorgusundaki "auth/login" kelimeleri turbo'yu kapatmaz.
  function isExcludedUrl(hostValue, hrefValue) {
    const u = String(hrefValue || '');
    if (!u || /^(about|data|blob|javascript|chrome|edge):/i.test(u)) return true;
    if (AUTH_HOST_RE.test(String(hostValue || '').toLowerCase())) return true;
    try {
      return AUTH_PATH_RE.test(new URL(u).pathname.toLowerCase());
    } catch (_) {
      return true;
    }
  }

  // KURAL 1: Giriş/kimlik doğrulama sayfalarını hiçbir işlem yapmadan hariç tut.
  let initialHost = '';
  let initialHref = '';
  try {
    initialHost = window.location.hostname;
    initialHref = window.location.href;
  } catch (_) {
    return;
  }

  if (isExcludedUrl(initialHost, initialHref)) {
    return;
  }

  if (window.__TURBOWEB_OPT_INSTALLED__) return;
  window.__TURBOWEB_OPT_INSTALLED__ = true;

  // --- YAPILANDIRMA ---
  const CONFIG = {
    KEEP_DEFAULT: 2,
    KEEP_AGGRESSIVE: 1,
    MIN_DESCENDANTS_PER_TURN: 25,
    AGGRESSIVE_WINDOW_MS: 15000,
    THROTTLE_BOOT_MS: 150,
    THROTTLE_MS: 350,
    FULL_RESCAN_MS: 4000,
    QUIET_WINDOW_MS: 2000,
    STATIC_FALLBACK_SETTLE_MS: 4500,
    DOM_COUNTER_INTERVAL_MS: 1500,
    CLOCK_INTERVAL_MS: 100,
    FLATTEN_SPAN_THRESHOLD_LAST: 12,
    FORCE_FLATTEN_NODE_THRESHOLD: 1800,
    DOM_TARGET_CEILING: 2500,
    STREAMING_GRACE_MS: 600,
    MAX_HOISTED_STYLES: 40,
    MAX_DISCOVERY_DEPTH: 40,
    DESCEND_STOP_COUNT: 15,
    MAX_SHADOW_ROOTS: 128,
    MAX_SHADOW_COUNT_CAP: 20000,
    AUTO_ENABLE_ON_ALL_PAGES: false,
    HUD_ID: 'turboweb-optimizer-hud-host',
    HUD_Z_INDEX: '2147483647',
    PRUNED_ATTR: 'data-tw-pruned',
    SEPARATOR: '\n\n--- MESAJ ---\n\n',
    BACKUP_FILENAME: 'sohbet-yedegi.txt',
    ROOT_SELECTOR: 'main, [role="main"], #rcnt, #center_col',
    TURN_SELECTOR: '[data-scope-id="turn"]',
    MEDIA_SELECTOR: 'img, video, canvas, iframe, picture > source',
    MEDIA_AND_CODE_SELECTOR: 'img, video, canvas, iframe, picture > source, pre, code',
    PROTECTED_QUERY:
      'nav, aside, header, form, textarea, style, script, ' +
      '[role="navigation"], [role="complementary"], [role="banner"]',
    PROMPT_QUERY:
      'textarea, [contenteditable="true"], [contenteditable=""], [role="textbox"], ' +
      'form textarea, form input[type="search"], form input[type="text"], ' +
      'form input:not([type])',
    LOADER_SELECTOR:
      '[role="progressbar"], progress, [aria-busy="true"], [data-loading="true"], ' +
      '[aria-label*="Loading" i], [aria-label*="Yükleniyor" i], ' +
      '[aria-label*="Generating" i], [aria-label*="Oluşturuluyor" i], ' +
      '[aria-label*="Thinking" i], [aria-label*="Düşünüyor" i]',
  };

  const PROTECTED_TAGS = new Set([
    'NAV',
    'ASIDE',
    'HEADER',
    'FORM',
    'TEXTAREA',
    'STYLE',
    'SCRIPT',
  ]);

  const PROTECTED_ROLES = new Set([
    'navigation',
    'complementary',
    'banner',
  ]);

  const IGNORED_URL_PARAMS = new Set([
    'ved',
    'ei',
    'sei',
    'zx',
    'sxsrf',
    'biw',
    'bih',
    'dpr',
    'rlz',
    'gs_lcrp',
    'sourceid',
    'oq',
    'uact',
    'sclient',
    'sca_esv',
  ]);

  const BLOCK_TAGS = new Set([
    'ADDRESS',
    'ARTICLE',
    'ASIDE',
    'BLOCKQUOTE',
    'DD',
    'DETAILS',
    'DIALOG',
    'DIV',
    'DL',
    'DT',
    'FIELDSET',
    'FIGCAPTION',
    'FIGURE',
    'FOOTER',
    'FORM',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    'HEADER',
    'HGROUP',
    'HR',
    'LI',
    'MAIN',
    'NAV',
    'OL',
    'P',
    'PRE',
    'SECTION',
    'SUMMARY',
    'TABLE',
    'TR',
    'UL',
  ]);

  const SKIP_TEXT_TAGS = new Set([
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'TEMPLATE',
    'SVG',
    'CANVAS',
    'IFRAME',
    'VIDEO',
    'AUDIO',
    'OBJECT',
    'EMBED',
  ]);

  const SKIP_DESCENT_TAGS = new Set([
    'NAV',
    'ASIDE',
    'HEADER',
    'FOOTER',
    'FORM',
    'TEXTAREA',
    'STYLE',
    'SCRIPT',
    'SVG',
    'MATH',
    'TABLE',
    'PRE',
    'CODE',
    'SELECT',
    'OPTION',
    'BUTTON',
    'IMG',
    'VIDEO',
    'CANVAS',
    'IFRAME',
  ]);

  const OBSERVER_OPTIONS = {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['aria-busy', 'aria-hidden', 'hidden', 'data-state'],
  };

  const ELLIPSIS_RE = /^(\.{2,3}|…)$/;
  const GOOGLE_HOST_RE = /(^|\.)google\.[a-z.]+$/i;
  const WHITESPACE_RE = /[ \t\r\n\f]+/g;

  // --- YARDIMCI URL VE DURUM FONKSİYONLARI ---
  function getRouteInfo(urlLike) {
    try {
      const u = new URL(urlLike, window.location.href);
      const kept = [];
      u.searchParams.forEach((value, key) => {
        if (!IGNORED_URL_PARAMS.has(key.toLowerCase())) {
          kept.push(key + '=' + value);
        }
      });
      kept.sort();
      return {
        key: u.origin + u.pathname + (kept.length ? '?' + kept.join('&') : ''),
        pathname: u.pathname,
        host: u.hostname.toLowerCase(),
        href: u.href,
        udm: u.searchParams.get('udm') || '',
        q: u.searchParams.get('q') || '',
        mstk: u.searchParams.get('mstk') || '',
      };
    } catch (_) {
      return {
        key: String(urlLike || ''),
        pathname: '',
        host: '',
        href: String(urlLike || ''),
        udm: '',
        q: '',
        mstk: '',
      };
    }
  }

  function isAiModeUrl(info) {
    if (!info || !GOOGLE_HOST_RE.test(info.host)) return false;
    return (
      info.udm === '50' ||
      info.pathname === '/ai' ||
      info.pathname.startsWith('/ai/')
    );
  }

  // Normal Google arama sonuçları (AI Modu olmayan /search) asla budanmaz.
  function isPlainGoogleSearch(info) {
    return GOOGLE_HOST_RE.test(info.host) && info.pathname === '/search' && !isAiModeUrl(info);
  }

  function hasTurnMarkerInDom() {
    try {
      if (!document.documentElement) return false;
      return document.querySelector(CONFIG.TURN_SELECTOR) !== null;
    } catch (_) {
      return false;
    }
  }

  const initialRoute = getRouteInfo(initialHref);
  const nowStart = performance.now();

  const state = {
    routeInfo: initialRoute,
    routeStartTime: 0,
    lastActivityTime: nowStart,
    sawRouteActivity: false,
    isSettled: false,
    settledText: '',
    aggressiveUntil: nowStart + CONFIG.AGGRESSIVE_WINDOW_MS,
    passTimer: null,
    rescanTimer: null,
    structureDirty: true,
    newestKept: null,
    keptBlocks: [],
    lastFullPass: 0,
    lastPassEnd: 0,
    lastPassCost: 0,
    turboSheet: null,
    clockTimer: null,
    domCountTimer: null,
    isCleaning: false,
    creatingOwnShadow: false,
    turboEnabled: CONFIG.AUTO_ENABLE_ON_ALL_PAGES || isAiModeUrl(initialRoute),
    userToggledTurbo: false,
    archivedHistory: [],
    archivedElements: new WeakSet(),
    strippedMedia: new WeakSet(),
    hoistedStyleHashes: new Set(),
    feedParents: new WeakSet(),
    shadowRoots: new Set(),
    observedRoots: new WeakSet(),
    observer: null,
    hudHost: null,
    hudShadow: null,
    hudRefs: null,
    hudMinimized: false,
    hudResizeBound: false,
    lastDomText: '',
    lastArchiveCount: -1,
    lastClockText: '',
    lastClockSettled: null,
    lastSelectorMode: 'none',
    lastDetectedCount: 0,
  };

  function shouldAutoEnableTurbo() {
    if (isExcludedUrl(state.routeInfo.host, state.routeInfo.href)) return false;
    if (isPlainGoogleSearch(state.routeInfo)) return false;
    if (CONFIG.AUTO_ENABLE_ON_ALL_PAGES) return true;
    return isAiModeUrl(state.routeInfo) || hasTurnMarkerInDom();
  }

  // --- PASİF AÇIK SHADOW DOM İZLEME ---
  function observeRoot(root) {
    if (!state.observer || !root || state.observedRoots.has(root)) return;
    try {
      state.observer.observe(root, OBSERVER_OPTIONS);
      state.observedRoots.add(root);
    } catch (_) {}
  }

  function pruneShadowRoots() {
    for (const sr of state.shadowRoots) {
      if (!sr || !sr.host || !sr.host.isConnected) {
        state.shadowRoots.delete(sr);
      }
    }
  }

  function registerShadowRoot(sr) {
    if (!sr || sr.mode !== 'open' || state.creatingOwnShadow) return;
    if (sr === state.hudShadow) return;
    if (state.shadowRoots.size >= CONFIG.MAX_SHADOW_ROOTS) {
      pruneShadowRoots();
      if (state.shadowRoots.size >= CONFIG.MAX_SHADOW_ROOTS) return;
    }
    state.shadowRoots.add(sr);
    observeRoot(sr);
  }

  try {
    const origAttachShadow = Element.prototype.attachShadow;
    if (typeof origAttachShadow === 'function') {
      Element.prototype.attachShadow = function attachShadowPatched() {
        const sr = origAttachShadow.apply(this, arguments);
        try {
          if (sr && sr.mode === 'open' && !state.creatingOwnShadow) {
            registerShadowRoot(sr);
          }
        } catch (_) {}
        return sr;
      };
    }
  } catch (_) {}

  // --- KORUNAN ALAN VE DÜĞÜM SAYIM YARDIMCILARI ---
  function isProtectedTag(el) {
    return Boolean(el && el.nodeType === 1 && PROTECTED_TAGS.has(el.tagName));
  }

  function isProtectedRole(el) {
    if (!el || el.nodeType !== 1) return false;
    const role = (el.getAttribute('role') || '').toLowerCase();
    return role ? PROTECTED_ROLES.has(role) : false;
  }

  function isHardProtectedElement(el) {
    if (!el) return false;
    if (el === state.hudHost) return true;
    return isProtectedTag(el) || isProtectedRole(el);
  }

  function isInsideProtected(el) {
    let cur = el;
    let guard = 0;
    while (cur && guard < 160) {
      guard++;
      if (isHardProtectedElement(cur)) return true;
      if (cur.parentElement) {
        cur = cur.parentElement;
      } else {
        const root = cur.getRootNode ? cur.getRootNode() : null;
        cur = root && root.host ? root.host : null;
      }
    }
    return false;
  }

  function hasPromptOrHud(el) {
    if (!el || el.nodeType !== 1) return true;
    if (state.hudHost && (el === state.hudHost || el.contains(state.hudHost))) {
      return true;
    }
    try {
      return el.querySelector(CONFIG.PROMPT_QUERY) !== null;
    } catch (_) {
      return true;
    }
  }

  function hasSidebarThreadList(el) {
    if (!el || el.nodeType !== 1) return false;
    try {
      const navs = el.querySelectorAll('nav, aside, [role="navigation"], [role="complementary"]');
      for (let i = 0; i < navs.length; i++) {
        const links = navs[i].querySelectorAll('a[href*="udm=50"], a[href*="mstk="]');
        if (links.length >= 2) return true;
      }
    } catch (_) {}
    return false;
  }

  function hasProtectedTagInSubtree(el) {
    if (!el || el.nodeType !== 1) return false;
    if (isHardProtectedElement(el)) return true;
    if (state.hudHost && el.contains(state.hudHost)) return true;
    try {
      return el.querySelector(CONFIG.PROTECTED_QUERY) !== null;
    } catch (_) {
      return true;
    }
  }

  function containsAnyNode(container, nodeSet) {
    if (!container || !nodeSet || nodeSet.size === 0) return false;
    for (const target of nodeSet) {
      if (target && (container === target || (container.contains && container.contains(target)))) {
        return true;
      }
    }
    return false;
  }

  function isInsideAnyNode(el, nodeList) {
    if (!el || !nodeList || nodeList.length === 0) return false;
    for (let i = 0; i < nodeList.length; i++) {
      const n = nodeList[i];
      if (n && (el === n || (n.contains && n.contains(el)))) return true;
    }
    return false;
  }

  // querySelectorAll('*') tahsisini önleyen erken çıkışlı alt düğüm sayacı.
  function hasMoreThanElements(root, limit) {
    if (!root || root.nodeType !== 1) return false;
    if (root.childElementCount > limit) return true;
    let count = 0;
    const stack = [];
    if (
      root.shadowRoot &&
      root.shadowRoot.mode === 'open' &&
      root.shadowRoot.firstElementChild
    ) {
      registerShadowRoot(root.shadowRoot);
      stack.push(root.shadowRoot.firstElementChild);
    }
    if (root.firstElementChild) {
      stack.push(root.firstElementChild);
    }
    while (stack.length > 0) {
      const node = stack.pop();
      count++;
      if (count > limit) return true;
      if (node.nextElementSibling) {
        stack.push(node.nextElementSibling);
      }
      if (node.firstElementChild) {
        stack.push(node.firstElementChild);
      }
      if (
        node.shadowRoot &&
        node.shadowRoot.mode === 'open' &&
        node.shadowRoot.firstElementChild
      ) {
        registerShadowRoot(node.shadowRoot);
        stack.push(node.shadowRoot.firstElementChild);
      }
    }
    return false;
  }

  function collectSubtreeRoots(root) {
    const out = [root];
    const visited = new Set([root]);

    if (root.shadowRoot && root.shadowRoot.mode === 'open') {
      registerShadowRoot(root.shadowRoot);
      if (!visited.has(root.shadowRoot)) {
        visited.add(root.shadowRoot);
        out.push(root.shadowRoot);
      }
    }

    if (state.shadowRoots.size === 0) return out;

    let idx = 0;
    while (idx < out.length) {
      const cur = out[idx++];
      if (!cur || (cur.nodeType !== 1 && cur.nodeType !== 11)) continue;
      for (const sr of state.shadowRoots) {
        if (!sr || visited.has(sr) || sr === state.hudShadow) continue;
        if (!sr.host || !sr.host.isConnected) continue;
        try {
          if (cur.contains && cur.contains(sr.host)) {
            visited.add(sr);
            out.push(sr);
          }
        } catch (_) {}
      }
    }

    return out;
  }

  // Light DOM element sayısı için canlı HTMLCollection.length (önbellekli ve hızlı).
  function getFastElementCount() {
    let total = 0;
    try {
      const all = document.getElementsByTagName('*');
      total = all ? all.length : 0;
      if (state.hudHost && total > 0) total -= 1;

      for (const sr of state.shadowRoots) {
        if (!sr || !sr.host || !sr.host.isConnected || sr === state.hudShadow) continue;
        const stack = sr.firstElementChild ? [sr.firstElementChild] : [];
        let srCount = 0;
        while (stack.length > 0 && srCount < CONFIG.MAX_SHADOW_COUNT_CAP) {
          const n = stack.pop();
          srCount++;
          if (n.nextElementSibling) stack.push(n.nextElementSibling);
          if (n.firstElementChild) stack.push(n.firstElementChild);
        }
        total += srCount;
      }
    } catch (_) {}
    return Math.max(0, total);
  }

  // --- HIZLI STRING HASH (STYLE DEDUP İÇİN) ---
  function djb2Hash(str) {
    let hash = 5381;
    const len = str.length;
    const step = len > 4096 ? Math.floor(len / 2048) : 1;
    for (let i = 0; i < len; i += step) {
      hash = ((hash << 5) + hash + str.charCodeAt(i)) | 0;
    }
    return len + ':' + (hash >>> 0).toString(36);
  }

  // Eski tur silinirken benzersiz Light-DOM <style> düğümlerini <head> içine taşıyarak
  // kalan son 2 mesajın görsel stilinin bozulmasını önler.
  function rescueLightDomStyles(turnEl) {
    const head = document.head;
    if (!head || !turnEl || state.hoistedStyleHashes.size >= CONFIG.MAX_HOISTED_STYLES) {
      return;
    }
    const styles = turnEl.getElementsByTagName('style');
    if (!styles || styles.length === 0) return;

    const list = [];
    for (let i = 0; i < styles.length; i++) {
      list.push(styles[i]);
    }
    for (let i = 0; i < list.length; i++) {
      if (state.hoistedStyleHashes.size >= CONFIG.MAX_HOISTED_STYLES) break;
      const st = list[i];
      if (!st || !st.isConnected) continue;
      const css = st.textContent || '';
      if (css.trim().length === 0) continue;
      const h = djb2Hash(css);
      if (state.hoistedStyleHashes.has(h)) continue;
      state.hoistedStyleHashes.add(h);
      try {
        head.appendChild(st);
      } catch (_) {}
    }
  }

  // --- MEDYA VE GPU BELLEK TEMİZLEYİCİ ---
  function stripSingleMediaNode(node) {
    if (!node || node.nodeType !== 1 || state.strippedMedia.has(node)) return;
    const tag = node.tagName;

    // Resimlere dokunulmaz: her zaman görünür kalır.
    if (tag === 'IMG' || tag === 'SOURCE') return;

    if (tag === 'VIDEO') {
      try {
        node.pause();
      } catch (_) {}
      try {
        node.removeAttribute('src');
        node.removeAttribute('srcset');
        node.removeAttribute('poster');
        node.removeAttribute('autoplay');
        node.setAttribute('preload', 'none');
        if ('srcObject' in node) node.srcObject = null;
        const sources = node.getElementsByTagName('source');
        for (let i = sources.length - 1; i >= 0; i--) {
          const s = sources[i];
          s.removeAttribute('src');
          s.removeAttribute('srcset');
          s.remove();
        }
        node.load();
      } catch (_) {}
      state.strippedMedia.add(node);
      return;
    }

    if (tag === 'CANVAS') {
      try {
        node.removeAttribute('src');
        node.removeAttribute('srcset');
        node.width = 0;
        node.height = 0;
      } catch (_) {}
      state.strippedMedia.add(node);
      return;
    }

    if (tag === 'IFRAME') {
      try {
        node.removeAttribute('src');
        node.removeAttribute('srcset');
        node.removeAttribute('srcdoc');
      } catch (_) {}
      state.strippedMedia.add(node);
    }
  }

  function stripMediaInSubtree(root) {
    if (!root) return;
    if (root.nodeType === 1) {
      const tag = root.tagName;
      if (
        tag === 'IMG' ||
        tag === 'VIDEO' ||
        tag === 'CANVAS' ||
        tag === 'IFRAME' ||
        tag === 'SOURCE'
      ) {
        stripSingleMediaNode(root);
      }
    }

    const roots = collectSubtreeRoots(root);
    for (let r = 0; r < roots.length; r++) {
      let mediaList = null;
      try {
        mediaList = roots[r].querySelectorAll(CONFIG.MEDIA_SELECTOR);
      } catch (_) {
        continue;
      }
      for (let i = 0; i < mediaList.length; i++) {
        const m = mediaList[i];
        if (!isInsideProtected(m)) {
          stripSingleMediaNode(m);
        }
      }
    }
  }

  // --- ZERO-LAYOUT METİN ÇIKARICI ---
  function extractCleanText(root, preserveAllWhitespace) {
    if (!root) return '';
    const parts = [];
    const stack = [{ node: root, exit: false, pre: Boolean(preserveAllWhitespace) }];

    while (stack.length > 0) {
      const frame = stack.pop();
      const node = frame.node;

      if (frame.exit) {
        if (frame.token) parts.push(frame.token);
        continue;
      }

      const type = node.nodeType;
      if (type === 3) {
        const val = node.nodeValue || '';
        if (val.length > 0) {
          parts.push(frame.pre ? val : val.replace(WHITESPACE_RE, ' '));
        }
        continue;
      }

      if (type !== 1 && type !== 11) continue;

      if (type === 1) {
        const tag = node.tagName;
        if (SKIP_TEXT_TAGS.has(tag)) continue;
        if (node.hidden || node.getAttribute('aria-hidden') === 'true') continue;
        if (tag === 'BR') {
          parts.push('\n');
          continue;
        }
        if (tag === 'HR') {
          parts.push('\n---\n');
          continue;
        }

        const nextPre = frame.pre || tag === 'PRE' || tag === 'CODE';
        const isBlock = BLOCK_TAGS.has(tag);
        const isCell = tag === 'TD' || tag === 'TH';

        if (isBlock) parts.push('\n');
        stack.push({
          node,
          exit: true,
          pre: nextPre,
          token: isBlock ? '\n' : isCell ? '\t' : '',
        });

        const children = node.childNodes;
        for (let i = children.length - 1; i >= 0; i--) {
          stack.push({ node: children[i], exit: false, pre: nextPre });
        }

        if (node.shadowRoot && node.shadowRoot.mode === 'open') {
          const sChildren = node.shadowRoot.childNodes;
          for (let i = sChildren.length - 1; i >= 0; i--) {
            stack.push({ node: sChildren[i], exit: false, pre: nextPre });
          }
        }
        continue;
      }

      const children = node.childNodes;
      for (let i = children.length - 1; i >= 0; i--) {
        stack.push({ node: children[i], exit: false, pre: frame.pre });
      }
    }

    let text = parts.join('');
    if (!preserveAllWhitespace) {
      text = text
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n[ \t]+/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }
    return text;
  }

  function extractDetachedBlockText(el) {
    let text = '';
    try {
      text = extractCleanText(el, false);
    } catch (_) {}
    if (!text) {
      try {
        text = String(el.innerText || el.textContent || '').trim();
      } catch (_) {
        text = '';
      }
    }
    return text;
  }

  function extractLiveBlockText(el) {
    try {
      const t = String(el.innerText || '').trim();
      if (t) return t;
    } catch (_) {}
    return extractCleanText(el, false);
  }

  // --- KOD BLOKLARINI DÜZLEŞTİRME ---
  function extractCodePreserveLines(el) {
    const raw = el.textContent || '';
    if (raw.indexOf('\n') !== -1) return raw;
    if (
      el.getElementsByTagName('br').length > 0 ||
      el.getElementsByTagName('div').length > 1
    ) {
      return extractCleanText(el, true)
        .replace(/\n{3,}/g, '\n\n')
        .replace(/^\n+|\n+$/g, '');
    }
    return raw;
  }

  function flattenSingleCodeBlock(el, minSpanCount) {
    if (!el || !el.isConnected) return false;
    if (isInsideProtected(el)) return false;

    if (el.tagName === 'PRE') {
      if (el.getElementsByTagName('code').length > 0) return false;
      if (el.getElementsByTagName('button').length > 0) return false;
    } else if (el.tagName === 'CODE') {
      if (el.getElementsByTagName('button').length > 0) return false;
    }

    const spans = el.getElementsByTagName('span');
    const spanCount = spans ? spans.length : 0;
    const elemCount = el.childElementCount || 0;
    if (spanCount < minSpanCount && elemCount < Math.max(2, minSpanCount)) {
      return false;
    }

    el.textContent = extractCodePreserveLines(el);
    return true;
  }

  function flattenCodeBlocksInSubtree(root, minSpanCount) {
    if (!root) return 0;
    let flattenedCount = 0;
    const roots = collectSubtreeRoots(root);
    for (let r = 0; r < roots.length; r++) {
      let blocks = null;
      try {
        blocks = roots[r].querySelectorAll('code, pre');
      } catch (_) {
        continue;
      }
      for (let i = 0; i < blocks.length; i++) {
        if (flattenSingleCodeBlock(blocks[i], minSpanCount)) {
          flattenedCount++;
        }
      }
    }
    return flattenedCount;
  }

  // --- KORUMALI ETİKETLERİ BIRAKARAK İÇERİK BUDAMA ---
  // Eski mesaj bloğunun içinde <header>/<nav>/<aside>/<form>/<style>/<script> varsa
  // tüm bloğu atlamak yerine yalnızca korumalı etiketlerin dışındaki tüm dalları siler.
  function pruneNonProtectedDescendants(rootEl) {
    const collected = [];
    const stack = [rootEl];

    while (stack.length > 0) {
      const node = stack.pop();
      const children = Array.from(node.childNodes);
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (child.nodeType === 3) {
          const v = child.nodeValue || '';
          if (v.trim().length > 0) {
            collected.push({ type: 'text', value: v });
          }
          try {
            child.remove();
          } catch (_) {}
          continue;
        }
        if (child.nodeType !== 1) continue;
        if (isHardProtectedElement(child)) continue;

        if (!hasProtectedTagInSubtree(child)) {
          stripMediaInSubtree(child);
          try {
            child.remove();
            collected.push({ type: 'el', node: child });
          } catch (_) {}
        } else {
          stack.push(child);
        }
      }
    }

    try {
      rootEl.setAttribute(CONFIG.PRUNED_ATTR, '1');
    } catch (_) {}

    const parts = [];
    for (let i = 0; i < collected.length; i++) {
      const item = collected[i];
      if (item.type === 'text') {
        const t = item.value.replace(WHITESPACE_RE, ' ').trim();
        if (t) parts.push(t);
      } else {
        const t = extractDetachedBlockText(item.node);
        if (t) parts.push(t);
      }
    }
    return parts.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // --- KÖK VE GENİŞ ÇOKLU-BLOK BULUCU ---
  function getSearchRoots() {
    const raw = [];
    try {
      const mainRoots = document.querySelectorAll(CONFIG.ROOT_SELECTOR);
      for (let i = 0; i < mainRoots.length; i++) {
        const r = mainRoots[i];
        if (r && r !== state.hudHost && !isInsideProtected(r)) {
          raw.push(r);
        }
      }
    } catch (_) {}

    const deduped = [];
    for (let i = 0; i < raw.length; i++) {
      const candidate = raw[i];
      let containedByOther = false;
      for (let j = 0; j < raw.length; j++) {
        if (i !== j && raw[j].contains(candidate)) {
          containedByOther = true;
          break;
        }
      }
      if (!containedByOther) deduped.push(candidate);
    }

    for (const sr of state.shadowRoots) {
      if (!sr || !sr.host || !sr.host.isConnected || sr === state.hudShadow) continue;
      if (isInsideProtected(sr.host)) continue;
      let addedInner = false;
      try {
        const inner = sr.querySelectorAll(CONFIG.ROOT_SELECTOR);
        for (let i = 0; i < inner.length; i++) {
          if (!isInsideProtected(inner[i])) {
            deduped.push(inner[i]);
            addedInner = true;
          }
        }
      } catch (_) {}
      if (!addedInner) deduped.push(sr);
    }

    // Eğer sohbet #rcnt / main dışındaki bir kardeş kapsayıcıda açıldıysa body'yi yedek kök olarak ekle.
    if (document.body) {
      let bodyCount = 0;
      let rootsCount = 0;
      try {
        bodyCount = document.getElementsByTagName('*').length;
        for (let i = 0; i < deduped.length; i++) {
          if (deduped[i].getElementsByTagName) {
            rootsCount += deduped[i].getElementsByTagName('*').length;
          }
        }
      } catch (_) {}
      if (
        deduped.length === 0 ||
        (bodyCount > CONFIG.DOM_TARGET_CEILING * 2 && rootsCount < bodyCount * 0.4)
      ) {
        deduped.length = 0;
        deduped.push(document.body);
      }
    }

    return deduped;
  }

  function sortInDocumentOrder(elements) {
    if (elements.length <= 1) return elements;
    return elements.slice().sort((a, b) => {
      if (a === b) return 0;
      const pos = a.compareDocumentPosition(b);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
      return 0;
    });
  }

  function filterOutermost(elements) {
    if (elements.length <= 1) return elements;
    const set = new Set(elements);
    const out = [];
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      let cur = el.parentElement;
      let nested = false;
      while (cur) {
        if (set.has(cur)) {
          nested = true;
          break;
        }
        cur = cur.parentElement;
      }
      if (!nested) out.push(el);
    }
    return out;
  }

  function getMajorityTag(elements) {
    if (!elements || elements.length === 0) return { tag: '', ratio: 0 };
    const counts = new Map();
    let bestTag = '';
    let bestCount = 0;
    for (let i = 0; i < elements.length; i++) {
      const t = elements[i].tagName || '';
      const c = (counts.get(t) || 0) + 1;
      counts.set(t, c);
      if (c > bestCount) {
        bestCount = c;
        bestTag = t;
      }
    }
    return { tag: bestTag, ratio: bestCount / elements.length };
  }

  function getUniformityBonus(elements) {
    if (!elements || elements.length < 3) return 0;
    const maj = getMajorityTag(elements);
    let bonus = maj.ratio >= 0.7 ? 20 : 0;

    const sigCounts = new Map();
    let bestSig = 0;
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      const cls =
        typeof el.className === 'string' && el.className.trim()
          ? el.className.trim().split(/\s+/)[0]
          : '';
      const sig =
        (el.getAttribute('data-scope-id') || '') +
        '|' +
        (el.getAttribute('jscontroller') || '') +
        '|' +
        cls;
      if (sig === '||') continue;
      const c = (sigCounts.get(sig) || 0) + 1;
      sigCounts.set(sig, c);
      if (c > bestSig) bestSig = c;
    }
    if (bestSig >= Math.max(3, elements.length * 0.5)) {
      bonus += 15;
    }
    return bonus;
  }

  function discoverTurnSelectorBlocks(roots) {
    const found = [];
    const seen = new Set();

    for (let i = 0; i < roots.length; i++) {
      let list = null;
      try {
        list = roots[i].querySelectorAll(CONFIG.TURN_SELECTOR);
      } catch (_) {
        continue;
      }
      for (let j = 0; j < list.length; j++) {
        const el = list[j];
        if (!el || seen.has(el)) continue;
        if (el.getAttribute(CONFIG.PRUNED_ATTR) === '1') continue;
        if (isInsideProtected(el)) continue;
        if (hasPromptOrHud(el) || hasSidebarThreadList(el)) continue;
        seen.add(el);
        found.push(el);
      }
    }

    if (found.length === 0) return [];
    return sortInDocumentOrder(filterOutermost(found));
  }

  // Kilitlenmeyen (unlocked), 40 katman derinliğe inen, farklı sınıflı yığınları birleştiren
  // geniş kardeş-blok bulucu.
  function discoverHeuristicBlocks(roots, minGroupSize, protectedKeepSet) {
    const candidates = [];

    for (let r = 0; r < roots.length; r++) {
      const rootNode = roots[r];
      const queue = [{ node: rootNode, depth: 0, mayHaveShell: true }];
      let qIdx = 0;

      while (qIdx < queue.length) {
        const item = queue[qIdx++];
        const parent = item.node;
        const depth = item.depth;
        if (!parent || depth > CONFIG.MAX_DISCOVERY_DEPTH) continue;

        if (parent.nodeType === 1) {
          if (parent === state.hudHost || SKIP_DESCENT_TAGS.has(parent.tagName)) {
            continue;
          }
          if (isProtectedRole(parent)) continue;
          if (parent.getAttribute(CONFIG.PRUNED_ATTR) === '1') continue;
          if (parent.shadowRoot && parent.shadowRoot.mode === 'open') {
            registerShadowRoot(parent.shadowRoot);
            queue.push({ node: parent.shadowRoot, depth: depth + 1, mayHaveShell: true });
          }
        }

        const children = parent.children;
        if (!children || children.length === 0) continue;

        const isKnownFeed = state.feedParents.has(parent);
        const qualifying = [];
        const shellChildren = [];
        const normalChildren = [];

        for (let i = 0; i < children.length; i++) {
          const child = children[i];
          if (!child || child === state.hudHost) continue;
          if (isProtectedTag(child) || isProtectedRole(child)) continue;
          if (SKIP_DESCENT_TAGS.has(child.tagName)) continue;
          if (child.getAttribute(CONFIG.PRUNED_ATTR) === '1') continue;

          if (protectedKeepSet && protectedKeepSet.has(child)) continue;

          const holdsKeptTurn =
            protectedKeepSet && protectedKeepSet.size > 0
              ? containsAnyNode(child, protectedKeepSet)
              : false;
          const holdsShell =
            item.mayHaveShell && (hasPromptOrHud(child) || hasSidebarThreadList(child));

          if (holdsKeptTurn || holdsShell) {
            if (child.children && child.children.length > 0) {
              shellChildren.push(child);
            }
            continue;
          }

          if (hasMoreThanElements(child, CONFIG.MIN_DESCENDANTS_PER_TURN)) {
            qualifying.push(child);
          }

          if (child.children && child.children.length > 0) {
            normalChildren.push(child);
          }
        }

        const role =
          parent.nodeType === 1 ? (parent.getAttribute('role') || '').toLowerCase() : '';
        const isFeedRole =
          role === 'log' ||
          role === 'list' ||
          role === 'feed' ||
          (parent.nodeType === 1 && parent.hasAttribute('aria-live'));

        if (qualifying.length >= minGroupSize) {
          const maj = getMajorityTag(qualifying);
          const bonus = getUniformityBonus(qualifying) + (isFeedRole ? 80 : 0);
          candidates.push({
            parent,
            parentTag: parent.tagName || '',
            grandparent: parent.parentElement || null,
            rootIdx: r,
            depth,
            qualifying,
            majorityTag: maj.tag,
            isFeedRole,
            isKnownFeed,
            score: qualifying.length + bonus - depth * 0.2,
          });
        }

        // Shell (soru kutusu / sidebar / korunan son mesaj) içeren sarmalayıcıların içine her zaman in.
        for (let i = 0; i < shellChildren.length; i++) {
          queue.push({ node: shellChildren[i], depth: depth + 1, mayHaveShell: true });
        }

        // Bilinen sohbet kapsayıcısının kalan son mesajlarının iç kartlarını asla parçalama.
        if (isKnownFeed) continue;

        // Gerçek mesaj listesi (>= 15 kardeş) bulunduysa her mesajın iç kartlarına inme.
        // Az sayıda (<= 14) yığın/chunk sarmalayıcısı varsa içlerindeki gerçek mesajlara inmeye devam et.
        if (qualifying.length >= CONFIG.DESCEND_STOP_COUNT || (isFeedRole && qualifying.length >= 2)) {
          continue;
        }

        for (let i = 0; i < normalChildren.length; i++) {
          queue.push({
            node: normalChildren[i],
            depth: depth + 1,
            mayHaveShell: false,
          });
        }
      }
    }

    if (candidates.length === 0) return { blocks: [], parents: [] };

    // Büyük bir sohbet listesinin (ör. >= 15 mesaj) altındaki iç kart adaylarını ele.
    const bigFeedParents = new Set();
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (c.qualifying.length >= CONFIG.DESCEND_STOP_COUNT || c.isFeedRole || c.isKnownFeed) {
        bigFeedParents.add(c.parent);
      }
    }

    const filteredCandidates = [];
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      let nestedInBig = false;
      let cur = c.parent.parentElement;
      while (cur) {
        if (bigFeedParents.has(cur)) {
          nestedInBig = true;
          break;
        }
        cur = cur.parentElement;
      }
      if (!nestedInBig) filteredCandidates.push(c);
    }

    if (filteredCandidates.length === 0) return { blocks: [], parents: [] };

    // Farklı className kullanan kardeş/kuzen chunk kapsayıcılarını kümeleyip toplam blok sayısına göre en iyisini seç.
    filteredCandidates.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.depth - b.depth;
    });

    const clusters = [];

    // 1) Aynı grandparent ve parentTag altındaki chunk kardeşleri
    const byGrand = new Map();
    for (let i = 0; i < filteredCandidates.length; i++) {
      const c = filteredCandidates[i];
      if (!c.grandparent) continue;
      let tagMap = byGrand.get(c.grandparent);
      if (!tagMap) {
        tagMap = new Map();
        byGrand.set(c.grandparent, tagMap);
      }
      const key = c.parentTag + '|' + c.majorityTag;
      let list = tagMap.get(key);
      if (!list) {
        list = [];
        tagMap.set(key, list);
      }
      list.push(c);
    }
    byGrand.forEach((tagMap) => {
      tagMap.forEach((list) => {
        let total = 0;
        let maxDepth = 0;
        let hasKnown = false;
        let hasFeed = false;
        for (let i = 0; i < list.length; i++) {
          total += list[i].qualifying.length;
          if (list[i].depth > maxDepth) maxDepth = list[i].depth;
          if (list[i].isKnownFeed) hasKnown = true;
          if (list[i].isFeedRole) hasFeed = true;
        }
        clusters.push({
          members: list,
          total,
          score: total + (hasKnown ? 120 : 0) + (hasFeed ? 80 : 0) - maxDepth * 0.2,
        });
      });
    });

    // 2) Tekil kapsayıcılar
    for (let i = 0; i < filteredCandidates.length; i++) {
      const c = filteredCandidates[i];
      clusters.push({
        members: [c],
        total: c.qualifying.length,
        score: c.score + (c.isKnownFeed ? 120 : 0),
      });
    }

    // 3) Aynı kök ve aynı derinlikte farklı ara div'lere bölünmüş chunk'lar
    const byDepth = new Map();
    for (let i = 0; i < filteredCandidates.length; i++) {
      const c = filteredCandidates[i];
      const key = c.rootIdx + '|' + c.depth + '|' + c.parentTag + '|' + c.majorityTag;
      let list = byDepth.get(key);
      if (!list) {
        list = [];
        byDepth.set(key, list);
      }
      list.push(c);
    }
    byDepth.forEach((list) => {
      if (list.length < 2) return;
      let total = 0;
      let hasKnown = false;
      let hasFeed = false;
      for (let i = 0; i < list.length; i++) {
        total += list[i].qualifying.length;
        if (list[i].isKnownFeed) hasKnown = true;
        if (list[i].isFeedRole) hasFeed = true;
      }
      clusters.push({
        members: list,
        total,
        score: total + (hasKnown ? 120 : 0) + (hasFeed ? 80 : 0) - list[0].depth * 0.25,
      });
    });

    clusters.sort((a, b) => b.score - a.score);
    const best = clusters[0];

    const mergedBlocks = [];
    const seenBlocks = new Set();
    const winnerParents = [];
    const seenParents = new Set();

    for (let i = 0; i < best.members.length; i++) {
      const m = best.members[i];
      if (!seenParents.has(m.parent)) {
        seenParents.add(m.parent);
        winnerParents.push(m.parent);
      }
      for (let j = 0; j < m.qualifying.length; j++) {
        const el = m.qualifying[j];
        if (!seenBlocks.has(el)) {
          seenBlocks.add(el);
          mergedBlocks.push(el);
        }
      }
    }

    return {
      blocks: sortInDocumentOrder(filterOutermost(mergedBlocks)),
      parents: winnerParents,
    };
  }

  function discoverBlocks(keepCount, rootsOverride) {
    const roots = rootsOverride || getSearchRoots();
    if (roots.length === 0) {
      return { mode: 'none', blocks: [], parents: [], roots: [] };
    }

    const turnBlocks = discoverTurnSelectorBlocks(roots);
    const protectTurnKept = new Set();
    if (turnBlocks.length > 0) {
      const startKeep = Math.max(0, turnBlocks.length - keepCount);
      for (let i = startKeep; i < turnBlocks.length; i++) {
        protectTurnKept.add(turnBlocks[i]);
      }
    }

    const heuristicMin = Math.max(2, keepCount + 1);
    const heuristicResult = discoverHeuristicBlocks(roots, heuristicMin, protectTurnKept);

    // Geniş kardeş-blok taraması [data-scope-id="turn"] eşleşmesinden daha fazla blok bulursa
    // (ör. 104 vs 23) ikisini güvenli biçimde birleştir!
    if (heuristicResult.blocks.length > turnBlocks.length) {
      const combined = [];
      const seen = new Set();
      for (let i = 0; i < turnBlocks.length; i++) {
        seen.add(turnBlocks[i]);
        combined.push(turnBlocks[i]);
      }
      for (let i = 0; i < heuristicResult.blocks.length; i++) {
        const el = heuristicResult.blocks[i];
        if (!seen.has(el) && !containsAnyNode(el, protectTurnKept)) {
          seen.add(el);
          combined.push(el);
        }
      }
      const mode = turnBlocks.length > 0 ? 'hybrid-broad' : 'heuristic-broad';
      return {
        mode,
        blocks: sortInDocumentOrder(filterOutermost(combined)),
        parents: heuristicResult.parents,
        roots,
      };
    }

    if (turnBlocks.length > 0) {
      const parents = [];
      const pSeen = new Set();
      for (let i = 0; i < turnBlocks.length; i++) {
        const p = turnBlocks[i].parentElement;
        if (p && !pSeen.has(p)) {
          pSeen.add(p);
          parents.push(p);
        }
      }
      return {
        mode: 'turn-selector',
        blocks: turnBlocks,
        parents,
        roots,
      };
    }

    return {
      mode: 'heuristic-broad',
      blocks: heuristicResult.blocks,
      parents: heuristicResult.parents,
      roots,
    };
  }

  // --- YÜKLEME GÖSTERGESİ KONTROLÜ ---
  function isElementVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
    try {
      if (typeof el.checkVisibility === 'function') {
        if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
          return false;
        }
      } else if (el.offsetParent === null) {
        const pos = window.getComputedStyle(el).position;
        if (pos !== 'fixed' && pos !== 'sticky') return false;
      }
      return el.getClientRects().length > 0;
    } catch (_) {
      return false;
    }
  }

  function hasVisibleLoadingIndicator() {
    const scope =
      document.querySelector('main, [role="main"], #rcnt, #center_col') ||
      document.body ||
      document.documentElement;
    if (!scope) return false;

    try {
      const loaders = scope.querySelectorAll(CONFIG.LOADER_SELECTOR);
      for (let i = 0; i < loaders.length; i++) {
        const el = loaders[i];
        if (state.hudHost && state.hudHost.contains(el)) continue;
        if (isElementVisible(el)) return true;
      }
    } catch (_) {}

    try {
      const liveRegions = scope.querySelectorAll('[role="status"], [aria-live]');
      const limit = Math.min(liveRegions.length, 20);
      for (let i = 0; i < limit; i++) {
        const region = liveRegions[i];
        if (state.hudHost && state.hudHost.contains(region)) continue;
        if (!isElementVisible(region)) continue;
        const txt = (region.textContent || '').trim();
        if (txt.length > 0 && txt.length <= 24 && ELLIPSIS_RE.test(txt)) {
          return true;
        }
      }
    } catch (_) {}

    try {
      let lastChild = scope.lastElementChild;
      while (lastChild && (lastChild === state.hudHost || isHardProtectedElement(lastChild))) {
        lastChild = lastChild.previousElementSibling;
      }
      if (lastChild) {
        const leaves = lastChild.querySelectorAll('span, div, p');
        const start = Math.max(0, leaves.length - 40);
        for (let i = leaves.length - 1; i >= start; i--) {
          const el = leaves[i];
          if (el.childElementCount !== 0) continue;
          const txt = (el.textContent || '').trim();
          if (txt.length >= 1 && txt.length <= 3 && ELLIPSIS_RE.test(txt)) {
            if (isElementVisible(el)) return true;
          }
        }
      }
    } catch (_) {}

    return false;
  }

  // --- MUTATION OBSERVER KAYIT YÖNETİMİ ---
  function hasExternalMutation(records) {
    if (!records || records.length === 0) return false;
    const hud = state.hudHost;
    for (let i = 0; i < records.length; i++) {
      const target = records[i].target;
      if (!target) continue;
      if (target.nodeName === 'SCRIPT' || target.nodeName === 'STYLE') continue;
      if (!hud || (target !== hud && !hud.contains(target))) {
        return true;
      }
    }
    return false;
  }

  function recordPageActivity() {
    state.lastActivityTime = performance.now();
    state.sawRouteActivity = true;
  }

  function drainObserverRecords() {
    if (!state.observer) return;
    noteMutations(state.observer.takeRecords());
  }

  function noteMutations(records) {
    if (!hasExternalMutation(records)) return false;
    recordPageActivity();
    if (state.structureDirty) return true;
    const anchor = state.newestKept;
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      if (record.type !== 'childList') continue;
      if (anchor && anchor.contains(record.target)) continue;
      const added = record.addedNodes;
      for (let j = 0; j < added.length; j++) {
        if (added[j].nodeType === 1) {
          state.structureDirty = true;
          return true;
        }
      }
    }
    return true;
  }

  // --- AŞAMALI BLOK KALDIRMA VE ARŞİVLEME ---
  function collectInterleavedShortSiblings(parents, toRemove, kept) {
    if (!parents || parents.length === 0 || toRemove.length === 0) return toRemove;
    const toRemoveSet = new Set(toRemove);
    const keptSet = new Set(kept);
    const anchor = kept.length > 0 ? kept[0] : null;
    const extras = [];

    for (let p = 0; p < parents.length; p++) {
      const parent = parents[p];
      if (!parent || !parent.children) continue;
      const children = parent.children;

      let firstRemovedIdx = -1;
      let lastRemovedIdx = -1;
      let anchorIdx = -1;

      for (let i = 0; i < children.length; i++) {
        const c = children[i];
        if (toRemoveSet.has(c)) {
          if (firstRemovedIdx === -1) firstRemovedIdx = i;
          lastRemovedIdx = i;
        }
        if (anchor && (c === anchor || (c.contains && c.contains(anchor)))) {
          anchorIdx = i;
        }
      }

      if (firstRemovedIdx === -1) continue;
      const stopIdx = anchorIdx !== -1 ? anchorIdx : lastRemovedIdx + 1;

      for (let i = firstRemovedIdx; i < stopIdx; i++) {
        const c = children[i];
        if (!c || toRemoveSet.has(c) || keptSet.has(c)) continue;
        if (c.getAttribute(CONFIG.PRUNED_ATTR) === '1') continue;
        if (state.archivedElements.has(c)) continue;
        if (isHardProtectedElement(c)) continue;
        if (hasPromptOrHud(c) || hasSidebarThreadList(c)) continue;
        if (containsAnyNode(c, keptSet)) continue;
        if (anchor && !(c.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING)) {
          continue;
        }
        toRemoveSet.add(c);
        extras.push(c);
      }
    }

    if (extras.length === 0) return toRemove;
    return sortInDocumentOrder(filterOutermost(toRemove.concat(extras)));
  }

  function removeAndArchiveBatch(toRemoveRaw, kept, parents) {
    const batch = collectInterleavedShortSiblings(parents, toRemoveRaw, kept);
    if (batch.length === 0) return 0;

    // Aşama 1: DOM'dan sökmeden önce benzersiz stilleri kurtar ve medyaları durdur.
    const safeToProcess = [];
    for (let i = 0; i < batch.length; i++) {
      const el = batch[i];
      if (!el || !el.isConnected) continue;
      if (state.archivedElements.has(el)) continue;
      if (el.getAttribute(CONFIG.PRUNED_ATTR) === '1') continue;
      if (isHardProtectedElement(el)) continue;
      if (hasPromptOrHud(el) || hasSidebarThreadList(el)) continue;
      rescueLightDomStyles(el);
      stripMediaInSubtree(el);
      safeToProcess.push(el);
    }

    // Aşama 2: Korumalı etiket içermeyenleri ters sırada tek seferde .remove() ile sök;
    // içinde <header>/<nav>/<aside>/<form>/<style>/<script> barındıran eski blokların
    // korumalı etiketlerine dokunmadan tüm ağır alt dallarını buda.
    const results = new Array(safeToProcess.length);
    for (let i = safeToProcess.length - 1; i >= 0; i--) {
      const el = safeToProcess[i];
      if (!el || !el.isConnected) continue;
      if (hasProtectedTagInSubtree(el)) {
        const text = pruneNonProtectedDescendants(el);
        results[i] = { el, mode: 'pruned', text };
      } else {
        try {
          el.remove();
          results[i] = { el, mode: 'removed', text: '' };
        } catch (_) {}
      }
    }

    // Aşama 3: Ayırılmış (detached) düğümlerden kronolojik sırada düz metin çıkar ve arşivle.
    let removedCount = 0;
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      if (!r || !r.el || state.archivedElements.has(r.el)) continue;
      state.archivedElements.add(r.el);
      // Metin çıkarma pahalıdır: sökülen düğüm saklanır, metne boş zamanda çevrilir.
      const entry = r.mode === 'pruned' ? r.text : r.el;
      if (entry) {
        state.archivedHistory.push(entry);
      }
      removedCount++;
    }

    if (removedCount > 0) scheduleArchiveFlush();
    return removedCount;
  }

  // --- BOŞ ZAMANDA ARŞİV METNİ ÇIKARMA ---
  let flushScheduled = false;
  let flushCursor = 0;

  function resolveArchiveEntry(list, i) {
    if (typeof list[i] !== 'string') list[i] = extractDetachedBlockText(list[i]);
  }

  function flushArchive(deadline) {
    flushScheduled = false;
    const list = state.archivedHistory;
    do {
      if (flushCursor >= list.length) return;
      resolveArchiveEntry(list, flushCursor++);
    } while (deadline && deadline.timeRemaining() > 4);
    scheduleArchiveFlush();
  }

  function scheduleArchiveFlush() {
    if (flushScheduled) return;
    flushScheduled = true;
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(flushArchive, { timeout: 1000 });
    } else {
      setTimeout(flushArchive, 50);
    }
  }

  // KURAL 3: nav, aside, header, form, textarea, style, script hariç son mesajların yukarısında
  // kalan TÜM eski <img>, <video>, <canvas>, <iframe>, <pre>, <code> etiketlerini hemen temizle/düzleştir.
  function sweepOlderMediaAndCode(roots, keptBlocks, forceAll, isStreamingRecent) {
    const fastCount = getFastElementCount();
    const oldestKept = keptBlocks && keptBlocks.length > 0 ? keptBlocks[0] : null;
    const newestKept = keptBlocks && keptBlocks.length > 0 ? keptBlocks[keptBlocks.length - 1] : null;
    const isOverTarget = fastCount > CONFIG.DOM_TARGET_CEILING;

    for (let r = 0; r < roots.length; r++) {
      const subtreeRoots = collectSubtreeRoots(roots[r]);
      for (let s = 0; s < subtreeRoots.length; s++) {
        let items = null;
        try {
          items = subtreeRoots[s].querySelectorAll(CONFIG.MEDIA_AND_CODE_SELECTOR);
        } catch (_) {
          continue;
        }

        for (let i = 0; i < items.length; i++) {
          const el = items[i];
          if (!el || !el.isConnected) continue;
          if (isInsideProtected(el)) continue;

          const isCode = el.tagName === 'PRE' || el.tagName === 'CODE';
          const inNewest = newestKept && (el === newestKept || newestKept.contains(el));
          const inOldestOfTwo =
            oldestKept &&
            oldestKept !== newestKept &&
            (el === oldestKept || oldestKept.contains(el));

          if (inNewest) {
            if (isCode && (forceAll || !isStreamingRecent || isOverTarget)) {
              const th =
                forceAll || fastCount > CONFIG.FORCE_FLATTEN_NODE_THRESHOLD
                  ? 1
                  : CONFIG.FLATTEN_SPAN_THRESHOLD_LAST;
              flattenSingleCodeBlock(el, th);
            } else if (!isCode && forceAll) {
              stripSingleMediaNode(el);
            }
            continue;
          }

          if (inOldestOfTwo) {
            if (isCode) {
              flattenSingleCodeBlock(el, 1);
            } else if (forceAll || isOverTarget) {
              stripSingleMediaNode(el);
            }
            continue;
          }

          const isAboveKept =
            !oldestKept ||
            Boolean(el.compareDocumentPosition(oldestKept) & Node.DOCUMENT_POSITION_FOLLOWING);

          if (isAboveKept || forceAll || isOverTarget) {
            if (isCode) {
              flattenSingleCodeBlock(el, 1);
            } else {
              stripSingleMediaNode(el);
            }
          }
        }
      }
    }
  }

  // --- ANA TEMİZLEME MOTORU ---
  function runCleanupPass(keepCount, options) {
    const opts = options || {};
    if (state.isCleaning || !document.documentElement) return 0;
    // Otomatik geçiş, "Şimdi Temizle" ve forceClean dahil tüm silme yolları buradan geçer.
    if (isPlainGoogleSearch(getRouteInfo(window.location.href))) return 0;

    state.isCleaning = true;
    let totalRemoved = 0;
    const passStart = performance.now();

    try {
      drainObserverRecords();
      state.structureDirty = false;
      pruneShadowRoots();

      const aiPage = isAiModeUrl(state.routeInfo) || hasTurnMarkerInDom();
      if (
        !state.userToggledTurbo &&
        aiPage &&
        !state.turboEnabled &&
        !isExcludedUrl(state.routeInfo.host, state.routeInfo.href)
      ) {
        state.turboEnabled = true;
        updateTurboButton();
      }

      if (!opts.force && !state.turboEnabled) {
        return 0;
      }

      const roots = getSearchRoots();
      let discovery = discoverBlocks(keepCount, roots);
      state.lastSelectorMode = discovery.mode;
      state.lastDetectedCount = discovery.blocks.length;

      let kept = [];
      if (discovery.blocks.length > keepCount) {
        const keepStart = discovery.blocks.length - keepCount;
        const toRemove = discovery.blocks.slice(0, keepStart);
        kept = discovery.blocks.slice(keepStart);

        const removed = removeAndArchiveBatch(toRemove, kept, discovery.parents);
        totalRemoved += removed;

        if (removed > 0) {
          for (let i = 0; i < discovery.parents.length; i++) {
            state.feedParents.add(discovery.parents[i]);
          }
        }
      } else {
        kept = discovery.blocks.slice();
      }

      // İkinci güvenlik geçişi: turn-selector kısmi eşleşme yapıp DOM hâlâ 2.500 üzerindeyse
      // son korunan mesajların yukarısındaki tüm geniş kardeş bloklarını tekrar tara ve sil.
      if (kept.length > 0 && getFastElementCount() > CONFIG.DOM_TARGET_CEILING) {
        const protectSet = new Set(kept);
        const anchor = kept[0];
        const fallback = discoverHeuristicBlocks(roots, 2, protectSet);
        if (fallback.blocks.length > 0) {
          const olderAbove = [];
          for (let i = 0; i < fallback.blocks.length; i++) {
            const b = fallback.blocks[i];
            if (containsAnyNode(b, protectSet)) continue;
            if (b.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING) {
              olderAbove.push(b);
            }
          }
          if (olderAbove.length > 0) {
            const extraRemoved = removeAndArchiveBatch(olderAbove, kept, fallback.parents);
            if (extraRemoved > 0) {
              totalRemoved += extraRemoved;
              state.lastSelectorMode = discovery.mode + '+fallback';
              for (let i = 0; i < fallback.parents.length; i++) {
                state.feedParents.add(fallback.parents[i]);
              }
            }
          }
        }
      }

      // Kalan en eski mesaj bloğunda ekran dışı yerleşim/boyama tasarrufu.
      if (kept.length >= 2) {
        for (let i = 0; i < kept.length - 1; i++) {
          const el = kept[i];
          if (el && el.isConnected && hasMoreThanElements(el, 40)) {
            try {
              el.style.contentVisibility = 'auto';
              el.style.containIntrinsicSize = 'auto 500px';
            } catch (_) {}
          }
        }
      }

      const isStreamingRecent =
        !state.isSettled && performance.now() - state.lastActivityTime < CONFIG.STREAMING_GRACE_MS;

      sweepOlderMediaAndCode(roots, kept, Boolean(opts.force), isStreamingRecent);
      state.newestKept = kept.length > 0 ? kept[kept.length - 1] : null;
      state.lastFullPass = passStart;
      state.keptBlocks = kept;
      if (isStreamingRecent && state.rescanTimer === null) {
        state.rescanTimer = setTimeout(() => {
          state.rescanTimer = null;
          fullPass();
        }, CONFIG.FULL_RESCAN_MS);
      }
    } catch (_) {
      // Sayfa akışını hiçbir hata kesintiye uğratmasın.
    } finally {
      if (state.observer) {
        try {
          state.observer.takeRecords();
        } catch (_) {}
      }
      state.isCleaning = false;
      state.lastPassEnd = performance.now();
      state.lastPassCost = state.lastPassEnd - passStart;
    }

    if (totalRemoved > 0 || opts.force) {
      updateArchiveCounter();
      if (opts.force) {
        updateDomCounter();
      }
    }

    return totalRemoved;
  }

  // --- ZAMANLAMA (yalnızca DOM değişince; sabit aralıklı throttle) ---
  function fullPass() {
    if (state.turboEnabled) runCleanupPass(CONFIG.KEEP_DEFAULT, { force: false });
  }

  function autoPass() {
    state.passTimer = null;
    const anchor = state.newestKept;
    // Değişiklik yalnızca son mesajın içindeyse (yanıt akışı) tüm DOM'u tarama.
    if (
      !state.structureDirty &&
      anchor &&
      anchor.isConnected &&
      performance.now() - state.lastFullPass < CONFIG.FULL_RESCAN_MS
    ) {
      if (state.rescanTimer === null) {
        state.rescanTimer = setTimeout(() => {
          state.rescanTimer = null;
          fullPass();
        }, CONFIG.FULL_RESCAN_MS);
      }
      return;
    }
    fullPass();
  }

  // Her mutation'da timer iptal edilmez: kesintisiz akışta da temizlik çalışır.
  // Pahalı bir geçişten sonra aralık uzar (CPU payı en fazla ~%20).
  function scheduleCleanup() {
    if (!state.turboEnabled || state.passTimer !== null) return;
    const now = performance.now();
    const base =
      now < state.aggressiveUntil ? CONFIG.THROTTLE_BOOT_MS : CONFIG.THROTTLE_MS;
    const gap = Math.max(base, state.lastPassCost * 4);
    state.passTimer = setTimeout(autoPass, Math.max(16, gap - (now - state.lastPassEnd)));
  }

  function cancelScheduledPasses() {
    clearTimeout(state.passTimer);
    clearTimeout(state.rescanTimer);
    state.passTimer = null;
    state.rescanTimer = null;
  }

  // --- KRONOMETRE ---
  function formatDuration(ms) {
    const clamped = Math.max(0, ms);
    const totalTenths = Math.floor(clamped / 100);
    const tenths = totalTenths % 10;
    const totalSeconds = Math.floor(totalTenths / 10);
    const seconds = totalSeconds % 60;
    const minutes = Math.floor(totalSeconds / 60);
    const mm = minutes < 10 ? '0' + minutes : String(minutes);
    const ss = seconds < 10 ? '0' + seconds : String(seconds);
    return mm + ' dk ' + ss + '.' + tenths + ' sn';
  }

  function updateClockAndSettle() {
    if (state.isSettled) return;

    const now = performance.now();
    const elapsed = now - state.routeStartTime;
    const ready = document.readyState !== 'loading';
    const quietMs = now - state.lastActivityTime;
    const hasActivityOrTimeout =
      state.sawRouteActivity || elapsed >= CONFIG.STATIC_FALLBACK_SETTLE_MS;

    if (ready && hasActivityOrTimeout && quietMs >= CONFIG.QUIET_WINDOW_MS) {
      if (hasVisibleLoadingIndicator()) {
        state.lastActivityTime = now;
      } else {
        state.isSettled = true;
        clearInterval(state.clockTimer);
        state.clockTimer = null;
        state.settledText = '✅ Sohbet Tam Açılış: ' + formatDuration(elapsed);
        renderClock(state.settledText, true);
        return;
      }
    }

    renderClock('⏳ Yükleniyor... ' + formatDuration(elapsed), false);
  }

  function handleRouteTransition(sourceType) {
    let next = null;
    try {
      next = getRouteInfo(window.location.href);
    } catch (_) {
      return;
    }

    if (next.key === state.routeInfo.key) return;

    const isInitialEnrichment =
      sourceType === 'replaceState' &&
      next.pathname === state.routeInfo.pathname &&
      next.q === state.routeInfo.q &&
      !state.routeInfo.mstk &&
      Boolean(next.mstk);

    state.routeInfo = next;

    if (isExcludedUrl(next.host, next.href)) {
      state.turboEnabled = false;
      updateTurboButton();
      return;
    }

    if (!state.userToggledTurbo) {
      state.turboEnabled = shouldAutoEnableTurbo();
      updateTurboButton();
    }

    if (!isInitialEnrichment) {
      const now = performance.now();
      state.routeStartTime = now;
      state.lastActivityTime = now;
      state.sawRouteActivity = false;
      state.isSettled = false;
      state.settledText = '';
      state.archivedHistory = [];
      state.archivedElements = new WeakSet();
      state.feedParents = new WeakSet();
      cancelScheduledPasses();
      state.newestKept = null;
      state.keptBlocks = [];
      state.structureDirty = true;
      flushCursor = 0;
      updateArchiveCounter();
      renderClock('⏳ Yükleniyor... 00 dk 00.0 sn', false);
      state.aggressiveUntil = now + CONFIG.AGGRESSIVE_WINDOW_MS;
      startClock();
      fullPass();
    }
  }

  function installHistoryHooks() {
    try {
      const proto = window.History && window.History.prototype;
      if (proto) {
        const origPush = proto.pushState;
        if (typeof origPush === 'function') {
          proto.pushState = function pushStatePatched() {
            const ret = origPush.apply(this, arguments);
            handleRouteTransition('pushState');
            return ret;
          };
        }

        const origReplace = proto.replaceState;
        if (typeof origReplace === 'function') {
          proto.replaceState = function replaceStatePatched() {
            const ret = origReplace.apply(this, arguments);
            handleRouteTransition('replaceState');
            return ret;
          };
        }
      }
    } catch (_) {}

    window.addEventListener(
      'popstate',
      () => {
        handleRouteTransition('popstate');
      },
      { passive: true }
    );
  }

  // --- YEDEKLEME VE DIŞA AKTARMA ---
  function buildExportText() {
    const list = state.archivedHistory;
    for (let i = 0; i < list.length; i++) resolveArchiveEntry(list, i);
    const chunks = list.filter(Boolean);
    const discovery = discoverBlocks(CONFIG.KEEP_DEFAULT);
    const liveBlocks = sortInDocumentOrder(
      filterOutermost([
        ...new Set([...discovery.blocks, ...state.keptBlocks.filter((el) => el.isConnected)]),
      ])
    );

    for (let i = 0; i < liveBlocks.length; i++) {
      const el = liveBlocks[i];
      if (!el || !el.isConnected) continue;
      if (state.archivedElements.has(el)) continue;
      if (el.getAttribute(CONFIG.PRUNED_ATTR) === '1') continue;
      const text = extractLiveBlockText(el);
      if (text.length > 0) chunks.push(text);
    }

    return chunks.join(CONFIG.SEPARATOR);
  }

  function flashButtonLabel(btn, tempLabel, originalLabelFn) {
    if (!btn) return;
    btn.textContent = tempLabel;
    setTimeout(() => {
      try {
        btn.textContent = originalLabelFn();
      } catch (_) {}
    }, 1500);
  }

  function clickDownloadAnchor(href) {
    const a = document.createElement('a');
    a.href = href;
    a.download = CONFIG.BACKUP_FILENAME;
    a.rel = 'noopener';
    a.style.display = 'none';
    a.addEventListener('click', (e) => e.stopPropagation());
    const mount = state.hudShadow || document.body || document.documentElement;
    mount.appendChild(a);
    a.click();
    a.remove();
  }

  function triggerDownloadFromHud() {
    const content = buildExportText();
    const btn = state.hudRefs ? state.hudRefs.btnExport : null;
    if (!content) {
      flashButtonLabel(btn, 'Kayıt Yok', () => 'Geçmişi İndir (.txt)');
      return;
    }

    const payload = '\uFEFF' + content;
    let triggered = false;

    try {
      const blob = new Blob([payload], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      clickDownloadAnchor(url);
      setTimeout(() => {
        try {
          URL.revokeObjectURL(url);
        } catch (_) {}
      }, 15000);
      triggered = true;
    } catch (_) {}

    if (!triggered) {
      try {
        clickDownloadAnchor('data:text/plain;charset=utf-8,' + encodeURIComponent(payload));
        triggered = true;
      } catch (_) {}
    }

    if (triggered) {
      flashButtonLabel(btn, 'İndirme Başlatıldı', () => 'Geçmişi İndir (.txt)');
      return;
    }

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard
        .writeText(content)
        .then(() => {
          flashButtonLabel(btn, 'Panoya Kopyalandı', () => 'Geçmişi İndir (.txt)');
        })
        .catch(() => {
          flashButtonLabel(btn, 'İndirme Engellendi', () => 'Geçmişi İndir (.txt)');
        });
    } else {
      flashButtonLabel(btn, 'İndirme Engellendi', () => 'Geçmişi İndir (.txt)');
    }
  }

  // --- KONTROL PANELİ (HUD - SHADOW DOM + TRUSTED TYPES SAFE + CSP SAFE) ---
  const HUD_CSS = `
    :host {
      all: initial;
      position: fixed;
      top: 16px;
      right: 16px;
      z-index: 2147483647;
      display: block;
      font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #f1f5f9;
      user-select: none;
      -webkit-user-select: none;
    }
    .panel {
      width: 248px;
      background: rgba(15, 17, 23, 0.97);
      border: 1px solid rgba(148, 163, 184, 0.22);
      border-radius: 12px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
      overflow: hidden;
      font-size: 12px;
      line-height: 1.35;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 10px;
      background: rgba(30, 41, 59, 0.72);
      border-bottom: 1px solid rgba(148, 163, 184, 0.14);
      cursor: grab;
      touch-action: none;
    }
    .header:active {
      cursor: grabbing;
    }
    .title {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #e2e8f0;
    }
    .min-btn {
      width: 20px;
      height: 20px;
      padding: 0;
      border: 1px solid rgba(148, 163, 184, 0.25);
      border-radius: 6px;
      background: rgba(15, 23, 42, 0.7);
      color: #cbd5e1;
      font-size: 13px;
      line-height: 1;
      cursor: pointer;
    }
    .min-btn:hover {
      background: rgba(51, 65, 85, 0.9);
      color: #ffffff;
    }
    .body {
      padding: 9px 10px 10px;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .body.hidden {
      display: none;
    }
    .clock {
      padding: 6px 8px;
      border-radius: 8px;
      background: rgba(30, 41, 59, 0.65);
      border: 1px solid rgba(148, 163, 184, 0.15);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 11px;
      font-weight: 600;
      color: #fbbf24;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .clock.settled {
      color: #4ade80;
      background: rgba(20, 83, 45, 0.35);
      border-color: rgba(74, 222, 128, 0.32);
    }
    .metrics {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 11px;
      color: #cbd5e1;
      padding: 0 2px;
    }
    .sep {
      color: #64748b;
    }
    .actions {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .btn {
      width: 100%;
      padding: 6px 9px;
      border-radius: 8px;
      border: 1px solid rgba(148, 163, 184, 0.24);
      background: rgba(30, 41, 59, 0.85);
      color: #f8fafc;
      font-size: 11px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      text-align: center;
      transition: background 0.12s ease, border-color 0.12s ease;
    }
    .btn:hover {
      background: rgba(51, 65, 85, 0.95);
      border-color: rgba(148, 163, 184, 0.45);
    }
    .btn:active {
      transform: translateY(1px);
    }
    .btn-clean {
      background: rgba(185, 28, 28, 0.28);
      border-color: rgba(248, 113, 113, 0.35);
      color: #fecaca;
    }
    .btn-clean:hover {
      background: rgba(185, 28, 28, 0.48);
    }
    .btn-turbo-on {
      background: rgba(21, 128, 61, 0.32);
      border-color: rgba(74, 222, 128, 0.4);
      color: #bbf7d0;
    }
    .btn-turbo-on:hover {
      background: rgba(21, 128, 61, 0.5);
    }
    .btn-turbo-off {
      background: rgba(71, 85, 105, 0.35);
      border-color: rgba(148, 163, 184, 0.3);
      color: #cbd5e1;
    }
  `;

  function applyHostStyles(host) {
    host.style.all = 'initial';
    host.style.position = 'fixed';
    host.style.top = '16px';
    host.style.right = '16px';
    host.style.zIndex = CONFIG.HUD_Z_INDEX;
    host.style.display = 'block';
    host.style.pointerEvents = 'auto';
  }

  function applyFallbackStyles(refs) {
    const p = refs.panel.style;
    p.width = '248px';
    p.backgroundColor = 'rgba(15, 17, 23, 0.94)';
    p.border = '1px solid rgba(148, 163, 184, 0.25)';
    p.borderRadius = '12px';
    p.overflow = 'hidden';
    p.fontFamily = 'ui-sans-serif, system-ui, "Segoe UI", sans-serif';
    p.fontSize = '12px';
    p.color = '#f1f5f9';
    p.boxShadow = '0 12px 32px rgba(0, 0, 0, 0.45)';

    const h = refs.header.style;
    h.display = 'flex';
    h.alignItems = 'center';
    h.justifyContent = 'space-between';
    h.padding = '8px 10px';
    h.backgroundColor = 'rgba(30, 41, 59, 0.8)';
    h.cursor = 'grab';

    refs.title.style.fontSize = '11px';
    refs.title.style.fontWeight = '700';
    refs.title.style.color = '#e2e8f0';

    const m = refs.minBtn.style;
    m.width = '20px';
    m.height = '20px';
    m.borderRadius = '6px';
    m.border = '1px solid rgba(148, 163, 184, 0.25)';
    m.backgroundColor = 'rgba(15, 23, 42, 0.8)';
    m.color = '#cbd5e1';
    m.cursor = 'pointer';

    const b = refs.body.style;
    b.padding = '9px 10px 10px';
    b.display = 'flex';
    b.flexDirection = 'column';
    b.gap = '7px';

    const c = refs.clock.style;
    c.padding = '6px 8px';
    c.borderRadius = '8px';
    c.backgroundColor = 'rgba(30, 41, 59, 0.7)';
    c.fontFamily = 'ui-monospace, Consolas, monospace';
    c.fontSize = '11px';
    c.fontWeight = '600';
    c.color = '#fbbf24';

    const mt = refs.metrics.style;
    mt.display = 'flex';
    mt.justifyContent = 'space-between';
    mt.fontFamily = 'ui-monospace, Consolas, monospace';
    mt.fontSize = '11px';
    mt.color = '#cbd5e1';

    refs.actions.style.display = 'flex';
    refs.actions.style.flexDirection = 'column';
    refs.actions.style.gap = '5px';

    [refs.btnClean, refs.btnExport, refs.btnTurbo].forEach((btn) => {
      btn.style.width = '100%';
      btn.style.padding = '6px 9px';
      btn.style.borderRadius = '8px';
      btn.style.border = '1px solid rgba(148, 163, 184, 0.25)';
      btn.style.backgroundColor = 'rgba(30, 41, 59, 0.9)';
      btn.style.color = '#f8fafc';
      btn.style.fontSize = '11px';
      btn.style.fontWeight = '600';
      btn.style.cursor = 'pointer';
    });
  }

  function clampHudPosition() {
    const host = state.hudHost;
    if (!host || !host.isConnected) return;
    if (host.style.right && host.style.right !== 'auto') return;
    const rect = host.getBoundingClientRect();
    const maxLeft = Math.max(4, window.innerWidth - rect.width - 4);
    const maxTop = Math.max(4, window.innerHeight - rect.height - 4);
    const nextLeft = Math.min(Math.max(4, rect.left), maxLeft);
    const nextTop = Math.min(Math.max(4, rect.top), maxTop);
    host.style.left = nextLeft + 'px';
    host.style.top = nextTop + 'px';
  }

  function bindDragging(host, handle) {
    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;
    let width = 248;
    let height = 160;

    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (e.target && e.target.tagName === 'BUTTON') return;
      const rect = host.getBoundingClientRect();
      dragging = true;
      width = rect.width;
      height = rect.height;
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      host.style.left = rect.left + 'px';
      host.style.top = rect.top + 'px';
      host.style.right = 'auto';
      try {
        handle.setPointerCapture(e.pointerId);
      } catch (_) {}
      e.preventDefault();
      e.stopPropagation();
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const maxLeft = Math.max(4, window.innerWidth - width - 4);
      const maxTop = Math.max(4, window.innerHeight - height - 4);
      const nextLeft = Math.min(Math.max(4, e.clientX - offsetX), maxLeft);
      const nextTop = Math.min(Math.max(4, e.clientY - offsetY), maxTop);
      host.style.left = nextLeft + 'px';
      host.style.top = nextTop + 'px';
      e.stopPropagation();
    });

    const stopDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      try {
        if (handle.hasPointerCapture && handle.hasPointerCapture(e.pointerId)) {
          handle.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}
      e.stopPropagation();
    };

    handle.addEventListener('pointerup', stopDrag);
    handle.addEventListener('pointercancel', stopDrag);

    if (!state.hudResizeBound) {
      state.hudResizeBound = true;
      window.addEventListener('resize', clampHudPosition, { passive: true });
    }
  }

  function renderClock(text, settled) {
    if (!state.hudRefs) return;
    if (text === state.lastClockText && settled === state.lastClockSettled) return;
    state.lastClockText = text;
    state.lastClockSettled = settled;
    const el = state.hudRefs.clock;
    el.textContent = text;
    if (settled) {
      el.classList.add('settled');
      el.style.color = '#4ade80';
      el.style.backgroundColor = 'rgba(20, 83, 45, 0.35)';
      el.style.borderColor = 'rgba(74, 222, 128, 0.32)';
    } else {
      el.classList.remove('settled');
      el.style.color = '#fbbf24';
      el.style.backgroundColor = 'rgba(30, 41, 59, 0.65)';
      el.style.borderColor = 'rgba(148, 163, 184, 0.15)';
    }
  }

  function updateDomCounter() {
    if (!state.hudRefs) return;
    const count = getFastElementCount();
    const formatted = 'DOM: ' + count.toLocaleString('tr-TR') + ' node';
    if (formatted !== state.lastDomText) {
      state.lastDomText = formatted;
      state.hudRefs.domLabel.textContent = formatted;
    }
  }

  function updateArchiveCounter() {
    if (!state.hudRefs) return;
    const count = state.archivedHistory.length;
    if (count !== state.lastArchiveCount) {
      state.lastArchiveCount = count;
      state.hudRefs.archiveLabel.textContent = 'Arşiv: ' + count + ' blok';
    }
  }

  // Sayfa animasyonlarını kısaltır ve ekran dışı eski mesajların çizimini atlatır.
  // 1ms (0 değil): animationend/transitionend bekleyen sayfa kodu bozulmaz.
  const TURBO_CSS = `
    *, *::before, *::after {
      animation-duration: 1ms !important;
      animation-delay: 0s !important;
      animation-iteration-count: 1 !important;
      transition-duration: 1ms !important;
      transition-delay: 0s !important;
      scroll-behavior: auto !important;
    }
    [data-scope-id="turn"]:not(:nth-last-child(-n+2)) {
      content-visibility: auto;
      contain-intrinsic-size: auto 500px;
    }
  `;

  function applyTurboCss() {
    try {
      if (!state.turboSheet) {
        if (!state.turboEnabled) return;
        state.turboSheet = new CSSStyleSheet();
        state.turboSheet.replaceSync(TURBO_CSS);
      }
      state.turboSheet.disabled = !state.turboEnabled;
      if (!document.adoptedStyleSheets.includes(state.turboSheet)) {
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, state.turboSheet];
      }
    } catch (_) {}
  }

  function updateTurboButton() {
    applyTurboCss();
    if (!state.hudRefs) return;
    const btn = state.hudRefs.btnTurbo;
    if (state.turboEnabled) {
      btn.textContent = 'Turbo Modu: AÇIK';
      btn.className = 'btn btn-turbo-on';
      btn.style.backgroundColor = 'rgba(21, 128, 61, 0.32)';
      btn.style.borderColor = 'rgba(74, 222, 128, 0.4)';
      btn.style.color = '#bbf7d0';
    } else {
      btn.textContent = 'Turbo Modu: KAPALI';
      btn.className = 'btn btn-turbo-off';
      btn.style.backgroundColor = 'rgba(71, 85, 105, 0.35)';
      btn.style.borderColor = 'rgba(148, 163, 184, 0.3)';
      btn.style.color = '#cbd5e1';
    }
  }

  function ensureHud() {
    const docEl = document.documentElement;
    if (!docEl) return false;
    if (state.hudHost && state.hudHost.isConnected) return true;

    const existing = document.getElementById(CONFIG.HUD_ID);
    if (existing) {
      existing.remove();
    }

    const host = document.createElement('div');
    host.id = CONFIG.HUD_ID;
    applyHostStyles(host);

    state.creatingOwnShadow = true;
    let shadow = null;
    try {
      shadow = host.attachShadow({ mode: 'open' });
    } catch (_) {
      state.creatingOwnShadow = false;
      return false;
    }
    state.creatingOwnShadow = false;

    let sheetApplied = false;
    try {
      if (typeof CSSStyleSheet === 'function' && 'adoptedStyleSheets' in shadow) {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(HUD_CSS);
        shadow.adoptedStyleSheets = [sheet];
        sheetApplied = true;
      }
    } catch (_) {
      sheetApplied = false;
    }

    // Trusted Types uyumluluğu: sıfır innerHTML; tamamen createElement + textContent.
    const panel = document.createElement('div');
    panel.className = 'panel';

    const header = document.createElement('div');
    header.className = 'header';

    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = 'TurboWeb Opt';

    const minBtn = document.createElement('button');
    minBtn.type = 'button';
    minBtn.className = 'min-btn';
    minBtn.textContent = '–';
    minBtn.title = 'Küçült / Büyüt';

    header.appendChild(title);
    header.appendChild(minBtn);

    const body = document.createElement('div');
    body.className = 'body';

    const clock = document.createElement('div');
    clock.className = 'clock';
    clock.textContent = state.isSettled
      ? state.settledText
      : '⏳ Yükleniyor... ' + formatDuration(performance.now() - state.routeStartTime);

    const metrics = document.createElement('div');
    metrics.className = 'metrics';

    const domLabel = document.createElement('span');
    domLabel.textContent = 'DOM: – node';

    const sep = document.createElement('span');
    sep.className = 'sep';
    sep.textContent = '|';

    const archiveLabel = document.createElement('span');
    archiveLabel.textContent = 'Arşiv: ' + state.archivedHistory.length + ' blok';

    metrics.appendChild(domLabel);
    metrics.appendChild(sep);
    metrics.appendChild(archiveLabel);

    const actions = document.createElement('div');
    actions.className = 'actions';

    const btnClean = document.createElement('button');
    btnClean.type = 'button';
    btnClean.className = 'btn btn-clean';
    btnClean.textContent = 'Şimdi Temizle (Agresif)';

    const btnExport = document.createElement('button');
    btnExport.type = 'button';
    btnExport.className = 'btn';
    btnExport.textContent = 'Geçmişi İndir (.txt)';

    const btnTurbo = document.createElement('button');
    btnTurbo.type = 'button';
    btnTurbo.className = 'btn';

    actions.appendChild(btnClean);
    actions.appendChild(btnExport);
    actions.appendChild(btnTurbo);

    body.appendChild(clock);
    body.appendChild(metrics);
    body.appendChild(actions);

    panel.appendChild(header);
    panel.appendChild(body);
    shadow.appendChild(panel);

    state.hudHost = host;
    state.hudShadow = shadow;
    state.hudRefs = {
      panel,
      header,
      title,
      minBtn,
      body,
      clock,
      metrics,
      domLabel,
      archiveLabel,
      actions,
      btnClean,
      btnExport,
      btnTurbo,
    };

    if (!sheetApplied) {
      applyFallbackStyles(state.hudRefs);
    }

    const stopPropagation = (e) => e.stopPropagation();
    ['keydown', 'keyup', 'keypress', 'mousedown', 'click'].forEach((ev) => {
      panel.addEventListener(ev, stopPropagation);
    });

    minBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.hudMinimized = !state.hudMinimized;
      if (state.hudMinimized) {
        body.classList.add('hidden');
        body.style.display = 'none';
        minBtn.textContent = '+';
      } else {
        body.classList.remove('hidden');
        body.style.display = 'flex';
        minBtn.textContent = '–';
      }
      clampHudPosition();
    });

    btnClean.addEventListener('click', (e) => {
      e.stopPropagation();
      const removed = runCleanupPass(CONFIG.KEEP_AGGRESSIVE, { force: true });
      flashButtonLabel(
        btnClean,
        removed > 0 ? 'Temizlendi (-' + removed + ' blok)' : 'Temiz (Son 1 mesaj)',
        () => 'Şimdi Temizle (Agresif)'
      );
    });

    btnExport.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerDownloadFromHud();
    });

    btnTurbo.addEventListener('click', (e) => {
      e.stopPropagation();
      state.userToggledTurbo = true;
      state.turboEnabled = !state.turboEnabled;
      updateTurboButton();
      if (state.turboEnabled) {
        runCleanupPass(CONFIG.KEEP_DEFAULT, { force: false });
        scheduleCleanup();
      }
    });

    bindDragging(host, header);

    docEl.appendChild(host);
    updateTurboButton();
    updateArchiveCounter();
    updateDomCounter();

    if (state.observer) {
      try {
        state.observer.takeRecords();
      } catch (_) {}
    }

    return true;
  }

  // --- BAŞLATMA VE GÖZLEMCİ ---
  function initObserver() {
    if (state.observer || typeof MutationObserver !== 'function') return;
    state.observer = new MutationObserver((records) => {
      if (state.isCleaning) return;
      if (noteMutations(records)) scheduleCleanup();
    });
    observeRoot(document);
  }

  function startClock() {
    if (state.clockTimer === null) {
      state.clockTimer = setInterval(updateClockAndSettle, CONFIG.CLOCK_INTERVAL_MS);
    }
  }

  function startSchedulers() {
    if (state.domCountTimer === null) {
      state.domCountTimer = setInterval(() => {
        if (!state.hudHost || !state.hudHost.isConnected) ensureHud();
        applyTurboCss();
        if (!document.hidden && !state.hudMinimized) updateDomCounter();
      }, CONFIG.DOM_COUNTER_INTERVAL_MS);
    }
    startClock();
  }

  // İsteğe bağlı Tauri Rust köprüsü / DevTools teşhis erişimi.
  try {
    window.__TURBOWEB_OPT__ = {
      getExportText: buildExportText,
      getStats: () => ({
        domNodes: getFastElementCount(),
        archivedBlocks: state.archivedHistory.length,
        turboEnabled: state.turboEnabled,
        settled: state.isSettled,
        selectorMode: state.lastSelectorMode,
        lastDetectedCount: state.lastDetectedCount,
        elapsedText: state.isSettled
          ? state.settledText
          : formatDuration(performance.now() - state.routeStartTime),
      }),
      forceClean: () => runCleanupPass(CONFIG.KEEP_AGGRESSIVE, { force: true }),
    };
  } catch (_) {}

  installHistoryHooks();
  initObserver();

  function bootDom() {
    ensureHud();
    if (!state.userToggledTurbo && shouldAutoEnableTurbo()) {
      state.turboEnabled = true;
      updateTurboButton();
    }
    if (state.turboEnabled) {
      runCleanupPass(CONFIG.KEEP_DEFAULT, { force: false });
    }
    updateClockAndSettle();
  }

  if (document.documentElement) {
    bootDom();
  } else {
    const waitDoc = setInterval(() => {
      if (document.documentElement) {
        clearInterval(waitDoc);
        bootDom();
      }
    }, 30);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootDom, { once: true });
  }

  window.addEventListener(
    'load',
    () => {
      ensureHud();
      if (state.turboEnabled) {
        runCleanupPass(CONFIG.KEEP_DEFAULT, { force: false });
      }
      updateDomCounter();
    },
    { once: true, passive: true }
  );

  startSchedulers();
})();