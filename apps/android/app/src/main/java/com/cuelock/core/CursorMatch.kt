package com.cuelock.core

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.pow

sealed interface CursorIndex

@Serializable
data class HoughIndex(
    val kind: String = "HOUGH_PHONETIC_POSTINGS",
    val postings: Map<String, List<Double>>,
    val idf: Map<String, Double>,
    val fallbackWindows: List<Caption>,
) : CursorIndex

@Serializable
data class WeightedTerm(val word: String, val weight: Double)

@Serializable
data class Fingerprint(val position: Double, val terms: List<WeightedTerm>)

@Serializable
data class ChapterIndex(
    val kind: String = "CHAPTER_IDF_FINGERPRINTS",
    val chapters: List<Fingerprint>,
) : CursorIndex

fun decodeIndex(value: JsonElement): CursorIndex? = when (value.jsonObject["kind"]?.jsonPrimitive?.content) {
    "HOUGH_PHONETIC_POSTINGS" -> GraphJson.decodeFromJsonElement(HoughIndex.serializer(), value)
    "CHAPTER_IDF_FINGERPRINTS" -> GraphJson.decodeFromJsonElement(ChapterIndex.serializer(), value)
    else -> null
}

@Serializable
data class TimedWord(val word: String, val micMs: Double)

data class CursorCandidate(val position: Double, val score: Double, val distinctRareTokens: Int = 0)
data class Vote(val confidence: String, val ratio: Double, val candidates: List<CursorCandidate>)

fun consonantSkeleton(text: String): String {
    val raw = normalized(text)
    val word = raw.replace(Regex("[^a-z]"), "")
    if (word.isEmpty()) return raw
    return word.replace(Regex("^(?:kn|gn|pn)"), "n").replace(Regex("^wr"), "r").replace("ph", "f")
        .replace(Regex("(?:tch|ch|sh)"), "x").replace(Regex("(?:dge|dg|j)"), "g")
        .replace(Regex("c(?=[eiy])"), "s").replace(Regex("(?:ck|qu|q|c)"), "k")
        .replace(Regex("[aeiouyhw]"), "").replace(Regex("(.)\\1+"), "$1").ifEmpty { word }
}

fun voteHough(words: List<TimedWord>, index: HoughIndex, lastCursor: Double? = null): Vote {
    val bins = mutableMapOf<Double, MutableMap<String, Double>>()
    val latest = words.fold(0.0) { latest, word -> if (word.micMs.isFinite()) maxOf(latest, word.micMs / 1000) else latest }
    for ((word, micMs) in words) {
        if (!micMs.isFinite() || micMs < 0) continue
        val key = consonantSkeleton(word)
        val weight = index.idf[key] ?: 0.0
        for (position in index.postings[key].orEmpty()) {
            val bin = floor((position - micMs / 1000) / 2 + 0.5) * 2
            bins.getOrPut(bin) { mutableMapOf() }[key] = weight
        }
    }
    val ranked = bins.map { (bin, votes) ->
        val position = (bin + latest).coerceAtLeast(0.0)
        val prior = if (lastCursor == null) 1.0 else 0.55 + 0.45 * exp(-((position - lastCursor) / 90).pow(2) / 2)
        CursorCandidate(position, votes.values.sum() * prior, votes.values.count { it >= 1 })
    }.filter { it.score > 0 }.sortedWith(compareByDescending<CursorCandidate> { it.score }.thenBy { it.position })
    val best = ranked.firstOrNull() ?: return Vote("none", 0.0, emptyList())
    val runner = ranked.firstOrNull { abs(it.position - best.position) > 2 }
    val ratio = best.score / (runner?.score ?: Math.ulp(1.0))
    val confidence = when {
        ratio >= 1.6 && best.distinctRareTokens >= 3 -> "lock"
        ratio >= 1.15 -> "candidate"
        else -> "none"
    }
    return Vote(confidence, ratio, if (confidence == "none") emptyList() else ranked.take(3))
}

fun matchBm25(query: String, windows: List<Caption>, around: Double? = null, radius: Double = 300.0): List<CursorCandidate> {
    val docs = windows.filter { around == null || abs(it.position - around) <= radius }.map { it.position to contentTokens(it.text) }
    val avg = (docs.sumOf { it.second.size }.toDouble() / docs.size.coerceAtLeast(1)).takeIf { it > 0 } ?: 1.0
    val weights = contentTokens(query).distinct().associateWith { term ->
        val frequency = docs.count { term in it.second }
        ln(1 + (docs.size - frequency + 0.5) / (frequency + 0.5))
    }
    return docs.map { (position, words) ->
        val score = weights.entries.sumOf { (term, weight) ->
            val count = words.count { it == term }
            weight * (count * 2.2) / (count + 1.2 * (0.25 + 0.75 * words.size / avg))
        }
        CursorCandidate(position, score)
    }.filter { it.score > 0 }.sortedWith(compareByDescending<CursorCandidate> { it.score }.thenBy { it.position }).take(3)
}

fun matchChapter(text: String, index: ChapterIndex): List<CursorCandidate> {
    val words = contentTokens(text).toSet()
    return index.chapters.map { item -> CursorCandidate(item.position, item.terms.filter { it.word in words }.sumOf(WeightedTerm::weight)) }
        .filter { it.score > 0 }.sortedWith(compareByDescending<CursorCandidate> { it.score }.thenBy { it.position }).take(3)
}
