"use client";

import { useEffect, useMemo, useState } from "react";
import type { ActivitiesAnalytics } from "@/lib/analytics-service";
import { formatLabel } from "@/lib/filters";
import { useFilters } from "@/components/FilterContext";

function formatInterestedDates(raw: string): string {
  return raw
    .split(",")
    .map((part) => {
      const trimmed = part.trim();
      const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!match) return trimmed;
      const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
      const monthName = dt.toLocaleDateString("en-US", {
        month: "short",
        timeZone: "UTC",
      });
      return `${monthName} ${Number(match[3])}`;
    })
    .filter(Boolean)
    .join(", ");
}

function activityChipVariant(code: string): string {
  if (code === "loading_zig_zag_2" || code === "cont_loading_zig_zag_2") {
    return "activity-chip activity-chip--adopted";
  }
  if (code === "interested_loading_zig_zag_2") {
    return "activity-chip activity-chip--interested";
  }
  if (code === "stop_loading_zig_zag_2" || code === "not_interested_loading_zig_zag_2") {
    return "activity-chip activity-chip--stopped";
  }
  return "activity-chip";
}

export default function ActivitiesPageModule() {
  const { district, upazila, timeframe, refreshToken, buildQueryString } = useFilters();
  const [data, setData] = useState<ActivitiesAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kilnQuery, setKilnQuery] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const qs = buildQueryString({ view: "activities" });

    fetch(`/api/analytics?${qs}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        return json as ActivitiesAnalytics;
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
  }, [buildQueryString, district, refreshToken, timeframe, upazila]);

  const filteredKilns = useMemo(() => {
    const kilns = data?.kilns ?? [];
    const q = kilnQuery.trim().toLowerCase();
    if (!q) return kilns;
    return kilns.filter(
      (k) =>
        k.kilnId.toLowerCase().includes(q) ||
        k.kilnLabel.toLowerCase().includes(q) ||
        k.district.toLowerCase().includes(q) ||
        k.upazila.toLowerCase().includes(q) ||
        k.days.some(
          (d) =>
            d.activities.some(
              (a) => a.code.toLowerCase().includes(q) || a.label.toLowerCase().includes(q)
            ) ||
            (d.otherActivity && d.otherActivity.toLowerCase().includes(q)) ||
            (d.interestedDate && d.interestedDate.toLowerCase().includes(q)) ||
            (d.stopReason && d.stopReason.toLowerCase().includes(q))
        )
    );
  }, [data?.kilns, kilnQuery]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Activities Timeline (By Kiln)</h1>
          <p>
            Chronological Day 1, Day 2, Day 3… progression per <code>current_kiln_id</code> from
            Table 2.
          </p>
        </div>
        <label className="search-field">
          <span className="sr-only">Search kilns by ID, name, or activity</span>
          <input
            type="search"
            placeholder="Search kiln ID or name…"
            value={kilnQuery}
            onChange={(e) => setKilnQuery(e.target.value)}
            autoComplete="off"
          />
        </label>
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card kpi-card--blue">
          <span className="kpi-label">Tracked Kilns</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.totalKilns ?? 0).toLocaleString()}
          </span>
          {/* <span className="kpi-sub">Unique current_kiln_id</span> */}
        </div>
        <div className="kpi-card kpi-card--teal">
          <span className="kpi-label">Multi-Day Kilns</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.multiDayKilns ?? 0).toLocaleString()}
          </span>
          {/* <span className="kpi-sub">Kilns with Day 2+ follow-ups</span> */}
        </div>
        <div className="kpi-card kpi-card--emerald">
          <span className="kpi-label">Longest Sequence</span>
          <span className="kpi-value">
            {loading && !data ? "—" : `Day ${data?.maxDaysTracked ?? 0}`}
          </span>
          {/* <span className="kpi-sub">Maximum days recorded on one kiln</span> */}
        </div>
        <div className="kpi-card kpi-card--amber">
          <span className="kpi-label">Table 2 Records</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.totalRepeatRecords ?? 0).toLocaleString()}
          </span>
          {/* <span className="kpi-sub">Matching active filters</span> */}
        </div>
      </div>

      {loading && !data ? (
        <div className="panel-card">
          <div className="empty-state">Loading kiln activity timelines…</div>
        </div>
      ) : filteredKilns.length === 0 ? (
        <div className="panel-card">
          <div className="empty-state">
            No kiln activity timelines match the current filters.
          </div>
        </div>
      ) : (
        <div className="kiln-list">
          {filteredKilns.map((kiln) => (
            <article key={kiln.kilnId} className="kiln-card">
              <header className="kiln-card-header">
                <div className="kiln-title-group">
                  <span className="kiln-id-badge">ID: {kiln.kilnId}</span>
                  <span className="kiln-name">{kiln.kilnLabel}</span>
                </div>
                <div className="kiln-meta">
                  {kiln.district && <span>{formatLabel(kiln.district)}</span>}
                  {kiln.upazila && (
                    <>
                      <span aria-hidden="true">&middot;</span>
                      <span>{formatLabel(kiln.upazila)}</span>
                    </>
                  )}
                  <span className="count-pill">
                    {kiln.totalDays} {kiln.totalDays === 1 ? "Day" : "Days"}
                  </span>
                </div>
              </header>

              <div className="day-track">
                {kiln.days.map((day) => (
                  <div key={`${kiln.kilnId}-day-${day.dayNumber}`} className="day-step">
                    <div className="day-step-head">
                      <span className="day-pill">Day {day.dayNumber}</span>
                      <span className="day-date">{day.date}</span>
                    </div>

                    <div className="activity-chips">
                      {day.activities.length > 0 ? (
                        day.activities.map((act) => (
                          <span
                            key={act.code}
                            className={activityChipVariant(act.code)}
                            title={act.code}
                          >
                            {act.label}
                          </span>
                        ))
                      ) : (
                        <span className="activity-chip">No activity recorded</span>
                      )}
                    </div>

                    {day.otherActivity && (
                      <div className="day-visitors">Other: {day.otherActivity}</div>
                    )}

                    {day.interestedDate && (
                      <div
                        className="day-detail day-detail--interested"
                        title={day.interestedDate}
                      >
                        <strong>Next follow-up:</strong> {formatInterestedDates(day.interestedDate)}
                      </div>
                    )}

                    {day.stopReason && (
                      <div className="day-detail day-detail--stopped">
                        <strong>Stop Reason:</strong> {day.stopReason}
                      </div>
                    )}

                    {day.visitors.length > 0 && (
                      <div className="day-visitors">Visitors: {day.visitors.join(", ")}</div>
                    )}
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
