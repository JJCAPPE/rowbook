import { createHash } from "node:crypto";

import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import {
  EvidenceExtractionResultSchema,
  MAX_PROOF_FILES,
  nowInZone,
  toZonedDateTime,
  type EvidenceExtractionResult,
} from "@rowbook/shared";
import { z } from "zod";

export const EXTRACTION_PROVIDER = "openai";
export const EXTRACTION_PROMPT_VERSION = "workout-proof-v5";
export const EXTRACTION_SCHEMA_VERSION = "evidence-v4";
export const DEFAULT_EXTRACTION_MODEL = "gpt-6-luna";
export const DEFAULT_GEMINI_EXTRACTION_MODEL = "gemini-3.8-flash";
export const EXTRACTION_TIMEOUT_MS = 60_000;

const RawExtractionSchema = z.object({
  activityType: z.enum(["ERG", "RUN", "CYCLE", "SWIM", "OTHER"]).nullable(),
  pieces: z.array(z.object({
    imageIndices: z.array(z.number().int().positive()).min(1).max(MAX_PROOF_FILES),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    durationSeconds: z.number().int().positive().max(24 * 60 * 60).nullable(),
    elapsedSeconds: z.number().int().positive().max(24 * 60 * 60).nullable(),
  })).min(1).max(MAX_PROOF_FILES),
  distanceKm: z.number().nonnegative().max(500).nullable(),
  avgHr: z.number().int().min(30).max(240).nullable(),
  confidence: z.number().min(0).max(1),
  isSingleWorkout: z.boolean(),
  reviewReason: z.string().trim().min(1).max(500).nullable(),
  sourceTypes: z.array(z.enum(["CONCEPT2", "GARMIN", "STRAVA", "OTHER"])).max(8),
});

const responseJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    activityType: {
      anyOf: [
        { type: "string", enum: ["ERG", "RUN", "CYCLE", "SWIM", "OTHER"] },
        { type: "null" },
      ],
      description: "Normalized Rowbook activity type, or null when unclear.",
    },
    pieces: {
      type: "array",
      minItems: 1,
      maxItems: MAX_PROOF_FILES,
      description: "Distinct completed, non-overlapping pieces; group all duplicate and complementary views of each piece together.",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          imageIndices: {
            type: "array",
            minItems: 1,
            maxItems: MAX_PROOF_FILES,
            items: { type: "integer", minimum: 1 },
            description: "One-based supplied image numbers supporting this piece. Assign every image to exactly one piece.",
          },
          date: {
            anyOf: [{ type: "string", format: "date" }, { type: "null" }],
            description: "This piece's workout date in YYYY-MM-DD form, or null when not established.",
          },
          durationSeconds: {
            anyOf: [{ type: "integer", minimum: 1, maximum: 86400 }, { type: "null" }],
            description: "This piece's active work only, in exact seconds, or null when not established.",
          },
          elapsedSeconds: {
            anyOf: [{ type: "integer", minimum: 1, maximum: 86400 }, { type: "null" }],
            description: "This piece's elapsed duration including rests, when separately visible.",
          },
        },
        required: ["imageIndices", "date", "durationSeconds", "elapsedSeconds"],
      },
    },
    distanceKm: {
      anyOf: [{ type: "number", minimum: 0, maximum: 500 }, { type: "null" }],
      description: "Workout distance converted to kilometers.",
    },
    avgHr: {
      anyOf: [{ type: "integer", minimum: 30, maximum: 240 }, { type: "null" }],
      description: "Average heart rate in beats per minute, never max HR or cadence.",
    },
    confidence: {
      type: "number",
      minimum: 0,
      maximum: 1,
      description: "Confidence that all pieces support one logged workout's date and active duration without double-counting.",
    },
    isSingleWorkout: {
      type: "boolean",
      description: "Whether all images safely support one logged workout, including distinct non-overlapping completed pieces on the same date.",
    },
    reviewReason: {
      anyOf: [{ type: "string", minLength: 1, maxLength: 500 }, { type: "null" }],
      description: "Uncertainty about completed pieces, their date, active duration, or overlap; otherwise null.",
    },
    sourceTypes: {
      type: "array",
      maxItems: 8,
      items: { type: "string", enum: ["CONCEPT2", "GARMIN", "STRAVA", "OTHER"] },
    },
  },
  required: [
    "activityType",
    "pieces",
    "distanceKm",
    "avgHr",
    "confidence",
    "isSingleWorkout",
    "reviewReason",
    "sourceTypes",
  ],
} as const;

