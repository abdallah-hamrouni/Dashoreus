import { useState } from "react";
import { useReducedMotion } from "framer-motion";
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import Icon from "../ui/Icon";
import EmptyState from "./EmptyState";
import { formatPlanningDay } from "../../utils/deliveryPlanning";

const MEASURES = { livraisons: "Livraisons", caisses: "Caisses", piluliers: "Piluliers" };
const format = (value) => Number(value || 0).toLocaleString("fr-FR");
const axis = { fontSize: 14, fill: "#516976" };

export function StatisticsPanel({ title, subtitle, icon = "chart", action, children, className = "" }) {
  return (
    <section className={`surface stats-panel ${className}`}>
      <div className="stats-panel-heading">
        <div><h2>{title}</h2><p>{subtitle}</p></div>
        {action || <span className="icon-tile"><Icon name={icon} size={19} /></span>}
      </div>
      {children}
    </section>
  );
}

function DetailedTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="chart-tooltip stats-tooltip">
      <strong>{item.fullLabel}</strong>
      {Object.entries(MEASURES).map(([key, label]) => <p key={key}><span>{label}</span><b>{format(item[key])}</b></p>)}
    </div>
  );
}

function CalendarTick({ x, y, payload, series, compact = false }) {
  const item = series.find((point) => point.key === payload.value);
  return (
    <text x={x} y={y + 15} textAnchor="middle" fill={axis.fill} fontSize={14}>
      <tspan x={x}>{item?.tickTop}</tspan>
      {!compact && item?.tickBottom && <tspan x={x} dy={19} fill="#718692" fontSize={13}>{item.tickBottom}</tspan>}
    </text>
  );
}

function CalendarBar({ x, y, width, height, fill, payload, measure, showValue = true }) {
  return (
    <g>
      {height > 0 && <rect x={x} y={y} width={width} height={height} rx={4} fill={fill} />}
      {showValue && <text className="stats-bar-value" x={x + width / 2} y={y - 10} textAnchor="middle"
        fill={height > 0 ? "#355b6b" : "#7d929d"} fontSize={14} fontWeight={600} pointerEvents="none">
        {format(payload[measure])}
      </text>}
    </g>
  );
}

