package com.cuelock

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.cuelock.ai.Answer
import com.cuelock.ai.HybridRouter
import com.cuelock.ai.HybridSettings
import com.cuelock.background.CompanionNotification
import com.cuelock.background.NowPlayingListener
import com.cuelock.core.LocatedMoment
import com.cuelock.core.citationTag
import com.cuelock.core.extractCursorFromScreenshotText
import com.cuelock.core.isLocateIntent
import com.cuelock.core.locateMemoryMoment
import com.cuelock.core.matchMediaTitle
import com.cuelock.data.CompanionState
import com.cuelock.data.Library
import com.cuelock.ui.cueLockTheme
import com.cuelock.ui.defaultCursor
import com.cuelock.ui.formatPositionLabel
import com.cuelock.ui.sourceBadge
import com.google.firebase.FirebaseApp
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

class QuickAskActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val boot = bootstrapCueLock()
        val sharedText = if (intent?.action == Intent.ACTION_SEND && intent.type == "text/plain") {
            intent.getStringExtra(Intent.EXTRA_TEXT)?.trim()?.take(120)
        } else null
        @Suppress("DEPRECATION")
        val sharedImage: Uri? = if (intent?.action == Intent.ACTION_SEND && intent.type?.startsWith("image/") == true) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                intent.getParcelableExtra(Intent.EXTRA_STREAM)
            }
        } else null
        setContent {
            QuickAskOverlay(
                app = boot.app,
                library = boot.library,
                cloud = boot.cloud,
                sharedText = sharedText,
                sharedImage = sharedImage,
                onDismiss = { finish() },
                onOpenStudio = {
                    startActivity(Intent(this, MainActivity::class.java).apply {
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                    })
                    finish()
                },
            )
        }
    }
}