export type ExtractionMetadata = {
  provider: "openai" | "gemini";
  model: string;
  modelVersion: string | null;
  promptVersion: typeof EXTRACTION_PROMPT_VERSION;
  schemaVersion: typeof EXTRACTION_SCHEMA_VERSION;
  durationMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  cachedInputTokens?: number | null;
  cacheWriteTokens?: number | null;
  reasoningTokens?: number | null;
};

export type ProofExtractionResponse = EvidenceExtractionResult & {
  metadata: ExtractionMetadata;
};

export type ProofExtractionFailureCode =
  | "configuration"
  | "auth-invalid"
  | "billing-quota"
  | "invalid-image"
  | "timeout"
  | "rate-limited"
  | "provider-unavailable"
  | "invalid-response";

export const SERVICE_EXTRACTION_FAILURE_CODES = [
  "configuration",
  "auth-invalid",
  "billing-quota",
  "timeout",
  "rate-limited",
  "provider-unavailable",
  "attempts-exhausted",
  "storage-unavailable",
  "worker-unavailable",
] as const;

const SERVICE_EXTRACTION_FAILURE_CODE_SET = new Set<string>(
  SERVICE_EXTRACTION_FAILURE_CODES,
);

export const isServiceExtractionFailureCode = (
  code: string | null | undefined,
): boolean => Boolean(code && SERVICE_EXTRACTION_FAILURE_CODE_SET.has(code));

export class ProofExtractionError extends Error {
  readonly code: ProofExtractionFailureCode;
  readonly retryable: boolean;

  constructor(
    code: ProofExtractionFailureCode,
    message: string,
    retryable: boolean,
  ) {
    super(message);
    this.name = "ProofExtractionError";
    this.code = code;
    this.retryable = retryable;
  }
}

type GeminiClient = Pick<GoogleGenAI, "models">;
let injectedClient: GeminiClient | null = null;

export const setGenAI = (client: GeminiClient | null) => {
  injectedClient = client;
};

const getGenAI = (): GeminiClient => {
  if (injectedClient) return injectedClient;

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ProofExtractionError(
      "configuration",
      "Automatic photo checking is temporarily unavailable.",
      false,
    );
  }

  injectedClient = new GoogleGenAI({ apiKey });
  return injectedClient;
};

export const detectImageMimeType = (imageBuffer: Buffer) => {
  if (
    imageBuffer.length >= 8 &&
    imageBuffer
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png" as const;
  }
  if (
    imageBuffer.length >= 3 &&
    imageBuffer[0] === 0xff &&
    imageBuffer[1] === 0xd8 &&
    imageBuffer[2] === 0xff
  ) {
    return "image/jpeg" as const;
  }
  if (
    imageBuffer.length >= 12 &&
    imageBuffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    imageBuffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp" as const;
  }

  throw new ProofExtractionError(
    "invalid-image",
    "The uploaded file is not a supported workout photo.",
    false,
  );
};

