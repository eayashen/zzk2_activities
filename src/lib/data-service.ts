import type { Document } from "mongodb";
import { getConfig } from "./config";
import {
  extractActivitiesDone,
  extractDistrict,
  extractUpazila,
  extractVisitors,
  FilterOptionsPayload,
  FilterParams,
  getLocalTodayIso,
  matchesRepeatFilters,
  matchesSubmissionFilters,
} from "./filters";
import { getSharedCollection } from "./mongodb";

export type CellValue = string | number | boolean;
export type TableRow = Record<string, CellValue>;

export interface SummaryResult {
  connected: boolean;
  error: string | null;
  mongodbDb: string;
  mongodbCollection: string;
  odkFormId: string;
  table1Title: string;
  table2Title: string;
  mainCount: number;
  repeatCount: number;
  table2Count: number;
  table2ModeActive: "repeat" | "secondary";
  repeatGroups: string[];
  latestSyncedAt: string | null;
  defaultPageSize: number;
}

export interface TableResult {
  tableKey: "main" | "secondary";
  title: string;
  modeActive: "submission" | "repeat" | "secondary";
  columns: string[];
  rows: TableRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  repeatGroups: string[];
}

export const MAIN_QUERY: Document = {
  $or: [{ _record_type: "submission" }, { _record_type: { $exists: false } }],
};

export const REPEAT_QUERY: Document = { _record_type: "repeat" };

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  );
}

function serializeCell(value: unknown): CellValue {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean" || typeof value === "number" || typeof value === "string") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== null && item !== undefined)
      .map((item) => String(item))
      .join(", ");
  }
  if (isPlainRecord(value)) {
    if (value.type === "Point" && Array.isArray(value.coordinates)) {
      return value.coordinates.map((c) => String(c)).join(", ");
    }
    return Object.entries(value)
      .map(([k, v]) => `${k}: ${String(v ?? "")}`)
      .join(", ");
  }
  return String(value);
}

function flattenObject(data: Record<string, unknown>, prefix = ""): Record<string, CellValue> {
  const out: Record<string, CellValue> = {};
  for (const [key, val] of Object.entries(data)) {
    if (key.startsWith("_") && key !== "__id") continue;
    const col = prefix ? `${prefix}.${key}` : key;
    if (isPlainRecord(val)) {
      if (val.type === "Point" && Array.isArray(val.coordinates)) {
        out[col] = val.coordinates.map((c) => String(c)).join(", ");
      } else {
        Object.assign(out, flattenObject(val, col));
      }
    } else if (Array.isArray(val)) {
      if (val.length > 0 && val.every((item) => isPlainRecord(item))) {
        out[`${col}_count`] = val.length;
      } else {
        out[col] = serializeCell(val);
      }
    } else {
      out[col] = serializeCell(val);
    }
  }
  return out;
}

function docToMainRow(doc: Document): TableRow {
  const row: TableRow = {
    submission_id: serializeCell(doc.submission_id ?? doc.__id ?? doc._id),
    submitted_at: serializeCell(doc.submitted_at),
    submitter_name: serializeCell(doc.submitter_name),
    review_state: serializeCell(doc.review_state),
  };

  if (isPlainRecord(doc.flat_data)) {
    for (const [k, v] of Object.entries(doc.flat_data)) {
      if (!(k in row)) {
        row[k] = serializeCell(v);
      }
    }
  } else {
    const raw = isPlainRecord(doc.data) ? doc.data : (doc as Record<string, unknown>);
    for (const [k, v] of Object.entries(flattenObject(raw))) {
      if (!(k in row) && !["_id", "_sync_key", "_record_type"].includes(k)) {
        row[k] = v;
      }
    }
  }

  row.synced_at = serializeCell(doc.synced_at);
  return row;
}

function docToRepeatRow(doc: Document): TableRow {
  const row: TableRow = {
    parent_submission_id: serializeCell(doc.parent_submission_id ?? doc.submission_id),
    repeat_group: serializeCell(doc.repeat_group),
    repeat_id: serializeCell(doc.repeat_id ?? doc._id),
    submitted_at: serializeCell(doc.submitted_at),
    submitter_name: serializeCell(doc.submitter_name),
  };

  if (isPlainRecord(doc.flat_data)) {
    for (const [k, v] of Object.entries(doc.flat_data)) {
      if (!(k in row)) {
        row[k] = serializeCell(v);
      }
    }
  } else {
    const raw = isPlainRecord(doc.data) ? doc.data : (doc as Record<string, unknown>);
    for (const [k, v] of Object.entries(flattenObject(raw))) {
      if (!(k in row) && !["_id", "_sync_key", "_record_type"].includes(k)) {
        row[k] = v;
      }
    }
  }

  row.synced_at = serializeCell(doc.synced_at);
  return row;
}

