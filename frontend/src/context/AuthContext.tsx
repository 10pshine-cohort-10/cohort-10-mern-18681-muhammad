import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import axios from "axios";
import { AuthContext } from "./auth";
import {
  authService,
  registerUnauthorizedHandler,
  setAccessToken,
} from "../services/api";
import type {
  LoginPayload,
  RegisterPayload,
  User,
} from "../types/auth.types";

interface RestoreResult {
  user: User | null;
  sessionError: string | null;
  isCurrentOwner: boolean;
}

let latestAuthOwnerId = 0;

const isNetworkOrServerUnavailable = (error: unknown): boolean => {
  if (!axios.isAxiosError(error)) {
    return false;
  }
  if (!error.response) {
    return true;
  }
  return error.response.status >= 500;
};

const runSessionRestore = (
  ownerId: number,
  onSettled?: () => void,
): Promise<RestoreResult> => {
  return (async (): Promise<RestoreResult> => {
    try {
      const refreshData = await authService.refresh(false);
      if (ownerId !== latestAuthOwnerId) {
        return { user: null, sessionError: null, isCurrentOwner: false };
      }

      if (refreshData?.accessToken) {
        setAccessToken(refreshData.accessToken);
      }

      const me = await authService.getMe();
      if (ownerId !== latestAuthOwnerId) {
        return { user: null, sessionError: null, isCurrentOwner: false };
      }

      return {
        user: me.data.user,
        sessionError: null,
        isCurrentOwner: true,
      };
    } catch (error) {
      if (ownerId === latestAuthOwnerId) {
        setAccessToken(null);
      }
      return {
        user: null,
        sessionError: isNetworkOrServerUnavailable(error)
          ? "Unable to reach the server. Please check your connection and retry."
          : null,
        isCurrentOwner: ownerId === latestAuthOwnerId,
      };
    } finally {
      onSettled?.();
    }
  })();
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const inFlightRestoreRef = useRef<{
    ownerId: number;
    promise: Promise<RestoreResult>;
  } | null>(null);

  useEffect(() => {
    let active = true;

    registerUnauthorizedHandler(() => {
      setUser(null);
    });

    if (
      !inFlightRestoreRef.current ||
      inFlightRestoreRef.current.ownerId !== latestAuthOwnerId
    ) {
      const ownerId = ++latestAuthOwnerId;
      const promise = runSessionRestore(ownerId, () => {
        if (inFlightRestoreRef.current?.ownerId === ownerId) {
          inFlightRestoreRef.current = null;
        }
      });
      inFlightRestoreRef.current = { ownerId, promise };
    }

    void inFlightRestoreRef.current.promise.then((result) => {
      if (!active || !result.isCurrentOwner) {
        return;
      }
      setUser(result.user);
      setSessionError(result.sessionError);
      setIsLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const clearLogoutError = (): void => {
    setLogoutError(null);
  };

  const retrySession = async (): Promise<void> => {
    setSessionError(null);
    setIsLoading(true);
    const ownerId = ++latestAuthOwnerId;
    const promise = runSessionRestore(ownerId, () => {
      if (inFlightRestoreRef.current?.ownerId === ownerId) {
        inFlightRestoreRef.current = null;
      }
    });
    inFlightRestoreRef.current = { ownerId, promise };

    const result = await promise;
    if (!result.isCurrentOwner) {
      return;
    }
    setUser(result.user);
    setSessionError(result.sessionError);
    setIsLoading(false);
  };

  const login = async (payload: LoginPayload): Promise<void> => {
    latestAuthOwnerId += 1;
    inFlightRestoreRef.current = null;
    const res = await authService.login(payload);
    setSessionError(null);
    setLogoutError(null);
    setUser(res.user);
  };

  const register = async (payload: RegisterPayload): Promise<void> => {
    latestAuthOwnerId += 1;
    inFlightRestoreRef.current = null;
    const res = await authService.register(payload);
    setSessionError(null);
    setLogoutError(null);
    setUser(res.user);
  };

  const logout = async (): Promise<void> => {
    latestAuthOwnerId += 1;
    inFlightRestoreRef.current = null;
    setLogoutError(null);
    try {
      await authService.logout();
    } catch (error) {
      setLogoutError(
        "Signed out on this device, but server session revocation could not be confirmed.",
      );
      throw error;
    } finally {
      setUser(null);
    }
  };
  const logoutAll = async (): Promise<void> => {
  latestAuthOwnerId += 1;
  inFlightRestoreRef.current = null;
  setLogoutError(null);
  try {
    await authService.logoutAll();
  } catch (error) {
    setLogoutError(
      "Signed out on this device, but revoking all server sessions could not be confirmed.",
    );
    throw error;
  } finally {
    setUser(null);
  }
};

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        sessionError,
        logoutError,
        clearLogoutError,
        login,
        register,
        logout,
        logoutAll,
        retrySession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
