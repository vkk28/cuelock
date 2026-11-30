package com.cuelock.core

import java.text.Normalizer
import java.util.Locale
import org.tartarus.snowball.ext.englishStemmer

private val marks = Regex("\\p{M}+")
private val separators = Regex("[^\\p{L}\\p{N}]+")
internal val stopWords =
    "a about above after again against all am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves"
        .split(" ").toSet()
private val stemmer = ThreadLocal.withInitial { englishStemmer() }
private val english = Regex("[a-z]+")
private val anchors = Regex("\\b(?:so\\s+far|up\\s+to\\s+this\\s+point|earlier|before|scene|chapter|episode|previously)\\b", RegexOption.IGNORE_CASE)

fun normalized(value: String): String =
    Normalizer.normalize(value, Normalizer.Form.NFKD).lowercase(Locale.ROOT).replace(marks, "").replace(separators, " ").trim()

fun tokens(value: String): List<String> = normalized(value).split(' ').filter(String::isNotEmpty)

fun stem(word: String): String {
    if (!english.matches(word)) return word
    val instance = stemmer.get() ?: return word
    instance.current = word
    instance.stem()
    return instance.current
}

fun contentTokens(value: String) = tokens(value).filterNot { it in stopWords }.map(::stem)

fun containsTerm(text: String, phrase: String): Boolean =
    phrase.isNotEmpty() && (" " + text + " ").contains(" " + phrase + " ")

private fun stripTerms(value: String, terms: List<String>): String {
    var text = " " + normalized(value) + " "
    for (term in terms.map(::normalized).distinct().filter(String::isNotEmpty).sortedByDescending(String::length)) {
        text = text.replace(Regex("(?<= )" + Regex.escape(term) + "(?= )"), "")
    }
    return text
}

data class PredicateScore(val overlap: Double, val unmatched: List<String>, val activeIds: List<String>)

fun scorePredicate(query: String, slice: TemporalSlice): PredicateScore {
    val terms = slice.entities.flatMap(Entity::terms) + slice.benignRealWorldNames
    val predicates = contentTokens(stripTerms(query.replace(anchors, " "), terms))
        .filterNot { it.matches(Regex("[0-9]+")) }.distinct()
    val reference = (slice.entities.flatMap { it.facts.map(Fact::text) } + slice.beats.map(Beat::summary) +
        slice.relationships.map(Relationship::label)).map { contentTokens(stripTerms(it, terms)).toSet() }
    val vocabulary = reference.flatten().toSet()
    val score = if (predicates.isEmpty()) 0.0 else reference.maxOfOrNull { line ->
        val count = predicates.count { it in line }
        0.8 * count / predicates.size + 0.2 * count / (predicates.size + line.size - count)
    } ?: 0.0
    val text = normalized(query)
    return PredicateScore(score, predicates.filterNot { it in vocabulary },
        slice.entities.filter { entity -> entity.terms().any { containsTerm(text, normalized(it)) } }.map(Entity::id))
}

private val hidden = Regex(
    "\\b(?:secret(?:ly| identity)|quietly working for|real identity|true identity|actually work(?:s|ing)? for|double agent|undercover|true killer|real killer|behind it all|disguise[ds]? as|same person|alter ego|working in secret|work(?:ing)? under (?:a )?cover|turns? out to be|really be|betray(?:s|ed|al)?|(?:does|did|will) .{1,80} die|surviv(?:e|es|ed|al)|end(?:s|ed)? up|later|eventually|in the end|final scene|who (?:really|actually) is|really is|actually is|in reality|what happens next|plot twist|(?:the|a) reveal|future|spoilers?)\\b",
)
private val polarity = Regex("\\b(?:is|are|does|did|was|will)\\s+(.+)")
private val pastPrefix = Regex("^(?:so far|earlier|previously|before|up to this point|up through|through this point|as of this point|in (?:the |this )?(?:scene|chapter|episode))\\b")
private val openQuestion = Regex("\\b(?:who|what|why|where|when|how|which)\\b")
private val pronoun = Regex("^(?:he|she|they|it|we|you)\\b")
private val recap = Regex("\\b(?:recap|summari[sz]e|summary|catch me up|what happened|what (?:have we (?:seen|learned)|do we know so far))\\b")

data class QueryClassification(
    val speculative: Boolean, val rule: Int?, val score: PredicateScore, val isRecapIntent: Boolean,
)

fun classifyLayer0(query: String, slice: TemporalSlice, tau: Double = 0.35): QueryClassification {
    val score = scorePredicate(query, slice)
    val text = normalized(query)
    val match = polarity.find(text)
    val prefix = text.take(match?.range?.first ?: 0).trim()
    val subject = match?.groupValues?.get(1)?.takeIf {
        prefix.isEmpty() || (pastPrefix.containsMatchIn(prefix) && !openQuestion.containsMatchIn(prefix))
    }.orEmpty()
    val attribution = subject.isNotEmpty() && (slice.entities.any { entity -> entity.terms().any {
        val term = normalized(it)
        term.isNotEmpty() && (subject == term || subject.startsWith(term + " "))
    } } || (slice.presentEntityIds.isNotEmpty() && pronoun.containsMatchIn(subject)))
    val weak = attribution && (score.overlap < tau || score.unmatched.isNotEmpty())
    val pair = slice.unmergedPairs.any { item -> item.fromTerms.any { from -> item.toTerms.any { to ->
        containsTerm(text, "is " + from + " " + to) || containsTerm(text, "is " + to + " " + from)
    } } }
    val rule = when {
        hidden.containsMatchIn(text) || pair -> 1
        weak -> 2
        else -> null
    }
    return QueryClassification(rule != null, rule, score, recap.containsMatchIn(text))
}

