# Activities View (`activities_view`)

A clean, light-themed **Next.js 15 (App Router) + React 19 + TypeScript** web application connected to the same MongoDB database and collection as `odk_data_sync`. It features 5 dedicated page/component modules, a shared global filter bar across every page, interactive visualizations, and the two verification tables with per-table `.xlsx` Excel downloads.

## 6 Page / Component Modules
1. **Dashboard** (`src/components/pages/dasboard.tsx` · `/dasboard` & `/`):
   - Pie chart of `daily_activities` from Table 1 (main submissions)
   - Bar chart of `activities_done` from Table 2 (repeat records)
2. **Activities** (`src/components/pages/activities.tsx` · `/activities`):
   - Tracks each kiln (`current_kiln_id`) chronologically across `Day 1`, `Day 2`, `Day 3`, `Day 4`, `Day 5`, … showing date, `activities_done`, and visitors from Table 2.
3. **Adopted** (`src/components/pages/addpted.tsx` · `/addpted`):
   - Overall adopted summary counter (`loading_zig_zag_2`), district-wise bar chart, and `visitor_repeat` ranking leaderboard (Top 5 by default with a **See More** toggle).
4. **Interested** (`src/components/pages/interested.tsx` · `/interested`):
   - Counts for `interested_loading_zig_zag_2`, `not_interested_loading_zig_zag_2`, and `stop_loading_zig_zag_2`; target-date chart from `zigzag_2_interested`; and stop-reason breakdown from `zigzag_2_stop_reason`.
5. **Calender** (`src/components/pages/Calender.tsx` · `/calender`):
   - Monthly calendar view of Table 2 interested kilns (`interested_loading_zig_zag_2`) mapped onto `zigzag_2_interested` dates (with fallback date support), showing kiln counts per date, clickable day details (`vata` / `current_kiln_id`, location, visitors), and month navigation.
6. **Dataset** (`src/components/pages/dataset.tsx` · `/dataset`):
   - Table 1 (Main Daily Activity Submissions) and Table 2 (Repeat Activity Records) with pagination, scrolling, search, and dedicated **Download Excel (.xlsx)** buttons on each table.

## Shared Filter Bar (All 5 Pages)
- **Row 1:** Dynamic `District` and `Upazila` dropdowns (Upazila automatically scopes to the selected District), plus multi-select `Activities` (from Table 2 `activities_done`) and `Visitor` (from Table 2 `visitor_repeat`) checkbox dropdowns with removable active chips and a `Reset Filters` button.
- **Row 2:** Timeframe tabs: `Overall` | `Month` | `Week` | `Today`.
- Filters persist across page navigation via URL query parameters and apply consistently to all charts, counters, rankings, kiln timelines, tables, and `.xlsx` exports.

## Setup & Run Instructions

1. **Enter the folder and install dependencies:**
   ```bash
   cd activities_view
   npm install
   ```

2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Ensure `MONGODB_URI`, `MONGODB_DB`, and `MONGODB_COLLECTION` match `odk_data_sync/.env`.

3. **Start the Next.js development server (port `8002`):**
   ```bash
   npm run dev
   ```
   Open **http://localhost:8002** in your browser.

4. **Production build (optional):**
   ```bash
   npm run build
   npm start
   ```
