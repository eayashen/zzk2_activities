"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { formatLabel, type Timeframe } from "@/lib/filters";
import { useFilters } from "./FilterContext";
import MultiSelectFilter from "./MultiSelectFilter";

const NAV_ITEMS = [
  { href: "/dasboard", label: "Dashboard", aliases: ["/", "/dasboard", "/dashboard"] },
  { href: "/activities", label: "Activities", aliases: ["/activities"] },
  { href: "/addpted", label: "Adopted", aliases: ["/addpted", "/adopted"] },
  { href: "/interested", label: "Interested", aliases: ["/interested"] },
  { href: "/calender", label: "Calender", aliases: ["/calender", "/calendar"] },
  { href: "/dataset", label: "Dataset", aliases: ["/dataset"] },
];

const TIMEFRAMES: { id: Timeframe; label: string; hint: string }[] = [
  { id: "overall", label: "Overall", hint: "All synced dates" },
  { id: "month", label: "Month", hint: "Last 30 days" },
  { id: "week", label: "Week", hint: "Last 7 days" },
  { id: "today", label: "Today", hint: "Today's records" },
];

function formatSyncTime(iso: string | null): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const headerRef = useRef<HTMLElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLUListElement | null>(null);
  const lastHeaderWidthRef = useRef(0);
  const isWideRef = useRef(false);

  const [isWide, setIsWide] = useState(false);
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const {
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
    refreshing,
    refreshAll,
    buildQueryString,
  } = useFilters();

  const closeMenu = useCallback(() => {
    const menu = menuRef.current;
    if (menu && typeof menu.hidePopover === "function" && menu.matches(":popover-open")) {
      try {
        menu.hidePopover();
      } catch {
        // Ignore if not currently in popover mode
      }
    }
    setFallbackOpen(false);
    setMenuOpen(false);
  }, []);

  // Measure whether the inline navbar fits cleanly without overflowing; collapse to popover menu otherwise
  useEffect(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const menu = menuRef.current;
    if (!header || !inner || !menu) return;

    const supportsPopover =
      typeof HTMLElement !== "undefined" && Object.hasOwn(HTMLElement.prototype, "popover");

    const syncLayout = (force = false) => {
      const currentWidth = header.clientWidth;
      if (!force && !isWideRef.current && currentWidth <= lastHeaderWidthRef.current) {
        lastHeaderWidthRef.current = currentWidth;
        return;
      }
      lastHeaderWidthRef.current = currentWidth;

      const wasOpen =
        supportsPopover && menu.hasAttribute("popover") && menu.matches(":popover-open");

      header.classList.add("is-measuring", "is-wide");
      menu.removeAttribute("popover");

      const fitsInline = inner.scrollWidth <= inner.clientWidth + 1;

      if (fitsInline) {
        isWideRef.current = true;
        setIsWide(true);
        setFallbackOpen(false);
        setMenuOpen(false);
      } else {
        header.classList.remove("is-wide");
        if (supportsPopover) {
          menu.setAttribute("popover", "auto");
          if (wasOpen) {
            try {
              menu.showPopover();
            } catch {
              // Ignore if not top-layer ready
            }
          }
        }
        isWideRef.current = false;
        setIsWide(false);
      }

      requestAnimationFrame(() => {
        header.classList.remove("is-measuring");
      });
    };

    const handleToggle = (event: Event) => {
      const toggleEvt = event as ToggleEvent;
      setMenuOpen(toggleEvt.newState === "open");
    };

    menu.addEventListener("toggle", handleToggle);
    syncLayout(true);

    const observer = new ResizeObserver(() => syncLayout(false));
    observer.observe(header);
    observer.observe(menu);

    return () => {
      menu.removeEventListener("toggle", handleToggle);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    closeMenu();
  }, [closeMenu, pathname]);

  const handleMenuButtonClick = () => {
    const supportsPopover =
      typeof HTMLElement !== "undefined" && Object.hasOwn(HTMLElement.prototype, "popover");
    if (!supportsPopover) {
      setFallbackOpen((prev) => {
        const next = !prev;
        setMenuOpen(next);
        return next;
      });
    }
  };

  const availableUpazilas = district
    ? options.upazilasByDistrict[district] || []
    : options.allUpazilas;

  const hasActiveFilters = Boolean(
    district ||
      upazila ||
      timeframe !== "overall" ||
      activities.length > 0 ||
      visitors.length > 0
  );
  const filterQs = buildQueryString();
  const activeTimeframeMeta = TIMEFRAMES.find((t) => t.id === timeframe) || TIMEFRAMES[0];
  const activeNavItem = NAV_ITEMS.find((item) => item.aliases.includes(pathname)) || NAV_ITEMS[0];

  return (
    <div className="app-shell">
      <header ref={headerRef} className={`site-header ${isWide ? "is-wide" : ""}`}>
        <div ref={innerRef} className="header-inner">
          <div className="brand-group">
            <Link
              href={filterQs ? `/dasboard?${filterQs}` : "/dasboard"}
              className="brand-link"
            >
              <span className="brand-mark" aria-hidden="true">
                AV
              </span>
              <span className="brand-text">
                <span className="brand-title">Activities View</span>
                <span className="brand-sub">Daily Activity 2026–2027</span>
              </span>
            </Link>
          </div>

          <nav className="site-nav" aria-label="Primary">
            <button
              className="menu-button"
              type="button"
              {...({
                popovertarget: "site-menu",
                popovertargetaction: "toggle",
              } as Record<string, string>)}
              aria-controls="site-menu"
              aria-expanded={menuOpen}
              onClick={handleMenuButtonClick}
            >
              <svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
                <path
                  d="M3.5 5.5h13M3.5 10h13M3.5 14.5h13"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
              <span>{activeNavItem.label}</span>
            </button>

            <ul
              ref={menuRef}
              id="site-menu"
              className={`site-menu ${fallbackOpen ? "is-fallback-open" : ""}`}
              {...(!isWide ? ({ popover: "auto" } as Record<string, string>) : {})}
            >
              {NAV_ITEMS.map((item) => {
                const isActive = item.aliases.includes(pathname);
                const href = filterQs ? `${item.href}?${filterQs}` : item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={href}
                      className="nav-link"
                      aria-current={isActive ? "page" : undefined}
                      onClick={closeMenu}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="header-actions">
            <span
              className="meta-chip"
              title={`MongoDB: ${summary.mongodbDb}.${summary.mongodbCollection}`}
            >
              <span
                className={`meta-dot ${summary.connected ? "" : "is-offline"}`}
                aria-hidden="true"
              />
              <span className="meta-chip-text">
                Synced: {formatSyncTime(summary.latestSyncedAt)}
              </span>
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-refresh"
              onClick={() => void refreshAll()}
              disabled={refreshing}
              aria-label="Refresh MongoDB data"
            >
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>
      </header>

      <div className="layout">
        {/* Shared Filter Bar on ALL 5 Pages */}
        <section className="filter-panel" aria-label="Global Filters">
          {/* Row 1: District, Upazila, Activities (multi-select), Visitor (multi-select) */}
          <div className="filter-row filter-row--selects">
            <div className="filter-field">
              <label htmlFor="global-district-filter">District</label>
              <select
                id="global-district-filter"
                className="select-control"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
              >
                <option value="">All Districts ({options.districts.length})</option>
                {options.districts.map((d) => (
                  <option key={d} value={d}>
                    {formatLabel(d)}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-field">
              <label htmlFor="global-upazila-filter">Upazila</label>
              <select
                id="global-upazila-filter"
                className="select-control"
                value={upazila}
                onChange={(e) => setUpazila(e.target.value)}
              >
                <option value="">
                  {district
                    ? `All Upazilas in ${formatLabel(district)} (${availableUpazilas.length})`
                    : `All Upazilas (${availableUpazilas.length})`}
                </option>
                {availableUpazilas.map((u) => (
                  <option key={u} value={u}>
                    {formatLabel(u)}
                  </option>
                ))}
              </select>
            </div>

            <MultiSelectFilter
              label="Activities"
              allLabel="All Activities"
              options={options.activities}
              selected={activities}
              onChange={setActivities}
            />

            <MultiSelectFilter
              label="Visitor"
              allLabel="All Visitors"
              options={options.visitors}
              selected={visitors}
              onChange={setVisitors}
            />

            {hasActiveFilters && (
              <button type="button" className="btn btn-ghost" onClick={resetFilters}>
                Reset Filters
              </button>
            )}
          </div>

          {/* Active Multi-Select Chips (quick individual removal) */}
          {(activities.length > 0 || visitors.length > 0) && (
            <div className="active-chips-row" aria-label="Selected multi-select filters">
              {activities.map((act) => (
                <button
                  key={`act-${act}`}
                  type="button"
                  className="filter-chip filter-chip--activity"
                  onClick={() => setActivities(activities.filter((item) => item !== act))}
                  title={`Remove activity filter: ${act}`}
                >
                  <span>Activity: {formatLabel(act)}</span>
                  <span aria-hidden="true">&times;</span>
                </button>
              ))}
              {visitors.map((vis) => (
                <button
                  key={`vis-${vis}`}
                  type="button"
                  className="filter-chip filter-chip--visitor"
                  onClick={() => setVisitors(visitors.filter((item) => item !== vis))}
                  title={`Remove visitor filter: ${vis}`}
                >
                  <span>Visitor: {formatLabel(vis)}</span>
                  <span aria-hidden="true">&times;</span>
                </button>
              ))}
            </div>
          )}

          {/* Row 2: Overall | Month | Week | Today */}
          <div className="filter-row filter-row--timeframe">
            <div className="timeframe-tabs" role="group" aria-label="Timeframe filter">
              {TIMEFRAMES.map((tf) => {
                const isActive = timeframe === tf.id;
                return (
                  <button
                    key={tf.id}
                    type="button"
                    className={`timeframe-btn ${isActive ? "is-active" : ""}`}
                    aria-pressed={isActive}
                    onClick={() => setTimeframe(tf.id)}
                  >
                    {tf.label}
                  </button>
                );
              })}
            </div>

            <div className="filter-status-hint">
              <span>{activeTimeframeMeta.hint}</span>
              {district && (
                <>
                  <span aria-hidden="true">&middot;</span>
                  <span>District: {formatLabel(district)}</span>
                </>
              )}
              {upazila && (
                <>
                  <span aria-hidden="true">&middot;</span>
                  <span>Upazila: {formatLabel(upazila)}</span>
                </>
              )}
              {activities.length > 0 && (
                <>
                  <span aria-hidden="true">&middot;</span>
                  <span>
                    Activities: {activities.length === 1 ? formatLabel(activities[0]) : `${activities.length} selected`}
                  </span>
                </>
              )}
              {visitors.length > 0 && (
                <>
                  <span aria-hidden="true">&middot;</span>
                  <span>
                    Visitors: {visitors.length === 1 ? formatLabel(visitors[0]) : `${visitors.length} selected`}
                  </span>
                </>
              )}
            </div>
          </div>
        </section>

        {summary.error && (
          <div className="alert" role="alert">
            {summary.error}
          </div>
        )}

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
