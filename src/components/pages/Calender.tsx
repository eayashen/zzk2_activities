"use client";

import { useEffect, useMemo, useState } from "react";
import type { CalendarAnalytics, CalendarDayBucket } from "@/lib/analytics-service";
import { formatLabel } from "@/lib/filters";
import { useFilters } from "@/components/FilterContext";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function parseMonthKey(monthKey: string): { year: number; monthIndex: number } {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/);
  if (match) {
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    if (monthIndex >= 0 && monthIndex <= 11) {
      return { year, monthIndex };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), monthIndex: now.getMonth() };
}

function toMonthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
}

function shiftMonth(monthKey: string, delta: number): string {
  const { year, monthIndex } = parseMonthKey(monthKey);
  const dt = new Date(Date.UTC(year, monthIndex + delta, 1));
  return toMonthKey(dt.getUTCFullYear(), dt.getUTCMonth());
}

function formatMonthLabel(monthKey: string): string {
  const { year, monthIndex } = parseMonthKey(monthKey);
  const dt = new Date(Date.UTC(year, monthIndex, 1));
  return dt.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatShortMonth(monthKey: string): string {
  const { year, monthIndex } = parseMonthKey(monthKey);
  const dt = new Date(Date.UTC(year, monthIndex, 1));
  return dt.toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatFullDate(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return dt.toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

interface CalendarCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

function buildMonthGrid(monthKey: string): CalendarCell[] {
  const { year, monthIndex } = parseMonthKey(monthKey);
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const startWeekday = firstOfMonth.getUTCDay(); // 0 = Sun
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const totalSlots = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalSlots; i += 1) {
    const dt = new Date(Date.UTC(year, monthIndex, 1 - startWeekday + i));
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth();
    const d = dt.getUTCDate();
    cells.push({
      isoDate: `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      dayNumber: d,
      inCurrentMonth: y === year && m === monthIndex,
    });
  }
  return cells;
}

export default function CalenderPageModule() {
  const { district, upazila, timeframe, activities, visitors, refreshToken, buildQueryString } =
    useFilters();

  const [data, setData] = useState<CalendarAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeMonth, setActiveMonth] = useState<string>(() => {
    const now = new Date();
    return toMonthKey(now.getFullYear(), now.getMonth());
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;
  });
  const [hasManuallySelectedDate, setHasManuallySelectedDate] = useState(false);
  const [hasManuallyNavigatedMonth, setHasManuallyNavigatedMonth] = useState(false);

  const filterKey = `${district}|${upazila}|${timeframe}|${activities.join(",")}|${visitors.join(",")}`;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const qs = buildQueryString({ view: "calender" });

    fetch(`/api/analytics?${qs}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        return json as CalendarAnalytics;
      })
      .then((payload) => {
        if (!active) return;
        setData(payload);

        // Default to today's month and today's date unless user manually navigated/selected
        const todayMonth = payload.todayIso.slice(0, 7);
        if (!hasManuallyNavigatedMonth) {
          setActiveMonth(todayMonth);
        }
        if (!hasManuallySelectedDate) {
          setSelectedDate(payload.todayIso);
        }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildQueryString, filterKey, refreshToken]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarDayBucket>();
    for (const bucket of data?.days || []) {
      map.set(bucket.date, bucket);
    }
    return map;
  }, [data?.days]);

  const monthCells = useMemo(() => buildMonthGrid(activeMonth), [activeMonth]);

  const monthDaysWithEvents = useMemo(() => {
    return (data?.days || []).filter((d) => d.date.startsWith(activeMonth));
  }, [activeMonth, data?.days]);

  const monthKilnCount = useMemo(() => {
    const kilnIds = new Set<string>();
    for (const day of monthDaysWithEvents) {
      for (const k of day.kilns) kilnIds.add(k.kilnId);
    }
    return kilnIds.size;
  }, [monthDaysWithEvents]);

  const selectedDayBucket = selectedDate ? eventsByDate.get(selectedDate) || null : null;
  const todayIso = data?.todayIso || "";
  const currentMonthKey = todayIso ? todayIso.slice(0, 7) : activeMonth;

  const upcomingScheduledDays = useMemo(() => {
    if (!todayIso) return 0;
    return (data?.days || []).filter((d) => d.date > todayIso).length;
  }, [data?.days, todayIso]);

  const handleChangeMonth = (nextMonth: string) => {
    setHasManuallyNavigatedMonth(true);
    setActiveMonth(nextMonth);
    if (nextMonth === currentMonthKey && todayIso) {
      setHasManuallySelectedDate(true);
      setSelectedDate(todayIso);
      return;
    }
    const matching = (data?.days || []).find((d) => d.date.startsWith(nextMonth));
    if (matching) {
      setHasManuallySelectedDate(true);
      setSelectedDate(matching.date);
    }
  };

  const handleSelectCell = (cell: CalendarCell) => {
    if (!cell.inCurrentMonth) {
      setHasManuallyNavigatedMonth(true);
      setActiveMonth(cell.isoDate.slice(0, 7));
    }
    setHasManuallySelectedDate(true);
    setSelectedDate(cell.isoDate);
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Calender (Interested Kilns)</h1>
          <p>
            Monthly schedule of kilns interested zig-zag 2 in Table 2.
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
          <span className="kpi-label">Interested Kilns</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.uniqueKilns ?? 0).toLocaleString()}
          </span>
          <span className="kpi-sub">
            {(data?.totalRecords ?? 0).toLocaleString()} interested{" "}
            {(data?.totalRecords ?? 0) === 1 ? "record" : "records"}
          </span>
        </div>
        <div className="kpi-card kpi-card--teal">
          <span className="kpi-label">Scheduled Visits</span>
          <span className="kpi-value">
            {loading && !data ? "—" : upcomingScheduledDays.toLocaleString()}
          </span>
          <span className="kpi-sub">Days upcoming</span>
        </div>
        <div className="kpi-card kpi-card--emerald">
          <span className="kpi-label">Kilns in {formatShortMonth(activeMonth)}</span>
          <span className="kpi-value">
            {loading && !data ? "—" : monthKilnCount.toLocaleString()}
          </span>
          <span className="kpi-sub">
            {monthDaysWithEvents.length} active{" "}
            {monthDaysWithEvents.length === 1 ? "date" : "dates"}
          </span>
        </div>
        <div className="kpi-card kpi-card--amber">
          <span className="kpi-label">Selected Date Kilns</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (selectedDayBucket?.kilnCount ?? 0).toLocaleString()}
          </span>
          <span className="kpi-sub">{selectedDate || "Click any date"}</span>
        </div>
      </div>

      <div className="calendar-layout">
        {/* Monthly Calendar Grid */}
        <section className="panel-card calendar-card" aria-labelledby="calendar-month-heading">
          <div className="calendar-toolbar">
            <div>
              <h2 id="calendar-month-heading">{formatMonthLabel(activeMonth)}</h2>
            </div>

            <div className="calendar-nav-controls">
              <button
                type="button"
                className="btn btn-page"
                onClick={() => handleChangeMonth(shiftMonth(activeMonth, -1))}
                aria-label="Previous month"
              >
                &larr; Prev
              </button>
              <button
                type="button"
                className="btn btn-page"
                onClick={() => handleChangeMonth(currentMonthKey)}
                disabled={activeMonth === currentMonthKey}
              >
                Current Month
              </button>
              <button
                type="button"
                className="btn btn-page"
                onClick={() => handleChangeMonth(shiftMonth(activeMonth, 1))}
                aria-label="Next month"
              >
                Next &rarr;
              </button>
            </div>
          </div>

          {data && data.monthsWithEvents.length > 0 && (
            <div className="calendar-month-jumps" aria-label="Jump to months with interested kilns">
              <span className="calendar-jump-label">Active months:</span>
              {data.monthsWithEvents.map((mKey) => (
                <button
                  key={mKey}
                  type="button"
                  className={`calendar-jump-pill ${mKey === activeMonth ? "is-active" : ""}`}
                  onClick={() => handleChangeMonth(mKey)}
                >
                  {formatShortMonth(mKey)}
                </button>
              ))}
            </div>
          )}

          {loading && !data ? (
            <div className="empty-state">Loading calendar schedule…</div>
          ) : (
            <div className="calendar-grid-scroll">
              <div className="calendar-weekdays" role="row">
                {WEEKDAYS.map((dayName) => (
                  <div key={dayName} className="calendar-weekday" role="columnheader">
                    {dayName}
                  </div>
                ))}
              </div>

              <div className="calendar-grid" role="grid" aria-label={formatMonthLabel(activeMonth)}>
                {monthCells.map((cell) => {
                  const bucket = eventsByDate.get(cell.isoDate);
                  const isToday = Boolean(todayIso && cell.isoDate === todayIso);
                  const isPast = Boolean(todayIso && cell.isoDate < todayIso);
                  const isUpcoming = Boolean(todayIso && cell.isoDate > todayIso);
                  const isSelected = cell.isoDate === selectedDate;
                  const hasEvents = Boolean(bucket && bucket.kilns.length > 0);
                  const previewKilns = bucket ? bucket.kilns.slice(0, 2) : [];
                  const extraKilns = bucket ? Math.max(bucket.kilns.length - 2, 0) : 0;

                  return (
                    <button
                      key={cell.isoDate}
                      type="button"
                      className={[
                        "calendar-cell",
                        cell.inCurrentMonth ? "" : "is-outside",
                        isPast ? "is-past" : "",
                        isToday ? "is-today" : "",
                        isUpcoming ? "is-upcoming" : "",
                        hasEvents ? "has-events" : "",
                        isSelected ? "is-selected" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      aria-pressed={isSelected}
                      aria-label={`${cell.isoDate}${bucket
                        ? `, ${bucket.kilnCount} interested ${bucket.kilnCount === 1 ? "kiln" : "kilns"
                        }`
                        : ", no interested kilns"
                        }`}
                      onClick={() => handleSelectCell(cell)}
                    >
                      <div className="calendar-cell-head">
                        <span className="calendar-day-num">{cell.dayNumber}</span>
                        {bucket && (
                          <span className="calendar-count-badge">
                            {bucket.kilnCount}
                            <span className="calendar-count-unit">
                              {" "}
                              {bucket.kilnCount === 1 ? "kiln" : "kilns"}
                            </span>
                          </span>
                        )}
                      </div>

                      {hasEvents && (
                        <div className="calendar-cell-kilns">
                          {previewKilns.map((k, idx) => (
                            <span
                              key={`${cell.isoDate}-${k.kilnId}-${idx}`}
                              className="calendar-kiln-pill"
                              title={k.kilnLabel}
                            >
                              {k.kilnId}
                            </span>
                          ))}
                          {extraKilns > 0 && (
                            <span className="calendar-kiln-more">+{extraKilns} more</span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {data && data.fallbackDateCount > 0 && (
            <p className="calendar-footnote">
              Note: {data.fallbackDateCount}{" "}
              {data.fallbackDateCount === 1 ? "record had" : "records had"} an empty{" "}
              <code>zigzag_2_interested</code> date and fell back to the visit/submission date.
            </p>
          )}
        </section>

        {/* Selected Date Detail Panel */}
        <aside className="panel-card calendar-detail-card" aria-labelledby="selected-day-heading">
          <div className="panel-card-header">
            <div>
              <h2 id="selected-day-heading">
                {selectedDate ? formatFullDate(selectedDate) : "Select a Date"}
              </h2>
              <p>Interested kilns scheduled for this date</p>
            </div>
            <span className="count-pill">
              {(selectedDayBucket?.kilnCount ?? 0).toLocaleString()}{" "}
              {(selectedDayBucket?.kilnCount ?? 0) === 1 ? "kiln" : "kilns"}
            </span>
          </div>

          {loading && !data ? (
            <div className="empty-state">Loading day details…</div>
          ) : selectedDayBucket && selectedDayBucket.kilns.length > 0 ? (
            <div className="calendar-detail-list">
              {selectedDayBucket.kilns.map((item, idx) => (
                <article
                  key={`${item.kilnId}-${item.calendarDate}-${idx}`}
                  className="calendar-kiln-card"
                >
                  <div className="calendar-kiln-card-top">
                    <span className="kiln-id-badge">ID: {item.kilnId}</span>
                    {item.usedFallbackDate ? (
                      <span className="calendar-fallback-tag" title="zigzag_2_interested was empty">
                        Fallback date
                      </span>
                    ) : (
                      <span className="calendar-target-tag">Target date</span>
                    )}
                  </div>

                  <div className="calendar-kiln-name">{item.kilnLabel}</div>

                  <div className="calendar-kiln-meta">
                    {(item.district || item.upazila) && (
                      <div>
                        <strong>Location:</strong>{" "}
                        {[
                          item.district ? formatLabel(item.district) : "",
                          item.upazila ? formatLabel(item.upazila) : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    )}
                    {item.visitors.length > 0 && (
                      <div>
                        <strong>Visitor:</strong> {item.visitors.join(", ")}
                      </div>
                    )}
                    {item.recordDate && (
                      <div>
                        <strong>Visit Date:</strong> {item.recordDate}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              {data && data.totalRecords === 0
                ? "No interested kilns match the current top filters."
                : "No interested kilns scheduled on this date."}
            </div>
          )}

          {/* Quick list of active dates in the currently viewed month */}
          {monthDaysWithEvents.length > 0 && (
            <div className="calendar-month-list">
              <h3>Dates in {formatShortMonth(activeMonth)}</h3>
              <div className="calendar-date-chips">
                {monthDaysWithEvents.map((day) => {
                  const chipTone = !todayIso
                    ? ""
                    : day.date === todayIso
                      ? "calendar-date-chip--today"
                      : day.date < todayIso
                        ? "calendar-date-chip--past"
                        : "calendar-date-chip--upcoming";
                  return (
                    <button
                      key={day.date}
                      type="button"
                      className={`calendar-date-chip ${chipTone} ${day.date === selectedDate ? "is-active" : ""}`}
                      onClick={() => {
                        setHasManuallySelectedDate(true);
                        setSelectedDate(day.date);
                      }}
                    >
                      <span>{day.date}</span>
                      <span className="calendar-date-chip-count">{day.kilnCount}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Unscheduled fallback table (only shown if any interested row lacked every date) */}
      {data && data.unscheduledRecords.length > 0 && (
        <section className="table-card" aria-labelledby="unscheduled-kilns-heading">
          <div className="table-card-header">
            <div className="table-heading-group">
              <div className="heading-row">
                <h2 id="unscheduled-kilns-heading">Interested Kilns Missing Valid Dates</h2>
                <span className="count-pill">{data.unscheduledRecords.length} rows</span>
              </div>
              <p className="table-subtitle">
                Records where both <code>zigzag_2_interested</code> and fallback dates were empty or
                unparseable.
              </p>
            </div>
          </div>
          <div
            className="table-wrapper"
            tabIndex={0}
            role="region"
            aria-labelledby="unscheduled-kilns-heading"
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Kiln ID</th>
                  <th scope="col">Kiln Label</th>
                  <th scope="col">District</th>
                  <th scope="col">Upazila</th>
                  <th scope="col">Visitors</th>
                </tr>
              </thead>
              <tbody>
                {data.unscheduledRecords.map((rec, idx) => (
                  <tr key={`${rec.kilnId}-unscheduled-${idx}`}>
                    <th scope="row">{rec.kilnId}</th>
                    <td data-label="Kiln Label">{rec.kilnLabel}</td>
                    <td data-label="District">{rec.district ? formatLabel(rec.district) : "—"}</td>
                    <td data-label="Upazila">{rec.upazila ? formatLabel(rec.upazila) : "—"}</td>
                    <td data-label="Visitors">
                      {rec.visitors.length > 0 ? rec.visitors.join(", ") : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
