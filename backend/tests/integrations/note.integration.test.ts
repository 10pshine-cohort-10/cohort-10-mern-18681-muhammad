import { expect } from "chai";
import request from "supertest";
import app from "../../src/app.js";
import { clearTestDb, connectTestDb, disconnectTestDb } from "./testDb.js";

interface AuthTokens {
  token: string;
}

const registerAndLogin = async (
  name: string,
  email: string,
): Promise<AuthTokens> => {
  try {
    const res = await request(app).post("/api/v1/auth/register").send({
      name,
      email,
      password: "StrongPass@1",
    });
    return { token: res.body.accessToken as string };
  } catch (error) {
    throw error;
  }
};

describe("Notes CRUD & Security Integration Tests", () => {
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

  it("should reject unauthenticated requests to /api/v1/notes with 401", async () => {
    try {
      const res = await request(app).get("/api/v1/notes");
      expect(res.status).to.equal(401);
    } catch (error) {
      throw error;
    }
  });

  it("should sanitize XSS payloads, normalize tags, and reject script-only content", async () => {
    try {
      const { token } = await registerAndLogin("Alice", "alice@test.com");

      const createRes = await request(app)
        .post("/api/v1/notes")
        .set("Authorization", `Bearer ${token}`)
        .send({
          title: "C++ Architecture",
          content: "<p><b>Pointers</b></p><script>alert(1)</script>",
          tags: [" Work ", "work", "CPP"],
          isPinned: true,
        });

      expect(createRes.status).to.equal(201);
      expect(createRes.body.data.note.content).to.equal("<p><b>Pointers</b></p>");
      expect(createRes.body.data.note.tags).to.deep.equal(["work", "cpp"]);
      expect(createRes.body.data.note.isPinned).to.be.true;

      const xssOnlyRes = await request(app)
        .post("/api/v1/notes")
        .set("Authorization", `Bearer ${token}`)
        .send({
          title: "Malicious",
          content: "<script>alert('hack')</script>",
        });

      expect(xssOnlyRes.status).to.equal(400);
    } catch (error) {
      throw error;
    }
  });

  it("should support Express 5 query filtering, ReDoS-safe search, pinned-first order, and deterministic tiebreaker pagination", async () => {
    try {
      const { token } = await registerAndLogin("Alice", "alice2@test.com");

      await request(app)
        .post("/api/v1/notes")
        .set("Authorization", `Bearer ${token}`)
        .send({
          title: "Same Title",
          content: "<p>First unpinned C++ note</p>",
          tags: ["work"],
        });

      await request(app)
        .post("/api/v1/notes")
        .set("Authorization", `Bearer ${token}`)
        .send({
          title: "Same Title",
          content: "<p>Second unpinned C++ note</p>",
          tags: ["work"],
        });

      const pinnedRes = await request(app)
        .post("/api/v1/notes")
        .set("Authorization", `Bearer ${token}`)
        .send({
          title: "Zebra Pinned",
          content: "<p>Always stays first</p>",
          tags: ["urgent"],
          isPinned: true,
        });

      await request(app)
        .patch(`/api/v1/notes/${pinnedRes.body.data.note._id as string}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ isArchived: true });

      const page1 = await request(app)
        .get("/api/v1/notes?page=1&limit=1&search=c%2B%2B&tag=WORK&sortBy=title&orderBy=asc")
        .set("Authorization", `Bearer ${token}`);

      const page2 = await request(app)
        .get("/api/v1/notes?page=2&limit=1&search=c%2B%2B&tag=WORK&sortBy=title&orderBy=asc")
        .set("Authorization", `Bearer ${token}`);

      expect(page1.status).to.equal(200);
      expect(page2.status).to.equal(200);
      expect(page1.body.data.pagination).to.deep.equal({
        totalCount: 2,
        totalPages: 2,
        currentPage: 1,
        limit: 1,
        hasNextPage: true,
        hasPrevPage: false,
      });
      expect(page1.body.data.notes[0]._id).to.not.equal(page2.body.data.notes[0]._id);

      const archivedRes = await request(app)
        .get("/api/v1/notes?isArchived=true")
        .set("Authorization", `Bearer ${token}`);
      expect(archivedRes.body.data.notes).to.have.lengthOf(1);
      expect(archivedRes.body.data.notes[0].title).to.equal("Zebra Pinned");
    } catch (error) {
      throw error;
    }
  });

  it("should enforce strict owner isolation (IDOR 404), ObjectId validation, partial update, and delete", async () => {
    try {
      const alice = await registerAndLogin("Alice", "owner@test.com");
      const bob = await registerAndLogin("Bob", "attacker@test.com");

      const created = await request(app)
        .post("/api/v1/notes")
        .set("Authorization", `Bearer ${alice.token}`)
        .send({ title: "Secret Note", content: "<p>Alice private data</p>" });

      const noteId: string = created.body.data.note._id;

      const badIdRes = await request(app)
        .get("/api/v1/notes/12345")
        .set("Authorization", `Bearer ${alice.token}`);
      expect(badIdRes.status).to.equal(400);

      const bobGet = await request(app)
        .get(`/api/v1/notes/${noteId}`)
        .set("Authorization", `Bearer ${bob.token}`);
      const bobPatch = await request(app)
        .patch(`/api/v1/notes/${noteId}`)
        .set("Authorization", `Bearer ${bob.token}`)
        .send({ title: "Hacked" });
      const bobDelete = await request(app)
        .delete(`/api/v1/notes/${noteId}`)
        .set("Authorization", `Bearer ${bob.token}`);

      expect(bobGet.status).to.equal(404);
      expect(bobPatch.status).to.equal(404);
      expect(bobDelete.status).to.equal(404);

      const emptyPatch = await request(app)
        .patch(`/api/v1/notes/${noteId}`)
        .set("Authorization", `Bearer ${alice.token}`)
        .send({});
      expect(emptyPatch.status).to.equal(400);

      const alicePatch = await request(app)
        .patch(`/api/v1/notes/${noteId}`)
        .set("Authorization", `Bearer ${alice.token}`)
        .send({
          isPinned: true,
          content: "<p>Updated safe</p><script>evil()</script>",
          tags: [" Updated ", "updated"],
        });
      expect(alicePatch.status).to.equal(200);
      expect(alicePatch.body.data.note.isPinned).to.be.true;
      expect(alicePatch.body.data.note.content).to.equal("<p>Updated safe</p>");
      expect(alicePatch.body.data.note.tags).to.deep.equal(["updated"]);

      const xssPatch = await request(app)
        .patch(`/api/v1/notes/${noteId}`)
        .set("Authorization", `Bearer ${alice.token}`)
        .send({ content: "<script>evil()</script>" });
      expect(xssPatch.status).to.equal(400);

      const pinnedList = await request(app)
        .get("/api/v1/notes?isPinned=true")
        .set("Authorization", `Bearer ${alice.token}`);
      expect(pinnedList.status).to.equal(200);
      expect(pinnedList.body.data.notes).to.have.lengthOf(1);

      const aliceDelete = await request(app)
        .delete(`/api/v1/notes/${noteId}`)
        .set("Authorization", `Bearer ${alice.token}`);
      expect(aliceDelete.status).to.equal(200);

      const afterDeleteGet = await request(app)
        .get(`/api/v1/notes/${noteId}`)
        .set("Authorization", `Bearer ${alice.token}`);
      expect(afterDeleteGet.status).to.equal(404);
    } catch (error) {
      throw error;
    }
  });
});