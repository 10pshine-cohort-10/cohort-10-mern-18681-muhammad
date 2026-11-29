process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.PORT = process.env.PORT || "5001";
process.env.CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";
process.env.JWT_ACCESS_TOKEN =
  process.env.JWT_ACCESS_TOKEN || "test-access-secret-key-for-mocha-suite-123";
process.env.JWT_REFRESH_TOKEN =
  process.env.JWT_REFRESH_TOKEN || "test-refresh-secret-key-for-mocha-suite-456";
process.env.JWT_ACCESS_TOKEN_EXPIRES_IN =
  process.env.JWT_ACCESS_TOKEN_EXPIRES_IN || "15m";
process.env.JWT_REFRESH_TOKEN_EXPIRES_IN =
  process.env.JWT_REFRESH_TOKEN_EXPIRES_IN || "7d";