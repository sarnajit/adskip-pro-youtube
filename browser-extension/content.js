(function () {
  'use strict';

  if (!globalThis.AdSkipCore || typeof chrome === 'undefined' || !chrome.storage) {
    return;
  }

  const { DEFAULT_SETTINGS, DEFAULT_STATS, createAdProcessor } = globalThis.AdSkipCore;
  const processor = createAdProcessor();

  let currentSettings = Object.assign({}, DEFAULT_SETTINGS);
  let pendingStats = {
    adsSkipped: 0,
    bannersDismissed: 0,
    adsMutedFastForwarded: 0,
    timeSavedSeconds: 0
  };
  let flushTimer = null;
  let observer = null;
  let pollInterval = null;

  function loadSettings() {
    chrome.storage.local.get(['settings'], (data) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      if (data && data.settings) {
        currentSettings = Object.assign({}, DEFAULT_SETTINGS, data.settings);
      }
      runCycle();
    });
  }

  function flushStats() {
    flushTimer = null;
    const delta = Object.assign({}, pendingStats);
    if (
      delta.adsSkipped === 0 &&
      delta.bannersDismissed === 0 &&
      delta.adsMutedFastForwarded === 0 &&
      delta.timeSavedSeconds === 0
    ) {
      return;
    }

    pendingStats = {
      adsSkipped: 0,
      bannersDismissed: 0,
      adsMutedFastForwarded: 0,
      timeSavedSeconds: 0
    };

    chrome.storage.local.get(['stats'], (data) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      const existing = Object.assign({}, DEFAULT_STATS, (data && data.stats) || {});
      const updated = {
        adsSkipped: existing.adsSkipped + delta.adsSkipped,
        bannersDismissed: existing.bannersDismissed + delta.bannersDismissed,
        adsMutedFastForwarded: existing.adsMutedFastForwarded + delta.adsMutedFastForwarded,
        timeSavedSeconds: existing.timeSavedSeconds + delta.timeSavedSeconds
      };
      chrome.storage.local.set({ stats: updated });
    });
  }

  function queueStatsUpdate(result) {
    if (
      result.skippedCount === 0 &&
      result.bannersDismissed === 0 &&
      result.mutedFastForwardedCount === 0 &&
      result.timeSavedSeconds === 0
    ) {
      return;
    }

    pendingStats.adsSkipped += result.skippedCount;
    pendingStats.bannersDismissed += result.bannersDismissed;
    pendingStats.adsMutedFastForwarded += result.mutedFastForwardedCount;
    pendingStats.timeSavedSeconds += result.timeSavedSeconds;

    if (!flushTimer) {
      flushTimer = setTimeout(flushStats, 250);
    }
  }

  function runCycle() {
    try {
      const result = processor.process(document, currentSettings);
      queueStatsUpdate(result);
    } catch (_) {
      // Ignore transient DOM mutation errors during YouTube SPA transitions
    }
  }

  function startObserving() {
    if (!document.documentElement) return;
    observer = new MutationObserver(() => {
      runCycle();
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'disabled', 'aria-disabled']
    });

    // Periodic fallback check handles timers/countdowns that reveal skip buttons without DOM child mutations
    pollInterval = setInterval(runCycle, 400);

    // YouTube uses SPA navigation events
    window.addEventListener('yt-navigate-finish', () => {
      processor.reset();
      runCycle();
    });
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes.settings && changes.settings.newValue) {
      currentSettings = Object.assign({}, DEFAULT_SETTINGS, changes.settings.newValue);
      runCycle();
    }
  });

  loadSettings();
  startObserving();
})();