function docToSecondaryRow(doc: Document, configuredCols: string[]): TableRow {
  const row: TableRow = {
    submission_id: serializeCell(doc.submission_id ?? doc.__id ?? doc._id),
    submitted_at: serializeCell(doc.submitted_at),
    submitter_name: serializeCell(doc.submitter_name),
    review_state: serializeCell(doc.review_state),
    odk_project_id: serializeCell(doc.odk_project_id),
    odk_form_id: serializeCell(doc.odk_form_id),
  };

  if (isPlainRecord(doc.system)) {
    for (const [k, v] of Object.entries(flattenObject(doc.system, "system"))) {
      row[k] = v;
    }
  }

  if (isPlainRecord(doc.flat_data)) {
    if (configuredCols.length > 0) {
      for (const col of configuredCols) {
        if (col in doc.flat_data && !(col in row)) {
          row[col] = serializeCell(doc.flat_data[col]);
        }
      }
    } else {
      const secondaryTokens = ["start", "end", "today", "device", "note", "gps", "location"];
      for (const [k, v] of Object.entries(doc.flat_data)) {
        const lower = k.toLowerCase();
        const isSecondaryField =
          lower.startsWith("meta.") ||
          lower.endsWith("_count") ||
          secondaryTokens.some((tok) => lower.includes(tok));
        if (isSecondaryField && !(k in row)) {
          row[k] = serializeCell(v);
        }
      }
    }
  }

  row.first_synced_at = serializeCell(doc.first_synced_at);
  row.synced_at = serializeCell(doc.synced_at);
  return row;
}

function collectColumns(
  rows: TableRow[],
  priorityColumns: string[],
  configuredColumns: string[],
  trailingColumns: string[]
): string[] {
  if (configuredColumns.length > 0) {
    return configuredColumns;
  }

  const seen = new Set<string>();
  const ordered: string[] = [];
  const trailingSet = new Set(trailingColumns);

  for (const col of priorityColumns) {
    if (rows.some((r) => col in r) && !seen.has(col)) {
      ordered.push(col);
      seen.add(col);
    }
  }

  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key) && !trailingSet.has(key)) {
        ordered.push(key);
        seen.add(key);
      }
    }
  }

  for (const col of trailingColumns) {
    if (rows.some((r) => col in r) && !seen.has(col)) {
      ordered.push(col);
      seen.add(col);
    }
  }

  return ordered;
}

function matchesSearch(row: TableRow, needle: string): boolean {
  if (!needle) return true;
  const q = needle.toLowerCase();
  return Object.values(row).some((val) => String(val).toLowerCase().includes(q));
}

export async function getFilterOptions(): Promise<FilterOptionsPayload> {
  try {
    const col = await getSharedCollection();
    const docs = await col
      .find(
        {},
        {
          projection: {
            _record_type: 1,
            "flat_data.kiln_district": 1,
            "flat_data.kiln_upazila": 1,
            "flat_data.kiln_district_repeat": 1,
            "flat_data.kiln_upazila_repeat": 1,
            "flat_data.district": 1,
            "flat_data.upazila": 1,
            "flat_data.activities_done": 1,
            "flat_data.visitor_repeat": 1,
          },
        }
      )
      .toArray();

    const districtSet = new Set<string>();
    const allUpazilaSet = new Set<string>();
    const mapSets = new Map<string, Set<string>>();
    const activitySet = new Set<string>();
    const visitorSet = new Set<string>();

    for (const doc of docs) {
      const record = doc as Record<string, unknown>;
      const isRepeat = doc._record_type === "repeat";
      const district = extractDistrict(record, isRepeat);
      const upazila = extractUpazila(record, isRepeat);

      if (district) {
        districtSet.add(district);
        if (!mapSets.has(district)) mapSets.set(district, new Set<string>());
      }
      if (upazila) {
        allUpazilaSet.add(upazila);
        if (district) {
          mapSets.get(district)!.add(upazila);
        }
      }

      if (isRepeat) {
        for (const act of extractActivitiesDone(record)) {
          activitySet.add(act);
        }
        for (const vis of extractVisitors(record, true)) {
          visitorSet.add(vis);
        }
      }
    }

    const districts = Array.from(districtSet).sort((a, b) => a.localeCompare(b));
    const allUpazilas = Array.from(allUpazilaSet).sort((a, b) => a.localeCompare(b));
    const upazilasByDistrict: Record<string, string[]> = {};
    for (const d of districts) {
      upazilasByDistrict[d] = Array.from(mapSets.get(d) || []).sort((a, b) => a.localeCompare(b));
    }
    const activities = Array.from(activitySet).sort((a, b) => a.localeCompare(b));
    const visitors = Array.from(visitorSet).sort((a, b) => a.localeCompare(b));

    return { districts, allUpazilas, upazilasByDistrict, activities, visitors };
  } catch {
    return {
      districts: [],
      allUpazilas: [],
      upazilasByDistrict: {},
      activities: [],
      visitors: [],
    };
  }
}

