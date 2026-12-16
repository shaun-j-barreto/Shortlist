/**
 * Probe the configured fallback provider before relying on it.
 *
 *   npm run probe:fallback
 *
 * Sends one tiny chat completion and reports whether the model id is accepted,
 * whether JSON mode works, the latency, and the token usage. Never prints the
 * API key.
 */

const baseUrl = (
  process.env.TOKENROUTER_BASE_URL ?? "https://api.tokenrouter.com/v1"
).replace(/\/+$/, "");
const model =
  process.env.TOKENROUTER_MODEL ?? "deepseek/deepseek-v4.1-flash-1214-free";
const apiKey = process.env.TOKENROUTER_API_KEY?.trim();

async function main(): Promise<void> {
  if (!apiKey) {
    console.error(
      "TOKENROUTER_API_KEY is not set. Export it (or source .env) and retry.",
    );
    process.exitCode = 1;
    return;
  }

  console.log(`Probing ${model} at ${baseUrl} …`);

  const startedAt = Date.now();
  let response: Response;

  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: "Reply with JSON only." },
          { role: "user", content: 'Return exactly {"ok":true}.' },
        ],
        temperature: 0,
        max_tokens: 32,
        response_format: { type: "json_object" },
        stream: false,
      }),
    });
  } catch (error) {
    console.error(
      `Network failure: ${error instanceof Error ? error.name : "unknown"}`,
    );
    process.exitCode = 1;
    return;
  }

  const latencyMs = Date.now() - startedAt;

  if (!response.ok) {
    console.error(`HTTP ${response.status} after ${latencyMs} ms`);
    const retryAfter = response.headers.get("retry-after");
    if (retryAfter) console.error(`Retry-After: ${retryAfter}`);
    process.exitCode = 1;
    return;
  }

  const payload = (await response.json()) as {
    choices?: { message?: { content?: string }; finish_reason?: string }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
    error?: unknown;
  };

  const choice = payload.choices?.[0];
  const content = choice?.message?.content ?? "";
  let jsonOk = false;

  try {
    JSON.parse(content);
    jsonOk = true;
  } catch {
    jsonOk = false;
  }

  console.log(`HTTP 200 in ${latencyMs} ms`);
  console.log(`model accepted: yes`);
  console.log(`finish_reason: ${choice?.finish_reason ?? "unknown"}`);
  console.log(`json mode: ${jsonOk ? "ok" : "model returned non-JSON"}`);
  console.log(
    `tokens: ${payload.usage?.prompt_tokens ?? "?"} in / ${payload.usage?.completion_tokens ?? "?"} out`,
  );

  if (!jsonOk) process.exitCode = 1;
}

void main();
