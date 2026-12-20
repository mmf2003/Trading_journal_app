import type { UseFormRegisterReturn } from "react-hook-form";

interface TradeNumberFieldProps {
    name: string;
    label: string;
    placeholder?: string;
    error?: string;
    registration: UseFormRegisterReturn;
}

export function TradeNumberField({
    name,
    label,
    placeholder,
    error,
    registration,
}: TradeNumberFieldProps) {
    return (
        <div className="trade-form__field">
            <label htmlFor={name}>{label}</label>

            <input id={name} type="number" step="any" placeholder={placeholder} {...registration} />

            {error && <span className="trade-form__error">{error}</span>}
        </div>
    );
}
