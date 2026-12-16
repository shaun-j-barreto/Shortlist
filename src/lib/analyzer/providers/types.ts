export type ProviderId = "google" | "tokenrouter";

export type ProviderFailureKind =
  | "rate_limit"
  | "unavailable"
  | "network"
  | "timeout"
  | "auth"
  | "bad_request"
  | "unknown";

export type ProviderErrorInit = {
  provider: ProviderId;
  kind: ProviderFailureKind;
  message?: string;
  status?: number;
  retryAfterSeconds?: number;
  errorName?: string;
};

/**
 * Normalised provider failure. The orchestration decides what to do from
 * `kind`, never from vendor-specific status codes or error shapes.
 */
export class ProviderError extends Error {
  readonly provider: ProviderId;
  readonly kind: ProviderFailureKind;
  readonly status?: number;
  readonly retryAfterSeconds?: number;
  readonly errorName: string;

  constructor(init: ProviderErrorInit) {
    super(init.message ?? `Provider ${init.provider} failed: ${init.kind}`);
    this.name = "ProviderError";
    this.provider = init.provider;
    this.kind = init.kind;
    this.status = init.status;
    this.retryAfterSeconds = init.retryAfterSeconds;
    this.errorName = init.errorName ?? "ProviderError";
  }
}

/** Kinds worth trying elsewhere, or retrying after a pause. */
export function isTransientKind(kind: ProviderFailureKind): boolean {
  return (
    kind === "rate_limit" ||
    kind === "unavailable" ||
    kind === "network" ||
    kind === "timeout"
  );
}

export type ProviderRequest = {
  system: string;
  userText: string;
  /** Sent only when `supportsPdf` is true. */
  pdfBytes?: Uint8Array;
  jsonSchema: unknown;
  temperature: number;
  signal: AbortSignal;
};

export type ProviderResult = {
  text: string;
  inputTokens: number | null;
  outputTokens: number | null;
};

export interface ModelProvider {
  readonly id: ProviderId;
  readonly model: string;
  /** Whether the provider can read the PDF itself rather than extracted text. */
  readonly supportsPdf: boolean;
  readonly maxOutputTokens: number;
  generate(request: ProviderRequest): Promise<ProviderResult>;
}
