import test from "node:test";
import assert from "node:assert/strict";
import { mapDeliveryHistory } from "../src/utils/mapDeliveryHistory.js";
import { addPlanningDays } from "../src/utils/deliveryPlanning.js";
import { buildStatisticsCalendar, buildWeeklyStatistics, filterCalendarHistory, getCalendarWeekKey, getCalendarWeeks, getStatisticsYears } from "../src/utils/statisticsCalendar.js";

const rows = mapDeliveryHistory([
  { id: 1, code_resid: "R1", nom_residence: "A", date_action: "2026-01-01", numcaisse: "A,B", nombre_piluliers: 3 },
  { id: 2, code_resid: "R1", nom_residence: "A", date_action: "2026-09-10", numcaisse: "C", nombre_piluliers: 4 },
  { id: 3, code_resid: "R2", nom_residence: "B", date_action: "2026-12-31", numcaisse: "D", nombre_piluliers: 2 },
  { id: 4, code_resid: "R2", nom_residence: "B", date_action: "2027-01-01", numcaisse: "E", nombre_piluliers: 1 },
  { id: 5, code_resid: "R2", nom_residence: "B", date_action: null, date_debut_livraison: "2026-12-30", numcaisse: "F", nombre_piluliers: 5 },
]);

test("les douze mois du calendrier sont présents, même avant et après les données observées", () => {
  const calendar = buildStatisticsCalendar(rows, { year: 2026 });
  assert.equal(calendar.series.length, 12);
  assert.equal(calendar.series[0].start, "2026-01-01");
  assert.equal(calendar.series.at(-1).end, "2026-12-31");
  assert.equal(calendar.series[1].livraisons, 0);
  assert.deepEqual(calendar.summary, { livraisons: 3, caisses: 4, piluliers: 9 });
});

test("une année vide reste un calendrier lisible à zéro", () => {
  const calendar = buildStatisticsCalendar(rows, { year: 2025 });
  assert.equal(calendar.series.length, 12);
  assert.equal(calendar.summary.livraisons, 0);
  assert.ok(calendar.series.every((point) => point.caisses === 0));
});

test("les semaines couvrent chaque jour d'une année bissextile exactement une fois", () => {
  const days = getCalendarWeeks(2024).flatMap((week) => {
    const result = [];
    for (let day = week.start; day <= week.end; day = addPlanningDays(day, 1)) result.push(day);
    return result;
  });
  assert.equal(days.length, 366);
  assert.equal(new Set(days).size, 366);
  assert.ok(days.includes("2024-02-29"));
  assert.equal(days[0], "2024-01-01");
  assert.equal(days.at(-1), "2024-12-31");
});

test("les jours sont affichés du lundi au dimanche avec les journées à zéro", () => {
  const calendar = buildStatisticsCalendar(rows, { year: 2026, grain: "day", weekKey: "2026-09-07" });
  assert.equal(calendar.series.length, 7);
  assert.equal(calendar.series[0].key, "2026-09-07");
  assert.equal(calendar.series.at(-1).key, "2026-09-13");
  assert.deepEqual(calendar.series.map((point) => point.livraisons), [0, 0, 0, 1, 0, 0, 0]);
});

test("la première et la dernière semaine ne comptent pas les jours d'une autre année", () => {
  const first = buildStatisticsCalendar(rows, { year: 2026, grain: "day", weekKey: "2025-12-29" });
  const last = buildStatisticsCalendar(rows, { year: 2026, grain: "day", weekKey: "2026-12-28" });
  assert.equal(first.series[0].key, "2026-01-01");
  assert.equal(first.series.length, 4);
  assert.equal(last.series.at(-1).key, "2026-12-31");
  assert.equal(last.summary.livraisons, 1);
});

test("les numéros ISO restent non ambigus au changement d'année", () => {
  assert.equal(getCalendarWeeks(2026).at(-1).label, "S53");
  assert.equal(getCalendarWeeks(2027)[0].label, "S53 · 2026");
  assert.equal(getCalendarWeeks(2001).at(-1).label, "S01 · 2002");
});

test("les semaines regroupées par mois couvrent l'année sans doublons de dates", () => {
  const calendar = buildStatisticsCalendar(rows, { year: 2026, grain: "week", weekMonths: 12, referenceDay: "2026-12-31" });
  const points = calendar.series;
  assert.equal(calendar.monthGroups.length, 12);
  assert.equal(new Set(points.map((point) => point.weekStart)).size, 53);
  assert.equal(new Set(points.map((point) => point.key)).size, points.length);
  assert.equal(points.reduce((sum, point) => sum + point.livraisons, 0), 3);
  assert.equal(points.reduce((sum, point) => sum + point.piluliers, 0), 9);
  assert.ok(points.every((point) => point.start.slice(0, 7) === point.end.slice(0, 7)));
});

