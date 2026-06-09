import "server-only";
import { InvalidInputError } from "@formbricks/types/errors";
import { TFeedbackSourceWithMappings } from "@formbricks/types/feedback-source";
import { CSV_IMPORT_MISSING_COLUMNS_ERROR_CODE } from "@/modules/ee/unify-feedback/sources/types";
import { createFeedbackRecordsBatch } from "@/modules/hub";
import { TImportResult, TImportRowError, TImportRowErrorReason } from "./import";
import { transformCsvRowsToFeedbackRecordsWithErrors } from "./csv-transform";
import {
  formatMissingRequiredCsvFieldMappingsMessage,
  getMissingCsvMappedSourceColumns,
  getMissingRequiredCsvFieldMappings,
} from "./utils";

const CSV_BATCH_SIZE = 50;

export const importCsvData = async (
  feedbackSource: TFeedbackSourceWithMappings,
  csvRows: Record<string, string>[]
): Promise<TImportResult> => {
  if (feedbackSource.type !== "csv") {
    throw new InvalidInputError("CSV import is only supported for CSV feedbackSources");
  }

  if (feedbackSource.fieldMappings.length === 0) {
    throw new InvalidInputError("FeedbackSource has no field mappings configured");
  }

  const missingMappedColumns = getMissingCsvMappedSourceColumns(
    feedbackSource.fieldMappings,
    Object.keys(csvRows[0] ?? {})
  );
  if (missingMappedColumns.length > 0) {
    throw new InvalidInputError(CSV_IMPORT_MISSING_COLUMNS_ERROR_CODE);
  }

  const missing = getMissingRequiredCsvFieldMappings(feedbackSource.fieldMappings);
  if (missing.length > 0) {
    throw new InvalidInputError(formatMissingRequiredCsvFieldMappingsMessage());
  }

  const { records, skipped: transformSkipped, errors: transformErrors } = transformCsvRowsToFeedbackRecordsWithErrors(
    csvRows,
    feedbackSource.fieldMappings,
    feedbackSource.feedbackDirectoryId
  );

  let successes = 0;
  let failures = 0;
  let skipped = transformSkipped;
  const errors: TImportRowError[] = [...transformErrors];

  for (let i = 0; i < records.length; i += CSV_BATCH_SIZE) {
    const batch = records.slice(i, i + CSV_BATCH_SIZE);
    // Strip _rowIndex before sending to Hub API
    const cleanBatch = batch.map(({ _rowIndex, ...record }) => record);
    const { results } = await createFeedbackRecordsBatch(cleanBatch);
    for (let j = 0; j < results.length; j++) {
      const result = results[j];
      const record = batch[j];
      const rowIndex = record?._rowIndex ?? -1;

      if (result.data !== null) {
        successes++;
      } else if (result.error?.status === 409) {
        // Duplicate (tenant_id, submission_id, field_id) — already imported. Treat as skipped, not failed.
        skipped++;
      } else {
        failures++;
        // Add Hub rejection error with original row index
        if (rowIndex >= 0) {
          errors.push({
            rowIndex,
            field: "hub",
            reason: TImportRowErrorReason.HUB_REJECTED,
            message: result.error?.message ?? "Hub rejected this record",
          });
        }
      }
    }
  }

  return { successes, failures, skipped, errors: errors.length > 0 ? errors : undefined };
};
