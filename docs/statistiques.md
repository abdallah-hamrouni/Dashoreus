# Statistiques des livraisons

La page Statistiques utilise uniquement la Liste des livraisons : même API, autorisations, normalisation et comptage. Elle ne demande plus le planning d'aujourd'hui ni les livraisons à venir.

## Périmètre

Le filtre Établissement s'applique à tous les indicateurs, résidences, graphiques et détails. L'année sélectionnée détermine les totaux des trois cartes : livraisons, caisses et piluliers. Dans la vue Années, les indicateurs portent sur tout l'historique. Une quatrième carte « Établissements associés » apparaît uniquement si plus de trois établissements sont associés. Elle compte tous les établissements affichés dans cette section, y compris ceux sans livraison, et reste indépendante du filtre établissement et de la période.

Les indicateurs patients sont masqués dans les cartes, mesures, infobulles, classements et tableau de détail de cette page. Les données restent disponibles et la page Liste des livraisons conserve sa colonne Patients.

La date de signature est la seule date utilisée pour le calendrier. Les dates absentes restent dans les totaux de Tout l'historique, sont exclues des totaux annuels et sont signalées ; aucune date de traitement n'est utilisée à leur place.

## Calendrier détaillé

- Jours : une semaine à la fois, du lundi au dimanche, avec sélection directe et boutons précédente/suivante. Les semaines aux frontières d'année ne contiennent que les jours de l'année sélectionnée.
- Semaines : semaines regroupées visuellement par mois, avec un menu 3 derniers mois / 6 derniers mois / 9 derniers mois / Dernière année. La période inclut le mois courant, part du premier jour du premier mois et s'arrête au jour courant pour l'année en cours, ou au 31 décembre pour une autre année sélectionnée. Elle peut traverser le changement d'année. Les semaines suivent ISO 8601 et sont découpées aux limites de chaque mois : les portions affichent leurs dates exactes et aucune livraison n'est comptée deux fois. Trois mois sont affichés par défaut. Les flèches à gauche et à droite des mois décalent la fenêtre d'un mois dans chaque sens en conservant sa durée, y compris au passage d'une année. Les mois décalés sont complets ; le mois courant s'arrête au jour courant. Changer la durée ou l'année rétablit la période de référence. Toute la période hebdomadaire tient dans la largeur du graphique, sans défilement horizontal. Chaque semaine reste représentée ; les graduations et étiquettes numériques s'adaptent à la place disponible pour éviter les chevauchements. Les mois restent identifiés par leurs en-têtes ou une légende complète sur les écrans étroits. Les dates et valeurs exactes de chaque semaine restent accessibles dans les infobulles et le tableau Valeurs exactes. Les autres vues conservent leur navigation.
- Mois : les douze mois de janvier à décembre.
- Années : chaque année complète entre la première année disponible et la plus récente, année courante comprise.

Toutes les périodes sans livraison sont à zéro. Un clic sur une barre annuelle ouvre les mois de cette année. Une barre mensuelle ouvre toujours la vue Semaines sur 3 mois : le mois précédent, le mois cliqué au centre et le mois suivant. Le menu repasse sur 3 derniers mois, indépendamment de la durée précédemment choisie. La sélection manuelle de 6, 9 ou 12 mois dans Semaines fonctionne séparément et ne change pas cette règle de navigation depuis Mois. Une barre hebdomadaire ouvre les jours de sa semaine. Les mêmes actions sont disponibles dans le tableau Valeurs exactes. Le contour natif noir du graphique est supprimé au clic ; le focus clavier conserve un repère bleu. Dans Semaines, un détail situé dans l'année précédente ouvre les jours de cette année. Les cartes en haut et les résidences conservent leur périmètre annuel ; la période glissante concerne uniquement le graphique hebdomadaire, dont les dates et totaux sont explicitement affichés.

Les barres affichent les valeurs exactes. Les infobulles indiquent les trois volumes. Le total du graphique correspond aux seules périodes affichées, alors que les cartes résument l'année entière (ou tout l'historique dans Années). La vue Semaines ajuste ses barres et libellés à la largeur disponible pour afficher toute la période sans défilement horizontal. Les autres vues conservent leur défilement sur petit écran.

Les résidences sont placées immédiatement au-dessus du graphique. Toutes les résidences associées sont affichées, y compris celles sans livraison sur la période ; aucune limite de six n'est appliquée. Les cartes occupent jusqu'à cinq colonnes sur grand écran, avec des dimensions identiques sur toutes les lignes et une hauteur compacte de 128 px au minimum, extensible pour garder les noms lisibles. Le nombre de colonnes diminue sur tablette et mobile. Le filtre établissement met en évidence la carte choisie sans masquer les autres. Le lien « Voir tous les établissements » rétablit les totaux et graphiques globaux sans changer l'année ni le détail du calendrier ; un second clic sur la carte retire aussi la sélection. La répartition des caisses par type et couleur est placée après le calendrier. Le tableau source conserve pagination et aperçu PDF.

## Actualisation et vérification

L'historique est relu toutes les trente secondes si la page est visible, au retour dans la fenêtre et avec Actualiser. Les requêtes précédentes sont annulées et les erreurs explicites peuvent être réessayées.

`node --test tests/statisticsCalendar.test.mjs tests/statisticsMetrics.test.mjs tests/caisseTypes.test.mjs tests/deliveryPlanning.test.mjs`

Vérifier la navigation de janvier à décembre, les semaines 52/53, les années bissextiles, les totaux identiques entre modes, les années vides, les filtres et l'aperçu PDF.
