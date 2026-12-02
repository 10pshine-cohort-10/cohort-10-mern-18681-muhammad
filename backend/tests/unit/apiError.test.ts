import {expect} from 'chai'

import {ApiError} from '../../src/utils/ApiError.js'


describe('ApiError Utility',()=>{
    it("should create an operational error with custom status, message, and errors array",()=>{
        const err= new ApiError(400,'Validation failed',["Email is required"])
        expect(err).to.be.instanceOf(Error)
        expect(err).to.be.instanceOf(ApiError)
        expect(err.statusCode).to.equal(400)
        expect(err.message).to.equal("Validation failed")
        expect(err.errors).to.deep.equal(['Email is required'])
        expect(err.success).to.be.false
        expect(err.isOperational).to.be.true
        expect(err.stack).to.be.a('string').and.not.to.be.empty
    })
    it("should use default message and preserve an explicit custom stack",()=>{
        const err= new ApiError(500,undefined,[],'CustomStackTrace: line 1')
        expect(err.message).to.equal("Something went wrong")
        expect(err.errors).to.deep.equal([])
        expect(err.stack).to.equal("CustomStackTrace: line 1")
    })
})