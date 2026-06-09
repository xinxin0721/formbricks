"use client";

import { parse } from "csv-parse/sync";
import { ArrowUpFromLineIcon, Loader2Icon } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import type { TFeedbackSourceFieldMapping } from "@formbricks/types/feedback-source";
import type { TImportRowError } from "@/lib/feedback-source/import";
import { importCsvDataAction } from "@/lib/feedback-source/actions";
import {
  formatCsvMissingMappedSourceColumns,
  getMissingCsvMappedSourceColumns,
  getMissingRequiredCsvSourceColumns,
} from "@/lib/feedback-source/utils";
import { getFormattedErrorMessage } from "@/lib/utils/helper";
import { Alert } from "@/modules/ui/components/alert";
import { Badge } from "@/modules/ui/components/badge";
import { Button } from "@/modules/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/modules/ui/components/dialog";
import { createFeedbackCSVDataSchema, getTranslatedFeedbackSourceError } from "../types";
import { validateCsvFile } from "../utils";

interface CsvImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  feedbackSourceId: string;
  workspaceId: string;
  fieldMappings: TFeedbackSourceFieldMapping[];
  onOpenEditFeedbackSource?: () => void;
}

const MAX_DISPLAYED_ERRORS = 50;

const ERROR_REASON_I18N_MAP: Record<string, string> = {
  field_type_missing: "workspace.unify.csv_import_error_reason_field_type_missing",
  field_type_invalid: "workspace.unify.csv_import_error_reason_field_type_invalid",
  field_id_missing: "workspace.unify.csv_import_error_reason_field_id_missing",
  submission_id_missing: "workspace.unify.csv_import_error_reason_submission_id_missing",
  response_value_route_failed: "workspace.unify.csv_import_error_reason_response_value_route_failed",
  type_conversion_failed: "workspace.unify.csv_import_error_reason_type_conversion_failed",
  hub_rejected: "workspace.unify.csv_import_error_reason_hub_rejected",
};

interface ImportErrorsDisplayProps {
  errors: TImportRowError[];
  t: (key: string, params?: Record<string, string | number>) => string;
}

const ImportErrorsDisplay = ({ errors, t }: ImportErrorsDisplayProps) => {
  const displayed = errors.slice(0, MAX_DISPLAYED_ERRORS);
  const truncated = errors.length > MAX_DISPLAYED_ERRORS;

  return (
    <div className="rounded-lg border border-red-200 bg-red-50">
      <div className="border-b border-red-200 px-4 py-2">
        <p className="text-sm font-medium text-red-800">{t("workspace.unify.csv_import_errors_title")}</p>
      </div>
      <div className="max-h-48 overflow-y-auto px-4 py-2">
        <ul className="space-y-1">
          {displayed.map((error, idx) => (
            <li key={idx} className="text-xs text-red-700">
              <span className="font-medium">
                {t("workspace.unify.csv_import_error_row", { row: error.rowIndex + 1 })}
              </span>
              {" — "}
              <span className="font-mono">{error.field}</span>:{" "}
              <span>{t(ERROR_REASON_I18N_MAP[error.reason] ?? error.reason)}</span>
              {error.message && <span className="text-red-500"> ({error.message})</span>}
            </li>
          ))}
        </ul>
        {truncated && (
          <p className="mt-2 text-xs font-medium text-red-600">
            {t("workspace.unify.csv_import_errors_truncated", {
              shown: MAX_DISPLAYED_ERRORS,
              total: errors.length,
            })}
          </p>
        )}
      </div>
    </div>
  );
};

