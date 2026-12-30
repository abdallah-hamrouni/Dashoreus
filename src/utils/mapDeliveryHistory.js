export function mapDeliveryHistory(data) {
  return (Array.isArray(data) ? data : []).map((item) => {
    const patients = Array.isArray(item.patients) ? item.patients : [];

    const totalPiluliersFromPatients = patients.reduce((sum, patient) => {
      return sum + Number(patient.nbpilulier || 0);
    }, 0);

    return {
      id: item.id,
      etablissementId: String(item.code_resid || ""),
      etablissementNom: item.nom_residence || "Établissement",
      numcaisse: item.numcaisse || "-",
      caisses: Array.isArray(item.caisses) ? item.caisses : [],
      statut:
        ["SIGNE", "ENREGISTRE"].includes(item.statut) ? "Livrée" : item.statut || "En attente",
      dateAction: item.date_action,
      dateDebut: item.date_debut_livraison,
      dateFin: item.date_fin_livraison,
      nomSignataire: item.nom_signataire || "-",
      commentaireGlobal: item.commentaire_global || "",
      patients: Number(item.nombre_patients || patients.length || 0),
      piluliers: Number(
        item.nombre_piluliers || totalPiluliersFromPatients || 0,
      ),
      totalCaisses: Number(item.total_caisses || 0),
      caissesScannees: Number(item.caisses_scannes || 0),
      caissesLivreesGlobales: Number(item.caisses_livrees_globales || 0),
      caissesRestantesGlobales: Number(item.caisses_restantes_globales || 0),
      patientsList: patients,
    };
  });
}
