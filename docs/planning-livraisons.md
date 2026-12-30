# Planning de la vue d’ensemble

L’accueil affiche toutes les caisses prévues aujourd’hui, avec les statuts À livrer et Livrée. La section « Les prochains jours » conserve la plage de demain à J+4 inclus. Les graphiques et indicateurs historiques restent accessibles dans Statistiques ; les documents PDF restent dans Livraisons.

- Source : `caisse_piluliers.date_livraison` (nom réel de la colonne dans PostgreSQL).
- Une ligne correspond à une caisse, une résidence, une pharmacie, une date de livraison et une période de traitement. Les patients et piluliers sont agrégés depuis les lignes de cette caisse.
- Les caisses présentes dans un historique `SIGNE` ou `ENREGISTRE`, pour la même pharmacie, résidence, caisse et période, sont marquées Livrée et restent visibles aujourd’hui. Le compteur affiche uniquement celles restant à livrer ; une ligne indique le nombre déjà livré. Les caisses futures déjà livrées ne sont pas proposées à préparer. Les listes de plusieurs numéros de caisse dans l’historique sont prises en compte.
- Les jours sont calculés dans le fuseau Europe/Paris. Aujourd’hui ne compte pas dans les quatre jours à venir ; les week-ends sont inclus.
- Le planning se recharge toutes les 30 secondes lorsque l’onglet est visible, au retour sur la fenêtre et avec Actualiser. Les tableaux restent affichés pendant cette actualisation. La date bascule automatiquement à minuit (vérification toutes les 30 secondes).
- L’onglet Livraisons relit l’historique à son ouverture. Le circuit de validation existant enregistre les livraisons dans `historique_livraison` ; aucune nouvelle écriture ni doublon n’est créé par le dashboard.
- Les erreurs de chargement affichent Réessayer, sans annoncer à tort une absence de livraisons.

## Backend

Backend modifié : `C:\Users\RD\Desktop\oreus_backend`.

Nouvelle route authentifiée : `GET /api/planning/dashboard?date=AAAA-MM-JJ`.

La route lit le périmètre dans le token : code pharmacie pour PHARMACIEN, code résidence pour RESIDENCE. Un compte résidence ne reçoit pas les autres résidences. La réponse contient `dateDebut`, `dateFin` et `caisses`, avec un booléen `livree` calculé depuis l’historique pour chaque caisse.

Après modification, redémarrer le backend : arrêter `npm start` avec Ctrl+C dans son terminal puis relancer `npm start`. Aucun changement de schéma ni ajout de données en base n’est nécessaire.

## Vérification

Frontend : `node --test tests/deliveryPlanning.test.mjs`, ESLint des fichiers modifiés et `npm run build`.

Backend : `node --test tests/dashboardPlanning.test.cjs` depuis son dossier.

Vérifier dans le navigateur une caisse prévue aujourd’hui, une caisse à J+4, une caisse à J+5 (absente), puis une caisse déjà enregistrée aujourd’hui (toujours visible avec le badge Livrée et déduite du compteur restant). Après livraison d’un établissement, vérifier que les autres restent À livrer et que l’onglet Livraisons recharge l’enregistrement. Tester également un compte résidence et un filtre par établissement.

## Regroupement et confort de lecture

- Le bloc Aujourd’hui conserve le nombre total de résidences prévues. Le nombre livré augmente seulement lorsque toutes les caisses de la résidence sont enregistrées ; une livraison partielle reste à livrer.
- Une ligne de tableau regroupe les caisses du même établissement, à la même date et pour la même pharmacie. Les visites à des dates différentes restent distinctes. La pagination ne sépare pas les caisses d’un groupe.
- Chaque caisse livrée affiche son heure. Un établissement entièrement livré affiche l’heure de sa dernière caisse. Une livraison partielle porte la mention En cours et indique le nombre de caisses déjà livrées.
- Les horaires viennent de `historique_livraison.date_action`. Cette colonne PostgreSQL est un timestamp sans fuseau, enregistré en Europe/Paris sur ce serveur. L’API le convertit en instant UTC ; le navigateur affiche l’heure française. Une heure manquante n’est pas inventée.
- Le nombre de patients d’une ligne regroupée est dédupliqué côté serveur par pharmacie, résidence et date. Les piluliers sont additionnés.
- Les textes principaux du dashboard et des tableaux passent à environ 16 px, les textes secondaires à 14 px et les titres de section à 20 px, avec plus d’espace entre les lignes.

## Cartes globales et filtre des tableaux

Les cartes Aujourd’hui et Les prochains jours affichent les totaux de tous les établissements, indépendamment du filtre sélectionné. La barre des établissements est placée entre les cartes et les deux tableaux ; elle filtre uniquement les tableaux.

Les cartes présentent des compteurs de résidences, de caisses et de piluliers. Aujourd’hui affiche une barre d’avancement des caisses livrées ; Les prochains jours indique la date de la prochaine livraison. Les libellés de l’accueil évitent le mot « prévues ».

## Tableau de toutes les livraisons à venir

Le tableau Livraisons à venir utilise une lecture indépendante : `GET /api/planning/dashboard?date=AAAA-MM-JJ&range=upcoming`. Elle inclut toutes les dates strictement postérieures au jour de référence, sans borne supérieure. Les caisses déjà livrées sont exclues et les droits du compte restent appliqués. La réponse indique `dateFin: null`.

La pagination, le regroupement par établissement et date, et le filtre des établissements sont conservés. Une erreur de cette lecture se gère dans ce tableau avec son propre bouton Réessayer. Les cartes et le tableau du jour conservent leur lecture habituelle ; la carte Les prochains jours garde sa période actuelle.

## Types et couleurs dans les deux tableaux

La colonne Types de caisses affiche le nombre par catégorie, par exemple 2 grandes et 1 frigo, avec une bordure de la couleur configurée dans `type_caisse.couleurs`. L’association utilise la pharmacie et le code caisse normalisé. Une seule définition est retenue par caisse pour préserver les totaux de patients et de piluliers.

Les nombres de caisse restent calculés depuis les caisses agrégées, sans compter plusieurs fois leurs lignes patient. Les numéros ne sont plus affichés dans ces deux tableaux. Une catégorie non renseignée apparaît comme sans type avec une bordure neutre. Les couleurs de catégorie restent visibles quel que soit le statut de livraison.

## Pastilles compactes dans l’historique

La liste de l’onglet Livraisons réutilise les quantités par type et les couleurs déjà fournies dans `historique.caisses` (`type_caisse` et `couleur_caisse`). Ces détails sont conservés dans le mapping du dashboard. La colonne Caisses affiche des pastilles compactes sur plusieurs lignes, avec un texte de 14 px et une largeur maîtrisée. Les filtres, la pagination et l’accès aux PDF gardent leurs identifiants de livraison.
