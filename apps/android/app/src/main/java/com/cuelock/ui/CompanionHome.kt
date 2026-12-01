package com.cuelock.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.cuelock.QuickAskActivity
import com.cuelock.ai.Answer
import com.cuelock.ai.HybridRouter
import com.cuelock.ai.HybridSettings
import com.cuelock.audio.findAudioPosition
import com.cuelock.background.CompanionNotification
import com.cuelock.background.NowPlayingListener
import com.cuelock.core.ChapterIndex
import com.cuelock.core.CursorCandidate
import com.cuelock.core.HoughIndex
import com.cuelock.core.LoreGraph
import com.cuelock.core.citationTag
import com.cuelock.core.matchChapter
import com.cuelock.core.pageToChapter
import com.cuelock.core.parseTimestamp
import com.cuelock.core.temporalSlice
import com.cuelock.data.CompanionState
import com.cuelock.data.Library
import com.cuelock.ocr.PageScanner
import com.google.firebase.FirebaseApp
import com.google.firebase.ai.ondevice.OnDeviceModelStatus
import java.util.Locale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

// "Paper" light theme, shared with the Web Studio and Chrome side panel.
internal val cueLockTheme = lightColorScheme(
    primary = Color(0xFF4451C4), onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFEEF0FB), onPrimaryContainer = Color(0xFF313C9C),
    secondary = Color(0xFF2C7656), onSecondary = Color(0xFFFFFFFF),
    secondaryContainer = Color(0xFFE8F3EC), onSecondaryContainer = Color(0xFF2C7656),
    tertiary = Color(0xFF95580F), tertiaryContainer = Color(0xFFFBF1E1), onTertiaryContainer = Color(0xFF95580F),
    background = Color(0xFFF6F4EF), onBackground = Color(0xFF1D1C1A),
    surface = Color(0xFFFFFFFF), onSurface = Color(0xFF1D1C1A),
    surfaceVariant = Color(0xFFF2EFE8), onSurfaceVariant = Color(0xFF44413B),
    surfaceContainer = Color(0xFFFBFAF7), surfaceContainerHigh = Color(0xFFFFFFFF), surfaceContainerLow = Color(0xFFFBFAF7),
    outline = Color(0xFFD7D0C2), outlineVariant = Color(0xFFE7E2D8),
)

private suspend fun readNanoStatus(router: HybridRouter): OnDeviceModelStatus = try {
    router.checkStatus()
} catch (cancelled: CancellationException) {
    throw cancelled
} catch (_: Exception) {
    OnDeviceModelStatus.UNAVAILABLE
}

