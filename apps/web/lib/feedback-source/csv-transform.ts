import {
  TFeedbackSourceFieldMapping,
  THubFieldType,
  THubTargetField,
  ZHubFieldType,
} from "@formbricks/types/feedback-source";
import { FeedbackRecordCreateParams } from "@/modules/hub";
import { MAX_ROW_ERRORS, TImportRowError, TImportRowErrorReason } from "./import-types";
import { routeResponseValueTarget } from "./utils";

const NUMERIC_FIELDS = new Set<THubTargetField>(["value_number"]);
const BOOLEAN_FIELDS = new Set<THubTargetField>(["value_boolean"]);
const TIMESTAMP_FIELDS = new Set<THubTargetField>(["collected_at", "value_date"]);
const JSON_FIELDS = new Set<THubTargetField>(["metadata"]);
const ISO_DATE_OR_TIMESTAMP_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/;

const isValidIsoDateOrTimestamp = (value: string): boolean => {
  const match = ISO_DATE_OR_TIMESTAMP_REGEX.exec(value);
  if (!match) return false;

  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

const coerceValue = (value: string, targetField: THubTargetField): string | number | boolean | undefined => {
  const trimmed = value.trim();
  if (trimmed === "") return undefined;

  if (NUMERIC_FIELDS.has(targetField)) {
    const parsed = Number.parseFloat(trimmed);
    return Number.isNaN(parsed) ? undefined : parsed;
  }

  if (BOOLEAN_FIELDS.has(targetField)) {
    const lower = trimmed.toLowerCase();
    if (lower === "true" || lower === "1" || lower === "yes") return true;
    if (lower === "false" || lower === "0" || lower === "no") return false;
    return undefined;
  }

  if (TIMESTAMP_FIELDS.has(targetField)) {
    if (!isValidIsoDateOrTimestamp(trimmed)) return undefined;
    const date = new Date(trimmed);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }

  return trimmed;
};

const resolveValue = (
  row: Record<string, string>,
  mapping: TFeedbackSourceFieldMapping,
  effectiveTargetFieldId: THubTargetField
): string | number | boolean | undefined => {
  if (mapping.staticValue) {
    if (mapping.staticValue === "$now" && TIMESTAMP_FIELDS.has(effectiveTargetFieldId)) {
      return new Date().toISOString();
    }
    return coerceValue(mapping.staticValue, effectiveTargetFieldId);
  }

  const rawValue = row[mapping.sourceFieldId];
  if (rawValue === undefined || rawValue === null) return undefined;

  return coerceValue(rawValue, effectiveTargetFieldId);
};

const resolveFieldTypeForRow = (
  row: Record<string, string>,
  mappings: TFeedbackSourceFieldMapping[]
): THubFieldType | null => {
  const mapping = mappings.find((m) => m.targetFieldId === "field_type");
  if (!mapping) return null;

  const raw = mapping.staticValue ?? row[mapping.sourceFieldId];
  if (!raw) return null;

  const parsed = ZHubFieldType.safeParse(raw.trim());
  return parsed.success ? parsed.data : null;
};

/**
 * Transform a single CSV row into a FeedbackRecord using field mappings.
 *
 * Returns null if field_id, field_type, tenant_id, or submission_id are missing.
 * IMPORTANT: If you add or reorder a `return null` here, update diagnoseCsvRowError to match.
 */
export const transformCsvRowToFeedbackRecord = (
  row: Record<string, string>,
  mappings: TFeedbackSourceFieldMapping[],
  tenantId?: string
): FeedbackRecordCreateParams | null => {
  const record: Record<string, string | number | boolean | Record<string, unknown> | undefined> = {};

  const safeMappings = mappings.filter(
    (m) => m.targetFieldId !== "tenant_id" && m.targetFieldId !== "source_type"
  );
  record.source_type = "csv";

  const fieldType = resolveFieldTypeForRow(row, safeMappings);
  if (!fieldType) return null;

  for (const mapping of safeMappings) {
    let effectiveTargetFieldId: THubTargetField;
    if (mapping.targetFieldId === "response_value") {
      try {
        effectiveTargetFieldId = routeResponseValueTarget(fieldType);
      } catch {
        return null;
      }
    } else {
      effectiveTargetFieldId = mapping.targetFieldId;
    }

    const value = resolveValue(row, mapping, effectiveTargetFieldId);
    if (value === undefined) continue;

    if (JSON_FIELDS.has(effectiveTargetFieldId)) {
      try {
        record[effectiveTargetFieldId] = typeof value === "string" ? JSON.parse(value) : value;
      } catch {
        record[effectiveTargetFieldId] = { raw: value };
      }
    } else {
      record[effectiveTargetFieldId] = value;
    }
  }

  if (!record.source_type || !record.field_id || !record.field_type) {
    return null;
  }

  if (tenantId && !record.tenant_id) {
    record.tenant_id = tenantId;
  }

  if (!record.tenant_id) {
    return null;
  }

  if (!record.submission_id) {
    return null;
  }

  return record as unknown as FeedbackRecordCreateParams;
};

/**
 * Diagnose WHY a CSV row was rejected by transformCsvRowToFeedbackRecord.
 * Mirrors the rejection order of transformCsvRowToFeedbackRecord exactly.
 * Only called on rows where transformCsvRowToFeedbackRecord returned null.
 */
export const diagnoseCsvRowError = (
  row: Record<string, string>,
  mappings: TFeedbackSourceFieldMapping[],
  tenantId?: string
): { field: string; reason: TImportRowErrorReason } => {
  const safeMappings = mappings.filter(
    (m) => m.targetFieldId !== "tenant_id" && m.targetFieldId !== "source_type"
  );

  const fieldType = resolveFieldTypeForRow(row, safeMappings);
  if (!fieldType) {
    return { field: "field_type", reason: "invalid_field_type" };
  }

  const hasResponseValueMapping = safeMappings.some((m) => m.targetFieldId === "response_value");
  if (hasResponseValueMapping) {
    try {
      routeResponseValueTarget(fieldType);
    } catch {
      return { field: "response_value", reason: "invalid_response_value_routing" };
    }
  }

  const record: Record<string, unknown> = {};
  record.source_type = "csv";
  for (const mapping of safeMappings) {
    let effectiveTargetFieldId: THubTargetField;
    if (mapping.targetFieldId === "response_value") {
      effectiveTargetFieldId = routeResponseValueTarget(fieldType);
    } else {
      effectiveTargetFieldId = mapping.targetFieldId;
    }
    const value = resolveValue(row, mapping, effectiveTargetFieldId);
    if (value !== undefined) {
      record[effectiveTargetFieldId] = value;
    }
  }

  if (!record.field_id) return { field: "field_id", reason: "missing_field_id" };
  if (!record.field_type) return { field: "field_type", reason: "missing_field_type" };

  if (tenantId && !record.tenant_id) {
    record.tenant_id = tenantId;
  }
  if (!record.tenant_id) return { field: "tenant_id", reason: "missing_tenant_id" };
  if (!record.submission_id) return { field: "submission_id", reason: "missing_submission_id" };

  return { field: "unknown", reason: "missing_field_id" };
};

/**
 * Transform multiple CSV rows into FeedbackRecords.
 * Returns the successfully transformed records, a count of skipped rows,
 * and detailed error info for skipped rows (capped at MAX_ROW_ERRORS).
 */
export const transformCsvRowsToFeedbackRecords = (
  rows: Record<string, string>[],
  mappings: TFeedbackSourceFieldMapping[],
  tenantId?: string
): { records: FeedbackRecordCreateParams[]; skipped: number; rowErrors: TImportRowError[] } => {
  const records: FeedbackRecordCreateParams[] = [];
  const rowErrors: TImportRowError[] = [];
  let skipped = 0;

  for (let i = 0; i < rows.length; i++) {
    const record = transformCsvRowToFeedbackRecord(rows[i], mappings, tenantId);
    if (record) {
      records.push(record);
    } else {
      skipped++;
      if (rowErrors.length < MAX_ROW_ERRORS) {
        const { field, reason } = diagnoseCsvRowError(rows[i], mappings, tenantId);
        rowErrors.push({ row: i + 1, field, reason });
      }
    }
  }

  return { records, skipped, rowErrors };
};
