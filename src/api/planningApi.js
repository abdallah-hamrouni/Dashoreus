const API_URL = "http://localhost:3000/api/planning";

async function fetchPlanning(token, date, signal, upcomingOnly = false) {
  const tokenValue = token?.replace(/^Bearer\s+/i, "").trim();
  if (!tokenValue) throw new Error("Session dashboard introuvable.");

  const range = upcomingOnly ? "&range=upcoming" : "";
  const response = await fetch(
    `${API_URL}/dashboard?date=${encodeURIComponent(date)}${range}`,
    {
      headers: { Authorization: `Bearer ${tokenValue}` },
      signal,
      cache: "no-store",
    },
  );
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(
      response.status === 404
        ? "Le planning n’est pas encore disponible. Redémarrez le serveur backend."
        : "La réponse du serveur de planning est invalide.",
    );
  }
  if (!response.ok) {
    throw new Error(data.message || data.error || "Impossible de charger le planning.");
  }
  if (!Array.isArray(data.caisses)) {
    throw new Error("Le format du planning reçu est invalide.");
  }
  if (upcomingOnly && data.dateFin !== null) {
    throw new Error("Les livraisons sans limite de date ne sont pas encore disponibles. Redémarrez le serveur backend.");
  }
  return data.caisses;
}

export function getDashboardPlanning(token, date, signal) {
  return fetchPlanning(token, date, signal);
}

export function getUpcomingPlanning(token, date, signal) {
  return fetchPlanning(token, date, signal, true);
}
