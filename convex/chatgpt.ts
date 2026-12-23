export type ChatMessage = { role: 'system' | 'user'; content: string };

export type ChatPick = {
  id: string;
  name?: string;
  reason: string;
  fit: 'high' | 'medium' | 'low';
};

/**
 * Long enough for a cold model load (about 134 s measured); the keep-warm timer on the server
 * normally keeps it loaded so replies are much faster.
 */
const LOCAL_TIMEOUT_MS = 170_000;

/**
 * Asks the self-hosted model (Ollama behind the token gate on the lab server) and nothing else.
 * Needs LLM_BASE_URL and LLM_API_KEY on the Convex deployment. LLM_MODEL picks the model
 * (default gemma4:26b). LLM_REASONING_EFFORT (low, medium or high) is for "thinking" models such
 * as muse-glimmer, which are far too slow at their default setting and unusable with reasoning
 * switched off; leave it unset for models that do not think.
 * Callers already return a usable non-AI result when this throws.
 */
export async function completeChat(messages: ChatMessage[], temperature = 0.4) {
  const baseUrl = process.env.LLM_BASE_URL?.trim().replace(/\/+$/, '');
  const apiKey = process.env.LLM_API_KEY?.trim();
  if (!baseUrl || !apiKey) {
    throw new Error(
      'Set LLM_BASE_URL and LLM_API_KEY with npx convex env set to enable recommendations.',
    );
  }

  return await requestChatCompletion(
    `${baseUrl}/v1/chat/completions`,
    apiKey,
    process.env.LLM_MODEL?.trim() || 'gemma4:26b',
    messages,
    temperature,
    LOCAL_TIMEOUT_MS,
    process.env.LLM_REASONING_EFFORT?.trim() || undefined,
  );
}

export function prettyJson(content: string) {
  try {
    return JSON.stringify(JSON.parse(content), null, 2);
  } catch {
    return content;
  }
}

export function extractJson(content: string) {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced?.[1] ?? content;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return {};
  }
  return {};
}

export function parseChatPicks(content: string, knownIds: Set<string>): ChatPick[] {
  const json = extractJson(content);
  const rawPicks = Array.isArray(json.picks) ? json.picks : [];
  return rawPicks.flatMap((pick) => {
    if (!pick || typeof pick !== 'object') {
      return [];
    }
    const record = pick as { id?: unknown; name?: unknown; reason?: unknown; fit?: unknown };
    const id =
      typeof record.id === 'string'
        ? record.id
        : typeof record.id === 'number'
          ? String(record.id)
          : undefined;
    const name = typeof record.name === 'string' ? record.name.trim() : undefined;
    const reason = typeof record.reason === 'string' ? record.reason.trim() : '';
    const fit =
      record.fit === 'high' || record.fit === 'medium' || record.fit === 'low'
        ? record.fit
        : 'medium';
    if (!id || !knownIds.has(id) || !reason) {
      return [];
    }
    return [{ id, name, reason, fit }];
  });
}

export function parseChatSummary(content: string, fallback: string) {
  return parseChatString(content, 'summary', fallback);
}

export function parseChatString(content: string, key: string, fallback = '') {
  const json = extractJson(content);
  const value = json[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

export function parseChatStringList(content: string, key: string, fallback: string[]) {
  const json = extractJson(content);
  const value = json[key];
  if (!Array.isArray(value)) {
    return fallback;
  }

  return fallback.map((item, index) => {
    const next = value[index];
    return typeof next === 'string' && next.trim().length > 0 ? next.trim() : item;
  });
}

async function requestChatCompletion(
  endpoint: string,
  apiKey: string,
  model: string,
  messages: ChatMessage[],
  temperature: number,
  timeoutMs?: number,
  reasoningEffort?: string,
) {
  const controller = new AbortController();
  const timer = timeoutMs ? setTimeout(() => controller.abort(), timeoutMs) : undefined;

  let payload: unknown;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature,
        ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
        response_format: { type: 'json_object' },
        messages,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`ChatGPT request failed (${response.status})`);
    }

    payload = await response.json();
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }

  const content = readChatContent(payload);
  if (!content) {
    throw new Error('ChatGPT returned an empty response');
  }
  return content;
}

function readChatContent(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    return undefined;
  }
  const message = (choices[0] as { message?: { content?: unknown } }).message;
  return typeof message?.content === 'string' ? message.content : undefined;
}
