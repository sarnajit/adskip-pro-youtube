package com.adskip.youtube

data class NodeSnapshot(
    val viewId: String? = null,
    val text: String? = null,
    val contentDescription: String? = null,
    val className: String? = null,
    val isClickable: Boolean = false,
    val isEnabled: Boolean = true,
    val isVisible: Boolean = true,
    val children: List<NodeSnapshot> = emptyList()
)

object AdNodeDetector {

    private val SKIP_VIEW_IDS = setOf(
        "com.google.android.youtube:id/skip_ad_button",
        "com.google.android.youtube:id/skip_ad_button_text",
        "com.google.android.youtube:id/skip_ad_button_container",
        "com.google.android.apps.youtube.music:id/skip_ad_button",
        "com.google.android.apps.youtube.kids:id/skip_ad_button"
    )

    private val SKIP_EXACT_LABELS = setOf(
        "skip",
        "skip ad",
        "skip ads"
    )

    private val BANNER_CLOSE_VIEW_IDS = setOf(
        "com.google.android.youtube:id/ad_close_button",
        "com.google.android.youtube:id/close_ad_button",
        "com.google.android.youtube:id/ad_overlay_close_button"
    )

    private val BANNER_DISMISS_LABELS = setOf(
        "close ad",
        "dismiss",
        "no thanks"
    )

    private val AD_INDICATOR_VIEW_IDS = setOf(
        "com.google.android.youtube:id/ad_progress_text",
        "com.google.android.youtube:id/ad_badge",
        "com.google.android.youtube:id/ad_countdown",
        "com.google.android.youtube:id/ad_info_button",
        "com.google.android.youtube:id/visit_advertiser_button",
        "com.google.android.youtube:id/skip_ad_button",
        "com.google.android.youtube:id/skip_ad_button_container",
        "com.google.android.youtube:id/player_ad_overlay"
    )

    fun isSkipButton(node: NodeSnapshot): Boolean {
        if (!node.isVisible || !node.isEnabled) return false

        val normalizedText = node.text?.trim()?.lowercase().orEmpty()
        val normalizedDesc = node.contentDescription?.trim()?.lowercase().orEmpty()

        // During the 5s countdown, YouTube often shows just digits ("5", "4", ...) inside skip_ad_button_text
        if (normalizedText.matches(Regex("^\\d+$")) && normalizedDesc.isEmpty()) {
            return false
        }

        val id = node.viewId?.trim().orEmpty()
        if (id in SKIP_VIEW_IDS) {
            return true
        }

        return normalizedText in SKIP_EXACT_LABELS || normalizedDesc in SKIP_EXACT_LABELS
    }

    fun isBannerCloseButton(node: NodeSnapshot, hasAdContext: Boolean): Boolean {
        if (!node.isVisible || !node.isEnabled) return false

        val id = node.viewId?.trim().orEmpty()
        if (id in BANNER_CLOSE_VIEW_IDS) {
            return true
        }

        if (!hasAdContext) return false

        val normalizedText = node.text?.trim()?.lowercase().orEmpty()
        val normalizedDesc = node.contentDescription?.trim()?.lowercase().orEmpty()
        return normalizedText in BANNER_DISMISS_LABELS || normalizedDesc in BANNER_DISMISS_LABELS
    }

    fun isVideoAdPlaying(root: NodeSnapshot): Boolean {
        var found = false
        traverse(root) { node ->
            if (!node.isVisible) return@traverse false
            val id = node.viewId?.trim().orEmpty()
            if (id in AD_INDICATOR_VIEW_IDS) {
                found = true
                return@traverse true
            }
            val text = node.text?.trim().orEmpty()
            val desc = node.contentDescription?.trim().orEmpty()
            if (matchesAdCountdownOrBadge(text) || matchesAdCountdownOrBadge(desc)) {
                found = true
                return@traverse true
            }
            false
        }
        return found
    }

    internal fun matchesAdCountdownOrBadge(raw: String): Boolean {
        if (raw.isEmpty()) return false
        val lower = raw.lowercase()
        return lower == "sponsored" ||
            lower.startsWith("ad ·") ||
            lower.startsWith("ad 1 of") ||
            lower.startsWith("ad 2 of") ||
            lower.contains("video will play after ad") ||
            lower.contains("ad will end in")
    }

    private fun traverse(node: NodeSnapshot, onVisit: (NodeSnapshot) -> Boolean): Boolean {
        if (onVisit(node)) return true
        for (child in node.children) {
            if (traverse(child, onVisit)) return true
        }
        return false
    }
}
