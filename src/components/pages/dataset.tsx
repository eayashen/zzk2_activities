"use client";

import DataTableCard from "@/components/DataTableCard";
import { useFilters } from "@/components/FilterContext";

export default function DatasetPageModule() {
  const { district, upazila, timeframe, activities, visitors, summary, refreshToken } =
    useFilters();

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Dataset &amp; Excel Verification</h1>
          <p>
            Inspect synchronized MongoDB rows across Table 1 and Table 2 and download each table
            separately as an <code>.xlsx</code> file. Both tables and exports respect the active top
            filters.
          </p>
        </div>
      </div>

      <DataTableCard
        title={summary.table1Title}
        defaultSubtitle={`Primary ODK submission records from ${summary.odkFormId}`}
        apiUrl="/api/tables/main"
        exportUrl="/api/export/main"
        defaultPageSize={summary.defaultPageSize}
        searchPlaceholder="Filter submissions…"
        district={district}
        upazila={upazila}
        timeframe={timeframe}
        activities={activities}
        visitors={visitors}
        refreshToken={refreshToken}
      />

      <DataTableCard
        title={summary.table2Title}
        defaultSubtitle="Repeat-group rows linked via parent_submission_id (or secondary submission audit fields when no repeat groups exist)"
        apiUrl="/api/tables/secondary"
        exportUrl="/api/export/secondary"
        defaultPageSize={summary.defaultPageSize}
        searchPlaceholder="Filter records…"
        showModeBadge
        district={district}
        upazila={upazila}
        timeframe={timeframe}
        activities={activities}
        visitors={visitors}
        refreshToken={refreshToken}
      />
    </>
  );
}
