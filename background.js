const STORAGE_KEY = 'accumulatedDomains';

function setBadge(count) {
  const text = count > 0 ? String(count) : '';
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: '#1a73e8' });
}

function updateBadgeFromStorage() {
  chrome.storage.local.get(STORAGE_KEY, (data) => {
    const list = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
    setBadge(list.length);
  });
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'AUTO_RECORDED' && typeof msg.total === 'number') {
    setBadge(msg.total);
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes[STORAGE_KEY]) {
    const list = Array.isArray(changes[STORAGE_KEY].newValue) ? changes[STORAGE_KEY].newValue : [];
    setBadge(list.length);
  }
});

updateBadgeFromStorage();
