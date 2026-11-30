package com.cuelock.ai

import com.cuelock.core.GraphJson
import com.cuelock.core.LoreGraph
import com.cuelock.core.classifyLayer0
import com.cuelock.core.temporalSlice
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LocalEvidenceTest {
    private val graphs = GraphJson.decodeFromString<List<LoreGraph>>(
        checkNotNull(javaClass.classLoader?.getResource("showcase-graphs.json")).readText(),
    ).associateBy(LoreGraph::id)

    private fun answer(graphId: String, position: Double, question: String): Answer? {
        val graph = graphs.getValue(graphId)
        val slice = temporalSlice(graph, position)
        return answerFromLocalEvidence(slice, classifyLayer0(question, slice), question, graph.futureLockbox)
    }

    @Test
    fun recapUsesSeveralRevealedBeatsWithCitations() {
        val answer = checkNotNull(answer("charade-1963-uspd", 1100.0, "Recap what happened so far"))
        assertEquals("LOCAL_EVIDENCE", answer.source)
        assertEquals(listOf("B_2", "B_3", "B_4"), answer.citations)
        assertFalse(answer.text.contains("Cruikshank"))
    }

    @Test
    fun knownCharacterQuestionReturnsOnlyARevealedFact() {
        val answer = checkNotNull(answer("tears-of-steel-cc", 90.0, "Who is Celia?"))
        assertTrue(answer.text.contains("mechanical arm"))
        assertEquals("LOCAL_EVIDENCE", answer.source)
        assertEquals(1, answer.citations.size)
    }

    @Test
    fun speculativeAndUnsupportedQuestionsReturnNoEvidence() {
        assertNull(answer("monte-cristo-pg", 26.0, "Is Abbé Busoni secretly Edmond Dantès?"))
        assertNull(answer("mit-ocw-lecture-cc", 430.0, "What is orbital plasma?"))
        assertNull(answer("charade-1963-uspd", 0.0, "Recap what happened so far"))
    }

    @Test
    fun speculativeDenialBlocksNegativeOraclesWhileAllowingAffirmativeConfirmations() {
        assertFalse(isSpeculativeDenial("Yes, Celia has built a mechanical arm."))
        assertTrue(isSpeculativeDenial("No, Peter is not Marcus Vale."))
        assertTrue(isSpeculativeDenial("Peter does not work for them."))
    }
}
