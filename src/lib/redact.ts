import type { AnalysisPayload } from "@/lib/analyzer/types";

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /\+?\d[\d\s().-]{7,}\d/g;
const PROFILE_RE =
  /\b(?:www\.)?(?:linkedin\.com|github\.com|gitlab\.com|behance\.net|dribbble\.com)\/\S+/gi;
const HANDLE_RE = /(^|[\s(])@[A-Za-z0-9_.-]{2,}/g;

/**
 * Removes identity from free text that was quoted out of a resume. Quotes are
 * verbatim by design, which means they can carry an email or a profile URL into
 * a shared page.
 */
export function redactText(value: string): string {
  return value
    .replace(EMAIL_RE, "[redacted email]")
    .replace(PROFILE_RE, "[redacted profile]")
    .replace(HANDLE_RE, "$1[redacted handle]")
    .replace(PHONE_RE, "[redacted phone]");
}

/**
 * Redacts every field of a report that can contain resume text. Numeric rubric
 * scores and status enums pass through untouched.
 */
export function redactAnalysis(analysis: AnalysisPayload): AnalysisPayload {
  return {
    ...analysis,
    scoreJustification: redactText(analysis.scoreJustification),
    recruiterSixSecondSkim: {
      ...analysis.recruiterSixSecondSkim,
      topSignals: analysis.recruiterSixSecondSkim.topSignals.map(redactText),
      scanFriction: analysis.recruiterSixSecondSkim.scanFriction.map(redactText),
    },
    skillsAnalysis: analysis.skillsAnalysis.map((item) => ({
      ...item,
      skill: redactText(item.skill),
      evidenceQuote: redactText(item.evidenceQuote),
    })),
    jdKeywordMatrix: analysis.jdKeywordMatrix
      ? {
          ...analysis.jdKeywordMatrix,
          semanticMatches: analysis.jdKeywordMatrix.semanticMatches.map(
            (item) => ({
              jdTerm: redactText(item.jdTerm),
              resumeEvidence: redactText(item.resumeEvidence),
            }),
          ),
        }
      : null,
    strengths: analysis.strengths.map((item) => ({
      ...item,
      title: redactText(item.title),
      detail: redactText(item.detail),
      quote: redactText(item.quote),
    })),
    missing: analysis.missing.map((item) => ({
      ...item,
      title: redactText(item.title),
      detail: redactText(item.detail),
    })),
    bulletRewrites: analysis.bulletRewrites.map((item) => ({
      ...item,
      original: redactText(item.original),
      rewritten: redactText(item.rewritten),
      rationale: redactText(item.rationale),
    })),
    atsChecklist: analysis.atsChecklist.map((item) => ({
      ...item,
      item: redactText(item.item),
      fix: item.fix ? redactText(item.fix) : item.fix,
    })),
  };
}

const EMAIL_TEST = new RegExp(EMAIL_RE.source, "i");
const PHONE_TEST = new RegExp(PHONE_RE.source);
const PROFILE_TEST = new RegExp(PROFILE_RE.source, "i");
const HANDLE_TEST = new RegExp(HANDLE_RE.source);

/**
 * True when the text still contains something that looks like an email, a
 * phone number, or a profile handle. Used as a belt-and-braces assertion before
 * a shared page renders.
 *
 * Non-global copies are used on purpose: a global regex carries `lastIndex`
 * between calls, so `test` would alternate results.
 */
export function containsIdentity(value: string): boolean {
  return (
    EMAIL_TEST.test(value) ||
    PROFILE_TEST.test(value) ||
    HANDLE_TEST.test(value) ||
    PHONE_TEST.test(value)
  );
}
