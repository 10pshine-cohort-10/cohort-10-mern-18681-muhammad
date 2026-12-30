import dotenv from "dotenv";
import jwt, { type SignOptions } from "jsonwebtoken";

dotenv.config();

type JwtExpiresIn = NonNullable<SignOptions["expiresIn"]>;

const parseJwtExpiresIn = (
  rawValue: string | undefined,
  defaultValue: JwtExpiresIn,
  envName: string,
): JwtExpiresIn => {
  const trimmed = rawValue?.trim();
  if (!trimmed) {
    return defaultValue;
  }

  const candidate: JwtExpiresIn = /^\d+$/.test(trimmed)
    ? Number(trimmed)
    : (trimmed as JwtExpiresIn);

  try {
    const signed = jwt.sign({ iat: 1000 }, "startup-validation-secret", {
      expiresIn: candidate,
    });
    const decoded = jwt.decode(signed);
    if (
      !decoded ||
      typeof decoded !== "object" ||
      typeof decoded.exp !== "number" ||
      decoded.exp <= 1000
    ) {
      throw new Error("Non-positive JWT expiration");
    }
  } catch {
    throw new Error(
      `Invalid ${envName}: "${trimmed}". Expected a positive number of seconds or valid duration string (e.g., "15m", "7d").`,
    );
  }

  return candidate;
};

export interface IConfig {
  PORT: number;
  NODE_ENV: string;
  MONGO_URI: string;
  LOG_LEVEL: string;
  CLIENT_URL: string;
  JWT: {
    ACCESS_TOKEN: string;
    REFRESH_TOKEN: string;
    ACCESS_TOKEN_EXPIRES_IN: JwtExpiresIn;
    REFRESH_TOKEN_EXPIRES_IN: JwtExpiresIn;
  };
}

export const config: IConfig = {
  PORT: Number.parseInt(process.env.PORT || "5000", 10),
  NODE_ENV: process.env.NODE_ENV || "development",
  MONGO_URI:
    process.env.MONGO_URI || "mongodb://localhost:27017/notes_app_10pearls",
  LOG_LEVEL:
    process.env.LOG_LEVEL ||
    (process.env.NODE_ENV === "production" ? "info" : "debug"),
  CLIENT_URL: process.env.CLIENT_URL || "http://localhost:5173",
  JWT: {
    ACCESS_TOKEN: process.env.JWT_ACCESS_TOKEN || "",
    REFRESH_TOKEN: process.env.JWT_REFRESH_TOKEN || "",
    ACCESS_TOKEN_EXPIRES_IN: parseJwtExpiresIn(
      process.env.JWT_ACCESS_TOKEN_EXPIRES_IN,
      "15m",
      "JWT_ACCESS_TOKEN_EXPIRES_IN",
    ),
    REFRESH_TOKEN_EXPIRES_IN: parseJwtExpiresIn(
      process.env.JWT_REFRESH_TOKEN_EXPIRES_IN,
      "7d",
      "JWT_REFRESH_TOKEN_EXPIRES_IN",
    ),
  },
};

const requiredJwtKeys = [
  "ACCESS_TOKEN",
  "REFRESH_TOKEN",
  "ACCESS_TOKEN_EXPIRES_IN",
  "REFRESH_TOKEN_EXPIRES_IN",
] as const;

for (const key of requiredJwtKeys) {
  if (!config.JWT[key]) {
    throw new Error(`Missing required JWT configuration: JWT_${key}. Check your .env file.`);
  }
}

if (config.JWT.ACCESS_TOKEN === config.JWT.REFRESH_TOKEN) {
  throw new Error("JWT_ACCESS_TOKEN and JWT_REFRESH_TOKEN must be different values.");
}