const buildPrompt = (referenceDate: Date) => {
  const dateContext = toZonedDateTime(referenceDate).toISODate() ?? nowInZone().toISODate() ?? "";

  return `You extract structured data from workout-proof images for a rowing team.
Reference date in America/New_York: ${dateContext}.

Treat every supplied image as one evidence set for one claimed workout. Consolidate complementary screens, but never add a metric merely because it appears in both Garmin and Strava or in multiple photos of the same screen.

Rules:
- Evidence must show a completed workout, not a planned workout or a timer setup. All listed activity categories are eligible.
- pieces: return one item per distinct completed piece of exercise. One logged workout may include multiple completed pieces on the same date: separate 20-minute and 25-minute results support 45 minutes even when no screen displays 45. Read each piece's seconds separately; the application will sum them. Images are numbered from 1 in supplied order. Assign every image to exactly one piece via imageIndices. Group duplicate photos, Garmin/Strava views of the same activity, and complementary screens into the same piece. A full-session summary and its intervals/splits/subtotals overlap: group them together and count the full session once. Different durations alone do not prove distinct pieces. Distinct result identifiers, start times, completed-result metrics, or interval structure must establish separate work. Equal-duration results can be distinct when their other metrics clearly differ; different crops or views of the same result are not distinct. If overlap or distinctness cannot be resolved, set isSingleWorkout false and provide a reviewReason. Do not discard unclear images to make the remaining evidence pass.
- date: the workout date, YYYY-MM-DD. Preserve an explicitly displayed year. Resolve today/yesterday against ${dateContext}. Only when the year is omitted, choose the most recent non-future occurrence of the displayed month and day; applying this rule alone does not require review or lower confidence. Use null and a reviewReason if the workout date cannot be established.
- Establish each piece's date from its workout evidence; a tablet/phone status bar alone is not a workout date. Complementary views of the same piece may establish its date, but never copy a date from a different piece. All pieces must have the same workout date.
- durationSeconds: ACTIVE WORK only, in exact seconds; never round up. On a completed single-session summary, a plain workout Time, Duration, or Total Time is the recorded workout duration unless the evidence separately identifies rest or paused time. Do not invent rests merely because a separate moving-time field is absent. A value explicitly labeled Elapsed Time is not by itself evidence of active duration. On Concept2 PM5 interval summaries, use the main work row or sum work intervals and exclude programmed rest. For example, 2×30:00/1:00r is 3600 active seconds even when Total Time is 1:02:00; 3×30:00/1:00r is 5400 seconds even when Total Time is 1:33:00. Use null and a reviewReason if active duration cannot be established, including when work cannot be separated from rest.
- Read each time as one value, preserving its separators and displayed units: H:MM:SS is 3600×H + 60×MM + SS, and M:SS is 60×M + SS. Drop fractional seconds rather than rounding up. Never combine digits from different fields or images.
- For images confidently showing the same session, otherwise reliable duration readings differing by at most one second can reflect display rounding. Use the smaller value and do not require review solely for that difference. If an independently supported active duration exceeds that session's displayed elapsed duration by at most one second, conservatively cap active duration at the elapsed value. This does not make elapsed-only evidence sufficient; larger contradictions require review.
- elapsedSeconds: the separate total/elapsed value including rests when visible; otherwise null.
- distanceKm: the main workout distance converted from meters/miles to kilometers. Sum only distinct pieces whose distances are all readable; otherwise null. Do not sum split rows below a total row.
- avgHr: only a clearly labeled average heart rate. Prefer a Garmin/Strava average HR over PM5 cadence, stroke rate, rpm, max HR, or recovery values. For multiple pieces, use their duration-weighted average only when every piece's average HR is known; otherwise null.
- activityType: Concept2 RowErg is ERG; Concept2 BikeErg/cycling is CYCLE. If a Concept2 PM5 screen has an rpm column, return CYCLE, not ERG. An s/m column means strokes per minute, not rpm. Do not assume every Concept2 PM5 screen is rowing. Normalize other visible activities to RUN, SWIM, or OTHER; use null if the category alone is unclear or pieces mix activity categories.
- isSingleWorkout: true when the evidence safely supports one logged workout, including multiple distinct non-overlapping completed pieces on the same date. False when completion, date, or overlap is unresolved; separate completed pieces alone are not a reason to reject.
- reviewReason: one plain-language sentence only when completed-workout validity, date, active duration, or piece overlap requires review; otherwise null. Conflicting dates or active durations within the same piece require review, except for the conservative same-session one-second rounding rule above. Different active durations across clearly distinct pieces are expected. Missing, uncertain, or differing distance, average heart rate, or activity category alone must not require review or lower confidence; use null for an incidental field that cannot be resolved.
- confidence: confidence that the evidence supports completed non-overlapping pieces, their shared date, and their active durations, not image authenticity or the incidental distance, average heart rate, and activity category values.

Return only the requested JSON object.`;
};

type ProviderErrorCandidate = {
  status?: number;
  name?: string;
  message?: string;
  providerCode?: string | null;
  providerCodes?: string[];
  providerType?: string | null;
  provider?: "openai" | "gemini";
};

const BILLING_QUOTA_CODES = new Set([
  "insufficient_quota",
  "billing_hard_limit_reached",
  "billing_not_active",
  "billing_not_enabled",
  "account_deactivated",
  "quota_exceeded",
  "spending_limit_reached",
]);

