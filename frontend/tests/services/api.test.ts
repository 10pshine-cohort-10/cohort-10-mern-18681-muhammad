import axios, {
  AxiosError,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import {
  api,
  authService,
  bumpAuthGeneration,
  getAccessToken,
  getAuthGeneration,
  registerUnauthorizedHandler,
  setAccessToken,
} from "../../src/services/api";
import type {
  AuthSuccessResponse,
  MeResponse,
  RefreshResponse,
  User,
} from "../../src/types/auth.types";

const createAxiosResponse = <T>(
  data: T,
  config: InternalAxiosRequestConfig,
  status = 200,
): AxiosResponse<T> => ({
  data,
  status,
  statusText: status === 201 ? "Created" : "OK",
  headers: {},
  config,
});

const createAxiosHttpError = (
  status: number,
  message: string,
  config: InternalAxiosRequestConfig,
): AxiosError =>
  new AxiosError(message, "ERR_BAD_RESPONSE", config, undefined, {
    data: { success: false, statusCode: status, message },
    status,
    statusText: message,
    headers: {},
    config,
  });

const mockUser: User = {
  _id: "user-1",
  name: "Muhammad Usman",
  email: "usman@example.com",
};

describe("api service & auth interceptors", () => {
  const defaultAdapter = api.defaults.adapter;

  beforeEach(() => {
    bumpAuthGeneration();
    setAccessToken(null);
    registerUnauthorizedHandler(() => {});
  });

  afterEach(() => {
    api.defaults.adapter = defaultAdapter;
    jest.restoreAllMocks();
  });

  it("attaches Bearer token from memory on outgoing requests", async () => {
    setAccessToken("memory-jwt-123");
    let capturedAuthHeader: string | undefined;

    const adapterMock: jest.MockedFunction<AxiosAdapter> = jest.fn(
      async (config: InternalAxiosRequestConfig) => {
        capturedAuthHeader = String(config.headers.Authorization ?? "");
        return createAxiosResponse({ ok: true }, config);
      },
    );
    api.defaults.adapter = adapterMock;

    await api.get("/notes");

    expect(adapterMock).toHaveBeenCalledTimes(1);
    expect(capturedAuthHeader).toBe("Bearer memory-jwt-123");
  });

  it("shares a single refresh request across concurrent 401 failures", async () => {
    setAccessToken("expired-jwt");
    let refreshResolver: (value: { data: RefreshResponse }) => void = () => {};
    let notifyRefreshStarted: () => void = () => {};
    const refreshStarted = new Promise<void>((resolve) => {
      notifyRefreshStarted = resolve;
    });
    const pendingRefresh = new Promise<{ data: RefreshResponse }>((resolve) => {
      refreshResolver = resolve;
    });

    const refreshSpy = jest.spyOn(axios, "post").mockImplementation(() => {
      notifyRefreshStarted();
      return pendingRefresh;
    });

    let rejectCount = 0;
    let notifyBothRejected: () => void = () => {};
    const bothRejected = new Promise<void>((resolve) => {
      notifyBothRejected = resolve;
    });

    const adapterMock: jest.MockedFunction<AxiosAdapter> = jest.fn(
      async (config: InternalAxiosRequestConfig) => {
        if (config.headers.Authorization !== "Bearer fresh-jwt") {
          rejectCount += 1;
          if (rejectCount === 2) {
            notifyBothRejected();
          }
          throw createAxiosHttpError(401, "Access Token expired", config);
        }
        return createAxiosResponse({ ok: true, url: config.url }, config);
      },
    );
    api.defaults.adapter = adapterMock;

    const calls = Promise.all([api.get("/notes"), api.get("/auth/me")]);

    await refreshStarted;
    await bothRejected;
    refreshResolver({
      data: {
        success: true,
        message: "Access Token generated successfully",
        accessToken: "fresh-jwt",
      },
    });

    const responses = await calls;
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(refreshSpy).toHaveBeenCalledWith(
      "/api/v1/auth/refresh",
      {},
      { withCredentials: true },
    );
    expect(getAccessToken()).toBe("fresh-jwt");
    expect(responses).toHaveLength(2);
  });

  it("skips refresh when 401 comes from auth bypass routes like login", async () => {
    const refreshSpy = jest.spyOn(axios, "post");
    const adapterMock: jest.MockedFunction<AxiosAdapter> = jest.fn(
      async (config: InternalAxiosRequestConfig) => {
        throw createAxiosHttpError(401, "Invalid credentials", config);
      },
    );
    api.defaults.adapter = adapterMock;

    await expect(
      api.post("/auth/login", { email: "u@test.com", password: "wrong" }),
    ).rejects.toThrow("Invalid credentials");
    expect(refreshSpy).not.toHaveBeenCalled();
  });

  it("ignores stale refresh tokens when auth generation changes mid-flight", async () => {
    setAccessToken("old-session-jwt");
    let refreshResolver: (value: { data: RefreshResponse }) => void = () => {};
    let notifyRefreshStarted: () => void = () => {};
    const refreshStarted = new Promise<void>((resolve) => {
      notifyRefreshStarted = resolve;
    });
    const pendingRefresh = new Promise<{ data: RefreshResponse }>((resolve) => {
      refreshResolver = resolve;
    });

    jest.spyOn(axios, "post").mockImplementation(() => {
      notifyRefreshStarted();
      return pendingRefresh;
    });
    const adapterMock: jest.MockedFunction<AxiosAdapter> = jest.fn(
      async (config: InternalAxiosRequestConfig) => {
        throw createAxiosHttpError(401, "Expired", config);
      },
    );
    api.defaults.adapter = adapterMock;

    const pendingRequest = api.get("/notes");
    await refreshStarted;

    // Simulate logout or switching accounts while refresh is still in flight
    bumpAuthGeneration();
    setAccessToken(null);

    refreshResolver({
      data: {
        success: true,
        message: "Refreshed",
        accessToken: "stale-zombie-jwt",
      },
    });

    await expect(pendingRequest).rejects.toThrow(
      "Session changed during token refresh.",
    );
    expect(getAccessToken()).toBeNull();
  });

  it("preserves authenticated state when refresh fails with 503 service unavailable", async () => {
    setAccessToken("existing-jwt");
    const onUnauthorized = jest.fn();
    registerUnauthorizedHandler(onUnauthorized);

    const adapterMock: jest.MockedFunction<AxiosAdapter> = jest.fn(
      async (config: InternalAxiosRequestConfig) => {
        throw createAxiosHttpError(401, "Expired", config);
      },
    );
    api.defaults.adapter = adapterMock;

    jest
      .spyOn(axios, "post")
      .mockRejectedValueOnce(
        createAxiosHttpError(503, "Service Unavailable", {} as InternalAxiosRequestConfig),
      );

    await expect(api.get("/notes")).rejects.toThrow("Service Unavailable");
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe("existing-jwt");
  });

  it("clears token and invokes unauthorized handler when refresh fails with 401", async () => {
    setAccessToken("existing-jwt");
    const onUnauthorized = jest.fn();
    registerUnauthorizedHandler(onUnauthorized);

    const adapterMock: jest.MockedFunction<AxiosAdapter> = jest.fn(
      async (config: InternalAxiosRequestConfig) => {
        throw createAxiosHttpError(401, "Expired", config);
      },
    );
    api.defaults.adapter = adapterMock;

    jest
      .spyOn(axios, "post")
      .mockRejectedValueOnce(
        createAxiosHttpError(401, "Refresh expired", {} as InternalAxiosRequestConfig),
      );

    await expect(api.get("/notes")).rejects.toThrow("Refresh expired");
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
  });

  it("handles register, login, getMe, logout, and logoutAll token lifecycle cleanly", async () => {
    const startGen = getAuthGeneration();
    const adapterMock: jest.MockedFunction<AxiosAdapter> = jest.fn(
      async (config: InternalAxiosRequestConfig) => {
        if (config.url === "/auth/register" || config.url === "/auth/login") {
          const body: AuthSuccessResponse = {
            success: true,
            message: "OK",
            user: mockUser,
            accessToken: `token-for-${config.url}`,
          };
          return createAxiosResponse(body, config, config.url === "/auth/register" ? 201 : 200);
        }
        if (config.url === "/auth/me") {
          const meBody: MeResponse = { success: true, data: { user: mockUser } };
          return createAxiosResponse(meBody, config);
        }
        if (config.url === "/auth/logout") {
          throw createAxiosHttpError(500, "Server offline", config);
        }
        return createAxiosResponse({ success: true }, config);
      },
    );
    api.defaults.adapter = adapterMock;

    const regResult = await authService.register({
      name: mockUser.name,
      email: mockUser.email,
      password: "Password123!",
    });
    expect(regResult.user).toEqual(mockUser);
    expect(getAccessToken()).toBe("token-for-/auth/register");
    expect(getAuthGeneration()).toBeGreaterThan(startGen);

    const loginResult = await authService.login({
      email: mockUser.email,
      password: "Password123!",
    });
    expect(loginResult.accessToken).toBe("token-for-/auth/login");
    expect(getAccessToken()).toBe("token-for-/auth/login");

    const meResult = await authService.getMe();
    expect(meResult.data.user.email).toBe(mockUser.email);

    await expect(authService.logout()).rejects.toThrow("Server offline");
    expect(getAccessToken()).toBeNull();

    setAccessToken("another-token");
    await authService.logoutAll();
    expect(getAccessToken()).toBeNull();
  });
});
