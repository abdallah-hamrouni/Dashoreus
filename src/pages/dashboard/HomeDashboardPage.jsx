import { useEffect, useMemo, useState } from "react";
import { getDashboardPlanning, getUpcomingPlanning } from "../../api/planningApi";
import PlannedCaissesTable from "../../components/dashboard/PlannedCaissesTable";
import EstablishmentTabs from "../../components/dashboard/EstablishmentTabs";
import AlertMessage from "../../components/AlertMessage";
import Icon from "../../components/ui/Icon";
import {
  formatPlanningDay,
  getPlanningDay,
  summarizePlanningCaisses,
  selectPlanningCaisses,
  selectUpcomingCaisses,
} from "../../utils/deliveryPlanning";

export default function HomeDashboardPage({
  user,
  token,
  isPharmacien,
  etablissements = [],
  setActivePage,
}) {
  const [day, setDay] = useState(getPlanningDay);
  const [retry, setRetry] = useState(0);
  const [activeEtablissement, setActiveEtablissement] = useState("ALL");
  const [result, setResult] = useState({ key: "", day: "", caisses: [], error: "" });
  const [upcomingRetry, setUpcomingRetry] = useState(0);
  const [upcomingResult, setUpcomingResult] = useState({ key: "", day: "", caisses: [], error: "" });
  const requestKey = `${day}:${retry}`;
  const upcomingRequestKey = `${requestKey}:${upcomingRetry}`;
  const loading = result.day !== day;
  const refreshing = result.key !== requestKey;

  useEffect(() => {
    function refreshDay() {
      const currentDay = getPlanningDay();
      setDay((previous) => previous === currentDay ? previous : currentDay);
    }
    function resume() {
      if (document.visibilityState === "hidden") return;
      refreshDay();
      setRetry((value) => value + 1);
    }
    const timer = window.setInterval(resume, 30_000);
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const caisses = await getDashboardPlanning(token, day, controller.signal);
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, day, caisses, error: "" });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({
            key: requestKey,
            day,
            caisses: [],
            error: error.message || "Impossible de charger les livraisons.",
          });
        }
      }
    }
    load();
    return () => controller.abort();
  }, [token, day, requestKey]);


  useEffect(() => {
    const controller = new AbortController();
    async function loadUpcoming() {
      try {
        const caisses = await getUpcomingPlanning(token, day, controller.signal);
        if (!controller.signal.aborted) {
          setUpcomingResult({ key: upcomingRequestKey, day, caisses, error: "" });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setUpcomingResult({
            key: upcomingRequestKey,
            day,
            caisses: [],
            error: error.message || "Impossible de charger les livraisons à venir.",
          });
        }
      }
    }
    loadUpcoming();
    return () => controller.abort();
  }, [token, day, upcomingRequestKey]);

  const overview = useMemo(
    () => selectPlanningCaisses(result.caisses, day),
    [result.caisses, day],
  );
  const allPlanning = useMemo(
    () => [...overview.today, ...selectUpcomingCaisses(upcomingResult.caisses, day)],
    [overview, upcomingResult.caisses, day],
  );
  const planningEtablissements = useMemo(() => {
    const items = new Map(etablissements.map((item) => [String(item.id), item]));
    for (const caisse of allPlanning) {
      if (!items.has(String(caisse.etablissementId))) {
        items.set(String(caisse.etablissementId), {
          id: String(caisse.etablissementId),
          nom: caisse.etablissementNom,
        });
      }
    }
    return [...items.values()];
  }, [etablissements, allPlanning]);
  const { today } = selectPlanningCaisses(
    result.caisses, day, activeEtablissement,
  );
  const upcoming = selectUpcomingCaisses(upcomingResult.caisses, day, activeEtablissement);
  const loadingUpcoming = upcomingResult.day !== day;
  const refreshingUpcoming = upcomingResult.key !== upcomingRequestKey;

  return (
    <div className="stack delivery-overview" aria-busy={refreshing}>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Votre planning de livraison</span>
          <h1>Bonjour{user?.prenom ? `, ${user.prenom}` : ""}.</h1>
          <p>Suivez les livraisons du jour et anticipez les prochaines échéances pour une organisation optimale des distributions.</p>
        </div>
        <div className="heading-actions">
          <button
            type="button" className="button button-secondary"
            onClick={() => setRetry((value) => value + 1)}
            disabled={refreshing} aria-busy={refreshing} aria-label="Actualiser le planning"
          >
            {refreshing ? <span className="spinner" /> : <Icon name="refresh" size={15} />}
            <span>{refreshing && !loading ? "Actualisation…" : "Actualiser"}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="planning-loading stack" role="status" aria-busy="true">
          <span className="sr-only">Chargement des livraisons…</span>
          <div className="planning-summary-grid">
            {[0, 1].map((index) => (
              <div className="surface skeleton-card" key={index}>
                <span className="skeleton skeleton-label" />
                <span className="skeleton skeleton-value" />
                <span className="skeleton skeleton-label" />
              </div>
            ))}
          </div>
          {[0, 1].map((index) => (
            <div className="surface skeleton-table" key={index}>
              {[0, 1, 2, 3].map((row) => <span className="skeleton skeleton-row" key={row} />)}
            </div>
          ))}
        </div>
      ) : result.error ? (
        <div className="stack">
          <AlertMessage result={{ type: "error", message: result.error }} />
          <div>
            <button type="button" className="button button-secondary" disabled={refreshing} onClick={() => setRetry((value) => value + 1)}>
              <Icon name="refresh" size={15} />Réessayer le chargement
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="planning-summary-grid">
            <PlanningSummary
              title="Aujourd’hui"
              caisses={overview.today} featured icon="truck"
              emptyText="Aucune livraison aujourd’hui."
            />
            <PlanningSummary
              title="La prochaine livraison"

              caisses={overview.upcoming} icon="calendar"
              emptyText="Aucune livraison sur cette période."
            />
          </div>
          {isPharmacien && planningEtablissements.length > 1 && (
            <section className="surface planning-filters" aria-label="Filtrer les tableaux par résidence">
              <EstablishmentTabs
                etablissements={planningEtablissements}
                activeEtablissement={activeEtablissement}
                setActiveEtablissement={setActiveEtablissement}
                livraisons={allPlanning}
                countLabel="caisse(s)"
              />
            </section>
          )}
          <PlannedCaissesTable
            key={`today-${day}-${activeEtablissement}`}
            title="Livraisons d’aujourd’hui"
            description="Les caisses regroupées par établissement, avec le suivi de chaque livraison."
            caisses={today}
            isPharmacien={isPharmacien}
            emptyTitle="Aucune livraison aujourd’hui"
            emptyText="Aucune livraison pour cette date et cet établissement."
          />
          <PlannedCaissesTable
            key={`upcoming-${day}-${activeEtablissement}`}
            title="Livraisons à venir"
            description="Toutes les livraisons futures, classées par date, sans date de fin."
            caisses={upcoming}
            isLoading={loadingUpcoming}
            isRefreshing={refreshingUpcoming}
            error={upcomingResult.error}
            onRetry={() => setUpcomingRetry((value) => value + 1)}
            upcoming
            isPharmacien={isPharmacien}
            emptyTitle="Aucune livraison à venir"
            emptyText="Les prochaines livraisons apparaîtront ici dès qu’elles seront disponibles."
          />
        </>
      )}
      <div className="overview-banner">
        <span className="icon-tile"><Icon name="file" size={19} /></span>
        <div>
          <h2>Consulter une livraison déjà enregistrée</h2>
          <p>Retrouvez votre historique et les bons de livraison PDF dans l’espace Livraisons.</p>
        </div>
        <button type="button" className="text-link" onClick={() => setActivePage("LIVRAISONS")} aria-label="Voir l’historique des livraisons">
          Voir l’historique<Icon name="arrow" size={15} />
        </button>
      </div>
    </div>
  );
}

