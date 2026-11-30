import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const tracked = [
  ...new Set(
    execFileSync(
      "git",
      ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
      { encoding: "utf8" },
    )
      .split("\0")
      .filter(Boolean),
  ),
];
const revisions = execFileSync("git", ["rev-list", "--all", "--objects"], {
  encoding: "utf8",
})
  .split("\n")
  .map((line) => line.slice(41));
const forbiddenPath =
  /(^|\/)(?:\.env(?!\.example$)[^/]*|google-services\.json|[^/]*debug-token[^/]*|[^/]*\.(?:pem|p12|jks|keystore))$/i;
if ([...tracked, ...revisions].some((file) => forbiddenPath.test(file)))
  throw new Error("A private configuration or credential file is tracked.");
const secretLiteral =
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:appCheckDebugToken|private_key|refresh_token)\s*[:=]\s*["'][A-Za-z0-9_./+=-]{28,}["']/;
const sourceFile = /\.(?:m?[jt]sx?|kt|json|ya?ml)$/i;
for (const file of tracked.filter(
  (item) => sourceFile.test(item) && item !== "eval/scripts/verify_source.mjs",
)) {
  if (secretLiteral.test(readFileSync(file, "utf8")))
    throw new Error("Credential-shaped literal in " + file);
}
const modelFiles = tracked.filter((file) =>
  /(?:cuelock-hybrid-web\/src\/.*\.ts|com\/cuelock\/ai\/.*\.kt)$/.test(file),
);
const invalidParam = new RegExp(
  "\\b(?:" +
    [
      "temperature",
      "topK",
      "topP",
      "frequencyPenalty",
      "presencePenalty",
      "candidateCount",
      "thinkingBudget",
    ].join("|") +
    ")\\s*[:=]",
);
for (const file of modelFiles) {
  if (invalidParam.test(readFileSync(file, "utf8")))
    throw new Error("Unsupported Gemini generation parameter in " + file);
}
console.log(
  "Verified " + tracked.length + " source files and Git object paths",
);
