import { memo } from "react";

import "./MetricCard.css";

export type MetricCardProps = {
    title: string;
    value: string;
    description: string;
    trend?: "positive" | "negative" | "neutral";
};

export const MetricCard = memo(function MetricCard({
    title,
    value,
    description,
    trend = "neutral",
}: MetricCardProps) {
    return (
        <article className={`metric-card metric-card--${trend}`} aria-label={title}>
            <h3 className="metric-card__title">{title}</h3>
            <strong className="metric-card__value">{value}</strong>
            <p className="metric-card__description">{description}</p>
        </article>
    );
});
