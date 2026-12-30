
import test from "node:test";
import assert from "node:assert/strict";
import { groupCaisseTypes } from "../src/utils/caisseTypes.js";

test("deux grandes sont comptées comme deux caisses, indépendamment des patients et du statut", () => {
  const caisses = [
    { typeCaisse: " Grande ", couleurCaisse: "#EC9882", patients: 3, livree: false },
    { typeCaisse: "grandes", couleurCaisse: "#ec9882", patients: 5, livree: true },
    { typeCaisse: "Frigo", couleurCaisse: "#71fbfa", patients: 4 },
  ];
  const types = groupCaisseTypes(caisses);
  assert.equal(types.length, 2);
  assert.equal(types[0].count, 2);
  assert.equal(types[0].label, "grandes");
  assert.equal(types[0].color, "#ec9882");
  assert.equal(types[1].count, 1);
  assert.equal(types[1].label, "frigo");
  assert.equal(groupCaisseTypes(caisses.slice(0, 1))[0].label, "grande");
});
test("les couleurs différentes d’un même type sont conservées séparément", () => {
  const types = groupCaisseTypes([
    { typeCaisse: "Grande", couleurCaisse: "#ec9882" },
    { typeCaisse: "Grande", couleurCaisse: "#71fbfa" },
  ]);
  assert.equal(types.length, 2);
  assert.equal(types.reduce((sum, type) => sum + type.count, 0), 2);
});
test("les types manquants et couleurs invalides gardent une présentation neutre", () => {
  const types = groupCaisseTypes([
    { typeCaisse: null, couleurCaisse: null },
    { typeCaisse: "", couleurCaisse: "not-a-color" },
  ]);
  assert.equal(types.length, 1);
  assert.equal(types[0].count, 2);
  assert.equal(types[0].label, "sans type");
  assert.equal(types[0].color, "#8b9ca5");
  assert.equal(groupCaisseTypes([{ typeCaisse: "Petite", couleurCaisse: "#AbC" }])[0].color, "#aabbcc");
});
test("les périodes distinctes sont conservées sans modifier les caisses reçues", () => {
  const caisses = [
    { typeCaisse: "Grande", couleurCaisse: "#ec9882", dateDebut: "2027-02-02", dateFin: "2027-02-09" },
    { typeCaisse: "Grande", couleurCaisse: "#ec9882", dateDebut: "2027-02-09", dateFin: "2027-02-16" },
  ];
  const original = JSON.stringify(caisses);
  const [type] = groupCaisseTypes(caisses);
  assert.equal(type.count, 2);
  assert.equal(type.periods.length, 2);
  assert.equal(JSON.stringify(caisses), original);
});
test("les catégories configurées et leurs pluriels restent lisibles", () => {
  const types = groupCaisseTypes([
    { typeCaisse: "Petite" }, { typeCaisse: "Petite" },
    { typeCaisse: "Hors  Pilulier" }, { typeCaisse: "Stup" },
  ]);
  assert.deepEqual(types.map((type) => [type.count, type.label]), [[2, "petites"], [1, "hors pilulier"], [1, "stup"]]);
});

test("les détails de l’historique utilisent leurs types et couleurs sans les perdre au regroupement", () => {
  const types = groupCaisseTypes([
    { numcaisse: "CA 10105", type_caisse: "Grande", couleur_caisse: "#ec9882" },
    { numcaisse: "CA 10106", type_caisse: "Grande", couleur_caisse: "#ec9882" },
    { numcaisse: "F1 5236", type_caisse: "Frigo", couleur_caisse: "#71fbfa" },
  ]);
  assert.deepEqual(types.map((type) => [type.count, type.label, type.color]), [
    [2, "grandes", "#ec9882"], [1, "frigo", "#71fbfa"],
  ]);
});
