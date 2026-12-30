import { useMemo, useState } from "react";
import { useStatisticsData } from "../../hooks/useStatisticsData";
import { buildHistoryStatistics } from "../../utils/statisticsMetrics";
import {
  buildStatisticsCalendar, filterCalendarHistory, getCalendarWeekKey, getStatisticsYears,
} from "../../utils/statisticsCalendar";
import { StatisticsRanking, StatisticsTrend, StatisticsTypes } from "../../components/dashboard/StatisticsCharts";
import MetricCard from "../../components/dashboard/MetricCard";
import DashboardSkeleton from "../../components/dashboard/DashboardSkeleton";
import DeliveriesTable from "../../components/dashboard/DeliveriesTable";
import AlertMessage from "../../components/AlertMessage";
import Icon from "../../components/ui/Icon";
import SegmentedControl from "../../components/ui/SegmentedControl";
import { Stagger, Reveal } from "../../components/ui/Motion";
import "../../statistics.css";

const GRAINS = [
  { id: "day", label: "Jours" }, { id: "week", label: "Semaines" },
  { id: "month", label: "Mois" }, { id: "year", label: "Années" },
];
const WEEK_RANGES = [
  { value: 3, label: "3 derniers mois" },
  { value: 6, label: "6 derniers mois" }, { value: 9, label: "9 derniers mois" },
  { value: 12, label: "Dernière année" },
];
const MEASURES = [
  { id: "livraisons", label: "Livraisons" }, { id: "caisses", label: "Caisses" },
  { id: "piluliers", label: "Piluliers" },
];

