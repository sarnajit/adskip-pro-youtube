package com.adskip.youtube

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AdNodeDetectorTest {

    @Test
    fun detectsSkipButtonByResourceIdOrExactText() {
        val byId = NodeSnapshot(
            viewId = "com.google.android.youtube:id/skip_ad_button",
            text = "Skip 5"
        )
        val byText = NodeSnapshot(text = "Skip Ad")
        val byDesc = NodeSnapshot(contentDescription = "Skip ads")
        val unrelated = NodeSnapshot(text = "Skip forward 10 seconds")
        val invisible = NodeSnapshot(
            viewId = "com.google.android.youtube:id/skip_ad_button",
            isVisible = false
        )
        val countdownOnly = NodeSnapshot(
            viewId = "com.google.android.youtube:id/skip_ad_button_text",
            text = "4"
        )

        assertTrue(AdNodeDetector.isSkipButton(byId))
        assertTrue(AdNodeDetector.isSkipButton(byText))
        assertTrue(AdNodeDetector.isSkipButton(byDesc))
        assertFalse(AdNodeDetector.isSkipButton(unrelated))
        assertFalse(AdNodeDetector.isSkipButton(invisible))
        assertFalse(AdNodeDetector.isSkipButton(countdownOnly))
    }

    @Test
    fun detectsBannerCloseButtonSafely() {
        val explicitId = NodeSnapshot(viewId = "com.google.android.youtube:id/ad_close_button")
        val genericDismiss = NodeSnapshot(text = "Dismiss")

        assertTrue(AdNodeDetector.isBannerCloseButton(explicitId, hasAdContext = false))
        assertFalse(AdNodeDetector.isBannerCloseButton(genericDismiss, hasAdContext = false))
        assertTrue(AdNodeDetector.isBannerCloseButton(genericDismiss, hasAdContext = true))
    }

    @Test
    fun detectsActiveVideoAdInNodeTree() {
        val rootWithAd = NodeSnapshot(
            children = listOf(
                NodeSnapshot(viewId = "com.google.android.youtube:id/player_view"),
                NodeSnapshot(
                    viewId = "com.google.android.youtube:id/ad_badge",
                    text = "Ad · 0:12"
                )
            )
        )
        val rootWithoutAd = NodeSnapshot(
            children = listOf(
                NodeSnapshot(text = "My Favorite Coding Video"),
                NodeSnapshot(text = "Subscribe")
            )
        )

        assertTrue(AdNodeDetector.isVideoAdPlaying(rootWithAd))
        assertFalse(AdNodeDetector.isVideoAdPlaying(rootWithoutAd))
    }

    @Test
    fun muteControllerMutesDuringAdAndRestoresAfter() {
        var systemMuted = false
        var muteCalls = 0
        var unmuteCalls = 0
        var recorded = 0

        val controller = AdMuteController(
            isStreamAlreadyMuted = { systemMuted },
            muteStream = {
                systemMuted = true
                muteCalls++
            },
            unmuteStream = {
                systemMuted = false
                unmuteCalls++
            },
            onAdMutedRecorded = { recorded++ }
        )

        controller.update(adPlaying = true, featureEnabled = true)
        controller.update(adPlaying = true, featureEnabled = true)
        assertTrue(systemMuted)
        assertTrue(controller.mutedByService)
        assertEquals(1, muteCalls)
        assertEquals(1, recorded)

        controller.update(adPlaying = false, featureEnabled = true)
        assertFalse(systemMuted)
        assertFalse(controller.mutedByService)
        assertEquals(1, unmuteCalls)
    }

    @Test
    fun muteControllerDoesNotUnmuteIfUserAlreadyMuted() {
        var systemMuted = true
        var unmuteCalls = 0

        val controller = AdMuteController(
            isStreamAlreadyMuted = { systemMuted },
            muteStream = {},
            unmuteStream = { unmuteCalls++ },
            onAdMutedRecorded = {}
        )

        controller.update(adPlaying = true, featureEnabled = true)
        assertFalse(controller.mutedByService)
        controller.update(adPlaying = false, featureEnabled = true)
        assertEquals(0, unmuteCalls)
    }
}
