package com.cuelock.core

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

val GraphJson = Json { ignoreUnknownKeys = false }

@Serializable
data class Alias(val name: String, val revealedAt: Double)

@Serializable
data class Fact(val id: String, val text: String, val revealedAt: Double)

@Serializable
data class Entity(
    val id: String,
    val name: String,
    val kind: String,
    val introducedAt: Double,
    val aliases: List<Alias>,
    val facts: List<Fact>,
) {
    fun terms(): List<String> = listOf(name) + aliases.map(Alias::name)
}

@Serializable
data class Merge(val fromId: String, val toId: String, val revealedAt: Double)

@Serializable
data class Relationship(val fromId: String, val toId: String, val label: String, val revealedAt: Double)

@Serializable
data class Beat(
    val beatId: String,
    val startAt: Double,
    val summary: String,
    val presentEntityIds: List<String>,
    val anchorQuote: String? = null,
    val salience: Double = 0.5,
)

@Serializable
data class FutureEntry(
    val revealedAt: Double,
    val linkedEntityIds: List<String>,
    val exactAliases: List<String>,
    val roleDescriptors: List<String>,
    val stemmedKeywords: List<String>,
)

@Serializable
data class LoreGraph(
    val schemaVersion: String,
    val id: String,
    val title: String,
    val kind: String,
    val duration: Double,
    val entities: List<Entity>,
    val identityMerges: List<Merge>,
    val relationships: List<Relationship>,
    val beats: List<Beat>,
    val futureLockbox: List<FutureEntry>,
    val benignRealWorldNames: List<String> = emptyList(),
)

@Serializable
data class Caption(val position: Double, val text: String)

data class PersonaPair(
    val fromTerms: List<String>,
    val toTerms: List<String>,
    val hasPreCursorCoOccurrence: Boolean,
)

data class TemporalSlice(
    val cursor: Double,
    val entities: List<Entity>,
    val beats: List<Beat>,
    val relationships: List<Relationship>,
    val captions: List<Caption>,
    val mergedPairs: List<Merge>,
    val unmergedPairs: List<PersonaPair>,
    val presentEntityIds: List<String>,
    val benignRealWorldNames: List<String>,
)

fun temporalSlice(
    graph: LoreGraph,
    position: Double,
    offset: Double = 0.0,
    captions: List<Caption> = emptyList(),
): TemporalSlice {
    val cursor = (position + offset).coerceAtLeast(0.0)
    val visible = graph.entities.filter { it.introducedAt <= cursor }.map { entity ->
        entity.copy(
            aliases = entity.aliases.filter { it.revealedAt <= cursor },
            facts = entity.facts.filter { it.revealedAt <= cursor },
        )
    }
    val byId = visible.associateBy(Entity::id)
    val merges = graph.identityMerges.filter { it.revealedAt <= cursor && it.fromId in byId && it.toId in byId }
    val targets = merges.associate { it.fromId to it.toId }

    fun resolve(id: String): String {
        var current = id
        val seen = mutableSetOf<String>()
        while (current in targets && seen.add(current)) current = targets.getValue(current)
        return current
    }

    val groups = visible.filterNot { it.id in targets }.associateBy(Entity::id).toMutableMap()
    for (entity in visible) {
        val target = groups[resolve(entity.id)] ?: continue
        if (target.id == entity.id) continue
        val aliases = (target.aliases + Alias(entity.name, cursor) + entity.aliases)
            .associateBy { normalized(it.name) }.values.filterNot { normalized(it.name) == normalized(target.name) }
        val facts = (target.facts + entity.facts).associateBy(Fact::id).values.toList()
        groups[target.id] = target.copy(aliases = aliases, facts = facts)
    }
    val relationships = graph.relationships.filter { it.revealedAt <= cursor && it.fromId in byId && it.toId in byId }
        .map { it.copy(fromId = resolve(it.fromId), toId = resolve(it.toId)) }
        .filterNot { it.fromId == it.toId }
        .associateBy { Triple(it.fromId, it.toId, normalized(it.label)) }.values.toList()
    val beats = graph.beats.filter { it.startAt <= cursor }.sortedBy(Beat::startAt)
        .map { beat -> beat.copy(presentEntityIds = beat.presentEntityIds.filter { it in byId }.map(::resolve).distinct()) }
    val trusted = captions.filter { it.position in (cursor - 60)..cursor }
    val evidence = (
        visible.flatMap { it.facts.map(Fact::text) } +
            beats.map { listOfNotNull(it.summary, it.anchorQuote).joinToString(" ") } +
            trusted.map(Caption::text)
        ).map(::normalized)
    val pairs = graph.identityMerges.filter { it.revealedAt > cursor }.mapNotNull { merge ->
        val from = byId[merge.fromId]?.terms()?.map(::normalized) ?: return@mapNotNull null
        val to = byId[merge.toId]?.terms()?.map(::normalized) ?: return@mapNotNull null
        PersonaPair(from, to, evidence.any { line ->
            from.any { containsTerm(line, it) } && to.any { containsTerm(line, it) }
        })
    }
    return TemporalSlice(cursor, groups.values.toList(), beats, relationships, trusted, merges, pairs,
        beats.lastOrNull()?.presentEntityIds.orEmpty(), graph.benignRealWorldNames)
}
