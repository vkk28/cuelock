package com.cuelock.core

import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

private val romanValues = mapOf('I' to 1, 'V' to 5, 'X' to 10, 'L' to 50, 'C' to 100)
private val romanRegex = Regex("^[IVXLC]+$")
private val episodePrefixRegex = Regex("^(?:s(\\d{1,2})\\s*e(\\d{1,3})|ep\\.?\\s*(\\d{1,3}))\\s+(.+)$", RegexOption.IGNORE_CASE)
private val percentRegex = Regex("^(\\d{1,3}(?:\\.\\d+)?)\\s*%$")
private val locationRegex = Regex("^(?:loc\\.?|location)\\s*(\\d+)\\s*(?:/|of)\\s*(\\d+)$", RegexOption.IGNORE_CASE)
private val chapterRegex = Regex("^(?:chapter|ch\\.?|c)\\s*(\\d{1,3}|[ivxlc]{1,8})$", RegexOption.IGNORE_CASE)
private val pageRatioRegex = Regex("^(?:(?:page|pg\\.?|p\\.?)\\s*)?(\\d+)\\s*(?:/|of)\\s*(\\d+)$", RegexOption.IGNORE_CASE)
private val pageOnlyRegex = Regex("^(?:page|pg\\.?|p\\.?)\\s*(\\d+)$", RegexOption.IGNORE_CASE)
private val ocrChapterRegex = Regex("\\b(?:chapter|ch\\.?)\\s+(\\d{1,3}|[ivxlc]{1,8})\\b", RegexOption.IGNORE_CASE)
private val ocrPageRatioRegex = Regex("\\b(?:page|pg\\.?|p\\.?|loc\\.?|location)\\s+(\\d{1,5})\\s*(?:of|/)\\s*(\\d{1,5})\\b", RegexOption.IGNORE_CASE)
private val ocrPercentRegex = Regex("\\b(\\d{1,2}|100)\\s*%")
private val ocrClockRegex = Regex("\\b(\\d{1,2}:\\d{2}(?::\\d{2})?)\\b")

data class SmartPositionResult(
    val position: Double,
    val label: String,
    val episodeTag: String? = null,
)

fun applySafetyMargin(position: Double, kind: String, enabled: Boolean): Double {
    val safePos = max(0.0, position)
    if (!enabled) return safePos
    return max(0.0, safePos - if (kind == "book") 1.0 else 30.0)
}

fun parseRoman(token: String): Int? {
    val upper = token.trim().uppercase()
    if (upper.isEmpty() || !romanRegex.matches(upper)) return null
    var total = 0
    var previous = 0
    for (index in upper.length - 1 downTo 0) {
        val current = romanValues[upper[index]] ?: return null
        total += if (current < previous) -current else current
        previous = current
    }
    return if (total in 1..399) total else null
}

fun parseSmartPosition(
    input: String,
    kind: String,
    duration: Double,
    defaultTotalPages: Int? = null,
): SmartPositionResult? {
    val raw = input.trim()
    val maxPos = max(0.0, duration)
    if (raw.isEmpty() || maxPos <= 0.0) return null

    var text = raw
    var episodeTag: String? = null
    episodePrefixRegex.matchEntire(text)?.let { match ->
        episodeTag = if (match.groupValues[1].isNotEmpty()) {
            "S${match.groupValues[1].toInt()}E${match.groupValues[2].toInt()}"
        } else {
            "Ep ${match.groupValues[3].toInt()}"
        }
        text = match.groupValues[4].trim()
    }

    percentRegex.matchEntire(text)?.let { match ->
        val pct = match.groupValues[1].toDoubleOrNull() ?: return null
        if (pct > 100.0) return null
        val pos = min(maxPos, ((pct / 100.0) * maxPos).roundToInt().toDouble())
        return SmartPositionResult(pos, "${match.groupValues[1]}%", episodeTag)
    }

    locationRegex.matchEntire(text)?.let { match ->
        val loc = match.groupValues[1].toIntOrNull() ?: return null
        val total = match.groupValues[2].toIntOrNull() ?: return null
        if (loc < 1 || total < 1) return null
        val clamped = min(loc, total)
        val pos = if (kind == "book") {
            (pageToChapter(clamped, total, max(1, maxPos.roundToInt())) ?: return null).toDouble()
        } else {
            min(maxPos, ((clamped.toDouble() / total.toDouble()) * maxPos).roundToInt().toDouble())
        }
        return SmartPositionResult(pos, "Loc $clamped/$total", episodeTag)
    }

    if (kind == "book") {
        val chapters = max(1, maxPos.roundToInt())
        val totalDefault = max(chapters, defaultTotalPages ?: max(100, chapters * 10))
        chapterRegex.matchEntire(text)?.let { match ->
            val tok = match.groupValues[1]
            val num = if (digitsOnlyRegex.matches(tok)) tok.toIntOrNull() else parseRoman(tok)
            if (num == null || num > chapters) return null
            return SmartPositionResult(num.toDouble(), "Ch. $num", episodeTag)
        }
        pageRatioRegex.matchEntire(text)?.let { match ->
            val page = match.groupValues[1].toIntOrNull() ?: return null
            val total = match.groupValues[2].toIntOrNull() ?: return null
            val chapter = pageToChapter(page, total, chapters) ?: return null
            return SmartPositionResult(chapter.toDouble(), "Page $page/$total → Ch. $chapter", episodeTag)
        }
        pageOnlyRegex.matchEntire(text)?.let { match ->
            val page = match.groupValues[1].toIntOrNull() ?: return null
            val chapter = pageToChapter(page, totalDefault, chapters) ?: return null
            return SmartPositionResult(chapter.toDouble(), "Page $page/$totalDefault → Ch. $chapter", episodeTag)
        }
        if (digitsOnlyRegex.matches(text)) {
            val num = text.toIntOrNull() ?: return null
            if (num <= chapters) return SmartPositionResult(num.toDouble(), "Ch. $num", episodeTag)
            val chapter = pageToChapter(num, totalDefault, chapters) ?: return null
            return SmartPositionResult(chapter.toDouble(), "Page $num/$totalDefault → Ch. $chapter", episodeTag)
        }
        return null
    }

    val seconds = parseTimestamp(text) ?: return null
    val clamped = min(maxPos, seconds)
    return SmartPositionResult(clamped, if (episodeTag != null) "$episodeTag · $text" else text, episodeTag)
}

