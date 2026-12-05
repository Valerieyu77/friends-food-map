import type { AddressInfo } from "node:net";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { silentNotifier } from "./notifier.js";
import type { Passwords } from "./passwords.js";
import type { PhotoStore } from "./photoStore.js";
import { createRepository } from "./repository.js";

const VALID_LINK = "valid-reset-link";
const VALERIES_PASSWORD = "valerie's password";

// Where each reset email sent during a test would lead.
let resetEmailLinks: string[] = [];

// Valerie's account: her password and her reset link; anything else is wrong or has expired.
const passwords: Passwords = {
  create: async () => "user-valerie",
  verify: async (email, password) => (email === "valerie@example.com" && password === VALERIES_PASSWORD ? "user-valerie" : undefined),
  sendReset: async (_email, redirectTo) => {
    resetEmailLinks.push(redirectTo);
  },
  reset: async (accessToken) => (accessToken === VALID_LINK ? "user-valerie" : undefined),
};

const photoStore: PhotoStore = {
  save: async () => "photo.jpg",
  remove: async () => undefined,
  urlFor: (photoFile) => `https://photos.test/${photoFile}`,
};

let close: (() => void) | undefined;

afterEach(() => close?.());

/** The real app on a free local port, with a fresh Postgres in memory behind it. */
async function startApp() {
  const pglite = new PGlite();
  const repository = createRepository(
    { query: async <Row>(text: string, params?: unknown[]) => (await pglite.query<Row>(text, params)).rows },
    photoStore.urlFor,
  );
  const server = createApp(repository, photoStore, passwords, silentNotifier).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  close = () => server.close();
  resetEmailLinks = [];
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  const signedInAs = (token: string) => fetch(`${base}/api/account`, { headers: { "x-user-token": token } });
  /** Sends from a given network address, the way Vercel passes on where a visitor is. */
  const post = (path: string, body: unknown, network = "10.0.0.1", token?: string) =>
    fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": network, ...(token ? { "x-user-token": token } : {}) },
      body: JSON.stringify(body),
    });
  const reset = (accessToken: string) => post("/api/account/reset", { accessToken, password: "a new password" });
  const logIn = (email: string, password: string, network?: string) => post("/api/account/login", { email, password }, network);
  const previewInvite = (code: string, network = "10.0.0.1") =>
    fetch(`${base}/api/invites/${code}`, { headers: { "x-forwarded-for": network } });
  /** Asks for a reset email whose link opens `resetPage`; the app's own page unless another is given. */
  const forgot = (email: string, resetPage = `${base}/reset-password`) => post("/api/account/forgot", { email, resetPage });
  return { repository, base, signedInAs, reset, post, logIn, previewInvite, forgot };
}

/** Does something `times` times, one after another, and returns the status codes. */
async function repeat(times: number, send: () => Promise<Response>): Promise<number[]> {
  const statuses: number[] = [];
  for (let index = 0; index < times; index += 1) statuses.push((await send()).status);
  return statuses;
}

describe("choosing a new password", () => {
  it("signs the account out on every device, so whoever knew the old password is locked out", async () => {
    const { repository, signedInAs, reset } = await startApp();
    const valerie = await repository.createUser("user-valerie", "Valerie");
    const mia = await repository.createUser("user-mia", "Mia");
    const phone = await repository.startUserSession(valerie.id);
    const laptop = await repository.startUserSession(valerie.id);
    const miasPhone = await repository.startUserSession(mia.id);

    expect((await reset(VALID_LINK)).status).toBe(204);

    expect((await signedInAs(phone)).status).toBe(401);
    expect((await signedInAs(laptop)).status).toBe(401);
    expect((await signedInAs(miasPhone)).status).toBe(200);
  });

  it("keeps everyone signed in when the link has expired", async () => {
    const { repository, signedInAs, reset } = await startApp();
    const valerie = await repository.createUser("user-valerie", "Valerie");
    const phone = await repository.startUserSession(valerie.id);

    expect((await reset("expired-link")).status).toBe(400);

    expect((await signedInAs(phone)).status).toBe(200);
  });
});

