import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { notifyIncidentOpened } from "./notify";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.SLACK_WEBHOOK_URL;
  delete process.env.RESEND_API_KEY;
  delete process.env.ALERT_EMAIL;
  delete process.env.ALERT_EMAIL_FROM;
});

describe("notifyIncidentOpened", () => {
  it("no-ops when alert channels are unset", async () => {
    let called = 0;
    globalThis.fetch = (async () => {
      called += 1;
      return new Response("ok");
    }) as typeof fetch;

    await notifyIncidentOpened({
      monitorName: "API",
      monitorUrl: "https://example.com",
      cause: "timeout",
      openedAt: new Date("2026-11-24T12:00:00.000Z"),
    });

    assert.equal(called, 0);
  });

  it("posts to Slack when webhook is configured", async () => {
    process.env.SLACK_WEBHOOK_URL = "https://hooks.slack.com/test";
    const bodies: string[] = [];

    globalThis.fetch = (async (_url, init) => {
      bodies.push(String(init?.body ?? ""));
      return new Response("ok");
    }) as typeof fetch;

    await notifyIncidentOpened({
      monitorName: "API",
      monitorUrl: "https://example.com",
      cause: "HTTP 500",
      openedAt: new Date("2026-11-24T12:00:00.000Z"),
    });

    assert.equal(bodies.length, 1);
    assert.match(bodies[0], /API/);
    assert.match(bodies[0], /HTTP 500/);
  });
});
