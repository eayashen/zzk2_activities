export type Timeframe = "overall" | "month" | "week" | "today";

export interface FilterParams {
  district?: string;
  upazila?: string;
  timeframe?: Timeframe;
  activities?: string[];
  visitors?: string[];
}

export interface FilterOptionsPayload {
  districts: string[];
  allUpazilas: string[];
  upazilasByDistrict: Record<string, string[]>;
  activities: string[];
  visitors: string[];
}

export function normalizeTimeframe(raw: string | null | undefined): Timeframe {
  const value = (raw || "overall").trim().toLowerCase();
  if (value === "today" || value === "week" || value === "month" || value === "overall") {
    return value;
  }
  return "overall";
}

/**
 * Parse comma-separated or repeated URL query params into clean unique string values.
 */
export function parseMultiParam(searchParams: URLSearchParams, key: string): string[] {
  const values = searchParams.getAll(key);
  const out: string[] = [];
  for (const raw of values) {
    for (const part of raw.split(",")) {
      const cleaned = part.trim();
      if (cleaned) out.push(cleaned);
    }
  }
  return Array.from(new Set(out));
}

/**
 * Split ODK select_multiple space-separated values into clean unique tokens.
 */
export function splitOdkTokens(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) {
    const out: string[] = [];
    for (const item of value) {
      out.push(...splitOdkTokens(item));
    }
    return Array.from(new Set(out));
  }
  const str = String(value).trim();
  if (!str) return [];
  const parts = str
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(parts));
}

const KNOWN_LABELS: Record<string, string> = {
  kiln_visit: "Kiln Visit",
  training_multiple_kiln_worker: "Training (Multiple Kiln Workers)",
  meeting_training_multiple_kiln_worker: "Meeting / Orientation (Multiple Kilns)",
  loading_zig_zag_2: "Loading Zig-Zag 2",
  cont_loading_zig_zag_2: "Continue Loading Zig-Zag 2",
  interested_loading_zig_zag_2: "Interested in Zig-Zag 2",
  not_interested_loading_zig_zag_2: "Not Interested in Zig-Zag 2",
  stop_loading_zig_zag_2: "Stopped Loading Zig-Zag 2",
  singleman_firing: "Single-Man Firing",
  train_workers: "Train Workers",
  meeting_training: "Meeting / Orientation",
  other: "Other",
};

