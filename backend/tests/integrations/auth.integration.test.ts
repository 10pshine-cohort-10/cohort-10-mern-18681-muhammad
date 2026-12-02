import { expect } from "chai";
import sinon from "sinon";
import request from "supertest";
import app from "../../src/app.js";
import sessionModel from "../../src/model/Session.model.js";
import { clearTestDb, connectTestDb, disconnectTestDb } from "./testDb.js";

const extractCookies = (
  headers: Record<string, string | string[] | undefined>,
): string[] => {
  const raw = headers["set-cookie"];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") return [raw];
  return [];
};

describe("Auth & Health Integration Tests", () => {
  before(async function () {
    this.timeout(120000);
    try {
      await connectTestDb();
    } catch (error) {
      throw error;
    }
  });

  afterEach(async () => {
    try {
      await clearTestDb();
    } catch (error) {
      throw error;
    }
  });

  after(async () => {
    try {
      await disconnectTestDb();
    } catch (error) {
      throw error;
    }
  });

  it("GET /api/v1/health should return 200 healthy status", async () => {
    try {
      const res = await request(app).get("/api/v1/health");

      expect(res.status).to.equal(200);
      expect(res.body.success).to.be.true;
    } catch (error) {
      throw error;
    }
  });

  it("should handle malformed JSON safely with 400 status", async () => {
    try {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .set("Content-Type", "application/json")
        .set("X-Request-ID", "test-bad-json-1")
        .send('{"email":"bad@test.com",');

      expect(res.status).to.equal(400);
      expect(res.body.message).to.equal("Invalid JSON payload in request body");
    } catch (error) {
      throw error;
    }
  });

  it("should register, reject duplicate email, login, access /me, and refresh via HttpOnly cookie", async () => {
    try {
      const regRes = await request(app).post("/api/v1/auth/register").send({
        name: "Muhammad Usman",
        email: "usman@test.com",
        password: "StrongPass@1",
      });

      expect(regRes.status).to.equal(201);
      expect(regRes.body.user.email).to.equal("usman@test.com");
      expect(regRes.body.user).to.not.have.property("password");
      expect(regRes.body.accessToken).to.be.a("string");

      const regCookies = extractCookies(regRes.headers);
      expect(regCookies.some((c) => c.includes("refreshToken=") && c.includes("HttpOnly"))).to.be.true;

      const dupRes = await request(app).post("/api/v1/auth/register").send({
        name: "Duplicate",
        email: "usman@test.com",
        password: "StrongPass@1",
      });
      expect(dupRes.status).to.equal(400);

      const badLogin = await request(app).post("/api/v1/auth/login").send({
        email: "usman@test.com",
        password: "WrongPass@1",
      });
      expect(badLogin.status).to.equal(401);

      const loginRes = await request(app).post("/api/v1/auth/login").send({
        email: "usman@test.com",
        password: "StrongPass@1",
      });
      expect(loginRes.status).to.equal(200);
      const accessToken: string = loginRes.body.accessToken;
      const loginCookies = extractCookies(loginRes.headers);

      const meRes = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${accessToken}`);
      expect(meRes.status).to.equal(200);
      expect(meRes.body.data.user.email).to.equal("usman@test.com");

      const refreshRes = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", loginCookies);
      expect(refreshRes.status).to.equal(200);
      expect(refreshRes.body.accessToken).to.be.a("string");

      const refreshedMeRes = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${refreshRes.body.accessToken as string}`);
      expect(refreshedMeRes.status).to.equal(200);
      expect(refreshedMeRes.body.data.user._id).to.equal(regRes.body.user._id);

      const logoutRes = await request(app)
        .post("/api/v1/auth/logout")
        .set("Cookie", loginCookies);
      expect(logoutRes.status).to.equal(200);

      const postLogoutRefresh = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", loginCookies);
      expect(postLogoutRefresh.status).to.equal(401);
    } catch (error) {
      throw error;
    }
  });

  it("should reject refresh when stored DB session expiresAt has passed (CWE-613) and support logout-all", async () => {
    try {
      const login1 = await request(app).post("/api/v1/auth/register").send({
        name: "Usman",
        email: "session@test.com",
        password: "StrongPass@1",
      });
      const cookies1 = extractCookies(login1.headers);

      const login2 = await request(app).post("/api/v1/auth/login").send({
        email: "session@test.com",
        password: "StrongPass@1",
      });
      const cookies2 = extractCookies(login2.headers);

      const logoutAllRes = await request(app)
        .post("/api/v1/auth/logout-all")
        .set("Cookie", cookies2);
      expect(logoutAllRes.status).to.equal(200);

      const refreshAfterLogoutAll = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", cookies1);
      expect(refreshAfterLogoutAll.status).to.equal(401);

      const login3 = await request(app).post("/api/v1/auth/login").send({
        email: "session@test.com",
        password: "StrongPass@1",
      });
      const cookies3 = extractCookies(login3.headers);

      await sessionModel.updateMany({}, { expiresAt: new Date(Date.now() - 5000) });

      const expiredSessionRefresh = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", cookies3);
      expect(expiredSessionRefresh.status).to.equal(401);
    } catch (error) {
      throw error;
    }
  });

  it("should return 401 when refresh token is missing on refresh, logout, and logout-all", async () => {
    try {
      const resRefresh = await request(app).post("/api/v1/auth/refresh").send({});
      const resLogout = await request(app).post("/api/v1/auth/logout").send({});
      const resLogoutAll = await request(app).post("/api/v1/auth/logout-all").send({});

      expect(resRefresh.status).to.equal(401);
      expect(resLogout.status).to.equal(401);
      expect(resLogoutAll.status).to.equal(401);
    } catch (error) {
      throw error;
    }
  });

  it("should roll back partial registration if session creation fails so retry succeeds", async () => {
    try {
      const sessionStub = sinon
        .stub(sessionModel, "create")
        .rejects(new Error("Simulated DB failure"));

      const failedReg = await request(app).post("/api/v1/auth/register").send({
        name: "Retry User",
        email: "retry@test.com",
        password: "StrongPass@1",
      });
      expect(failedReg.status).to.equal(500);

      sessionStub.restore();

      const retryReg = await request(app).post("/api/v1/auth/register").send({
        name: "Retry User",
        email: "retry@test.com",
        password: "StrongPass@1",
      });
      expect(retryReg.status).to.equal(201);
      expect(retryReg.body.user.email).to.equal("retry@test.com");

      const duplicateAfterSuccess = await request(app)
        .post("/api/v1/auth/register")
        .send({
          name: "Retry User",
          email: "retry@test.com",
          password: "StrongPass@1",
        });
      expect(duplicateAfterSuccess.status).to.equal(400);
    } catch (error) {
      sinon.restore();
      throw error;
    }
  });
});