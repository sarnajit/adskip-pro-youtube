'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_SETTINGS,
  isElementVisible,
  findSkipButtons,
  isAdPlaying,
  createAdProcessor
} = require('../ad-skipper-core.js');

function createMockElement(opts = {}) {
  const classes = new Set(opts.classes || []);
  const attrs = Object.assign({}, opts.attrs || {});
  const style = Object.assign({}, opts.style || {});
  const children = opts.children || [];
  let clickCount = 0;

  return {
    tagName: (opts.tagName || 'DIV').toUpperCase(),
    id: opts.id || '',
    textContent: opts.textContent || '',
    disabled: Boolean(opts.disabled),
    style,
    dataset: Object.assign({}, opts.dataset || {}),
    children,
    classList: {
      contains: (c) => classes.has(c),
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c)
    },
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    setAttribute: (k, v) => {
      attrs[k] = String(v);
    },
    closest: () => opts.hiddenAncestor || null,
    dispatchEvent: () => true,
    click: () => {
      clickCount += 1;
      if (typeof opts.onClick === 'function') opts.onClick();
    },
    get _clickCount() {
      return clickCount;
    }
  };
}

function createMockDoc({ selectors = {}, player = null, video = null } = {}) {
  return {
    querySelectorAll: (sel) => selectors[sel] || [],
    querySelector: (sel) => {
      if (sel === '.html5-video-player') return player;
      if (sel.includes('video')) return video;
      const list = selectors[sel] || [];
      return list[0] || null;
    }
  };
}

test('clicks visible skip button once and calculates time saved', () => {
  let time = 1000;
  const processor = createAdProcessor({ now: () => time, skipCooldownMs: 1000 });
  const skipBtn = createMockElement({
    tagName: 'BUTTON',
    textContent: 'Skip',
    classes: ['ytp-skip-ad-button']
  });
  const video = { muted: false, playbackRate: 1, duration: 30, currentTime: 5 };
  const player = createMockElement({ classes: ['html5-video-player', 'ad-showing'] });

  const doc = createMockDoc({
    selectors: { '.ytp-skip-ad-button': [skipBtn] },
    player,
    video
  });

  const res1 = processor.process(doc, DEFAULT_SETTINGS);
  assert.equal(res1.skippedCount, 1);
  assert.equal(res1.timeSavedSeconds, 25);
  assert.equal(skipBtn._clickCount, 1);

  // Second pass on same already-clicked button should not double count
  time += 2000;
  const res2 = processor.process(doc, DEFAULT_SETTINGS);
  assert.equal(res2.skippedCount, 0);
  assert.equal(skipBtn._clickCount, 1);
});

test('ignores hidden or disabled skip buttons', () => {
  const processor = createAdProcessor();
  const hiddenBtn = createMockElement({
    tagName: 'BUTTON',
    style: { display: 'none' }
  });
  const disabledBtn = createMockElement({
    tagName: 'BUTTON',
    disabled: true
  });

  assert.equal(isElementVisible(hiddenBtn), false);
  assert.equal(isElementVisible(disabledBtn), false);

  const doc = createMockDoc({
    selectors: { '.ytp-skip-ad-button': [hiddenBtn, disabledBtn] }
  });

  assert.equal(findSkipButtons(doc).length, 0);
  const res = processor.process(doc, DEFAULT_SETTINGS);
  assert.equal(res.skippedCount, 0);
});

test('mutes and fast-forwards unskippable ad then restores original state when ad ends', () => {
  let time = 1000;
  const processor = createAdProcessor({ now: () => time });
  const video = { muted: false, playbackRate: 1.25, duration: 15, currentTime: 1 };
  const player = createMockElement({ classes: ['html5-video-player', 'ad-showing'] });
  const doc = createMockDoc({ player, video });

  assert.equal(isAdPlaying(doc), true);

  const resDuringAd = processor.process(doc, DEFAULT_SETTINGS);
  assert.equal(resDuringAd.adActive, true);
  assert.equal(resDuringAd.mutedFastForwardedCount, 1);
  assert.equal(video.muted, true);
  assert.equal(video.playbackRate, 16);

  // Simulate 2 seconds passing while fast-forwarding, then ad ends
  time += 2000;
  player.classList.remove('ad-showing');
  assert.equal(isAdPlaying(doc), false);

  const resAfterAd = processor.process(doc, DEFAULT_SETTINGS);
  assert.equal(resAfterAd.adActive, false);
  assert.equal(video.muted, false);
  assert.equal(video.playbackRate, 1.25);
  assert.ok(resAfterAd.timeSavedSeconds >= 30);
});

test('dismisses overlay banner close buttons and hides overlay containers', () => {
  const processor = createAdProcessor();
  const closeBtn = createMockElement({ tagName: 'BUTTON' });
  const overlayContainer = createMockElement({
    tagName: 'DIV',
    children: [createMockElement()]
  });

  const doc = createMockDoc({
    selectors: {
      '.ytp-ad-overlay-close-button': [closeBtn],
      '.ytp-ad-overlay-container': [overlayContainer]
    }
  });

  const res = processor.process(doc, DEFAULT_SETTINGS);
  assert.equal(closeBtn._clickCount, 1);
  assert.equal(overlayContainer.style.display, 'none');
  assert.equal(res.bannersDismissed, 2);
});

test('disabling master switch pauses skipping and restores video state', () => {
  const processor = createAdProcessor();
  const video = { muted: false, playbackRate: 1 };
  const player = createMockElement({ classes: ['html5-video-player', 'ad-showing'] });
  const skipBtn = createMockElement({ tagName: 'BUTTON' });
  const doc = createMockDoc({
    selectors: { '.ytp-skip-ad-button': [skipBtn] },
    player,
    video
  });

  processor.process(doc, Object.assign({}, DEFAULT_SETTINGS, { autoSkip: false }));
  assert.equal(video.muted, true);
  assert.equal(video.playbackRate, 16);

  const disabledRes = processor.process(doc, Object.assign({}, DEFAULT_SETTINGS, { enabled: false }));
  assert.equal(disabledRes.skippedCount, 0);
  assert.equal(skipBtn._clickCount, 0);
  assert.equal(video.muted, false);
  assert.equal(video.playbackRate, 1);
});
