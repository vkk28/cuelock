package com.cuelock.background

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.cuelock.QuickAskActivity
import com.cuelock.R
import com.cuelock.data.CompanionState

class CueLockWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        val views = buildViews(context)
        for (id in appWidgetIds) appWidgetManager.updateAppWidget(id, views)
    }

    companion object {
        fun refreshAll(context: Context) {
            val appContext = context.applicationContext
            val manager = AppWidgetManager.getInstance(appContext)
            val ids = manager.getAppWidgetIds(ComponentName(appContext, CueLockWidgetProvider::class.java))
            if (ids.isEmpty()) return
            val views = buildViews(appContext)
            for (id in ids) manager.updateAppWidget(id, views)
        }

        private fun buildViews(context: Context): RemoteViews {
            val state = CompanionState(context)
            val title = state.activeTitleLabel ?: state.lastDetectedTitle ?: "Tears of Steel"
            val boundary = state.activePositionLabel ?: "1:30"
            val launch = PendingIntent.getActivity(
                context,
                404,
                Intent(context, QuickAskActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            return RemoteViews(context.packageName, R.layout.widget_cuelock).apply {
                setTextViewText(R.id.widget_title, title)
                setTextViewText(R.id.widget_boundary, "Safe through $boundary")
                setOnClickPendingIntent(R.id.widget_root, launch)
                setOnClickPendingIntent(R.id.widget_ask_btn, launch)
            }
        }
    }
}