fun extractCursorFromScreenshotText(ocrText: String, graph: LoreGraph): SmartPositionResult? {
    if (ocrText.isBlank()) return null
    if (graph.kind == "book") {
        val chapters = max(1, graph.duration.roundToInt())
        val chHit = ocrChapterRegex.findAll(ocrText).lastOrNull()
        if (chHit != null) {
            val tok = chHit.groupValues[1]
            val num = if (digitsOnlyRegex.matches(tok)) tok.toIntOrNull() else parseRoman(tok)
            if (num != null && num in 1..chapters) return SmartPositionResult(num.toDouble(), "Detected Ch. $num")
        }
        ocrPageRatioRegex.find(ocrText)?.let { match ->
            val page = match.groupValues[1].toIntOrNull()
            val total = match.groupValues[2].toIntOrNull()
            if (page != null && total != null) {
                val chapter = pageToChapter(page, total, chapters)
                if (chapter != null) return SmartPositionResult(chapter.toDouble(), "Page $page/$total → Ch. $chapter")
            }
        }
        ocrPercentRegex.find(ocrText)?.let { match ->
            val pct = match.groupValues[1].toIntOrNull()
            if (pct != null && pct in 1..100) {
                val chapter = max(1, min(chapters, ((pct / 100.0) * chapters).roundToInt()))
                return SmartPositionResult(chapter.toDouble(), "$pct% → Ch. $chapter")
            }
        }
        return null
    }
    val clockHit = ocrClockRegex.find(ocrText)
    if (clockHit != null) {
        val seconds = parseTimestamp(clockHit.groupValues[1])
        if (seconds != null && seconds <= graph.duration) {
            return SmartPositionResult(seconds, "Detected ${clockHit.groupValues[1]}")
        }
    }
    return null
}

data class LocatedMoment(
    val position: Double,
    val snippet: String,
    val estimatedPage: Int? = null,
    val totalPages: Int? = null,
)

private val locatePatterns = listOf(
    Regex("\\b(?:where\\s+(?:should|can|do)\\s+i\\s+(?:resume|continue|start|pick\\s+up|jump))\\b", RegexOption.IGNORE_CASE),
    Regex("\\b(?:where\\s+did\\s+i\\s+(?:leave\\s+off|stop))\\b", RegexOption.IGNORE_CASE),
    Regex("\\b(?:find\\s+my\\s+(?:place|spot|page|chapter|timestamp|scene))\\b", RegexOption.IGNORE_CASE),
    Regex("\\b(?:which|what)\\s+(?:page(?:\\s+number)?|chapter|timestamp|time|minute|part|scene)\\b.*\\b(?:resume|continue|start|stop(?:ped)?|left\\s+off|was\\s+(?:that|this|it)|is\\s+(?:that|this|it)|happen(?:s|ed)?|meet|met|appear)\\b", RegexOption.IGNORE_CASE),
    Regex("\\b(?:resume|pick\\s+up|continue)\\s+(?:from|at)\\b", RegexOption.IGNORE_CASE),
    Regex("\\bi\\s+(?:read|watched|listened|finished|stopped|left\\s+off)\\b.*\\b(?:till|until|up\\s+to|when|where|after)\\b", RegexOption.IGNORE_CASE),
)
private val earliestHintRegex = Regex("\\b(?:first|earliest|initial(?:ly)?|introduc(?:e|ed)|begin(?:s|ning)?)\\b", RegexOption.IGNORE_CASE)
private val totalPagesHintRegex = Regex("\\b(?:out\\s+of|of|has|total)\\s+(\\d{2,5})\\s*pages?\\b", RegexOption.IGNORE_CASE)
private val locateFillers = setOf(
    "read", "book", "watch", "watched", "movie", "show", "series", "lecture", "video",
    "till", "until", "resume", "page", "pages", "number", "chapter", "timestamp", "minute",
    "tell", "please", "find", "place", "spot", "left", "stop", "stopped", "part", "scene",
    "moment", "continue", "pick", "start", "jump", "edition", "total", "first", "happen", "happened",
)

