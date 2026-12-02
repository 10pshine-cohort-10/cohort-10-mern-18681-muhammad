import { expect } from "chai";
import {
  generateAccessToken,
  generateRefreshToken,
  getTokenExpirationDate,
  hashToken,
  verifyAccessToken,
  verifyRefreshToken,
} from "../../src/service/token.service.js";
import { ApiError } from "../../src/utils/ApiError.js";

describe("Token Service Unit Tests",()=>{
    it("should generate and verify a valid access token",()=>{
        const token = generateAccessToken({id:"user-1",email:"u@test.com"})
        const decoded = verifyAccessToken(token)
        expect(decoded.id).to.equal("user-1")
        expect(decoded.email).to.equal("u@test.com")

    })
    it("should generate and verify a valid refresh token",()=>{
        const token = generateRefreshToken({
            id:"user-1",
            email:"u@test.com",
            sessionId:"sess-1"
        })
        const decoded= verifyRefreshToken(token)
        expect(decoded.id).to.equal("user-1")
        expect(decoded.sessionId).to.equal("sess-1")
    })
    it("should throw 401 ApiError for invalid access and refresh tokens",()=>{
        expect(()=>verifyAccessToken("invalid.jwt.token")).to.throw(ApiError,
            "Access Token is invalid or expired"
        )
        expect(()=>verifyRefreshToken("invalid.jwt.token")).to.throw(
            ApiError,
            "Refresh Token is invalid or expired"
        )
    })
    it("should hash tokens deterministically using SHA-256",()=>{
     const hash1=hashToken("my-secret-refresh-token")
     const hash2=hashToken("my-secret-refresh-token")
     const hash3=hashToken("different-token")
     expect(hash1).to.have.lengthOf(64)
     expect(hash1).to.equal(hash2)
     expect(hash1).to.not.equal(hash3)
    })
    it("should derive exact expirateion Date from a signed refresh token",()=>{
        const token = generateRefreshToken({
            id:"user-1",
            email:"u@test.com",
            sessionId:"sess-1"
        })
        const expiresAt=getTokenExpirationDate(token)
        expect(expiresAt).to.be.instanceOf(Date)
        expect(expiresAt.getTime()).to.be.greaterThan(Date.now())
    })
    it("should throw 500 ApiError when deriving expiration from non-JWT input",()=>{
       expect(() => getTokenExpirationDate("not-a-jwt")).to.throw(
  ApiError,
  "Failed to derive token expiration",
);
        })
    })
