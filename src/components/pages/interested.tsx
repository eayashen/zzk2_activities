"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { InterestedAnalytics } from "@/lib/analytics-service";
import { formatLabel } from "@/lib/filters";
import { useFilters } from "@/components/FilterContext";

const DEFAULT_PAGE_SIZE = 25;
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

export default function InterestedPageModule() {
  const { district, upazila, timeframe, activities, visitors, refreshToken, buildQueryString } =
    useFilters();
  const [data, setData] = useState<InterestedAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [interestedPage, setInterestedPage] = useState(1);
  const [interestedPageSize, setInterestedPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [stoppedPage, setStoppedPage] = useState(1);
  const [stoppedPageSize, setStoppedPageSize] = useState(DEFAULT_PAGE_SIZE);

  const interestedWrapperRef = useRef<HTMLDivElement | null>(null);
  const stoppedWrapperRef = useRef<HTMLDivElement | null>(null);

  const activitiesKey = activities.join(",");
  const visitorsKey = visitors.join(",");

  useEffect(() => {
    setInterestedPage(1);
    setStoppedPage(1);
  }, [activitiesKey, district, timeframe, upazila, visitorsKey]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const qs = buildQueryString({ view: "interested" });

    fetch(`/api/analytics?${qs}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        return json as InterestedAnalytics;
      })
      .then((payload) => {
        if (active) setData(payload);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activitiesKey, buildQueryString, district, refreshToken, timeframe, upazila, visitorsKey]);

  const interestedRecords = data?.interestedRecords ?? [];
  const interestedTotal = interestedRecords.length;
  const interestedTotalPages = Math.max(1, Math.ceil(interestedTotal / interestedPageSize));
  const safeInterestedPage = Math.min(interestedPage, interestedTotalPages);
  const interestedStartIdx = (safeInterestedPage - 1) * interestedPageSize;
  const interestedPageRows = interestedRecords.slice(
    interestedStartIdx,
    interestedStartIdx + interestedPageSize
  );
  const interestedStartRow = interestedTotal === 0 ? 0 : interestedStartIdx + 1;
  const interestedEndRow = Math.min(safeInterestedPage * interestedPageSize, interestedTotal);

  const stoppedRecords = data?.stoppedRecords ?? [];
  const stoppedTotal = stoppedRecords.length;
  const stoppedTotalPages = Math.max(1, Math.ceil(stoppedTotal / stoppedPageSize));
  const safeStoppedPage = Math.min(stoppedPage, stoppedTotalPages);
  const stoppedStartIdx = (safeStoppedPage - 1) * stoppedPageSize;
  const stoppedPageRows = stoppedRecords.slice(
    stoppedStartIdx,
    stoppedStartIdx + stoppedPageSize
  );
  const stoppedStartRow = stoppedTotal === 0 ? 0 : stoppedStartIdx + 1;
  const stoppedEndRow = Math.min(safeStoppedPage * stoppedPageSize, stoppedTotal);

  const handleInterestedPageChange = (nextPage: number) => {
    setInterestedPage(nextPage);
    if (interestedWrapperRef.current) {
      interestedWrapperRef.current.scrollTop = 0;
    }
  };

  const handleStoppedPageChange = (nextPage: number) => {
    setStoppedPage(nextPage);
    if (stoppedWrapperRef.current) {
      stoppedWrapperRef.current.scrollTop = 0;
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Interested, Not Interested &amp; Stopped</h1>
          <p>
            Tracks Zig-Zag 2 interest status, intended start dates, and stop reasons from Table 2.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card kpi-card--blue">
          <span className="kpi-label">Interested</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.interestedCount ?? 0).toLocaleString()}
          </span>
          <span className="kpi-sub">
            {/* <code>interested_loading_zig_zag_2</code> */}
          </span>
        </div>
        <div className="kpi-card kpi-card--amber">
          <span className="kpi-label">Not Interested</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.notInterestedCount ?? 0).toLocaleString()}
          </span>
          <span className="kpi-sub">
            {/* <code>not_interested_loading_zig_zag_2</code> */}
          </span>
        </div>
        <div className="kpi-card kpi-card--rose">
          <span className="kpi-label">Stopped</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.stoppedCount ?? 0).toLocaleString()}
          </span>
          <span className="kpi-sub">
            {/* <code>stop_loading_zig_zag_2</code> */}
          </span>
        </div>
      </div>

      <div className="panel-grid">
        {/* Intended / Target Dates Bar Chart
        <section className="panel-card" aria-labelledby="intended-dates-heading">
          <div className="panel-card-header">
            <div>
              <h2 id="intended-dates-heading">Intended Start Dates</h2>
              <p>
                Target dates from <code>zigzag_2_interested</code> for interested kilns
              </p>
            </div>
            <span className="count-pill">
              {(data?.interestedCount ?? 0).toLocaleString()} interested
            </span>
          </div>

          {loading && !data ? (
            <div className="empty-state">Loading target date chart…</div>
          ) : !data || data.intendedDatesChart.length === 0 ? (
            <div className="empty-state">
              No <code>interested_loading_zig_zag_2</code> records match the current filters.
            </div>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.intendedDatesChart}
                  margin={{ top: 12, right: 20, left: 4, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#0f172a", fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fill: "#475569", fontSize: 12 }} />
                  <Tooltip
                    formatter={(value) => [Number(value || 0).toLocaleString(), "Interested"]}
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderColor: "#cbd5e1",
                      borderRadius: "8px",
                      fontSize: "0.84rem",
                    }}
                  />
                  <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={56} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

         Stop Reasons Breakdown 
        <section className="panel-card" aria-labelledby="stop-reasons-heading">
          <div className="panel-card-header">
            <div>
              <h2 id="stop-reasons-heading">Why Kilns Stopped</h2>
              <p>
                Reason breakdown from <code>zigzag_2_stop_reason</code> where{" "}
                <code>activities_done</code> is <code>stop_loading_zig_zag_2</code>
              </p>
            </div>
            <span className="count-pill">
              {(data?.stoppedCount ?? 0).toLocaleString()} stopped
            </span>
          </div>

          {loading && !data ? (
            <div className="empty-state">Loading stop reasons…</div>
          ) : !data || data.stopReasonBreakdown.length === 0 ? (
            <div className="empty-state">
              No <code>stop_loading_zig_zag_2</code> records match the current filters.
            </div>
          ) : (
            <div className="reason-list">
              {data.stopReasonBreakdown.map((item) => (
                <div key={item.key} className="reason-row">
                  <span>{item.label}</span>
                  <span className="reason-count">{item.count.toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </section>*/}
      </div>

      {/* Interested Kilns Schedule Table */}
      <section className="table-card" aria-labelledby="interested-schedule-heading">
        <div className="table-card-header">
          <div className="table-heading-group">
            <div className="heading-row">
              <h2 id="interested-schedule-heading">Interested Kilns &amp; Target Dates</h2>
              <span className="count-pill">
                {interestedTotal.toLocaleString()} {interestedTotal === 1 ? "row" : "rows"}
              </span>
            </div>
          </div>
        </div>
        <div
          ref={interestedWrapperRef}
          className="table-wrapper"
          tabIndex={0}
          role="region"
          aria-labelledby="interested-schedule-heading"
        >
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Kiln ID</th>
                <th scope="col">Kiln Label</th>
                <th scope="col">Intended Date</th>
                <th scope="col">Visit Date</th>
                <th scope="col">District</th>
                <th scope="col">Upazila</th>
                <th scope="col">Visitors</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={7} className="empty-cell">
                    Loading records…
                  </td>
                </tr>
              ) : interestedPageRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty-cell">
                    No interested kiln records match the current filters.
                  </td>
                </tr>
              ) : (
                interestedPageRows.map((rec, idx) => (
                  <tr key={`${rec.kilnId}-${rec.recordDate}-${interestedStartIdx + idx}`}>
                    <th scope="row">{rec.kilnId}</th>
                    <td data-label="Kiln Label" title={rec.kilnLabel}>
                      {rec.kilnLabel}
                    </td>
                    <td data-label="Intended Date">
                      {rec.intendedDate || <span className="cell-muted">Not specified</span>}
                    </td>
                    <td data-label="Visit Date">{rec.recordDate}</td>
                    <td data-label="District">{rec.district ? formatLabel(rec.district) : "—"}</td>
                    <td data-label="Upazila">{rec.upazila ? formatLabel(rec.upazila) : "—"}</td>
                    <td data-label="Visitors">
                      {rec.visitors.length > 0 ? rec.visitors.join(", ") : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          <div className="footer-info">
            {interestedTotal === 0
              ? "Showing 0 records"
              : `Showing ${interestedStartRow.toLocaleString()}–${interestedEndRow.toLocaleString()} of ${interestedTotal.toLocaleString()} records`}
          </div>
          <div className="pagination-controls">
            <label className="page-size-label">
              Rows:
              <select
                aria-label="Interested Kilns rows per page"
                value={interestedPageSize}
                onChange={(e) => {
                  setInterestedPageSize(Number(e.target.value) || DEFAULT_PAGE_SIZE);
                  handleInterestedPageChange(1);
                }}
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn btn-page"
              disabled={safeInterestedPage <= 1 || loading}
              onClick={() => handleInterestedPageChange(safeInterestedPage - 1)}
            >
              Previous
            </button>
            <span className="page-indicator">
              Page {safeInterestedPage} of {interestedTotalPages}
            </span>
            <button
              type="button"
              className="btn btn-page"
              disabled={safeInterestedPage >= interestedTotalPages || loading}
              onClick={() => handleInterestedPageChange(safeInterestedPage + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Stopped Kilns Details Table */}
      <section className="table-card" aria-labelledby="stopped-details-heading">
        <div className="table-card-header">
          <div className="table-heading-group">
            <div className="heading-row">
              <h2 id="stopped-details-heading">Stopped Kilns &amp; Reasons</h2>
              <span className="count-pill">
                {stoppedTotal.toLocaleString()} {stoppedTotal === 1 ? "row" : "rows"}
              </span>
            </div>
          </div>
        </div>
        <div
          ref={stoppedWrapperRef}
          className="table-wrapper"
          tabIndex={0}
          role="region"
          aria-labelledby="stopped-details-heading"
        >
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Kiln ID</th>
                <th scope="col">Kiln Label</th>
                <th scope="col">Stop Reason</th>
                <th scope="col">Date</th>
                <th scope="col">District</th>
                <th scope="col">Upazila</th>
                <th scope="col">Visitors</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={7} className="empty-cell">
                    Loading records…
                  </td>
                </tr>
              ) : stoppedPageRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty-cell">
                    No stopped kiln records match the current filters.
                  </td>
                </tr>
              ) : (
                stoppedPageRows.map((rec, idx) => (
                  <tr key={`${rec.kilnId}-${rec.recordDate}-${stoppedStartIdx + idx}`}>
                    <th scope="row">{rec.kilnId}</th>
                    <td data-label="Kiln Label" title={rec.kilnLabel}>
                      {rec.kilnLabel}
                    </td>
                    <td data-label="Stop Reason" title={rec.reason}>
                      {rec.reason}
                    </td>
                    <td data-label="Date">{rec.recordDate}</td>
                    <td data-label="District">{rec.district ? formatLabel(rec.district) : "—"}</td>
                    <td data-label="Upazila">{rec.upazila ? formatLabel(rec.upazila) : "—"}</td>
                    <td data-label="Visitors">
                      {rec.visitors.length > 0 ? rec.visitors.join(", ") : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          <div className="footer-info">
            {stoppedTotal === 0
              ? "Showing 0 records"
              : `Showing ${stoppedStartRow.toLocaleString()}–${stoppedEndRow.toLocaleString()} of ${stoppedTotal.toLocaleString()} records`}
          </div>
          <div className="pagination-controls">
            <label className="page-size-label">
              Rows:
              <select
                aria-label="Stopped Kilns rows per page"
                value={stoppedPageSize}
                onChange={(e) => {
                  setStoppedPageSize(Number(e.target.value) || DEFAULT_PAGE_SIZE);
                  handleStoppedPageChange(1);
                }}
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn btn-page"
              disabled={safeStoppedPage <= 1 || loading}
              onClick={() => handleStoppedPageChange(safeStoppedPage - 1)}
            >
              Previous
            </button>
            <span className="page-indicator">
              Page {safeStoppedPage} of {stoppedTotalPages}
            </span>
            <button
              type="button"
              className="btn btn-page"
              disabled={safeStoppedPage >= stoppedTotalPages || loading}
              onClick={() => handleStoppedPageChange(safeStoppedPage + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
