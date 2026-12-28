"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AdoptedAnalytics } from "@/lib/analytics-service";
import { useFilters } from "@/components/FilterContext";

const INITIAL_LEADERBOARD_COUNT = 5;

export default function AddptedPageModule() {
  const { district, upazila, timeframe, refreshToken, buildQueryString } = useFilters();
  const [data, setData] = useState<AdoptedAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAllVisitors, setShowAllVisitors] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const qs = buildQueryString({ view: "addpted" });

    fetch(`/api/analytics?${qs}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        return json as AdoptedAnalytics;
      })
      .then((payload) => {
        if (active) {
          setData(payload);
          setShowAllVisitors(false);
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
  }, [buildQueryString, district, refreshToken, timeframe, upazila]);

  const leaderboard = data?.visitorLeaderboard ?? [];
  const visibleVisitors = showAllVisitors
    ? leaderboard
    : leaderboard.slice(0, INITIAL_LEADERBOARD_COUNT);
  const hiddenCount = Math.max(leaderboard.length - INITIAL_LEADERBOARD_COUNT, 0);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Adopted (Zig-Zag 2.0)</h1>
          <p>
            Adoption summary, district-wise distribution, and visitor ranking from Table 2.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card kpi-card--emerald">
          <span className="kpi-label">Total Adopted</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.totalAdopted ?? 0).toLocaleString()}
          </span>
          <span className="kpi-sub">
            {/* Records with <code>loading_zig_zag_2</code> */}
          </span>
        </div>
        <div className="kpi-card kpi-card--teal">
          <span className="kpi-label">Unique Adopted Kilns</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.uniqueAdoptedKilns ?? 0).toLocaleString()}
          </span>
          {/* <span className="kpi-sub">Distinct kilns adopting Zig-Zag 2</span> */}
        </div>
        <div className="kpi-card kpi-card--blue">
          <span className="kpi-label">Districts with Adoption</span>
          <span className="kpi-value">
            {loading && !data ? "—" : (data?.byDistrict.length ?? 0).toLocaleString()}
          </span>
          {/* <span className="kpi-sub">Matching current filters</span> */}
        </div>
        <div className="kpi-card kpi-card--amber">
          <span className="kpi-label">Ranked Visitors</span>
          <span className="kpi-value">
            {loading && !data ? "—" : leaderboard.length.toLocaleString()}
          </span>
          <span className="kpi-sub">
            {/* From <code>visitor_repeat</code> */}
          </span>
        </div>
      </div>

      <div className="panel-grid">
        {/* District-wise Bar Chart */}
        <section className="panel-card" aria-labelledby="adopted-district-heading">
          <div className="panel-card-header">
            <div>
              <h2 id="adopted-district-heading">District-Wise Adopted Count</h2>
            </div>
            <span className="count-pill">
              {(data?.totalAdopted ?? 0).toLocaleString()} total
            </span>
          </div>

          {loading && !data ? (
            <div className="empty-state">Loading district chart…</div>
          ) : !data || data.byDistrict.length === 0 ? (
            <div className="empty-state">
              No adopted (<code>loading_zig_zag_2</code>) records match the current filters.
            </div>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.byDistrict}
                  margin={{ top: 26, right: 20, left: 4, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#0f172a", fontSize: 12 }}
                    interval={0}
                  />
                  <YAxis allowDecimals={false} tick={{ fill: "#475569", fontSize: 12 }} />
                  <Tooltip
                    formatter={(value) => [Number(value || 0).toLocaleString(), "Adopted"]}
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderColor: "#cbd5e1",
                      borderRadius: "8px",
                      fontSize: "0.84rem",
                    }}
                  />
                  <Bar dataKey="count" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={56}>
                    <LabelList
                      dataKey="count"
                      position="top"
                      offset={6}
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

        {/* Visitor Ranking Leaderboard */}
        <section className="panel-card" aria-labelledby="visitor-ranking-heading">
          <div className="panel-card-header">
            <div>
              <h2 id="visitor-ranking-heading">Visitor Adoption Ranking</h2>
            </div>
            <span className="count-pill">
              Showing {visibleVisitors.length} of {leaderboard.length}
            </span>
          </div>

          {loading && !data ? (
            <div className="empty-state">Loading visitor rankings…</div>
          ) : leaderboard.length === 0 ? (
            <div className="empty-state">
              No visitor adoption rankings available for the current filters.
            </div>
          ) : (
            <>
              <div className="leaderboard-list">
                {visibleVisitors.map((item) => (
                  <div key={item.visitor} className="leaderboard-row">
                    <span
                      className={`rank-badge ${item.rank <= 3 ? "rank-badge--top" : ""}`}
                    >
                      #{item.rank}
                    </span>
                    <div>
                      <div className="leaderboard-name">{item.label}</div>
                      <div className="leaderboard-meta">
                        <code>{item.visitor}</code> &middot; {item.uniqueKilns}{" "}
                        {item.uniqueKilns === 1 ? "kiln" : "kilns"}
                      </div>
                    </div>
                    <div className="leaderboard-score">
                      <strong>{item.count.toLocaleString()}</strong>
                      <span>adopted</span>
                    </div>
                  </div>
                ))}
              </div>

              {hiddenCount > 0 && (
                <div>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowAllVisitors((prev) => !prev)}
                  >
                    {showAllVisitors
                      ? "Show Top 5 Only"
                      : `See More (${hiddenCount} more ${hiddenCount === 1 ? "visitor" : "visitors"})`}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
