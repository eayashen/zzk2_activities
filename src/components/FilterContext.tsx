"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { SummaryResult } from "@/lib/data-service";
import {
  type FilterOptionsPayload,
  normalizeTimeframe,
  parseMultiParam,
  type Timeframe,
} from "@/lib/filters";

interface FilterContextValue {
  district: string;
  upazila: string;
  timeframe: Timeframe;
  activities: string[];
  visitors: string[];
  setDistrict: (value: string) => void;
  setUpazila: (value: string) => void;
  setTimeframe: (value: Timeframe) => void;
  setActivities: (values: string[]) => void;
  setVisitors: (values: string[]) => void;
  resetFilters: () => void;
  options: FilterOptionsPayload;
  summary: SummaryResult;
  refreshToken: number;
  refreshing: boolean;
  refreshAll: () => Promise<void>;
  buildQueryString: (extra?: Record<string, string | number | undefined>) => string;
}

const FilterContext = createContext<FilterContextValue | null>(null);

interface FilterProviderProps {
  initialOptions: FilterOptionsPayload;
  initialSummary: SummaryResult;
  children: ReactNode;
}

export function FilterProvider({
  initialOptions,
  initialSummary,
  children,
}: FilterProviderProps) {
  const [district, setDistrictState] = useState("");
  const [upazila, setUpazilaState] = useState("");
  const [timeframe, setTimeframeState] = useState<Timeframe>("overall");
  const [activities, setActivitiesState] = useState<string[]>([]);
  const [visitors, setVisitorsState] = useState<string[]>([]);
  const [options, setOptions] = useState<FilterOptionsPayload>(initialOptions);
  const [summary, setSummary] = useState<SummaryResult>(initialSummary);
  const [refreshToken, setRefreshToken] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  // Hydrate initial filters from URL query parameters on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlDistrict = (params.get("district") || "").trim();
    const urlUpazila = (params.get("upazila") || "").trim();
    const urlTimeframe = normalizeTimeframe(params.get("timeframe"));
    const urlActivities = parseMultiParam(params, "activities");
    const urlVisitors = parseMultiParam(params, "visitors");
    if (urlDistrict) setDistrictState(urlDistrict);
    if (urlUpazila) setUpazilaState(urlUpazila);
    if (urlTimeframe !== "overall") setTimeframeState(urlTimeframe);
    if (urlActivities.length > 0) setActivitiesState(urlActivities);
    if (urlVisitors.length > 0) setVisitorsState(urlVisitors);
  }, []);

  const syncUrl = useCallback(
    (
      nextDistrict: string,
      nextUpazila: string,
      nextTimeframe: Timeframe,
      nextActivities: string[],
      nextVisitors: string[]
    ) => {
      if (typeof window === "undefined") return;
      const url = new URL(window.location.href);
      if (nextDistrict) url.searchParams.set("district", nextDistrict);
      else url.searchParams.delete("district");

      if (nextUpazila) url.searchParams.set("upazila", nextUpazila);
      else url.searchParams.delete("upazila");

      if (nextTimeframe && nextTimeframe !== "overall") {
        url.searchParams.set("timeframe", nextTimeframe);
      } else {
        url.searchParams.delete("timeframe");
      }

      if (nextActivities.length > 0) {
        url.searchParams.set("activities", nextActivities.join(","));
      } else {
        url.searchParams.delete("activities");
      }

      if (nextVisitors.length > 0) {
        url.searchParams.set("visitors", nextVisitors.join(","));
      } else {
        url.searchParams.delete("visitors");
      }

      window.history.replaceState(null, "", url.pathname + url.search);
    },
    []
  );

  const setDistrict = useCallback(
    (nextDistrict: string) => {
      setDistrictState(nextDistrict);
      let nextUpazila = upazila;
      if (nextDistrict) {
        const allowed = options.upazilasByDistrict[nextDistrict] || [];
        if (nextUpazila && !allowed.includes(nextUpazila)) {
          nextUpazila = "";
          setUpazilaState("");
        }
      }
      syncUrl(nextDistrict, nextUpazila, timeframe, activities, visitors);
    },
    [activities, options.upazilasByDistrict, syncUrl, timeframe, upazila, visitors]
  );

  const setUpazila = useCallback(
    (nextUpazila: string) => {
      setUpazilaState(nextUpazila);
      syncUrl(district, nextUpazila, timeframe, activities, visitors);
    },
    [activities, district, syncUrl, timeframe, visitors]
  );

  const setTimeframe = useCallback(
    (nextTimeframe: Timeframe) => {
      setTimeframeState(nextTimeframe);
      syncUrl(district, upazila, nextTimeframe, activities, visitors);
    },
    [activities, district, syncUrl, upazila, visitors]
  );

  const setActivities = useCallback(
    (nextActivities: string[]) => {
      const cleaned = Array.from(new Set(nextActivities.map((v) => v.trim()).filter(Boolean)));
      setActivitiesState(cleaned);
      syncUrl(district, upazila, timeframe, cleaned, visitors);
    },
    [district, syncUrl, timeframe, upazila, visitors]
  );

  const setVisitors = useCallback(
    (nextVisitors: string[]) => {
      const cleaned = Array.from(new Set(nextVisitors.map((v) => v.trim()).filter(Boolean)));
      setVisitorsState(cleaned);
      syncUrl(district, upazila, timeframe, activities, cleaned);
    },
    [activities, district, syncUrl, timeframe, upazila]
  );

  const resetFilters = useCallback(() => {
    setDistrictState("");
    setUpazilaState("");
    setTimeframeState("overall");
    setActivitiesState([]);
    setVisitorsState([]);
    syncUrl("", "", "overall", [], []);
  }, [syncUrl]);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch("/api/filters", { cache: "no-store" });
      if (response.ok) {
        const payload = await response.json();
        setOptions({
          districts: payload.districts || [],
          allUpazilas: payload.allUpazilas || [],
          upazilasByDistrict: payload.upazilasByDistrict || {},
          activities: payload.activities || [],
          visitors: payload.visitors || [],
        });
        if (payload.summary) {
          setSummary(payload.summary as SummaryResult);
        }
      }
    } catch {
      // Individual pages show errors cleanly
    } finally {
      setRefreshToken((prev) => prev + 1);
      setRefreshing(false);
    }
  }, []);

  const buildQueryString = useCallback(
    (extra?: Record<string, string | number | undefined>) => {
      const params = new URLSearchParams();
      if (district) params.set("district", district);
      if (upazila) params.set("upazila", upazila);
      if (timeframe && timeframe !== "overall") params.set("timeframe", timeframe);
      if (activities.length > 0) params.set("activities", activities.join(","));
      if (visitors.length > 0) params.set("visitors", visitors.join(","));
      if (extra) {
        for (const [k, v] of Object.entries(extra)) {
          if (v !== undefined && String(v).trim() !== "") {
            params.set(k, String(v));
          }
        }
      }
      return params.toString();
    },
    [activities, district, timeframe, upazila, visitors]
  );

  const value = useMemo<FilterContextValue>(
    () => ({
      district,
      upazila,
      timeframe,
      activities,
      visitors,
      setDistrict,
      setUpazila,
      setTimeframe,
      setActivities,
      setVisitors,
      resetFilters,
      options,
      summary,
      refreshToken,
      refreshing,
      refreshAll,
      buildQueryString,
    }),
    [
      district,
      upazila,
      timeframe,
      activities,
      visitors,
      setDistrict,
      setUpazila,
      setTimeframe,
      setActivities,
      setVisitors,
      resetFilters,
      options,
      summary,
      refreshToken,
      refreshing,
      refreshAll,
      buildQueryString,
    ]
  );

  return <FilterContext.Provider value={value}>{children}</FilterContext.Provider>;
}

export function useFilters(): FilterContextValue {
  const ctx = useContext(FilterContext);
  if (!ctx) {
    throw new Error("useFilters must be used inside FilterProvider");
  }
  return ctx;
}
