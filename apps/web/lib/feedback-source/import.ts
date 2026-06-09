import "server-only";
import { InvalidInputError } from "@formbricks/types/errors";
import {
  TFeedbackSourceFormbricksMapping,
  TFeedbackSourceWithMappings,
} from "@formbricks/types/feedback-source";
import { TSurvey } from "@formbricks/types/surveys/types";
import { createFeedbackRecordsBatch } from "@/modules/hub";
import { getResponses } from "../response/service";
import { transformResponseToFeedbackRecords } from "./transform";

const IMPORT_BATCH_SIZE = 50;

export const TImportRowErrorReason = {
  FIELD_TYPE_MISSING: "field_type_missing",
  FIELD_TYPE_INVALID: "field_type_invalid",
  FIELD_ID_MISSING: "field_id_missing",
  SUBMISSION_ID_MISSING: "submission_id_missing",
  RESPONSE_VALUE_ROUTE_FAILED: "response_value_route_failed",
  TYPE_CONVERSION_FAILED: "type_conversion_failed",
  HUB_REJECTED: "hub_rejected",
} as const;

export type TImportRowErrorReason = (typeof TImportRowErrorReason)[keyof typeof TImportRowErrorReason];

export interface TImportRowError {
  rowIndex: number;
  field: string;
  reason: TImportRowErrorReason;
  message?: string;
}

export type TImportResult = {
  successes: number;
  failures: number;
  skipped: number;
  errors?: TImportRowError[];
};

const processBatch = async (
  responses: Awaited<ReturnType<typeof getResponses>>,
  survey: TSurvey,
  mappings: TFeedbackSourceFormbricksMapping[],
  tenantId: string
): Promise<TImportResult> => {
  let successes = 0;
  let failures = 0;
  let duplicates = 0;
  const expectedRecords = responses.length * mappings.length;

  const allRecords = responses.flatMap((response) =>
    transformResponseToFeedbackRecords(response, survey, mappings, tenantId)
  );

  if (allRecords.length > 0) {
    const { results } = await createFeedbackRecordsBatch(allRecords);
    successes = results.filter((r) => r.data !== null).length;
    duplicates = results.filter((r) => r.error?.status === 409).length;
    failures = results.filter((r) => r.error !== null && r.error.status !== 409).length;
  }

  const unmappedSkipped = expectedRecords - allRecords.length;
  return { successes, failures, skipped: unmappedSkipped + duplicates };
};

export const importHistoricalResponses = async (
  feedbackSource: TFeedbackSourceWithMappings,
  survey: TSurvey
): Promise<TImportResult> => {
  if (feedbackSource.type !== "formbricks_survey") {
    throw new InvalidInputError("Historical import is only supported for Formbricks feedbackSources");
  }

  let successes = 0;
  let failures = 0;
  let skipped = 0;
  let offset = 0;

  while (true) {
    const responses = await getResponses(survey.id, IMPORT_BATCH_SIZE, offset);
    if (responses.length === 0) break;

    const batch = await processBatch(
      responses,
      survey,
      feedbackSource.formbricksMappings,
      feedbackSource.feedbackDirectoryId
    );
    successes += batch.successes;
    failures += batch.failures;
    skipped += batch.skipped;

    if (responses.length < IMPORT_BATCH_SIZE) break;
    offset += IMPORT_BATCH_SIZE;
  }

  return { successes, failures, skipped };
};
