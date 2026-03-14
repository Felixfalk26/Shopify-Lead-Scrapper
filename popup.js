const STORAGE_KEY = 'accumulatedDomains';
const OPTIONS_KEY = 'extractorOptions';
const AUTO_RECORD_KEY = 'autoRecord';

function loadStoredList(callback) {
  chrome.storage.local.get(STORAGE_KEY, (data) => {
    const list = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
    callback(list);
  });
}

function saveList(list, callback) {
  chrome.storage.local.set({ [STORAGE_KEY]: list }, callback || (() => {}));
}

function loadOptions(callback) {
  chrome.storage.local.get([OPTIONS_KEY, AUTO_RECORD_KEY], (data) => {
    callback({
      onlyMyshopify: !!data[OPTIONS_KEY]?.onlyMyshopify,
      onlyVisible: !!data[OPTIONS_KEY]?.onlyVisible,
      onlyOrganic: !!data[OPTIONS_KEY]?.onlyOrganic,
      autoRecord: data[AUTO_RECORD_KEY] !== false
    });
  });
}

function saveOptions() {
  const onlyMyshopify = document.getElementById('onlyMyshopify').checked;
  const onlyVisible = document.getElementById('onlyVisible').checked;
  const onlyOrganic = document.getElementById('onlyOrganic').checked;
  const autoRecord = document.getElementById('autoRecord').checked;
  chrome.storage.local.set({
    [OPTIONS_KEY]: { onlyMyshopify, onlyVisible, onlyOrganic },
    [AUTO_RECORD_KEY]: autoRecord
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const recordBtn = document.getElementById('recordBtn');
  const extractBtn = document.getElementById('extractBtn');
  const clearListBtn = document.getElementById('clearListBtn');
  const copyBtn = document.getElementById('copyBtn');
  const downloadBtn = document.getElementById('downloadBtn');
  const normalizeBtn = document.getElementById('normalizeBtn');
  const textarea = document.getElementById('resultTextarea');
  const statusEl = document.getElementById('status');
  const countLabel = document.getElementById('countLabel');
  const hostSummary = document.getElementById('hostSummary');

  const onlyMyshopify = document.getElementById('onlyMyshopify');
  const onlyVisible = document.getElementById('onlyVisible');
  const onlyOrganic = document.getElementById('onlyOrganic');
  const autoRecordEl = document.getElementById('autoRecord');

  function setStatus(msg, isError = false) {
    statusEl.textContent = msg || '';
    statusEl.style.color = isError ? '#b00020' : '#666';
  }

  function setCount(count) {
    countLabel.textContent = `Total domains: ${count}`;
  }

  function setHostSummary(summaryText) {
    hostSummary.textContent = summaryText || '';
  }

  function getActiveTab(callback) {
    chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
      if (chrome.runtime.lastError) {
        setStatus('Failed to get active tab.', true);
        return;
      }
      callback(tabs[0]);
    });
  }

  function refreshFromStorage() {
    loadStoredList((list) => {
      textarea.value = list.join('\n');
      setCount(list.length);
    });
  }

  // Load accumulated list and options when popup opens
  refreshFromStorage();
  loadOptions((opts) => {
    onlyMyshopify.checked = opts.onlyMyshopify;
    onlyVisible.checked = opts.onlyVisible;
    onlyOrganic.checked = opts.onlyOrganic;
    autoRecordEl.checked = opts.autoRecord;
  });
  onlyMyshopify.addEventListener('change', saveOptions);
  onlyVisible.addEventListener('change', saveOptions);
  onlyOrganic.addEventListener('change', saveOptions);
  autoRecordEl.addEventListener('change', saveOptions);

  function extractFromCurrentPage(done) {
    getActiveTab((tab) => {
      if (!tab) {
        setStatus('No active tab found.', true);
        done(null);
        return;
      }
      const url = tab.url || '';
      const isGoogleSearch = /^https:\/\/www\.google\./.test(url) && url.includes('/search');
      if (!isGoogleSearch) {
        setStatus('This only works on Google search result pages.', true);
        done(null);
        return;
      }
      const options = {
        onlyMyshopify: !!onlyMyshopify.checked,
        onlyVisible: !!onlyVisible.checked,
        onlyOrganic: !!onlyOrganic.checked
      };
      chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_URLS', options }, (response) => {
        if (chrome.runtime.lastError) {
          setStatus('Could not read page. Try reloading the tab.', true);
          done(null);
          return;
        }
        done(response && Array.isArray(response.urls) ? response.urls : null);
      });
    });
  }

  recordBtn.addEventListener('click', () => {
    setStatus('Recording...');
    recordBtn.disabled = true;
    extractFromCurrentPage((pageDomains) => {
      recordBtn.disabled = false;
      if (!pageDomains) return;
      loadStoredList((existing) => {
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
        saveList(existing, () => {
          textarea.value = existing.join('\n');
          setCount(existing.length);
          setStatus(added === 0
            ? 'No new domains on this page (all already in list).'
            : `Added ${added} domain(s). List now has ${existing.length}.`);
        });
      });
    });
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'AUTO_RECORDED') {
      refreshFromStorage();
    }
  });

  clearListBtn.addEventListener('click', () => {
    saveList([], () => {
      textarea.value = '';
      setCount(0);
      setHostSummary('');
      setStatus('List cleared.');
    });
  });

  extractBtn.addEventListener('click', () => {
    setStatus('Extracting URLs...');
    setCount(0);
    setHostSummary('');
    textarea.value = '';

    extractBtn.disabled = true;

    getActiveTab(tab => {
      if (!tab) {
        setStatus('No active tab found.', true);
        extractBtn.disabled = false;
        return;
      }

      const url = tab.url || '';
      const isGoogleSearch = /^https:\/\/www\.google\./.test(url) && url.includes('/search');

      if (!isGoogleSearch) {
        setStatus('This only works on Google search result pages.', true);
        extractBtn.disabled = false;
        return;
      }

      const options = {
        onlyMyshopify: !!onlyMyshopify.checked,
        onlyVisible: !!onlyVisible.checked,
        onlyOrganic: !!onlyOrganic.checked
      };

      chrome.tabs.sendMessage(
        tab.id,
        { type: 'EXTRACT_URLS', options },
        response => {
          if (chrome.runtime.lastError) {
            setStatus('Could not extract on this page. Try reloading or check permissions.', true);
            extractBtn.disabled = false;
            return;
          }

          if (!response || !Array.isArray(response.urls)) {
            setStatus('No domains found.', true);
            setCount(0);
            extractBtn.disabled = false;
            return;
          }

          const urls = response.urls;
          textarea.value = urls.join('\n');
          setCount(urls.length);

          if (response.hostCounts && typeof response.hostCounts === 'object') {
            const hostEntries = Object.entries(response.hostCounts);
            const hostCount = hostEntries.length;
            if (hostCount > 0) {
              const topHosts = hostEntries
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3)
                .map(([host, count]) => `${host} (${count})`)
                .join(', ');
              setHostSummary(`Hosts: ${hostCount} (top: ${topHosts})`);
            } else {
              setHostSummary('');
            }
          } else {
            setHostSummary('');
          }

          if (urls.length === 0) {
            setStatus('No domains found with current filters.', false);
          } else {
            setStatus('This page only (not saved to list). Use Record to add.', false);
          }

          extractBtn.disabled = false;
        }
      );
    });
  });

  copyBtn.addEventListener('click', async () => {
    const text = textarea.value.trim();
    if (!text) {
      setStatus('Nothing to copy.', true);
      return;
    }

    try {
      await navigator.clipboard.writeText(text);
      setStatus('Copied to clipboard.', false);
    } catch (err) {
      console.error(err);
      setStatus('Clipboard copy failed. You can copy manually.', true);
    }
  });

  downloadBtn.addEventListener('click', () => {
    const text = textarea.value.trim();
    if (!text) {
      setStatus('Nothing to download.', true);
      return;
    }

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = 'urls.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setStatus('TXT file downloaded.', false);
  });

  normalizeBtn.addEventListener('click', () => {
    const text = textarea.value;
    if (!text.trim()) {
      setStatus('Nothing to normalize.', true);
      return;
    }

    const lines = text
      .split(/\r?\n/)
      .map(l => l.trim().toLowerCase())
      .filter(Boolean);

    const seen = new Set();
    const normalized = [];

    for (const line of lines) {
      if (!seen.has(line)) {
        seen.add(line);
        normalized.push(line);
      }
    }

    textarea.value = normalized.join('\n');
    setCount(normalized.length);
    saveList(normalized);
    setStatus('Normalized and de-duplicated. List updated.', false);
  });
});

