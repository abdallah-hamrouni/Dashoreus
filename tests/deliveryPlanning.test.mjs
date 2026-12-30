import test from "node:test";
import assert from "node:assert/strict";
import {
  addPlanningDays, formatDeliveryTime, getPlanningDay, groupPlanningCaisses,
  isCaisseDelivered, selectPlanningCaisses, selectUpcomingCaisses, summarizePlanningCaisses,
} from "../src/utils/deliveryPlanning.js";
import { getDashboardPlanning, getUpcomingPlanning } from "../src/api/planningApi.js";

test("le jour du planning suit Paris, y compris au passage de minuit UTC", () => {
  assert.equal(getPlanningDay(new Date("2026-12-28T23:30:00Z")), "2026-12-29");
  assert.equal(getPlanningDay(new Date("2026-06-30T22:30:00Z")), "2026-07-01");
});
test("quatre jours calendaires traversent les changements d’heure et d’année", () => {
  assert.equal(addPlanningDays("2026-03-27", 4), "2026-03-31");
  assert.equal(addPlanningDays("2026-10-23", 4), "2026-10-27");
  assert.equal(addPlanningDays("2026-12-29", 4), "2027-01-02");
});
test("aujourd’hui est séparé de J+1 à J+4 inclus ; passé et J+5 sont exclus", () => {
  const rows = ["2026-12-28", "2026-12-29", "2026-12-30", "2027-01-02", "2027-01-03"]
    .map((dateLivraison, id) => ({
      dateLivraison, numcaisse: `CA ${id}`, etablissementId: "R1",
      etablissementNom: "Résidence", dejaEnregistree: false,
    }));
  const { today, upcoming } = selectPlanningCaisses(rows, "2026-12-29");
  assert.deepEqual(today.map((row) => row.dateLivraison), ["2026-12-29"]);
  assert.deepEqual(upcoming.map((row) => row.dateLivraison), ["2026-12-30", "2027-01-02"]);
});
test("les caisses livrées restent visibles aujourd’hui et le filtre résidence est appliqué", () => {
  const row = { dateLivraison: "2026-12-29", numcaisse: "CA 1", etablissementId: "R1", etablissementNom: "A" };
  const delivered = { ...row, numcaisse: "CA 2", livree: true };
  const rows = [
    row,
    delivered,
    { ...row, numcaisse: "CA 3", etablissementId: "R2" },
  ];
  assert.deepEqual(selectPlanningCaisses(rows, "2026-12-29", "R1").today, [row, delivered]);
  assert.equal(selectPlanningCaisses(rows, "2026-12-29", "R3").today.length, 0);
  assert.equal(rows.length, 3);
});
test("la livraison d’une résidence conserve ses caisses et laisse l’autre à livrer", () => {
  const base = { dateLivraison: "2026-12-29", etablissementNom: "Résidence", piluliers: 2 };
  const rows = [
    { ...base, numcaisse: "CA 1", etablissementId: "R1", livree: true },
    { ...base, numcaisse: "CA 2", etablissementId: "R1", livree: true },
    { ...base, numcaisse: "CA 3", etablissementId: "R2", livree: false },
  ];
  const { today } = selectPlanningCaisses(rows, "2026-12-29");
  assert.equal(today.length, 3);
  assert.equal(today.filter(isCaisseDelivered).length, 2);
  assert.deepEqual(today.filter((row) => !isCaisseDelivered(row)).map((row) => row.etablissementId), ["R2"]);
  const completed = selectPlanningCaisses(rows.map((row) => ({ ...row, livree: true })), "2026-12-29");
  assert.equal(completed.today.length, 3);
  assert.ok(completed.today.every(isCaisseDelivered));
});
test("les caisses déjà livrées à une date future ne sont pas proposées à préparer", () => {
  const base = { dateLivraison: "2026-12-30", etablissementId: "R1", etablissementNom: "A" };
  const rows = [
    { ...base, numcaisse: "CA 1", livree: true },
    { ...base, numcaisse: "CA 2", dejaEnregistree: true },
    { ...base, numcaisse: "CA 3", livree: false },
  ];
  assert.deepEqual(selectPlanningCaisses(rows, "2026-12-29").upcoming.map((row) => row.numcaisse), ["CA 3"]);
});
test("le tri des caisses est naturel et ne modifie pas les données reçues", () => {
  const base = { dateLivraison: "2026-12-29", etablissementId: "R1", etablissementNom: "A" };
  const rows = [{ ...base, numcaisse: "CA 10" }, { ...base, numcaisse: "CA 2" }];
  assert.deepEqual(selectPlanningCaisses(rows, "2026-12-29").today.map((row) => row.numcaisse), ["CA 2", "CA 10"]);
  assert.equal(rows[0].numcaisse, "CA 10");
});
test("l’API conserve le signal d’annulation et authentifie la requête", async (t) => {
  const controller = new AbortController();
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "http://localhost:3000/api/planning/dashboard?date=2026-12-29");
    assert.equal(options.headers.Authorization, "Bearer test-token");
    assert.equal(options.signal, controller.signal);
    assert.equal(options.cache, "no-store");
    return { ok: true, json: async () => ({ caisses: [] }) };
  });
  assert.deepEqual(await getDashboardPlanning("Bearer test-token", "2026-12-29", controller.signal), []);
});
test("un serveur non redémarré et une réponse invalide ne deviennent pas un faux planning vide", async (t) => {
  const stub = t.mock.method(globalThis, "fetch", async () => ({
    ok: false, status: 404, json: async () => { throw new SyntaxError("HTML"); },
  }));
  await assert.rejects(getDashboardPlanning("token", "2026-12-29"), /Redémarrez/);
  stub.mock.mockImplementation(async () => ({ ok: true, json: async () => [] }));
  await assert.rejects(getDashboardPlanning("token", "2026-12-29"), /format/);
});

