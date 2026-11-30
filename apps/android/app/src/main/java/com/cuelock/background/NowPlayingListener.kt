package com.cuelock.background

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.SystemClock
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.cuelock.core.LoreGraph
import com.cuelock.core.estimateMediaPositionSeconds
import com.cuelock.core.matchMediaTitle
import com.cuelock.data.CompanionState
import java.util.Locale

data class ActiveMediaSnapshot(
    val title: String,
    val packageName: String,
    val positionSeconds: Double,
    val playing: Boolean,
    val matchedGraph: LoreGraph?,
)

class NowPlayingListener : NotificationListenerService() {
    override fun onListenerConnected() {
        super.onListenerConnected()
        syncFromSessions(applicationContext)
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        super.onNotificationPosted(sbn)
        syncFromSessions(applicationContext)
    }

    companion object {
        fun isEnabled(context: Context): Boolean {
            val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners").orEmpty()
            return enabled.contains(context.packageName)
        }

        fun openSettingsIntent(): Intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }

        fun readActiveMedia(context: Context, catalog: List<LoreGraph>): ActiveMediaSnapshot? {
            if (!isEnabled(context)) return null
            val manager = context.getSystemService(MediaSessionManager::class.java) ?: return null
            val controllers: List<MediaController> = try {
                manager.getActiveSessions(ComponentName(context, NowPlayingListener::class.java))
            } catch (_: SecurityException) {
                return null
            }
            val selected = controllers
                .filter { it.packageName != context.packageName && it.metadata != null }
                .sortedByDescending { it.playbackState?.state == PlaybackState.STATE_PLAYING }
                .firstOrNull() ?: return null
            val meta = selected.metadata ?: return null
            val rawTitle = listOf(
                meta.getString(MediaMetadata.METADATA_KEY_TITLE),
                meta.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE),
                meta.getString(MediaMetadata.METADATA_KEY_ALBUM),
            ).firstOrNull { !it.isNullOrBlank() }?.trim() ?: return null
            val playback = selected.playbackState
            val playing = playback?.state == PlaybackState.STATE_PLAYING
            val positionSec = if (playback != null && playback.position >= 0L) {
                estimateMediaPositionSeconds(
                    basePositionMs = playback.position,
                    lastUpdateElapsedMs = playback.lastPositionUpdateTime,
                    nowElapsedMs = SystemClock.elapsedRealtime(),
                    speed = playback.playbackSpeed,
                    playing = playing,
                )
            } else {
                0.0
            }
            val matched = matchMediaTitle(rawTitle, catalog)
            val state = CompanionState(context)
            state.lastDetectedTitle = rawTitle
            state.lastDetectedApp = selected.packageName.substringAfterLast('.')
            state.lastDetectedPositionSec = positionSec
            if (matched != null) {
                state.activeGraphId = matched.id
                if (matched.kind != "book" && positionSec > 0.0) {
                    val bounded = positionSec.coerceIn(0.0, matched.duration)
                    state.saveCursor(matched.id, bounded)
                    if (state.backgroundBannerEnabled) {
                        val secs = bounded.toInt()
                        val label = String.format(Locale.ROOT, "%d:%02d", secs / 60, secs % 60)
                        CompanionNotification.show(context, matched.title, label, state.lastDetectedApp)
                    }
                }
            }
            return ActiveMediaSnapshot(rawTitle, selected.packageName, positionSec, playing, matched)
        }

        private fun syncFromSessions(context: Context) {
            runCatching {
                val raw = context.assets.open("showcase-graphs.json").bufferedReader().use { it.readText() }
                val graphs: List<LoreGraph> = com.cuelock.core.GraphJson.decodeFromString(raw)
                readActiveMedia(context, graphs)
            }
        }
    }
}
