import axios from "axios";

import { env } from "../config/env";

import { normalizeApiError } from "./apiError";

export const apiClient = axios.create({
    baseURL: env.apiUrl,

    timeout: env.apiTimeout,

    headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
    },
});

apiClient.interceptors.response.use(
    (response) => response,

    (error: unknown) => {
        return Promise.reject(normalizeApiError(error));
    },
);
