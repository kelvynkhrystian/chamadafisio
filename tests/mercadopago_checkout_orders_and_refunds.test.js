const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTsModule(absFile, cache = new Map()) {
  if (cache.has(absFile)) return cache.get(absFile).exports;
  const mod = { exports: {} };
  cache.set(absFile, mod);

  const source = fs.readFileSync(absFile, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: absFile,
  });

  const localRequire = (specifier) => {
    let basePath = null;
    if (specifier.startsWith("@/")) {
      basePath = path.join(process.cwd(), "src", specifier.slice(2));
    } else if (specifier.startsWith(".")) {
      basePath = path.resolve(path.dirname(absFile), specifier);
    }
    if (basePath) {
      for (const candidate of [basePath, `${basePath}.ts`, `${basePath}.tsx`]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return loadTsModule(candidate, cache);
        }
      }
    }
    return require(specifier);
  };

  const fn = new Function("require", "module", "exports", "__filename", "__dirname", transpiled.outputText);
  fn(localRequire, mod, mod.exports, absFile, path.dirname(absFile));
  return mod.exports;
}

const mpMod = loadTsModule(path.join(process.cwd(), "src/lib/payments/providers/mercado-pago.ts"));

test("Mercado Pago — Checkout Pro Padrão, Proteção Localhost, Orders Webhook, x-signature e Estorno", async (t) => {
  await t.test("1. Padrão usa Checkout Pro (/checkout/preferences) e omite auto_return/notification_url em localhost", async () => {
    const provider = new mpMod.MercadoPagoProvider();
    const calls = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      calls.push({ url, init, body: init?.body ? JSON.parse(init.body) : null });
      return {
        ok: true,
        status: 201,
        json: async () => ({
          id: "99999-pref-uuid-123",
          init_point: "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=99999-pref-uuid-123",
        }),
      };
    };

    try {
      // Sem checkoutMode explícito -> Checkout Pro (Pix + Cartão)
      const resLocal = await provider.createPayment(
        {
          paymentId: "pay_mp_100",
          patient: {
            id: "pat_1",
            fullName: "Lucas Ferreira",
            email: "lucas@exemplo.com",
            phone: "98991054292",
            cpf: "12345678909",
          },
          amountCents: 18000,
          description: "Psicoterapia Individual",
          returnUrl: "http://localhost:3000/paciente/financeiro",
        },
        { accessToken: "APP_USR-live-token-123" },
        "PRODUCTION",
        "http://localhost:3000/api/webhooks/payments/mercadopago"
      );

      assert.equal(resLocal.success, true);
      assert.equal(calls[0].url, "https://api.mercadopago.com/checkout/preferences");
      assert.equal(calls[0].body.auto_return, undefined, "auto_return deve ser omitido em localhost");
      assert.equal(calls[0].body.notification_url, undefined, "notification_url deve ser omitida em localhost");
      assert.equal(calls[0].body.statement_descriptor, "CHAMADA PSI");

      // Em produção HTTPS pública -> envia auto_return e notification_url
      await provider.createPayment(
        {
          paymentId: "pay_mp_101",
          patient: {
            id: "pat_1",
            fullName: "Lucas Ferreira",
            email: "lucas@exemplo.com",
            phone: "98991054292",
          },
          amountCents: 18000,
          description: "Psicoterapia Online",
          returnUrl: "https://consultorio.com.br/paciente/financeiro",
        },
        { accessToken: "APP_USR-live-token-123" },
        "PRODUCTION",
        "https://consultorio.com.br/api/webhooks/payments/mercadopago"
      );

      assert.equal(calls[1].body.auto_return, "approved");
      assert.equal(
        calls[1].body.notification_url,
        "https://consultorio.com.br/api/webhooks/payments/mercadopago"
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  await t.test("2. x-signature HMAC-SHA256 com data.id alfanumérico (Orders API) em minúsculas", async () => {
    const provider = new mpMod.MercadoPagoProvider();
    const secret = "mp_webhook_secret_xyz";
    const orderId = "ORD01JQ4S999ABC";
    const reqId = "req-abc-123";
    const tsVal = "1733000000";

    // Regra oficial: id deve estar em lowercase no manifest
    const manifest = `id:${orderId.toLowerCase()};request-id:${reqId};ts:${tsVal};`;
    const validHmac = crypto.createHmac("sha256", secret).update(manifest).digest("hex");

    const origFetch = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url) => {
      calls.push(url);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: orderId,
          status: "processed",
          external_reference: "pay_mp_order_55",
          transactions: {
            payments: [{ id: "8877665544", status: "processed" }],
          },
        }),
      };
    };

    try {
      const event = await provider.verifyWebhook(
        JSON.stringify({ id: "evt_1", type: "order", action: "order.processed", data: { id: orderId } }),
        {
          "x-signature": `ts=${tsVal},v1=${validHmac}`,
          "x-request-id": reqId,
        },
        { accessToken: "APP_USR-live-token-123", webhookSecret: secret }
      );

      assert.equal(event.handled, true);
      assert.equal(event.newStatus, "APPROVED");
      assert.equal(event.paymentId, "pay_mp_order_55");
      assert.equal(event.gatewayPaymentId, "8877665544");
      assert.ok(calls[0].includes(`/v1/orders/${orderId}`));

      // Assinatura adulterada deve ser rejeitada
      const bad = await provider.verifyWebhook(
        JSON.stringify({ id: "evt_2", type: "order", data: { id: orderId } }),
        {
          "x-signature": `ts=${tsVal},v1=0000000000000000000000000000000000000000000000000000000000000000`,
          "x-request-id": reqId,
        },
        { accessToken: "APP_USR-live-token-123", webhookSecret: secret }
      );
      assert.equal(bad.handled, false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  await t.test("3. processRefund resolve Preference ID via /v1/payments/search e envia X-Idempotency-Key", async () => {
    const provider = new mpMod.MercadoPagoProvider();
    const calls = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      calls.push({ url, headers: init?.headers || {}, body: init?.body ? JSON.parse(init.body) : null });
      if (url.includes("/v1/payments/search")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [{ id: 1234567890, status: "approved" }],
          }),
        };
      }
      if (url.endsWith("/v1/payments/1234567890/refunds")) {
        return {
          ok: true,
          status: 201,
          json: async () => ({ id: 554433, status: "approved" }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };

    try {
      const refRes = await provider.processRefund(
        {
          paymentId: "pay_mp_100",
          gatewayPaymentId: "99999-pref-uuid-123", // Preference ID não numérico
          amountCents: 18000,
          adminUserId: "adm_1",
        },
        { accessToken: "APP_USR-live-token-123" },
        "PRODUCTION"
      );

      assert.equal(refRes.success, true);
      assert.equal(refRes.gatewayRefundId, "554433");
      const refundCall = calls.find((c) => c.url.endsWith("/v1/payments/1234567890/refunds"));
      assert.ok(refundCall, "Deve resolver o ID numérico 1234567890 e chamar /refunds");
      assert.ok(refundCall.headers["X-Idempotency-Key"], "Deve enviar X-Idempotency-Key");
      assert.equal(refundCall.body.amount, 180);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
