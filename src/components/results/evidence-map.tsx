"use client";

import { useState } from "react";
import { Network } from "lucide-react";
import type { StoredAnalysis } from "@/lib/analyzer/types";
import { buildEvidenceMap } from "@/lib/analyzer/evidence-map";

const WIDTH = 720;
const ROW_HEIGHT = 40;
const TOP = 36;
const LEFT_X = 168;
const RIGHT_X = 512;

function truncate(value: string, max = 26): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function requirementRadius(status: "proved" | "claimed" | "missing"): number {
  if (status === "missing") return 4;
  return 5;
}

/**
 * Coverage map: job requirements on the left, resume skills on the right.
 *
 * - solid marker + edge : a verbatim quote proves the requirement
 * - amber marker        : the keyword is present in the analysis but no quote
 *                         contains it (claimed, not proved)
 * - hollow dashed       : no evidence at all
 *
 * Rendered from stored analysis only, so the same report always draws the same
 * picture. No force layout, no animation, no new dependency.
 */
export function EvidenceMap({ data }: { data: StoredAnalysis }) {
  const map = buildEvidenceMap(data);
  const [activeRequirement, setActiveRequirement] = useState<string | null>(
    null,
  );

  if (!map.available) {
    return (
      <section className="border border-hairline bg-surface p-5 md:p-6">
        <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
          <Network className="h-3.5 w-3.5" aria-hidden />
          Evidence map
        </h2>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted">
          Add a job description to map this resume against the requirements.
          Without one there is nothing to measure coverage against.
        </p>
      </section>
    );
  }

  const rows = Math.max(map.requirements.length, map.skills.length);
  const height = TOP + rows * ROW_HEIGHT + 8;

  const requirementY = new Map(
    map.requirements.map((item, index) => [
      item.id,
      TOP + index * ROW_HEIGHT + ROW_HEIGHT / 2,
    ]),
  );
  const skillY = new Map(
    map.skills.map((item, index) => [
      item.id,
      TOP + index * ROW_HEIGHT + ROW_HEIGHT / 2,
    ]),
  );

  return (
    <section className="border border-hairline bg-surface p-5 md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
          <Network className="h-3.5 w-3.5" aria-hidden />
          Evidence map
        </h2>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
          {map.summary.coveragePercent}% coverage
        </span>
      </div>

      <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
        Requirements on the left, the skills that answer them on the right. A
        line means a verbatim quote backs the requirement. Amber means it is
        named but never shown. Hollow means it is absent.
      </p>

      <div className="mt-4 overflow-x-auto">
        <svg
          viewBox={`0 0 ${WIDTH} ${height}`}
          role="img"
          aria-labelledby="evidence-map-title"
          className="h-auto w-full min-w-[620px]"
        >
          <title id="evidence-map-title">
            {`${map.summary.provedCount} of ${map.summary.requirementCount} job requirements have a quotable proof.`}
          </title>

          <text
            x={0}
            y={20}
            className="fill-muted font-mono text-[9px] uppercase tracking-[0.14em]"
          >
            Job requirements
          </text>
          <text
            x={WIDTH}
            y={20}
            textAnchor="end"
            className="fill-muted font-mono text-[9px] uppercase tracking-[0.14em]"
          >
            Resume evidence
          </text>

          {map.edges.map((edge) => {
            const y1 = requirementY.get(edge.requirementId);
            const y2 = skillY.get(edge.skillId);
            if (y1 === undefined || y2 === undefined) return null;

            const mid = (LEFT_X + RIGHT_X) / 2;
            const highlighted = activeRequirement === edge.requirementId;

            return (
              <path
                key={`${edge.requirementId}-${edge.skillId}`}
                d={`M ${LEFT_X + 8} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${RIGHT_X - 8} ${y2}`}
                fill="none"
                strokeWidth={highlighted ? 1.6 : 1}
                className={
                  highlighted ? "stroke-accent" : "stroke-ink opacity-25"
                }
              />
            );
          })}

          {map.requirements.map((item, index) => {
            const y = TOP + index * ROW_HEIGHT + ROW_HEIGHT / 2;

            return (
              <g
                key={item.id}
                onMouseEnter={() => setActiveRequirement(item.id)}
                onMouseLeave={() => setActiveRequirement(null)}
              >
                <text
                  x={LEFT_X - 14}
                  y={y + 4}
                  textAnchor="end"
                  className={`font-mono text-[11px] ${
                    item.status === "missing" ? "fill-muted" : "fill-ink"
                  }`}
                >
                  {truncate(item.label)}
                </text>

                <circle
                  cx={LEFT_X}
                  cy={y}
                  r={requirementRadius(item.status)}
                  strokeWidth={1.2}
                  className={
                    item.status === "proved"
                      ? "fill-ink stroke-ink"
                      : item.status === "claimed"
                        ? "fill-warning stroke-warning"
                        : "fill-transparent stroke-hairline [stroke-dasharray:3_3]"
                  }
                />
              </g>
            );
          })}

          {map.skills.map((item, index) => {
            const y = TOP + index * ROW_HEIGHT + ROW_HEIGHT / 2;
            const radius = 3 + Math.round((Math.max(0, Math.min(100, item.score)) / 100) * 6);

            return (
              <g key={item.id}>
                <circle
                  cx={RIGHT_X}
                  cy={y}
                  r={radius}
                  strokeWidth={1.2}
                  className="fill-surface stroke-ink"
                />
                <text
                  x={RIGHT_X + 14}
                  y={y + 4}
                  className="fill-ink font-mono text-[11px]"
                >
                  {truncate(item.label, 22)}
                </text>
                <text
                  x={WIDTH}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-muted font-mono text-[10px] tabular-nums"
                >
                  {item.score}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <ul className="sr-only">
        {map.requirements.map((item) => (
          <li key={item.id}>
            {`${item.label}: ${item.status}`}
          </li>
        ))}
      </ul>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-hairline pt-3 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
        <span className="flex items-center gap-2">
          <span className="h-2 w-2 bg-ink" aria-hidden />
          Proved by a quote
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2 w-2 bg-warning" aria-hidden />
          Named, not shown
        </span>
        <span className="flex items-center gap-2">
          <span
            className="h-2 w-2 border border-dashed border-muted"
            aria-hidden
          />
          Absent
        </span>
      </div>

      <div className="mt-4 space-y-1 text-sm leading-relaxed text-ink">
        <p>
          {`${map.summary.provedCount} of ${map.summary.requirementCount} requirements have a quotable proof.`}
        </p>
        {map.summary.claimedCount > 0 ? (
          <p className="text-muted">
            {`${map.summary.claimedCount} ${
              map.summary.claimedCount === 1 ? "is" : "are"
            } named but never shown — likely to read as padding.`}
          </p>
        ) : null}
        {map.summary.missingCount > 0 ? (
          <p className="text-muted">
            {`${map.summary.missingCount} ${
              map.summary.missingCount === 1 ? "has" : "have"
            } no evidence at all.`}
          </p>
        ) : null}
        {map.summary.strongestSkill ? (
          <p className="text-muted">
            {`Strongest evidence: ${map.summary.strongestSkill}.`}
          </p>
        ) : null}
      </div>
    </section>
  );
}
