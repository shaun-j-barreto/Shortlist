import { createGoogleProvider } from "./google";
import { createTokenRouterProvider } from "./tokenrouter";
import type { ModelProvider } from "./types";

export type ProviderSet = {
  primary: ModelProvider;
  fallback: ModelProvider | null;
};

/**
 * Primary is always Gemini. The fallback is opt-in: it exists only when
 * TOKENROUTER_API_KEY is set, so a fresh clone never sends resume text to a
 * second vendor.
 */
export function buildProviders(): ProviderSet {
  return {
    primary: createGoogleProvider(),
    fallback: createTokenRouterProvider(),
  };
}

export {
  ProviderError,
  isTransientKind,
  type ModelProvider,
  type ProviderId,
  type ProviderFailureKind,
  type ProviderRequest,
  type ProviderResult,
} from "./types";
export { readResponseText, createGoogleProvider } from "./google";
export { createTokenRouterProvider } from "./tokenrouter";
