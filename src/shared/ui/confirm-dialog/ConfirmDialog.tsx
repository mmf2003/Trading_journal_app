import { useEffect, useId, useRef } from "react";

import "./ConfirmDialog.css";

interface ConfirmDialogProps {
    title: string;
    description: string;
    confirmLabel: string;
    pendingLabel?: string;
    busy?: boolean;
    error?: string | null;
    onConfirm: () => void;
    onCancel: () => void;
}

export function ConfirmDialog({
    title,
    description,
    confirmLabel,
    pendingLabel = "Please wait...",
    busy = false,
    error,
    onConfirm,
    onCancel,
}: ConfirmDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);

    const cancelRef = useRef<HTMLButtonElement>(null);

    const titleId = useId();
    const descriptionId = useId();

    useEffect(() => {
        const dialog = dialogRef.current;

        if (!dialog) return;

        const previousFocus = document.activeElement;
        const previousOverflow = document.body.style.overflow;

        dialog.showModal();

        document.body.style.overflow = "hidden";

        cancelRef.current?.focus();

        return () => {
            if (dialog.open) dialog.close();

            document.body.style.overflow = previousOverflow;

            if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
                previousFocus.focus();
            }
        };
    }, []);

    return (
        <dialog
            ref={dialogRef}
            className="confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            aria-busy={busy}
            onCancel={(event) => {
                event.preventDefault();

                if (!busy) onCancel();
            }}
            onClick={(event) => {
                if (event.target === event.currentTarget && !busy) {
                    onCancel();
                }
            }}
        >
            <div className="confirm-dialog__content">
                <h2 id={titleId}>{title}</h2>

                <p id={descriptionId}>{description}</p>

                {error && (
                    <p className="confirm-dialog__error" role="alert">
                        {error}
                    </p>
                )}

                <div className="confirm-dialog__actions">
                    <button
                        ref={cancelRef}
                        className="confirm-dialog__button confirm-dialog__button--cancel"
                        type="button"
                        disabled={busy}
                        onClick={onCancel}
                    >
                        Cancel
                    </button>

                    <button
                        className="confirm-dialog__button confirm-dialog__button--danger"
                        type="button"
                        disabled={busy}
                        onClick={onConfirm}
                    >
                        {busy ? pendingLabel : confirmLabel}
                    </button>
                </div>
            </div>
        </dialog>
    );
}
