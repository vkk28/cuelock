package com.cuelock.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SmartCursorTest {
    private val sampleGraphs: List<LoreGraph> by lazy {
        val raw = checkNotNull(javaClass.classLoader?.getResourceAsStream("showcase-graphs.json"))
            .bufferedReader().use { it.readText() }
        GraphJson.decodeFromString(raw)
    }

    @Test
    fun parsesTimestampsAndPageNumbers() {
        assertEquals(90.0, parseTimestamp("1:30")!!, 0.01)
        assertEquals(4472.0, parseTimestamp("1:14:32")!!, 0.01)
        assertEquals(3725.0, parseTimestamp("1h 2m 5s")!!, 0.01)
        assertEquals(90.0, parseTimestamp("90")!!, 0.01)
        assertNull(parseTimestamp("1:75"))
        assertNull(parseTimestamp("not-a-time"))

        assertEquals(26, pageToChapter(255, 400, 40))
        assertEquals(40, pageToChapter(500, 400, 40))
        assertNull(pageToChapter(0, 400, 40))
    }

    @Test
    fun matchesNowPlayingMediaTitlesAndExtrapolatesPlaybackPosition() {
        assertEquals("tears-of-steel-cc", matchMediaTitle("Tears of Steel (4K) - YouTube", sampleGraphs)?.id)
        assertEquals("mit-ocw-lecture-cc", matchMediaTitle("Lecture 1: Peak Finding | MIT OpenCourseWare", sampleGraphs)?.id)
        assertEquals("charade-1963-uspd", matchMediaTitle("Charade (1963)", sampleGraphs)?.id)
        assertNull(matchMediaTitle("Random Cooking Stream - YouTube", sampleGraphs))

        assertEquals(125.0, estimateMediaPositionSeconds(120_000L, 10_000L, 15_000L, 1.0f, true), 0.01)
        assertEquals(120.0, estimateMediaPositionSeconds(120_000L, 10_000L, 15_000L, 1.0f, false), 0.01)
    }
}
