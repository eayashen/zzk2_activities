"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { CellValue, TableResult } from "@/lib/data-service";
import type { Timeframe } from "@/lib/filters";

interface DataTableCardProps {
  title: string;
  defaultSubtitle: string;
  apiUrl: string;
  exportUrl: string;
  defaultPageSize: number;
  searchPlaceholder: string;
  showModeBadge?: boolean;
  district: string;
  upazila: string;
  timeframe: Timeframe;
  activities: string[];
  visitors: string[];
  refreshToken: number;
}

function formatDateMaybe(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCell(value: CellValue | undefined): {
  display: string;
  raw: string;
  isEmpty: boolean;
} {
  if (value === undefined || value === null || value === "") {
    return { display: "—", raw: "", isEmpty: true };
  }
  const raw = String(value);
  const formattedDate = formatDateMaybe(raw);
  return { display: formattedDate || raw, raw, isEmpty: false };
}

export default function DataTableCard({
  title,
  defaultSubtitle,
  apiUrl,
  exportUrl,
  defaultPageSize,
  searchPlaceholder,
  showModeBadge = false,
  district,
  upazila,
  timeframe,
  activities,
  visitors,
  refreshToken,
}: DataTableCardProps) {
  const headingId = useId();
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [repeatGroup, setRepeatGroup] = useState("");

  const [data, setData] = useState<TableResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 260);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const activitiesKey = activities.join(",");
  const visitorsKey = visitors.join(",");

  // Reset pagination when global filters change
  useEffect(() => {
    setPage(1);
  }, [activitiesKey, district, timeframe, upazila, visitorsKey]);

  const loadTable = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
    });
    if (debouncedSearch) params.set("q", debouncedSearch);
    if (repeatGroup) params.set("repeat_group", repeatGroup);
    if (district) params.set("district", district);
    if (upazila) params.set("upazila", upazila);
    if (timeframe && timeframe !== "overall") params.set("timeframe", timeframe);
    if (activitiesKey) params.set("activities", activitiesKey);
    if (visitorsKey) params.set("visitors", visitorsKey);

    try {
      const response = await fetch(`${apiUrl}?${params.toString()}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || `HTTP ${response.status}`);
      }
      setData(payload as TableResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [
    activitiesKey,
    apiUrl,
    debouncedSearch,
    district,
    page,
    pageSize,
    repeatGroup,
    timeframe,
    upazila,
    visitorsKey,
  ]);

  useEffect(() => {
    void loadTable();
  }, [loadTable, refreshToken]);

  const exportHref = useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set("q", debouncedSearch);
    if (repeatGroup) params.set("repeat_group", repeatGroup);
    if (district) params.set("district", district);
    if (upazila) params.set("upazila", upazila);
    if (timeframe && timeframe !== "overall") params.set("timeframe", timeframe);
    if (activitiesKey) params.set("activities", activitiesKey);
    if (visitorsKey) params.set("visitors", visitorsKey);
    const qs = params.toString();
    return qs ? `${exportUrl}?${qs}` : exportUrl;
  }, [
    activitiesKey,
    debouncedSearch,
    district,
    exportUrl,
    repeatGroup,
    timeframe,
    upazila,
    visitorsKey,
  ]);

  const columns = data?.columns ?? [];
  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const currentPage = data?.page ?? page;
  const totalPages = data?.totalPages ?? 1;
  const repeatGroups = data?.repeatGroups ?? [];

  const modeLabel =
    data?.modeActive === "repeat"
      ? "Repeat Group Records"
      : data?.modeActive === "secondary"
        ? "Secondary & Audit Fields"
        : null;

  const subtitle =
    showModeBadge && data?.modeActive === "repeat"
      ? "Repeat-group activity rows linked to Table 1 via parent_submission_id."
      : showModeBadge && data?.modeActive === "secondary"
        ? "No repeat-group records synced yet; displaying secondary submission & system audit fields."
        : defaultSubtitle;

  const startRow = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endRow = Math.min(currentPage * pageSize, total);

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    if (wrapperRef.current) {
      wrapperRef.current.scrollTop = 0;
    }
  };

  return (
    <section className="table-card" aria-labelledby={headingId}>
      <div className="table-card-header">
        <div className="table-heading-group">
          <div className="heading-row">
            <h2 id={headingId}>{title}</h2>
            <span className="count-pill">
              {total.toLocaleString()} {total === 1 ? "row" : "rows"}
            </span>
            {showModeBadge && modeLabel && <span className="mode-pill">{modeLabel}</span>}
          </div>
          <p className="table-subtitle">{subtitle}</p>
        </div>

        <div className="table-actions">
          {repeatGroups.length > 1 && (
            <select
              className="select-control"
              aria-label="Filter by repeat group"
              value={repeatGroup}
              onChange={(e) => {
                setRepeatGroup(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All repeat groups</option>
              {repeatGroups.map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </select>
          )}

          <label className="search-field">
            <span className="sr-only">{searchPlaceholder}</span>
            <input
              type="search"
              placeholder={searchPlaceholder}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              autoComplete="off"
            />
          </label>

          <a className="btn btn-excel" href={exportHref} download>
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">
              <path
                d="M10 3v9m0 0-3.25-3.25M10 12l3.25-3.25M4 14.5v1.25A1.25 1.25 0 0 0 5.25 17h9.5A1.25 1.25 0 0 0 16 15.75V14.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Download Excel (.xlsx)
          </a>
        </div>
      </div>

      <div
        ref={wrapperRef}
        className="table-wrapper"
        tabIndex={0}
        role="region"
        aria-labelledby={headingId}
      >
        <table className="data-table">
          <caption className="sr-only">{title}</caption>
          {columns.length > 0 && (
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col} scope="col" title={col}>
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {error ? (
              <tr>
                <td colSpan={Math.max(columns.length, 1)} className="empty-cell">
                  Failed to load table: {error}
                </td>
              </tr>
            ) : loading && !data ? (
              <tr>
                <td colSpan={Math.max(columns.length, 1)} className="empty-cell">
                  Loading records…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={Math.max(columns.length, 1)} className="empty-cell">
                  No records match the current filters.
                </td>
              </tr>
            ) : (
              rows.map((row, rowIdx) => {
                const rowKey = `${String(row[columns[0]] ?? rowIdx)}-${rowIdx}`;
                return (
                  <tr key={rowKey}>
                    {columns.map((col, colIdx) => {
                      const { display, raw, isEmpty } = formatCell(row[col]);
                      if (colIdx === 0) {
                        return (
                          <th
                            key={col}
                            scope="row"
                            title={raw || undefined}
                            className={isEmpty ? "cell-muted" : undefined}
                          >
                            {display}
                          </th>
                        );
                      }
                      return (
                        <td
                          key={col}
                          data-label={col}
                          title={raw || undefined}
                          className={isEmpty ? "cell-muted" : undefined}
                        >
                          {display}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="table-footer">
        <div className="footer-info">
          {total === 0
            ? "Showing 0 records"
            : `Showing ${startRow.toLocaleString()}–${endRow.toLocaleString()} of ${total.toLocaleString()} records`}
          {loading && data ? " · Updating…" : ""}
        </div>

        <div className="pagination-controls">
          <label className="page-size-label">
            Rows:
            <select
              aria-label={`${title} rows per page`}
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value) || defaultPageSize);
                handlePageChange(1);
              }}
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn btn-page"
            disabled={currentPage <= 1 || loading}
            onClick={() => handlePageChange(currentPage - 1)}
          >
            Previous
          </button>
          <span className="page-indicator">
            Page {currentPage} of {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-page"
            disabled={currentPage >= totalPages || loading}
            onClick={() => handlePageChange(currentPage + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
