import { expect } from "chai";
import {
  loginValidation,
  registerValidation,
} from "../../src/validation/auth.validation.js";
import {
  createNoteValidation,
  noteParamsValidation,
  noteQueryValidation,
  updateNoteValidation,
} from "../../src/validation/note.validation.js";

describe("Joi Validation Schemas Unit Tests",()=>{
    describe("Auth Validations",()=>{
        it("should accept valid registration data including spaces inside password",()=>{
            const {error,value} = registerValidation.validate({
                name:"Muhammad Usman",
                email:"USMAN@Test.com",
                password:"Pass Word@1"
            })
            expect(error).to.be.undefined
            expect(value.name).to.equal("Muhammad Usman")
            expect(value.email).to.equal("usman@test.com")
            expect(value.password).to.equal("Pass Word@1")

        })
        it("should reject passwords exceeding 72 UTF-8 bytes even under 30 JS characters",()=>{
            const multiBytePassword="A1@a" +"€".repeat(24)
            const {error}=registerValidation.validate({
                name:"Usman",
                email:"usman@test.com",
                password:multiBytePassword
            })
                  expect(error).to.not.be.undefined;
      expect(error?.details[0].message).to.equal("Password is too long");
    });

    it("should validate login credentials and normalize email", () => {
      const { error, value } = loginValidation.validate({
        email: " USMAN@Example.com ",
        password: "Secret@1",
      });

      expect(error).to.be.undefined;
      expect(value.email).to.equal("usman@example.com");
    });
  });

  describe("Note Validations", () => {
    it("should apply default tags and isPinned on note creation", () => {
      const { error, value } = createNoteValidation.validate({
        title: "  My Note  ",
        content: "  <p>Hello</p>  ",
      });

      expect(error).to.be.undefined;
      expect(value.title).to.equal("My Note");
      expect(value.content).to.equal("  <p>Hello</p>  ");
      expect(value.tags).to.deep.equal([]);
      expect(value.isPinned).to.be.false;
    });

    it("should reject empty update objects with .min(1)", () => {
      const { error } = updateNoteValidation.validate({});

      expect(error).to.not.be.undefined;
      expect(error?.details[0].message).to.equal(
        "At least one field must be provided to update a note",
      );
    });

    it("should enforce 24-character hex ObjectId format on noteParamsValidation", () => {
      const bad = noteParamsValidation.validate({ noteId: "not-an-object-id" });
      const good = noteParamsValidation.validate({
        noteId: "507f1f77bcf86cd799439011",
      });

      expect(bad.error).to.not.be.undefined;
      expect(good.error).to.be.undefined;
    });

    it("should apply query defaults, allow empty search, and enforce limit max 50", () => {
      const { error, value } = noteQueryValidation.validate({ search: "" });
      const overLimit = noteQueryValidation.validate({ limit: 51 });

      expect(error).to.be.undefined;
      expect(value).to.deep.equal({
        page: 1,
        limit: 10,
        search: "",
        isArchived: false,
        sortBy: "updatedAt",
        orderBy: "desc",
      });
      expect(overLimit.error).to.not.be.undefined;
    });
  });
});
        