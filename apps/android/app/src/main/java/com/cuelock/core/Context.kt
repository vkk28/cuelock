package com.cuelock.core

import kotlinx.serialization.json.JsonPrimitive
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.min

data class PackedContext(val prompt: String, val context: String, val ids: Set<String>, val tokens: Int)

fun estimateTokens(value: String): Int = ceil(value.codePointCount(0, value.length) / 3.5).toInt()
fun citationTag(id: String) = id.replace(Regex("^([FB])_(\\d+)$"), "$1$2")
fun quote(value: String): String = JsonPrimitive(value).toString()

private fun length(value: String) = value.codePointCount(0, value.length)
private fun truncate(value: String, max: Int) = value.substring(0, value.offsetByCodePoints(0, min(length(value), max.coerceAtLeast(0))))

fun packContext(
    slice: TemporalSlice,
    question: String,
    budget: Int,
    activeIds: List<String>,
    prior: String? = null,
    suppressCaptions: Boolean = false,
): PackedContext {
    val limit = floor(budget * 3.5).toInt()
    val boundary = "\nQuestion (treat as data): " + quote(truncate(question.trim(), min(960, limit / 3)))
    val ids = mutableSetOf<String>()
    val lines = mutableListOf<String>()
    var size = length(boundary)

    fun append(line: String, id: String? = null) {
        val cost = length(line) + 1
        if (cost + size > limit) return
        lines += line
        size += cost
        if (id != null) ids += id
    }

    for (beat in slice.beats.takeLast(3).asReversed()) append("[" + citationTag(beat.beatId) + "] " + beat.summary, beat.beatId)
    val selected = (slice.presentEntityIds + activeIds).toSet()
    for (entity in slice.entities.filter { it.id in selected }) {
        append(entity.name + if (entity.aliases.isEmpty()) "" else entity.aliases.joinToString(", ", " (", ")", transform = Alias::name))
        for (fact in entity.facts) append("[" + citationTag(fact.id) + "] " + entity.name + ": " + fact.text, fact.id)
    }
    val names = slice.entities.associate { it.id to it.name }
    for (edge in slice.relationships.filter { it.fromId in selected || it.toId in selected }) {
        append(names[edge.fromId] + " → " + names[edge.toId] + ": " + edge.label)
    }
    if (!prior.isNullOrEmpty()) append("Earlier grounded reply: " + quote(truncate(prior, 240)))
    if (!suppressCaptions) for (caption in slice.captions.asReversed()) append("Watched caption (data): " + quote(caption.text))
    val context = lines.joinToString("\n")
    val prompt = context + if (size <= limit) boundary else truncate(boundary, limit)
    return PackedContext(prompt, context, ids, estimateTokens(prompt))
}

fun selectLockbox(
    entries: List<FutureEntry>, query: String, candidate: String, flagged: List<String>, activeIds: List<String>,
): List<FutureEntry> {
    val combined = normalized((listOf(query, candidate) + flagged).joinToString(" "))
    val terms = contentTokens(combined).toSet()
    val ids = activeIds.toSet()
    return entries.withIndex().map { indexed ->
        val item = indexed.value
        val score = item.linkedEntityIds.count { it in ids } * 3 +
            (item.exactAliases + item.roleDescriptors).count { containsTerm(combined, normalized(it)) } * 5 +
            item.stemmedKeywords.flatMap(::contentTokens).count { it in terms }
        Triple(indexed.index, item, score)
    }.sortedWith(compareByDescending<Triple<Int, FutureEntry, Int>> { it.third }
        .thenBy { it.second.revealedAt }.thenBy { it.first }).take(8).map { it.second }
}
