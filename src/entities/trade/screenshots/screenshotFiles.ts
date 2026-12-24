export const MAX_SCREENSHOTS = 5;
export const MAX_FILE_BYTES = 12 * 1024 * 1024;
export const MAX_IMAGE_EDGE = 1920;
export const MAX_DATA_URL_LENGTH = 3 * 1024 * 1024;

export const SCREENSHOT_TYPES = ["image/png", "image/jpeg", "image/webp"];

export function validateScreenshotFile(file: File): void {
    if (!SCREENSHOT_TYPES.includes(file.type)) {
        throw new Error("Only PNG, JPG and WebP images are supported.");
    }
    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
        throw new Error("Each image must be between 1 byte and 12 MB.");
    }
}

export function isScreenshotData(value: string): boolean {
    return (
        value.length <= MAX_DATA_URL_LENGTH &&
        /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
    );
}

export async function prepareScreenshot(file: File): Promise<string> {
    validateScreenshotFile(file);

    let bitmap: ImageBitmap;
    try {
        bitmap = await createImageBitmap(file);
    } catch {
        throw new Error("Unable to decode this image.");
    }

    try {
        const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));

        const context = canvas.getContext("2d");
        if (!context) throw new Error("Image processing is unavailable.");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

        const data = canvas.toDataURL("image/webp", 0.9);
        if (!isScreenshotData(data)) {
            throw new Error("The processed image is too large or invalid.");
        }
        return data;
    } finally {
        bitmap.close();
    }
}