export function formatLabel(raw: string | null | undefined): string {
  if (!raw || !raw.trim()) return "Unspecified";
  const trimmed = raw.trim();
  if (KNOWN_LABELS[trimmed]) return KNOWN_LABELS[trimmed];
  return trimmed
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Extract normalized YYYY-MM-DD date string from a record value or ISO timestamp.
 */
export function toIsoDateOnly(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const str = String(value).trim();
  if (!str) return null;
  const direct = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (direct) return direct[1];
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

export function getLocalTodayIso(): string {
  const timeZone = (process.env.APP_TIMEZONE || "Asia/Dhaka").trim() || "Asia/Dhaka";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, "0");
    const d = String(now.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function matchesTimeframe(
  recordDateIso: string | null,
  timeframe: Timeframe,
  todayIso: string = getLocalTodayIso()
): boolean {
  if (timeframe === "overall") return true;
  if (!recordDateIso) return false;

  if (timeframe === "today") {
    return recordDateIso === todayIso;
  }
  if (timeframe === "week") {
    const start = shiftIsoDate(todayIso, -6);
    return recordDateIso >= start && recordDateIso <= todayIso;
  }
  if (timeframe === "month") {
    const start = shiftIsoDate(todayIso, -29);
    return recordDateIso >= start && recordDateIso <= todayIso;
  }
  return true;
}

function getFlatRecord(doc: Record<string, unknown>): Record<string, unknown> {
  return typeof doc.flat_data === "object" && doc.flat_data !== null
    ? (doc.flat_data as Record<string, unknown>)
    : doc;
}

export function extractDistrict(doc: Record<string, unknown>, isRepeat: boolean): string {
  const flat = getFlatRecord(doc);

  const candidates = isRepeat
    ? [
        flat.kiln_district_repeat,
        flat.kiln_district,
        flat.district,
        doc.kiln_district_repeat,
        doc.kiln_district,
      ]
    : [flat.kiln_district, flat.district, flat.kiln_district_repeat, doc.kiln_district];

  for (const candidate of candidates) {
    if (candidate !== null && candidate !== undefined && String(candidate).trim()) {
      return String(candidate).trim();
    }
  }
  return "";
}

export function extractUpazila(doc: Record<string, unknown>, isRepeat: boolean): string {
  const flat = getFlatRecord(doc);

  const candidates = isRepeat
    ? [
        flat.kiln_upazila_repeat,
        flat.kiln_upazila,
        flat.upazila,
        doc.kiln_upazila_repeat,
        doc.kiln_upazila,
      ]
    : [flat.kiln_upazila, flat.upazila, flat.kiln_upazila_repeat, doc.kiln_upazila];

  for (const candidate of candidates) {
    if (candidate !== null && candidate !== undefined && String(candidate).trim()) {
      return String(candidate).trim();
    }
  }
  return "";
}

export function extractRecordDate(doc: Record<string, unknown>, isRepeat: boolean): string | null {
  const flat = getFlatRecord(doc);

  const candidates = isRepeat
    ? [flat.date_repeat, flat.date, doc.submitted_at, doc.synced_at]
    : [flat.date, flat.date_repeat, doc.submitted_at, doc.synced_at];

  for (const candidate of candidates) {
    const iso = toIsoDateOnly(candidate);
    if (iso) return iso;
  }
  return null;
}

export function extractActivitiesDone(doc: Record<string, unknown>): string[] {
  const flat = getFlatRecord(doc);
  return splitOdkTokens(flat.activities_done ?? doc.activities_done);
}

export function extractVisitors(doc: Record<string, unknown>, isRepeat: boolean): string[] {
  const flat = getFlatRecord(doc);
  if (isRepeat) {
    return splitOdkTokens(flat.visitor_repeat ?? doc.visitor_repeat ?? flat.visitor);
  }
  return splitOdkTokens(flat.visitor ?? doc.visitor ?? flat.visitor_repeat);
}

export function matchesLocationAndTimeframe(
  doc: Record<string, unknown>,
  isRepeat: boolean,
  filters: FilterParams,
  todayIso: string = getLocalTodayIso()
): boolean {
  const targetDistrict = (filters.district || "").trim().toLowerCase();
  if (targetDistrict) {
    const docDistrict = extractDistrict(doc, isRepeat).toLowerCase();
    if (docDistrict !== targetDistrict) return false;
  }

  const targetUpazila = (filters.upazila || "").trim().toLowerCase();
  if (targetUpazila) {
    const docUpazila = extractUpazila(doc, isRepeat).toLowerCase();
    if (docUpazila !== targetUpazila) return false;
  }

  const tf = normalizeTimeframe(filters.timeframe);
  if (tf !== "overall") {
    const recDate = extractRecordDate(doc, isRepeat);
    if (!matchesTimeframe(recDate, tf, todayIso)) return false;
  }

  return true;
}

export function matchesRepeatFilters(
  doc: Record<string, unknown>,
  filters: FilterParams,
  todayIso: string = getLocalTodayIso()
): boolean {
  if (!matchesLocationAndTimeframe(doc, true, filters, todayIso)) {
    return false;
  }

  const selectedActivities = (filters.activities || [])
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  if (selectedActivities.length > 0) {
    const activitySet = new Set(selectedActivities);
    const docActivities = extractActivitiesDone(doc).map((v) => v.toLowerCase());
    if (!docActivities.some((act) => activitySet.has(act))) {
      return false;
    }
  }

  const selectedVisitors = (filters.visitors || [])
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  if (selectedVisitors.length > 0) {
    const visitorSet = new Set(selectedVisitors);
    const docVisitors = extractVisitors(doc, true).map((v) => v.toLowerCase());
    if (!docVisitors.some((v) => visitorSet.has(v))) {
      return false;
    }
  }

  return true;
}

export function matchesSubmissionFilters(
  doc: Record<string, unknown>,
  filters: FilterParams,
  matchingParentSubmissionIds?: Set<string>,
  todayIso: string = getLocalTodayIso()
): boolean {
  if (!matchesLocationAndTimeframe(doc, false, filters, todayIso)) {
    return false;
  }

  const selectedActivities = (filters.activities || [])
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  const selectedVisitors = (filters.visitors || [])
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);

  if (selectedActivities.length === 0 && selectedVisitors.length === 0) {
    return true;
  }

  const subId = String(doc.submission_id ?? doc.__id ?? "").trim();

  // When activities_done filter is active, link main submissions through matching Table 2 repeat records
  if (selectedActivities.length > 0) {
    if (!matchingParentSubmissionIds || !subId) return false;
    return matchingParentSubmissionIds.has(subId);
  }

  // When only visitor filter is active, match by parent submission's visitor OR matching repeat parent link
  if (selectedVisitors.length > 0) {
    if (matchingParentSubmissionIds && subId && matchingParentSubmissionIds.has(subId)) {
      return true;
    }
    const visitorSet = new Set(selectedVisitors);
    const docVisitors = extractVisitors(doc, false).map((v) => v.toLowerCase());
    return docVisitors.some((v) => visitorSet.has(v));
  }

  return true;
}
