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
  bumpAuthGeneration,
  getAuthGeneration,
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
  ownerGen: number,
  onSettled?: () => void,
): Promise<RestoreResult> => {
  return (async (): Promise<RestoreResult> => {
    try {
      const refreshData = await authService.refresh(false);
      if (ownerGen !== getAuthGeneration()) {
        return { user: null, sessionError: null, isCurrentOwner: false };
      }

      if (refreshData?.accessToken) {
        setAccessToken(refreshData.accessToken);
      }

      const me = await authService.getMe();
      if (ownerGen !== getAuthGeneration()) {
        return { user: null, sessionError: null, isCurrentOwner: false };
      }

      return {
        user: me.data.user,
        sessionError: null,
        isCurrentOwner: true,
      };
    } catch (error) {
      if (ownerGen === getAuthGeneration()) {
        setAccessToken(null);
      }
      return {
        user: null,
        sessionError: isNetworkOrServerUnavailable(error)
          ? "Unable to reach the server. Please check your connection and retry."
          : null,
        isCurrentOwner: ownerGen === getAuthGeneration(),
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
    ownerGen: number;
    promise: Promise<RestoreResult>;
  } | null>(null);

  useEffect(() => {
    let active = true;

    registerUnauthorizedHandler(() => {
      bumpAuthGeneration();
      inFlightRestoreRef.current = null;
      setUser(null);
    });

    if (
      !inFlightRestoreRef.current ||
      inFlightRestoreRef.current.ownerGen !== getAuthGeneration()
    ) {
      const ownerGen = bumpAuthGeneration();
      const promise = runSessionRestore(ownerGen, () => {
        if (inFlightRestoreRef.current?.ownerGen === ownerGen) {
          inFlightRestoreRef.current = null;
        }
      });
      inFlightRestoreRef.current = { ownerGen, promise };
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
    const ownerGen = bumpAuthGeneration();
    const promise = runSessionRestore(ownerGen, () => {
      if (inFlightRestoreRef.current?.ownerGen === ownerGen) {
        inFlightRestoreRef.current = null;
      }
    });
    inFlightRestoreRef.current = { ownerGen, promise };

    const result = await promise;
    if (!result.isCurrentOwner) {
      return;
    }
    setUser(result.user);
    setSessionError(result.sessionError);
    setIsLoading(false);
  };

  const login = async (payload: LoginPayload): Promise<void> => {
    inFlightRestoreRef.current = null;
    const res = await authService.login(payload);
    setSessionError(null);
    setLogoutError(null);
    setUser(res.user);
  };

  const register = async (payload: RegisterPayload): Promise<void> => {
    inFlightRestoreRef.current = null;
    const res = await authService.register(payload);
    setSessionError(null);
    setLogoutError(null);
    setUser(res.user);
  };

  const logout = async (): Promise<void> => {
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
