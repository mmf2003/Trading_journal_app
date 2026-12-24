import { useEffect, useId, useRef, useState } from "react";
import { ImagePlus, Trash2, X, ZoomIn } from "lucide-react";

import { isScreenshotData, MAX_SCREENSHOTS, prepareScreenshot } from "../screenshotFiles";
import { isScreenshotReference, screenshotStore } from "../screenshotStore";

import "./TradeScreenshots.css";

function imageSource(value: string): string | null {
    if (isScreenshotData(value)) return value;
    if (isScreenshotReference(value)) return null;
    try {
        const url = new URL(value, window.location.href);
        return ["http:", "https:"].includes(url.protocol) ? url.href : null;
    } catch {
        return null;
    }
}

function ScreenshotImage({ reference, alt }: { reference: string; alt: string }) {
    const local = isScreenshotReference(reference);
    const [loaded, setLoaded] = useState<{ reference: string; source: string | null } | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (!local) return;
        let active = true;
        void screenshotStore.read(reference).then(
            (source) => {
                if (active) setLoaded({ reference, source });
            },
            () => {
                if (active) setLoaded({ reference, source: null });
            },
        );
        return () => {
            active = false;
        };
    }, [reference, local]);

    if (local && loaded?.reference !== reference) {
        return <span className="screenshots__placeholder">Loading image...</span>;
    }

    const source = local ? loaded?.source : imageSource(reference);
    if (!source || failed) {
        return <span className="screenshots__placeholder">Image unavailable</span>;
    }

    return <img src={source} alt={alt} onError={() => setFailed(true)} />;
}

function ScreenshotViewer({
    reference,
    index,
    onClose,
}: {
    reference: string;
    index: number;
    onClose: () => void;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    const close = useRef<HTMLButtonElement>(null);
    const title = useId();

    useEffect(() => {
        const element = dialog.current;
        if (!element) return;
        const previousFocus = document.activeElement;
        const overflow = document.body.style.overflow;
        element.showModal();
        document.body.style.overflow = "hidden";
        close.current?.focus();
        return () => {
            if (element.open) element.close();
            document.body.style.overflow = overflow;
            if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
                previousFocus.focus();
            }
        };
    }, []);

    return (
        <dialog
            ref={dialog}
            className="screenshots__viewer"
            aria-labelledby={title}
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div className="screenshots__viewer-content">
                <header>
                    <h3 id={title}>Screenshot {index + 1}</h3>
                    <button ref={close} type="button" aria-label="Close image" onClick={onClose}>
                        <X size={22} aria-hidden="true" />
                    </button>
                </header>
                <ScreenshotImage
                    key={reference}
                    reference={reference}
                    alt={`Screenshot ${index + 1}`}
                />
            </div>
        </dialog>
    );
}

type Props = {
    screenshots: string[];
    onChange?: (values: string[]) => void;
    onBusyChange?: (busy: boolean) => void;
    disabled?: boolean;
    className?: string;
};

