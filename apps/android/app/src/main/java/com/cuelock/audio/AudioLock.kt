package com.cuelock.audio

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer as PlatformRecognizer
import com.cuelock.core.CursorCandidate
import com.cuelock.core.HoughIndex
import com.cuelock.core.TimedWord
import com.cuelock.core.Vote
import com.cuelock.core.matchBm25
import com.cuelock.core.voteHough
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.common.audio.AudioSource
import com.google.mlkit.genai.speechrecognition.SpeechRecognition
import com.google.mlkit.genai.speechrecognition.SpeechRecognizerOptions
import com.google.mlkit.genai.speechrecognition.SpeechRecognizerResponse
import com.google.mlkit.genai.speechrecognition.speechRecognizerOptions
import com.google.mlkit.genai.speechrecognition.speechRecognizerRequest
import java.util.Locale
import kotlin.coroutines.resume
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

data class AudioResult(val auto: Boolean, val candidates: List<CursorCandidate>)

suspend fun findAudioPosition(context: Context, index: HoughIndex, lastCursor: Double?): AudioResult {
    var vote = Vote("none", 0.0, emptyList())
    var transcript = ""
    try {
        SpeechRecognition.getClient(speechRecognizerOptions {
            locale = Locale.US
            preferredMode = SpeechRecognizerOptions.Mode.MODE_ADVANCED
        }).use { recognizer ->
            if (recognizer.checkStatus() == FeatureStatus.AVAILABLE) {
                val words = mutableListOf<TimedWord>()
                withTimeoutOrNull(9_000) {
                    val request = speechRecognizerRequest {
                        // fromMic uses AudioSource.Mode.STREAMING and supplies real word timestamps.
                        audioSource = AudioSource.fromMic()
                        recognitionOptions { enableWordTiming = true }
                    }
                    recognizer.startRecognition(request).firstOrNull { update ->
                        when (update) {
                            is SpeechRecognizerResponse.FinalTextResponse -> {
                                transcript = (transcript + " " + update.text).takeLast(1800)
                                words += update.wordTimings.map { TimedWord(it.text, it.timestampMs.toDouble()) }
                                vote = voteHough(words.takeLast(64), index, lastCursor)
                                vote.confidence == "lock"
                            }
                            is SpeechRecognizerResponse.ErrorResponse -> true
                            is SpeechRecognizerResponse.CompletedResponse -> true
                            else -> false
                        }
                    }
                }
            }
        }
    } catch (error: CancellationException) { throw error }
    catch (_: Exception) { /* Continue with the platform recognition service. */ }
    if (vote.candidates.isNotEmpty()) return AudioResult(vote.confidence == "lock", vote.candidates)
    if (transcript.isBlank()) transcript = withTimeoutOrNull(8_000) { platformTranscript(context) }.orEmpty()
    val matches = matchBm25(transcript, index.fallbackWindows, lastCursor)
        .ifEmpty { matchBm25(transcript, index.fallbackWindows) }
    return AudioResult(false, matches)
}

private suspend fun platformTranscript(context: Context): String? = withContext(Dispatchers.Main.immediate) {
    suspendCancellableCoroutine { continuation ->
        val recognizer = try {
            when {
                Build.VERSION.SDK_INT >= 31 && PlatformRecognizer.isOnDeviceRecognitionAvailable(context) ->
                    PlatformRecognizer.createOnDeviceSpeechRecognizer(context)
                Build.VERSION.SDK_INT < 31 && PlatformRecognizer.isRecognitionAvailable(context) ->
                    PlatformRecognizer.createSpeechRecognizer(context)
                else -> null
            }
        } catch (_: Exception) { null }
        if (recognizer == null) { continuation.resume(null); return@suspendCancellableCoroutine }
        val handler = android.os.Handler(android.os.Looper.getMainLooper())
        fun finish(text: String?) {
            if (continuation.isActive) {
                recognizer.destroy()
                continuation.resume(text)
            }
        }
        recognizer.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onError(error: Int) = finish(null)
            override fun onResults(results: Bundle?) =
                finish(results?.getStringArrayList(PlatformRecognizer.RESULTS_RECOGNITION)?.firstOrNull())
            override fun onPartialResults(partialResults: Bundle?) {}
            override fun onEvent(eventType: Int, params: Bundle?) {}
        })
        continuation.invokeOnCancellation { handler.post { recognizer.cancel(); recognizer.destroy() } }
        try {
            recognizer.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US")
                putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            })
        } catch (_: Exception) { finish(null) }
    }
}
