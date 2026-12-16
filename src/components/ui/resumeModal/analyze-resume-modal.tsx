"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CircleAlert,
  LoaderCircle,
  Sparkles,
} from "lucide-react";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  useModal,
} from "./animated-modal";
import { FileUpload } from "@/components/ui/file-upload";
import {
  DOCX_MIME,
  MAX_COMPANY_CHARS,
  MAX_DOMAIN_CHARS,
  MAX_EXPERIENCE_CHARS,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  MAX_JOB_DESCRIPTION_CHARS,
  MAX_ROLE_CHARS,
  MONTHLY_ANALYSIS_QUOTA,
  PDF_MIME,
} from "@/lib/constants";
import type { ApiErrorCode } from "@/lib/analyzer/types";
import { retryCopy } from "@/lib/client/format";
import { openSampleReport } from "@/lib/client/open-sample";
import { submitAnalysis } from "@/lib/client/submit-analysis";

type SubmitState =
  | { status: "idle" }
  | { status: "submitting" }
  | {
      status: "error";
      message: string;
      code?: ApiErrorCode;
      retryAfter?: number;
    };

const stages = [
  "Validating file",
  "Extracting document",
  "Reading evidence",
  "Scoring & verifying",
];

function stageIndex(seconds: number): number {
  if (seconds < 2) return 0;
  if (seconds < 7) return 1;
  if (seconds < 18) return 2;
  return 3;
}

const inputClassName =
  "mt-1.5 h-10 w-full border border-hairline bg-canvas/40 px-3 text-sm text-ink placeholder:text-muted/60 transition-colors focus:border-ink disabled:cursor-not-allowed disabled:opacity-60";

const labelClassName =
  "font-mono text-[9px] uppercase tracking-[0.16em] text-muted";

