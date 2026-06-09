export type TImportRowErrorReason =
  | "invalid_field_type"
  | "invalid_response_value_routing"
  | "missing_field_id"
  | "missing_field_type"
  | "missing_tenant_id"
  | "missing_submission_id";

export interface TImportRowError {
  row: number;
  field: string;
  reason: TImportRowErrorReason;
}

export const MAX_ROW_ERRORS = 50;

export type TImportResult = {
  successes: number;
  failures: number;
  skipped: number;
  rowErrors?: TImportRowError[];
  totalRowErrors?: number;
};
