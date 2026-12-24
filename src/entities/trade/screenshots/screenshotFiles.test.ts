// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import {
    isScreenshotData,
    MAX_FILE_BYTES,
    prepareScreenshot,
    validateScreenshotFile,
} from "./screenshotFiles";

const data = "data:image/webp;base64,YWJj";
const file = () => new File(["image"], "chart.png", { type: "image/png" });

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("Screenshot preparation", () => {
    it.each(["image/png", "image/jpeg", "image/webp"])("accepts %s", (type) => {
        expect(() => validateScreenshotFile(new File(["image"], "chart", { type }))).not.toThrow();
    });

    it("rejects other file formats", () => {
        expect(() =>
            validateScreenshotFile(new File(["text"], "a.svg", { type: "image/svg+xml" })),
        ).toThrow("Only PNG");
    });

    it("rejects empty files", () => {
        expect(() =>
            validateScreenshotFile(new File([], "empty.png", { type: "image/png" })),
        ).toThrow("12 MB");
    });

    it("rejects oversized files", () => {
        const bigFile = file();
        Object.defineProperty(bigFile, "size", { value: MAX_FILE_BYTES + 1 });
        expect(() => validateScreenshotFile(bigFile)).toThrow("12 MB");
    });

    it("accepts only supported raster data URLs", () => {
        expect(isScreenshotData(data)).toBe(true);
        expect(isScreenshotData("data:image/svg+xml;base64,YWJj")).toBe(false);
        expect(isScreenshotData("javascript:alert(1)")).toBe(false);
        expect(isScreenshotData("data:image/png;base64,invalid!data")).toBe(false);
    });

    it("rescales large images and releases decoded memory", async () => {
        const bitmap = { width: 3840, height: 2160, close: vi.fn() };
        const drawImage = vi.fn();
        vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(bitmap));
        vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
            drawImage,
        } as unknown as CanvasRenderingContext2D);
        vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(data);

        expect(await prepareScreenshot(file())).toBe(data);
        expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1920, 1080);
        expect(bitmap.close).toHaveBeenCalledOnce();
    });

    it("rejects images that cannot be decoded", async () => {
        vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("bad image")));
        await expect(prepareScreenshot(file())).rejects.toThrow("Unable to decode");
    });

    it("releases the bitmap if canvas processing fails", async () => {
        const bitmap = { width: 600, height: 400, close: vi.fn() };
        vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(bitmap));
        vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
        await expect(prepareScreenshot(file())).rejects.toThrow("Image processing is unavailable");
        expect(bitmap.close).toHaveBeenCalledOnce();
    });
});