export function TradeScreenshots({
    screenshots,
    onChange,
    onBusyChange,
    disabled = false,
    className = "",
}: Props) {
    const input = useRef<HTMLInputElement>(null);
    const lock = useRef(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [viewerIndex, setViewerIndex] = useState<number | null>(null);
    const heading = useId();
    const unavailable = disabled || busy || screenshots.length >= MAX_SCREENSHOTS;

    async function addFiles(files: File[]) {
        if (!onChange || disabled || lock.current || files.length === 0) return;
        setError("");
        if (files.length > MAX_SCREENSHOTS - screenshots.length) {
            setError(`You can add up to ${MAX_SCREENSHOTS} screenshots per trade.`);
            return;
        }

        lock.current = true;
        setBusy(true);
        onBusyChange?.(true);
        try {
            const prepared: string[] = [];
            for (const file of files) prepared.push(await prepareScreenshot(file));
            onChange([...screenshots, ...prepared]);
        } catch (error) {
            setError(error instanceof Error ? error.message : "Unable to process image.");
        } finally {
            lock.current = false;
            setBusy(false);
            onBusyChange?.(false);
        }
    }

    const selected = viewerIndex === null ? undefined : screenshots[viewerIndex];

    return (
        <section
            className={`screenshots ${className}`}
            aria-labelledby={heading}
            onDragOver={onChange ? (event) => event.preventDefault() : undefined}
            onDrop={
                onChange
                    ? (event) => {
                          event.preventDefault();
                          void addFiles(Array.from(event.dataTransfer.files));
                      }
                    : undefined
            }
        >
            <div className="screenshots__heading">
                <h3 id={heading}>Trade screenshots</h3>
                <span>
                    {screenshots.length} / {MAX_SCREENSHOTS} images
                </span>
            </div>

            {screenshots.length > 0 ? (
                <div className="screenshots__grid">
                    {screenshots.map((reference, index) => (
                        <div
                            className="screenshots__tile"
                            key={`${index}:${reference.slice(0, 60)}`}
                        >
                            <button
                                className="screenshots__preview"
                                type="button"
                                disabled={disabled || busy}
                                aria-label={`View screenshot ${index + 1}`}
                                onClick={() => setViewerIndex(index)}
                            >
                                <ScreenshotImage
                                    key={reference}
                                    reference={reference}
                                    alt={`Screenshot ${index + 1}`}
                                />
                                <ZoomIn
                                    className="screenshots__zoom"
                                    size={18}
                                    aria-hidden="true"
                                />
                            </button>
                            <div className="screenshots__caption">
                                <span>Screenshot {index + 1}</span>
                                {onChange && (
                                    <button
                                        type="button"
                                        className="screenshots__remove"
                                        disabled={disabled || busy}
                                        aria-label={`Remove screenshot ${index + 1}`}
                                        onClick={() => {
                                            setError("");
                                            onChange(
                                                screenshots.filter(
                                                    (_, position) => position !== index,
                                                ),
                                            );
                                        }}
                                    >
                                        <Trash2 size={16} aria-hidden="true" />
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            ) : !onChange ? (
                <p>No screenshots added.</p>
            ) : null}

            {onChange && (
                <>
                    <input
                        ref={input}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        hidden
                        aria-label="Upload trade screenshots"
                        disabled={unavailable}
                        onChange={(event) => {
                            const files = Array.from(event.currentTarget.files ?? []);
                            event.currentTarget.value = "";
                            void addFiles(files);
                        }}
                    />
                    <button
                        type="button"
                        className="screenshots__drop"
                        disabled={unavailable}
                        aria-label="Add screenshots"
                        onClick={() => input.current?.click()}
                        onPaste={(event) => {
                            const files = Array.from(event.clipboardData.files);
                            if (files.length === 0) {
                                for (const item of Array.from(event.clipboardData.items ?? [])) {
                                    if (item.kind === "file") {
                                        const file = item.getAsFile();
                                        if (file) files.push(file);
                                    }
                                }
                            }
                            if (files.length > 0) {
                                event.preventDefault();
                                void addFiles(files);
                            }
                        }}
                    >
                        <ImagePlus size={27} aria-hidden="true" />
                        <strong>
                            {busy
                                ? "Processing images..."
                                : screenshots.length >= MAX_SCREENSHOTS
                                  ? "Screenshot limit reached"
                                  : "Choose images or drag them here"}
                        </strong>
                        <span>
                            Focus here and press Ctrl+V to paste · PNG, JPG, WebP · up to 12 MB each
                        </span>
                    </button>
                    {error && (
                        <p className="screenshots__error" role="alert">
                            {error}
                        </p>
                    )}
                </>
            )}

            {selected && viewerIndex !== null && (
                <ScreenshotViewer
                    reference={selected}
                    index={viewerIndex}
                    onClose={() => setViewerIndex(null)}
                />
            )}
        </section>
    );
}