export function AnalyzeResumeModalHost() {
  const [files, setFiles] = useState<File[]>([]);
  const [role, setRole] = useState("");
  const [experience, setExperience] = useState("");
  const [domain, setDomain] = useState("");
  const [targetCompany, setTargetCompany] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [state, setState] = useState<SubmitState>({ status: "idle" });
  const [elapsed, setElapsed] = useState(0);
  const [quota, setQuota] = useState<{
    remaining: number;
    limit: number;
  } | null>(null);
  const router = useRouter();
  const { setOpen, open } = useModal();
  const abortRef = useRef<AbortController | null>(null);
  const errorRef = useRef<HTMLDivElement | null>(null);

  const isSubmitting = state.status === "submitting";

  useEffect(() => {
    if (!isSubmitting) return;

    setElapsed(0);
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isSubmitting]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (open || !abortRef.current) return;

    abortRef.current.abort();
    abortRef.current = null;
    setState({ status: "idle" });
  }, [open]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    fetch("/api/usage")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: unknown) => {
        if (cancelled || !data || typeof data !== "object") return;
        const record = data as Record<string, unknown>;
        if (
          typeof record.remaining === "number" &&
          typeof record.limit === "number"
        ) {
          setQuota({ remaining: record.remaining, limit: record.limit });
        }

        if (record.defaults && typeof record.defaults === "object") {
          const defaults = record.defaults as Record<string, unknown>;

          if (typeof defaults.role === "string") {
            const value = defaults.role;
            setRole((current) => (current.trim() ? current : value));
          }
          if (typeof defaults.domain === "string") {
            const value = defaults.domain;
            setDomain((current) => (current.trim() ? current : value));
          }
          if (typeof defaults.experience === "string") {
            const value = defaults.experience;
            setExperience((current) => (current.trim() ? current : value));
          }
        }
      })
      .catch(() => {
        // The quota line is informational; never block the form.
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (state.status !== "error") return;
    errorRef.current?.focus();
  }, [state]);

  function fail(message: string) {
    setState({ status: "error", message });
  }

  async function handleSubmit() {
    if (!role.trim()) {
      fail("Enter the role you are targeting.");
      return;
    }
    if (!experience.trim()) {
      fail("Enter your experience level.");
      return;
    }
    if (!domain.trim()) {
      fail("Enter your industry or domain.");
      return;
    }
    if (files.length !== 1) {
      fail("Upload exactly one resume file.");
      return;
    }

    const file = files[0];

    if (file.size > MAX_FILE_SIZE_BYTES) {
      fail(`File size exceeds the ${MAX_FILE_SIZE_MB} MB limit.`);
      return;
    }

    if (file.type !== PDF_MIME && file.type !== DOCX_MIME) {
      fail("Only PDF and DOCX files are accepted.");
      return;
    }

    const formData = new FormData();
    formData.append("role", role.trim());
    formData.append("experience", experience.trim());
    formData.append("domain", domain.trim());
    formData.append("targetCompany", targetCompany.trim());
    formData.append("jobDescription", jobDescription.trim());
    formData.append("file", file);

    const controller = new AbortController();
    abortRef.current = controller;
    setState({ status: "submitting" });

    const result = await submitAnalysis(formData, controller.signal);

    abortRef.current = null;

    if (result.ok) {
      setState({ status: "idle" });
      setOpen(false);
      router.push(`/reports/${result.reportId}`);
      // Refresh so the server-rendered sidebar picks up the new report.
      router.refresh();
      return;
    }

    if (result.aborted) {
      setState({ status: "idle" });
      return;
    }

    if (result.error.code === "UNAUTHENTICATED") {
      setOpen(false);
      router.push("/login?next=/dashboard");
      return;
    }

    if (result.error.code === "QUOTA_EXCEEDED") {
      setQuota((current) => ({
        remaining: 0,
        limit: current?.limit ?? MONTHLY_ANALYSIS_QUOTA,
      }));
    }

    setState({
      status: "error",
      message: result.error.message,
      code: result.error.code,
      retryAfter: result.error.retryAfter,
    });
  }

  function handleCancel() {
    abortRef.current?.abort();
    abortRef.current = null;
    setState({ status: "idle" });
    setOpen(false);
  }

  function openSample() {
    abortRef.current?.abort();
    setOpen(false);
    openSampleReport(router.push);
  }

  const retryMessage =
    state.status === "error" && state.code !== "QUOTA_EXCEEDED"
      ? retryCopy(state.retryAfter)
      : null;
  const activeStage = stageIndex(elapsed);
  const quotaExhausted = quota?.remaining === 0;

  return (
    <Modal>
      <ModalBody className="max-h-[90vh] overflow-y-auto">
        <ModalContent>
          <div className="border-b border-hairline pb-5 pr-10">
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
              New analysis
            </p>
            <h2 className="mt-2 font-display text-3xl leading-none tracking-tight text-ink">
              Configure the readout.
            </h2>
            <p className="mt-2 max-w-lg text-xs leading-relaxed text-muted">
              Role and experience calibrate the rubric. A job description
              unlocks the gap matrix and raises keyword weight.
            </p>
          </div>

          <form
            className="mt-6"
            aria-busy={isSubmitting}
            onSubmit={(event) => {
              event.preventDefault();
              void handleSubmit();
            }}
          >
            <fieldset disabled={isSubmitting} className="m-0 border-0 p-0">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="role" className={labelClassName}>
                    Job role <span className="text-accent-strong">*</span>
                  </label>
                  <input
                    id="role"
                    name="role"
                    required
                    maxLength={MAX_ROLE_CHARS}
                    value={role}
                    onChange={(event) => setRole(event.target.value)}
                    placeholder="Senior Software Engineer"
                    className={inputClassName}
                  />
                </div>

                <div>
                  <label htmlFor="experience" className={labelClassName}>
                    Experience <span className="text-accent-strong">*</span>
                  </label>
                  <input
                    id="experience"
                    name="experience"
                    required
                    maxLength={MAX_EXPERIENCE_CHARS}
                    value={experience}
                    onChange={(event) => setExperience(event.target.value)}
                    placeholder="6+ years"
                    className={inputClassName}
                  />
                </div>

                <div>
                  <label htmlFor="domain" className={labelClassName}>
                    Industry / domain <span className="text-accent-strong">*</span>
                  </label>
                  <input
                    id="domain"
                    name="domain"
                    required
                    maxLength={MAX_DOMAIN_CHARS}
                    value={domain}
                    onChange={(event) => setDomain(event.target.value)}
                    placeholder="SaaS, fintech, healthcare"
                    className={inputClassName}
                  />
                </div>

                <div>
                  <label htmlFor="targetCompany" className={labelClassName}>
                    Target company{" "}
                    <span className="normal-case tracking-normal text-muted/70">
                      optional
                    </span>
                  </label>
                  <input
                    id="targetCompany"
                    name="targetCompany"
                    maxLength={MAX_COMPANY_CHARS}
                    value={targetCompany}
                    onChange={(event) => setTargetCompany(event.target.value)}
                    placeholder="Stripe, Google, a startup"
                    className={inputClassName}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="jobDescription" className={labelClassName}>
                    Job description{" "}
                    <span className="normal-case tracking-normal text-muted/70">
                      recommended
                    </span>
                  </label>
                  <textarea
                    id="jobDescription"
                    name="jobDescription"
                    rows={4}
                    maxLength={MAX_JOB_DESCRIPTION_CHARS}
                    value={jobDescription}
                    onChange={(event) => setJobDescription(event.target.value)}
                    placeholder="Paste the responsibilities, requirements, and stack"
                    className="mt-1.5 w-full resize-y border border-hairline bg-canvas/40 px-3 py-2.5 text-sm text-ink placeholder:text-muted/60 transition-colors focus:border-ink disabled:cursor-not-allowed disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="mt-5">
                <p className={labelClassName}>
                  Resume <span className="text-accent-strong">*</span>
                </p>
                <FileUpload
                  onChange={setFiles}
                  disabled={isSubmitting}
                  className="mt-1.5"
                />
              </div>
            </fieldset>

            {state.status === "error" ? (
              <div
                ref={errorRef}
                role="alert"
                tabIndex={-1}
                aria-live="assertive"
                className="mt-4 flex gap-3 border border-danger/40 bg-danger/5 p-3.5"
              >
                <CircleAlert
                  className="mt-0.5 h-4 w-4 shrink-0 text-danger-strong"
                  aria-hidden
                />
                <div>
                  <p className="text-xs font-semibold text-ink">
                    {state.message}
                  </p>
                  {retryMessage ? (
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                      {retryMessage}
                    </p>
                  ) : null}
                  {state.code ? (
                    <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
                      Code · {state.code}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {isSubmitting ? (
              <div
                aria-live="polite"
                className="mt-4 border border-hairline bg-canvas/50 p-4"
              >
                <div className="flex items-center justify-between gap-4">
                  <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-ink">
                    <LoaderCircle
                      className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none text-accent-strong"
                      aria-hidden
                    />
                    {stages[activeStage]}
                  </p>
                  <p className="font-mono text-[10px] tabular-nums text-muted">
                    {elapsed}s
                  </p>
                </div>
                <ol className="mt-3 grid grid-cols-4 gap-1" aria-hidden>
                  {stages.map((stage, index) => (
                    <li
                      key={stage}
                      className={
                        index <= activeStage
                          ? "h-0.5 bg-accent-strong"
                          : "h-0.5 bg-hairline"
                      }
                    />
                  ))}
                </ol>
                <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
                  Gemini reads the document once. This usually takes 15–40
                  seconds.
                </p>
              </div>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
              <button
                type="button"
                onClick={openSample}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" aria-hidden />
                Open the sample audit
                <ArrowRight className="h-3 w-3" aria-hidden />
              </button>
              <div className="text-right">
                {quota ? (
                  <p
                    className={
                      quotaExhausted
                        ? "font-mono text-[9px] uppercase tracking-[0.12em] text-danger-strong"
                        : "font-mono text-[9px] uppercase tracking-[0.12em] text-ink"
                    }
                  >
                    {quotaExhausted
                      ? "Monthly quota reached · resets on the 1st"
                      : `${quota.remaining} of ${quota.limit} analyses left this month`}
                  </p>
                ) : null}
                <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
                  No file retention
                </p>
              </div>
            </div>

            <ModalFooter className="-mx-6 -mb-6 mt-5 md:-mx-8">
              <button
                type="button"
                onClick={handleCancel}
                className="h-10 border border-hairline px-5 text-sm font-medium text-muted transition-colors hover:border-ink hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || quotaExhausted}
                className="inline-flex h-10 items-center gap-2 bg-accent-strong px-5 text-sm font-semibold text-white transition-colors hover:bg-ink disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <LoaderCircle
                      className="h-4 w-4 animate-spin motion-reduce:animate-none"
                      aria-hidden
                    />
                    Analyzing…
                  </>
                ) : quotaExhausted ? (
                  "Quota reached"
                ) : (
                  "Run analysis"
                )}
              </button>
            </ModalFooter>
          </form>
        </ModalContent>
      </ModalBody>
    </Modal>
  );
}
