import { validateGraph } from "./schema/loreGraph";
import bundledGraphs from "../fixtures/showcase-graphs.json";

export const showcaseGraphs = bundledGraphs.map(validateGraph);

export const showcaseMetadata: Record<string, { label: string; source: string; initialCursor: number; description: string }> = {
  "tears-of-steel-cc": { label: "SCI-FI SHORT", source: "https://studio.blender.org/films/tears-of-steel/", initialCursor: 90, description: "A conversation on an Amsterdam bridge sets two lives on different paths." },
  "monte-cristo-pg": { label: "CLASSIC NOVEL", source: "https://www.gutenberg.org/ebooks/1184", initialCursor: 26, description: "Follow Edmond Dantès through betrayal, imprisonment and escape." },
  "charade-1963-uspd": { label: "MYSTERY FILM", source: "https://archive.org/details/Charade1963", initialCursor: 850, description: "Regina Lampert pieces together a mystery in Paris." },
  "mit-ocw-lecture-cc": { label: "COMPUTER SCIENCE", source: "https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-fall-2011/resources/lecture-1-algorithmic-thinking-peak-finding/", initialCursor: 420, description: "Work through the problem of finding a peak in a list or grid." },
};