test("les résidences prévues restent comptées après livraison, y compris partielle", () => {
  const rows = [
    { etablissementId: "R1", livree: false, piluliers: 3 },
    { etablissementId: "R1", livree: true, piluliers: 2 },
    { etablissementId: "R2", livree: true, piluliers: 4 },
  ];
  assert.deepEqual(summarizePlanningCaisses(rows), {
    residences: 2, deliveredResidences: 1, pendingResidences: 1,
    pendingCaisses: 1, deliveredCaisses: 2, pendingPiluliers: 3,
  });
  assert.equal(summarizePlanningCaisses(rows.map((row) => ({ ...row, livree: true }))).residences, 2);
  assert.equal(summarizePlanningCaisses(rows.map((row) => ({ ...row, livree: true }))).deliveredResidences, 2);
});
test("une résidence desservie par deux pharmacies reste une seule résidence", () => {
  const summary = summarizePlanningCaisses([
    { etablissementId: "R1", codepharm: "P1", livree: true },
    { etablissementId: "R1", codepharm: "P2", livree: false },
  ]);
  assert.equal(summary.residences, 1);
  assert.equal(summary.deliveredResidences, 0);
});
test("les caisses sont regroupées par établissement, date et pharmacie", () => {
  const base = {
    codepharm: "P1", etablissementId: "R1", etablissementNom: "Résidence",
    dateLivraison: "2026-12-29", dateDebut: "2026-12-29", dateFin: "2027-01-05",
    patients: 2, patientsEtablissement: 3, piluliers: 2, numcaisse: "CA 10", livree: true,
    livreeLe: "2026-12-29T13:00:00Z",
  };
  const rows = [
    base,
    { ...base, numcaisse: "CA 2", livreeLe: "2026-12-29T14:25:00Z" },
    { ...base, dateLivraison: "2026-12-30" },
    { ...base, codepharm: "P2" },
    { ...base, etablissementId: "R2" },
  ];
  const groups = groupPlanningCaisses(rows);
  assert.equal(groups.length, 4);
  const first = groups.find((group) => group.codepharm === "P1" && group.etablissementId === "R1" && group.dateLivraison === "2026-12-29");
  assert.deepEqual(first.caisses.map((row) => row.numcaisse), ["CA 2", "CA 10"]);
  assert.equal(first.patients, 3);
  assert.equal(first.piluliers, 4);
  assert.equal(first.livreeLe, "2026-12-29T14:25:00Z");
  assert.deepEqual(first.sharedPeriod, { dateDebut: "2026-12-29", dateFin: "2027-01-05" });
  assert.equal(rows[0].numcaisse, "CA 10");
});
test("une livraison partielle conserve l’heure de chaque caisse livrée sans terminer le groupe", () => {
  const base = { codepharm: "P1", etablissementId: "R1", etablissementNom: "A", dateLivraison: "2026-12-29", numcaisse: "CA 1", livree: true, livreeLe: "2026-12-29T13:00:00Z" };
  const [group] = groupPlanningCaisses([base, { ...base, numcaisse: "CA 2", livree: false, livreeLe: null }]);
  assert.equal(group.livree, false);
  assert.equal(group.livreesCount, 1);
  assert.equal(group.livreeLe, null);
  assert.equal(group.caisses[0].livreeLe, base.livreeLe);
});
test("une heure inconnue n’est pas remplacée par une heure inventée", () => {
  const base = { codepharm: "P1", etablissementId: "R1", etablissementNom: "A", dateLivraison: "2026-12-29", numcaisse: "CA 1", livree: true };
  const [group] = groupPlanningCaisses([base, { ...base, numcaisse: "CA 2", livreeLe: "2026-12-29T13:00:00Z" }]);
  assert.equal(group.livree, true);
  assert.equal(group.livreeLe, null);
  assert.equal(formatDeliveryTime(null), "");
  assert.equal(formatDeliveryTime("invalid"), "");
});
test("l’heure de livraison est affichée dans le fuseau français en hiver et en été", () => {
  assert.equal(formatDeliveryTime("2026-12-29T13:37:00Z"), "14:37");
  assert.equal(formatDeliveryTime("2026-07-01T12:37:00Z"), "14:37");
});