export default function StatistiquesPage({ token, user, etablissements = [], onGeneratePdf, loadingPdfId }) {
  const source = useStatisticsData(token, user?.role);
  const [residence, setResidence] = useState("ALL");
  const [requestedYear, setRequestedYear] = useState(null);
  const [grain, setGrain] = useState("month");
  const [measure, setMeasure] = useState("livraisons");
  const [weekKey, setWeekKey] = useState(null);
  const [weekMonths, setWeekMonths] = useState(3);
  const [weekMonthOffset, setWeekMonthOffset] = useState(0);
  const [showDetails, setShowDetails] = useState(false);
  const yearOptions = useMemo(() => getStatisticsYears(source.data, source.day), [source.data, source.day]);
  const year = requestedYear ?? yearOptions.preferred;
  const scope = grain === "year" ? "ALL" : year;
  const options = useMemo(() => {
    const all = new Map(etablissements.map((item) => [String(item.id), { id: String(item.id), nom: item.nom }]));
    for (const item of source.data) {
      const id = String(item.etablissementId);
      if (!all.has(id)) all.set(id, { id, nom: item.etablissementNom });
    }
    return [...all.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  }, [etablissements, source.data]);
  const baseHistory = useMemo(() => filterCalendarHistory(source.data, residence), [source.data, residence]);
  const history = useMemo(() => filterCalendarHistory(baseHistory, "ALL", scope), [baseHistory, scope]);
  const stats = useMemo(() => buildHistoryStatistics(history), [history]);
  const calendar = useMemo(() => buildStatisticsCalendar(baseHistory, {
    year, grain, weekKey, weekMonths, weekMonthOffset, referenceDay: source.day, years: yearOptions.years,
  }), [baseHistory, year, grain, weekKey, weekMonths, weekMonthOffset, source.day, yearOptions.years]);
  const residenceRanking = useMemo(() => {
    const allStats = buildHistoryStatistics(filterCalendarHistory(source.data, "ALL", scope));
    const byId = new Map(allStats.ranking.map((row) => [String(row.id), row]));
    return options.map((item) => byId.get(item.id) || {
      id: item.id, name: item.nom, livraisons: 0, caisses: 0, piluliers: 0,
    }).sort((a, b) => b.livraisons - a.livraisons || a.name.localeCompare(b.name, "fr"));
  }, [source.data, scope, options]);
  const scopeLabel = scope === "ALL" ? "Tout l’historique" : `Année ${year}`;
  function chooseResidence(value) { setResidence(value); setShowDetails(false); }
  function chooseYear(value) {
    if (value === "ALL") setGrain("year");
    else { setRequestedYear(Number(value)); if (grain === "year") setGrain("month"); }
    setWeekKey(null); setWeekMonthOffset(0); setShowDetails(false);
  }
  function chooseGrain(value) { setGrain(value); setShowDetails(false); }
  function chooseWindow(value) {
    setWeekKey(value);
  }
  function moveWindow(offset) {
    const option = calendar.windowOptions[calendar.index + offset];
    if (option) chooseWindow(option.key);
  }
  function drill(point) {
    if (grain === "year") {
      setRequestedYear(Number(point.key)); setGrain("month"); setWeekKey(null); setWeekMonthOffset(0);
    } else if (grain === "month") {
      const selectedYear = Number(point.start.slice(0, 4));
      const referenceMonth = selectedYear === Number(source.day.slice(0, 4)) ? Number(source.day.slice(5, 7)) : 12;
      setRequestedYear(selectedYear);
      setWeekMonths(3);
      setWeekMonthOffset(Number(point.start.slice(5, 7)) - referenceMonth + 1);
      setWeekKey(null); setGrain("week");
    } else if (grain === "week") {
      setRequestedYear(Number(point.start.slice(0, 4)));
      setWeekMonthOffset(0);
      setWeekKey(getCalendarWeekKey(point.start)); setGrain("day");
    }
    setShowDetails(false);
  }
  const associatedCount = options.length;
  const cards = [
    { label: "Livraisons enregistrées", value: stats.livraisons, icon: "truck", detail: scopeLabel },
    { label: "Caisses enregistrées", value: stats.caisses, icon: "box", detail: scopeLabel },
    { label: "Piluliers", value: stats.piluliers, icon: "pill", detail: scopeLabel },
    ...(associatedCount > 3 ? [{
      label: "Établissements associés", value: associatedCount, icon: "building", detail: "Liés à votre compte",
    }] : []),
  ];


  return (
    <div className="statistics-page stack">
      <div className="page-heading stats-page-heading">
        <div><span className="eyebrow">Une vision claire de vos livraisons</span><h1>Vos statistiques</h1>
          <p>Explorez les livraisons enregistrées, du détail d’une journée à la comparaison des années.</p></div>
        <button type="button" className="button button-secondary" disabled={source.refreshing} onClick={source.refresh} aria-label="Actualiser les statistiques">
          {source.refreshing ? <span className="spinner" /> : <Icon name="refresh" size={16} />}Actualiser
        </button>
      </div>
      <section className="surface stats-workspace" aria-label="Filtres des statistiques">
        <div className="stats-filters">
          <label><span>Établissement</span><select value={residence} onChange={(event) => chooseResidence(event.target.value)} aria-label="Établissement des statistiques">
            <option value="ALL">Tous les établissements</option>
            {options.map((item) => <option value={item.id} key={item.id}>{item.nom}</option>)}
          </select></label>
          <label><span>Année analysée</span><select value={scope} onChange={(event) => chooseYear(event.target.value)} aria-label="Année des statistiques">
            <option value="ALL">Toutes les années</option>
            {[...yearOptions.years].reverse().map((value) => <option key={value} value={value}>{value}</option>)}
          </select></label>
          <span className="stats-refresh-label"><i />{source.error ? "Données indisponibles" : source.refreshing ? "Actualisation…" : source.updatedAt ? `Actualisé à ${source.updatedAt.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })}` : "Chargement…"}</span>
        </div>
      </section>
      <div className="stack" aria-busy={source.refreshing}>
        {source.loading ? <DashboardSkeleton /> : source.error ? (
          <div className="stack"><AlertMessage result={{ type: "error", message: source.error }} />
            <div><button type="button" className="button button-secondary" disabled={source.refreshing} onClick={source.refresh}><Icon name="refresh" size={16} />Réessayer le chargement</button></div></div>
        ) : (
          <>
            <Stagger className={`kpi-grid stats-kpi-grid ${associatedCount > 3 ? "has-associated-establishments" : ""}`}>
              {cards.map((card, index) => <Reveal key={card.label}><MetricCard {...card} featured={index === 0} /></Reveal>)}
            </Stagger>
            <div className="stats-context-note"><Icon name="info" size={16} />
              <span>{stats.livraisons} livraison(s) de la liste · {scopeLabel.toLowerCase()} · regroupées selon la date de signature.
                {calendar.undated > 0 && ` ${calendar.undated} livraison(s) sans date : hors graphique${scope === "ALL" ? ", conservées dans les totaux." : " et hors des totaux annuels."}`}</span>
            </div>
            <StatisticsRanking rows={residenceRanking} activeResidence={residence}
              onSelect={(value) => chooseResidence(value === residence ? "ALL" : value)} />
            <StatisticsTrend
              series={calendar.series} measure={measure} grain={grain} windowLabel={calendar.windowLabel}
              monthNavigation={grain === "week" ? {
                onPrevious: () => setWeekMonthOffset((offset) => offset - 1),
                onNext: () => setWeekMonthOffset((offset) => offset + 1),
              } : undefined}
              summary={calendar.summary} unit={calendar.unit} monthGroups={calendar.monthGroups} onDrill={grain === "day" ? undefined : drill}
              action={<label className="stats-measure"><span className="sr-only">Mesure du graphique</span><select value={measure} onChange={(event) => setMeasure(event.target.value)} aria-label="Mesure du graphique">
                {MEASURES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select></label>}
              controls={
                <div className="stats-calendar-controls">
                  <SegmentedControl options={GRAINS} value={grain} onChange={chooseGrain} label="Détail du calendrier" />
                  {grain === "week" && (
                    <label className="stats-week-range">
                      <span>Période des semaines</span>
                      <select value={weekMonths} onChange={(event) => { setWeekMonths(Number(event.target.value)); setWeekMonthOffset(0); }} aria-label="Période des semaines">
                        {WEEK_RANGES.map((range) => <option key={range.value} value={range.value}>{range.label}</option>)}
                      </select>
                    </label>
                  )}
                  {grain === "day" && calendar.windowOptions.length > 0 && (
                    <div className="stats-calendar-navigation">
                      <button type="button" className="icon-button" disabled={calendar.index === 0} onClick={() => moveWindow(-1)} aria-label="Semaine précédente">
                        <Icon name="chevron" size={17} style={{ transform: "rotate(180deg)" }} />
                      </button>
                      <select value={calendar.weeks[calendar.index].key}
                        onChange={(event) => chooseWindow(event.target.value)} aria-label="Semaine affichée">
                        {calendar.windowOptions.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
                      </select>
                      <button type="button" className="icon-button" disabled={calendar.index === calendar.pageCount - 1} onClick={() => moveWindow(1)} aria-label="Semaine suivante">
                        <Icon name="chevron" size={17} />
                      </button>
                    </div>
                  )}
                </div>
              }
            />
            <StatisticsTypes types={stats.types} total={stats.caisses} />
            {/* <div className="stats-data-details">
              <button type="button" className="stats-details-toggle" aria-expanded={showDetails} onClick={() => setShowDetails((value) => !value)}>
                <span><Icon name="file" size={19} /><strong>{showDetails ? "Masquer les livraisons" : "Voir les livraisons utilisées"}</strong><span className="count-label">{stats.livraisons}</span></span>
                <Icon name="down" size={18} style={{ transform: showDetails ? "rotate(180deg)" : undefined }} />
              </button>
              {showDetails && <DeliveriesTable key={`${residence}-${scope}`} title={`Liste des livraisons · ${scopeLabel.toLowerCase()}`}
                livraisons={history} showPatients={false} onGeneratePdf={onGeneratePdf} loadingPdfId={loadingPdfId} />}
            </div> */}
          </>
        )}
      </div>
    </div>
  );
}
