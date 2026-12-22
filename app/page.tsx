"use client";

import { useEffect, useMemo, useState, type CSSProperties, useRef } from "react";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric"
});

/** `bar` is the id of the item whose bar the date belongs to; the tick takes its colour. */
type Marker = {
  at: Date;
  title: string;
  bar: string;
  /** Drops the label a line so it clears its neighbours; the tick runs down to it. */
  lower?: boolean;
  /** The side of the tick the label ends or starts at; centred when omitted. */
  align?: "start" | "end";
};

type ProgressItem = {
  id: string;
  title: string;
  accent: string;
  getRange?: (now: number) => { start: Date; end: Date };
  start?: Date;
  end?: Date;
  /** Kept in the codebase but not rendered on the home page. */
  hidden?: boolean;
  /** Dates to tick on this bar, with a short date label under each. */
  markers?: (now: number) => Marker[];
};

const winterBreakStart = new Date(2026, 11, 19);
const winterBreakEnd = new Date(2027, 0, 3, 23, 59, 59);

const semesterRange = (now: number) => {
  const firstSemesterEnd = new Date(2027, 1, 3, 23, 59, 59).getTime();
  if (now > firstSemesterEnd) {
    return {
      start: new Date(2027, 1, 4),
      end: new Date(2027, 4, 19, 23, 59, 59),
    };
  }
  return {
    start: new Date(2026, 8, 9),
    end: new Date(2027, 1, 3, 23, 59, 59),
  };
};

const items: ProgressItem[] = [
  {
    id: "summer",
    title: "Summer break",
    start: new Date(2026, 5, 25),
    end: new Date(2026, 8, 7, 23, 59, 59),
    accent: "var(--accent-peach)",
    hidden: true,
  },
  {
    id: "winter",
    title: "Winter break",
    start: winterBreakStart,
    end: winterBreakEnd,
    accent: "var(--accent-peach)",
  },
  {
    id: "semester",
    title: "Semester",
    accent: "var(--accent-lilac)",
    getRange: semesterRange,
  },
  {
    id: "year",
    title: "School year",
    start: new Date(2026, 8, 9),
    end: new Date(2027, 4, 19, 23, 59, 59),
    accent: "var(--accent-sky)",
  },
  {
    id: "school",
    title: "High school",
    start: new Date(2023, 8, 5),
    end: new Date(2027, 4, 19, 23, 59, 59),
    accent: "var(--accent-mint)",
    markers: (now: number) => {
      const semester = semesterRange(now);
      return [
        { at: semester.start, title: "Semester starts", bar: "semester" },
        { at: winterBreakStart, title: "Winter break starts", bar: "winter", lower: true, align: "end" },
        { at: winterBreakEnd, title: "Winter break ends", bar: "winter", lower: true, align: "start" },
        { at: semester.end, title: "Semester ends", bar: "semester" },
      ];
    },
  }
];

const accentOf = (id: string) => items.find(other => other.id === id)?.accent ?? "var(--muted)";

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const normalizeRange = (start: number, end: number) => {
  if (end <= start) {
    return { start: end, end: start };
  }
  return { start, end };
};

const formatDate = (date: Date) => dateFormat.format(date);
const markerFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const calculateDateDiffInDays = (end: Date, now: Date) => {
  const endUtc = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  const nowUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((endUtc - nowUtc) / MS_PER_DAY));
};

