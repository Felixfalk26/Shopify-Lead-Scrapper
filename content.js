(function () {
  function isVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    // Off-screen elements are still considered "present" results,
    // so we only exclude display:none / visibility hidden cases.
    return true;
  }

  function isOrganicAnchor(anchor) {
    if (!anchor) return false;

    // Skip anchors in obvious ad containers
    const adContainer = anchor.closest('#tads, #tadsb, [data-text-ad], [data-pcu], [data-ad], [data-dm]');
    if (adContainer) return false;

    const text = (anchor.textContent || '').toLowerCase();
    if (text.includes('ad·') || text === 'ad') {
      return false;
    }

    return true;
  }

  function isGoogleDomain(hostname) {
    if (!hostname) return false;
    const lower = hostname.toLowerCase();
    if (lower === 'google.com' || lower.endsWith('.google.com')) return true;
    if (lower.startsWith('www.google.')) return true;
    if (lower.endsWith('.google')) return true;
    return false;
  }

  function shouldSkipPath(pathname) {
    if (!pathname) return false;
    if (pathname.startsWith('/imgres')) return true;
    if (pathname.startsWith('/search')) return true;
    if (pathname.startsWith('/settings')) return true;
    if (pathname.startsWith('/preferences')) return true;
    if (pathname.startsWith('/advanced_search')) return true;
    if (pathname.startsWith('/webhp')) return true;
    if (pathname.startsWith('/aclk')) return true;
    if (pathname.startsWith('/pagead')) return true;
    return false;
  }

  function cleanHref(rawHref) {
    if (!rawHref) return null;

    try {
      // Handle Google redirect URLs like /url?q=TARGET&...
      if (rawHref.startsWith('/url?') || rawHref.includes('/url?')) {
        const u = new URL(rawHref, window.location.origin);
        const q = u.searchParams.get('q') || u.searchParams.get('url');
        if (!q) return null;
        return q;
      }

      // Resolve other relative URLs
      if (rawHref.startsWith('/')) {
        const abs = new URL(rawHref, window.location.origin).href;
        return abs;
      }

      // Already absolute
      return rawHref;
    } catch {
      return null;
    }
  }

  function normalizeUrl(urlStr) {
    try {
      const u = new URL(urlStr);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        return null;
      }

      let href = u.href;
      if (!u.search && !u.hash) {
        href = href.replace(/\/$/, '');
      }

      return href;
    } catch {
      return null;
    }
  }

  function extractUrls(options) {
    const onlyMyshopify = !!options.onlyMyshopify;
    const onlyVisible = !!options.onlyVisible;
    const onlyOrganic = !!options.onlyOrganic;

    let anchors = Array.from(document.querySelectorAll('#search a[href]'));
    if (anchors.length === 0) {
      anchors = Array.from(document.querySelectorAll('a[href]'));
    }

    const seenDomains = new Set();
    const results = [];
    const hostCounts = {};

    for (const a of anchors) {
      let href = a.getAttribute('href');
      if (!href) continue;
      if (href.startsWith('#')) continue;

      if (onlyVisible && !isVisible(a)) {
        continue;
      }

      if (onlyOrganic && !isOrganicAnchor(a)) {
        continue;
      }

      const cleaned = cleanHref(href);
      if (!cleaned) continue;

      const normalized = normalizeUrl(cleaned);
      if (!normalized) continue;

      let u;
      try {
        u = new URL(normalized);
      } catch {
        continue;
      }

      const hostname = u.hostname.toLowerCase();
      const pathname = u.pathname || '/';

      if (isGoogleDomain(hostname) && shouldSkipPath(pathname)) continue;
      if (isGoogleDomain(hostname)) continue;

      const full = u.href.toLowerCase();
      if (full.includes('webcache.googleusercontent.com')) continue;
      if (full.includes('translate.google.com')) continue;
      if (full.includes('accounts.google.com')) continue;

      if (onlyMyshopify) {
        if (!(hostname === 'myshopify.com' || hostname.endsWith('.myshopify.com'))) {
          continue;
        }
      }

      // Use hostname (domain) as the output and dedupe key
      if (!seenDomains.has(hostname)) {
        seenDomains.add(hostname);
        results.push(hostname);
        hostCounts[hostname] = (hostCounts[hostname] || 0) + 1;
      }
    }

    return { urls: results, hostCounts };
  }

  const STORAGE_KEY = 'accumulatedDomains';
  const OPTIONS_KEY = 'extractorOptions';
  const AUTO_RECORD_KEY = 'autoRecord';
  const DELAY_MS = 1800;
  const DEBOUNCE_MS = 1200;

  function getDefaultOptions() {
    return { onlyMyshopify: false, onlyVisible: false, onlyOrganic: false };
  }

  function runAutoRecord() {
    chrome.storage.local.get([AUTO_RECORD_KEY, OPTIONS_KEY, STORAGE_KEY], (data) => {
      if (data[AUTO_RECORD_KEY] === false) return;
      const options = data[OPTIONS_KEY] || getDefaultOptions();
      const existing = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
      const { urls: pageDomains } = extractUrls(options);
      if (pageDomains.length === 0) return;
      const seen = new Set(existing.map((d) => d.toLowerCase()));
      let added = 0;
      for (const d of pageDomains) {
        const lower = d.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          existing.push(d);
          added++;
        }
      }
      if (added === 0) return;
      chrome.storage.local.set({ [STORAGE_KEY]: existing }, () => {
        try {
          chrome.runtime.sendMessage({ type: 'AUTO_RECORDED', added, total: existing.length });
        } catch (_) {}
      });
    });
  }

  let debounceTimer = null;
  function scheduleAutoRecord() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      runAutoRecord();
    }, DEBOUNCE_MS);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      setTimeout(runAutoRecord, DELAY_MS);
    });
  } else {
    setTimeout(runAutoRecord, DELAY_MS);
  }

  const observerTarget = document.getElementById('search') || document.body;
  if (observerTarget) {
    const observer = new MutationObserver(() => scheduleAutoRecord());
    observer.observe(observerTarget, { childList: true, subtree: true });
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.type !== 'EXTRACT_URLS') {
      return;
    }

    try {
      const { options = {} } = message;
      const { urls, hostCounts } = extractUrls(options);
      sendResponse({ urls, hostCounts });
    } catch (err) {
      console.error('Extraction failed', err);
      sendResponse({ urls: [], hostCounts: {} });
    }

    return true;
  });
})();

