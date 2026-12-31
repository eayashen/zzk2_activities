import type { Document } from "mongodb";
import { MAIN_QUERY, REPEAT_QUERY } from "./data-service";
import {
  extractDistrict,
  extractRecordDate,
  extractUpazila,
  FilterParams,
  formatLabel,
  getLocalTodayIso,
  matchesRepeatFilters,
  matchesSubmissionFilters,
  splitOdkTokens,
  toIsoDateOnly,
} from "./filters";
import { getSharedCollection } from "./mongodb";

export interface ChartDatum {
  key: string;
  label: string;
  count: number;
}

export interface DashboardAnalytics {
  totalSubmissions: number;
  totalRepeatRecords: number;
  uniqueKilns: number;
  activeDistricts: number;
  dailyActivitiesPie: ChartDatum[];
  activitiesDoneBar: ChartDatum[];
}

export interface KilnDayEntry {
  dayNumber: number;
  date: string;
  activities: { code: string; label: string }[];
  visitors: string[];
  otherActivity: string | null;
  interestedDate: string | null;
  stopReason: string | null;
  entryCount: number;
}

export interface KilnTimeline {
  kilnId: string;
  kilnLabel: string;
  district: string;
  upazila: string;
  totalDays: number;
  latestDate: string;
  days: KilnDayEntry[];
}

export interface ActivitiesAnalytics {
  totalKilns: number;
  totalRepeatRecords: number;
  multiDayKilns: number;
  maxDaysTracked: number;
  kilns: KilnTimeline[];
}

export interface VisitorRankItem {
  rank: number;
  visitor: string;
  label: string;
  count: number;
  uniqueKilns: number;
}

export interface AdoptedAnalytics {
  totalAdopted: number;
  uniqueAdoptedKilns: number;
  byDistrict: ChartDatum[];
  visitorLeaderboard: VisitorRankItem[];
}

export interface InterestedDetailItem {
  kilnId: string;
  kilnLabel: string;
  district: string;
  upazila: string;
  recordDate: string;
  intendedDate: string | null;
  visitors: string[];
}

export interface StoppedDetailItem {
  kilnId: string;
  kilnLabel: string;
  district: string;
  upazila: string;
  recordDate: string;
  visitors: string[];
  reason: string;
}

export interface InterestedAnalytics {
  interestedCount: number;
  notInterestedCount: number;
  stoppedCount: number;
  intendedDatesChart: ChartDatum[];
  interestedRecords: InterestedDetailItem[];
  stopReasonBreakdown: ChartDatum[];
  stoppedRecords: StoppedDetailItem[];
}

export interface CalendarKilnItem {
  kilnId: string;
  kilnLabel: string;
  district: string;
  upazila: string;
  visitors: string[];
  recordDate: string | null;
  intendedDate: string | null;
  calendarDate: string;
  usedFallbackDate: boolean;
}

export interface CalendarDayBucket {
  date: string;
  kilnCount: number;
  recordCount: number;
  kilns: CalendarKilnItem[];
}

export interface CalendarAnalytics {
  totalRecords: number;
  uniqueKilns: number;
  scheduledDays: number;
  fallbackDateCount: number;
  todayIso: string;
  defaultMonth: string; // YYYY-MM
  monthsWithEvents: string[];
  days: CalendarDayBucket[];
  unscheduledRecords: CalendarKilnItem[];
}

function getFlat(doc: Document): Record<string, unknown> {
  if (typeof doc.flat_data === "object" && doc.flat_data !== null) {
    return doc.flat_data as Record<string, unknown>;
  }
  return doc as Record<string, unknown>;
}

