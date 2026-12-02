import { expect } from "chai";
import sinon from "sinon";
import { NextFunction, Request, Response } from "express";
import {
  errorHandler,
  notFoundHandler,
} from "../../src/middleware/error.middleware.js";
import { logger } from "../../src/config/logger.js";
import { ApiError } from "../../src/utils/ApiError.js";

interface ParserSyntaxError extends SyntaxError {
  status?: number;
  type?: string;
  body?: string;
}

const createMockResponse = (): {
  res: Response;
  statusStub: sinon.SinonStub;
  jsonStub: sinon.SinonStub;
} => {
  const jsonStub = sinon.stub();
  const statusStub = sinon.stub().returns({ json: jsonStub });
  const res = { status: statusStub } as unknown as Response;
  return { res, statusStub, jsonStub };
};

describe("Error Middleware Unit Tests", () => {
  afterEach(() => {
    sinon.restore();
  });

  it("notFoundHandler should forward a 404 ApiError to next()", () => {
    const req = {
      method: "GET",
      originalUrl: "/api/v1/unknown",
    } as unknown as Request;
    const { res } = createMockResponse();
    const nextSpy = sinon.spy();

    notFoundHandler(req, res, nextSpy as unknown as NextFunction);

    expect(nextSpy.calledOnce).to.be.true;
    const forwardedErr = nextSpy.firstCall.args[0] as unknown as ApiError;
    expect(forwardedErr).to.be.instanceOf(ApiError);
    expect(forwardedErr.statusCode).to.equal(404);
    expect(forwardedErr.message).to.include("/api/v1/unknown");
  });

  it("errorHandler should sanitize parser SyntaxError logs without exposing raw body or message", () => {
    const loggerStub = sinon.stub(logger, "error");
    const parserErr: ParserSyntaxError = new SyntaxError(
      'Unexpected token } near {"password":"Secret123"}',
    );
    parserErr.status = 400;
    parserErr.type = "entity.parse.failed";
    parserErr.body = '{"password":"Secret123"}';

    const req = {
      id: "req-42",
      method: "POST",
      originalUrl: "/api/v1/auth/login",
    } as unknown as Request;
    const { res, statusStub, jsonStub } = createMockResponse();
    const nextSpy = sinon.spy();

    errorHandler(parserErr, req, res, nextSpy as unknown as NextFunction);

    expect(statusStub.calledOnceWithExactly(400)).to.be.true;
    expect(jsonStub.firstCall.args[0]).to.deep.equal({
      success: false,
      statusCode: 400,
      message: "Invalid JSON payload in request body",
      errors: [],
    });

    const loggedMeta = loggerStub.firstCall.args[0] as unknown as Record<
      string,
      unknown
    >;
    expect(loggedMeta.errName).to.equal("SyntaxError");
    expect(loggedMeta.errType).to.equal("entity.parse.failed");
    expect(loggedMeta.requestId).to.equal("req-42");
    expect(loggedMeta).to.not.have.property("err");
    expect(JSON.stringify(loggerStub.firstCall.args)).to.not.include(
      "Secret123",
    );
  });

  it("errorHandler should return exact status and errors for operational ApiError", () => {
    sinon.stub(logger, "error");
    const err = new ApiError(400, "Validation failed", ["Title is required"]);
    const req = {
      id: "req-99",
      method: "POST",
      originalUrl: "/api/v1/notes",
    } as unknown as Request;
    const { res, statusStub, jsonStub } = createMockResponse();
    const nextSpy = sinon.spy();

    errorHandler(err, req, res, nextSpy as unknown as NextFunction);

    expect(statusStub.calledOnceWithExactly(400)).to.be.true;
    expect(jsonStub.firstCall.args[0]).to.deep.include({
      success: false,
      statusCode: 400,
      message: "Validation failed",
      errors: ["Title is required"],
    });
  });

  it("errorHandler should mask non-operational unknown errors as 500 Internal Server Error", () => {
    sinon.stub(logger, "error");
    const req = {
      method: "GET",
      originalUrl: "/api/v1/notes",
    } as unknown as Request;
    const { res, statusStub, jsonStub } = createMockResponse();
    const nextSpy = sinon.spy();

    errorHandler(
      "unexpected string failure",
      req,
      res,
      nextSpy as unknown as NextFunction,
    );

    expect(statusStub.calledOnceWithExactly(500)).to.be.true;
    expect(jsonStub.firstCall.args[0]).to.deep.equal({
      success: false,
      statusCode: 500,
      message: "Internal Server Error",
      errors: [],
    });
  });
});