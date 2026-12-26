"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardAnalytics } from "@/lib/analytics-service";
import { useFilters } from "@/components/FilterContext";

const PIE_COLORS = [
  "#2563eb",
  "#0f766e",
  "#d97706",
  "#7c3aed",
  "#db2777",
  "#0284c7",
  "#059669",
  "#64748b",
];

const ACTIVITY_BAR_COLOR_MAP: Record<string, string> = {
  loading_zig_zag_2: "#059669",
  cont_loading_zig_zag_2: "#0f766e",
  interested_loading_zig_zag_2: "#2563eb",
  not_interested_loading_zig_zag_2: "#d97706",
  stop_loading_zig_zag_2: "#e11d48",
  train_workers: "#7c3aed",
  meeting_training: "#0284c7",
  singleman_firing: "#ea580c",
  other: "#64748b",
};

function getActivityBarColor(key: string, index: number): string {
  return ACTIVITY_BAR_COLOR_MAP[key] || PIE_COLORS[index % PIE_COLORS.length];
}

export default function DasboardPageModule() {
  const { district, upazila, timeframe, refreshToken, buildQueryString } = useFilters();
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const qs = buildQueryString({ view: "dasboard" });

    fetch(`/api/analytics?${qs}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        return json as DashboardAnalytics;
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

  const pieTotal = (data?.dailyActivitiesPie || []).reduce((sum, item) => sum + item.count, 0);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p>
            Overview of daily activities from Table 1 (main submissions) and activities done from
            Table 2 (kiln repeat records).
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
          <span className="kpi-label">Main Submissions (Table 1)</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.totalSubmissions ?? 0).toLocaleString()}
          </span>
          {/* <span className="kpi-sub">Matching current filters</span> */}
        </div>
        <div className="kpi-card kpi-card--teal">
          <span className="kpi-label">Kiln Activity Rows (Table 2)</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.totalRepeatRecords ?? 0).toLocaleString()}
          </span>
          {/* <span className="kpi-sub">Repeat activity entries</span> */}
        </div>
        <div className="kpi-card kpi-card--emerald">
          <span className="kpi-label">Unique Kilns Tracked</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.uniqueKilns ?? 0).toLocaleString()}
          </span>
          {/* <span className="kpi-sub">Distinct current_kiln_id</span> */}
        </div>
        <div className="kpi-card kpi-card--amber">
          <span className="kpi-label">Active Districts</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.activeDistricts ?? 0).toLocaleString()}
          </span>
          {/* <span className="kpi-sub">Districts with activity</span> */}
        </div>
      </div>

      <div className="panel-grid">
        {/* Pie Chart: daily_activities (Table 1) */}
        <section className="panel-card" aria-labelledby="pie-daily-activities">
          <div className="panel-card-header">
            <div>
              <h2 id="pie-daily-activities">Daily Activities Distribution</h2>
              <p>
                Variable <code>daily_activities</code> from Table 1
              </p>
            </div>
            <span className="count-pill">{pieTotal.toLocaleString()} selections</span>
          </div>

          {loading && !data ? (
            <div className="empty-state">Loading chart…</div>
          ) : !data || data.dailyActivitiesPie.length === 0 ? (
            <div className="empty-state">
              No <code>daily_activities</code> records match the current filters.
            </div>
          ) : (
            <>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.dailyActivitiesPie}
                      dataKey="count"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={62}
                      outerRadius={112}
                      paddingAngle={2}
                      stroke="#ffffff"
                      strokeWidth={2}
                    >
                      {data.dailyActivitiesPie.map((entry, index) => (
                        <Cell
                          key={entry.key}
                          fill={PIE_COLORS[index % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => {
                        const n = Number(value || 0);
                        const pct = pieTotal > 0 ? ((n / pieTotal) * 100).toFixed(1) : "0.0";
                        return [`${n.toLocaleString()} (${pct}%)`, "Count"];
                      }}
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderColor: "#cbd5e1",
                        borderRadius: "8px",
                        fontSize: "0.84rem",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="legend-list">
                {data.dailyActivitiesPie.map((item, idx) => {
                  const pct = pieTotal > 0 ? Math.round((item.count / pieTotal) * 100) : 0;
                  return (
                    <div key={item.key} className="legend-item" title={item.key}>
                      <span className="legend-left">
                        <span
                          className="legend-swatch"
                          style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                        />
                        <span className="legend-name">{item.label}</span>
                      </span>
                      <span className="legend-count">
                        {item.count.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* Bar Chart: activities_done (Table 2) */}
        <section className="panel-card" aria-labelledby="bar-activities-done">
          <div className="panel-card-header">
            <div>
              <h2 id="bar-activities-done">Activities Done Breakdown</h2>
              <p>
                Variable <code>activities_done</code> from Table 2
              </p>
            </div>
            <span className="count-pill">
              {(data?.activitiesDoneBar.length ?? 0).toLocaleString()} types
            </span>
          </div>

          {loading && !data ? (
            <div className="empty-state">Loading chart…</div>
          ) : !data || data.activitiesDoneBar.length === 0 ? (
            <div className="empty-state">
              No <code>activities_done</code> records match the current filters.
            </div>
          ) : (
            <div className="chart-box" style={{ height: 370 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.activitiesDoneBar}
                  layout="vertical"
                  margin={{ top: 8, right: 42, left: 12, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: "#475569", fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={135}
                    tick={{ fill: "#0f172a", fontSize: 11 }}
                  />
                  <Tooltip
                    formatter={(value) => [Number(value || 0).toLocaleString(), "Records"]}
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderColor: "#cbd5e1",
                      borderRadius: "8px",
                      fontSize: "0.84rem",
                    }}
                  />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]} maxBarSize={28}>
                    {data.activitiesDoneBar.map((entry, index) => (
                      <Cell
                        key={entry.key}
                        fill={getActivityBarColor(entry.key, index)}
                      />
                    ))}
                    <LabelList
                      dataKey="count"
                      position="right"
                      offset={8}
                      fill="#0f172a"
                      fontSize={12}
                      fontWeight={600}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