export async function getSummary(): Promise<SummaryResult> {
  const cfg = getConfig();
  try {
    const col = await getSharedCollection();
    const [mainCount, repeatCount, rawGroups, latestDoc] = await Promise.all([
      col.countDocuments(MAIN_QUERY),
      col.countDocuments(REPEAT_QUERY),
      col.distinct("repeat_group", REPEAT_QUERY),
      col.findOne(
        { synced_at: { $exists: true } },
        { projection: { synced_at: 1 }, sort: { synced_at: -1 } }
      ),
    ]);

    const repeatGroups = rawGroups
      .filter((g): g is string => typeof g === "string" && g.trim().length > 0)
      .sort();

    const table2ModeActive: "repeat" | "secondary" =
      cfg.table2Mode === "repeat"
        ? "repeat"
        : cfg.table2Mode === "secondary"
          ? "secondary"
          : repeatCount > 0
            ? "repeat"
            : "secondary";

    return {
      connected: true,
      error: null,
      mongodbDb: cfg.mongodbDb,
      mongodbCollection: cfg.mongodbCollection,
      odkFormId: cfg.odkFormId,
      table1Title: cfg.table1Title,
      table2Title: cfg.table2Title,
      mainCount,
      repeatCount,
      table2Count: table2ModeActive === "repeat" ? repeatCount : mainCount,
      table2ModeActive,
      repeatGroups,
      latestSyncedAt: latestDoc?.synced_at ? String(latestDoc.synced_at) : null,
      defaultPageSize: cfg.defaultPageSize,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      connected: false,
      error: `Could not connect to MongoDB: ${message}`,
      mongodbDb: cfg.mongodbDb,
      mongodbCollection: cfg.mongodbCollection,
      odkFormId: cfg.odkFormId,
      table1Title: cfg.table1Title,
      table2Title: cfg.table2Title,
      mainCount: 0,
      repeatCount: 0,
      table2Count: 0,
      table2ModeActive: "repeat",
      repeatGroups: [],
      latestSyncedAt: null,
      defaultPageSize: cfg.defaultPageSize,
    };
  }
}

export async function getMainTable(options: {
  page?: number;
  pageSize?: number;
  search?: string;
  filters?: FilterParams;
  exportAll?: boolean;
}): Promise<TableResult> {
  const cfg = getConfig();
  const col = await getSharedCollection();

  const effPageSize = Math.min(
    Math.max(options.pageSize || cfg.defaultPageSize, 1),
    cfg.maxPageSize
  );
  let effPage = Math.max(options.page || 1, 1);

  const hasRepeatScopedFilters = Boolean(
    options.filters &&
      ((options.filters.activities && options.filters.activities.length > 0) ||
        (options.filters.visitors && options.filters.visitors.length > 0))
  );

  const todayIso = getLocalTodayIso();
  const [docs, rawRepeats] = await Promise.all([
    col.find(MAIN_QUERY).sort({ submitted_at: -1, _id: -1 }).toArray(),
    hasRepeatScopedFilters ? col.find(REPEAT_QUERY).toArray() : Promise.resolve([]),
  ]);

  let matchingParentIds: Set<string> | undefined;
  if (hasRepeatScopedFilters && options.filters) {
    matchingParentIds = new Set<string>();
    for (const rep of rawRepeats) {
      if (matchesRepeatFilters(rep as Record<string, unknown>, options.filters, todayIso)) {
        const parentId = String(rep.parent_submission_id ?? rep.submission_id ?? "").trim();
        if (parentId) matchingParentIds.add(parentId);
      }
    }
  }

  const filteredDocs = options.filters
    ? docs.filter((d) =>
        matchesSubmissionFilters(
          d as Record<string, unknown>,
          options.filters!,
          matchingParentIds,
          todayIso
        )
      )
    : docs;

  const allRows = docs.map(docToMainRow);
  const filterMatchedRows = filteredDocs.map(docToMainRow);

  const needle = (options.search || "").trim();
  const filteredRows = needle
    ? filterMatchedRows.filter((r) => matchesSearch(r, needle))
    : filterMatchedRows;

  const columns = collectColumns(
    filteredRows.length > 0 ? filteredRows : allRows,
    ["submission_id", "submitted_at", "submitter_name", "review_state"],
    cfg.table1Columns,
    ["synced_at"]
  );

  const total = filteredRows.length;
  let pageRows: TableRow[];
  let totalPages: number;

  if (options.exportAll) {
    pageRows = filteredRows;
    totalPages = 1;
    effPage = 1;
  } else {
    totalPages = Math.max(1, Math.ceil(total / effPageSize));
    effPage = Math.min(effPage, totalPages);
    const start = (effPage - 1) * effPageSize;
    pageRows = filteredRows.slice(start, start + effPageSize);
  }

  const normalizedRows = pageRows.map((row) => {
    const out: TableRow = {};
    for (const c of columns) {
      out[c] = row[c] ?? "";
    }
    return out;
  });

  return {
    tableKey: "main",
    title: cfg.table1Title,
    modeActive: "submission",
    columns,
    rows: normalizedRows,
    total,
    page: effPage,
    pageSize: effPageSize,
    totalPages,
    repeatGroups: [],
  };
}

