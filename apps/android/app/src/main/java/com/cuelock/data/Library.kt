package com.cuelock.data

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import com.cuelock.ai.HybridSettings
import com.cuelock.core.CursorIndex
import com.cuelock.core.GraphJson
import com.cuelock.core.LoreGraph
import com.cuelock.core.decodeIndex
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.remoteconfig.FirebaseRemoteConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.tasks.await
import kotlinx.serialization.json.jsonObject
import org.json.JSONObject

class Library(private val context: Context, private val app: FirebaseApp, private val cloud: Boolean) {
    val samples: List<LoreGraph> = context.assets.open("showcase-graphs.json").bufferedReader().use {
        GraphJson.decodeFromString(it.readText())
    }
    private val sampleIndices by lazy {
        context.assets.open("showcase-indices.json").bufferedReader().use { GraphJson.parseToJsonElement(it.readText()).jsonObject }
    }
    private val firestore by lazy { FirebaseFirestore.getInstance(app) }
    private var uid: String? = null
    private val privateIds = mutableSetOf<String>()
    private val indices = mutableMapOf<String, CursorIndex>()

    fun isOnline(): Boolean {
        val connection = context.getSystemService(ConnectivityManager::class.java)
        val capabilities = connection.getNetworkCapabilities(connection.activeNetwork)
        return capabilities?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
    }

    private suspend fun <T> optional(block: suspend () -> T): T? = try { block() }
    catch (cancelled: CancellationException) { throw cancelled }
    catch (_: Exception) { null }

    suspend fun load(): List<LoreGraph> {
        if (!cloud) return samples
        val auth = FirebaseAuth.getInstance(app)
        uid = auth.currentUser?.uid ?: optional { auth.signInAnonymously().await().user?.uid }
        val linkedUid = uid ?: return samples
        val curated = optional { firestore.collection("public_graphs").get().await().documents }.orEmpty()
        val personal = optional { firestore.collection("users").document(linkedUid).collection("graphs").get().await().documents }.orEmpty()
        privateIds.addAll(personal.map { it.id })
        val loaded = (curated + personal).mapNotNull { item ->
            item.data?.let { fields -> runCatching { GraphJson.decodeFromString<LoreGraph>(JSONObject(fields).toString()) }.getOrNull() }
                ?.takeIf { it.schemaVersion == "2.5.0" && it.id == item.id && it.duration.isFinite() && it.duration >= 0 }
        }
        return (samples + loaded).associateBy(LoreGraph::id).values.toList()
    }

    suspend fun index(graphId: String): CursorIndex? {
        indices[graphId]?.let { return it }
        if (cloud && uid != null) {
            val cache = optional {
                val parent = if (graphId in privateIds) firestore.collection("users").document(requireNotNull(uid)).collection("graphs")
                    else firestore.collection("public_graphs")
                val snapshot = parent.document(graphId).collection("indices").document("cursor_v1").get().await()
                snapshot.data?.let { decodeIndex(GraphJson.parseToJsonElement(JSONObject(it).toString())) }
            }
            if (cache != null) { indices[graphId] = cache; return cache }
        }
        return sampleIndices[graphId]?.let(::decodeIndex)?.also { indices[graphId] = it }
    }

    suspend fun settings(): HybridSettings {
        if (!cloud) return HybridSettings()
        val remote = FirebaseRemoteConfig.getInstance()
        optional { remote.fetchAndActivate().await() }
        val defaults = HybridSettings()
        val pattern = Regex("^gemini-[\\w.-]+$")
        return HybridSettings(
            cloudModel = remote.getString("cloudFallbackModel").takeIf(pattern::matches) ?: defaults.cloudModel,
            adjudicatorModel = remote.getString("adjudicatorModel").takeIf(pattern::matches) ?: defaults.adjudicatorModel,
            adjudicatorLow = remote.getString("adjudicatorThinkingLevel") == "LOW",
            budget = remote.getLong("androidInputTokenBudget").takeIf { it in 256..8192 }?.toInt() ?: defaults.budget,
            outputTokens = remote.getLong("maxOutputTokens").takeIf { it in 80..2048 }?.toInt() ?: defaults.outputTokens,
            threshold = remote.getDouble("predicateOverlapTau").takeIf { it in 0.01..1.0 } ?: defaults.threshold,
        )
    }
}
