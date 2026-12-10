export interface User {
  _id: string;
  name: string;
  email: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface AuthSuccessResponse {
  success: boolean;
  message: string;
  user: User;
  accessToken: string;
}

export interface RefreshResponse {
  success: boolean;
  message: string;
  accessToken: string;
}

export interface MeResponse {
  success: boolean;
  data: {
    user: User;
  };
}

export interface ApiErrorPayload {
  success: false;
  statusCode: number;
  message: string;
  errors?: string[];
}