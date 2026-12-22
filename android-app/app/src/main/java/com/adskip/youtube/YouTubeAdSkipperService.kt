package com.adskip.youtube

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Context
import android.graphics.Path
import android.graphics.Rect
import android.media.AudioManager
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

class AdMuteController(
    private val isStreamAlreadyMuted: () -> Boolean,
    private val muteStream: () -> Unit,
    private val unmuteStream: () -> Unit,
    private val onAdMutedRecorded: () -> Unit
) {
    var mutedByService: Boolean = false
        private set
    private var countedCurrentAd: Boolean = false

    fun update(adPlaying: Boolean, featureEnabled: Boolean) {
        if (adPlaying && featureEnabled) {
            if (!mutedByService && !isStreamAlreadyMuted()) {
                muteStream()
                mutedByService = true
                if (!countedCurrentAd) {
                    countedCurrentAd = true
                    onAdMutedRecorded()
                }
            }
        } else {
            restore()
            if (!adPlaying) {
                countedCurrentAd = false
            }
        }
    }

    fun restore() {
        if (mutedByService) {
            unmuteStream()
            mutedByService = false
        }
    }
}

class YouTubeAdSkipperService : AccessibilityService() {

    private lateinit var prefs: AdSkipPrefs
    private lateinit var audioManager: AudioManager
    private lateinit var muteController: AdMuteController

    private var lastSkipTimestampMs: Long = 0L
    private var lastBannerTimestampMs: Long = 0L

    override fun onServiceConnected() {
        super.onServiceConnected()
        prefs = AdSkipPrefs(this)
        audioManager = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        muteController = AdMuteController(
            isStreamAlreadyMuted = { audioManager.isStreamMute(AudioManager.STREAM_MUSIC) },
            muteStream = {
                audioManager.adjustStreamVolume(
                    AudioManager.STREAM_MUSIC,
                    AudioManager.ADJUST_MUTE,
                    0
                )
            },
            unmuteStream = {
                audioManager.adjustStreamVolume(
                    AudioManager.STREAM_MUSIC,
                    AudioManager.ADJUST_UNMUTE,
                    0
                )
            },
            onAdMutedRecorded = { prefs.recordAdMuted() }
        )
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (!::prefs.isInitialized || event == null) return

        val pkg = event.packageName?.toString().orEmpty()
        if (pkg.isNotEmpty() && pkg !in SUPPORTED_PACKAGES) {
            // Left YouTube app: ensure audio isn't left muted by us
            muteController.restore()
            return
        }

        val root = rootInActiveWindow ?: return
        if (!prefs.enabled) {
            muteController.restore()
            return
        }

        val snapshot = captureSnapshot(root, maxDepth = 18)
        val adPlaying = AdNodeDetector.isVideoAdPlaying(snapshot)

        var skippedThisPass = false
        val now = SystemClock.elapsedRealtime()

        // 1. Auto-click Skip button
        if (prefs.autoSkip && now - lastSkipTimestampMs >= ACTION_COOLDOWN_MS) {
            val skipNode = findMatchingNode(root) { node ->
                AdNodeDetector.isSkipButton(toShallowSnapshot(node))
            }
            if (skipNode != null && clickNodeOrParent(skipNode)) {
                lastSkipTimestampMs = now
                skippedThisPass = true
                prefs.recordAdSkipped()
            }
        }

        // 2. Dismiss overlay banner ads
        if (prefs.dismissBanners && now - lastBannerTimestampMs >= ACTION_COOLDOWN_MS) {
            val closeNode = findMatchingNode(root) { node ->
                AdNodeDetector.isBannerCloseButton(toShallowSnapshot(node), adPlaying)
            }
            if (closeNode != null && clickNodeOrParent(closeNode)) {
                lastBannerTimestampMs = now
                prefs.recordBannerDismissed()
            }
        }

        // 3. Auto-mute unskippable video ads & restore when ad finishes
        val shouldMute = adPlaying && !skippedThisPass && prefs.muteUnskippableAds
        muteController.update(adPlaying = shouldMute, featureEnabled = prefs.muteUnskippableAds)
    }

    override fun onInterrupt() {
        if (::muteController.isInitialized) {
            muteController.restore()
        }
    }

    override fun onDestroy() {
        if (::muteController.isInitialized) {
            muteController.restore()
        }
        super.onDestroy()
    }

    private fun clickNodeOrParent(target: AccessibilityNodeInfo): Boolean {
        var current: AccessibilityNodeInfo? = target
        var depth = 0
        while (current != null && depth < 4) {
            if (current.isClickable && current.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                return true
            }
            current = current.parent
            depth++
        }

        // Fallback: dispatch tap gesture at node bounds center
        val rect = Rect()
        target.getBoundsInScreen(rect)
        if (rect.width() > 0 && rect.height() > 0) {
            val path = Path().apply {
                moveTo(rect.exactCenterX(), rect.exactCenterY())
            }
            val gesture = GestureDescription.Builder()
                .addStroke(GestureDescription.StrokeDescription(path, 0L, 60L))
                .build()
            return dispatchGesture(gesture, null, null)
        }
        return false
    }

    private fun findMatchingNode(
        node: AccessibilityNodeInfo,
        depth: Int = 0,
        predicate: (AccessibilityNodeInfo) -> Boolean
    ): AccessibilityNodeInfo? {
        if (depth > 20) return null
        if (predicate(node)) return node
        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            val match = findMatchingNode(child, depth + 1, predicate)
            if (match != null) return match
        }
        return null
    }

    private fun captureSnapshot(node: AccessibilityNodeInfo, depth: Int = 0, maxDepth: Int = 18): NodeSnapshot {
        val children = if (depth < maxDepth) {
            val list = ArrayList<NodeSnapshot>(node.childCount)
            for (i in 0 until node.childCount) {
                val child = node.getChild(i) ?: continue
                list.add(captureSnapshot(child, depth + 1, maxDepth))
            }
            list
        } else {
            emptyList()
        }
        return NodeSnapshot(
            viewId = node.viewIdResourceName,
            text = node.text?.toString(),
            contentDescription = node.contentDescription?.toString(),
            className = node.className?.toString(),
            isClickable = node.isClickable,
            isEnabled = node.isEnabled,
            isVisible = node.isVisibleToUser,
            children = children
        )
    }

    private fun toShallowSnapshot(node: AccessibilityNodeInfo): NodeSnapshot {
        return NodeSnapshot(
            viewId = node.viewIdResourceName,
            text = node.text?.toString(),
            contentDescription = node.contentDescription?.toString(),
            className = node.className?.toString(),
            isClickable = node.isClickable,
            isEnabled = node.isEnabled,
            isVisible = node.isVisibleToUser
        )
    }

    companion object {
        private const val ACTION_COOLDOWN_MS = 1200L
        private val SUPPORTED_PACKAGES = setOf(
            "com.google.android.youtube",
            "com.google.android.apps.youtube.music",
            "com.google.android.apps.youtube.kids"
        )
    }
}
