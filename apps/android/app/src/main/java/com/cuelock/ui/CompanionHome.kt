package com.cuelock.ui

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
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
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.cuelock.ai.Answer
import com.cuelock.ai.HybridRouter
import com.cuelock.ai.HybridSettings
import com.cuelock.audio.findAudioPosition
import com.cuelock.core.ChapterIndex
import com.cuelock.core.CursorCandidate
import com.cuelock.core.HoughIndex
import com.cuelock.core.LoreGraph
import com.cuelock.core.citationTag
import com.cuelock.core.matchChapter
import com.cuelock.core.temporalSlice
import com.cuelock.data.Library
import com.cuelock.ocr.PageScanner
import com.google.firebase.FirebaseApp
import com.google.firebase.ai.ondevice.OnDeviceModelStatus
import java.util.Locale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

private val theme = darkColorScheme(
    primary = Color(0xFFC9F36B), onPrimary = Color(0xFF182209),
    background = Color(0xFF111413), onBackground = Color(0xFFF1F4EE),
    surface = Color(0xFF191D1B), onSurface = Color(0xFFF1F4EE),
    surfaceVariant = Color(0xFF252D26), onSurfaceVariant = Color(0xFFDCE3D8), outline = Color(0xFF526052),
)

private suspend fun readNanoStatus(router: HybridRouter): OnDeviceModelStatus = try {
    router.checkStatus()
} catch (cancelled: CancellationException) {
    throw cancelled
} catch (_: Exception) {
    OnDeviceModelStatus.UNAVAILABLE
}

