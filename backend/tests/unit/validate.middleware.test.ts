import { expect } from "chai";
import sinon from "sinon";
import joi from "joi";
import { NextFunction, Request, Response } from "express";
import {
  validate,
  validateParams,
  validateQuery,
} from "../../src/middleware/validate.middleware.js";
import { ApiError } from "../../src/utils/ApiError.js";


interface SampleBody{
    title:string
}
interface SampleParams{
    id:string
}
interface SampleQuery{
    page:number
}
describe("Validate Middleware Unit Tests",()=>{
    afterEach(()=>{
        sinon.restore()
    })
    it("validate() should strip unknown fields and pass valid req.body",()=>{
        const schema = joi.object<SampleBody>({
            title:joi.string().trim().required()
        })
        const req={
            body:{title:"Clean Title",extraHack:"ignored"}
        } as unknown as Request<{},{},SampleBody>
        const res={} as unknown as Response
        const nextSpy = sinon.spy()
        validate(schema)(req,res,nextSpy as unknown as NextFunction)
        expect(req.body).to.deep.equal({title:"Clean Title"})
        expect(nextSpy.calledOnceWithExactly()).to.be.true
    })
    it("validate() should forward 400 ApiError when body fails schema",()=>{
        const schema = joi.object<SampleBody>({
            title:joi.string().required()
        })
        const req ={body:{}} as unknown as Request<{},{},SampleBody>
        const res={} as unknown as Response
        const nextSpy=sinon.spy()
        validate(schema)(req,res,nextSpy as unknown as NextFunction)
        const err= nextSpy.firstCall.args[0] as unknown as ApiError
        expect(err).to.be.instanceOf(ApiError)
        expect(err.statusCode).to.equal(400)
        expect(err.message).to.equal("Validation failed")
    })
    it("validateParams() should validate route params and reject invalid ones",()=>{
        const schema=joi.object<SampleParams>({
            id:joi.string().hex().length(24).required()
        })
        const validReq = {
      params: { id: "507f1f77bcf86cd799439011" },
    } as unknown as Request<SampleParams>;
    const invalidReq = {
      params: { id: "bad-id" },
    } as unknown as Request<SampleParams>;
    const res = {} as unknown as Response;

    const validNext = sinon.spy();
    validateParams(schema)(validReq, res, validNext as unknown as NextFunction);
    expect(validNext.calledOnceWithExactly()).to.be.true;

    const invalidNext = sinon.spy();
    validateParams(schema)(
      invalidReq,
      res,
      invalidNext as unknown as NextFunction,
    );
    const err = invalidNext.firstCall.args[0] as unknown as ApiError;
    expect(err.statusCode).to.equal(400);
    expect(err.message).to.equal("Invalid route parameters");
  });

  it("validateQuery() should coerce types and write to res.locals.validatedQuery", () => {
    const schema = joi.object<SampleQuery>({
      page: joi.number().integer().min(1).default(1),
    });
    const req = {
      query: { page: "3", unknownParam: "dropMe" },
    } as unknown as Request;
    const res = {
      locals: {},
    } as unknown as Response<unknown, { validatedQuery: SampleQuery }>;
    const nextSpy = sinon.spy();

    validateQuery(schema)(req, res, nextSpy as unknown as NextFunction);

    expect(res.locals.validatedQuery).to.deep.equal({ page: 3 });
    expect(nextSpy.calledOnceWithExactly()).to.be.true;

    const invalidReq = { query: { page: "0" } } as unknown as Request;
    const invalidNext = sinon.spy();
    validateQuery(schema)(
      invalidReq,
      res,
      invalidNext as unknown as NextFunction,
    );
    const err = invalidNext.firstCall.args[0] as unknown as ApiError;
    expect(err.statusCode).to.equal(400);
    expect(err.message).to.equal("Invalid query parameters");
  });
});