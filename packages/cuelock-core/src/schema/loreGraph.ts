import { z } from "zod";

export const MAX_GRAPH_BYTES = 65_536;
export const MAX_INDEX_BYTES = 900_000;
export const Cursor = z.number().finite().min(0).max(1_000_000);
const Id = z.string().min(1).max(100).regex(/^[\w-]+$/);
const text = (max: number) => z.string().trim().min(1).max(max);
const terms = z.array(text(180)).max(80);
export const AliasSchema = z.strictObject({ name: text(180), revealedAt: Cursor });
export const FactSchema = z.strictObject({
  id: Id.regex(/^F_/), text: text(1600), revealedAt: Cursor,
});
export const EntitySchema = z.strictObject({
  id: Id, name: text(180), kind: z.enum(["character", "concept", "place", "organization"]),
  introducedAt: Cursor, aliases: z.array(AliasSchema).max(80), facts: z.array(FactSchema).max(240),
});
export const IdentityMergeSchema = z.strictObject({ fromId: Id, toId: Id, revealedAt: Cursor });
export const RelationshipSchema = z.strictObject({
  fromId: Id, toId: Id, label: text(240), revealedAt: Cursor,
});
export const BeatSchema = z.strictObject({
  beatId: Id.regex(/^B_/), startAt: Cursor, summary: text(1600),
  presentEntityIds: z.array(Id).max(120), anchorQuote: text(500).optional(),
  salience: z.number().min(0).max(1).default(0.5),
});
export const FutureLockboxEntrySchema = z.strictObject({
  revealedAt: Cursor, linkedEntityIds: z.array(Id).max(120),
  exactAliases: terms, roleDescriptors: terms, stemmedKeywords: terms,
});
export const LoreGraphSchema = z.strictObject({
  schemaVersion: z.literal("2.5.0"),
  id: Id, title: text(220), kind: z.enum(["video", "book", "lecture"]), duration: Cursor,
  entities: z.array(EntitySchema).max(120), identityMerges: z.array(IdentityMergeSchema).max(120),
  relationships: z.array(RelationshipSchema).max(400), beats: z.array(BeatSchema).max(600),
  futureLockbox: z.array(FutureLockboxEntrySchema).max(400),
  benignRealWorldNames: terms.default([]),
}).superRefine((graph, ctx) => {
  const entities = new Map(graph.entities.map((entity) => [entity.id, entity]));
  const citations = [...graph.entities.flatMap((entity) => entity.facts.map((fact) => fact.id)), ...graph.beats.map((beat) => beat.beatId)];
  if (entities.size !== graph.entities.length || new Set(citations).size !== citations.length) {
    ctx.addIssue({ code: "custom", message: "Entity and citation IDs must be unique" });
  }
  const mergeTargets = new Map(graph.identityMerges.map((merge) => [merge.fromId, merge.toId]));
  if (mergeTargets.size !== graph.identityMerges.length) {
    ctx.addIssue({ code: "custom", path: ["identityMerges"], message: "A persona can only be merged once" });
  }
  let hasInvalidMerge = false;
  for (const { fromId, toId, revealedAt } of graph.identityMerges) {
    const from = entities.get(fromId);
    const to = entities.get(toId);
    const visited = new Set([fromId]);
    let target: string | undefined = toId;
    while (target !== undefined && !visited.has(target)) {
      visited.add(target);
      target = mergeTargets.get(target);
    }
    if (!from || !to || Math.max(from.introducedAt, to.introducedAt) > revealedAt || target !== undefined) {
      hasInvalidMerge = true;
    }
  }
  if (hasInvalidMerge) ctx.addIssue({ code: "custom", path: ["identityMerges"], message: "Merge endpoints must be present and acyclic" });
  const refs = [
    ...graph.relationships.flatMap((edge) => [edge.fromId, edge.toId]),
    ...graph.beats.flatMap((beat) => beat.presentEntityIds),
    ...graph.futureLockbox.flatMap((entry) => entry.linkedEntityIds),
  ];
  if (refs.some((id) => !entities.has(id))) ctx.addIssue({ code: "custom", message: "Unknown entity reference" });
  const times = [
    ...graph.entities.flatMap((entity) => [entity.introducedAt, ...entity.aliases.map((alias) => alias.revealedAt), ...entity.facts.map((fact) => fact.revealedAt)]),
    ...graph.identityMerges.map((merge) => merge.revealedAt), ...graph.relationships.map((edge) => edge.revealedAt),
    ...graph.beats.map((beat) => beat.startAt), ...graph.futureLockbox.map((entry) => entry.revealedAt),
  ];
  if (times.some((time) => time > graph.duration)) ctx.addIssue({ code: "custom", message: "Reveal position exceeds the media duration" });
});

const WeightedTerms = z.array(z.strictObject({ word: text(180), weight: z.number().finite().positive() })).max(64);
export const HoughIndexSchema = z.strictObject({
  kind: z.literal("HOUGH_PHONETIC_POSTINGS"),
  postings: z.record(text(180), z.array(Cursor).max(300)),
  idf: z.record(text(180), z.number().finite().positive()),
  fallbackWindows: z.array(z.strictObject({ position: Cursor, text: text(2600) })).max(3600),
});
export const ChapterIndexSchema = z.strictObject({
  kind: z.literal("CHAPTER_IDF_FINGERPRINTS"),
  chapters: z.array(z.strictObject({ position: Cursor, terms: WeightedTerms })).max(1200),
});
export const CursorIndexSchema = z.discriminatedUnion("kind", [HoughIndexSchema, ChapterIndexSchema]);

export type LoreGraphV25 = z.infer<typeof LoreGraphSchema>;
export type Entity = z.infer<typeof EntitySchema>;
export type Alias = z.infer<typeof AliasSchema>;
export type Fact = z.infer<typeof FactSchema>;
export type Beat = z.infer<typeof BeatSchema>;
export type IdentityMerge = z.infer<typeof IdentityMergeSchema>;
export type Relationship = z.infer<typeof RelationshipSchema>;
export type FutureLockboxEntry = z.infer<typeof FutureLockboxEntrySchema>;
export type HoughPhoneticPostingsIndex = z.infer<typeof HoughIndexSchema>;
export type ChapterIdfFingerprintsIndex = z.infer<typeof ChapterIndexSchema>;
export type CursorIndex = z.infer<typeof CursorIndexSchema>;

export function utf8ByteLength(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

export function validateGraph(value: unknown): LoreGraphV25 {
  const graph = LoreGraphSchema.parse(value);
  if (utf8ByteLength(graph) > MAX_GRAPH_BYTES) throw new Error("Lore graph exceeds 64 KiB");
  return graph;
}

export function validateIndex(value: unknown): CursorIndex {
  const index = CursorIndexSchema.parse(value);
  if (utf8ByteLength(index) > MAX_INDEX_BYTES) throw new Error("Cursor index exceeds its storage limit");
  return index;
}
