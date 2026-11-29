import { z } from "zod";

const orderSchema = z.object({
  orderId: z.string().min(1),
  creatorEmail: z.string().email(),
  creatorName: z.string().min(1),
  title: z.string().min(1),
  minutes: z.number().positive(),
  totalCents: z.number().int().nonnegative(),
});

export type MediaOrder = z.infer<typeof orderSchema>;
type Envelope<T> = { ok: boolean; data?: T; error?: { code?: string; message?: string }; metadata?: unknown };

export class InfraiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "InfraiError";
    this.code = code;
    this.status = status;
  }
}

class InfraiClient {
  private key: string;
  private baseUrl = "https://api.infrai.cc";
  constructor(key: string) { this.key = key; }

  async request<T>(path: string, body: Record<string, unknown>): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const env = await response.json() as Envelope<T>;
      if (!env.ok) {
        const error = env.error ?? { code: "REQUEST_REJECTED", message: "Request rejected" };
        if (response.status === 429 && attempt < 2) {
          const retryAfter = Number(response.headers.get("Retry-After") ?? "1");
          await new Promise((resolve) => setTimeout(resolve, Math.max(1, retryAfter) * 1000 * 2 ** attempt));
          continue;
        }
        throw new InfraiError(error.code ?? "REQUEST_REJECTED", error.message ?? "Request rejected", response.status);
      }
      if (response.status >= 500) throw new InfraiError("SERVER_RESPONSE", "Service response was not accepted", response.status);
      return env.data as T;
    }
    throw new InfraiError("RETRY_EXHAUSTED", "Request could not be completed", 429);
  }

  async generatePdf(html: string): Promise<{ pdf: string }> {
    return this.request("/v1/pdf/generate", { html, page_size: "A4", orientation: "portrait", store: false });
  }

  async sendEmail(to: string, subject: string, html: string): Promise<{ message_id: string }> {
    return this.request("/v1/email/send", { to, subject, html });
  }
}

export const infrai = {
  pdf: { generate: (client: InfraiClient, html: string) => client.generatePdf(html) },
  email: { send: (client: InfraiClient, to: string, subject: string, html: string) => client.sendEmail(to, subject, html) },
};

export function invoiceHtml(order: MediaOrder): string {
  return `<h1>Media invoice ${order.orderId}</h1><p>Creator: ${order.creatorName}</p><p>Title: ${order.title}</p><p>Stream minutes: ${order.minutes}</p><p>Total: ${(order.totalCents / 100).toFixed(2)}</p>`;
}

export async function deliverInvoice(orderInput: unknown, key = process.env.INFRAI_API_KEY): Promise<{ messageId: string; orderId: string }> {
  const order = orderSchema.parse(orderInput);
  if (!key) throw new Error("INFRAI_API_KEY is required");
  const client = new InfraiClient(key);
  const pdf = await infrai.pdf.generate(client, invoiceHtml(order));
  const email = await infrai.email.send(client, order.creatorEmail, `Invoice ${order.orderId}`, `<p>Your invoice is attached.</p><p>${pdf.pdf}</p>`);
  return { messageId: email.message_id, orderId: order.orderId };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const sample: MediaOrder = { orderId: "order-1042", creatorEmail: "creator@example.com", creatorName: "A. Chen", title: "Sleep study stream", minutes: 48, totalCents: 12500 };
  const recipient = process.argv[2] ?? process.env.INVOICE_RECIPIENT_EMAIL;
  const order = recipient ? { ...sample, creatorEmail: z.string().email().parse(recipient) } : sample;
  deliverInvoice(order).then((result) => console.log(JSON.stringify(result))).catch((error: Error) => { console.error(error.message); process.exitCode = 1; });
}
