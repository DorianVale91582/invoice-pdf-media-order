import test from "node:test";
import assert from "node:assert/strict";
import { invoiceHtml } from "./invoice_service.ts";

test("the invoice decision keeps creator delivery tied to the media order", () => {
  const html = invoiceHtml({ orderId: "order-1042", creatorEmail: "creator@example.com", creatorName: "A. Chen", title: "Sleep study stream", minutes: 48, totalCents: 12500 });
  assert.match(html, /order-1042/);
  assert.match(html, /125\.00/);
  assert.match(html, /Sleep study stream/);
});