private fun positionLabel(position: Double, graph: LoreGraph): String {
    if (graph.kind == "book") return "Ch. " + position.toInt()
    val seconds = position.coerceAtLeast(0.0).toInt()
    return if (seconds >= 3600) String.format(Locale.ROOT, "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60)
    else String.format(Locale.ROOT, "%d:%02d", seconds / 60, seconds % 60)
}

private fun initialPosition(graph: LoreGraph): Double = when (graph.id) {
    "tears-of-steel-cc" -> 90.0
    "monte-cristo-pg" -> 26.0
    "charade-1963-uspd" -> 850.0
    "mit-ocw-lecture-cc" -> 420.0
    else -> 0.0
}.coerceAtMost(graph.duration)

private fun badge(answer: Answer) = when (answer.source) {
    "ON_DEVICE" -> "On-Device"
    "IN_CLOUD" -> "Cloud"
    "LOCAL_EVIDENCE" -> "Local evidence"
    else -> "Temporal Guard"
}

private data class Turn(val question: String, val answer: Answer, val cursor: Double)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CompanionHome(app: FirebaseApp, library: Library, cloud: Boolean) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var graphs by remember { mutableStateOf(library.samples) }
    var graphId by remember { mutableStateOf(library.samples.first().id) }
    val graph = graphs.firstOrNull { it.id == graphId } ?: library.samples.first()
    var cursor by remember(graphId) { mutableStateOf(initialPosition(graph)) }
    var settings by remember { mutableStateOf(HybridSettings()) }
    val router = remember(settings) { HybridRouter(app, settings, cloud) }
    var menu by remember { mutableStateOf(false) }
    var askOpen by remember { mutableStateOf(false) }
    var inspectorOpen by remember { mutableStateOf(false) }
    var scannerOpen by remember { mutableStateOf(false) }
    var nanoStatus by remember(router) { mutableStateOf<OnDeviceModelStatus?>(null) }
    var preparingNano by remember(router) { mutableStateOf(false) }
    var evidenceOnly by rememberSaveable { mutableStateOf(false) }
    var working by remember { mutableStateOf(false) }
    var audioBusy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }
    var candidates by remember(graphId) { mutableStateOf(emptyList<CursorCandidate>()) }
    var request by remember { mutableStateOf<Job?>(null) }
    var audioJob by remember { mutableStateOf<Job?>(null) }
    var turns by remember(graphId) { mutableStateOf(emptyList<Turn>()) }
    var question by remember { mutableStateOf("") }

    val slice = remember(graph, cursor) { temporalSlice(graph, cursor) }
    val shown = turns.filter { it.cursor <= cursor }
    val last = shown.lastOrNull { !it.answer.guarded }?.answer

    DisposableEffect(router) { onDispose { router.close() } }
    LaunchedEffect(Unit) { graphs = library.load() }
    LaunchedEffect(Unit) { settings = library.settings() }
    LaunchedEffect(router) {
        nanoStatus = readNanoStatus(router)
    }

    fun move(position: Double) {
        request?.cancel()
        working = false
        cursor = position.coerceIn(0.0, graph.duration)
        turns = turns.filter { it.cursor <= cursor }
        candidates = emptyList()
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
                    status = if (candidates.isEmpty()) "No audio match. Set your position with the slider." else "Choose the matching position."
                }
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { status = "Unable to match audio on this device." }
            finally { audioBusy = false }
        }
    }

    val microphone = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) startAudio() else status = "Microphone permission is needed to match dialogue."
    }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) scannerOpen = true else status = "Camera permission is needed to scan a page."
    }

    MaterialTheme(colorScheme = theme) {
        Surface(modifier = Modifier.fillMaxSize(), color = theme.background, contentColor = theme.onBackground) {
        Column(
            modifier = Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing)
                .verticalScroll(rememberScrollState()).padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("CueLock.", style = MaterialTheme.typography.headlineMedium, color = theme.primary)
                OutlinedButton(onClick = { inspectorOpen = true }) { Text("Inspector") }
            }
            Text("Story companion", style = MaterialTheme.typography.headlineSmall)
            Card(colors = CardDefaults.cardColors(containerColor = theme.surfaceVariant)) {
                Column(Modifier.fillMaxWidth().padding(15.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(graph.title, style = MaterialTheme.typography.titleLarge)
                    OutlinedButton(onClick = { menu = true }) { Text("Choose media") }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        for (item in graphs) DropdownMenuItem(text = { Text(item.title) }, onClick = {
                            menu = false
                            request?.cancel()
                            audioJob?.cancel()
                            status = ""
                            graphId = item.id
                        })
                    }
                }
            }
            Card {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    val label = if (graph.kind == "book") "Reading position" else "Playback position"
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(label, style = MaterialTheme.typography.titleMedium)
                        Text(positionLabel(cursor, graph), color = theme.primary)
                    }
                    Slider(cursor.toFloat(), { move(if (graph.kind == "book") kotlin.math.round(it).toDouble() else it.toDouble()) },
                        valueRange = 0f..graph.duration.coerceAtLeast(1.0).toFloat(),
                        modifier = Modifier.semantics { contentDescription = label })
                    if (graph.kind == "book") {
                        Button(onClick = {
                            if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) scannerOpen = true
                            else camera.launch(Manifest.permission.CAMERA)
                        }) { Text("Scan book page") }
                    } else Button(enabled = !audioBusy, onClick = {
                        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) startAudio()
                        else microphone.launch(Manifest.permission.RECORD_AUDIO)
                    }) { Text(if (audioBusy) "Listening…" else "Match TV audio") }
                    if (status.isNotBlank()) Text(status, style = MaterialTheme.typography.bodyMedium)
                    for (candidate in candidates) OutlinedButton(onClick = { move(candidate.position); status = "Position set." }) {
                        Text(positionLabel(candidate.position, graph))
                    }
                }
            }
            Text("Revealed so far", style = MaterialTheme.typography.titleLarge)
            if (slice.entities.isEmpty()) Text("Move your position forward to reveal the first details.")
            for (entity in slice.entities.sortedByDescending { it.id in slice.presentEntityIds }.take(8)) Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(13.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(entity.name, style = MaterialTheme.typography.titleMedium)
                    Text(entity.facts.lastOrNull()?.text ?: "Introduced at this point.", style = MaterialTheme.typography.bodyMedium)
                    if (entity.aliases.isNotEmpty()) Text(entity.aliases.joinToString(" · ") { it.name }, color = theme.primary)
                    else if (graph.kind != "lecture") Text("Future aliases [LOCKED]", style = MaterialTheme.typography.labelSmall)
                }
            }
            Button(onClick = { askOpen = true }, modifier = Modifier.fillMaxWidth()) { Text("Ask CueLock") }
            if (!cloud) Text("Local library", style = MaterialTheme.typography.labelMedium)
        }
        }

        if (askOpen) ModalBottomSheet(onDismissRequest = { askOpen = false }) {
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(17.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Ask CueLock", style = MaterialTheme.typography.titleLarge)
                Text("Through " + positionLabel(cursor, graph), color = theme.primary)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Offline evidence only")
                    Switch(checked = evidenceOnly, enabled = !working, onCheckedChange = { evidenceOnly = it },
                        modifier = Modifier.semantics { contentDescription = "Offline evidence only" })
                }
                for (turn in shown.takeLast(4)) Card {
                    Column(Modifier.fillMaxWidth().padding(10.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Text(turn.question, style = MaterialTheme.typography.titleSmall)
                        Text(turn.answer.text)
                        Text(badge(turn.answer) + if (turn.answer.citations.isNotEmpty() && !turn.answer.guarded) {
                            " · " + turn.answer.citations.joinToString(" ") { "[" + citationTag(it) + "]" }
                        } else "", color = theme.primary, style = MaterialTheme.typography.labelMedium)
                    }
                }
                if (working) Text("Checking revealed context…")
                OutlinedTextField(question, { if (it.length <= 960) question = it }, label = { Text("Ask a question") },
                    modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { ask(question) }, enabled = question.isNotBlank() && !working) { Text("Send") }
                    OutlinedButton(onClick = { ask("Recap what happened so far") }, enabled = !working) { Text("Recap") }
                }
            }
        }

        if (inspectorOpen) ModalBottomSheet(onDismissRequest = { inspectorOpen = false }) {
            Column(Modifier.padding(17.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Hybrid Inspector", style = MaterialTheme.typography.titleLarge)
                val nanoLabel = when {
                    preparingNano -> "Preparing…"
                    nanoStatus == null -> "Checking availability…"
                    nanoStatus == OnDeviceModelStatus.AVAILABLE -> "Available"
                    nanoStatus == OnDeviceModelStatus.DOWNLOADABLE -> "Download available"
                    nanoStatus == OnDeviceModelStatus.DOWNLOADING -> "Downloading…"
                    else -> "Unavailable"
                }
                Text("Gemini Nano · " + nanoLabel)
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
                    Text(badge(last))
                    last.model?.let { Text(it) }
                    last.latencyMs?.let { Text("First token " + (last.firstTokenMs ?: 0) + " ms · Total " + it + " ms") }
                    last.promptTokens?.let { Text("Input tokens · " + it) }
                    if (last.citations.isNotEmpty()) Text(last.citations.joinToString(" ") { "[" + citationTag(it) + "]" })
                }
                if (shown.isNotEmpty()) {
                    Text("Routing history · " + shown.takeLast(6).joinToString(" · ") { badge(it.answer) },
                        style = MaterialTheme.typography.labelMedium, color = theme.primary)
                }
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
                        if (first == null) status = "No chapter match. Set your chapter with the slider."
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
