export type Table2ModeConfig = "auto" | "repeat" | "secondary";

export interface AppConfig {
  mongodbUri: string;
  mongodbDb: string;
  mongodbCollection: string;
  odkFormId: string;
  table1Title: string;
  table2Title: string;
  table2Mode: Table2ModeConfig;
  table1Columns: string[];
  table2Columns: string[];
  defaultPageSize: number;
  maxPageSize: number;
}

function parseIntSetting(value: string | undefined, fallback: number, min: number): number {
  if (!value || !value.trim()) return fallback;
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) ? Math.max(parsed, min) : fallback;
}

function parseCsvSetting(value: string | undefined): string[] {
  if (!value || !value.trim()) return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function getConfig(): AppConfig {
  const rawMode = (process.env.TABLE2_MODE || "auto").trim().toLowerCase();
  const table2Mode: Table2ModeConfig =
    rawMode === "repeat" || rawMode === "secondary" ? rawMode : "auto";

  return {
    mongodbUri: (process.env.MONGODB_URI || "mongodb://localhost:27017").trim(),
    mongodbDb: (process.env.MONGODB_DB || "odk_activities").trim(),
    mongodbCollection: (process.env.MONGODB_COLLECTION || "daily_activity_2026_2027").trim(),
    odkFormId: (process.env.ODK_FORM_ID || "daily_activities_2026_2027").trim(),
    table1Title: (process.env.TABLE1_TITLE || "Table 1: Daily Activity Submissions").trim(),
    table2Title: (process.env.TABLE2_TITLE || "Table 2: Repeat Activity Records").trim(),
    table2Mode,
    table1Columns: parseCsvSetting(process.env.TABLE1_COLUMNS),
    table2Columns: parseCsvSetting(process.env.TABLE2_COLUMNS),
    defaultPageSize: parseIntSetting(process.env.DEFAULT_PAGE_SIZE, 25, 5),
    maxPageSize: parseIntSetting(process.env.MAX_PAGE_SIZE, 200, 25),
  };
}