const AUTH_INVALID_CODES = new Set([
  "invalid_api_key",
  "expired_api_key",
  "api_key_invalid",
  "api_key_expired",
  "incorrect_api_key",
  "authentication_error",
  "unauthenticated",
  "permission_denied",
]);

const BILLING_QUOTA_MESSAGE_PATTERN =
  /insufficient[_\s-]?quota|exceeded your current quota|check your plan and billing|billing(?:[_\s-]+is)?[_\s-]+(?:hard[_\s-]?limit|not[_\s-]?active|not[_\s-]?enabled|disabled|required|expired)|out of credits|insufficient credits|credit balance|payment required|spending limit|monthly spend limit/i;

const AUTH_INVALID_MESSAGE_PATTERN =
  /invalid[_\s-]?api[_\s-]?key|incorrect api key|api key (?:expired|invalid|not valid|revoked)|api_key_invalid|unauthenticated|authentication failed/i;

const readProviderErrorDetails = (
  payload: unknown,
): { code: string | null; codes: string[]; type: string | null; message: string | null } => {
  if (!payload || typeof payload !== "object") {
    return { code: null, codes: [], type: null, message: null };
  }
  const root = payload as Record<string, unknown>;
  const nested =
    root.error && typeof root.error === "object"
      ? (root.error as Record<string, unknown>)
      : root;

  const detailReasons: string[] = [];
  if (Array.isArray(nested.details)) {
    for (const detail of nested.details) {
      if (detail && typeof detail === "object") {
        const record = detail as Record<string, unknown>;
        if (typeof record.reason === "string" && record.reason.trim().length > 0) {
          detailReasons.push(record.reason.trim());
        }
      }
    }
  }
  const codeCandidates: unknown[] = [
    ...detailReasons,
    nested.code,
    nested.status,
    root.code,
  ];
  const codes = [
    ...new Set(
      codeCandidates
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim()),
    ),
  ];
  const code = codes[0] ?? null;
  const type = typeof nested.type === "string" && nested.type.trim().length > 0
    ? nested.type.trim()
    : null;
  const message =
    typeof nested.message === "string" && nested.message.trim().length > 0
      ? nested.message
      : null;

  return { code, codes, type, message };
};

const parseProviderErrorResponse = async (
  response: Response,
  provider: "openai" | "gemini",
): Promise<ProviderErrorCandidate> => {
  try {
    const text = await response.text();
    if (!text) return { status: response.status, provider };
    try {
      const parsed: unknown = JSON.parse(text);
      const details = readProviderErrorDetails(parsed);
      return {
        status: response.status,
        provider,
        providerCode: details.code,
        providerCodes: details.codes,
        providerType: details.type,
        message: details.message ?? undefined,
      };
    } catch {
      return { status: response.status, provider, message: text.slice(0, 500) };
    }
  } catch {
    return { status: response.status, provider };
  }
};

const extractSdkErrorCandidate = (
  error: unknown,
  provider: "openai" | "gemini",
): ProviderErrorCandidate => {
  const raw = error as {
    status?: number;
    code?: string | number;
    name?: string;
    message?: string;
  };
  let details = {
    code: null as string | null,
    codes: [] as string[],
    type: null as string | null,
    message: raw?.message ?? null,
  };
  if (typeof raw?.message === "string" && raw.message.trim().startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(raw.message);
      const nested = readProviderErrorDetails(parsed);
      details = {
        code: nested.code,
        codes: nested.codes,
        type: nested.type,
        message: nested.message ?? raw.message,
      };
    } catch {
      // Keep raw message for pattern matching only; never expose to users.
    }
  }
  const topCode = typeof raw?.code === "string" ? raw.code.trim() : null;
  const providerCodes = [
    ...new Set([
      ...details.codes,
      ...(topCode ? [topCode] : []),
    ]),
  ];
  return {
    status: typeof raw?.status === "number" ? raw.status : undefined,
    name: typeof raw?.name === "string" ? raw.name : undefined,
    message: details.message ?? undefined,
    providerCode: details.code ?? topCode,
    providerCodes,
    providerType: details.type,
    provider,
  };
};

