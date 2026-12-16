import { createHash } from "node:crypto";
import type { AnalyzeInput } from "./types";

/**
 * Stable fingerprint of a submission. Used for durable deduplication: the
 * `analyses_user_hash_unique` index turns a repeat upload into a lookup
 * instead of a second model call.
 *
 * The file name is deliberately excluded so renaming a resume still matches.
 */
export function hashAnalysisKey(input: AnalyzeInput): string {
  const hash = createHash("sha256");
  hash.update(input.file.bytes);
  hash.update("\0");
  hash.update(
    [
      input.role.trim(),
      input.experience.trim(),
      input.domain.trim(),
      input.targetCompany.trim(),
      input.jobDescription.trim(),
    ].join("\0"),
  );
  return hash.digest("hex");
}