test("tous les modes donnent les mêmes sommes pour la même année", () => {
  const allDays = getCalendarWeeks(2026).flatMap((week) =>
    buildStatisticsCalendar(rows, { year: 2026, grain: "day", weekKey: week.key }).series);
  const months = buildStatisticsCalendar(rows, { year: 2026 }).summary;
  const years = buildStatisticsCalendar(rows, { year: 2026, grain: "year", years: [2026] }).summary;
  assert.equal(allDays.reduce((sum, point) => sum + point.caisses, 0), months.caisses);
  assert.deepEqual(years, months);
  assert.deepEqual(buildStatisticsCalendar(rows, { year: 2026, grain: "week", weekMonths: 12, referenceDay: "2026-12-31" }).summary, months);
});

test("la comparaison des années inclut les années entières et les années intermédiaires vides", () => {
  const calendar = buildStatisticsCalendar(rows, { year: 2026, grain: "year", years: [2025, 2026, 2027] });
  assert.deepEqual(calendar.series.map((point) => point.livraisons), [0, 3, 1]);
  assert.equal(calendar.undated, 1);
  assert.equal(calendar.summary.livraisons, 4);
  assert.equal(calendar.summary.piluliers, 10);
});

test("le filtre résidence et année utilise la signature sans inventer une date", () => {
  assert.deepEqual(filterCalendarHistory(rows, "R2", 2026).map((row) => row.id), [3]);
  assert.deepEqual(filterCalendarHistory(rows, "R2", "ALL").map((row) => row.id), [3, 4, 5]);
});

test("une signature horodatée suit Paris près de minuit", () => {
  const data = mapDeliveryHistory([{ id: 1, date_action: "2026-12-31T23:30:00Z", nombre_piluliers: 2 }]);
  assert.equal(buildStatisticsCalendar(data, { year: 2026 }).summary.livraisons, 0);
  assert.equal(buildStatisticsCalendar(data, { year: 2027 }).series[0].livraisons, 1);
});

test("l'année initiale conserve l'année des données récentes et propose les années vides", () => {
  assert.deepEqual(getStatisticsYears(rows, "2028-01-01"), { years: [2026, 2027, 2028], preferred: 2027 });
  assert.equal(getStatisticsYears(rows, "2026-12-30").preferred, 2026);
  assert.deepEqual(getStatisticsYears([], "2026-12-30"), { years: [2026], preferred: 2026 });
});

test("la semaine initiale suit le jour de référence ou la dernière livraison d'une année passée", () => {
  const current = buildStatisticsCalendar(rows, { year: 2026, grain: "day", referenceDay: "2026-09-12" });
  assert.equal(current.series[0].key, "2026-09-07");
  const past = buildStatisticsCalendar(rows, { year: 2026, grain: "day", referenceDay: "2027-02-02" });
  assert.equal(past.series[0].key, "2026-12-28");
});

test("le dernier groupe hebdomadaire s'arrête au jour de référence sans changer le total annuel", () => {
  const calendar = buildStatisticsCalendar(rows, { year: 2026, grain: "week", weekMonths: 12, referenceDay: "2026-12-30" });
  assert.equal(calendar.series.at(-1).end, "2026-12-30");
  assert.ok(calendar.series.every((point) => point.end <= "2026-12-30"));
  assert.equal(filterCalendarHistory(rows, "ALL", 2026).length, 3);
});

test("les changements d'heure ne retirent aucun jour de la semaine", () => {
  const march = buildStatisticsCalendar(rows, { year: 2026, grain: "day", weekKey: getCalendarWeekKey("2026-03-29") });
  const october = buildStatisticsCalendar(rows, { year: 2026, grain: "day", weekKey: getCalendarWeekKey("2026-10-25") });
  assert.equal(march.series.length, 7);
  assert.equal(october.series.length, 7);
  assert.equal(march.series.at(-1).key, "2026-03-29");
  assert.equal(october.series.at(-1).key, "2026-10-25");
});