export function StatisticsTrend({ series, measure, grain, windowLabel, summary, unit, action, controls, onDrill, monthGroups = [], monthNavigation }) {
  const [chartWidth, setChartWidth] = useState(0);
  const weekly = grain === "week";
  const minimumWidth = weekly ? 0 : grain === "day" ? 560 : grain === "month" ? 840 : Math.max(480, series.length * 85);
  const plotWidth = Math.max(0, chartWidth - (weekly ? 92 : 70));
  const slotWidth = plotWidth / Math.max(1, series.length);
  const showWeekDates = slotWidth >= 64;
  const valueWidth = Math.max(28, ...series.map((point) => format(point[measure]).length * 8 + 10));
  const showWeekValues = slotWidth >= valueWidth;
  const monthWidth = (month) => slotWidth * month.count;
  const monthLegend = weekly && monthGroups.some((month) => monthWidth(month) < 64);
  const fullMonthNames = monthGroups.every((month) => monthWidth(month) >= 115);
  const shortMonth = (month) => formatPlanningDay(month.key + "-01", { day: undefined, month: "short", year: "2-digit" });
  return (
    <StatisticsPanel title="Vos livraisons dans le temps" subtitle={grain === "week" ? "Semaines regroupées par mois, avec les dates et valeurs exactes." : "Chaque barre représente une période complète, avec sa valeur exacte."} action={action} className="stats-calendar-panel">
      {controls}
      <div className="stats-calendar-caption" aria-live="polite">
        <h3>{windowLabel}</h3>
        <span>{series.length} {unit}{grain === "week" ? "" : " affichés"}</span>
      </div>
      <div className="stats-window-summary" aria-label="Totaux du graphique">
        {Object.entries(MEASURES).map(([key, label]) => <span key={key} className={measure === key ? "is-selected" : ""}><strong>{format(summary[key])}</strong>{label.toLowerCase()}</span>)}
      </div>
      <div className={`stats-chart-scroll ${weekly ? "stats-chart-fit" : ""}`} tabIndex={0} role="region" aria-label={`Graphique : ${MEASURES[measure]}, ${windowLabel}. ${weekly ? "Toute la période est affichée." : "Défilement horizontal disponible."}`}>
        <div className="stats-calendar-plot" style={{ minWidth: minimumWidth }}>
          {monthGroups.length > 0 && <div className="stats-week-month-navigation">
            {monthNavigation && <button type="button" className="icon-button stats-month-previous" onClick={monthNavigation.onPrevious} aria-label="Reculer d’un mois" title="Mois précédent">
              <Icon name="chevron" size={17} style={{ transform: "rotate(180deg)" }} />
            </button>}
            <div className={`stats-week-months ${monthLegend ? "is-compact" : ""}`} role="list" aria-label="Mois des semaines affichées" style={{ gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))` }}>
              {monthGroups.map((month) => <div key={month.key} role="listitem" className="stats-week-month" style={{ gridColumn: `span ${month.count}` }} title={month.label} aria-label={month.label}>
                {monthLegend ? (monthWidth(month) >= 20 ? month.key.slice(5) : "") : fullMonthNames ? month.label : shortMonth(month)}
              </div>)}
            </div>
            {monthNavigation && <button type="button" className="icon-button stats-month-next" onClick={monthNavigation.onNext} aria-label="Avancer d’un mois" title="Mois suivant">
              <Icon name="chevron" size={17} />
            </button>}
          </div>}
          <div className="stats-chart-frame">
            <ResponsiveContainer key={weekly ? "weekly-fit" : "calendar"} width="100%" height="100%" minWidth={0} initialDimension={{ width: minimumWidth || 640, height: 320 }} onResize={weekly ? (width) => setChartWidth(width) : undefined}>
              <BarChart data={series} margin={{ top: 28, right: weekly ? 46 : 24, left: -12, bottom: 8 }} accessibilityLayer>
                <CartesianGrid vertical={false} stroke="#e0e9ed" strokeDasharray="3 5" />
                <XAxis dataKey="key" tick={<CalendarTick series={series} compact={weekly && !showWeekDates} />}
                  interval={weekly && !showWeekDates ? "preserveStartEnd" : 0} minTickGap={14}
                  tickFormatter={weekly ? (key) => series.find((point) => point.key === key)?.tickTop || key : undefined}
                  height={weekly ? (showWeekDates ? 60 : 34) : grain === "day" ? 60 : 42}
                  tickLine={false} axisLine={{ stroke: "#dce6eb" }} />
                <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} width={58} domain={[0, (max) => Math.max(1, Math.ceil(max * 1.2))]} />
                <Tooltip content={<DetailedTooltip />} cursor={{ fill: "#eaf3f680" }} />
                <Bar dataKey={measure} name={MEASURES[measure]} fill="#4a9caf" radius={[5, 5, 0, 0]} maxBarSize={42}
                  isAnimationActive={false} cursor={onDrill ? "pointer" : undefined}
                  shape={(props) => <CalendarBar {...props} measure={measure} showValue={!weekly || showWeekValues} />}
                  onClick={onDrill ? (entry) => onDrill(entry.payload || entry) : undefined} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      {monthLegend && <ul className="stats-week-month-legend" aria-label="Mois de la période">
        {monthGroups.map((month) => <li key={month.key}><span>{month.key.slice(5)}</span>{shortMonth(month)}</li>)}
      </ul>}
      <p className="stats-calendar-hint"><Icon name="info" size={15} />
        {summary.livraisons === 0 ? "Aucune livraison enregistrée sur ces périodes. " : ""}
        Les périodes sans livraison restent à zéro.{onDrill && " Cliquez sur une barre pour ouvrir son détail."}
        {grain === "week" ? <span>Toute la période tient dans le graphique. Les semaines entre deux mois sont réparties selon leurs dates, sans double comptage. Retrouvez les dates et valeurs exactes dans les infobulles et le tableau ci-dessous.</span>
          : <span className="stats-mobile-scroll-hint"> Faites défiler le graphique horizontalement pour tout voir.</span>}
      </p>
      <details className="stats-exact-data" key={`${grain}-${windowLabel}`}>
        <summary>Valeurs exactes · {series.length} {unit}<Icon name="down" size={16} /></summary>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Valeurs exactes du graphique">
          <table>
            <caption className="sr-only">Détail chiffré : {windowLabel}</caption>
            <thead><tr><th scope="col">Période</th>{Object.values(MEASURES).map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{series.map((point) => <tr key={point.key}>
              <th scope="row">{onDrill ? <button type="button" onClick={() => onDrill(point)} aria-label={`Détailler ${point.fullLabel}`}>{point.fullLabel}<Icon name="chevron" size={14} /></button> : point.fullLabel}</th>
              {Object.keys(MEASURES).map((key) => <td key={key}>{format(point[key])}</td>)}
            </tr>)}</tbody>
            <tfoot><tr><th scope="row">Total du graphique</th>{Object.keys(MEASURES).map((key) => <td key={key}>{format(summary[key])}</td>)}</tr></tfoot>
          </table>
        </div>
      </details>
    </StatisticsPanel>
  );
}

export function StatisticsTypes({ types, total }) {
  const reduced = useReducedMotion();
  return (
    <StatisticsPanel title="Répartition des caisses" subtitle="Sur l’année sélectionnée, ou sur tout l’historique dans la vue Années" icon="box" className="stats-types-panel">
      {total ? (
        <div className="stats-types-content">
          <div className="stats-type-donut">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 194, height: 194 }}>
              <PieChart accessibilityLayer>
                <Pie data={types} dataKey="count" nameKey="label" innerRadius={56} outerRadius={78}
                  paddingAngle={types.length > 1 ? 3 : 0} stroke="white" strokeWidth={2}
                  isAnimationActive={!reduced} animationDuration={350}>
                  {types.map((type) => <Cell key={type.key} fill={type.color} />)}
                </Pie>
                <Tooltip formatter={(value, name) => [`${format(value)} caisse(s)`, name]} />
              </PieChart>
            </ResponsiveContainer>
            <div className="stats-donut-caption"><strong>{format(total)}</strong><span>caisses au total</span></div>
          </div>
          <ul className="stats-type-legend">
            {types.map((type) => (
              <li key={type.key}>
                <span className="stats-type-name"><i style={{ backgroundColor: type.color }} /><span>{type.label}</span></span>
                <strong>{format(type.count)}</strong><span>{Math.round(type.count / total * 100)} %</span>
              </li>
            ))}
          </ul>
        </div>
      ) : <EmptyState icon="box" title="Aucune caisse à répartir" text="Les types apparaîtront ici avec les données de vos livraisons." />}
    </StatisticsPanel>
  );
}

export function StatisticsRanking({ rows, onSelect, activeResidence = "ALL" }) {
  const maximum = Math.max(1, ...rows.map((row) => row.livraisons));
  const columns = (limit) => Math.min(limit, Math.max(1, rows.length));
  return (
    <StatisticsPanel title="Vos résidences en détail" subtitle="Tous les établissements sur la période sélectionnée · cliquez pour filtrer" icon="building" className="stats-ranking-panel"
      action={activeResidence !== "ALL" ? (
        <button type="button" className="stats-ranking-reset" onClick={() => onSelect("ALL")}>
          <Icon name="building" size={16} />Voir tous les établissements
        </button>
      ) : undefined}>
      {rows.length ? (
        <div className="stats-ranking" style={{
          "--residence-columns": columns(5), "--residence-columns-medium": columns(4),
          "--residence-columns-tablet": columns(3), "--residence-columns-small": columns(2),
        }}>
          {rows.map((row, index) => (
            <button type="button" className={`stats-ranking-row ${String(activeResidence) === String(row.id) ? "is-selected" : ""}`} key={row.id} onClick={() => onSelect(String(row.id))}
              aria-pressed={String(activeResidence) === String(row.id)} aria-label={`Filtrer sur ${row.name}`}>
              <span className="stats-rank-header">
                <span className="stats-rank-number">{String(index + 1).padStart(2, "0")}</span>
                <strong className="stats-rank-name">{row.name}</strong>
                <Icon name="chevron" size={14} />
              </span>
              <span className="stats-rank-body">
                <span className="stats-rank-value"><strong>{format(row.livraisons)}</strong><span>{row.livraisons === 1 ? "livraison" : "livraisons"}</span></span>
                <span className="stats-rank-volume">
                  <span>{format(row.caisses)} {row.caisses === 1 ? "caisse" : "caisses"}</span>
                  <span>{format(row.piluliers)} {row.piluliers === 1 ? "pilulier" : "piluliers"}</span>
                </span>
              </span>
              <span className="stats-rank-track"><i style={{ width: `${row.livraisons / maximum * 100}%` }} /></span>
            </button>
          ))}
        </div>
      ) : <EmptyState icon="building" title="Aucune résidence à afficher" text="Choisissez une autre année pour consulter votre activité." />}
    </StatisticsPanel>
  );
}