enum class GateStatus { ALLOW, LOCKBOX_OUTPUT_HIT, UNKNOWN_PROPER_NOUN }
data class GateResult(val status: GateStatus, val flaggedTokens: List<String>)

private val capWord = Regex("[\\p{Lu}\\p{Lt}][\\p{L}\\p{M}\\d’'-]*")
private val letterOrDigit = Regex("[\\p{L}\\p{N}]")
private val breakSentences = Regex("(?<=[.!?。！？])\\s+|\\n+")
private val starters =
    "a after as at based before but by could during earlier first for from given he her here his however i if in it its just later no now on once one only our please previously she so some then the their these they this those to up we what when where while who why with yes you your"
        .split(" ").toSet()
private val connectors = setOf("de", "du", "van", "von", "of", "the", "la", "le")
private val equivalent = Regex("\\b(?:same person|disguis\\w*|posing as|impersonat\\w*|alter ego|alias|true identity|really is|actually is|secretly|in reality)\\b")

private fun properNames(sentence: String): List<String> {
    val spans = mutableListOf<String>()
    var current = ""
    var end = 0
    for (match in capWord.findAll(sentence)) {
        val start = match.range.first
        if (start > 0 && letterOrDigit.matches(sentence[start - 1].toString())) continue
        val gap = sentence.substring(end, start)
        if (current.isNotEmpty() && (gap.isNotEmpty() && gap.all(Char::isWhitespace) ||
                gap.startsWith(" ") && gap.endsWith(" ") && gap.trim() in connectors)) {
            current += gap + match.value
        } else {
            if (current.isNotEmpty()) spans += current
            current = match.value
        }
        end = match.range.last + 1
    }
    if (current.isNotEmpty()) spans += current
    return spans.map { tokens(it).dropWhile { word -> word in starters }.joinToString(" ") }.filter(String::isNotEmpty)
}

private fun directedHit(line: String, pair: PersonaPair): Boolean =
    pair.fromTerms.any { from -> containsTerm(line, from) && pair.toTerms.any { to ->
        containsTerm(line, to) && (!pair.hasPreCursorCoOccurrence || equivalent.containsMatchIn(line) ||
            listOf("is", "was").any { verb -> listOf("", "actually ", "really ", "secretly ").any { adverb ->
                containsTerm(line, "$from $verb $adverb" + to) || containsTerm(line, "$to $verb $adverb" + from)
            } })
    } }

fun verifyOutput(answer: String, slice: TemporalSlice, lockbox: List<FutureEntry>): GateResult {
    val evidence = (
        slice.entities.flatMap { it.terms() + it.facts.map(Fact::text) } +
            slice.beats.flatMap { listOfNotNull(it.summary, it.anchorQuote) } +
            slice.captions.map(Caption::text) + slice.benignRealWorldNames
        ).map(::normalized)
    val allowed = evidence.flatMap(::tokens).flatMap { listOf(it, stem(it)) }.toSet()
    val active = lockbox.filter { it.revealedAt > slice.cursor }
    val phrases = mutableListOf<String>()
    val words = mutableListOf<String>()
    val unknown = mutableListOf<String>()
    for (sentence in answer.split(breakSentences).map(String::trim).filter(String::isNotEmpty)) {
        val line = normalized(sentence)
        val sequence = tokens(line).map(::stem)
        val stems = sequence.toSet()
        if (slice.unmergedPairs.any { directedHit(line, it) }) phrases += "unmerged identity"
        for (entry in active) {
            phrases += entry.exactAliases.filter { containsTerm(line, normalized(it)) }
            phrases += entry.roleDescriptors.filter {
                val phrase = normalized(it)
                containsTerm(line, phrase) && (' ' in phrase || phrase !in allowed)
            }
            for (term in entry.stemmedKeywords) {
                val parts = tokens(term).map(::stem)
                if (parts.size > 1 && containsTerm(sequence.joinToString(" "), parts.joinToString(" "))) phrases += term
                if (parts.size == 1 && parts.first() in stems && parts.first() !in allowed) words += term
            }
        }
        for (name in properNames(sentence)) {
            val tokens = tokens(name)
            if (tokens.all { it in stopWords } || evidence.any { containsTerm(it, name) }) continue
            if (tokens.size == 1 && stem(name) in allowed) continue
            unknown += name
        }
    }
    val status = when {
        phrases.isNotEmpty() || words.isNotEmpty() -> GateStatus.LOCKBOX_OUTPUT_HIT
        unknown.isNotEmpty() -> GateStatus.UNKNOWN_PROPER_NOUN
        else -> GateStatus.ALLOW
    }
    return GateResult(status, (phrases + words + unknown).distinct())
}
