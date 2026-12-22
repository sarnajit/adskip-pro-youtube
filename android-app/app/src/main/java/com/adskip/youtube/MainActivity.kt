package com.adskip.youtube

import android.content.ComponentName
import android.content.Intent
import android.content.SharedPreferences
import android.os.Bundle
import android.provider.Settings
import android.text.TextUtils
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.android.material.button.MaterialButton
import com.google.android.material.materialswitch.MaterialSwitch

class MainActivity : AppCompatActivity() {

    private lateinit var prefs: AdSkipPrefs

    private lateinit var statusSubtitle: TextView
    private lateinit var tvAccessibilityTitle: TextView
    private lateinit var tvAccessibilityDesc: TextView
    private lateinit var btnAccessibilitySettings: MaterialButton

    private lateinit var switchMaster: MaterialSwitch
    private lateinit var switchAutoSkip: MaterialSwitch
    private lateinit var switchMuteAds: MaterialSwitch
    private lateinit var switchDismissBanners: MaterialSwitch

    private lateinit var tvAdsSkipped: TextView
    private lateinit var tvBannersClosed: TextView
    private lateinit var tvAdsMuted: TextView
    private lateinit var tvTimeSaved: TextView
    private lateinit var btnResetStats: MaterialButton

    private val prefsListener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
        runOnUiThread { renderState() }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        prefs = AdSkipPrefs(this)

        statusSubtitle = findViewById(R.id.statusSubtitle)
        tvAccessibilityTitle = findViewById(R.id.tvAccessibilityTitle)
        tvAccessibilityDesc = findViewById(R.id.tvAccessibilityDesc)
        btnAccessibilitySettings = findViewById(R.id.btnAccessibilitySettings)

        switchMaster = findViewById(R.id.switchMaster)
        switchAutoSkip = findViewById(R.id.switchAutoSkip)
        switchMuteAds = findViewById(R.id.switchMuteAds)
        switchDismissBanners = findViewById(R.id.switchDismissBanners)

        tvAdsSkipped = findViewById(R.id.tvAdsSkipped)
        tvBannersClosed = findViewById(R.id.tvBannersClosed)
        tvAdsMuted = findViewById(R.id.tvAdsMuted)
        tvTimeSaved = findViewById(R.id.tvTimeSaved)
        btnResetStats = findViewById(R.id.btnResetStats)

        btnAccessibilitySettings.setOnClickListener {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
        }

        switchMaster.setOnCheckedChangeListener { _, isChecked ->
            prefs.enabled = isChecked
            renderState()
        }
        switchAutoSkip.setOnCheckedChangeListener { _, isChecked ->
            prefs.autoSkip = isChecked
        }
        switchMuteAds.setOnCheckedChangeListener { _, isChecked ->
            prefs.muteUnskippableAds = isChecked
        }
        switchDismissBanners.setOnCheckedChangeListener { _, isChecked ->
            prefs.dismissBanners = isChecked
        }

        btnResetStats.setOnClickListener {
            prefs.resetStats()
            renderState()
        }
    }

    override fun onResume() {
        super.onResume()
        prefs.registerListener(prefsListener)
        renderState()
    }

    override fun onPause() {
        prefs.unregisterListener(prefsListener)
        super.onPause()
    }

    private fun renderState() {
        val serviceActive = isAccessibilityServiceEnabled()
        val masterEnabled = prefs.enabled

        switchMaster.isChecked = masterEnabled
        switchAutoSkip.isChecked = prefs.autoSkip
        switchMuteAds.isChecked = prefs.muteUnskippableAds
        switchDismissBanners.isChecked = prefs.dismissBanners

        switchAutoSkip.isEnabled = masterEnabled
        switchMuteAds.isEnabled = masterEnabled
        switchDismissBanners.isEnabled = masterEnabled

        when {
            !serviceActive -> {
                statusSubtitle.text = getString(R.string.status_inactive)
                statusSubtitle.setTextColor(ContextCompat.getColor(this, R.color.accent_amber))
                tvAccessibilityTitle.text = "Accessibility Service Required"
                tvAccessibilityDesc.text =
                    "Enable AdSkip Pro in Android Accessibility settings so it can tap Skip Ad and close overlay banners in YouTube."
                btnAccessibilitySettings.text = getString(R.string.btn_open_accessibility)
            }
            !masterEnabled -> {
                statusSubtitle.text = getString(R.string.status_paused)
                statusSubtitle.setTextColor(ContextCompat.getColor(this, R.color.text_muted))
                tvAccessibilityTitle.text = "Service Connected (Paused)"
                tvAccessibilityDesc.text =
                    "Accessibility permission is active. Toggle the master switch above to resume skipping ads."
                btnAccessibilitySettings.text = getString(R.string.btn_accessibility_settings)
            }
            else -> {
                statusSubtitle.text = getString(R.string.status_active)
                statusSubtitle.setTextColor(ContextCompat.getColor(this, R.color.accent_green))
                tvAccessibilityTitle.text = "Service Connected & Ready"
                tvAccessibilityDesc.text =
                    "AdSkip Pro is actively monitoring YouTube to tap Skip Ad, close banners, and mute unskippable ads."
                btnAccessibilitySettings.text = getString(R.string.btn_accessibility_settings)
            }
        }

        tvAdsSkipped.text = prefs.adsSkipped.toString()
        tvBannersClosed.text = prefs.bannersDismissed.toString()
        tvAdsMuted.text = prefs.adsMuted.toString()
        tvTimeSaved.text = "Estimated time saved: ${formatDuration(prefs.timeSavedSeconds)}"
    }

    private fun isAccessibilityServiceEnabled(): Boolean {
        val expectedComponent = ComponentName(this, YouTubeAdSkipperService::class.java)
        val enabledServices = Settings.Secure.getString(
            contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false

        val splitter = TextUtils.SimpleStringSplitter(':')
        splitter.setString(enabledServices)
        while (splitter.hasNext()) {
            val componentName = ComponentName.unflattenFromString(splitter.next())
            if (componentName != null && componentName == expectedComponent) {
                return true
            }
        }
        return false
    }

    private fun formatDuration(totalSeconds: Int): String {
        val sec = totalSeconds.coerceAtLeast(0)
        if (sec < 60) return "${sec}s"
        val mins = sec / 60
        val remSec = sec % 60
        if (mins < 60) return if (remSec > 0) "${mins}m ${remSec}s" else "${mins}m"
        val hrs = mins / 60
        val remMins = mins % 60
        return "${hrs}h ${remMins}m"
    }
}