describe("answers", () => {
  it("do not say which server software the app runs on", async () => {
    const { previewInvite } = await startApp();
    expect((await previewInvite("wrongcode")).headers.get("x-powered-by")).toBeNull();
  });
});

describe("reset emails", () => {
  it("link to this site's own reset page", async () => {
    const { base, forgot } = await startApp();
    expect((await forgot("valerie@example.com", `${base}/reset-password?from=email#top`)).status).toBe(204);
    expect(resetEmailLinks).toEqual([`${base}/reset-password`]);
  });

  it("refuse a link to any other site, so nobody can send a reset email that leads elsewhere", async () => {
    const { forgot } = await startApp();
    for (const elsewhere of ["https://evil.test/reset-password", "http://localhost:1/reset-password", "not a link"]) {
      expect((await forgot("valerie@example.com", elsewhere)).status).toBe(400);
    }
    expect(resetEmailLinks).toEqual([]);
  });
});

describe("too many tries", () => {
  it("asks someone who keeps getting a password wrong to wait, without locking the owner out elsewhere", async () => {
    const { repository, logIn } = await startApp();
    await repository.createUser("user-valerie", "Valerie");

    expect(new Set(await repeat(10, () => logIn("valerie@example.com", "a guess")))).toEqual(new Set([401]));

    const refused = await logIn("valerie@example.com", VALERIES_PASSWORD);
    expect(refused.status).toBe(429);
    expect((await refused.json()).error).toBe("Too many tries. Please wait 15 minutes and try again.");
    expect((await logIn("someone@example.com", "a guess")).status).toBe(401);
    expect((await logIn("valerie@example.com", VALERIES_PASSWORD, "10.0.0.2")).status).toBe(200);
  });

  it("lets a network make five accounts an hour", async () => {
    const { post } = await startApp();
    const signUp = (network?: string) =>
      post("/api/account/signup", { name: "Valerie", email: "valerie@example.com", password: "a long password" }, network);

    expect(new Set(await repeat(5, () => signUp()))).toEqual(new Set([200]));

    const refused = await signUp();
    expect(refused.status).toBe(429);
    expect((await refused.json()).error).toBe("Too many tries. Please wait an hour and try again.");
    expect((await signUp("10.0.0.2")).status).toBe(200);
  });

  it("does not count a sign-up form that was filled in wrong", async () => {
    const { post } = await startApp();
    await repeat(6, () => post("/api/account/signup", { name: "Valerie", email: "not an email", password: "a long password" }));
    expect((await post("/api/account/signup", { name: "Valerie", email: "valerie@example.com", password: "a long password" })).status).toBe(200);
  });

  it("sends at most three reset emails an hour to one address", async () => {
    const { forgot } = await startApp();

    expect(new Set(await repeat(3, () => forgot("valerie@example.com")))).toEqual(new Set([204]));

    expect((await forgot("valerie@example.com")).status).toBe(429);
    expect((await forgot("mia@example.com")).status).toBe(204);
  });

  it("stops guessing at invite codes after twenty wrong ones, and lets everyone else in", async () => {
    const { repository, previewInvite } = await startApp();
    const valerie = await repository.createUser("user-valerie", "Valerie");
    const { group } = await repository.createGroup("Chicago trip", valerie);

    expect(new Set(await repeat(20, () => previewInvite("wrongcode")))).toEqual(new Set([404]));

    expect((await previewInvite(group.inviteCode)).status).toBe(429);
    expect((await previewInvite(group.inviteCode, "10.0.0.2")).status).toBe(200);
  });

  it("does not count a right invite code as a guess", async () => {
    const { repository, previewInvite } = await startApp();
    const valerie = await repository.createUser("user-valerie", "Valerie");
    const { group } = await repository.createGroup("Chicago trip", valerie);
    expect(new Set(await repeat(25, () => previewInvite(group.inviteCode)))).toEqual(new Set([200]));
  });
});