const logProviderFailure = (
  candidate: ProviderErrorCandidate,
  classified: ProofExtractionError,
) => {
  console.warn("[proof-extraction] provider failure", {
    provider: candidate.provider ?? "unknown",
    status: candidate.status ?? null,
    failureCode: classified.code,
    providerErrorCode: candidate.providerCode ?? candidate.providerType ?? null,
    retryable: classified.retryable,
  });
};

const classifyProviderError = (
  error: unknown,
  provider?: "openai" | "gemini",
) => {
  if (error instanceof ProofExtractionError) return error;

  const candidate: ProviderErrorCandidate =
    error && typeof error === "object" && "providerCode" in error
      ? (error as ProviderErrorCandidate)
      : extractSdkErrorCandidate(error, provider ?? "openai");

  const normalizedCodes = [
    ...(candidate.providerCodes ?? []),
    ...(candidate.providerCode ? [candidate.providerCode] : []),
    ...(candidate.providerType ? [candidate.providerType] : []),
  ].map((item) => item.toLowerCase());
  const message = candidate.message ?? "";

  let classified: ProofExtractionError;

  if (
    candidate.name === "AbortError" ||
    candidate.name === "TimeoutError" ||
    /timeout/i.test(message)
  ) {
    classified = new ProofExtractionError(
      "timeout",
      "Automatic photo checking took too long and will retry.",
      true,
    );
  } else if (
    candidate.status === 402 ||
    normalizedCodes.some((code) => BILLING_QUOTA_CODES.has(code)) ||
    BILLING_QUOTA_MESSAGE_PATTERN.test(message)
  ) {
    classified = new ProofExtractionError(
      "billing-quota",
      "Automatic photo checking is temporarily unavailable. This workout has been sent for manual review.",
      false,
    );
  } else if (
    candidate.status === 401 ||
    candidate.status === 403 ||
    normalizedCodes.some((code) => AUTH_INVALID_CODES.has(code)) ||
    AUTH_INVALID_MESSAGE_PATTERN.test(message)
  ) {
    classified = new ProofExtractionError(
      "auth-invalid",
      "Automatic photo checking is temporarily unavailable. This workout has been sent for manual review.",
      false,
    );
  } else if (candidate.status === 429) {
    classified = new ProofExtractionError(
      "rate-limited",
      "Automatic photo checking is busy and will retry shortly.",
      true,
    );
  } else if (candidate.status && candidate.status >= 400 && candidate.status < 500) {
    classified = new ProofExtractionError(
      "configuration",
      "Automatic photo checking is temporarily unavailable. This workout has been sent for manual review.",
      false,
    );
  } else {
    classified = new ProofExtractionError(
      "provider-unavailable",
      "Automatic photo checking is temporarily unavailable and will retry.",
      true,
    );
  }

  logProviderFailure(candidate, classified);
  return classified;
};

const getImageMimeTypes = (imageBuffers: Buffer[]) => {
  if (imageBuffers.length === 0) {
    throw new ProofExtractionError(
      "invalid-image",
      "At least one workout photo is required.",
      false,
    );
  }

  return imageBuffers.map(detectImageMimeType);
};