test("le tableau à venir inclut J+5, février et les années suivantes sans modifier les cartes", () => {
  const dates = ["2026-12-28", "2026-12-29", "2026-12-30", "2027-01-03", "2027-02-02", "2028-07-01"];
  const rows = dates.map((dateLivraison, index) => ({
    dateLivraison, etablissementId: index === 4 ? "R2" : "R1",
    etablissementNom: index === 4 ? "B" : "A", numcaisse: `CA ${index}`, livree: false,
  }));
  const future = selectUpcomingCaisses(rows, "2026-12-29");
  assert.deepEqual(future.map((row) => row.dateLivraison), [
    "2026-12-30", "2027-01-03", "2027-02-02", "2028-07-01",
  ]);
  assert.deepEqual(selectPlanningCaisses(rows, "2026-12-29").upcoming.map((row) => row.dateLivraison), ["2026-12-30"]);
  assert.deepEqual(selectUpcomingCaisses(rows, "2026-12-29", "R2").map((row) => row.dateLivraison), ["2027-02-02"]);
});
test("le tableau sans limite conserve les filtres de statut et le tri chronologique", () => {
  const base = { etablissementId: "R1", etablissementNom: "A", dateLivraison: "2027-02-02", numcaisse: "CA 10" };
  const rows = [
    base,
    { ...base, numcaisse: "CA 2" },
    { ...base, numcaisse: "CA 1", livree: true },
    { ...base, numcaisse: "CA 3", dejaEnregistree: true },
  ];
  assert.deepEqual(selectUpcomingCaisses(rows, "2026-12-29").map((row) => row.numcaisse), ["CA 2", "CA 10"]);
  assert.equal(rows[0].numcaisse, "CA 10");
});
test("le tableau demande explicitement une lecture sans borne de fin", async (t) => {
  const controller = new AbortController();
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "http://localhost:3000/api/planning/dashboard?date=2026-12-29&range=upcoming");
    assert.equal(options.headers.Authorization, "Bearer token");
    assert.equal(options.signal, controller.signal);
    assert.equal(options.cache, "no-store");
    return { ok: true, json: async () => ({ dateFin: null, caisses: [] }) };
  });
  assert.deepEqual(await getUpcomingPlanning("token", "2026-12-29", controller.signal), []);
});
test("un ancien backend limité à quatre jours n’est pas présenté comme une liste complète", async (t) => {
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true, json: async () => ({ dateFin: "2027-01-02", caisses: [] }),
  }));
  await assert.rejects(getUpcomingPlanning("token", "2026-12-29"), /Redémarrez/);
});
