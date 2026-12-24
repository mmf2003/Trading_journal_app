// @vitest-environment jsdom

import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as files from "../screenshotFiles";
import { screenshotStore } from "../screenshotStore";
import { TradeScreenshots } from "./TradeScreenshots";

const image = "data:image/webp;base64,YWJj";
const file = new File(["chart"], "chart.png", { type: "image/png" });

function Editor({ initial = [] }: { initial?: string[] }) {
    const [screenshots, setScreenshots] = useState(initial);
    return <TradeScreenshots screenshots={screenshots} onChange={setScreenshots} />;
}

function upload(...items: File[]) {
    fireEvent.change(screen.getByLabelText("Upload trade screenshots"), {
        target: { files: items },
    });
}

beforeEach(() => {
    vi.spyOn(files, "prepareScreenshot").mockResolvedValue(image);
    vi.spyOn(screenshotStore, "read").mockResolvedValue(image);
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("Trade screenshot gallery", () => {
    it("adds multiple images through the file input", async () => {
        render(<Editor />);
        upload(file, file);
        expect(await screen.findByText("2 / 5 images")).toBeTruthy();
        expect(screen.getAllByRole("img")).toHaveLength(2);
    });

    it("accepts dropped files", async () => {
        render(<Editor />);
        fireEvent.drop(screen.getByRole("button", { name: "Add screenshots" }), {
            dataTransfer: { files: [file] },
        });
        expect(await screen.findByText("1 / 5 images")).toBeTruthy();
    });

    it("accepts pasted images", async () => {
        render(<Editor />);
        fireEvent.paste(screen.getByRole("button", { name: "Add screenshots" }), {
            clipboardData: { files: [file] },
        });
        expect(await screen.findByText("1 / 5 images")).toBeTruthy();
    });

    it("removes only the chosen image", () => {
        render(<Editor initial={[image, "data:image/png;base64,ZGVm"]} />);
        fireEvent.click(screen.getByRole("button", { name: "Remove screenshot 1" }));
        expect(screen.getByText("1 / 5 images")).toBeTruthy();
        expect(screen.getByRole("img").getAttribute("src")).toBe("data:image/png;base64,ZGVm");
    });

    it("shows an error if the selected batch exceeds the limit", async () => {
        render(<Editor initial={[image, image, image, image]} />);
        upload(file, file);
        expect(await screen.findByRole("alert")).toHaveProperty(
            "textContent",
            "You can add up to 5 screenshots per trade.",
        );
        expect(files.prepareScreenshot).not.toHaveBeenCalled();
    });

    it("disables adding when five images are present", () => {
        render(<Editor initial={Array(5).fill(image)} />);
        expect(
            screen.getByRole<HTMLButtonElement>("button", { name: "Add screenshots" }).disabled,
        ).toBe(true);
    });

    it("keeps the current selection when processing fails", async () => {
        vi.mocked(files.prepareScreenshot).mockRejectedValueOnce(new Error("Invalid image"));
        render(<Editor initial={[image]} />);
        upload(file);
        expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Invalid image");
        expect(screen.getByText("1 / 5 images")).toBeTruthy();
    });

    it("loads persisted references and displays them in read-only mode", async () => {
        render(<TradeScreenshots screenshots={["idb:chart"]} />);
        expect((await screen.findByRole("img")).getAttribute("src")).toBe(image);
        expect(screen.queryByRole("button", { name: "Remove screenshot 1" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Add screenshots" })).toBeNull();
    });

    it("handles a missing image without crashing the page", async () => {
        vi.mocked(screenshotStore.read).mockResolvedValueOnce(null);
        render(<TradeScreenshots screenshots={["idb:missing"]} />);
        expect(await screen.findByText("Image unavailable")).toBeTruthy();
    });

    it("shows an empty gallery", () => {
        render(<TradeScreenshots screenshots={[]} />);
        expect(screen.getByText("No screenshots added.")).toBeTruthy();
    });

    it("opens an enlarged image and closes on Escape", async () => {
        const prototype = HTMLDialogElement.prototype;
        const methods: string[] = [];
        if (!prototype.showModal) {
            Object.defineProperty(prototype, "showModal", {
                configurable: true,
                value(this: HTMLDialogElement) {
                    this.setAttribute("open", "");
                },
            });
            methods.push("showModal");
        }
        if (!prototype.close) {
            Object.defineProperty(prototype, "close", {
                configurable: true,
                value(this: HTMLDialogElement) {
                    this.removeAttribute("open");
                },
            });
            methods.push("close");
        }
        try {
            render(<TradeScreenshots screenshots={[image]} />);
            const trigger = screen.getByRole("button", { name: "View screenshot 1" });
            trigger.focus();
            fireEvent.click(trigger);
            const dialog = screen.getByRole("dialog", { name: "Screenshot 1" });
            expect(screen.getByRole("button", { name: "Close image" })).toHaveProperty(
                "tagName",
                "BUTTON",
            );
            fireEvent(dialog, new Event("cancel", { cancelable: true }));
            await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
            expect(document.activeElement).toBe(trigger);
        } finally {
            cleanup();
            methods.forEach((method) => Reflect.deleteProperty(prototype, method));
        }
    });
});
