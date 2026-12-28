"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatLabel } from "@/lib/filters";

interface MultiSelectFilterProps {
  label: string;
  allLabel: string;
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
}

export default function MultiSelectFilter({
  label,
  allLabel,
  options,
  selected,
  onChange,
}: MultiSelectFilterProps) {
  const triggerId = useId();
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) => opt.toLowerCase().includes(q) || formatLabel(opt).toLowerCase().includes(q)
    );
  }, [options, search]);

  const toggleOption = (value: string) => {
    if (selectedSet.has(value)) {
      onChange(selected.filter((item) => item !== value));
    } else {
      onChange([...selected, value]);
    }
  };

  const buttonSummary =
    selected.length === 0
      ? `${allLabel} (${options.length})`
      : selected.length === 1
        ? formatLabel(selected[0])
        : `${selected.length} selected`;

  return (
    <div ref={containerRef} className="filter-field multi-select">
      <label htmlFor={triggerId}>{label}</label>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        className={`multi-select-trigger ${open ? "is-open" : ""} ${selected.length > 0 ? "has-selection" : ""}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="multi-select-trigger-text">{buttonSummary}</span>
        {selected.length > 0 && (
          <span className="multi-select-badge" aria-hidden="true">
            {selected.length}
          </span>
        )}
        <svg
          className="multi-select-chevron"
          viewBox="0 0 20 20"
          width="16"
          height="16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M5.5 7.75 10 12.25l4.5-4.5"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div
          id={panelId}
          className="multi-select-panel"
          role="group"
          aria-label={`${label} options`}
        >
          {options.length > 5 && (
            <div className="multi-select-search">
              <input
                type="search"
                placeholder={`Search ${label.toLowerCase()}…`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoComplete="off"
              />
            </div>
          )}

          <div className="multi-select-toolbar">
            <button
              type="button"
              className="multi-select-action"
              onClick={() => onChange([...options])}
              disabled={options.length === 0 || selected.length === options.length}
            >
              Select All
            </button>
            <button
              type="button"
              className="multi-select-action"
              onClick={() => onChange([])}
              disabled={selected.length === 0}
            >
              Clear (All)
            </button>
          </div>

          <div className="multi-select-options">
            {filteredOptions.length === 0 ? (
              <div className="multi-select-empty">No options available</div>
            ) : (
              filteredOptions.map((opt) => {
                const checked = selectedSet.has(opt);
                return (
                  <label key={opt} className="multi-select-option" title={opt}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOption(opt)}
                    />
                    <span className="multi-select-option-label">{formatLabel(opt)}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
