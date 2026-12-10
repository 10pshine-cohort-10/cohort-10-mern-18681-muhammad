import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import type {
  AuthSuccessResponse,
  LoginPayload,
  MeResponse,
  RefreshResponse,
  RegisterPayload,
} from "../types/auth.types";

let accessTokenMemory: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;
let refreshPromise: Promise<string> | null = null;

export const setAccessToken = (token: string | null): void => {
  accessTokenMemory = token;
};

export const getAccessToken = (): string | null => accessTokenMemory;

export const registerUnauthorizedHandler = (handler: () => void): void => {
  onUnauthorizedCallback = handler;
};

export const api = axios.create({
  baseURL: "/api/v1",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const AUTH_BYPASS_PATHS = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
  "/auth/logout-all",
];

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessTokenMemory) {
    config.headers.Authorization = `Bearer ${accessTokenMemory}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const status = error.response?.status;
    const requestUrl = originalRequest?.url ?? "";

    const shouldSkipRefresh = AUTH_BYPASS_PATHS.some((path) =>
      requestUrl.includes(path),
    );

    if (
      status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      shouldSkipRefresh
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      if (!refreshPromise) {
        refreshPromise = axios
          .post<RefreshResponse>(
            "/api/v1/auth/refresh",
            {},
            { withCredentials: true },
          )
          .then((res) => {
            const nextToken = res.data.accessToken;
            setAccessToken(nextToken);
            return nextToken;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const freshToken = await refreshPromise;
      originalRequest.headers.Authorization = `Bearer ${freshToken}`;
      return api(originalRequest);
    } catch (refreshError) {
      setAccessToken(null);
      if (onUnauthorizedCallback) {
        onUnauthorizedCallback();
      }
      return Promise.reject(refreshError);
    }
  },
);

export const authService = {
  register: async (payload: RegisterPayload): Promise<AuthSuccessResponse> => {
    const { data } = await api.post<AuthSuccessResponse>(
      "/auth/register",
      payload,
    );
    setAccessToken(data.accessToken);
    return data;
  },

  login: async (payload: LoginPayload): Promise<AuthSuccessResponse> => {
    const { data } = await api.post<AuthSuccessResponse>(
      "/auth/login",
      payload,
    );
    setAccessToken(data.accessToken);
    return data;
  },

  refresh: async (shouldSetToken = true): Promise<RefreshResponse> => {
    const { data } = await axios.post<RefreshResponse>(
      "/api/v1/auth/refresh",
      {},
      { withCredentials: true },
    );
    if (shouldSetToken) {
      setAccessToken(data.accessToken);
    }
    return data;
  },

  getMe: async (): Promise<MeResponse> => {
    const { data } = await api.get<MeResponse>("/auth/me");
    return data;
  },

  logout: async (): Promise<void> => {
    try {
      await api.post("/auth/logout");
    } finally {
      setAccessToken(null);
    }
  },
  logoutAll: async (): Promise<void> => {
  try {
    await api.post("/auth/logout-all");
  } finally {
    setAccessToken(null);
  }
},
};
