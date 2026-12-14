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

test("InfinitePay — Conformidade Total com a Documentação Oficial (api.checkout.infinitepay.io)", async (t) => {
  await t.test("1. Endpoints oficiais e validação de URL pública do webhook", () => {
    assert.equal(infiniteMod.INFINITEPAY_LINKS_URL, "https://api.checkout.infinitepay.io/links");
    assert.equal(
      infiniteMod.INFINITEPAY_PAYMENT_CHECK_URL,
      "https://api.checkout.infinitepay.io/payment_check"
    );

    assert.equal(infiniteMod.isPublicWebhookUrl("http://localhost:3000/api/webhooks/payments/infinitepay"), false);
    assert.equal(infiniteMod.isPublicWebhookUrl("http://127.0.0.1:3000/webhook"), false);
    assert.equal(infiniteMod.isPublicWebhookUrl("http://meuconsultorio.com.br/webhook"), false);
    assert.equal(
      infiniteMod.isPublicWebhookUrl("https://meuconsultorio.com.br/api/webhooks/payments/infinitepay"),
      true
    );
  });

  await t.test("2. Modo simples (apenas handle): payload oficial e proteção contra localhost webhook_url", async () => {
    const provider = new infiniteMod.InfinitePayProvider();
    const calls = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      calls.push({ url, init, body: JSON.parse(init.body) });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          url: "https://checkout.infinitepay.io/kelvynkhrystian/abc123",
          slug: "abc123",
        }),
      };
    };

    try {
      // 2a. Com localhost webhook_url -> omite webhook_url para evitar rejeição
      const resLocal = await provider.createPayment(
        {
          paymentId: "pay_order_123",
          patient: {
            id: "pat_1",
            fullName: "Maria Silva",
            email: "maria@exemplo.com",
            phone: "98991054292",
          },
          amountCents: 18000,
          description: "Psicoterapia Individual",
          returnUrl: "https://consultorio.com.br/paciente/financeiro",
        },
        { handle: "$kelvynkhrystian" },
        "PRODUCTION",
        "http://localhost:3000/api/webhooks/payments/infinitepay"
      );

      assert.equal(resLocal.success, true);
      assert.equal(calls[0].url, "https://api.checkout.infinitepay.io/links");
      assert.equal(calls[0].body.handle, "kelvynkhrystian");
      assert.deepEqual(calls[0].body.items, [
        { description: "Psicoterapia Individual", price: 18000, quantity: 1 },
      ]);
      assert.equal(calls[0].body.order_nsu, "pay_order_123");
      assert.equal(calls[0].body.webhook_url, undefined);
      assert.equal(calls[0].body.options, undefined);
      assert.equal(calls[0].body.customer.phone_number, "+5598991054292");

      // 2b. Com URL pública HTTPS -> envia webhook_url normalmente
      await provider.createPayment(
        {
          paymentId: "pay_order_456",
          patient: {
            id: "pat_1",
            fullName: "Maria Silva",
            email: "maria@exemplo.com",
            phone: "98991054292",
          },
          amountCents: 15000,
          description: "Sessão Online",
          returnUrl: "https://consultorio.com.br/paciente/financeiro",
        },
        { handle: "kelvynkhrystian" },
        "PRODUCTION",
        "https://consultorio.com.br/api/webhooks/payments/infinitepay"
      );
      assert.equal(
        calls[1].body.webhook_url,
        "https://consultorio.com.br/api/webhooks/payments/infinitepay"
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  await t.test("3. Modo avançado (X-Api-Key sem handle obrigatório + bloco options)", async () => {
    const provider = new infiniteMod.InfinitePayProvider();
    const calls = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      calls.push({ url, init, body: JSON.parse(init.body) });
      return {
        ok: true,
        status: 200,
        json: async () => ({ url: "https://checkout.infinitepay.io/link/xyz", slug: "xyz" }),
      };
    };

    try {
      await provider.createPayment(
        {
          paymentId: "pay_adv_1",
          patient: {
            id: "pat_2",
            fullName: "João Souza",
            email: "joao@exemplo.com",
            phone: "11999887766",
          },
          amountCents: 20000,
          description: "Avaliação Psicológica",
        },
        {
          apiKey: "inf_live_secret_key",
          assuredInstallments: 3,
          singlePayment: true,
          pixDiscountPercent: 5,
          creditCardDiscountPercent: 2.5,
        },
        "PRODUCTION",
        "https://consultorio.com.br/api/webhooks/payments/infinitepay"
      );

      assert.equal(calls[0].init.headers["X-Api-Key"], "inf_live_secret_key");
      assert.equal(calls[0].body.handle, undefined, "Com X-Api-Key não exige handle no body");
      assert.deepEqual(calls[0].body.options, {
        payment_methods_enabled: ["credit_card", "pix"],
        single_payment: true,
        assured_installments: 3,
        discounts: { pix: 5, credit_card: 2.5 },
      });
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  await t.test("4. Webhook + /payment_check autoritativo e retorno HTTP 400 em erro", async () => {
    const provider = new infiniteMod.InfinitePayProvider();
    const calls = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          paid: true,
          amount: 18000,
          paid_amount: 18000,
          installments: 1,
          capture_method: "pix",
        }),
      };
    };

    try {
      const event = await provider.verifyWebhook(
        JSON.stringify({
          invoice_slug: "abc123",
          amount: 18000,
          paid_amount: 18000,
          installments: 1,
          capture_method: "pix",
          transaction_nsu: "tx-uuid-999",
          order_nsu: "pay_order_123",
          receipt_url: "https://comprovante.infinitepay.io/123",
        }),
        {},
        { handle: "kelvynkhrystian" }
      );

      assert.equal(calls[0].url, "https://api.checkout.infinitepay.io/payment_check");
      assert.deepEqual(calls[0].body, {
        handle: "kelvynkhrystian",
        order_nsu: "pay_order_123",
        transaction_nsu: "tx-uuid-999",
        slug: "abc123",
      });
      assert.equal(event.handled, true);
      assert.equal(event.newStatus, "APPROVED");
      assert.equal(event.paymentId, "pay_order_123");
      assert.equal(event.gatewayPaymentId, "tx-uuid-999");
    } finally {
      globalThis.fetch = origFetch;
    }

    // Verifica que a rota de webhook responde 400 em falha da InfinitePay e que confirm-return existe
    const webhookRoute = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/webhooks/payments/[provider]/route.ts"),
      "utf-8"
    );
    assert.match(webhookRoute, /providerKey === "INFINITEPAY" && !result\.success/);
    assert.match(webhookRoute, /status:\s*400/);

    const confirmReturnRoute = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/payments/infinitepay/confirm-return/route.ts"),
      "utf-8"
    );
    assert.match(confirmReturnRoute, /getSession\(\)/);
    assert.match(confirmReturnRoute, /checkPaymentStatus/);
  });

  await t.test("5. UI da InfinitePay está simplificada (sem x-webhook-secret e com avançadas colapsáveis)", () => {
    const formCode = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/integrations/payment-provider-form.tsx"),
      "utf-8"
    );
    assert.match(formCode, /Sua InfiniteTag \(sem o símbolo \$\)/);
    assert.match(formCode, /Opções Avançadas \(Opcional — requer API Key\)/);
    assert.match(formCode, /Confirmação Automática Configurada \(Zero Setup de Webhook\)/);
    assert.doesNotMatch(
      formCode,
      /Segredo Opcional de Webhook \(x-webhook-secret\)/,
      "Campo x-webhook-secret não existe na doc oficial da InfinitePay e deve estar removido da UI"
    );
  });
});
