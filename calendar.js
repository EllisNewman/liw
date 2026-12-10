const LIWCalendar = (() => {
  const DAY_MS = 86_400_000;
  const WEEKS_PER_YEAR = 52;
  const MAX_WEEKS = 8000;
  const LIMITS = Object.freeze({
    minWeeks: WEEKS_PER_YEAR,
    maxWeeks: MAX_WEEKS,
    maxYears: Math.ceil(MAX_WEEKS / WEEKS_PER_YEAR),
    minColumns: 10,
    maxColumns: 120,
  });

  function dayNumber(value) {
    const match = typeof value === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return null;
    const [, year, month, day] = match.map(Number);
    if (!year) return null;
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      return null;
    }
    return date.getTime() / DAY_MS;
  }

  function dateString(day) {
    const date = new Date(day * DAY_MS);
    return date.toISOString().slice(0, 10);
  }

  function today(now = new Date()) {
    const year = String(now.getFullYear()).padStart(4, "0");
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function weekIndex(birthDay, day) {
    return Math.floor((day - birthDay) / 7);
  }

  function weekStart(birthDay, week) {
    return birthDay + 7 * week;
  }

  function yearsForWeeks(weeks) {
    return Number.isFinite(weeks) && weeks > 0 ? Math.round(weeks / WEEKS_PER_YEAR) : "";
  }

  function weeksForYears(years) {
    return Math.min(LIMITS.maxWeeks, Math.round(years * WEEKS_PER_YEAR));
  }

  return { LIMITS, dayNumber, dateString, today, weekIndex, weekStart, yearsForWeeks, weeksForYears };
})();
