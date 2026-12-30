const TYPE_LABELS = {
  grande: ["grande", "grandes"],
  grandes: ["grande", "grandes"],
  petite: ["petite", "petites"],
  petites: ["petite", "petites"],
  frigo: ["frigo", "frigos"],
  frigos: ["frigo", "frigos"],
  "hors pilulier": ["hors pilulier", "hors pilulier"],
  "hors piluliers": ["hors pilulier", "hors pilulier"],
  stup: ["stup", "stup"],
};
const DEFAULT_COLOR = "#8b9ca5";

function normalizeColor(value) {
  const color = String(value || "").trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(color)) return color;
  if (/^#[0-9a-f]{3}$/.test(color)) {
    return "#" + [...color.slice(1)].map((digit) => digit + digit).join("");
  }
  return DEFAULT_COLOR;
}

export function groupCaisseTypes(caisses) {
  const groups = new Map();
  for (const caisse of caisses) {
    const rawType = String(caisse.typeCaisse || caisse.type_caisse || "").trim().replace(/\s+/g, " ");
    const normalized = rawType.toLocaleLowerCase("fr");
    const labels = TYPE_LABELS[normalized] || [rawType, rawType];
    const type = labels[0] || "sans type";
    const color = normalizeColor(caisse.couleurCaisse || caisse.couleur_caisse);
    const key = JSON.stringify([type.toLocaleLowerCase("fr"), color]);
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        type,
        color,
        labels: rawType ? labels : ["sans type", "sans type"],
        count: 0,
        periods: new Map(),
      });
    }
    const group = groups.get(key);
    group.count += 1;
    if (caisse.dateDebut && caisse.dateFin) {
      group.periods.set(JSON.stringify([caisse.dateDebut, caisse.dateFin]), {
        dateDebut: caisse.dateDebut,
        dateFin: caisse.dateFin,
      });
    }
  }
  return [...groups.values()].map(({ labels, periods, ...group }) => ({
    ...group,
    label: labels[group.count === 1 ? 0 : 1],
    periods: [...periods.values()],
  }));
}

export function getDeliveryCaisses({ caisses, numcaisse }) {
  if (Array.isArray(caisses) && caisses.length) return caisses;
  return String(numcaisse || "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value && value !== "-" && value !== "—")
    .map((numcaisse) => ({ numcaisse }));
}
