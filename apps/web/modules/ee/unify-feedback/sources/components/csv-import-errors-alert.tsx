"use client";

import { useTranslation } from "react-i18next";
import type { TImportRowError, TImportRowErrorReason } from "@/lib/feedback-source/import-types";
import { Alert } from "@/modules/ui/components/alert";
import { Badge } from "@/modules/ui/components/badge";

const ROW_ERROR_REASON_I18N_KEYS: Record<TImportRowErrorReason, string> = {
  invalid_field_type: "workspace.unify.csv_row_error_invalid_field_type",
  invalid_response_value_routing: "workspace.unify.csv_row_error_invalid_response_value_routing",
  missing_field_id: "workspace.unify.csv_row_error_missing_field_id",
  missing_field_type: "workspace.unify.csv_row_error_missing_field_type",
  missing_tenant_id: "workspace.unify.csv_row_error_missing_tenant_id",
  missing_submission_id: "workspace.unify.csv_row_error_missing_submission_id",
};

interface CsvImportErrorsAlertProps {
  rowErrors: TImportRowError[];
  totalRowErrors?: number;
}

export function CsvImportErrorsAlert({ rowErrors, totalRowErrors }: CsvImportErrorsAlertProps) {
  const { t } = useTranslation();

  if (rowErrors.length === 0) return null;

  const total = totalRowErrors ?? rowErrors.length;
  const isTruncated = total > rowErrors.length;

  return (
    <Alert variant="warning" size="small">
      <p className="mb-2 text-sm font-medium">{t("workspace.unify.csv_import_row_errors_title")}</p>
      <div className="max-h-48 space-y-1 overflow-y-auto">
        {rowErrors.map((error) => (
          <div key={`${error.row}-${error.field}`} className="flex items-center gap-2 text-xs">
            <Badge text={`Row ${error.row}`} type="gray" size="tiny" />
            <span className="font-medium">{error.field}</span>
            <span className="text-slate-500">{t(ROW_ERROR_REASON_I18N_KEYS[error.reason])}</span>
          </div>
        ))}
      </div>
      {isTruncated && (
        <p className="mt-2 text-xs text-slate-500">
          {t("workspace.unify.csv_import_row_errors_truncated", {
            shown: rowErrors.length,
            total,
          })}
        </p>
      )}
    </Alert>
  );
}
