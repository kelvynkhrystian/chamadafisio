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

const pagbankMod = loadTsModule(path.join(process.cwd(), "src/lib/payments/providers/pagbank.ts"));

test("Alteração de E-mail Admin, PagBank Checkout v4 e Estorno Automático/Manual", async (t) => {
  await t.test("1. API /api/admin/profile/email valida admin, senha atual, unicidade e atualiza cookie JWT", () => {
    const emailRoute = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/admin/profile/email/route.ts"),
      "utf-8"
    );
    assert.match(emailRoute, /requireAdmin\(\)/);
    assert.match(emailRoute, /verifyPassword\(currentPassword, admin\.passwordHash\)/);
    assert.match(emailRoute, /ADMIN_EMAIL_CHANGED/);
    assert.match(emailRoute, /signToken\(/);
    assert.match(emailRoute, /AUTH_COOKIE_NAME/);

    const configPage = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/admin/configuracoes/page.tsx"),
      "utf-8"
    );
    assert.match(configPage, /Alterar E-mail/);
    assert.match(configPage, /\/api\/admin\/profile\/email/);
    assert.match(configPage, /Senha Atual \(para confirmar\)/);
    assert.match(configPage, /Confirmar Novo E-mail/);
  });

  await t.test("2. PagBank Checkout v4 envia payment_notification_urls, omite DEBIT_CARD e resolve CHAR_ no estorno", async () => {
    const provider = new pagbankMod.PagBankProvider();
    const calls = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      calls.push({ url, method: init?.method || "GET", body: init?.body ? JSON.parse(init.body) : null });
      if (url.endsWith("/checkouts")) {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            id: "CHEC_12345",
            status: "ACTIVE",
            links: [{ rel: "PAY", href: "https://pagamento.pagbank.com.br/pagamento?code=CHEC_12345" }],
          }),
        };
      }
      if (url.includes("/orders/ORDE_999")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: "ORDE_999",
            charges: [{ id: "CHAR_777", status: "PAID" }],
          }),
        };
      }
      if (url.endsWith("/charges/CHAR_777/cancel")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ id: "CHAR_777", status: "CANCELED" }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };

    try {
      const created = await provider.createPayment(
        {
          paymentId: "pay_pb_1",
          patient: {
            id: "pat_1",
            fullName: "Carla Mendes",
            email: "carla@exemplo.com",
            phone: "98991054292",
            cpf: "12345678909",
          },
          amountCents: 18000,
          description: "Psicoterapia Individual",
          returnUrl: "https://consultorio.com.br/paciente/financeiro",
        },
        { token: "pb_live_token_abc", checkoutMode: "CHECKOUT" },
        "PRODUCTION",
        "https://consultorio.com.br/api/webhooks/payments/pagbank"
      );

      assert.equal(created.success, true);
      assert.equal(calls[0].url, "https://api.pagseguro.com/checkouts");
      assert.deepEqual(calls[0].body.payment_methods, [{ type: "PIX" }, { type: "CREDIT_CARD" }]);
      assert.deepEqual(calls[0].body.notification_urls, [
        "https://consultorio.com.br/api/webhooks/payments/pagbank",
      ]);
      assert.deepEqual(calls[0].body.payment_notification_urls, [
        "https://consultorio.com.br/api/webhooks/payments/pagbank",
      ]);

      // Webhook extrai CHAR_ como gatewayPaymentId para permitir estorno automático
      const wh = await provider.verifyWebhook(
        JSON.stringify({
          id: "ORDE_999",
          reference_id: "pay_pb_1",
          charges: [{ id: "CHAR_777", status: "PAID" }],
        }),
        {},
        { token: "pb_live_token_abc" }
      );
      assert.equal(wh.gatewayPaymentId, "CHAR_777");
      assert.equal(wh.newStatus, "APPROVED");

      // Estorno recebendo ORDE_999 resolve CHAR_777 automaticamente e chama /charges/CHAR_777/cancel
      const refRes = await provider.processRefund(
        {
          paymentId: "pay_pb_1",
          gatewayPaymentId: "ORDE_999",
          amountCents: 18000,
          adminUserId: "adm_1",
        },
        { token: "pb_live_token_abc" },
        "PRODUCTION"
      );
      assert.equal(refRes.success, true);
      assert.ok(calls.some((c) => c.url.endsWith("/charges/CHAR_777/cancel")));
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  await t.test("3. Rota de estorno e Financeiro suportam estorno automático e confirmação manual (InfinitePay)", () => {
    const refundRoute = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/payments/[id]/refund/route.ts"),
      "utf-8"
    );
    assert.match(refundRoute, /confirmManualRefund/);
    assert.match(refundRoute, /MANUAL_REQUIRED/);
    assert.match(refundRoute, /requiresManualRefund:\s*true/);

    const finPage = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/admin/financeiro/page.tsx"),
      "utf-8"
    );
    assert.match(finPage, /Estorno pelo aplicativo/);
    assert.match(finPage, /Estorno automático via API/);
    assert.match(finPage, /confirmManualRefund/);
  });
});