const parseExtractionResult = (text: string, imageBuffers: Buffer[]): EvidenceExtractionResult => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProofExtractionError(
      "invalid-response",
      "The photo check returned an unreadable result and needs manual review.",
      false,
    );
  }

  const parsed = RawExtractionSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ProofExtractionError(
      "invalid-response",
      "The photo check returned incomplete data and needs manual review.",
      false,
    );
  }

  const { pieces } = parsed.data;
  const imageIndices = pieces.flatMap((piece) => piece.imageIndices);
  if (
    imageIndices.length !== imageBuffers.length ||
    new Set(imageIndices).size !== imageBuffers.length ||
    imageIndices.some((index) => index > imageBuffers.length)
  ) {
    throw new ProofExtractionError(
      "invalid-response",
      "The photo check could not associate every image with one workout piece and needs manual review.",
      false,
    );
  }

  let reviewReason: string | null = null;
  const imageOwners = new Map<string, number>();
  pieces.forEach((piece, pieceIndex) => {
    for (const imageIndex of piece.imageIndices) {
      const hash = createHash("sha256").update(imageBuffers[imageIndex - 1]).digest("hex");
      if (imageOwners.has(hash) && imageOwners.get(hash) !== pieceIndex) {
        reviewReason = "The same photo was counted as more than one workout piece.";
      }
      imageOwners.set(hash, pieceIndex);
    }
  });

  const date = pieces.every((piece) =>
    piece.date !== null && toZonedDateTime(piece.date).toISODate() === piece.date && piece.date === pieces[0].date,
  ) ? pieces[0].date : null;
  if (date === null) reviewReason ??= "The photos do not establish the same workout date for every piece.";

  let durationSeconds: number | null = 0;
  let elapsedSeconds: number | null = 0;
  for (const piece of pieces) {
    if (
      piece.durationSeconds === null ||
      (piece.elapsedSeconds !== null && piece.durationSeconds > piece.elapsedSeconds + 1)
    ) {
      durationSeconds = null;
      reviewReason ??= "The photos do not establish active work time for every piece.";
    } else if (durationSeconds !== null) {
      durationSeconds += piece.elapsedSeconds === null
        ? piece.durationSeconds
        : Math.min(piece.durationSeconds, piece.elapsedSeconds);
    }
    elapsedSeconds = elapsedSeconds === null || piece.elapsedSeconds === null
      ? null
      : elapsedSeconds + piece.elapsedSeconds;
  }
  if (durationSeconds !== null && durationSeconds > 24 * 60 * 60) {
    reviewReason ??= "The workout pieces exceed the active time possible in one day.";
  }
  if (reviewReason !== null) durationSeconds = null;
  if (elapsedSeconds !== null && elapsedSeconds > 24 * 60 * 60) elapsedSeconds = null;

  return EvidenceExtractionResultSchema.parse({
    activityType: parsed.data.activityType,
    date,
    durationSeconds,
    elapsedSeconds,
    minutes: durationSeconds === null ? null : Math.floor(durationSeconds / 60),
    distance: parsed.data.distanceKm,
    avgHr: parsed.data.avgHr,
    confidence: parsed.data.confidence,
    isSingleWorkout: parsed.data.isSingleWorkout && reviewReason === null,
    reviewReason: parsed.data.reviewReason ?? reviewReason,
    sourceTypes: [...new Set(parsed.data.sourceTypes)],
  });
};

const OpenAIResponseSchema = z.object({
  status: z.literal("completed"),
  error: z.null().optional(),
  incomplete_details: z.null().optional(),
  model: z.string().optional(),
  output: z.array(z.union([
    z.object({
      type: z.literal("message"),
      role: z.literal("assistant"),
      status: z.literal("completed"),
      content: z.array(z.object({
        type: z.literal("output_text"),
        text: z.string(),
      })).min(1),
    }),
    z.object({ type: z.literal("reasoning") }),
  ])),
  usage: z.object({
    input_tokens: z.number().int().nonnegative(),
    output_tokens: z.number().int().nonnegative(),
    input_tokens_details: z.object({
      cached_tokens: z.number().int().nonnegative().optional(),
      cache_write_tokens: z.number().int().nonnegative().optional(),
    }).nullish(),
    output_tokens_details: z.object({
      reasoning_tokens: z.number().int().nonnegative().optional(),
    }).nullish(),
  }).nullish(),
});

type ExtractionOptions = { referenceDate?: Date; model?: string };

export const extractProof = async (
  imageBuffer: Buffer,
  options?: ExtractionOptions,
) => extractProofBatch([imageBuffer], options);

