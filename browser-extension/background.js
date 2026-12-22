'use strict';

const DEFAULT_SETTINGS = {
  enabled: true,
  autoSkip: true,
  muteAndFastForward: true,
  dismissBanners: true,
  fastForwardSpeed: 16
};

const DEFAULT_STATS = {
  adsSkipped: 0,
  bannersDismissed: 0,
  adsMutedFastForwarded: 0,
  timeSavedSeconds: 0
};

function updateBadge(settings, stats) {
  const isEnabled = settings ? settings.enabled !== false : true;
  if (!isEnabled) {
    chrome.action.setBadgeText({ text: 'OFF' });
    chrome.action.setBadgeBackgroundColor({ color: '#6b7280' });
    return;
  }

  const totalHandled = (stats?.adsSkipped || 0) + (stats?.bannersDismissed || 0);
  const text = totalHandled > 0 ? (totalHandled > 999 ? '999+' : String(totalHandled)) : '';
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: '#dc2626' });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['settings', 'stats'], (data) => {
    const settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
    const stats = Object.assign({}, DEFAULT_STATS, data.stats || {});
    chrome.storage.local.set({ settings, stats }, () => {
      updateBadge(settings, stats);
    });
  });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.storage.local.get(['settings', 'stats'], (data) => {
    updateBadge(
      Object.assign({}, DEFAULT_SETTINGS, data.settings || {}),
      Object.assign({}, DEFAULT_STATS, data.stats || {})
    );
  });
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  chrome.storage.local.get(['settings', 'stats'], (data) => {
    updateBadge(
      Object.assign({}, DEFAULT_SETTINGS, data.settings || {}),
      Object.assign({}, DEFAULT_STATS, data.stats || {})
    );
  });
});