const ProgressBar = ({ item, now }: { item: ProgressItem; now: number }) => {
  const [unit, setUnit] = useState<"days" | "hours" | "seconds">("days");
  const [isOpen, setIsOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");
  const dropdownRef = useRef<HTMLDivElement>(null);
  const copyTimeoutRef = useRef<number | null>(null);

  const range = item.getRange ? item.getRange(now) : { start: item.start!, end: item.end! };
  const startMs = range.start.getTime();
  const endMs = range.end.getTime();
  const normalized = normalizeRange(startMs, endMs);
  const total = normalized.end - normalized.start;
  const elapsed = clamp(now - normalized.start, 0, total);
  const ratio = total === 0 ? 0 : elapsed / total;
  const percent = Math.round(ratio * 1000) / 10;
  const markers = (item.markers ? item.markers(now) : [])
    .map(marker => ({
      ...marker,
      label: markerFormat.format(marker.at),
      accent: accentOf(marker.bar),
      position: total === 0 ? 0 : clamp((marker.at.getTime() - normalized.start) / total, 0, 1) * 100,
    }))
    .sort((a, b) => a.position - b.position);
  // Keep labels near either end inside the bar's width.
  const labelAlign = (position: number) => (position > 94 ? "end" : position < 6 ? "start" : "center");

  const timeLeftMs = Math.max(0, normalized.end - now);
  const daysLeft = calculateDateDiffInDays(range.end, new Date(now));
  const hoursLeft = Math.ceil(timeLeftMs / (1000 * 60 * 60));
  const secondsLeft = Math.ceil(timeLeftMs / 1000);

  const ratePerMs = total === 0 ? 0 : 100 / total;
  const rates = {
    days: ratePerMs * MS_PER_DAY,
    hours: ratePerMs * (1000 * 60 * 60),
    seconds: ratePerMs * 1000,
  };
  const currentRate = rates[unit];
  const rateFormatted = currentRate === 0 ? "0" : currentRate < 1e-6 ? currentRate.toExponential(2) : Number(currentRate.toPrecision(3)).toString();

  const options: { value: "days" | "hours" | "seconds"; label: string }[] = [
    { value: "days", label: `${daysLeft} days left` },
    { value: "hours", label: `${hoursLeft} hours left` },
    { value: "seconds", label: `${secondsLeft} seconds left` },
  ];

  const currentLabel = options.find(opt => opt.value === unit)?.label;

  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/${item.id}/${unit}` : "";

  const clearCopyTimeout = () => {
    if (copyTimeoutRef.current !== null) {
      window.clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = null;
    }
  };

  const setCopyFeedback = (status: "copied" | "error") => {
    setCopyStatus(status);
    clearCopyTimeout();
    copyTimeoutRef.current = window.setTimeout(() => {
      setCopyStatus("idle");
      copyTimeoutRef.current = null;
    }, 2000);
  };

  const copyShareLink = async () => {
    if (!shareUrl || !navigator.clipboard) {
      setCopyFeedback("error");
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyFeedback("copied");
    } catch {
      setCopyFeedback("error");
    }
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => clearCopyTimeout();
  }, []);

  return (
    <article className="row" style={{ "--accent": item.accent } as CSSProperties}>
      <div className="row-top">
        <h2 className="row-title">{item.title}</h2>
        <span className="percent" aria-label={`${percent}% complete`}>
          {percent}%
        </span>
      </div>
      <div className="range">
        <span>{formatDate(range.start)}</span>
        <span>{formatDate(range.end)}</span>
      </div>
      <div className="progress-wrap">
        <div className="progress-track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-fill" style={{ width: `${percent}%` }} />
        </div>
        {markers.map(marker => (
          <span
            key={marker.title}
            className={`marker-tick${marker.lower ? " lower" : ""}`}
            style={{ left: `${marker.position}%`, "--marker-accent": marker.accent } as CSSProperties}
            title={`${marker.title}: ${formatDate(marker.at)}`}
            aria-hidden="true"
          />
        ))}
        {markers.length > 0 && (
          <div className="marker-labels">
            {markers.map(marker => (
              <span
                key={marker.title}
                className={`marker-label align-${marker.align ?? labelAlign(marker.position)}${marker.lower ? " lower" : ""}`}
                style={{ left: `${marker.position}%`, "--marker-accent": marker.accent } as CSSProperties}
                title={`${marker.title}: ${formatDate(marker.at)}`}
              >
                {marker.label}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="meta">
        <div className="dropdown" ref={dropdownRef}>
          <button
            className="dropdown-button"
            onClick={() => setIsOpen(!isOpen)}
            aria-label="Time left in different units"
            aria-expanded={isOpen}
          >
            {currentLabel}
          </button>
          {isOpen && (
            <div className="dropdown-menu">
              {options.map(option => (
                <button
                  key={option.value}
                  className={`dropdown-option ${option.value === unit ? "active" : ""}`}
                  onClick={() => {
                    setUnit(option.value);
                    setIsOpen(false);
                  }}
                  type="button"
                >
                  {option.label}
                </button>
              ))}
              <button
                className="dropdown-option"
                onClick={() => {
                  copyShareLink();
                  setIsOpen(false);
                }}
                type="button"
              >
                Share link
              </button>
            </div>
          )}
        </div>
        <span className="rate" aria-label={`Rate: +${rateFormatted}% per ${unit.slice(0, -1)}`}>
          +{rateFormatted}% / {unit.slice(0, -1)}
        </span>
        {copyStatus !== "idle" && (
          <span
            className={`copy-feedback ${copyStatus}`}
            role="status"
            aria-live="polite"
          >
            {copyStatus === "copied" ? "Link copied" : "Copy failed"}
          </span>
        )}
      </div>
    </article>
  );
};

export default function Home() {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1_000);

    return () => clearInterval(interval);
  }, []);

  const displayed = useMemo(() => items.filter(item => !item.hidden), []);

  return (
    <main className="page">
      <section className="cards">
        {displayed.map((item, index) => (
          <div key={item.id} style={{ animationDelay: `${0.1 + index * 0.12}s` }}>
            <ProgressBar item={item} now={now} />
          </div>
        ))}
      </section>
      <footer className="footer">
        <div className="footer-inner">
          <a
            className="footer-made"
            href="https://ethanyanxu.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            Made with ❤️ by Ethan Yan Xu
          </a>
          <a
            className="footer-contrib"
            href="https://www.rrashed.com/"
            target="_blank"
            rel="noopener noreferrer"
          >
            With contributions from Radean Rashed Mohassel
          </a>
        </div>
      </footer>
    </main>
  );
}
