const parisDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getPlanningDay(now = new Date()) {
  const parts = Object.fromEntries(
    parisDate.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function addPlanningDays(day, offset) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function formatPlanningDay(day, options = {}) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("fr-FR", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    ...options,
  });
}

export function isCaisseDelivered(caisse) {
  return caisse.livree === true || caisse.dejaEnregistree === true;
}

export function selectPlanningCaisses(caisses, day, etablissement = "ALL") {
  const lastDay = addPlanningDays(day, 4);
  const selected = caisses.filter(
    (item) =>
      item.dateLivraison >= day &&
      item.dateLivraison <= lastDay &&
      (item.dateLivraison === day || !isCaisseDelivered(item)) &&
      (etablissement === "ALL" ||
        String(item.etablissementId) === String(etablissement)),
  );
  selected.sort(
    (a, b) =>
      a.dateLivraison.localeCompare(b.dateLivraison) ||
      a.etablissementNom.localeCompare(b.etablissementNom, "fr") ||
      a.numcaisse.localeCompare(b.numcaisse, "fr", { numeric: true }),
  );
  return {
    today: selected.filter((item) => item.dateLivraison === day),
    upcoming: selected.filter((item) => item.dateLivraison > day),
  };
}

export function formatDeliveryTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function groupPlanningCaisses(caisses) {
  const groups = new Map();
  for (const caisse of caisses) {
    // Separate deliveries on different days and from different pharmacies.
    const key = JSON.stringify([
      caisse.codepharm, caisse.etablissementId, caisse.dateLivraison,
    ]);
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        codepharm: caisse.codepharm,
        etablissementId: caisse.etablissementId,
        etablissementNom: caisse.etablissementNom,
        dateLivraison: caisse.dateLivraison,
        caisses: [],
      });
    }
    groups.get(key).caisses.push(caisse);
  }
  return [...groups.values()].map((group) => {
    const delivered = group.caisses.filter(isCaisseDelivered);
    const livree = delivered.length === group.caisses.length;
    const timestamps = delivered
      .map((item) => item.livreeLe)
      .filter((value) => value && Number.isFinite(new Date(value).getTime()));
    const patientsEtablissement = group.caisses.find(
      (item) => Number.isFinite(item.patientsEtablissement),
    )?.patientsEtablissement;
    const first = group.caisses[0];
    const sharedPeriod = first.dateDebut && first.dateFin && group.caisses.every(
      (item) => item.dateDebut === first.dateDebut && item.dateFin === first.dateFin,
    ) ? { dateDebut: first.dateDebut, dateFin: first.dateFin } : null;
    return {
      ...group,
      sharedPeriod,
      caisses: [...group.caisses].sort((a, b) =>
        a.numcaisse.localeCompare(b.numcaisse, "fr", { numeric: true }),
      ),
      patients: patientsEtablissement ??
        group.caisses.reduce((sum, item) => sum + Number(item.patients || 0), 0),
      piluliers: group.caisses.reduce((sum, item) => sum + Number(item.piluliers || 0), 0),
      livreesCount: delivered.length,
      livree,
      // A grouped delivery is complete at the time its last crate was recorded.
      livreeLe: livree && timestamps.length === group.caisses.length
        ? timestamps.reduce((latest, value) =>
          new Date(value).getTime() > new Date(latest).getTime() ? value : latest,
        )
        : null,
    };
  }).sort((a, b) =>
    a.dateLivraison.localeCompare(b.dateLivraison) ||
    a.etablissementNom.localeCompare(b.etablissementNom, "fr") ||
    String(a.codepharm).localeCompare(String(b.codepharm), "fr"),
  );
}

export function summarizePlanningCaisses(caisses) {
  const residences = new Map();
  for (const caisse of caisses) {
    const id = String(caisse.etablissementId);
    residences.set(id, (residences.get(id) ?? true) && isCaisseDelivered(caisse));
  }
  const pending = caisses.filter((item) => !isCaisseDelivered(item));
  const deliveredResidences = [...residences.values()].filter(Boolean).length;
  return {
    residences: residences.size,
    deliveredResidences,
    pendingResidences: residences.size - deliveredResidences,
    pendingCaisses: pending.length,
    deliveredCaisses: caisses.length - pending.length,
    pendingPiluliers: pending.reduce((sum, item) => sum + Number(item.piluliers || 0), 0),
  };
}

export function selectUpcomingCaisses(caisses, day, etablissement = "ALL") {
  return caisses
    .filter((item) =>
      item.dateLivraison > day &&
      !isCaisseDelivered(item) &&
      (etablissement === "ALL" ||
        String(item.etablissementId) === String(etablissement)),
    )
    .sort((a, b) =>
      a.dateLivraison.localeCompare(b.dateLivraison) ||
      a.etablissementNom.localeCompare(b.etablissementNom, "fr") ||
      a.numcaisse.localeCompare(b.numcaisse, "fr", { numeric: true }),
    );
}
