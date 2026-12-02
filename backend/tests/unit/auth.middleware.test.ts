import { expect } from "chai";
import sinon from "sinon";
import { NextFunction, Request, Response } from "express";
import { authValidate } from "../../src/middleware/auth.middleware.js";
import { generateAccessToken } from "../../src/service/token.service.js";
import userModel from "../../src/model/User.model.js";
import { ApiError } from "../../src/utils/ApiError.js";
import { IUserDocument } from "../../src/types/user.types.js";

describe("Auth Middleware Unit Tests", () => {
  afterEach(() => {
    sinon.restore();
  });

  it("should forward 401 ApiError when Authorization header is missing", async () => {
    try {
      const req = { headers: {} } as unknown as Request;
      const res = {} as unknown as Response;
      const nextSpy = sinon.spy();

      await authValidate(req, res, nextSpy as unknown as NextFunction);

      const err = nextSpy.firstCall.args[0] as unknown as ApiError;
      expect(err).to.be.instanceOf(ApiError);
      expect(err.statusCode).to.equal(401);
      expect(err.message).to.equal("Access Token Required");
    } catch (error) {
      throw error;
    }
  });

  it("should forward 401 ApiError when access token is invalid", async () => {
    try {
      const req = {
        headers: { authorization: "Bearer invalid.jwt.token" },
      } as unknown as Request;
      const res = {} as unknown as Response;
      const nextSpy = sinon.spy();

      await authValidate(req, res, nextSpy as unknown as NextFunction);

      const err = nextSpy.firstCall.args[0] as unknown as ApiError;
      expect(err).to.be.instanceOf(ApiError);
      expect(err.statusCode).to.equal(401);
    } catch (error) {
      throw error;
    }
  });

  it("should forward 400 ApiError when user no longer exists in DB", async () => {
    try {
      const token = generateAccessToken({
        id: "507f1f77bcf86cd799439011",
        email: "deleted@test.com",
      });
      sinon.stub(userModel, "findById").resolves(null);

      const req = {
        headers: { authorization: `Bearer ${token}` },
      } as unknown as Request;
      const res = {} as unknown as Response;
      const nextSpy = sinon.spy();

      await authValidate(req, res, nextSpy as unknown as NextFunction);

      const err = nextSpy.firstCall.args[0] as unknown as ApiError;
      expect(err).to.be.instanceOf(ApiError);
      expect(err.statusCode).to.equal(400);
      expect(err.message).to.equal("User does not exist");
    } catch (error) {
      throw error;
    }
  });

  it("should attach req.user and call next() when token and user are valid", async () => {
    try {
      const fakeUser = {
        _id: "507f1f77bcf86cd799439011",
        name: "Muhammad Usman",
        email: "usman@test.com",
      } as unknown as IUserDocument;

      const token = generateAccessToken({
        id: "507f1f77bcf86cd799439011",
        email: "usman@test.com",
      });
      sinon.stub(userModel, "findById").resolves(fakeUser);

      const req = {
        headers: { authorization: `Bearer ${token}` },
      } as unknown as Request;
      const res = {} as unknown as Response;
      const nextSpy = sinon.spy();

      await authValidate(req, res, nextSpy as unknown as NextFunction);

      expect(req.user).to.deep.equal(fakeUser);
      expect(nextSpy.calledOnceWithExactly()).to.be.true;
    } catch (error) {
      throw error;
    }
  });
});