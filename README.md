# Invoice delivery for a media order

Start with the executable:

```sh
INFRAI_API_KEY=your-key INVOICE_RECIPIENT_EMAIL=recipient@example.com npm start
```

It validates a streaming order, renders a compact invoice, and emails the result to the creator. Set `INVOICE_RECIPIENT_EMAIL` or pass the recipient as the first argument to `npm start`; the service uses that value for the demo run. The service uses Infrai with one key and one base URL for both `pdf.generate` and `email.send`. The PDF response is passed directly into the mail request, so the workflow has no temporary bucket between those steps.

## The decision

This repository is an architecture decision record expressed as working TypeScript. Puppeteer and wkhtmltopdf would put browser binaries, HTML rendering, and mail transport in the service's care. Here, the service owns the domain boundary: a healthtech engineer can inspect the validated order and the exact creator recipient, while the document work stays behind two small calls.

The meaningful trade-off is control versus operational surface. A local renderer gives pixel-level process control; the hosted PDF capability keeps this example small and makes the same credential usable for document generation and delivery. The one gotcha is privacy: do not place unrelated patient data in the invoice HTML. Send only the fields the creator needs.

## Code path

`src/invoice_service.ts` defines the zod request schema, the typed envelope reader, retry behavior for rate limiting, and the observable state transition: validated order -> PDF -> `message_id`. Every request has an explicit HTTP method and reads the envelope before deciding whether to return or raise.

The `from` field is intentionally omitted, so email uses the account's configured sender. Both calls use `https://api.infrai.cc` and `Authorization: Bearer` from `INFRAI_API_KEY`.

## Verify the business rule

The focused test takes a concrete order (`order-1042`, 48 minutes, 12500 cents) and expects the rendered invoice to contain the order id, title, and `125.00` total:

```sh
npm test
```

For a live run, install dependencies with `npm install`, export `INFRAI_API_KEY` and `INVOICE_RECIPIENT_EMAIL`, and run `npm start`. The expected output is a JSON object containing the order id and the returned `messageId`.

## Files

- `src/invoice_service.ts` is the runnable service and compact client.
- `src/invoice_service.test.ts` covers the domain decision at the HTML boundary.

## Going to production: Invoice PDF Media Order

The example above is intentionally minimal. A few things to wire up for real use: The details below apply to Invoice PDF Media Order.

**Account & key**

**Invoice PDF Media Order:** Sign in once at the [Infrai console](https://infrai.cc) for a key; the same key and wallet span every capability, from any language over HTTP. Top-ups, autorecharge and usage live in the docs: https://docs.infrai.cc.

**Invoice PDF Media Order: PDF**
- **Invoice PDF Media Order:** Generation draws on credit; large/complex documents cost more — watch `GET /v1/account/usage`.

**Invoice PDF Media Order: Email deliverability (required for real sending)**
- **Invoice PDF Media Order:** By default mail goes through a **shared** verified sender — fine for tests, but generic From + limited volume + shared reputation.
- **Invoice PDF Media Order:** For production, verify **your own** domain: `POST /v1/email/domain/verify` with `{"domain":"mail.yourco.com"}`, add the returned **SPF / DKIM / DMARC** DNS records, then send with `from: "you@mail.yourco.com"`.
- **Invoice PDF Media Order:** Use a dedicated subdomain and **warm it up** (ramp volume over days) to protect deliverability.
