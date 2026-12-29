import assert from "node:assert/strict";
import test from "node:test";

import {
  getEvidenceRetryDelayMs,
  MAX_EVIDENCE_EXTRACTION_ATTEMPTS,
  STALE_CHECKING_THRESHOLD_MS,
} from "../../apps/web/src/server/repositories/evidence-extraction-jobs.ts";
import {
  MAX_PROOF_EXTRACTION_JOBS_PER_RUN,
  runProofExtraction,
} from "../../apps/web/src/server/jobs/proof-extraction.ts";
import { buildReviewQueueStateFilter } from "../../apps/web/src/server/repositories/training-entries.ts";

test("retry delays stay within the five-minute recovery cadence", () => {
  const firstRetry = getEvidenceRetryDelayMs(1, "job-1");
  const secondRetry = getEvidenceRetryDelayMs(2, "job-1");

  assert.ok(firstRetry >= 60_000 && firstRetry <= 72_000);
  assert.ok(secondRetry >= 120_000 && secondRetry <= 144_000);
  assert.equal(MAX_EVIDENCE_EXTRACTION_ATTEMPTS, 3);
});

test("a scheduled drain can clear a burst larger than the old daily cap", () => {
  assert.equal(MAX_PROOF_EXTRACTION_JOBS_PER_RUN, 100);
});

test("a drain stops claiming work when its claim window is exhausted", async () => {
  const result = await runProofExtraction({
    maxJobs: MAX_PROOF_EXTRACTION_JOBS_PER_RUN,
    claimWindowMs: 0,
  });

  assert.deepEqual(result, { processed: 0, results: [] });
});

test("review queue surfaces retrying and stale checking jobs straight into NEEDS_REVIEW", () => {
  const now = new Date("2026-12-29T20:00:00.000Z");
  const expectedCutoff = new Date(now.getTime() - STALE_CHECKING_THRESHOLD_MS);

  const checkingFilter = buildReviewQueueStateFilter("CHECKING", now);
  assert.deepEqual(checkingFilter, {
    reviewedAt: null,
    validationStatus: { in: ["NOT_CHECKED", "PENDING"] },
    evidenceExtractionJob: {
      is: {
        status: { in: ["NOT_CHECKED", "PENDING", "PROCESSING"] },
        failureCode: null,
        updatedAt: { gt: expectedCutoff },
      },
    },
  });

  const needsReviewFilter = buildReviewQueueStateFilter("NEEDS_REVIEW", now);
  assert.deepEqual(needsReviewFilter, {
    reviewedAt: null,
    OR: [
      { validationStatus: "EXTRACTION_INCOMPLETE" },
      {
        validationStatus: "PENDING",
        evidenceExtractionJob: {
          is: { status: { in: ["COMPLETED", "FAILED"] } },
        },
      },
      {
        validationStatus: { in: ["NOT_CHECKED", "PENDING"] },
        evidenceExtractionJob: {
          is: {
            status: { in: ["NOT_CHECKED", "PENDING", "PROCESSING"] },
            OR: [
              { failureCode: { not: null } },
              { updatedAt: { lte: expectedCutoff } },
            ],
          },
        },
      },
      {
        validationStatus: { in: ["NOT_CHECKED", "PENDING"] },
        evidenceExtractionJob: { is: null },
      },
    ],
  });

  assert.deepEqual(buildReviewQueueStateFilter("COMPLETED", now), {
    reviewedAt: { not: null },
  });
});
