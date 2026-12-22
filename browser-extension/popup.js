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

function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds || 0));
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (mins < 60) return remSec > 0 ? `${mins}m ${remSec}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

document.addEventListener('DOMContentLoaded', () => {
  const appEl = document.querySelector('.app');
  const statusLabel = document.getElementById('statusLabel');
  const enabledToggle = document.getElementById('enabledToggle');
  const autoSkipToggle = document.getElementById('autoSkipToggle');
  const muteFastForwardToggle = document.getElementById('muteFastForwardToggle');
  const dismissBannersToggle = document.getElementById('dismissBannersToggle');
  const speedSelect = document.getElementById('speedSelect');

  const adsSkippedEl = document.getElementById('adsSkipped');
  const bannersDismissedEl = document.getElementById('bannersDismissed');
  const timeSavedEl = document.getElementById('timeSaved');
  const adsMutedEl = document.getElementById('adsMuted');
  const resetStatsBtn = document.getElementById('resetStatsBtn');

  let currentSettings = Object.assign({}, DEFAULT_SETTINGS);

  function renderSettings(settings) {
    currentSettings = Object.assign({}, DEFAULT_SETTINGS, settings);
    enabledToggle.checked = currentSettings.enabled;
    autoSkipToggle.checked = currentSettings.autoSkip;
    muteFastForwardToggle.checked = currentSettings.muteAndFastForward;
    dismissBannersToggle.checked = currentSettings.dismissBanners;
    speedSelect.value = String(currentSettings.fastForwardSpeed || 16);

    appEl.classList.toggle('disabled', !currentSettings.enabled);
    statusLabel.textContent = currentSettings.enabled ? 'Active on YouTube' : 'Paused';
    speedSelect.disabled = !currentSettings.muteAndFastForward || !currentSettings.enabled;
  }

  function renderStats(stats) {
    const s = Object.assign({}, DEFAULT_STATS, stats);
    adsSkippedEl.textContent = String(s.adsSkipped);
    bannersDismissedEl.textContent = String(s.bannersDismissed);
    timeSavedEl.textContent = formatDuration(s.timeSavedSeconds);
    adsMutedEl.textContent = String(s.adsMutedFastForwarded);
  }

  function saveSettings(partial) {
    currentSettings = Object.assign({}, currentSettings, partial);
    renderSettings(currentSettings);
    chrome.storage.local.set({ settings: currentSettings });
  }

  chrome.storage.local.get(['settings', 'stats'], (data) => {
    renderSettings((data && data.settings) || DEFAULT_SETTINGS);
    renderStats((data && data.stats) || DEFAULT_STATS);
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes.settings && changes.settings.newValue) {
      renderSettings(changes.settings.newValue);
    }
    if (changes.stats && changes.stats.newValue) {
      renderStats(changes.stats.newValue);
    }
  });

  enabledToggle.addEventListener('change', () => saveSettings({ enabled: enabledToggle.checked }));
  autoSkipToggle.addEventListener('change', () => saveSettings({ autoSkip: autoSkipToggle.checked }));
  muteFastForwardToggle.addEventListener('change', () =>
    saveSettings({ muteAndFastForward: muteFastForwardToggle.checked })
  );
  dismissBannersToggle.addEventListener('change', () =>
    saveSettings({ dismissBanners: dismissBannersToggle.checked })
  );
  speedSelect.addEventListener('change', () =>
    saveSettings({ fastForwardSpeed: Number(speedSelect.value) || 16 })
  );

  resetStatsBtn.addEventListener('click', () => {
    chrome.storage.local.set({ stats: Object.assign({}, DEFAULT_STATS) });
  });
});