test("les cinq périodes hebdomadaires commencent au début du premier mois, mois courant inclus", () => {
  const starts = new Map([[1, "2026-12-01"], [3, "2026-10-01"], [6, "2026-07-01"], [9, "2026-04-01"], [12, "2026-01-01"]]);
  for (const [months, start] of starts) {
    const calendar = buildWeeklyStatistics(rows, { year: 2026, months, referenceDay: "2026-12-30" });
    assert.equal(calendar.rangeStart, start);
    assert.equal(calendar.rangeEnd, "2026-12-30");
    assert.equal(calendar.monthGroups.length, months);
    assert.equal(calendar.monthGroups.reduce((sum, group) => sum + group.count, 0), calendar.series.length);
    assert.equal(calendar.windowOptions.length, 0);
  }
});

test("une semaine à cheval sur deux mois est répartie sans compter deux fois une livraison", () => {
  const data = mapDeliveryHistory([
    { id: 1, date_action: "2026-01-31", numcaisse: "A", nombre_piluliers: 2 },
    { id: 2, date_action: "2026-02-01", numcaisse: "B", nombre_piluliers: 3 },
  ]);
  const calendar = buildWeeklyStatistics(data, { year: 2026, months: 3, referenceDay: "2026-02-03" });
  const parts = calendar.series.filter((point) => point.weekStart === "2026-01-26");
  assert.equal(parts.length, 2);
  assert.deepEqual(parts.map((point) => [point.start, point.end, point.livraisons]), [
    ["2026-01-26", "2026-01-31", 1], ["2026-02-01", "2026-02-01", 1],
  ]);
  assert.deepEqual(calendar.summary, { livraisons: 2, caisses: 2, piluliers: 5 });
});

test("la période hebdomadaire traverse une année si les derniers mois le nécessitent", () => {
  const calendar = buildWeeklyStatistics(rows, { year: 2027, months: 3, referenceDay: "2027-01-03" });
  assert.equal(calendar.rangeStart, "2026-11-01");
  assert.equal(calendar.rangeEnd, "2027-01-03");
  assert.deepEqual(calendar.monthGroups.map((group) => group.key), ["2026-11", "2026-12", "2027-01"]);
  assert.equal(calendar.summary.livraisons, 2);
  assert.ok(calendar.series.some((point) => point.fullLabel.includes("S53 · 2026") && point.monthKey === "2027-01"));
});

test("la fin d'une année passée reste le 31 décembre pour les périodes hebdomadaires", () => {
  const calendar = buildWeeklyStatistics(rows, { year: 2026, months: 1, referenceDay: "2027-01-03" });
  assert.equal(calendar.rangeStart, "2026-12-01");
  assert.equal(calendar.rangeEnd, "2026-12-31");
  assert.equal(calendar.summary.livraisons, 1);
});

test("les semaines par mois incluent les jours bissextiles et tous les jours une seule fois", () => {
  const data = mapDeliveryHistory([{ id: 1, date_action: "2024-02-29", numcaisse: "A" }]);
  const calendar = buildWeeklyStatistics(data, { year: 2024, months: 3, referenceDay: "2024-03-02" });
  const days = calendar.series.flatMap((point) => {
    const result = [];
    for (let day = point.start; day <= point.end; day = addPlanningDays(day, 1)) result.push(day);
    return result;
  });
  assert.equal(days.length, 62);
  assert.equal(new Set(days).size, days.length);
  assert.ok(days.includes("2024-02-29"));
  assert.equal(calendar.summary.livraisons, 1);
});

test("les dates futures et sans signature ne deviennent pas des livraisons de la période hebdomadaire", () => {
  const data = mapDeliveryHistory([
    { id: 1, date_action: "2026-12-30" }, { id: 2, date_action: "2026-12-31" },
    { id: 3, date_action: null, date_debut_livraison: "2026-12-30" },
  ]);
  const calendar = buildWeeklyStatistics(data, { year: 2026, months: 1, referenceDay: "2026-12-30" });
  assert.equal(calendar.summary.livraisons, 1);
  assert.equal(calendar.undated, 1);
  assert.equal(calendar.series.at(-1).end, "2026-12-30");
});

test("le regroupement par mois utilise les dates de Paris près de minuit", () => {
  const data = mapDeliveryHistory([{ id: 1, date_action: "2026-11-30T23:30:00Z", nombre_piluliers: 2 }]);
  const calendar = buildWeeklyStatistics(data, { year: 2026, months: 3, referenceDay: "2026-12-30" });
  assert.equal(calendar.series.find((point) => point.livraisons).monthKey, "2026-12");
  assert.equal(calendar.summary.piluliers, 2);
});