export async function getSecondaryTable(options: {
  page?: number;
  pageSize?: number;
  search?: string;
  repeatGroup?: string;
  filters?: FilterParams;
  exportAll?: boolean;
}): Promise<TableResult> {
  const cfg = getConfig();
  const col = await getSharedCollection();

  const effPageSize = Math.min(
    Math.max(options.pageSize || cfg.defaultPageSize, 1),
    cfg.maxPageSize
  );
  let effPage = Math.max(options.page || 1, 1);

  const [repeatCount, rawGroups] = await Promise.all([
    col.countDocuments(REPEAT_QUERY),
    col.distinct("repeat_group", REPEAT_QUERY),
  ]);

  const repeatGroups = rawGroups
    .filter((g): g is string => typeof g === "string" && g.trim().length > 0)
    .sort();

  const modeActive: "repeat" | "secondary" =
    cfg.table2Mode === "repeat"
      ? "repeat"
      : cfg.table2Mode === "secondary"
        ? "secondary"
        : repeatCount > 0
          ? "repeat"
          : "secondary";

  const todayIso = getLocalTodayIso();
  let allRows: TableRow[];
  let filterMatchedRows: TableRow[];
  let priorityCols: string[];
  let trailingCols: string[];

  if (modeActive === "repeat") {
    const query: Document = { ...REPEAT_QUERY };
    const selectedGroup = (options.repeatGroup || "").trim();
    if (selectedGroup) {
      query.repeat_group = selectedGroup;
    }
    const docs = await col.find(query).sort({ submitted_at: -1, _id: -1 }).toArray();
    const filteredDocs = options.filters
      ? docs.filter((d) =>
          matchesRepeatFilters(d as Record<string, unknown>, options.filters!, todayIso)
        )
      : docs;
    allRows = docs.map(docToRepeatRow);
    filterMatchedRows = filteredDocs.map(docToRepeatRow);
    priorityCols = [
      "parent_submission_id",
      "repeat_group",
      "repeat_id",
      "submitted_at",
      "submitter_name",
    ];
    trailingCols = ["synced_at"];
  } else {
    const docs = await col.find(MAIN_QUERY).sort({ submitted_at: -1, _id: -1 }).toArray();
    const filteredDocs = options.filters
      ? docs.filter((d) =>
          matchesSubmissionFilters(
            d as Record<string, unknown>,
            options.filters!,
            undefined,
            todayIso
          )
        )
      : docs;
    allRows = docs.map((doc) => docToSecondaryRow(doc, cfg.table2Columns));
    filterMatchedRows = filteredDocs.map((doc) => docToSecondaryRow(doc, cfg.table2Columns));
    priorityCols = [
      "submission_id",
      "submitted_at",
      "submitter_name",
      "review_state",
      "odk_project_id",
      "odk_form_id",
    ];
    trailingCols = ["first_synced_at", "synced_at"];
  }

  const needle = (options.search || "").trim();
  const filteredRows = needle
    ? filterMatchedRows.filter((r) => matchesSearch(r, needle))
    : filterMatchedRows;

  const columns = collectColumns(
    filteredRows.length > 0 ? filteredRows : allRows,
    priorityCols,
    cfg.table2Columns,
    trailingCols
  );

  const total = filteredRows.length;
  let pageRows: TableRow[];
  let totalPages: number;

  if (options.exportAll) {
    pageRows = filteredRows;
    totalPages = 1;
    effPage = 1;
  } else {
    totalPages = Math.max(1, Math.ceil(total / effPageSize));
    effPage = Math.min(effPage, totalPages);
    const start = (effPage - 1) * effPageSize;
    pageRows = filteredRows.slice(start, start + effPageSize);
  }

  const normalizedRows = pageRows.map((row) => {
    const out: TableRow = {};
    for (const c of columns) {
      out[c] = row[c] ?? "";
    }
    return out;
  });

  return {
    tableKey: "secondary",
    title: cfg.table2Title,
    modeActive,
    columns,
    rows: normalizedRows,
    total,
    page: effPage,
    pageSize: effPageSize,
    totalPages,
    repeatGroups,
  };
}