fun isLocateIntent(question: String): Boolean {
    val cleaned = question.trim()
    if (cleaned.isEmpty()) return false
    return locatePatterns.any { it.containsMatchIn(cleaned) }
}

fun chapterToEstimatedPage(chapter: Double, totalChapters: Int, totalPages: Int): Int? {
    if (totalChapters < 1 || totalPages < 1) return null
    if (chapter <= 1.0) return 1
    val clamped = min(chapter, totalChapters.toDouble())
    val ratio = (clamped - 0.5) / totalChapters.toDouble()
    return max(1, min(totalPages, (ratio * totalPages).roundToInt()))
}

fun locateMemoryMoment(
    graph: LoreGraph,
    query: String,
    defaultTotalPages: Int? = null,
    maxResults: Int = 3,
): List<LocatedMoment> {
    val qTokens = contentTokens(query).filter { it !in locateFillers }.distinct()
    if (qTokens.isEmpty()) return emptyList()
    val qNorm = normalized(query)
    val preferEarliest = earliestHintRegex.containsMatchIn(query)
    val totalChapters = max(1, graph.duration.roundToInt())
    val hintedPages = totalPagesHintRegex.find(query)?.groupValues?.get(1)?.toIntOrNull()
    val totalPages = if (graph.kind == "book") {
        hintedPages ?: defaultTotalPages ?: max(100, totalChapters * 10)
    } else null

    val entityById = graph.entities.associateBy { it.id }
    data class Cand(val position: Double, val snippet: String, val searchable: String, val names: List<String>, val isBeat: Boolean)
    val candidates = mutableListOf<Cand>()

    for (beat in graph.beats) {
        val names = beat.presentEntityIds.flatMap { id ->
            val e = entityById[id]
            if (e == null || e.introducedAt > beat.startAt) emptyList()
            else listOf(e.name) + e.aliases.filter { it.revealedAt <= beat.startAt }.map { it.name }
        }
        val text = (listOf(beat.summary, beat.anchorQuote.orEmpty()) + names).joinToString(" ")
        candidates.add(Cand(beat.startAt, beat.summary, text, names, true))
    }
    for (entity in graph.entities) {
        for (fact in entity.facts) {
            val names = listOf(entity.name) + entity.aliases.filter { it.revealedAt <= fact.revealedAt }.map { it.name }
            candidates.add(Cand(fact.revealedAt, fact.text, "${names.joinToString(" ")} ${fact.text}", names, false))
        }
    }

    val scored = candidates.mapNotNull { cand ->
        val cTokens = contentTokens(cand.searchable).toSet()
        val hits = qTokens.count { it in cTokens }
        val entityHits = cand.names.count { name -> val n = normalized(name); n.length >= 3 && qNorm.contains(n) }
        if (hits == 0 && entityHits == 0) return@mapNotNull null
        var score = (hits.toDouble() / qTokens.size) * 2.4 + hits * 0.45 + entityHits * 1.35 + if (cand.isBeat) 0.25 else 0.0
        if (preferEarliest && graph.duration > 0.0) score += (1.0 - cand.position / graph.duration) * 0.45
        cand to score
    }.sortedWith(compareByDescending<Pair<Cand, Double>> { it.second }.thenBy { it.first.position })

    val results = mutableListOf<LocatedMoment>()
    val minGap = if (graph.kind == "book") 1.0 else 20.0
    for ((cand, _) in scored) {
        if (results.any { kotlin.math.abs(it.position - cand.position) < minGap }) continue
        val estPage = if (totalPages != null) chapterToEstimatedPage(cand.position, totalChapters, totalPages) else null
        results.add(LocatedMoment(cand.position, cand.snippet, estPage, totalPages))
        if (results.size >= maxResults) break
    }
    return results
}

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
