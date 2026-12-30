import { addPlanningDays, formatPlanningDay, getPlanningDay, groupPlanningCaisses, isCaisseDelivered } from "./deliveryPlanning.js";
import { getDeliveryCaisses, groupCaisseTypes } from "./caisseTypes.js";

export function statisticsDay(value) {
  if (!value) return null;
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date = new Date(`${text}T12:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : null;
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? getPlanningDay(date) : null;
}

export function filterStatisticsHistory(deliveries, residence, period, day) {
  const start = period === "30" ? addPlanningDays(day, -29)
    : period === "90" ? addPlanningDays(day, -89)
      : period === "YEAR" ? `${day.slice(0, 4)}-01-01` : null;
  return deliveries.filter((item) => {
    if (residence !== "ALL" && String(item.etablissementId) !== String(residence)) return false;
    if (!start) return true;
    const date = statisticsDay(item.dateAction);
    return date && date >= start && date <= day;
  });
}

function bucketDay(day, grain) {
  if (grain === "month") return day.slice(0, 7) + "-01";
  if (grain === "week") {
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    return addPlanningDays(day, -(weekday === 0 ? 6 : weekday - 1));
  }
  return day;
}
function nextBucket(day, grain) {
  if (grain === "month") {
    const date = new Date(`${day}T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + 1);
    return date.toISOString().slice(0, 10);
  }
  return addPlanningDays(day, grain === "week" ? 7 : 1);
}
function seriesFullLabel(day, grain) {
  const label = formatPlanningDay(day, grain === "month"
    ? { day: undefined, month: "long", year: "numeric" }
    : { year: "numeric" });
  return grain === "week" ? `Semaine du ${label}` : label;
}
function seriesLabel(day, grain) {
  return formatPlanningDay(day, grain === "month"
    ? { day: undefined, month: "short", year: "2-digit" }
    : { month: "short", year: "2-digit" });
}

export function buildHistoryStatistics(deliveries, grain = "month") {
  const totals = { livraisons: deliveries.length, caisses: 0, patients: 0, piluliers: 0, livrees: 0 };
  const bins = new Map(), residences = new Map(), crates = [];
  let undated = 0;
  for (const item of deliveries) {
    const caisses = getDeliveryCaisses(item);
    const values = {
      livraisons: 1, caisses: caisses.length,
      patients: Number(item.patients || 0), piluliers: Number(item.piluliers || 0),
      livrees: item.statut === "Livrée" ? 1 : 0,
    };
    crates.push(...caisses);
    for (const field of ["caisses", "patients", "piluliers", "livrees"]) totals[field] += values[field];
    const id = item.etablissementId || item.etablissementNom;
    if (!residences.has(id)) residences.set(id, { id, name: item.etablissementNom, livraisons: 0, caisses: 0, patients: 0, piluliers: 0 });
    const residence = residences.get(id);
    for (const field of ["livraisons", "caisses", "patients", "piluliers"]) residence[field] += values[field];
    const date = statisticsDay(item.dateAction);
    if (!date) { undated++; continue; }
    const key = bucketDay(date, grain);
    if (!bins.has(key)) bins.set(key, { key, label: seriesLabel(key, grain), fullLabel: seriesFullLabel(key, grain), livraisons: 0, caisses: 0, patients: 0, piluliers: 0, livrees: 0 });
    for (const field of Object.keys(values)) bins.get(key)[field] += values[field];
  }
  const keys = [...bins.keys()].sort();
  const series = [];
  if (keys.length) {
    for (let cursor = keys[0]; cursor <= keys.at(-1); cursor = nextBucket(cursor, grain)) {
      series.push(bins.get(cursor) || { key: cursor, label: seriesLabel(cursor, grain), fullLabel: seriesFullLabel(cursor, grain), livraisons: 0, caisses: 0, patients: 0, piluliers: 0, livrees: 0 });
    }
  }
  return {
    ...totals, residences: residences.size, undated, series,
    types: groupCaisseTypes(crates),
    ranking: [...residences.values()].sort((a, b) => b.livraisons - a.livraisons || a.name.localeCompare(b.name, "fr")),
  };
}

export function buildPlanningStatistics(caisses) {
  const groups = groupPlanningCaisses(caisses);
  const days = new Map(), residences = new Map();
  for (const group of groups) {
    if (!days.has(group.dateLivraison)) days.set(group.dateLivraison, {
      key: group.dateLivraison,
      label: formatPlanningDay(group.dateLivraison, { month: "short", year: "2-digit" }),
      livraisons: 0, caisses: 0, patients: 0, piluliers: 0,
    });
    const date = days.get(group.dateLivraison);
    date.livraisons++;
    date.caisses += group.caisses.length;
    date.patients += group.patients;
    date.piluliers += group.piluliers;
    const id = group.etablissementId;
    if (!residences.has(id)) residences.set(id, { id, name: group.etablissementNom, livrees: 0, restantes: 0, total: 0, piluliers: 0 });
    const residence = residences.get(id);
    residence.livrees += group.livreesCount;
    residence.restantes += group.caisses.length - group.livreesCount;
    residence.total += group.caisses.length;
    residence.piluliers += group.piluliers;
  }
  const livrees = caisses.filter(isCaisseDelivered).length;
  return {
    livraisons: groups.length, residences: residences.size, caisses: caisses.length, livrees,
    piluliers: caisses.reduce((sum, item) => sum + Number(item.piluliers || 0), 0),
    patients: groups.reduce((sum, item) => sum + item.patients, 0),
    series: [...days.values()].sort((a, b) => a.key.localeCompare(b.key)),
    ranking: [...residences.values()].sort((a, b) => b.restantes - a.restantes || a.name.localeCompare(b.name, "fr")),
    types: groupCaisseTypes(caisses),
  };
}