function sortedChartData(counts: Map<string, number>, useFormatLabel = true): ChartDatum[] {
  return Array.from(counts.entries())
    .map(([key, count]) => ({
      key,
      label: useFormatLabel ? formatLabel(key) : key,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

async function fetchFilteredDocs(filters: FilterParams): Promise<{
  submissions: Document[];
  repeats: Document[];
}> {
  const col = await getSharedCollection();
  const todayIso = getLocalTodayIso();
  const [rawSubs, rawReps] = await Promise.all([
    col.find(MAIN_QUERY).toArray(),
    col.find(REPEAT_QUERY).toArray(),
  ]);

  const repeats = rawReps.filter((d) =>
    matchesRepeatFilters(d as Record<string, unknown>, filters, todayIso)
  );

  const matchingParentIds = new Set<string>();
  for (const rep of repeats) {
    const parentId = String(rep.parent_submission_id ?? rep.submission_id ?? "").trim();
    if (parentId) matchingParentIds.add(parentId);
  }

  const submissions = rawSubs.filter((d) =>
    matchesSubmissionFilters(d as Record<string, unknown>, filters, matchingParentIds, todayIso)
  );
  return { submissions, repeats };
}

export async function getDashboardAnalytics(filters: FilterParams): Promise<DashboardAnalytics> {
  const { submissions, repeats } = await fetchFilteredDocs(filters);

  const dailyCounts = new Map<string, number>();
  const districtSet = new Set<string>();

  for (const doc of submissions) {
    const flat = getFlat(doc);
    const dist = extractDistrict(doc as Record<string, unknown>, false);
    if (dist) districtSet.add(dist);

    const tokens = splitOdkTokens(flat.daily_activities);
    for (const token of tokens) {
      dailyCounts.set(token, (dailyCounts.get(token) || 0) + 1);
    }
  }

  const doneCounts = new Map<string, number>();
  const kilnSet = new Set<string>();

  for (const doc of repeats) {
    const flat = getFlat(doc);
    const dist = extractDistrict(doc as Record<string, unknown>, true);
    if (dist) districtSet.add(dist);

    const kilnId = String(flat.current_kiln_id ?? "").trim();
    if (kilnId) kilnSet.add(kilnId);

    const tokens = splitOdkTokens(flat.activities_done);
    for (const token of tokens) {
      doneCounts.set(token, (doneCounts.get(token) || 0) + 1);
    }
  }

  return {
    totalSubmissions: submissions.length,
    totalRepeatRecords: repeats.length,
    uniqueKilns: kilnSet.size,
    activeDistricts: districtSet.size,
    dailyActivitiesPie: sortedChartData(dailyCounts),
    activitiesDoneBar: sortedChartData(doneCounts),
  };
}

export async function getActivitiesAnalytics(filters: FilterParams): Promise<ActivitiesAnalytics> {
  const { repeats } = await fetchFilteredDocs(filters);

  interface KilnAccumulator {
    kilnId: string;
    kilnLabel: string;
    district: string;
    upazila: string;
    byDate: Map<
      string,
      {
        activities: Set<string>;
        visitors: Set<string>;
        others: Set<string>;
        interestedDates: Set<string>;
        stopReasons: Set<string>;
        entryCount: number;
      }
    >;
  }

  const kilnMap = new Map<string, KilnAccumulator>();

  for (const doc of repeats) {
    const flat = getFlat(doc);
    const kilnId = String(flat.current_kiln_id ?? "").trim();
    if (!kilnId) continue;

    const kilnLabel = String(flat.current_kiln_label ?? "").trim() || kilnId;
    const district = extractDistrict(doc as Record<string, unknown>, true);
    const upazila = extractUpazila(doc as Record<string, unknown>, true);
    const recDate = extractRecordDate(doc as Record<string, unknown>, true) || "Unknown Date";

    let acc = kilnMap.get(kilnId);
    if (!acc) {
      acc = {
        kilnId,
        kilnLabel,
        district,
        upazila,
        byDate: new Map(),
      };
      kilnMap.set(kilnId, acc);
    } else {
      if (!acc.kilnLabel || acc.kilnLabel === acc.kilnId) acc.kilnLabel = kilnLabel;
      if (!acc.district && district) acc.district = district;
      if (!acc.upazila && upazila) acc.upazila = upazila;
    }

    let dayBucket = acc.byDate.get(recDate);
    if (!dayBucket) {
      dayBucket = {
        activities: new Set<string>(),
        visitors: new Set<string>(),
        others: new Set<string>(),
        interestedDates: new Set<string>(),
        stopReasons: new Set<string>(),
        entryCount: 0,
      };
      acc.byDate.set(recDate, dayBucket);
    }

    dayBucket.entryCount += 1;
    const activityTokens = splitOdkTokens(flat.activities_done);
    for (const token of activityTokens) {
      dayBucket.activities.add(token);
    }
    for (const v of splitOdkTokens(flat.visitor_repeat)) {
      dayBucket.visitors.add(v);
    }
    const otherText = String(flat.other_activities_done ?? "").trim();
    if (otherText) {
      dayBucket.others.add(otherText);
    }
    if (
      activityTokens.includes("loading_zig_zag_2") ||
      activityTokens.includes("interested_loading_zig_zag_2")
    ) {
      const interestedRaw =
        toIsoDateOnly(flat.zigzag_2_interested) ||
        String(flat.zigzag_2_interested ?? "").trim();
      if (interestedRaw) {
        dayBucket.interestedDates.add(interestedRaw);
      }
    }
    if (activityTokens.includes("stop_loading_zig_zag_2")) {
      const stopReasonText = String(flat.zigzag_2_stop_reason ?? "").trim();
      if (stopReasonText) {
        dayBucket.stopReasons.add(stopReasonText);
      }
    }
  }

  const kilns: KilnTimeline[] = [];
  let maxDaysTracked = 0;
  let multiDayKilns = 0;

  for (const acc of kilnMap.values()) {
    const sortedDates = Array.from(acc.byDate.keys()).sort((a, b) => {
      if (a === "Unknown Date") return 1;
      if (b === "Unknown Date") return -1;
      return a.localeCompare(b);
    });

    const days: KilnDayEntry[] = sortedDates.map((date, idx) => {
      const bucket = acc.byDate.get(date)!;
      const activities = Array.from(bucket.activities).map((code) => ({
        code,
        label: formatLabel(code),
      }));
      return {
        dayNumber: idx + 1,
        date,
        activities,
        visitors: Array.from(bucket.visitors).map((v) => formatLabel(v)),
        otherActivity: bucket.others.size > 0 ? Array.from(bucket.others).join("; ") : null,
        interestedDate:
          bucket.interestedDates.size > 0
            ? Array.from(bucket.interestedDates).sort().join(", ")
            : null,
        stopReason:
          bucket.stopReasons.size > 0 ? Array.from(bucket.stopReasons).join("; ") : null,
        entryCount: bucket.entryCount,
      };
    });

    if (days.length > maxDaysTracked) maxDaysTracked = days.length;
    if (days.length > 1) multiDayKilns += 1;

    kilns.push({
      kilnId: acc.kilnId,
      kilnLabel: acc.kilnLabel,
      district: acc.district,
      upazila: acc.upazila,
      totalDays: days.length,
      latestDate: days.length > 0 ? days[days.length - 1].date : "",
      days,
    });
  }

  // Sort kilns with most tracked days first, then most recent activity, then kiln ID
  kilns.sort(
    (a, b) =>
      b.totalDays - a.totalDays ||
      b.latestDate.localeCompare(a.latestDate) ||
      a.kilnId.localeCompare(b.kilnId)
  );

  return {
    totalKilns: kilns.length,
    totalRepeatRecords: repeats.length,
    multiDayKilns,
    maxDaysTracked,
    kilns,
  };
}

export async function getAdoptedAnalytics(filters: FilterParams): Promise<AdoptedAnalytics> {
  const { repeats } = await fetchFilteredDocs(filters);

  let totalAdopted = 0;
  const uniqueAdoptedKilns = new Set<string>();
  const districtCounts = new Map<string, number>();
  const visitorCounts = new Map<string, { count: number; kilns: Set<string> }>();

  for (const doc of repeats) {
    const flat = getFlat(doc);
    const activities = splitOdkTokens(flat.activities_done);
    if (!activities.includes("loading_zig_zag_2")) continue;

    totalAdopted += 1;

    const kilnId = String(flat.current_kiln_id ?? "").trim();
    if (kilnId) uniqueAdoptedKilns.add(kilnId);

    const district = extractDistrict(doc as Record<string, unknown>, true) || "unspecified";
    districtCounts.set(district, (districtCounts.get(district) || 0) + 1);

    const visitors = splitOdkTokens(flat.visitor_repeat);
    const selectedVisitorSet = new Set(
      (filters.visitors || []).map((v) => v.trim().toLowerCase()).filter(Boolean)
    );
    const effectiveVisitors = (visitors.length > 0 ? visitors : ["unassigned"]).filter((v) =>
      selectedVisitorSet.size > 0 ? selectedVisitorSet.has(v.toLowerCase()) : true
    );
    for (const visitor of effectiveVisitors) {
      let entry = visitorCounts.get(visitor);
      if (!entry) {
        entry = { count: 0, kilns: new Set<string>() };
        visitorCounts.set(visitor, entry);
      }
      entry.count += 1;
      if (kilnId) entry.kilns.add(kilnId);
    }
  }

  const visitorLeaderboard: VisitorRankItem[] = Array.from(visitorCounts.entries())
    .map(([visitor, info]) => ({
      rank: 0,
      visitor,
      label: formatLabel(visitor),
      count: info.count,
      uniqueKilns: info.kilns.size,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  return {
    totalAdopted,
    uniqueAdoptedKilns: uniqueAdoptedKilns.size,
    byDistrict: sortedChartData(districtCounts),
    visitorLeaderboard,
  };
}

export async function getInterestedAnalytics(filters: FilterParams): Promise<InterestedAnalytics> {
  const { repeats } = await fetchFilteredDocs(filters);

  let interestedCount = 0;
  let notInterestedCount = 0;
  let stoppedCount = 0;

  const intendedDateCounts = new Map<string, number>();
  const interestedRecords: InterestedDetailItem[] = [];

  const stopReasonCounts = new Map<string, number>();
  const stoppedRecords: StoppedDetailItem[] = [];

  for (const doc of repeats) {
    const flat = getFlat(doc);
    const activities = splitOdkTokens(flat.activities_done);
    const kilnId = String(flat.current_kiln_id ?? "").trim() || "Unknown Kiln";
    const kilnLabel = String(flat.current_kiln_label ?? "").trim() || kilnId;
    const district = extractDistrict(doc as Record<string, unknown>, true);
    const upazila = extractUpazila(doc as Record<string, unknown>, true);
    const recordDate = extractRecordDate(doc as Record<string, unknown>, true) || "Unknown Date";
    const visitors = splitOdkTokens(flat.visitor_repeat).map((v) => formatLabel(v));

    if (activities.includes("interested_loading_zig_zag_2")) {
      interestedCount += 1;
      const intendedDate = toIsoDateOnly(flat.zigzag_2_interested);
      const dateKey = intendedDate || "Not Specified";
      intendedDateCounts.set(dateKey, (intendedDateCounts.get(dateKey) || 0) + 1);
      interestedRecords.push({
        kilnId,
        kilnLabel,
        district,
        upazila,
        recordDate,
        intendedDate,
        visitors,
      });
    }

    if (activities.includes("not_interested_loading_zig_zag_2")) {
      notInterestedCount += 1;
    }

    if (activities.includes("stop_loading_zig_zag_2")) {
      stoppedCount += 1;
      const rawReason = String(flat.zigzag_2_stop_reason ?? "").trim();
      const reason = rawReason || "No reason provided";
      stopReasonCounts.set(reason, (stopReasonCounts.get(reason) || 0) + 1);
      stoppedRecords.push({
        kilnId,
        kilnLabel,
        district,
        upazila,
        recordDate,
        visitors,
        reason,
      });
    }
  }

  // Chronological order for intended dates chart (putting "Not Specified" at the end)
  const intendedDatesChart: ChartDatum[] = Array.from(intendedDateCounts.entries())
    .map(([date, count]) => ({ key: date, label: date, count }))
    .sort((a, b) => {
      if (a.key === "Not Specified") return 1;
      if (b.key === "Not Specified") return -1;
      return a.key.localeCompare(b.key);
    });

  interestedRecords.sort((a, b) => {
    const ad = a.intendedDate || "9999-99-99";
    const bd = b.intendedDate || "9999-99-99";
    return ad.localeCompare(bd) || b.recordDate.localeCompare(a.recordDate);
  });

  stoppedRecords.sort((a, b) => b.recordDate.localeCompare(a.recordDate));

  return {
    interestedCount,
    notInterestedCount,
    stoppedCount,
    intendedDatesChart,
    interestedRecords,
    stopReasonBreakdown: sortedChartData(stopReasonCounts, false),
    stoppedRecords,
  };
}

export async function getCalendarAnalytics(filters: FilterParams): Promise<CalendarAnalytics> {
  const { repeats } = await fetchFilteredDocs(filters);
  const todayIso = getLocalTodayIso();
  const currentMonth = todayIso.slice(0, 7);

  const uniqueKilnSet = new Set<string>();
  const dayMap = new Map<string, CalendarKilnItem[]>();
  const unscheduledRecords: CalendarKilnItem[] = [];
  let totalRecords = 0;
  let fallbackDateCount = 0;

  for (const doc of repeats) {
    const flat = getFlat(doc);
    const activities = splitOdkTokens(flat.activities_done);
    if (!activities.includes("interested_loading_zig_zag_2")) continue;

    totalRecords += 1;
    const kilnId = String(flat.current_kiln_id ?? "").trim() || "Unknown Kiln";
    const kilnLabel = String(flat.current_kiln_label ?? "").trim() || kilnId;
    const district = extractDistrict(doc as Record<string, unknown>, true);
    const upazila = extractUpazila(doc as Record<string, unknown>, true);
    const visitors = splitOdkTokens(flat.visitor_repeat).map((v) => formatLabel(v));
    const recordDate = extractRecordDate(doc as Record<string, unknown>, true);
    const intendedDate = toIsoDateOnly(flat.zigzag_2_interested);

    if (kilnId !== "Unknown Kiln") uniqueKilnSet.add(kilnId);

    const calendarDate = intendedDate || recordDate;
    const usedFallbackDate = !intendedDate && Boolean(recordDate);
    if (usedFallbackDate) fallbackDateCount += 1;

    const item: CalendarKilnItem = {
      kilnId,
      kilnLabel,
      district,
      upazila,
      visitors,
      recordDate,
      intendedDate,
      calendarDate: calendarDate || "",
      usedFallbackDate,
    };

    if (!calendarDate) {
      unscheduledRecords.push(item);
      continue;
    }

    const list = dayMap.get(calendarDate) || [];
    list.push(item);
    dayMap.set(calendarDate, list);
  }

  const days: CalendarDayBucket[] = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, kilns]) => {
      kilns.sort((a, b) => a.kilnId.localeCompare(b.kilnId));
      const distinctKilns = new Set(kilns.map((k) => k.kilnId));
      return {
        date,
        kilnCount: distinctKilns.size,
        recordCount: kilns.length,
        kilns,
      };
    });

  const monthsWithEvents = Array.from(new Set(days.map((d) => d.date.slice(0, 7)))).sort();

  let defaultMonth = currentMonth;
  if (monthsWithEvents.length > 0 && !monthsWithEvents.includes(currentMonth)) {
    // Pick the nearest upcoming month with events, or the latest available month
    const upcoming = monthsWithEvents.find((m) => m >= currentMonth);
    defaultMonth = upcoming || monthsWithEvents[monthsWithEvents.length - 1];
  }

  return {
    totalRecords,
    uniqueKilns: uniqueKilnSet.size,
    scheduledDays: days.length,
    fallbackDateCount,
    todayIso,
    defaultMonth,
    monthsWithEvents,
    days,
    unscheduledRecords,
  };
}