@Composable
private fun QuickAskOverlay(
    app: FirebaseApp,
    library: Library,
    cloud: Boolean,
    sharedText: String?,
    sharedImage: Uri?,
    onDismiss: () -> Unit,
    onOpenStudio: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val state = remember { CompanionState(context) }
    var graphs by remember { mutableStateOf(library.samples) }
    var settings by remember { mutableStateOf(HybridSettings()) }
    var graphId by remember { mutableStateOf(state.activeGraphId) }
    val graph = graphs.firstOrNull { it.id == graphId } ?: library.samples.first()
    var cursor by remember(graph.id) { mutableStateOf(state.cursorFor(graph.id, defaultCursor(graph))) }
    var syncedNote by remember { mutableStateOf<String?>(null) }
    var evidenceOnly by remember { mutableStateOf(false) }
    var question by remember { mutableStateOf("") }
    var working by remember { mutableStateOf(false) }
    var latest by remember { mutableStateOf<Pair<String, Answer>?>(null) }
    var locatedChoices by remember { mutableStateOf<List<LocatedMoment>>(emptyList()) }
    var request by remember { mutableStateOf<Job?>(null) }
    val router = remember(settings) { HybridRouter(app, settings, cloud) }

    DisposableEffect(router) { onDispose { router.close() } }
    LaunchedEffect(Unit) {
        graphs = library.load()
        settings = library.settings()
        val live = NowPlayingListener.readActiveMedia(context, graphs)
        if (live?.matchedGraph != null) {
            graphId = live.matchedGraph.id
            cursor = state.cursorFor(live.matchedGraph.id, defaultCursor(live.matchedGraph))
            syncedNote = "Synced from ${live.packageName.substringAfterLast('.')}"
        }
        if (!sharedText.isNullOrBlank()) {
            question = if (sharedText.split(" ").size <= 5) {
                "Who or what is \"$sharedText\" so far?"
            } else {
                "Explain without spoilers: \"$sharedText\""
            }
            syncedNote = "Shared selection"
        }
        if (sharedImage != null) {
            syncedNote = "Scanning shared screenshot…"
            val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
            try {
                val input = InputImage.fromFilePath(context, sharedImage)
                recognizer.process(input)
                    .addOnSuccessListener { visionText ->
                        val ocr = visionText.text
                        val matched = matchMediaTitle(ocr, graphs)
                        val target = matched ?: graphs.firstOrNull { it.id == graphId } ?: library.samples.first()
                        if (matched != null) graphId = matched.id
                        val detected = extractCursorFromScreenshotText(ocr, target)
                        if (detected != null) {
                            cursor = detected.position.coerceIn(0.0, target.duration)
                            state.activeGraphId = target.id
                            state.saveCursor(target.id, cursor)
                            syncedNote = "Screenshot · ${detected.label}"
                        } else {
                            syncedNote = if (matched != null) "Screenshot · matched ${matched.title}" else "Screenshot scanned · adjust position below"
                        }
                    }
                    .addOnFailureListener { syncedNote = "Could not scan screenshot" }
                    .addOnCompleteListener { recognizer.close() }
            } catch (_: Exception) {
                recognizer.close()
                syncedNote = "Could not open screenshot"
            }
        }
    }

    fun updateCursor(next: Double) {
        val clamped = next.coerceIn(0.0, graph.duration)
        val formatted = formatPositionLabel(clamped, graph)
        cursor = clamped
        state.activeGraphId = graph.id
        state.saveCursor(graph.id, clamped)
        state.activeTitleLabel = graph.title
        state.activePositionLabel = formatted
        if (state.backgroundBannerEnabled) {
            CompanionNotification.show(context, graph.title, formatted, state.lastDetectedApp)
        }
    }

    fun ask(text: String) {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return
        request?.cancel()
        question = ""
        locatedChoices = emptyList()
        if (isLocateIntent(trimmed)) {
            val hits = locateMemoryMoment(graph, trimmed, state.totalPagesFor(graph.id, (graph.duration * 10).toInt().coerceAtLeast(100)))
            locatedChoices = hits
            latest = if (hits.isNotEmpty()) {
                val top = hits.first()
                val posLabel = formatPositionLabel(top.position, graph)
                val pageNote = if (top.estimatedPage != null && top.totalPages != null) " (~Page ${top.estimatedPage}/${top.totalPages})" else ""
                trimmed to Answer("Closest match: $posLabel$pageNote. At this point: ${top.snippet}", guarded = false)
            } else {
                trimmed to Answer("I couldn't pinpoint that moment yet. Try naming a character or scene you remember.", guarded = false)
            }
            return
        }
        working = true
        val capturedCursor = cursor
        val localOnly = evidenceOnly
        request = scope.launch {
            try {
                val answer = router.ask(graph, capturedCursor, trimmed, library.isOnline(), evidenceOnly = localOnly)
                latest = trimmed to answer
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                latest = trimmed to Answer("Could not complete the request. Try again.", guarded = true)
            } finally {
                working = false
            }
        }
    }

    MaterialTheme(colorScheme = cueLockTheme) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color.Black.copy(alpha = 0.45f))
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    onClick = onDismiss,
                )
                .windowInsetsPadding(WindowInsets.safeDrawing),
            contentAlignment = Alignment.BottomCenter,
        ) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(12.dp)
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        onClick = {},
                    ),
                shape = RoundedCornerShape(22.dp),
                color = cueLockTheme.surface,
                contentColor = cueLockTheme.onSurface,
                tonalElevation = 6.dp,
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("CueLock · Quick Ask", style = MaterialTheme.typography.labelMedium, color = cueLockTheme.primary)
                            Text(graph.title, style = MaterialTheme.typography.titleLarge)
                            Text(
                                "Through ${formatPositionLabel(cursor, graph)}" + (syncedNote?.let { " · $it" } ?: ""),
                                style = MaterialTheme.typography.bodySmall,
                                color = cueLockTheme.onSurfaceVariant,
                            )
                        }
                        TextButton(onClick = onDismiss) { Text("Close") }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        val step = if (graph.kind == "book") 1.0 else 30.0
                        OutlinedButton(onClick = { updateCursor(cursor - step) }) { Text(if (graph.kind == "book") "−1 Ch" else "−30 s") }
                        OutlinedButton(onClick = { updateCursor(cursor + step) }) { Text(if (graph.kind == "book") "+1 Ch" else "+30 s") }
                        OutlinedButton(onClick = { ask("Recap what happened so far") }, enabled = !working) { Text("Recap") }
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Offline evidence only", style = MaterialTheme.typography.bodyMedium)
                        Switch(checked = evidenceOnly, enabled = !working, onCheckedChange = { evidenceOnly = it })
                    }
                    latest?.let { (q, ans) ->
                        Card(colors = CardDefaults.cardColors(containerColor = cueLockTheme.surfaceVariant)) {
                            Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(q, style = MaterialTheme.typography.titleSmall)
                                Text(ans.text, style = MaterialTheme.typography.bodyMedium)
                                if (locatedChoices.isNotEmpty()) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        locatedChoices.take(2).forEach { hit ->
                                            val lbl = formatPositionLabel(hit.position, graph) +
                                                if (hit.estimatedPage != null) " (~p.${hit.estimatedPage})" else ""
                                            OutlinedButton(onClick = {
                                                updateCursor(hit.position)
                                                syncedNote = "Resumed at $lbl"
                                                locatedChoices = emptyList()
                                            }) { Text("Resume $lbl") }
                                        }
                                    }
                                }
                                Text(
                                    sourceBadge(ans) + if (ans.citations.isNotEmpty() && !ans.guarded) {
                                        " · " + ans.citations.joinToString(" ") { "[" + citationTag(it) + "]" }
                                    } else "",
                                    color = cueLockTheme.primary,
                                    style = MaterialTheme.typography.labelMedium,
                                )
                            }
                        }
                    }
                    if (working) Text("Checking revealed context…", color = cueLockTheme.onSurfaceVariant)
                    OutlinedTextField(
                        value = question,
                        onValueChange = { if (it.length <= 960) question = it },
                        label = { Text("Ask without spoilers") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                    )
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        TextButton(onClick = onOpenStudio) { Text("Open full CueLock") }
                        Button(onClick = { ask(question) }, enabled = question.isNotBlank() && !working) { Text("Ask") }
                    }
                }
            }
        }
    }
}
