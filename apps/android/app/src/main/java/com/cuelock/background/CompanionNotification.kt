package com.cuelock.background

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.cuelock.MainActivity
import com.cuelock.QuickAskActivity
import com.cuelock.R

object CompanionNotification {
    private const val CHANNEL_ID = "cuelock_companion_channel"
    private const val NOTIFICATION_ID = 2501

    fun canPost(context: Context): Boolean = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    fun show(context: Context, title: String, boundaryLabel: String, syncedFrom: String? = null) {
        if (!canPost(context)) return
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(
            CHANNEL_ID,
            "CueLock Companion",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Quick access to spoiler-safe recaps while watching or reading."
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)

        val quickIntent = Intent(context, QuickAskActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val quickPending = PendingIntent.getActivity(
            context,
            101,
            quickIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val homePending = PendingIntent.getActivity(
            context,
            102,
            Intent(context, MainActivity::class.java).apply { flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val subtitle = if (!syncedFrom.isNullOrBlank()) {
            "Boundary $boundaryLabel · Synced from $syncedFrom. Tap to ask without leaving your app."
        } else {
            "Boundary $boundaryLabel · Tap for spoiler-safe recaps over your current app."
        }
        val notification = Notification.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_cuelock_tile)
            .setContentTitle("CueLock · $title")
            .setContentText(subtitle)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(quickPending)
            .addAction(Notification.Action.Builder(null, "Quick Ask", quickPending).build())
            .addAction(Notification.Action.Builder(null, "Open Studio", homePending).build())
            .build()
        manager.notify(NOTIFICATION_ID, notification)
    }

    fun dismiss(context: Context) {
        context.getSystemService(NotificationManager::class.java)?.cancel(NOTIFICATION_ID)
    }
}
