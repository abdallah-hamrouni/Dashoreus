import { useEffect, useRef, useState } from "react";
import AlertMessage from "../AlertMessage";
import {
  canChoosePdfSaveLocation,
  savePreviewPdf,
} from "../../utils/savePreviewPdf";
import Modal from "../ui/Modal";
import Icon from "../ui/Icon";

export default function PdfPreviewDialog({ preview, onClose }) {
  const url = preview?.url;
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(null);
  const savePending = useRef(false);
  const canChooseLocation = canChoosePdfSaveLocation();
  const feedback =
    saveFeedback && saveFeedback.url === url ? saveFeedback.result : null;

  async function handleDownload() {
    if (!preview || savePending.current) return;
    const currentPreview = preview;
    savePending.current = true;
    setSaving(true);
    setSaveFeedback(null);
    try {
      const result = await savePreviewPdf(currentPreview);
      if (result.status === "cancelled") return;
      setSaveFeedback({
        url: currentPreview.url,
        result: {
          type: "success",
          message:
            result.status === "saved"
              ? `PDF enregistré sous « ${result.fileName} ».`
              : "Téléchargement lancé.",
        },
      });
    } catch (error) {
      console.error("Erreur enregistrement PDF :", error);
      setSaveFeedback({
        url: currentPreview.url,
        result: {
          type: "error",
          message:
            error.name === "NotAllowedError"
              ? "L’accès au fichier a été refusé. Autorisez l’enregistrement ou choisissez un autre emplacement."
              : "Impossible d’enregistrer le PDF. Vérifiez l’emplacement choisi et réessayez.",
        },
      });
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  }

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  return (
    <Modal
      open={Boolean(preview)}
      onClose={onClose}
      title="Aperçu du bon de livraison"
      icon="file"
      className="pdf-document-dialog"
      returnFocusTo={preview?.returnFocusTo}
      footer={
        preview && (
          <>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-link"
            >
              <Icon name="file" size={15} />
              Ouvrir dans un onglet
            </a>
            <div className="pdf-document-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={onClose}
              >
                Fermer
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={handleDownload}
                disabled={saving}
                aria-busy={saving}
              >
                {saving ? (
                  <span className="spinner" aria-hidden="true" />
                ) : (
                  <Icon name="download" size={16} />
                )}
                {saving ? "Enregistrement…" : "Télécharger le PDF"}
              </button>
            </div>
          </>
        )
      }
    >
      {preview && (
        <>
          <p className="pdf-document-name" title={preview.fileName}>
            {preview.fileName}
          </p>
          <p className="pdf-save-location-hint">
            <Icon name="pin" size={13} />
            {canChooseLocation
              ? "Le dossier choisi sera proposé pour vos prochains PDF."
              : "L’emplacement dépend des paramètres de téléchargement de votre navigateur."}
          </p>
          <AlertMessage
            result={feedback}
            onDismiss={() => setSaveFeedback(null)}
          />
          <object
            data={url}
            type="application/pdf"
            aria-label="Aperçu du bon de livraison PDF"
            className="pdf-document-frame"
          >
            <div className="pdf-document-fallback">
              <Icon name="file" size={30} />
              <p>Ouvrez le document dans un onglet pour le consulter.</p>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="button button-secondary"
              >
                Ouvrir le document
              </a>
            </div>
          </object>
        </>
      )}
    </Modal>
  );
}
