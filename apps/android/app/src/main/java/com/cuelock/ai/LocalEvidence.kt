package com.cuelock.ai

import com.cuelock.core.FutureEntry
import com.cuelock.core.GateStatus
import com.cuelock.core.QueryClassification
import com.cuelock.core.TemporalSlice
import com.cuelock.core.contentTokens
import com.cuelock.core.verifyOutput

internal fun answerFromLocalEvidence(
    slice: TemporalSlice,
    score: QueryClassification,
    question: String,
    lockbox: List<FutureEntry>,
): Answer? {
    if (score.speculative) return null

    fun isSafe(text: String) = verifyOutput(text, slice, lockbox).status == GateStatus.ALLOW

    val evidence = if (score.isRecapIntent) {
        slice.beats.takeLast(3).map { it.summary to it.beatId }.filter { isSafe(it.first) }
    } else {
        val terms = contentTokens(question).toSet()
        val facts = slice.entities.filter { it.id in score.score.activeIds }.flatMap { it.facts }
        val best = facts.filter { isSafe(it.text) }.map { fact ->
            fact to contentTokens(fact.text).toSet().intersect(terms).size
        }.maxByOrNull { it.second }
        val namesPerson = question.startsWith("who is ", ignoreCase = true)
        if (best != null && (best.second > 1 || namesPerson)) listOf(best.first.text to best.first.id)
        else emptyList()
    }
    if (evidence.isEmpty()) return null
    val combined = evidence.joinToString("\n") { it.first }
    val excerpts = if (isSafe(combined)) evidence else evidence.takeLast(1)
    return Answer(excerpts.joinToString("\n") { it.first }, source = "LOCAL_EVIDENCE", citations = excerpts.map { it.second })
}
