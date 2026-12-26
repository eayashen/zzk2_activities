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
  type Timeframe,
} from "@/lib/filters";

interface FilterContextValue {
  district: string;
  upazila: string;
  timeframe: Timeframe;
  setDistrict: (value: string) => void;
  setUpazila: (value: string) => void;
  setTimeframe: (value: Timeframe) => void;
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
    if (urlDistrict) setDistrictState(urlDistrict);
    if (urlUpazila) setUpazilaState(urlUpazila);
    if (urlTimeframe !== "overall") setTimeframeState(urlTimeframe);
  }, []);

  const syncUrl = useCallback((nextDistrict: string, nextUpazila: string, nextTimeframe: Timeframe) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (nextDistrict) url.searchParams.set("district", nextDistrict);
    else url.searchParams.delete("district");
    if (nextUpazila) url.searchParams.set("upazila", nextUpazila);
    else url.searchParams.delete("upazila");
    if (nextTimeframe && nextTimeframe !== "overall") url.searchParams.set("timeframe", nextTimeframe);
    else url.searchParams.delete("timeframe");
    window.history.replaceState(null, "", url.pathname + url.search);
  }, []);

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
      syncUrl(nextDistrict, nextUpazila, timeframe);
    },
    [options.upazilasByDistrict, syncUrl, timeframe, upazila]
  );

  const setUpazila = useCallback(
    (nextUpazila: string) => {
      setUpazilaState(nextUpazila);
      syncUrl(district, nextUpazila, timeframe);
    },
    [district, syncUrl, timeframe]
  );

  const setTimeframe = useCallback(
    (nextTimeframe: Timeframe) => {
      setTimeframeState(nextTimeframe);
      syncUrl(district, upazila, nextTimeframe);
    },
    [district, syncUrl, upazila]
  );

  const resetFilters = useCallback(() => {
    setDistrictState("");
    setUpazilaState("");
    setTimeframeState("overall");
    syncUrl("", "", "overall");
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
      if (extra) {
        for (const [k, v] of Object.entries(extra)) {
          if (v !== undefined && String(v).trim() !== "") {
            params.set(k, String(v));
          }
        }
      }
      return params.toString();
    },
    [district, timeframe, upazila]
  );

  const value = useMemo<FilterContextValue>(
    () => ({
      district,
      upazila,
      timeframe,
      setDistrict,
      setUpazila,
      setTimeframe,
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
      setDistrict,
      setUpazila,
      setTimeframe,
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