function PlanningSummary({ title, period, caisses, featured = false, icon, emptyText }) {
  const summary = summarizePlanningCaisses(caisses);
  const caisseCount = featured ? caisses.length : summary.pendingCaisses;
  const completedPercent = caisses.length
    ? Math.round((summary.deliveredCaisses / caisses.length) * 100)
    : 0;
  const nextDelivery = caisses[0]?.dateLivraison;

  return (
    <section className={`surface planning-summary ${featured ? "planning-summary-featured" : ""}`}>
      <div className="planning-summary-heading">
        <div><h2>{title}</h2><p>{period}</p></div>
        <span className="icon-tile"><Icon name={icon} size={22} /></span>
      </div>
      <div className="planning-summary-main">
        <p className="planning-summary-value">
          <strong>{summary.residences.toLocaleString("fr-FR")}</strong>

<span className="!text-[34px] !font">
  {summary.residences === 1 ? "résidence" : "résidences"}
</span>
        </p>
        {featured ? (
          <div className="planning-summary-statuses planning-residence-progress" aria-live="polite">
            <span className="planning-status-delivered">
              <Icon name="checkCircle" size={16} />
              <strong>{summary.deliveredResidences}</strong>
              {summary.deliveredResidences === 1 ? "livrée" : "livrées"}
            </span>
            <span>
              <Icon name="truck" size={16} />
              <strong>{summary.pendingResidences}</strong> à livrer
            </span>
          </div>
        ) : caisses.length > 0 ? (
          <span className="planning-upcoming-tag">
            <Icon name="clock" size={16} />À livrer
          </span>
        ) : null}
      </div>
      <div className="planning-summary-metrics" aria-live="polite">
        <div className="planning-summary-metric">
          <span className="planning-metric-icon"><Icon name="box" size={20} /></span>
          <div>
            <strong>{caisseCount.toLocaleString("fr-FR")}</strong>
            <span>
              {featured
                ? caisseCount === 1 ? "caisse au total" : "caisses au total"
                : caisseCount === 1 ? "caisse à livrer" : "caisses à livrer"}
            </span>
          </div>
        </div>
        <div className="planning-summary-metric">
          <span className="planning-metric-icon"><Icon name="pill" size={20} /></span>
          <div>
            <strong>{summary.pendingPiluliers.toLocaleString("fr-FR")}</strong>
            <span>{summary.pendingPiluliers === 1 ? "pilulier" : "piluliers"}</span>
          </div>
        </div>
      </div>
      <div className="planning-summary-footer" aria-live="polite">
        {caisses.length ? featured ? (
          <>
            <div className="planning-progress-caption">
              <span className="planning-completion">
                {summary.deliveredCaisses} {summary.deliveredCaisses === 1 ? "caisse livrée" : "caisses livrées"} sur {caisses.length}
              </span>
              <strong>{completedPercent} %</strong>
            </div>
            <div
              className="planning-progress-track"
              role="progressbar"
              aria-label="Avancement des caisses du jour"
              aria-valuemin={0}
              aria-valuemax={caisses.length}
              aria-valuenow={summary.deliveredCaisses}
            >
              <span style={{ width: `${completedPercent}%` }} />
            </div>
          </>
        ) : (
          <p className="planning-next-delivery">
            <Icon name="calendar" size={16} />
            <span>Prochaine livraison</span>
            <time dateTime={nextDelivery}>
              {formatPlanningDay(nextDelivery, { weekday: "short", month: "short" })}
            </time>
          </p>
        ) : <p>{emptyText}</p>}
      </div>
    </section>
  );
}
