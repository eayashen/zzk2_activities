import ExcelJS from "exceljs";
import type { CellValue, TableResult } from "./data-service";

const ILLEGAL_XML_CHARS = /[\x00-\x08\x0b\x0c\x0e-\x1f]/g;
const INVALID_SHEET_CHARS = /[\[\]\*\?\/\\:]/g;

function sanitizeExcelValue(value: CellValue | undefined): string | number | boolean {
  if (value === undefined || value === null) return "";
  if (typeof value === "number" || typeof value === "boolean") return value;
  return String(value).replace(ILLEGAL_XML_CHARS, "");
}

function safeSheetTitle(title: string): string {
  const cleaned = title.replace(INVALID_SHEET_CHARS, " ").trim();
  return (cleaned || "Data").slice(0, 31);
}

export async function buildExcelBuffer(table: TableResult, sheetName: string): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(safeSheetTitle(sheetName), {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const columns = table.columns.length > 0 ? table.columns : ["status"];
  const colWidths = columns.map((col) => col.length);

  // Header row
  const headerRow = sheet.addRow(columns);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FF0F172A" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE2E8F0" },
    };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });

  // Data rows
  if (table.rows.length > 0 && table.columns.length > 0) {
    for (const row of table.rows) {
      const values = columns.map((col, idx) => {
        const cleaned = sanitizeExcelValue(row[col]);
        const len = String(cleaned).length;
        if (len > colWidths[idx]) colWidths[idx] = len;
        return cleaned;
      });
      const addedRow = sheet.addRow(values);
      addedRow.eachCell((cell) => {
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF1E293B" } };
        cell.alignment = { vertical: "top", horizontal: "left" };
      });
    }
  } else {
    const emptyValues = ["No records available", ...Array(Math.max(columns.length - 1, 0)).fill("")];
    sheet.addRow(emptyValues);
  }

  // Auto-size columns within readable bounds
  columns.forEach((_col, idx) => {
    const column = sheet.getColumn(idx + 1);
    column.width = Math.min(Math.max(colWidths[idx] + 4, 12), 48);
  });

  // Enable Excel AutoFilter across all columns
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(sheet.rowCount, 1), column: columns.length },
  };

  const rawBuffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(rawBuffer as ArrayBuffer);
}
