package com.cuelock

import android.content.Context
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import com.cuelock.data.Library
import com.cuelock.ui.CompanionHome
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions

internal data class CueLockBootstrap(val app: FirebaseApp, val library: Library, val cloud: Boolean)

internal fun Context.bootstrapCueLock(): CueLockBootstrap {
    val configured = FirebaseApp.getApps(this).firstOrNull { it.name == FirebaseApp.DEFAULT_APP_NAME }
    val app = configured ?: FirebaseApp.initializeApp(
        this,
        FirebaseOptions.Builder().setProjectId("demo-cuelock").setApplicationId("1:0:android:cuelock-local")
            .setApiKey("local-demo").build(),
    )
    if (configured != null) installAppCheck()
    return CueLockBootstrap(app, Library(applicationContext, app, configured != null), configured != null)
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val boot = bootstrapCueLock()
        setContent { CompanionHome(boot.app, boot.library, cloud = boot.cloud) }
    }
}
