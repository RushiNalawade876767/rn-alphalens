import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { disconnectPrisma, getPrisma } from "./repository.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("PostgreSQL persistence", () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    if (!testDatabaseUrl || !/^alphalens_test(?:_|$)/.test(new URL(testDatabaseUrl).pathname.slice(1))) {
      throw new Error("TEST_DATABASE_URL must point to a dedicated database named alphalens_test or alphalens_test_*.");
    }
    await disconnectPrisma();
    process.env.DATABASE_URL = testDatabaseUrl;
  });

  afterAll(async () => {
    await disconnectPrisma();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  });

  it("persists holdings across reconnects and isolates them from another user", async () => {
    const app = createApp();
    const register = async () => {
      const response = await request(app).post("/api/v1/auth/register").send({
        name: "Test User",
        email: `${randomUUID()}@example.test`,
        password: "test-password-123",
      });
      expect(response.status).toBe(201);
      return response.body.data.accessToken as string;
    };
    const firstToken = await register();
    const secondToken = await register();
    const created = await request(app).post("/api/v1/portfolio/holdings")
      .set("Authorization", `Bearer ${firstToken}`)
      .send({ symbol: "ELECON", quantity: 3, averageCost: 200 });
    expect(created.status).toBe(201);
    const thesisInput = {
      symbol: "ELECON", thesis: "Business", undervalued: "Discount", growthDrivers: "Demand",
      competitiveAdvantages: "Engineering", holdingPeriod: "Five years", valuationAssumptions: "Growth",
      majorRisks: "Execution", invalidationConditions: "Customer loss",
    };
    const thesis = await request(app).post("/api/v1/theses")
      .set("Authorization", `Bearer ${firstToken}`).send(thesisInput);
    expect(thesis.status).toBe(201);
    expect(thesis.body.meta.demo).toBe(false);

    await disconnectPrisma();
    const restartedApp = createApp();
    const firstPortfolio = await request(restartedApp).get("/api/v1/portfolio")
      .set("Authorization", `Bearer ${firstToken}`);
    expect(firstPortfolio.status).toBe(200);
    expect(firstPortfolio.body.meta.demo).toBe(false);
    expect(firstPortfolio.body.data.holdings).toEqual([
      expect.objectContaining({ id: created.body.data.id, symbol: "ELECON", quantity: 3, averageCost: 200 }),
    ]);
    const savedTheses = await request(restartedApp).get("/api/v1/theses")
      .set("Authorization", `Bearer ${firstToken}`);
    expect(savedTheses.body.data).toEqual([expect.objectContaining({ id: thesis.body.data.id, ...thesisInput })]);
    const otherTheses = await request(restartedApp).get("/api/v1/theses")
      .set("Authorization", `Bearer ${secondToken}`);
    expect(otherTheses.body.data).toEqual([]);
    const unauthorizedThesisUpdate = await request(restartedApp).put(`/api/v1/theses/${thesis.body.data.id}`)
      .set("Authorization", `Bearer ${secondToken}`).send(thesisInput);
    expect(unauthorizedThesisUpdate.status).toBe(404);
    const updatedThesis = await request(restartedApp).put(`/api/v1/theses/${thesis.body.data.id}`)
      .set("Authorization", `Bearer ${firstToken}`).send({ ...thesisInput, majorRisks: "Changed risk" });
    expect(updatedThesis.body.data.majorRisks).toBe("Changed risk");
    const deletedThesis = await request(restartedApp).delete(`/api/v1/theses/${thesis.body.data.id}`)
      .set("Authorization", `Bearer ${firstToken}`);
    expect(deletedThesis.status).toBe(204);

    const secondPortfolio = await request(restartedApp).get("/api/v1/portfolio")
      .set("Authorization", `Bearer ${secondToken}`);
    expect(secondPortfolio.status).toBe(200);
    expect(secondPortfolio.body.data.holdings).toEqual([]);
    const unauthorizedDelete = await request(restartedApp).delete(`/api/v1/portfolio/holdings/${created.body.data.id}`)
      .set("Authorization", `Bearer ${secondToken}`);
    expect(unauthorizedDelete.status).toBe(404);
  }, 30000);

  it("rotates a refresh token at most once under concurrent requests", async () => {
    const app = createApp();
    const registered = await request(app).post("/api/v1/auth/register").send({
      name: "Concurrent User", email: `${randomUUID()}@example.test`, password: "test-password-123",
    });
    expect(registered.status).toBe(201);
    const cookie = registered.headers["set-cookie"]?.[0];
    expect(cookie).toBeTruthy();
    const responses = await Promise.all(Array.from({ length: 6 }, () =>
      request(app).post("/api/v1/auth/refresh").set("Cookie", cookie)));
    expect(responses.map((response) => response.status).sort()).toEqual([200, 401, 401, 401, 401, 401]);
  }, 30000);

  it("rejects refresh after the underlying session expires", async () => {
    const app = createApp();
    const registered = await request(app).post("/api/v1/auth/register").send({
      name: "Expired Session", email: `${randomUUID()}@example.test`, password: "test-password-123",
    });
    const client = getPrisma();
    if (!client) throw new Error("PostgreSQL client is unavailable");
    await client.session.updateMany({ where: { userId: registered.body.data.user.id }, data: { expiresAt: new Date(0) } });
    const response = await request(app).post("/api/v1/auth/refresh").set("Cookie", registered.headers["set-cookie"]?.[0]);
    expect(response.status).toBe(401);
  }, 30000);

  it("rejects concurrent duplicate database registrations without a server error", async () => {
    const app = createApp();
    const input = { name: "Duplicate User", email: `${randomUUID()}@example.test`, password: "test-password-123" };
    const responses = await Promise.all([
      request(app).post("/api/v1/auth/register").send(input),
      request(app).post("/api/v1/auth/register").send(input),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
  }, 30000);

  it("creates only one default portfolio under concurrent requests", async () => {
    const app = createApp();
    const registered = await request(app).post("/api/v1/auth/register").send({
      name: "Portfolio Race", email: `${randomUUID()}@example.test`, password: "test-password-123",
    });
    expect(registered.status).toBe(201);
    const token = `Bearer ${registered.body.data.accessToken as string}`;
    const responses = await Promise.all(Array.from({ length: 8 }, () =>
      request(app).get("/api/v1/portfolio").set("Authorization", token)));
    expect(responses.every((response) => response.status === 200)).toBe(true);
    const client = getPrisma();
    if (!client) throw new Error("PostgreSQL client is unavailable");
    expect(await client.portfolio.count({ where: { userId: registered.body.data.user.id } })).toBe(1);
  }, 30000);

  it("creates only one default watchlist under concurrent requests", async () => {
    const app = createApp();
    const registered = await request(app).post("/api/v1/auth/register").send({
      name: "Watchlist Race", email: `${randomUUID()}@example.test`, password: "test-password-123",
    });
    const token = `Bearer ${registered.body.data.accessToken as string}`;
    const responses = await Promise.all(Array.from({ length: 8 }, () =>
      request(app).get("/api/v1/watchlists").set("Authorization", token)));
    expect(responses.every((response) => response.status === 200)).toBe(true);
    const client = getPrisma();
    if (!client) throw new Error("PostgreSQL client is unavailable");
    expect(await client.watchlist.count({ where: { userId: registered.body.data.user.id } })).toBe(1);
  }, 30000);

  it("rejects concurrent duplicate watchlist additions without database errors", async () => {
    const app = createApp();
    const registered = await request(app).post("/api/v1/auth/register").send({
      name: "Duplicate Stock", email: `${randomUUID()}@example.test`, password: "test-password-123",
    });
    const token = `Bearer ${registered.body.data.accessToken as string}`;
    const created = await request(app).post("/api/v1/watchlists").set("Authorization", token).send({ name: "Race test" });
    const responses = await Promise.all(Array.from({ length: 5 }, () =>
      request(app).post(`/api/v1/watchlists/${created.body.data.id}/stocks`).set("Authorization", token).send({ symbol: "ELECON" })));
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409, 409, 409, 409]);
  }, 30000);
});
