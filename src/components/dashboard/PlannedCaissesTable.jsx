import { useMemo, useState } from "react";
import Icon from "../ui/Icon";
import EmptyState from "./EmptyState";
import AlertMessage from "../AlertMessage";
import { groupCaisseTypes } from "../../utils/caisseTypes";
import {
  formatDeliveryTime,
  formatPlanningDay,
  groupPlanningCaisses,
} from "../../utils/deliveryPlanning";

function deliveryTimestampTitle(value) {
  return new Date(value).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "long",
    timeStyle: "short",
  });
}

function DeliveryTime({ value }) {
  const time = formatDeliveryTime(value);
  return time ? (
    <time dateTime={value} title={deliveryTimestampTitle(value)}>{time}</time>
  ) : null;
}

export default function PlannedCaissesTable({
  caisses,
  title,
  description,
  upcoming = false,
  emptyTitle,
  emptyText,
  isPharmacien,
  isLoading = false,
  isRefreshing = false,
  error = "",
  onRetry,
}) {
  const groups = useMemo(() => groupPlanningCaisses(caisses), [caisses]);
  const [requestedPage, setRequestedPage] = useState(1);
  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(groups.length / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * pageSize;
  const visible = groups.slice(offset, offset + pageSize);

  return (
    <section className="surface table-panel planned-caisses-panel" aria-busy={isLoading || isRefreshing}>
      <div className="table-heading">
        <div>
          <div className="table-heading-title">
            <h2>{title}</h2>
            {!isLoading && !error && <span className="count-label">{groups.length}</span>}
          </div>
          <p>{description}</p>
        </div>
        <span className="icon-tile">
          <Icon name={upcoming ? "calendar" : "truck"} size={21} />
        </span>
      </div>
      {isLoading ? (
        <div className="skeleton-table" role="status" aria-label="Chargement des livraisons à venir">
          {[0, 1, 2].map((row) => <span className="skeleton skeleton-row" key={row} />)}
        </div>
      ) : error ? (
        <div className="planning-table-feedback stack">
          <AlertMessage result={{ type: "error", message: error }} />
          {onRetry && (
            <div>
              <button type="button" className="button button-secondary" disabled={isRefreshing} onClick={onRetry}>
                <Icon name="refresh" size={16} />Réessayer les livraisons à venir
              </button>
            </div>
          )}
        </div>
      ) : groups.length ? (
        <>
          <p className="planned-scroll-hint">Faites défiler le tableau pour voir toutes les colonnes.</p>
          <div
            className="table-scroll"
            role="region"
            aria-label={`Tableau : ${title}, défilement horizontal disponible`}
            tabIndex={0}
          >
            <table className="deliveries-table planned-caisses-table">
              <caption className="sr-only">
                {title} — {groups.length} livraison(s), {caisses.length} caisse(s) regroupée(s) par établissement et date.
              </caption>
              <thead>
                <tr>
                  {upcoming && <th scope="col">Date de livraison</th>}
                  <th scope="col">Résidence</th>
                  <th scope="col">Types de caisses</th>
                  <th scope="col" className="table-numeric">Patients</th>
                  <th scope="col" className="table-numeric">Piluliers</th>
                  <th scope="col">Statut</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((group) => (
                  <tr key={group.key}>
                    {upcoming && (
                      <td className="table-date">
                        <time dateTime={group.dateLivraison}>
                          {formatPlanningDay(group.dateLivraison, { weekday: "short", year: "numeric" })}
                        </time>
                      </td>
                    )}
                    <td>
                      <div className="table-residence">
                        <span className="icon-tile">
                          <Icon name="building" size={18} />
                        </span>
                        <div>
                          <strong>{group.etablissementNom}</strong>
                          {!isPharmacien && (
                            <span className="planned-pharmacy">Pharmacie {group.codepharm}</span>
                          )}
                          <span className="planned-group-count">
                            {group.caisses.length} {group.caisses.length === 1 ? "caisse" : "caisses"}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <ul className="planned-caisse-list" aria-label="Types de caisses de cet établissement">
                        {groupCaisseTypes(group.caisses).map((type) => (
                         <li
  key={type.key}
  className="planned-caisse-type"
  style={{
    "--crate-type-color": type.color,
    "--crate-type-background": `${type.color}14`,
    padding: "4px 4px",
    fontSize: "12px",
    minHeight: "auto",
    lineHeight: "1.2",
  }}
>
                            <span className="planned-caisse-type-label">
                              <span className="planned-caisse-type-dot" aria-hidden="true" />
                              <strong>{type.count}</strong>{" "}
                              <span>{type.label}</span>
                            </span>
                            {!group.sharedPeriod && type.periods.map((period) => (
                              <span className="planned-period" key={JSON.stringify(period)}>
                                Du {formatPlanningDay(period.dateDebut, { month: "short" })} au{" "}
                                {formatPlanningDay(period.dateFin, { month: "short" })}
                              </span>
                            ))}
                          </li>
                        ))}
                      </ul>

                    </td>
                    <td className="table-numeric">{group.patients.toLocaleString("fr-FR")}</td>
                    <td className="table-numeric">{group.piluliers.toLocaleString("fr-FR")}</td>
                    <td>
                      <div className="planned-group-status">
                        <span className={`badge ${group.livree ? "badge-success" : upcoming ? "" : "badge-pending"}`}>
                          {group.livree && formatDeliveryTime(group.livreeLe) ? (
                            <><Icon name="clock" size={16} /><DeliveryTime value={group.livreeLe} /><span>·</span></>
                          ) : <span className="status-dot" />}
                          {group.livree
                            ? "Livrée"
                            : group.livreesCount
                              ? "En cours"
                              : upcoming ? "À venir" : "À livrer"}
                        </span>
                        {group.livree && !formatDeliveryTime(group.livreeLe) && (
                          <span className="planned-group-detail">Heure non renseignée</span>
                        )}
                        {!group.livree && group.livreesCount > 0 && (
                          <span className="planned-group-detail">
                            {group.livreesCount} / {group.caisses.length} caisses livrées
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-bottom">
            <span aria-live="polite">
              {offset + 1}–{Math.min(offset + pageSize, groups.length)} sur {groups.length} livraison(s)
              <span className="planned-total-caisses"> · {caisses.length} caisse(s)</span>
            </span>
            <div className="pagination">
              <button
                type="button" className="icon-button"
                aria-label={`Page précédente : ${title}`}
                disabled={page === 1} onClick={() => setRequestedPage(page - 1)}
              >
                <Icon name="chevron" size={16} style={{ transform: "rotate(180deg)" }} />
              </button>
              <span>{page} / {totalPages}</span>
              <button
                type="button" className="icon-button"
                aria-label={`Page suivante : ${title}`}
                disabled={page === totalPages} onClick={() => setRequestedPage(page + 1)}
              >
                <Icon name="chevron" size={16} />
              </button>
            </div>
          </div>
        </>
      ) : (
        <EmptyState title={emptyTitle} text={emptyText} icon={upcoming ? "calendar" : "checkCircle"} />
      )}
    </section>
  );
}
