package com.cuelock.core

import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

private val siteSuffixRegex = Regex(
    "\\s*(?:[-|–—·]\\s*(?:youtube|netflix|prime video|amazon|project gutenberg|standard ebooks|mit opencourseware|coursera|internet archive|wikipedia|vimeo|watch online|free ebook).*)$",
    RegexOption.IGNORE_CASE,
)
private val digitsOnlyRegex = Regex("^\\d+$")
private val colonTimeRegex = Regex("^(\\d{1,2}):(\\d{1,2})(?::(\\d{1,2}))?$")
private val unitTimeRegex = Regex("^(?:(\\d+)\\s*h)?\\s*(?:(\\d+)\\s*m)?\\s*(?:(\\d+)\\s*s)?$")

fun parseTimestamp(input: String): Double? {
    val cleaned = input.trim().lowercase()
    if (cleaned.isEmpty()) return null
    if (digitsOnlyRegex.matches(cleaned)) return cleaned.toDoubleOrNull()
    colonTimeRegex.matchEntire(cleaned)?.let { match ->
        val a = match.groupValues[1].toInt()
        val b = match.groupValues[2].toInt()
        val cRaw = match.groupValues[3]
        return if (cRaw.isEmpty()) {
            if (b < 60) (a * 60 + b).toDouble() else null
        } else {
            val c = cRaw.toInt()
            if (b < 60 && c < 60) (a * 3600 + b * 60 + c).toDouble() else null
        }
    }
    unitTimeRegex.matchEntire(cleaned)?.let { match ->
        val h = match.groupValues[1]
        val m = match.groupValues[2]
        val s = match.groupValues[3]
        if (h.isNotEmpty() || m.isNotEmpty() || s.isNotEmpty()) {
            return ((h.toIntOrNull() ?: 0) * 3600 + (m.toIntOrNull() ?: 0) * 60 + (s.toIntOrNull() ?: 0)).toDouble()
        }
    }
    return null
}

fun pageToChapter(page: Int, totalPages: Int, totalChapters: Int): Int? {
    if (page < 1 || totalPages < 1 || totalChapters < 1) return null
    val clamped = min(page, totalPages)
    val mapped = ceil((clamped.toDouble() / totalPages.toDouble()) * totalChapters.toDouble()).toInt()
    return max(1, min(totalChapters, mapped))
}

fun matchMediaTitle(mediaTitle: String, catalog: List<LoreGraph>): LoreGraph? {
    val cleaned = normalized(mediaTitle.replace(siteSuffixRegex, ""))
    if (cleaned.isEmpty()) return null
    val hayTokens = contentTokens(cleaned).toSet()
    var best: LoreGraph? = null
    var bestScore = 0.0
    for (item in catalog) {
        val normTitle = normalized(item.title)
        val tokens = contentTokens(item.title).distinct()
        if (normTitle.isEmpty() || tokens.isEmpty()) continue
        val score = if (cleaned.contains(normTitle)) {
            1.0 + tokens.size * 0.1
        } else {
            val hits = tokens.count { it in hayTokens }
            val recall = hits.toDouble() / tokens.size.toDouble()
            if ((hits >= 2 && recall >= 0.5) || (tokens.size == 1 && hits == 1 && tokens.first().length >= 5)) {
                recall + hits * 0.05
            } else {
                0.0
            }
        }
        if (score > bestScore) {
            bestScore = score
            best = item
        }
    }
    return best
}

fun estimateMediaPositionSeconds(
    basePositionMs: Long,
    lastUpdateElapsedMs: Long,
    nowElapsedMs: Long,
    speed: Float,
    playing: Boolean,
): Double {
    val safeBase = max(0L, basePositionMs)
    val delta = if (playing && nowElapsedMs > lastUpdateElapsedMs && speed > 0f) {
        ((nowElapsedMs - lastUpdateElapsedMs) * speed).toLong()
    } else {
        0L
    }
    return max(0L, safeBase + delta) / 1000.0
}
