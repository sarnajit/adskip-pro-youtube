package com.adskip.youtube

import android.content.Context
import android.content.SharedPreferences

class AdSkipPrefs(context: Context) {

    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    var enabled: Boolean
        get() = prefs.getBoolean(KEY_ENABLED, true)
        set(value) = prefs.edit().putBoolean(KEY_ENABLED, value).apply()

    var autoSkip: Boolean
        get() = prefs.getBoolean(KEY_AUTO_SKIP, true)
        set(value) = prefs.edit().putBoolean(KEY_AUTO_SKIP, value).apply()

    var muteUnskippableAds: Boolean
        get() = prefs.getBoolean(KEY_MUTE_ADS, true)
        set(value) = prefs.edit().putBoolean(KEY_MUTE_ADS, value).apply()

    var dismissBanners: Boolean
        get() = prefs.getBoolean(KEY_DISMISS_BANNERS, true)
        set(value) = prefs.edit().putBoolean(KEY_DISMISS_BANNERS, value).apply()

    var adsSkipped: Int
        get() = prefs.getInt(KEY_ADS_SKIPPED, 0)
        private set(value) = prefs.edit().putInt(KEY_ADS_SKIPPED, value).apply()

    var bannersDismissed: Int
        get() = prefs.getInt(KEY_BANNERS_DISMISSED, 0)
        private set(value) = prefs.edit().putInt(KEY_BANNERS_DISMISSED, value).apply()

    var adsMuted: Int
        get() = prefs.getInt(KEY_ADS_MUTED, 0)
        private set(value) = prefs.edit().putInt(KEY_ADS_MUTED, value).apply()

    var timeSavedSeconds: Int
        get() = prefs.getInt(KEY_TIME_SAVED_SECONDS, 0)
        private set(value) = prefs.edit().putInt(KEY_TIME_SAVED_SECONDS, value).apply()

    fun recordAdSkipped(estimatedSecondsSaved: Int = 15) {
        prefs.edit()
            .putInt(KEY_ADS_SKIPPED, adsSkipped + 1)
            .putInt(KEY_TIME_SAVED_SECONDS, timeSavedSeconds + estimatedSecondsSaved)
            .apply()
    }

    fun recordBannerDismissed() {
        prefs.edit()
            .putInt(KEY_BANNERS_DISMISSED, bannersDismissed + 1)
            .apply()
    }

    fun recordAdMuted() {
        prefs.edit()
            .putInt(KEY_ADS_MUTED, adsMuted + 1)
            .apply()
    }

    fun resetStats() {
        prefs.edit()
            .putInt(KEY_ADS_SKIPPED, 0)
            .putInt(KEY_BANNERS_DISMISSED, 0)
            .putInt(KEY_ADS_MUTED, 0)
            .putInt(KEY_TIME_SAVED_SECONDS, 0)
            .apply()
    }

    fun registerListener(listener: SharedPreferences.OnSharedPreferenceChangeListener) {
        prefs.registerOnSharedPreferenceChangeListener(listener)
    }

    fun unregisterListener(listener: SharedPreferences.OnSharedPreferenceChangeListener) {
        prefs.unregisterOnSharedPreferenceChangeListener(listener)
    }

    companion object {
        private const val PREFS_NAME = "adskip_pro_prefs"
        private const val KEY_ENABLED = "enabled"
        private const val KEY_AUTO_SKIP = "auto_skip"
        private const val KEY_MUTE_ADS = "mute_unskippable_ads"
        private const val KEY_DISMISS_BANNERS = "dismiss_banners"
        private const val KEY_ADS_SKIPPED = "ads_skipped"
        private const val KEY_BANNERS_DISMISSED = "banners_dismissed"
        private const val KEY_ADS_MUTED = "ads_muted"
        private const val KEY_TIME_SAVED_SECONDS = "time_saved_seconds"
    }
}
