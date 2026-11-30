import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { getGlobalDefaultAccount } = require("firebase-tools/lib/auth");
const { requireAuth } = require("firebase-tools/lib/requireAuth");
const { Client } = require("firebase-tools/lib/apiv2");

const project = process.argv[2];
if (!project || !/^[a-z][a-z0-9-]{4,29}$/.test(project)) {
  throw new Error("Usage: pnpm seed:showcase <project-id>");
}
const root = new URL("../packages/cuelock-core/fixtures/", import.meta.url);
const graphs = JSON.parse(await readFile(new URL("showcase-graphs.json", root), "utf8"));
const indices = JSON.parse(await readFile(new URL("showcase-indices.json", root), "utf8"));
const namespace = "/projects/" + project + "/databases/(default)";

function encode(value) {
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  if (value === null) return { nullValue: null };
  if (typeof value === "object") return { mapValue: { fields: Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, encode(item)]),
  ) } };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number" && Number.isFinite(value)) return Number.isInteger(value)
    ? { integerValue: String(value) }
    : { doubleValue: value };
  throw new Error("Unsupported Firestore value");
}

function write(path, data) {
  return { update: { name: namespace.slice(1) + "/documents/" + path, fields: encode(data).mapValue.fields } };
}

const writes = graphs.flatMap((graph) => {
  const path = "public_graphs/" + graph.id;
  return [write(path, graph), write(path + "/indices/cursor_v1", indices[graph.id])];
});
const emulator = process.env.FIRESTORE_EMULATOR_HOST;
if (emulator) {
  const result = await fetch("http://" + emulator + "/v1" + namespace + "/documents:commit", {
    method: "POST", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ writes }),
  });
  if (!result.ok) throw new Error("Firestore emulator refused the showcase commit: " + result.status);
} else {
  const account = getGlobalDefaultAccount();
  await requireAuth({ ...account, project, nonInteractive: true });
  const client = new Client({ urlPrefix: "https://firestore.googleapis.com", apiVersion: "v1" });
  await client.post(namespace + "/documents:commit", { writes });
}
console.log("Seeded " + graphs.length + " curated graphs and their cursor indices in " + project);
