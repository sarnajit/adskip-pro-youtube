(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AdSkipCore = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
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

  const SKIP_BUTTON_SELECTORS = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-container button',
    '[id^="skip-button"] button',
    '.video-ads button[class*="skip"]'
  ];

  const BANNER_CLOSE_SELECTORS = [
    '.ytp-ad-overlay-close-button',
    '.ytp-ad-overlay-close-container button',
    '.ytp-ad-overlay-slot button[aria-label*="Close" i]',
    'ytd-banner-promo-renderer #dismiss-button',
    'ytd-statement-banner-renderer #dismiss-button',
    'ytd-mealbar-promo-renderer #dismiss-button'
  ];

  const OVERLAY_CONTAINER_SELECTORS = [
    '.ytp-ad-overlay-container',
    '.ytp-ad-text-overlay',
    '.ytp-ad-image-overlay'
  ];

  function isElementVisible(el) {
    if (!el) return false;
    if (el.disabled) return false;
    if (typeof el.getAttribute === 'function' && el.getAttribute('aria-disabled') === 'true') {
      return false;
    }
    if (el.style) {
      if (el.style.display === 'none' || el.style.visibility === 'hidden' || el.style.opacity === '0') {
        return false;
      }
    }
    if (typeof el.closest === 'function') {
      const hiddenAncestor = el.closest('[hidden], [style*="display: none"], [style*="display:none"]');
      if (hiddenAncestor) return false;
    }
    if (typeof globalThis.getComputedStyle === 'function' && typeof el.getBoundingClientRect === 'function') {
      try {
        const style = globalThis.getComputedStyle(el);
        if (style && (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')) {
          return false;
        }
        const rect = el.getBoundingClientRect();
        if (rect && rect.width === 0 && rect.height === 0) {
          return false;
        }
      } catch (_) {
        // Fallback for non-browser DOM mocks
      }
    }
    return true;
  }

  function triggerClick(el) {
    if (!el) return false;
    try {
      if (typeof MouseEvent === 'function' && typeof el.dispatchEvent === 'function') {
        el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true }));
        el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      }
    } catch (_) {
      // Ignore synthetic event errors in restricted environments
    }
    if (typeof el.click === 'function') {
      el.click();
      return true;
    }
    return false;
  }

  function findSkipButtons(doc) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return [];
    const seen = new Set();
    const candidates = [];

    for (const selector of SKIP_BUTTON_SELECTORS) {
      const nodes = doc.querySelectorAll(selector);
      for (const node of nodes) {
        if (!seen.has(node) && isElementVisible(node)) {
          seen.add(node);
          candidates.push(node);
        }
      }
    }

    // Text-based fallback inside .video-ads or .html5-video-player
    const adButtons = doc.querySelectorAll('.video-ads button, .html5-video-player .ytp-ad-player-overlay-layout button');
    for (const btn of adButtons) {
      if (seen.has(btn) || !isElementVisible(btn)) continue;
      const text = (btn.textContent || '').trim();
      const aria = (typeof btn.getAttribute === 'function' ? btn.getAttribute('aria-label') : '') || '';
      if (/^skip(\s+ads?)?$/i.test(text) || /skip\s+ad/i.test(aria)) {
        seen.add(btn);
        candidates.push(btn);
      }
    }

    return candidates;
  }

  function isAdPlaying(doc) {
    if (!doc || typeof doc.querySelector !== 'function') return false;
    const player = doc.querySelector('.html5-video-player');
    if (player && player.classList) {
      if (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting')) {
        return true;
      }
    }
    const overlay = doc.querySelector('.ytp-ad-player-overlay, .ytp-ad-player-overlay-layout');
    return Boolean(overlay && isElementVisible(overlay));
  }

  function getMainVideo(doc) {
    if (!doc || typeof doc.querySelector !== 'function') return null;
    return (
      doc.querySelector('.html5-video-player video.html5-main-video') ||
      doc.querySelector('video.html5-main-video') ||
      doc.querySelector('.html5-video-player video')
    );
  }

  function createAdProcessor(options = {}) {
    const nowFn = options.now || (() => Date.now());
    const cooldownMs = options.skipCooldownMs || 1200;

    let savedVideoState = null;
    let lastSkipAt = 0;
    let currentAdStartedAt = null;
    let currentAdCountedAsFastForward = false;

    function restoreVideoState(video) {
      if (!savedVideoState || !video) {
        savedVideoState = null;
        return false;
      }
      try {
        video.muted = savedVideoState.muted;
        const targetRate =
          savedVideoState.playbackRate > 0 && savedVideoState.playbackRate <= 4
            ? savedVideoState.playbackRate
            : 1;
        video.playbackRate = targetRate;
      } catch (_) {
        // Ignore if media element rejects property write
      }
      savedVideoState = null;
      return true;
    }

    function process(doc, settingsInput) {
      const settings = Object.assign({}, DEFAULT_SETTINGS, settingsInput || {});
      const result = {
        skippedCount: 0,
        bannersDismissed: 0,
        mutedFastForwardedCount: 0,
        timeSavedSeconds: 0,
        adActive: false
      };

      const video = getMainVideo(doc);

      if (!settings.enabled) {
        restoreVideoState(video);
        currentAdStartedAt = null;
        currentAdCountedAsFastForward = false;
        return result;
      }

      const now = nowFn();

      // 1. Auto-click Skip buttons
      if (settings.autoSkip) {
        const skipButtons = findSkipButtons(doc);
        for (const btn of skipButtons) {
          const alreadyClicked = btn.dataset && btn.dataset.adSkipClicked === '1';
          if (alreadyClicked || now - lastSkipAt < cooldownMs) {
            continue;
          }
          if (btn.dataset) {
            btn.dataset.adSkipClicked = '1';
          }
          if (triggerClick(btn)) {
            lastSkipAt = now;
            result.skippedCount += 1;
            let remaining = 15;
            if (video && Number.isFinite(video.duration) && Number.isFinite(video.currentTime)) {
              const diff = Math.round(video.duration - video.currentTime);
              if (diff > 0 && diff < 600) {
                remaining = diff;
              }
            }
            result.timeSavedSeconds += remaining;
            break;
          }
        }
      }

      // 2. Dismiss overlay banner ads
      if (settings.dismissBanners && typeof doc.querySelectorAll === 'function') {
        for (const selector of BANNER_CLOSE_SELECTORS) {
          const closeBtns = doc.querySelectorAll(selector);
          for (const btn of closeBtns) {
            if (!isElementVisible(btn)) continue;
            if (btn.dataset && btn.dataset.adSkipDismissed === '1') continue;
            if (btn.dataset) {
              btn.dataset.adSkipDismissed = '1';
            }
            if (triggerClick(btn)) {
              result.bannersDismissed += 1;
            }
          }
        }
        for (const containerSelector of OVERLAY_CONTAINER_SELECTORS) {
          const overlays = doc.querySelectorAll(containerSelector);
          for (const overlay of overlays) {
            if (overlay.children && overlay.children.length > 0 && isElementVisible(overlay)) {
              if (!overlay.dataset || overlay.dataset.adSkipHidden !== '1') {
                if (overlay.dataset) overlay.dataset.adSkipHidden = '1';
                if (overlay.style) overlay.style.display = 'none';
                result.bannersDismissed += 1;
              }
            }
          }
        }
      }

      // 3. Mute and fast-forward unskippable video ads
      const adPlaying = isAdPlaying(doc);
      result.adActive = adPlaying;

      if (adPlaying && video) {
        if (!currentAdStartedAt) {
          currentAdStartedAt = now;
          currentAdCountedAsFastForward = false;
        }
        if (settings.muteAndFastForward) {
          if (!savedVideoState) {
            savedVideoState = {
              muted: Boolean(video.muted),
              playbackRate: Number.isFinite(video.playbackRate) ? video.playbackRate : 1
            };
          }
          try {
            if (!video.muted) {
              video.muted = true;
            }
            const desiredSpeed = Math.min(16, Math.max(2, Number(settings.fastForwardSpeed) || 16));
            if (video.playbackRate !== desiredSpeed) {
              try {
                video.playbackRate = desiredSpeed;
              } catch (_) {
                video.playbackRate = 4;
              }
            }
            if (!currentAdCountedAsFastForward) {
              currentAdCountedAsFastForward = true;
              result.mutedFastForwardedCount += 1;
            }
          } catch (_) {
            // Ignore read-only media errors in unusual players
          }
        } else {
          restoreVideoState(video);
        }
      } else {
        if (currentAdStartedAt && currentAdCountedAsFastForward && result.skippedCount === 0) {
          const elapsedSec = Math.max(1, Math.round((now - currentAdStartedAt) / 1000));
          const speed = Math.min(16, Math.max(2, Number(settings.fastForwardSpeed) || 16));
          result.timeSavedSeconds += Math.max(1, Math.round(elapsedSec * (speed - 1)));
        }
        restoreVideoState(video);
        currentAdStartedAt = null;
        currentAdCountedAsFastForward = false;
      }

      return result;
    }

    function reset() {
      savedVideoState = null;
      lastSkipAt = 0;
      currentAdStartedAt = null;
      currentAdCountedAsFastForward = false;
    }

    return {
      process,
      reset,
      _getSavedState: () => savedVideoState
    };
  }

  return {
    DEFAULT_SETTINGS,
    DEFAULT_STATS,
    SKIP_BUTTON_SELECTORS,
    BANNER_CLOSE_SELECTORS,
    isElementVisible,
    findSkipButtons,
    isAdPlaying,
    createAdProcessor
  };
}));