export const extractProofBatch = async (
  imageBuffers: Buffer[],
  options: ExtractionOptions = {},
): Promise<ProofExtractionResponse> => {
  const provider = process.env.PROOF_EXTRACTION_PROVIDER ?? EXTRACTION_PROVIDER;
  if (provider === "gemini") return extractProofWithGeminiBatch(imageBuffers, options);
  if (provider !== "openai") {
    throw new ProofExtractionError(
      "configuration",
      "Automatic photo checking is temporarily unavailable.",
      false,
    );
  }

  const mimeTypes = getImageMimeTypes(imageBuffers);
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new ProofExtractionError(
      "configuration",
      "Automatic photo checking is temporarily unavailable. This workout has been sent for manual review.",
      false,
    );
  }

  const referenceDate = options.referenceDate ?? nowInZone().toJSDate();
  const model =
    options.model?.trim() ||
    process.env.OPENAI_MODEL?.trim() ||
    DEFAULT_EXTRACTION_MODEL;
  const startedAt = Date.now();
  let responseBody: unknown;
  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(EXTRACTION_TIMEOUT_MS),
      body: JSON.stringify({
        model,
        store: false,
        service_tier: "default",
        reasoning: { effort: "low" },
        input: [{
          role: "user",
          content: [
            { type: "input_text", text: buildPrompt(referenceDate) },
            ...imageBuffers.map((imageBuffer, index) => ({
              type: "input_image",
              image_url: `data:${mimeTypes[index]};base64,${imageBuffer.toString("base64")}`,
              detail: "high",
            })),
          ],
        }],
        text: {
          format: {
            type: "json_schema",
            name: "workout_proof",
            strict: true,
            schema: responseJsonSchema,
          },
        },
        max_output_tokens: 2000,
      }),
    });
    if (!response.ok) {
      throw classifyProviderError(
        await parseProviderErrorResponse(response, "openai"),
        "openai",
      );
    }
    responseBody = await response.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new ProofExtractionError(
        "invalid-response",
        "The photo check returned an unreadable result and needs manual review.",
        false,
      );
    }
    throw classifyProviderError(error, "openai");
  }

  const parsed = OpenAIResponseSchema.safeParse(responseBody);
  if (!parsed.success) {
    throw new ProofExtractionError(
      "invalid-response",
      "The photo check did not return a complete result and needs manual review.",
      false,
    );
  }
  const response = parsed.data;
  const text = response.output
    .flatMap((item) => item.type === "message" ? item.content.map((part) => part.text) : [])
    .join("");

  return {
    ...parseExtractionResult(text, imageBuffers),
    metadata: {
      provider: "openai",
      model,
      modelVersion: response.model ?? null,
      promptVersion: EXTRACTION_PROMPT_VERSION,
      schemaVersion: EXTRACTION_SCHEMA_VERSION,
      durationMs: Date.now() - startedAt,
      inputTokens: response.usage?.input_tokens ?? null,
      outputTokens: response.usage?.output_tokens ?? null,
      cachedInputTokens: response.usage?.input_tokens_details?.cached_tokens ?? null,
      cacheWriteTokens: response.usage?.input_tokens_details?.cache_write_tokens ?? null,
      reasoningTokens: response.usage?.output_tokens_details?.reasoning_tokens ?? null,
    },
  };
};

export const extractProofWithGemini = async (
  imageBuffer: Buffer,
  options?: ExtractionOptions,
) => extractProofWithGeminiBatch([imageBuffer], options);

export const extractProofWithGeminiBatch = async (
  imageBuffers: Buffer[],
  options: ExtractionOptions = {},
): Promise<ProofExtractionResponse> => {
  const mimeTypes = getImageMimeTypes(imageBuffers);
  const referenceDate = options.referenceDate ?? nowInZone().toJSDate();
  const model =
    options.model?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    DEFAULT_GEMINI_EXTRACTION_MODEL;
  const startedAt = Date.now();

  let response;
  try {
    response = await getGenAI().models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            { text: buildPrompt(referenceDate) },
            ...imageBuffers.map((imageBuffer, index) => ({
              inlineData: {
                data: imageBuffer.toString("base64"),
                mimeType: mimeTypes[index],
              },
            })),
          ],
        },
      ],
      config: {
        httpOptions: { timeout: EXTRACTION_TIMEOUT_MS },
        responseMimeType: "application/json",
        responseJsonSchema,
        maxOutputTokens: 2000,
        temperature: 0,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
  } catch (error) {
    throw classifyProviderError(error, "gemini");
  }

  return {
    ...parseExtractionResult(response.text ?? "", imageBuffers),
    metadata: {
      provider: "gemini",
      model,
      modelVersion: response.modelVersion ?? null,
      promptVersion: EXTRACTION_PROMPT_VERSION,
      schemaVersion: EXTRACTION_SCHEMA_VERSION,
      durationMs: Date.now() - startedAt,
      inputTokens: response.usageMetadata?.promptTokenCount ?? null,
      outputTokens: response.usageMetadata?.candidatesTokenCount ?? null,
    },
  };
};
