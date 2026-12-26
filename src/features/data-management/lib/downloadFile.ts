export function downloadFile(text: string, filename: string, mimeType: string): void {
    const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    try {
        link.click();
    } finally {
        link.remove();
        // Allow the browser to begin reading the Blob before releasing it.
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}
