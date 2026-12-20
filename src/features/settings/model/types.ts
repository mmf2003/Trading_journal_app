export type Currency = "USD" | "EUR" | "GBP" | "USDT";

export type DateFormat = "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD";

export interface SettingsState {
    currency: Currency;
    dateFormat: DateFormat;
    initialBalance: number;
    notificationsEnabled: boolean;
    compactMode: boolean;
}