export function CsvImportModal({
  open,
  onOpenChange,
  feedbackSourceId,
  workspaceId,
  fieldMappings,
  onOpenEditFeedbackSource,
}: CsvImportModalProps) {
  const { t } = useTranslation();
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [rowCount, setRowCount] = useState(0);
  const [parsedData, setParsedData] = useState<Record<string, string>[]>([]);
  const [csvError, setCsvError] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [importErrors, setImportErrors] = useState<TImportRowError[]>([]);

  const processCSVFile = (file: File) => {
    setCsvError("");

    const validateCSVFileResult = validateCsvFile(file, t);

    if (!validateCSVFileResult.valid) {
      setCsvError(validateCSVFileResult.error);
      return;
    }

    file
      .text()
      .then((csv) => {
        const records = parse(csv, { columns: true, skip_empty_lines: true });
        const result = createFeedbackCSVDataSchema(t).safeParse(records);

        if (!result.success) {
          setCsvError(result.error.issues[0].message);
          return;
        }

        const missingMappedColumns = getMissingCsvMappedSourceColumns(
          fieldMappings,
          Object.keys(result.data[0] ?? {})
        );
        if (missingMappedColumns.length > 0) {
          const missingRequiredSourceColumns = getMissingRequiredCsvSourceColumns(
            fieldMappings,
            Object.keys(result.data[0] ?? {})
          );
          const missingSourceColumns =
            missingRequiredSourceColumns.length > 0
              ? missingRequiredSourceColumns.join(", ")
              : [...new Set(missingMappedColumns.map(({ sourceFieldId }) => sourceFieldId))].join(", ");

          setCsvError(
            t("workspace.unify.csv_saved_mapping_missing_columns", {
              columns: missingSourceColumns,
              mappings: formatCsvMissingMappedSourceColumns(missingMappedColumns),
            })
          );
          return;
        }

        setCsvFile(file);
        setParsedData(result.data);
        setRowCount(result.data.length);
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : t("common.failed_to_parse_csv");
        setCsvError(message);
      });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target?.files?.[0];
    if (file) processCSVFile(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer.files[0];
    if (file) processCSVFile(file);
  };

  const handleImport = async () => {
    if (parsedData.length === 0) return;

    setIsImporting(true);
    setImportErrors([]);
    const result = await importCsvDataAction({ feedbackSourceId, workspaceId, csvData: parsedData });
    setIsImporting(false);

    if (result?.data) {
      const errors = result.data.errors ?? [];
      toast.success(
        t("workspace.unify.csv_import_complete", {
          successes: result.data.successes,
          failures: result.data.failures,
          skipped: result.data.skipped,
        })
      );

      if (errors.length > 0) {
        setImportErrors(errors);
        // Don't close the modal — let user see the errors
      } else {
        setCsvFile(null);
        setParsedData([]);
        setRowCount(0);
        onOpenChange(false);
      }
    } else {
      toast.error(getTranslatedFeedbackSourceError(getFormattedErrorMessage(result), t));
    }
  };

  const handleClear = () => {
    setCsvFile(null);
    setParsedData([]);
    setRowCount(0);
    setCsvError("");
    setImportErrors([]);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("workspace.unify.import_csv_data")}</DialogTitle>
          <DialogDescription>{t("workspace.unify.upload_csv_data_description")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
            {t("workspace.unify.csv_import_duplicate_warning")}
          </p>

          {csvError && (
            <Alert variant="error" size="small">
              {csvError}
            </Alert>
          )}

          {importErrors.length > 0 && <ImportErrorsDisplay errors={importErrors} t={t} />}

          {csvFile ? (
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-slate-800">{csvFile.name}</span>
                <Badge text={`${rowCount} rows`} type="gray" size="tiny" />
              </div>
              <Button variant="secondary" size="sm" onClick={handleClear} disabled={isImporting}>
                {t("workspace.unify.change_file")}
              </Button>
            </div>
          ) : (
            <div className="rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-6">
              <label
                htmlFor="csv-import-upload"
                className="flex cursor-pointer flex-col items-center justify-center"
                onDragOver={handleDragOver}
                onDrop={handleDrop}>
                <ArrowUpFromLineIcon className="size-8 text-slate-400" />
                <p className="mt-2 text-sm text-slate-600">
                  <span className="font-semibold">{t("workspace.unify.click_to_upload")}</span>{" "}
                  {t("workspace.unify.or_drag_and_drop")}
                </p>
                <p className="mt-1 text-xs text-slate-400">{t("workspace.unify.csv_files_only")}</p>
                <input
                  type="file"
                  id="csv-import-upload"
                  accept=".csv"
                  className="hidden"
                  onChange={handleFileUpload}
                />
              </label>
            </div>
          )}
        </div>

        <DialogFooter>
          {onOpenEditFeedbackSource && (
            <Button
              variant="secondary"
              onClick={() => {
                onOpenChange(false);
                onOpenEditFeedbackSource();
              }}>
              {t("workspace.unify.edit_csv_mapping")}
            </Button>
          )}
          <Button onClick={handleImport} disabled={parsedData.length === 0 || isImporting}>
            {isImporting ? (
              <>
                <Loader2Icon className="mr-2 size-4 animate-spin" />
                {t("workspace.unify.importing_data")}
              </>
            ) : (
              t("workspace.unify.import_rows", { count: rowCount })
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
