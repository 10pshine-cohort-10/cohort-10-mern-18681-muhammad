import {
  useEffect,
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

const isNetworkOrServerUnavailable = (error: unknown): boolean => {
  if (!axios.isAxiosError(error)) {
    return false;
  }
  if (!error.response) {
    return true;
  }
  return error.response.status >= 500;
};

const attemptSessionRestore = async (): Promise<{
  user: User | null;
  sessionError: string | null;
}> => {
  try {
    await authService.refresh();
    const me = await authService.getMe();
    return { user: me.data.user, sessionError: null };
  } catch (error) {
    setAccessToken(null);
    return {
      user: null,
      sessionError: isNetworkOrServerUnavailable(error)
        ? "Unable to reach the server. Please check your connection and retry."
        : null,
    };
  }
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    registerUnauthorizedHandler(() => {
      setUser(null);
    });

    void attemptSessionRestore().then((result) => {
      if (!active) {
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

  const retrySession = async (): Promise<void> => {
    setSessionError(null);
    setIsLoading(true);
    const result = await attemptSessionRestore();
    setUser(result.user);
    setSessionError(result.sessionError);
    setIsLoading(false);
  };

  const login = async (payload: LoginPayload): Promise<void> => {
    const res = await authService.login(payload);
    setSessionError(null);
    setUser(res.user);
  };

  const register = async (payload: RegisterPayload): Promise<void> => {
    const res = await authService.register(payload);
    setSessionError(null);
    setUser(res.user);
  };

  const logout = async (): Promise<void> => {
    await authService.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        sessionError,
        login,
        register,
        logout,
        retrySession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}