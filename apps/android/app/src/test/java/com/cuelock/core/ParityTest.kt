package com.cuelock.core

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.double
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test

class ParityTest {
    private fun resource(name: String): String = checkNotNull(javaClass.classLoader?.getResource(name)).readText()
    private val vectors = GraphJson.parseToJsonElement(resource("golden-vectors.json")).jsonObject
    private val graphs = GraphJson.decodeFromString<List<LoreGraph>>(resource("showcase-graphs.json")).associateBy(LoreGraph::id)

    private fun JsonObject.text(key: String) = getValue(key).jsonPrimitive.content
    private fun JsonObject.number(key: String) = getValue(key).jsonPrimitive.double
    private fun JsonObject.strings(key: String) = getValue(key).jsonArray.map { it.jsonPrimitive.content }
    private fun cases(key: String) = vectors.getValue(key).jsonArray.map { it.jsonObject }
    private fun JsonObject.graph() = graphs.getValue(text("graph"))
    private fun JsonObject.firstPosition() = get("position")?.takeUnless { it == JsonNull }?.jsonPrimitive?.double

    @Test
    fun layerZero() {
        for (item in cases("layer0")) {
            val result = classifyLayer0(item.text("query"), temporalSlice(item.graph(), item.number("position")))
            assertEquals(item.text("query"), item.text("speculative").toBooleanStrict(), result.speculative)
            assertEquals(item.getValue("rule").takeUnless { it == JsonNull }?.jsonPrimitive?.int, result.rule)
            assertEquals(item.strings("unmatched"), result.score.unmatched)
        }
    }

    @Test
    fun gates() {
        for (item in cases("gates")) {
            val graph = item.graph()
            val result = verifyOutput(item.text("answer"), temporalSlice(graph, item.number("position")), graph.futureLockbox)
            assertEquals(item.text("answer"), item.text("status"), result.status.name)
        }
    }

    @Test
    fun temporalSlicing() {
        for (item in cases("slicer")) {
            val result = temporalSlice(item.graph(), item.number("position"), item.number("offset"))
            assertEquals(item.strings("entityIds"), result.entities.map(Entity::id))
            assertEquals(item.strings("beatIds"), result.beats.map(Beat::beatId))
            assertEquals(item.number("mergedPairs").toInt(), result.mergedPairs.size)
            val overlap = item.getValue("coOccurrence").takeUnless { it == JsonNull }?.jsonPrimitive?.content
            assertEquals(overlap, result.unmergedPairs.firstOrNull()?.hasPreCursorCoOccurrence?.toString())
        }
    }

    @Test
    fun audioMatching() {
        for (item in cases("hough")) {
            val index = decodeIndex(item.getValue("index")) as HoughIndex
            val words = GraphJson.decodeFromString<List<TimedWord>>(item.getValue("words").toString())
            val result = voteHough(words, index)
            assertEquals(item.text("description"), item.text("confidence"), result.confidence)
            assertEquals(item.firstPosition(), result.candidates.firstOrNull()?.position)
        }
        for (item in cases("bm25")) {
            val windows = GraphJson.decodeFromString<List<Caption>>((item.getValue("windows") as JsonArray).toString())
            assertEquals(item.firstPosition(), matchBm25(item.text("query"), windows).firstOrNull()?.position)
        }
    }

    @Test
    fun chapterMatching() {
        for (item in cases("ocr")) {
            val index = decodeIndex(item.getValue("index")) as ChapterIndex
            assertEquals(item.firstPosition(), matchChapter(item.text("text"), index).firstOrNull()?.position)
        }
    }
}
