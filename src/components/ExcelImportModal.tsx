"use client";

import React, { useState } from "react";
import * as XLSX from "xlsx";
import { FileSpreadsheet, Upload, X, CheckCircle2 } from "lucide-react";
import type { CustomFieldDefinition } from "@/types/survey";

interface ExcelImportModalProps {
  open: boolean;
  customFields: CustomFieldDefinition[];
  onClose: () => void;
  onImported: () => Promise<void>;
}

const CORE_TARGET_FIELDS = [
  { value: "", label: "— Ignore Column —" },
  { value: "reportRefNumber", label: "Report Ref Number (Unique) *" },
  { value: "vehicleNo", label: "Vehicle No *" },
  { value: "insuredName", label: "Insured Name *" },
  { value: "insuredPhoneNo", label: "Insured Phone No" },
  { value: "dateOfAssignment", label: "Date of Assignment" },
  { value: "makeOfVehicle", label: "Make of Vehicle" },
  { value: "garageName", label: "Garage Name" },
  { value: "claimNumber", label: "Claim Number" },
  { value: "insuranceCompany", label: "Insurance Company" },
  { value: "dateOfSurvey", label: "Date of Survey" },
  { value: "statusOfReport", label: "Status of Report" },
  { value: "surveyFees", label: "Survey Fees" },
  { value: "reportSubmitDate", label: "Report Submit Date" },
  { value: "additionalInfo", label: "Additional Info" },
];

function guessTargetField(header: string): string {
  const h = header.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (h.includes("ref") || h.includes("reportno")) return "reportRefNumber";
  if (h.includes("vehicle") && h.includes("no")) return "vehicleNo";
  if (h.includes("regno") || h === "vehiclenumber") return "vehicleNo";
  if (h.includes("insuredname") || h === "insured") return "insuredName";
  if (h.includes("phone") || h.includes("mobile")) return "insuredPhoneNo";
  if (h.includes("assignment") || h.includes("assigneddate")) return "dateOfAssignment";
  if (h.includes("make") || h.includes("model")) return "makeOfVehicle";
  if (h.includes("garage") || h.includes("workshop")) return "garageName";
  if (h.includes("claim")) return "claimNumber";
  if (h.includes("insurance") || h.includes("insurer") || h.includes("company")) return "insuranceCompany";
  if (h.includes("dateofsurvey") || h.includes("surveydate")) return "dateOfSurvey";
  if (h.includes("status")) return "statusOfReport";
  if (h.includes("fee")) return "surveyFees";
  if (h.includes("submit")) return "reportSubmitDate";
  if (h.includes("additional") || h.includes("remark") || h.includes("note")) return "additionalInfo";
  return "";
}

export function ExcelImportModal({
  open,
  customFields,
  onClose,
  onImported,
}: ExcelImportModalProps) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{
    createdCount: number;
    updatedCount: number;
    errors: string[];
  } | null>(null);

  if (!open) return null;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResult(null);

    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const parsed = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });
    setRows(parsed);

    const cols = parsed.length > 0 ? Object.keys(parsed[0]) : [];
    setHeaders(cols);

    const initialMap: Record<string, string> = {};
    for (const col of cols) {
      initialMap[col] = guessTargetField(col);
    }
    setMapping(initialMap);
  }

  function downloadSampleTemplate() {
    const sample = [
      {
        "Report Ref #": "nic26-991",
        "Vehicle No": "DL1CR9901",
        "Insured Name": "Rohan Kapoor",
        "Insured Phone": "9810011223",
        "Date of Assignment": "2026-12-01",
        "Make of Vehicle": "Hyundai Creta SX",
        "Garage Name": "Elroy Hyundai",
        "Claim Number": "NIC-CLM-99102",
        "Insurance Company": "National Insurance Co.",
        "Date of Survey": "2026-12-03",
        Status: "IN_PROGRESS",
        "Survey Fees": 5500,
        "Report Submit Date": "",
        "Additional Info": "Imported from legacy Survey Management sheet",
      },
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sample);
    XLSX.utils.book_append_sheet(wb, ws, "LegacyImportTemplate");
    XLSX.writeFile(wb, "surveyops-import-template.xlsx");
  }

  async function handleImport() {
    setImporting(true);
    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows, mapping }),
      });
      const data = await res.json();
      if (res.ok) {
        setResult(data);
        await onImported();
      }
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Legacy Excel / CSV Migration Importer
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#64748B] hover:text-[#0F172A] p-1 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="flex items-center justify-between gap-3 p-3.5 bg-[#F8FAFC] border border-dashed border-slate-300 rounded-lg">
            <div>
              <p className="text-xs font-medium text-[#0F172A]">
                {fileName ? `${fileName} (${rows.length} rows detected)` : "Upload .xlsx or .csv spreadsheet"}
              </p>
              <p className="text-[11px] text-[#64748B]">
                Existing Report Ref # records are updated; new ones are created with default checklists.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={downloadSampleTemplate}
                className="h-8 px-2.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A] bg-white border border-[#E2E8F0] rounded-md"
              >
                Sample .xlsx
              </button>
              <label className="h-8 px-3 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Choose File
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {headers.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-[#0F172A] mb-2">
                Column Mapping ({headers.length} columns)
              </h4>
              <div className="border border-[#E2E8F0] rounded-lg divide-y divide-[#E2E8F0] max-h-64 overflow-y-auto">
                {headers.map((col) => (
                  <div
                    key={col}
                    className="px-3 py-2 flex items-center justify-between gap-4 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-[#0F172A]">{col}</span>
                      <p className="text-[11px] text-[#64748B] truncate">
                        Sample: {String(rows[0]?.[col] ?? "—")}
                      </p>
                    </div>
                    <select
                      value={mapping[col] || ""}
                      onChange={(e) => setMapping({ ...mapping, [col]: e.target.value })}
                      className="h-7 px-2 text-xs border border-[#E2E8F0] rounded bg-white min-w-[210px]"
                    >
                      {CORE_TARGET_FIELDS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                      {customFields.length > 0 && (
                        <optgroup label="Custom Fields">
                          {customFields.map((cf) => (
                            <option key={cf.id} value={`custom:${cf.key}`}>
                              Custom: {cf.label}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {result && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                Import Completed: {result.createdCount} created, {result.updatedCount} updated
              </div>
              {result.errors.length > 0 && (
                <p className="text-rose-700">
                  Skipped {result.errors.length} row(s): {result.errors.slice(0, 3).join(" | ")}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 text-xs font-medium text-[#64748B] border border-[#E2E8F0] rounded-md"
          >
            Close
          </button>
          <button
            type="button"
            disabled={rows.length === 0 || importing}
            onClick={handleImport}
            className="h-8 px-4 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-md disabled:opacity-50"
          >
            {importing ? "Importing..." : `Import ${rows.length} Rows`}
          </button>
        </div>
      </div>
    </div>
  );
}
