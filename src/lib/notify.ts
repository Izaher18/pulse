export type IncidentAlert = {
  monitorName: string;
  monitorUrl: string;
  cause: string;
  openedAt: Date;
};

function slackWebhookUrl(): string | undefined {
  const value = process.env.SLACK_WEBHOOK_URL?.trim();
  return value || undefined;
}

function resendConfig():
  | { apiKey: string; to: string; from: string }
  | undefined {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const to = process.env.ALERT_EMAIL?.trim();
  const from =
    process.env.ALERT_EMAIL_FROM?.trim() || "Pulse <onboarding@resend.dev>";

  if (!apiKey || !to) {
    return undefined;
  }

  return { apiKey, to, from };
}

async function postSlack(alert: IncidentAlert): Promise<void> {
  const webhook = slackWebhookUrl();
  if (!webhook) return;

  const text = `Pulse incident: *${alert.monitorName}* is down\n${alert.monitorUrl}\nCause: ${alert.cause}\nOpened: ${alert.openedAt.toISOString()}`;

  const response = await fetch(webhook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });

  if (!response.ok) {
    throw new Error(`Slack webhook failed with ${response.status}`);
  }
}

async function postEmail(alert: IncidentAlert): Promise<void> {
  const config = resendConfig();
  if (!config) return;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: config.from,
      to: [config.to],
      subject: `[Pulse] ${alert.monitorName} is down`,
      text: [
        `${alert.monitorName} opened an incident.`,
        `URL: ${alert.monitorUrl}`,
        `Cause: ${alert.cause}`,
        `Opened: ${alert.openedAt.toISOString()}`,
      ].join("\n"),
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Resend email failed with ${response.status}: ${body}`);
  }
}

/** Fire-and-forget friendly: logs failures, never throws to callers. */
export async function notifyIncidentOpened(
  alert: IncidentAlert,
): Promise<void> {
  const tasks: Promise<void>[] = [];

  if (slackWebhookUrl()) {
    tasks.push(postSlack(alert));
  }
  if (resendConfig()) {
    tasks.push(postEmail(alert));
  }

  if (tasks.length === 0) {
    return;
  }

  const results = await Promise.allSettled(tasks);
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("[pulse] incident alert failed", result.reason);
    }
  }
}
