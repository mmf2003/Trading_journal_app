export type InstrumentCategory = "forex" | "metals" | "crypto" | "indices" | "commodities";

export interface TradingInstrument {
    symbol: string;
    name: string;
    category: InstrumentCategory;
    contractSize: number;
    priceDecimals: number;
    quoteCurrency: string;
}

export const TRADING_INSTRUMENTS: TradingInstrument[] = [
    {
        symbol: "XAUUSD",
        name: "Gold",
        category: "metals",
        contractSize: 100,
        priceDecimals: 2,
        quoteCurrency: "USD",
    },
    {
        symbol: "XAGUSD",
        name: "Silver",
        category: "metals",
        contractSize: 5000,
        priceDecimals: 3,
        quoteCurrency: "USD",
    },
    {
        symbol: "EURUSD",
        name: "Euro / US Dollar",
        category: "forex",
        contractSize: 100000,
        priceDecimals: 5,
        quoteCurrency: "USD",
    },
    {
        symbol: "GBPUSD",
        name: "British Pound / US Dollar",
        category: "forex",
        contractSize: 100000,
        priceDecimals: 5,
        quoteCurrency: "USD",
    },
    {
        symbol: "USDJPY",
        name: "US Dollar / Japanese Yen",
        category: "forex",
        contractSize: 100000,
        priceDecimals: 3,
        quoteCurrency: "JPY",
    },
    {
        symbol: "BTCUSD",
        name: "Bitcoin",
        category: "crypto",
        contractSize: 1,
        priceDecimals: 2,
        quoteCurrency: "USD",
    },
    {
        symbol: "ETHUSD",
        name: "Ethereum",
        category: "crypto",
        contractSize: 1,
        priceDecimals: 2,
        quoteCurrency: "USD",
    },
    {
        symbol: "GER40",
        name: "Germany 40",
        category: "indices",
        contractSize: 1,
        priceDecimals: 2,
        quoteCurrency: "EUR",
    },
    {
        symbol: "NAS100",
        name: "Nasdaq 100",
        category: "indices",
        contractSize: 1,
        priceDecimals: 2,
        quoteCurrency: "USD",
    },
    {
        symbol: "US30",
        name: "Dow Jones 30",
        category: "indices",
        contractSize: 1,
        priceDecimals: 2,
        quoteCurrency: "USD",
    },
    {
        symbol: "US500",
        name: "S&P 500",
        category: "indices",
        contractSize: 1,
        priceDecimals: 2,
        quoteCurrency: "USD",
    },
    {
        symbol: "USOIL",
        name: "WTI Crude Oil",
        category: "commodities",
        contractSize: 1000,
        priceDecimals: 2,
        quoteCurrency: "USD",
    },
];

export function getInstrument(symbol: string): TradingInstrument | undefined {
    return TRADING_INSTRUMENTS.find(
        (instrument) => instrument.symbol === symbol.trim().toUpperCase(),
    );
}
