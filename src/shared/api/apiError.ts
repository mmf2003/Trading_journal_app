import axios from "axios";

export class ApiError extends Error {
    readonly status: number;

    readonly code: string;

    constructor(message: string, status = 500, code = "UNKNOWN_ERROR") {
        super(message);

        this.name = "ApiError";
        this.status = status;
        this.code = code;
    }
}

interface ApiErrorResponse {
    message?: string;
    code?: string;
}

export function normalizeApiError(error: unknown): ApiError {
    if (error instanceof ApiError) {
        return error;
    }

    if (axios.isAxiosError<ApiErrorResponse>(error)) {
        if (error.code === "ECONNABORTED") {
            return new ApiError("Request timeout. Please try again.", 408, "REQUEST_TIMEOUT");
        }

        if (!error.response) {
            return new ApiError("Unable to connect to the server.", 0, "NETWORK_ERROR");
        }

        return new ApiError(
            error.response.data?.message || error.message || "Request failed.",

            error.response.status,

            error.response.data?.code || "API_ERROR",
        );
    }

    if (error instanceof Error) {
        return new ApiError(error.message);
    }

    return new ApiError("An unexpected error occurred.");
}

export function getApiErrorMessage(error: unknown): string {
    return normalizeApiError(error).message;
}
