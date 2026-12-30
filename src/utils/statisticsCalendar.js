import { addPlanningDays, formatPlanningDay } from "./deliveryPlanning.js";
import { statisticsDay } from "./statisticsMetrics.js";
import { getDeliveryCaisses } from "./caisseTypes.js";

const values = () => ({ livraisons: 0, caisses: 0, piluliers: 0 });
const fullDay = (day) => formatPlanningDay(day, { year: "numeric" });

export function getCalendarWeekKey(day) {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay() || 7;
  return addPlanningDays(day, 1 - weekday);
}

function isoWeek(day) {
  const thursday = new Date(`${day}T12:00:00Z`);
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  const year = thursday.getUTCFullYear();
  const first = new Date(`${year}-01-01T12:00:00Z`);
  return { year, number: Math.ceil(((thursday - first) / 86400000 + 1) / 7) };
}

export function getCalendarWeeks(year) {
  const first = `${year}-01-01`, last = `${year}-12-31`, weeks = [];
  for (let key = getCalendarWeekKey(first); key <= last; key = addPlanningDays(key, 7)) {
    const start = key < first ? first : key;
    const weekEnd = addPlanningDays(key, 6);
    const end = weekEnd > last ? last : weekEnd;
    const iso = isoWeek(key);
    const label = `S${String(iso.number).padStart(2, "0")}`;
    const isoLabel = iso.year === Number(year) ? label : `${label} · ${iso.year}`;
    weeks.push({
      key, start, end, label: isoLabel, tickTop: isoLabel,
      tickBottom: formatPlanningDay(start, { month: "2-digit" }),
      fullLabel: `${isoLabel} · du ${fullDay(start)} au ${fullDay(end)}`,
    });
  }
  return weeks;
}

export function getStatisticsYears(deliveries, day) {
  const observed = [...new Set(deliveries.map((row) => statisticsDay(row.dateAction)).filter(Boolean).map((date) => Number(date.slice(0, 4))))];
  const current = Number(day.slice(0, 4));
  const years = [];
  const min = Math.min(current, ...observed), max = Math.max(current, ...observed);
  for (let year = min; year <= max; year++) years.push(year);
  const preferred = observed.includes(current) ? current : observed.length ? Math.max(...observed) : current;
  return { years, preferred };
}

export function filterCalendarHistory(deliveries, residence, year = "ALL") {
  return deliveries.filter((row) => {
    if (residence !== "ALL" && String(row.etablissementId) !== String(residence)) return false;
    return year === "ALL" || statisticsDay(row.dateAction)?.slice(0, 4) === String(year);
  });
}