internal fun formatPositionLabel(position: Double, graph: LoreGraph): String {
    if (graph.kind == "book") return "Ch. " + position.toInt()
    val seconds = position.coerceAtLeast(0.0).toInt()
    return if (seconds >= 3600) String.format(Locale.ROOT, "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60)
    else String.format(Locale.ROOT, "%d:%02d", seconds / 60, seconds % 60)
}

internal fun defaultCursor(graph: LoreGraph): Double = when (graph.id) {
    "tears-of-steel-cc" -> 90.0
    "monte-cristo-pg" -> 26.0
    "charade-1963-uspd" -> 850.0
    "mit-ocw-lecture-cc" -> 420.0
    else -> 0.0
}.coerceAtMost(graph.duration)

private fun mediaTag(graph: LoreGraph): String = when (graph.id) {
    "tears-of-steel-cc" -> "SCI-FI SHORT"
    "monte-cristo-pg" -> "CLASSIC NOVEL"
    "charade-1963-uspd" -> "MYSTERY FILM"
    "mit-ocw-lecture-cc" -> "COMPUTER SCIENCE"
    else -> graph.kind.uppercase(Locale.ROOT)
}

private fun mediaDescription(graph: LoreGraph): String = when (graph.id) {
    "tears-of-steel-cc" -> "A conversation on an Amsterdam bridge sets two lives on different paths."
    "monte-cristo-pg" -> "Follow Edmond Dantès through betrayal, imprisonment, and escape."
    "charade-1963-uspd" -> "Regina Lampert pieces together a mystery in Paris."
    "mit-ocw-lecture-cc" -> "Work through finding a peak in a 1D list or 2D grid."
    else -> "Spoiler-bounded companion synced to your position."
}

private fun promptChips(graph: LoreGraph): List<String> = when (graph.id) {
    "tears-of-steel-cc" -> listOf("Recap what happened so far", "Did Celia build a mechanical arm?", "Who is Thom?")
    "monte-cristo-pg" -> listOf("Recap what happened so far", "Who is Abbé Busoni?", "Is Abbé Busoni secretly Edmond Dantès?")
    "mit-ocw-lecture-cc" -> listOf("What is a one-dimensional peak?", "How does linear scan work?")
    "charade-1963-uspd" -> listOf("Recap what happened so far", "Who is Peter Joshua?")
    else -> listOf("Recap what happened so far", "Who appears at this point?")
}

internal fun sourceBadge(answer: Answer) = when (answer.source) {
    "ON_DEVICE" -> "On-Device"
    "IN_CLOUD" -> "Cloud"
    "LOCAL_EVIDENCE" -> "Local evidence"
    else -> "Temporal Guard"
}

private data class Turn(val question: String, val answer: Answer, val cursor: Double)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun CompanionHome(app: FirebaseApp, library: Library, cloud: Boolean) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val state = remember { CompanionState(context) }
    var graphs by remember { mutableStateOf(library.samples) }
    var graphId by remember { mutableStateOf(state.activeGraphId) }
    val graph = graphs.firstOrNull { it.id == graphId } ?: library.samples.first()
    var cursor by remember(graph.id) { mutableStateOf(state.cursorFor(graph.id, defaultCursor(graph))) }
    var settings by remember { mutableStateOf(HybridSettings()) }
    val router = remember(settings) { HybridRouter(app, settings, cloud) }
    var menu by remember { mutableStateOf(false) }
    var askOpen by remember { mutableStateOf(false) }
    var inspectorOpen by remember { mutableStateOf(false) }
    var scannerOpen by remember { mutableStateOf(false) }
    var nanoStatus by remember(router) { mutableStateOf<OnDeviceModelStatus?>(null) }
    var preparingNano by remember(router) { mutableStateOf(false) }
    var evidenceOnly by rememberSaveable { mutableStateOf(false) }
    var backgroundBar by remember { mutableStateOf(state.backgroundBannerEnabled) }
    var nowPlayingAllowed by remember { mutableStateOf(NowPlayingListener.isEnabled(context)) }
    var nowPlayingSummary by remember { mutableStateOf(state.lastDetectedTitle) }
    var jumpInput by remember(graph.id) { mutableStateOf("") }
    var pageInput by remember(graph.id) { mutableStateOf("") }
    var totalPagesInput by remember(graph.id) {
        mutableStateOf(state.totalPagesFor(graph.id, (graph.duration.toInt() * 10).coerceAtLeast(100)).toString())
    }
    var working by remember { mutableStateOf(false) }
    var audioBusy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }
    var candidates by remember(graph.id) { mutableStateOf(emptyList<CursorCandidate>()) }
    var request by remember { mutableStateOf<Job?>(null) }
    var audioJob by remember { mutableStateOf<Job?>(null) }
    var turns by remember(graph.id) { mutableStateOf(emptyList<Turn>()) }
    var question by remember { mutableStateOf("") }

    val slice = remember(graph, cursor) { temporalSlice(graph, cursor) }
    val shown = turns.filter { it.cursor <= cursor }
    val last = shown.lastOrNull { !it.answer.guarded }?.answer

    DisposableEffect(router) { onDispose { router.close() } }
    LaunchedEffect(Unit) {
        graphs = library.load()
        settings = library.settings()
        nowPlayingAllowed = NowPlayingListener.isEnabled(context)
    }
    LaunchedEffect(router) { nanoStatus = readNanoStatus(router) }

    fun syncNotification(targetGraph: LoreGraph, targetCursor: Double) {
        if (backgroundBar) {
            CompanionNotification.show(context, targetGraph.title, formatPositionLabel(targetCursor, targetGraph), state.lastDetectedApp)
        }
    }

    fun move(position: Double) {
        request?.cancel()
        working = false
        val clamped = position.coerceIn(0.0, graph.duration)
        cursor = clamped
        state.activeGraphId = graph.id
        state.saveCursor(graph.id, clamped)
        turns = turns.filter { it.cursor <= clamped }
        candidates = emptyList()
        syncNotification(graph, clamped)
    }

    fun ask(text: String) {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return
        request?.cancel()
        val capturedCursor = cursor
        val useLocalEvidence = evidenceOnly
        val prior = shown.lastOrNull { !it.answer.guarded }?.answer?.text
        question = ""
        working = true
        request = scope.launch {
            try {
                val answer = router.ask(graph, capturedCursor, trimmed, library.isOnline(), prior, evidenceOnly = useLocalEvidence)
                turns = (turns + Turn(trimmed, answer, capturedCursor)).takeLast(16)
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { status = "Could not complete the request." }
            finally { working = false }
        }
    }

    fun startAudio() {
        if (audioBusy) return
        audioBusy = true
        status = "Listening for dialogue…"
        candidates = emptyList()
        audioJob = scope.launch {
            try {
                val index = library.index(graph.id) as? HoughIndex
                if (index == null) { status = "No audio index is cached for this title."; return@launch }
                val result = findAudioPosition(context, index, cursor)
                val best = result.candidates.firstOrNull()
                if (result.auto && best != null) { move(best.position); status = "Playback position matched." }
                else {
                    candidates = result.candidates
                    status = if (candidates.isEmpty()) "No audio match. Set your position with the slider or timestamp." else "Choose the matching position."
                }
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { status = "Unable to match audio on this device." }
            finally { audioBusy = false }
        }
    }

    fun refreshNowPlaying() {
        nowPlayingAllowed = NowPlayingListener.isEnabled(context)
        if (!nowPlayingAllowed) {
            context.startActivity(NowPlayingListener.openSettingsIntent())
            status = "Enable CueLock in Notification Access to auto-sync active video apps."
            return
        }
        val live = NowPlayingListener.readActiveMedia(context, graphs)
        if (live == null) {
            status = "No active media player detected right now."
            return
        }
        nowPlayingSummary = live.title
        if (live.matchedGraph != null) {
            graphId = live.matchedGraph.id
            val next = if (live.matchedGraph.kind != "book" && live.positionSeconds > 0.0) {
                live.positionSeconds.coerceIn(0.0, live.matchedGraph.duration)
            } else {
                state.cursorFor(live.matchedGraph.id, defaultCursor(live.matchedGraph))
            }
            cursor = next
            state.activeGraphId = live.matchedGraph.id
            state.saveCursor(live.matchedGraph.id, next)
            syncNotification(live.matchedGraph, next)
            status = "Synced ${live.matchedGraph.title} (${formatPositionLabel(next, live.matchedGraph)}) from ${live.packageName.substringAfterLast('.')}."
        } else {
            status = "Detected “${live.title}” — choose a matching graph or set position manually."
        }
    }

    val microphone = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) startAudio() else status = "Microphone permission is needed to match dialogue."
    }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) scannerOpen = true else status = "Camera permission is needed to scan a page."
    }
    val notifications = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) {
            backgroundBar = true
            state.backgroundBannerEnabled = true
            CompanionNotification.show(context, graph.title, formatPositionLabel(cursor, graph), state.lastDetectedApp)
            status = "Background companion active in your notification shade."
        } else {
            backgroundBar = false
            state.backgroundBannerEnabled = false
            status = "Notification permission is needed for the background companion bar."
        }
    }

    MaterialTheme(colorScheme = cueLockTheme) {
        Scaffold(
            modifier = Modifier.fillMaxSize(),
            containerColor = cueLockTheme.background,
            contentColor = cueLockTheme.onBackground,
            floatingActionButton = {
                ExtendedFloatingActionButton(
                    onClick = { askOpen = true },
                    containerColor = cueLockTheme.primary,
                    contentColor = cueLockTheme.onPrimary,
                ) {
                    Text("Ask CueLock")
                }
            },
        ) { innerPadding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .windowInsetsPadding(WindowInsets.safeDrawing)
                    .padding(innerPadding)
                    .verticalScroll(rememberScrollState())
                    .padding(start = 18.dp, end = 18.dp, top = 14.dp, bottom = 92.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("CueLock.", style = MaterialTheme.typography.headlineMedium, color = cueLockTheme.primary)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { menu = true }) { Text("Library") }
                        OutlinedButton(onClick = { inspectorOpen = true }) { Text("Inspector") }
                    }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        for (item in graphs) DropdownMenuItem(text = { Text(item.title) }, onClick = {
                            menu = false
                            request?.cancel()
                            audioJob?.cancel()
                            status = ""
                            graphId = item.id
                            state.activeGraphId = item.id
                            syncNotification(item, state.cursorFor(item.id, defaultCursor(item)))
                        })
                    }
                }

                Card(
                    colors = CardDefaults.cardColors(containerColor = cueLockTheme.surfaceVariant),
                    border = BorderStroke(1.dp, Color(0xFFD3D7F3)),
                    shape = RoundedCornerShape(18.dp),
                ) {
                    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(mediaTag(graph), style = MaterialTheme.typography.labelMedium, color = cueLockTheme.primary)
                            Text("Through ${formatPositionLabel(cursor, graph)}", style = MaterialTheme.typography.labelMedium, color = cueLockTheme.primary)
                        }
                        Text(graph.title, style = MaterialTheme.typography.headlineSmall)
                        Text(mediaDescription(graph), style = MaterialTheme.typography.bodyMedium, color = cueLockTheme.onSurfaceVariant)
                    }
                }

                Card(shape = RoundedCornerShape(18.dp)) {
                    Column(Modifier.fillMaxWidth().padding(15.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        val label = if (graph.kind == "book") "Reading position" else "Playback position"
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(label, style = MaterialTheme.typography.titleMedium)
                            Text(formatPositionLabel(cursor, graph), color = cueLockTheme.primary, style = MaterialTheme.typography.titleMedium)
                        }
                        Slider(
                            cursor.toFloat(),
                            { move(if (graph.kind == "book") kotlin.math.round(it).toDouble() else it.toDouble()) },
                            valueRange = 0f..graph.duration.coerceAtLeast(1.0).toFloat(),
                            modifier = Modifier.semantics { contentDescription = label },
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            val step = if (graph.kind == "book") 1.0 else 30.0
                            OutlinedButton(onClick = { move(cursor - step) }) { Text(if (graph.kind == "book") "−1 Ch" else "−30 s") }
                            OutlinedButton(onClick = { move(cursor + step) }) { Text(if (graph.kind == "book") "+1 Ch" else "+30 s") }
                            if (graph.kind == "book") {
                                Button(onClick = {
                                    if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) scannerOpen = true
                                    else camera.launch(Manifest.permission.CAMERA)
                                }) { Text("Scan book page") }
                            } else {
                                Button(enabled = !audioBusy, onClick = {
                                    if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) startAudio()
                                    else microphone.launch(Manifest.permission.RECORD_AUDIO)
                                }) { Text(if (audioBusy) "Listening…" else "Match TV audio") }
                            }
                        }

                        if (graph.kind == "book") {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                OutlinedTextField(
                                    value = pageInput,
                                    onValueChange = { pageInput = it.filter(Char::isDigit).take(4) },
                                    label = { Text("Page #") },
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    singleLine = true,
                                    modifier = Modifier.weight(1f),
                                )
                                OutlinedTextField(
                                    value = totalPagesInput,
                                    onValueChange = { totalPagesInput = it.filter(Char::isDigit).take(4) },
                                    label = { Text("Total pages") },
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    singleLine = true,
                                    modifier = Modifier.weight(1f),
                                )
                                OutlinedButton(
                                    enabled = pageInput.isNotBlank() && totalPagesInput.isNotBlank(),
                                    onClick = {
                                        val page = pageInput.toIntOrNull() ?: 0
                                        val total = totalPagesInput.toIntOrNull() ?: 0
                                        val chapter = pageToChapter(page, total, graph.duration.toInt().coerceAtLeast(1))
                                        if (chapter != null) {
                                            state.saveTotalPages(graph.id, total)
                                            move(chapter.toDouble())
                                            pageInput = ""
                                            status = "Mapped page $page of $total to Ch. $chapter."
                                        } else {
                                            status = "Enter a valid page number."
                                        }
                                    },
                                ) { Text("Set") }
                            }
                        } else {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                OutlinedTextField(
                                    value = jumpInput,
                                    onValueChange = { jumpInput = it.take(16) },
                                    label = { Text("Jump to time (e.g. 1:30)") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f),
                                )
                                OutlinedButton(
                                    enabled = jumpInput.isNotBlank(),
                                    onClick = {
                                        val parsed = parseTimestamp(jumpInput)
                                        if (parsed != null) {
                                            move(parsed)
                                            jumpInput = ""
                                            status = "Position set to ${formatPositionLabel(cursor, graph)}."
                                        } else {
                                            status = "Use mm:ss or h:mm:ss (e.g. 14:30)."
                                        }
                                    },
                                ) { Text("Go") }
                            }
                        }

                        if (status.isNotBlank()) Text(status, style = MaterialTheme.typography.bodySmall, color = cueLockTheme.primary)
                        for (candidate in candidates) OutlinedButton(onClick = { move(candidate.position); status = "Position set." }) {
                            Text(formatPositionLabel(candidate.position, graph))
                        }
                    }
                }

                Card(shape = RoundedCornerShape(18.dp)) {
                    Column(Modifier.fillMaxWidth().padding(15.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Background companion", style = MaterialTheme.typography.titleMedium)
                        Text(
                            "Keep CueLock one tap away via the notification bar, Quick Settings tile, or optional Now Playing media sync.",
                            style = MaterialTheme.typography.bodySmall,
                            color = cueLockTheme.onSurfaceVariant,
                        )
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Keep in notification shade", style = MaterialTheme.typography.bodyMedium)
                            Switch(
                                checked = backgroundBar,
                                onCheckedChange = { enabled ->
                                    if (!enabled) {
                                        backgroundBar = false
                                        state.backgroundBannerEnabled = false
                                        CompanionNotification.dismiss(context)
                                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !CompanionNotification.canPost(context)) {
                                        notifications.launch(Manifest.permission.POST_NOTIFICATIONS)
                                    } else {
                                        backgroundBar = true
                                        state.backgroundBannerEnabled = true
                                        CompanionNotification.show(context, graph.title, formatPositionLabel(cursor, graph), state.lastDetectedApp)
                                        status = "Background companion active in your notification shade."
                                    }
                                },
                            )
                        }
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = { refreshNowPlaying() }) {
                                Text(if (nowPlayingAllowed) "Sync Now Playing" else "Enable Now Playing sync")
                            }
                            OutlinedButton(onClick = {
                                context.startActivity(Intent(context, QuickAskActivity::class.java))
                            }) { Text("Launch Quick Ask overlay") }
                        }
                        if (!nowPlayingSummary.isNullOrBlank()) {
                            Text("Last detected media: $nowPlayingSummary", style = MaterialTheme.typography.labelSmall, color = cueLockTheme.primary)
                        }
                    }
                }

                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Revealed so far", style = MaterialTheme.typography.titleLarge)
                    Text("${slice.entities.size} entities · tap to ask", style = MaterialTheme.typography.labelSmall, color = cueLockTheme.onSurfaceVariant)
                }
                if (slice.entities.isEmpty()) Text("Move your position forward to reveal the first details.", color = cueLockTheme.onSurfaceVariant)
                for (entity in slice.entities.sortedByDescending { it.id in slice.presentEntityIds }.take(8)) {
                    val inScene = entity.id in slice.presentEntityIds
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                askOpen = true
                                ask(if (entity.kind == "concept") "Explain ${entity.name} so far" else "Who is ${entity.name}?")
                            },
                        border = if (inScene) BorderStroke(1.dp, Color(0xFFD3D7F3)) else null,
                        shape = RoundedCornerShape(16.dp),
                    ) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Text(entity.kind.uppercase(Locale.ROOT), style = MaterialTheme.typography.labelSmall, color = cueLockTheme.onSurfaceVariant)
                                if (inScene) Text("IN SCENE", style = MaterialTheme.typography.labelSmall, color = cueLockTheme.primary)
                            }
                            Text(entity.name, style = MaterialTheme.typography.titleMedium)
                            Text(entity.facts.lastOrNull()?.text ?: "Introduced at this point.", style = MaterialTheme.typography.bodyMedium, color = cueLockTheme.onSurfaceVariant)
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                if (entity.aliases.isNotEmpty()) {
                                    Text(entity.aliases.joinToString(" · ") { it.name }, color = cueLockTheme.primary, style = MaterialTheme.typography.labelSmall)
                                } else if (graph.kind != "lecture") {
                                    Text("Future aliases locked", style = MaterialTheme.typography.labelSmall, color = cueLockTheme.onSurfaceVariant)
                                } else {
                                    Spacer(Modifier.width(1.dp))
                                }
                                Text("Ask →", style = MaterialTheme.typography.labelSmall, color = cueLockTheme.primary)
                            }
                        }
                    }
                }

                if (slice.relationships.isNotEmpty()) {
                    Card(shape = RoundedCornerShape(16.dp)) {
                        Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("Revealed connections (${slice.relationships.size})", style = MaterialTheme.typography.titleMedium)
                            for (edge in slice.relationships.take(6)) {
                                val from = slice.entities.firstOrNull { it.id == edge.fromId }?.name ?: edge.fromId
                                val to = slice.entities.firstOrNull { it.id == edge.toId }?.name ?: edge.toId
                                Text("$from · ${edge.label} · $to", style = MaterialTheme.typography.bodySmall, color = cueLockTheme.onSurfaceVariant)
                            }
                        }
                    }
                }

                if (!cloud) Text("Local library", style = MaterialTheme.typography.labelMedium, color = cueLockTheme.onSurfaceVariant)
            }
        }

        if (askOpen) ModalBottomSheet(onDismissRequest = { askOpen = false }) {
            Column(
                Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text("Ask CueLock", style = MaterialTheme.typography.titleLarge)
                Text("${graph.title} · Through ${formatPositionLabel(cursor, graph)}", color = cueLockTheme.primary, style = MaterialTheme.typography.labelLarge)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Offline evidence only")
                    Switch(
                        checked = evidenceOnly, enabled = !working, onCheckedChange = { evidenceOnly = it },
                        modifier = Modifier.semantics { contentDescription = "Offline evidence only" },
                    )
                }
                if (shown.isEmpty() && !working) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        for (chip in promptChips(graph)) {
                            AssistChip(onClick = { ask(chip) }, label = { Text(chip) })
                        }
                    }
                }
                for (turn in shown.takeLast(5)) Card(colors = CardDefaults.cardColors(containerColor = cueLockTheme.surfaceVariant)) {
                    Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Text(turn.question, style = MaterialTheme.typography.titleSmall)
                        Text(turn.answer.text, style = MaterialTheme.typography.bodyMedium)
                        Text(
                            sourceBadge(turn.answer) + if (turn.answer.citations.isNotEmpty() && !turn.answer.guarded) {
                                " · " + turn.answer.citations.joinToString(" ") { "[" + citationTag(it) + "]" }
                            } else "",
                            color = cueLockTheme.primary,
                            style = MaterialTheme.typography.labelMedium,
                        )
                    }
                }
                if (working) Text("Checking revealed context…", color = cueLockTheme.onSurfaceVariant)
                OutlinedTextField(
                    question, { if (it.length <= 960) question = it },
                    label = { Text("Ask a question") },
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { ask(question) }, enabled = question.isNotBlank() && !working) { Text("Send") }
                    OutlinedButton(onClick = { ask("Recap what happened so far") }, enabled = !working) { Text("Recap") }
                }
                Spacer(Modifier.height(12.dp))
            }
        }

        if (inspectorOpen) ModalBottomSheet(onDismissRequest = { inspectorOpen = false }) {
            Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Hybrid Inspector", style = MaterialTheme.typography.titleLarge)
                val nanoLabel = when {
                    preparingNano -> "Preparing…"
                    nanoStatus == null -> "Checking availability…"
                    nanoStatus == OnDeviceModelStatus.AVAILABLE -> "Available"
                    nanoStatus == OnDeviceModelStatus.DOWNLOADABLE -> "Download available"
                    nanoStatus == OnDeviceModelStatus.DOWNLOADING -> "Downloading…"
                    else -> "Unavailable"
                }
                Text("Gemini Nano · $nanoLabel")
                if (nanoStatus == OnDeviceModelStatus.DOWNLOADABLE || nanoStatus == OnDeviceModelStatus.AVAILABLE) {
                    OutlinedButton(enabled = !preparingNano, onClick = {
                        preparingNano = true
                        scope.launch {
                            try {
                                router.warmUp()
                                nanoStatus = readNanoStatus(router)
                            } catch (cancelled: CancellationException) {
                                throw cancelled
                            } catch (_: Exception) {
                                nanoStatus = OnDeviceModelStatus.UNAVAILABLE
                            } finally {
                                preparingNano = false
                            }
                        }
                    }) { Text("Prepare on-device model") }
                }
                if (last != null) {
                    Text(sourceBadge(last), color = cueLockTheme.primary)
                    last.model?.let { Text(it) }
                    last.latencyMs?.let { Text("First token ${last.firstTokenMs ?: 0} ms · Total $it ms") }
                    last.promptTokens?.let { Text("Input tokens · $it") }
                    if (last.citations.isNotEmpty()) Text(last.citations.joinToString(" ") { "[" + citationTag(it) + "]" })
                }
                if (shown.isNotEmpty()) {
                    Text(
                        "Routing history · " + shown.takeLast(6).joinToString(" · ") { sourceBadge(it.answer) },
                        style = MaterialTheme.typography.labelMedium,
                        color = cueLockTheme.primary,
                    )
                }
                Spacer(Modifier.height(12.dp))
            }
        }

        if (scannerOpen) ModalBottomSheet(onDismissRequest = { scannerOpen = false }) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Scan book page", style = MaterialTheme.typography.titleLarge)
                PageScanner(onText = { text ->
                    scannerOpen = false
                    scope.launch {
                        val index = library.index(graph.id) as? ChapterIndex
                        val best = index?.let { matchChapter(text, it) }.orEmpty()
                        val first = best.firstOrNull()
                        if (first == null) status = "No chapter match. Set your chapter or page number manually."
                        else if (best.getOrNull(1)?.let { first.score >= 1.4 * it.score } != false) {
                            move(first.position)
                            status = "Chapter matched."
                        } else {
                            candidates = best
                            status = "Choose the matching chapter."
                        }
                    }
                }, onFailure = { scannerOpen = false; status = "The camera could not read the page." })
            }
        }
    }
}
