package com.cuelock.data

import android.content.Context
import com.cuelock.background.CueLockWidgetProvider

class CompanionState(context: Context) {
    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences("cuelock_companion", Context.MODE_PRIVATE)

    var activeGraphId: String
        get() = prefs.getString("active_graph_id", "tears-of-steel-cc") ?: "tears-of-steel-cc"
        set(value) { prefs.edit().putString("active_graph_id", value).apply() }

    var activeTitleLabel: String?
        get() = prefs.getString("active_title_label", null)
        set(value) {
            prefs.edit().putString("active_title_label", value).apply()
            CueLockWidgetProvider.refreshAll(appContext)
        }

    var activePositionLabel: String?
        get() = prefs.getString("active_position_label", null)
        set(value) {
            prefs.edit().putString("active_position_label", value).apply()
            CueLockWidgetProvider.refreshAll(appContext)
        }

    var backgroundBannerEnabled: Boolean
        get() = prefs.getBoolean("background_banner", false)
        set(value) { prefs.edit().putBoolean("background_banner", value).apply() }

    var lastDetectedTitle: String?
        get() = prefs.getString("last_detected_title", null)
        set(value) { prefs.edit().putString("last_detected_title", value).apply() }

    var lastDetectedApp: String?
        get() = prefs.getString("last_detected_app", null)
        set(value) { prefs.edit().putString("last_detected_app", value).apply() }

    var lastDetectedPositionSec: Double?
        get() = if (prefs.contains("last_detected_pos")) Double.fromBits(prefs.getLong("last_detected_pos", 0L)) else null
        set(value) {
            if (value == null) prefs.edit().remove("last_detected_pos").apply()
            else prefs.edit().putLong("last_detected_pos", value.toRawBits()).apply()
        }

    fun cursorFor(graphId: String, defaultValue: Double): Double {
        val key = "cursor_$graphId"
        return if (prefs.contains(key)) Double.fromBits(prefs.getLong(key, defaultValue.toRawBits())) else defaultValue
    }

    fun saveCursor(graphId: String, position: Double) {
        prefs.edit().putLong("cursor_$graphId", position.toRawBits()).apply()
    }

    fun totalPagesFor(graphId: String, defaultPages: Int): Int =
        prefs.getInt("pages_$graphId", defaultPages).coerceAtLeast(1)

    fun saveTotalPages(graphId: String, totalPages: Int) {
        prefs.edit().putInt("pages_$graphId", totalPages.coerceAtLeast(1)).apply()
    }
}