export function buildWeeklyStatistics(deliveries, { year, months = 3, referenceDay, monthOffset = 0 }) {
  const count = [1, 3, 6, 9, 12].includes(Number(months)) ? Number(months) : 3;
  const reference = statisticsDay(referenceDay);
  const anchorEnd = reference?.slice(0, 4) === String(year) ? reference : `${year}-12-31`;
  const offset = Number.isInteger(Number(monthOffset)) ? Number(monthOffset) : 0;
  const lastMonth = new Date(`${anchorEnd.slice(0, 7)}-01T12:00:00Z`);
  lastMonth.setUTCMonth(lastMonth.getUTCMonth() + offset);
  const lastMonthKey = lastMonth.toISOString().slice(0, 7);
  const nextMonth = new Date(lastMonth);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const end = reference?.slice(0, 7) === lastMonthKey ? reference : addPlanningDays(nextMonth.toISOString().slice(0, 10), -1);
  const firstMonth = new Date(lastMonth);
  firstMonth.setUTCMonth(firstMonth.getUTCMonth() - count + 1);
  const start = firstMonth.toISOString().slice(0, 10);
  const series = [], monthGroups = [];
  for (let month = start; month <= end;) {
    const next = new Date(`${month}T12:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + 1);
    const nextMonth = next.toISOString().slice(0, 10);
    const lastDay = addPlanningDays(nextMonth, -1);
    const monthEnd = lastDay < end ? lastDay : end;
    const monthKey = month.slice(0, 7);
    const monthLabel = formatPlanningDay(month, { day: undefined, year: "numeric" });
    const firstIndex = series.length;
    for (let week = getCalendarWeekKey(month); week <= monthEnd; week = addPlanningDays(week, 7)) {
      const segmentStart = week < month ? month : week;
      const lastWeekDay = addPlanningDays(week, 6);
      const segmentEnd = lastWeekDay > monthEnd ? monthEnd : lastWeekDay;
      const iso = isoWeek(week);
      const weekLabel = `S${String(iso.number).padStart(2, "0")}`;
      const isoLabel = iso.year === Number(segmentStart.slice(0, 4)) ? weekLabel : `${weekLabel} · ${iso.year}`;
      series.push({
        key: `${monthKey}:${week}`, start: segmentStart, end: segmentEnd, weekStart: week,
        monthKey, monthLabel, label: `${monthLabel} · ${weekLabel}`,
        tickTop: weekLabel,
        tickBottom: segmentStart === segmentEnd ? segmentStart.slice(8) : `${segmentStart.slice(8)}–${segmentEnd.slice(8)}`,
        fullLabel: `${monthLabel} · ${isoLabel} · du ${fullDay(segmentStart)} au ${fullDay(segmentEnd)}`,
        ...values(),
      });
    }
    monthGroups.push({ key: monthKey, label: monthLabel, count: series.length - firstIndex });
    month = nextMonth;
  }
  let undated = 0;
  for (const row of deliveries) {
    const date = statisticsDay(row.dateAction);
    if (!date) { undated++; continue; }
    if (date < start || date > end) continue;
    const point = series.find((item) => date >= item.start && date <= item.end);
    if (!point) continue;
    point.livraisons++;
    point.caisses += getDeliveryCaisses(row).length;
    point.piluliers += Number(row.piluliers || 0);
  }
  const summary = series.reduce((total, point) => {
    for (const field of Object.keys(total)) total[field] += point[field];
    return total;
  }, values());
  return {
    series, summary, monthGroups, undated, rangeStart: start, rangeEnd: end, lookbackMonths: count, monthOffset: offset,
    weeks: [], index: 0, pageCount: 1, windowOptions: [], unit: "périodes hebdomadaires",
    windowLabel: `Du ${fullDay(start)} au ${fullDay(end)}`,
  };
}

export function buildStatisticsCalendar(deliveries, { year, grain = "month", weekKey, weekMonths = 3, weekMonthOffset = 0, referenceDay, years = [Number(year)] }) {
  if (grain === "week") return buildWeeklyStatistics(deliveries, { year, months: weekMonths, referenceDay, monthOffset: weekMonthOffset });
  const weeks = getCalendarWeeks(year);
  const dated = deliveries.map((row) => ({ row, date: statisticsDay(row.dateAction) })).filter((item) => item.date);
  const yearDates = dated.filter((item) => item.date.slice(0, 4) === String(year)).map((item) => item.date).sort();
  const reference = referenceDay?.slice(0, 4) === String(year) ? referenceDay : yearDates.at(-1) || `${year}-01-01`;
  const targetWeek = weekKey || getCalendarWeekKey(reference);
  const weekIndex = Math.max(0, weeks.findIndex((week) => week.key === targetWeek));
  const index = grain === "day" ? weekIndex : 0;
  let series, windowLabel, unit, windowOptions = [];
  if (grain === "day") {
    const selected = weeks[index];
    series = [];
    for (let day = selected.start; day <= selected.end; day = addPlanningDays(day, 1)) {
      series.push({
        key: day, start: day, end: day,
        label: formatPlanningDay(day, { weekday: "short", month: "2-digit" }),
        tickTop: formatPlanningDay(day, { day: undefined, month: undefined, weekday: "short" }),
        tickBottom: formatPlanningDay(day, { month: "2-digit" }),
        fullLabel: formatPlanningDay(day, { weekday: "long", year: "numeric" }),
      });
    }
    windowOptions = weeks.map((week) => ({ key: week.key, label: week.fullLabel }));
    windowLabel = selected.fullLabel;
    unit = "jours";
  } else if (grain === "year") {
    series = years.map((value) => ({
      key: String(value), start: `${value}-01-01`, end: `${value}-12-31`,
      label: String(value), tickTop: String(value), fullLabel: `Année ${value}`,
    }));
    windowLabel = `Toutes les années · ${years[0]}–${years.at(-1)}`;
    unit = "années";
  } else {
    series = Array.from({ length: 12 }, (_, i) => {
      const start = `${year}-${String(i + 1).padStart(2, "0")}-01`;
      const next = i === 11 ? `${Number(year) + 1}-01-01` : `${year}-${String(i + 2).padStart(2, "0")}-01`;
      return {
        key: start, start, end: addPlanningDays(next, -1),
        label: formatPlanningDay(start, { day: undefined, month: "short" }),
        tickTop: formatPlanningDay(start, { day: undefined, month: "short" }),
        fullLabel: formatPlanningDay(start, { day: undefined, year: "numeric" }),
      };
    });
    windowLabel = `Du 1er janvier au 31 décembre ${year}`;
    unit = "mois";
  }
  series = series.map((point) => ({ ...point, ...values() }));
  for (const { row, date } of dated) {
    const point = series.find((item) => date >= item.start && date <= item.end);
    if (!point) continue;
    point.livraisons++;
    point.caisses += getDeliveryCaisses(row).length;
    point.piluliers += Number(row.piluliers || 0);
  }
  const summary = series.reduce((total, point) => {
    for (const field of Object.keys(total)) total[field] += point[field];
    return total;
  }, values());
  return {
    series, summary, weeks, index, unit, windowLabel, windowOptions,
    pageCount: grain === "day" ? weeks.length : 1,
    undated: deliveries.length - dated.length,
  };
}
