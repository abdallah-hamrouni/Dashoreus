
import test from "node:test";
import assert from "node:assert/strict";
import { mapDeliveryHistory } from "../src/utils/mapDeliveryHistory.js";
import { buildHistoryStatistics, buildPlanningStatistics, filterStatisticsHistory, statisticsDay } from "../src/utils/statisticsMetrics.js";
import { getHistoriqueDashboard } from "../src/api/historiqueApi.js";

const raw = [
  { id: 1, code_resid: "R1", nom_residence: "A", numcaisse: "CA 1, CA 2", statut: "ENREGISTRE",
    date_action: "2026-09-10", nombre_patients: 8, nombre_piluliers: 10,
    caisses: [
      { numcaisse: "CA 1", type_caisse: "Grande", couleur_caisse: "#ec9882" },
      { numcaisse: "CA 2", type_caisse: "Grande", couleur_caisse: "#ec9882" },
    ] },
  { id: 2, code_resid: "R2", nom_residence: "B", numcaisse: "CA 3", statut: "SIGNE",
    date_action: "2026-11-12", nombre_patients: 3, nombre_piluliers: 3,
    caisses: [{ numcaisse: "CA 3", type_caisse: "Frigo", couleur_caisse: "#71fbfa" }] },
  { id: 3, code_resid: "R1", nom_residence: "A", numcaisse: "CA 4", statut: "EN_ATTENTE",
    date_action: null, date_debut_livraison: "2026-12-29", nombre_patients: 2, nombre_piluliers: 4 },
];
test("les totaux utilisent exactement les lignes normalisées de la liste des livraisons", () => {
  const deliveries = mapDeliveryHistory(raw);
  const stats = buildHistoryStatistics(deliveries);
  assert.equal(stats.livraisons, deliveries.length);
  assert.equal(stats.patients, deliveries.reduce((sum, item) => sum + item.patients, 0));
  assert.equal(stats.piluliers, deliveries.reduce((sum, item) => sum + item.piluliers, 0));
  assert.equal(stats.livrees, 2);
  assert.equal(stats.caisses, 4);
  assert.equal(stats.types.reduce((sum, type) => sum + type.count, 0), 4);
  assert.equal(stats.types.find((type) => type.label === "grandes").count, 2);
  assert.equal(deliveries[0].caisses[0].couleur_caisse, "#ec9882");
});
test("une signature manquante reste dans les totaux sans devenir une date de traitement", () => {
  const stats = buildHistoryStatistics(mapDeliveryHistory(raw));
  assert.equal(stats.undated, 1);
  assert.equal(stats.series.reduce((sum, point) => sum + point.livraisons, 0), 2);
  assert.ok(!stats.series.some((point) => point.key.startsWith("2026-12")));
});
test("les mois sans livraison sont à zéro et ne créent pas de nouvelles livraisons", () => {
  const stats = buildHistoryStatistics(mapDeliveryHistory(raw));
  assert.deepEqual(stats.series.map((point) => point.key), ["2026-09-01", "2026-10-01", "2026-11-01"]);
  assert.equal(stats.series[1].livraisons, 0);
  assert.equal(stats.livraisons, 3);
});
test("le regroupement hebdomadaire utilise le lundi, y compris au changement d’année", () => {
  const deliveries = mapDeliveryHistory([
    { ...raw[0], date_action: "2027-01-03" }, { ...raw[1], date_action: "2027-01-04" },
  ]);
  assert.deepEqual(buildHistoryStatistics(deliveries, "week").series.map((point) => point.key), ["2026-12-28", "2027-01-04"]);
});
test("les filtres de période utilisent la signature, avec trente jours inclus et le même établissement", () => {
  const deliveries = mapDeliveryHistory([
    { ...raw[0], date_action: "2026-11-29" },
    { ...raw[0], id: 4, date_action: "2026-11-30" },
    { ...raw[1], date_action: "2026-12-29" },
  ]);
  assert.deepEqual(filterStatisticsHistory(deliveries, "R1", "30", "2026-12-29").map((row) => row.id), [4]);
  assert.equal(filterStatisticsHistory(deliveries, "ALL", "ALL", "2026-12-29").length, 3);
});
test("deux établissements homonymes ne sont pas fusionnés dans le classement", () => {
  const deliveries = mapDeliveryHistory(raw.slice(0, 2).map((row) => ({ ...row, nom_residence: "Même nom" })));
  assert.equal(buildHistoryStatistics(deliveries).ranking.length, 2);
});
test("le suivi du jour compte les caisses une fois et garde les patients uniques par livraison", () => {
  const rows = [
    { codepharm: "P1", etablissementId: "R1", etablissementNom: "A", dateLivraison: "2026-12-29", numcaisse: "CA 1", patients: 2, patientsEtablissement: 3, piluliers: 2, livree: true },
    { codepharm: "P1", etablissementId: "R1", etablissementNom: "A", dateLivraison: "2026-12-29", numcaisse: "CA 2", patients: 2, patientsEtablissement: 3, piluliers: 2, livree: false },
    { codepharm: "P1", etablissementId: "R2", etablissementNom: "B", dateLivraison: "2026-12-29", numcaisse: "CA 3", patients: 1, patientsEtablissement: 1, piluliers: 1, livree: false },
  ];
  const stats = buildPlanningStatistics(rows);
  assert.equal(stats.livraisons, 2);
  assert.equal(stats.caisses, 3);
  assert.equal(stats.livrees, 1);
  assert.equal(stats.patients, 4);
  assert.equal(stats.piluliers, 5);
  assert.equal(stats.ranking.reduce((sum, row) => sum + row.livrees + row.restantes, 0), 3);
});
test("la charge à venir conserve toutes les dates et les années lointaines", () => {
  const rows = ["2027-01-01", "2027-02-02", "2028-07-01"].map((dateLivraison, i) => ({
    codepharm: "P1", etablissementId: "R1", etablissementNom: "A", dateLivraison, numcaisse: `CA ${i}`, piluliers: i + 1,
  }));
  const stats = buildPlanningStatistics(rows);
  assert.equal(stats.series.length, 3);
  assert.equal(stats.series.at(-1).key, "2028-07-01");
  assert.equal(stats.livraisons, 3);
  assert.equal(stats.residences, 1);
});
test("les dates invalides ne sont pas utilisées dans les courbes", () => {
  assert.equal(statisticsDay("2026-02-30"), null);
  assert.equal(statisticsDay("invalid"), null);
  assert.equal(statisticsDay("2026-12-28T23:30:00Z"), "2026-12-29");
});
test("la lecture commune de l’historique conserve les droits résidence et l’annulation", async (t) => {
  const controller = new AbortController();
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "http://localhost:3000/api/historique/residence");
    assert.equal(options.headers.Authorization, "Bearer token");
    assert.equal(options.signal, controller.signal);
    assert.equal(options.cache, "no-store");
    return { ok: true, json: async () => [] };
  });
  assert.deepEqual(await getHistoriqueDashboard("token", "RESIDENCE", controller.signal), []);
});
