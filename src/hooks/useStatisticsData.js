import { useEffect, useState } from "react";
import { getHistoriqueDashboard } from "../api/historiqueApi";
import { mapDeliveryHistory } from "../utils/mapDeliveryHistory";
import { getPlanningDay } from "../utils/deliveryPlanning";

export function useStatisticsData(token, role) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({ revision: -1, data: [], error: "", updatedAt: null, loaded: false });
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await getHistoriqueDashboard(token, role, controller.signal);
        if (!controller.signal.aborted) setState({
          revision, data: mapDeliveryHistory(response), error: "", updatedAt: new Date(), loaded: true,
        });
      } catch (error) {
        if (!controller.signal.aborted) setState((previous) => ({
          ...previous, revision, loaded: true,
          error: error.message || "Impossible de charger les statistiques des livraisons.",
        }));
      }
    }
    load();
    return () => controller.abort();
  }, [token, role, revision]);
  useEffect(() => {
    function refresh() {
      if (document.visibilityState !== "hidden") setRevision((value) => value + 1);
    }
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return {
    ...state, day: getPlanningDay(), loading: !state.loaded,
    refreshing: state.revision !== revision,
    refresh: () => setRevision((value) => value + 1),
  };
}
