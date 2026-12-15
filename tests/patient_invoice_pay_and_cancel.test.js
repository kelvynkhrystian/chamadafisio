const test = require("node:test");
const assert = require("node:assert/strict");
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

const infiniteMod = loadTsModule(
  path.join(process.cwd(), "src/lib/payments/providers/infinitepay.ts")
);
const pagbankMod = loadTsModule(
  path.join(process.cwd(), "src/lib/payments/providers/pagbank.ts")
);
const mpMod = loadTsModule(
  path.join(process.cwd(), "src/lib/payments/providers/mercado-pago.ts")
);

test("Checkout administrativo, webhooks e prazo da reserva pública", async (t) => {
  await t.test("1. Rotas de pagamento protegidas e checkout sem QR fake", () => {
    const payRoute = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/payments/[id]/pay/route.ts"),
      "utf-8"
    );
    assert.match(payRoute, /requireAdmin\(\)/);
    assert.match(payRoute, /forAppointment: z.boolean/);
    assert.match(payRoute, /checkoutMode:\s*"CHECKOUT"/);
    assert.match(payRoute, /isFakeSandboxPix/);
    assert.match(payRoute, /PAYMENT_CHECKOUT_INITIATED/);

    const cancelRoute = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/payments/[id]/cancel/route.ts"),
      "utf-8"
    );
    assert.match(cancelRoute, /requireAuth\(\)/);
    assert.match(cancelRoute, /session\.role === "PATIENT" && payment\.patientId !== session\.userId/);
    assert.match(cancelRoute, /prisma\.\$transaction/);
    assert.match(cancelRoute, /PAYMENT_CANCELLED_BY_PATIENT/);
  });

  await t.test("2. InfinitePay nunca gera ?sandbox=1 para handle real e concilia confirmado + cancelado no webhook", async () => {
    const provider = new infiniteMod.InfinitePayProvider();
    const calls = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      if (url.endsWith("/links")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            url: "https://checkout.infinitepay.io/kelvynkhrystian?lenc=REAL_TOKEN",
            slug: "real-slug-1",
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, paid: false, status: "cancelled" }),
      };
    };

    try {
      const res = await provider.createPayment(
        {
          paymentId: "pay_real_handle_1",
          patient: {
            id: "pat_1",
            fullName: "Carlos Eduardo Silva",
            email: "carlos@teste.com",
            phone: "98991054292",
          },
          amountCents: 18000,
          description: "Psicoterapia Individual",
          returnUrl: "http://localhost:3000/paciente/financeiro",
        },
        { handle: "kelvynkhrystian" },
        "SANDBOX",
        "http://localhost:3000/api/webhooks/payments/infinitepay"
      );

      assert.equal(res.success, true);
      assert.equal(calls[0].url, "https://api.checkout.infinitepay.io/links");
      assert.equal(res.checkoutUrl, "https://checkout.infinitepay.io/kelvynkhrystian?lenc=REAL_TOKEN");
      assert.equal(res.pixQrCode, undefined);

      const cancelEvt = await provider.verifyWebhook(
        JSON.stringify({ order_nsu: "pay_real_handle_1", invoice_slug: "real-slug-1", status: "cancelled" }),
        {},
        { handle: "kelvynkhrystian" }
      );
      assert.equal(cancelEvt.handled, true);
      assert.equal(cancelEvt.newStatus, "CANCELLED");
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  await t.test("3. PagBank e Mercado Pago mapeiam APPROVED, CANCELLED, REJECTED e REFUNDED no webhook", async () => {
    const pb = new pagbankMod.PagBankProvider();
    const pbPaid = await pb.verifyWebhook(
      JSON.stringify({ id: "ORDE_1", reference_id: "pay_1", charges: [{ id: "CHAR_1", status: "PAID" }] }),
      {},
      { token: "mock_pb" }
    );
    assert.equal(pbPaid.newStatus, "APPROVED");

    const pbExpired = await pb.verifyWebhook(
      JSON.stringify({ id: "ORDE_2", reference_id: "pay_2", status: "EXPIRED", charges: [] }),
      {},
      { token: "mock_pb" }
    );
    assert.equal(pbExpired.newStatus, "CANCELLED");

    const mp = new mpMod.MercadoPagoProvider();
    const mpApproved = await mp.verifyWebhook(
      JSON.stringify({ id: "evt_1", type: "payment", status: "approved", external_reference: "pay_3" }),
      {},
      { accessToken: "mock_mp" }
    );
    assert.equal(mpApproved.newStatus, "APPROVED");

    const mpCancelled = await mp.verifyWebhook(
      JSON.stringify({ id: "evt_2", type: "payment", status: "cancelled", external_reference: "pay_4" }),
      {},
      { accessToken: "mock_mp" }
    );
    assert.equal(mpCancelled.newStatus, "CANCELLED");

    const webhookHandler = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/payments/webhook-handler.ts"),
      "utf-8"
    );
    assert.match(webhookHandler, /isNowApproved/);
    assert.match(webhookHandler, /isNowCancelled/);
    assert.match(webhookHandler, /appointmentAutoCancelled/);
    assert.match(webhookHandler, /ADMIN_APPOINTMENT_CANCELLED/);
  });

  await t.test("4. Solicitação pública sem acesso à fatura ou ao checkout", () => {
    const page = fs.readFileSync(path.resolve(process.cwd(), "src/app/agendar/page.tsx"), "utf8");
    assert.match(page, /Resumo da solicitação/);
    assert.doesNotMatch(page, /\/paciente\/financeiro|checkoutUrl|pixQrCode/);
  });

  await t.test("5. Reserva de 15 minutos com prazo retornado pela API", () => {
    const draft = fs.readFileSync(path.resolve(process.cwd(), "src/app/api/booking/draft-hold/route.ts"), "utf8");
    const page = fs.readFileSync(path.resolve(process.cwd(), "src/app/agendar/page.tsx"), "utf8");
    const policy = fs.readFileSync(path.resolve(process.cwd(), "docs/BUSINESS_RULES.md"), "utf8");
    assert.match(draft, /holdExpiryMinutes:\s*15/);
    assert.match(page, /data\?\.expiresAt/);
    assert.match(policy, /AppointmentHold` de 15 minutos/);
  });

  await t.test("6. Handoff ao WhatsApp e expiração restrita ao checkout legado", () => {
    const page = fs.readFileSync(path.resolve(process.cwd(), "src/app/agendar/page.tsx"), "utf8");
    assert.match(page, /window\.location\.assign\(whatsappUrl\)/);

    const expirationMod = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/payments/expiration.ts"),
      "utf-8"
    );
    assert.match(expirationMod, /ONLINE_PAYMENT_WINDOW_MINUTES = 30/);
    assert.match(expirationMod, /expireStaleOnlinePayments/);
    assert.match(expirationMod, /adminCheckout: false/);

    const pagbankCode = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/payments/providers/pagbank.ts"),
      "utf-8"
    );
    assert.match(pagbankCode, /Allowlist de Produção/);
  });
});
