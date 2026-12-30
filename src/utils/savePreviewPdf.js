const PDF_SAVE_PICKER_ID = "oreus-delivery-pdf";

export function canChoosePdfSaveLocation() {
  return (
    window.isSecureContext && typeof window.showSaveFilePicker === "function"
  );
}

export async function savePreviewPdf({ blob, url, fileName }) {
  if (!canChoosePdfSaveLocation()) {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    try {
      link.click();
    } finally {
      link.remove();
    }
    return { status: "download-started", fileName };
  }

  let fileHandle;
  try {
    // Keep this call before any asynchronous work to preserve user activation.
    // A stable ID lets the browser remember the last selected folder.
    fileHandle = await window.showSaveFilePicker({
      id: PDF_SAVE_PICKER_ID,
      suggestedName: fileName,
      types: [
        {
          description: "Document PDF",
          accept: { "application/pdf": [".pdf"] },
        },
      ],
      excludeAcceptAllOption: true,
    });
  } catch (error) {
    if (error.name === "AbortError") return { status: "cancelled" };
    throw error;
  }
  const writable = await fileHandle.createWritable();

  try {
    await writable.write(blob);
    await writable.close();
  } catch (error) {
    try {
      await writable.abort();
    } catch {
      // Preserve the original write error if the stream has already closed.
    }
    throw error;
  }

  return { status: "saved", fileName: fileHandle.name };
}