test("les mois vides et une valeur de période invalide restent explicites", () => {
  const calendar = buildWeeklyStatistics([], { year: 2026, months: 2, referenceDay: "2026-03-30" });
  assert.equal(calendar.lookbackMonths, 3);
  assert.equal(calendar.monthGroups.length, 3);
  assert.equal(calendar.summary.livraisons, 0);
  assert.ok(calendar.series.every((point) => point.livraisons === 0));
});

test("les flèches décalent toute la fenêtre d'un mois dans les deux sens", () => {
  const previous = buildWeeklyStatistics(rows, { year: 2026, months: 3, referenceDay: "2026-12-30", monthOffset: -1 });
  const next = buildWeeklyStatistics(rows, { year: 2026, months: 3, referenceDay: "2026-12-30", monthOffset: 1 });
  assert.deepEqual(previous.monthGroups.map((month) => month.key), ["2026-09", "2026-10", "2026-11"]);
  assert.equal(previous.rangeStart, "2026-09-01");
  assert.equal(previous.rangeEnd, "2026-11-30");
  assert.deepEqual(next.monthGroups.map((month) => month.key), ["2026-11", "2026-12", "2027-01"]);
  assert.equal(next.rangeEnd, "2027-01-31");
  assert.equal(next.summary.livraisons, 2);
});

test("décaler depuis le 31 mars respecte la fin de février sans dérive", () => {
  for (const [year, lastDay] of [[2026, "2026-02-28"], [2024, "2024-02-29"]]) {
    const previous = buildWeeklyStatistics(rows, { year, months: 3, referenceDay: `${year}-03-31`, monthOffset: -1 });
    const initial = buildWeeklyStatistics(rows, { year, months: 3, referenceDay: `${year}-03-31`, monthOffset: 0 });
    assert.equal(previous.rangeEnd, lastDay);
    assert.equal(initial.rangeEnd, `${year}-03-31`);
    assert.equal(initial.rangeStart, `${year}-01-01`);
  }
});

test("plusieurs déplacements traversent l'année tout en conservant la durée", () => {
  for (const months of [3, 6, 9, 12]) {
    const calendar = buildWeeklyStatistics(rows, { year: 2026, months, referenceDay: "2026-12-30", monthOffset: -13 });
    assert.equal(calendar.monthGroups.length, months);
    assert.equal(calendar.monthGroups.at(-1).key, "2025-11");
    assert.equal(calendar.rangeEnd, "2025-11-30");
  }
});

test("revenir au mois courant conserve sa date de fin réelle", () => {
  const current = buildWeeklyStatistics(rows, { year: 2026, months: 3, referenceDay: "2027-01-03", monthOffset: 1 });
  assert.equal(current.rangeEnd, "2027-01-03");
  assert.equal(current.rangeStart, "2026-11-01");
  const baseline = buildWeeklyStatistics(rows, { year: 2026, months: 3, referenceDay: "2026-12-30", monthOffset: 0 });
  assert.equal(baseline.rangeEnd, "2026-12-30");
});

test("les mois décalés ne doublent aucune journée et conservent le 29 février", () => {
  const data = mapDeliveryHistory([{ id: 1, date_action: "2024-02-29", numcaisse: "A", nombre_piluliers: 2 }]);
  const calendar = buildWeeklyStatistics(data, { year: 2024, months: 3, referenceDay: "2024-03-02", monthOffset: -1 });
  const days = calendar.series.flatMap((point) => {
    const result = [];
    for (let day = point.start; day <= point.end; day = addPlanningDays(day, 1)) result.push(day);
    return result;
  });
  assert.equal(days.length, 91);
  assert.equal(new Set(days).size, days.length);
  assert.equal(calendar.summary.livraisons, 1);
  assert.equal(calendar.summary.piluliers, 2);
});

test("le décalage se transmet uniquement à la vue Semaines", () => {
  const shifted = buildStatisticsCalendar(rows, { year: 2026, grain: "week", weekMonths: 6, weekMonthOffset: -1, referenceDay: "2026-12-30" });
  assert.equal(shifted.rangeStart, "2026-06-01");
  assert.equal(shifted.rangeEnd, "2026-11-30");
  const month = buildStatisticsCalendar(rows, { year: 2026, grain: "month", weekMonthOffset: -1 });
  assert.equal(month.series[0].start, "2026-01-01");
  assert.equal(month.series.at(-1).end, "2026-12-31");
});
