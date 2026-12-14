const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const ts = require("typescript");

function createTsLoader() {
  const cache = new Map();
  const rootDir = process.cwd();

  function resolveTsFile(fromFile, specifier) {
    let basePath;
    if (specifier.startsWith("@/")) {
      basePath = path.join(rootDir, "src", specifier.slice(2));
    } else if (specifier.startsWith(".")) {
      basePath = path.resolve(path.dirname(fromFile), specifier);
    } else {
      return null;
    }

    const candidates = [
      basePath,
      `${basePath}.ts`,
      `${basePath}.tsx`,
      path.join(basePath, "index.ts"),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
    return null;
  }

  function loadModule(absFile) {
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
      const resolved = resolveTsFile(absFile, specifier);
      if (resolved) return loadModule(resolved);
      return require(specifier);
    };

    const fn = new Function("require", "module", "exports", "__filename", "__dirname", transpiled.outputText);
    fn(localRequire, mod, mod.exports, absFile, path.dirname(absFile));
    return mod.exports;
  }

  return loadModule;
}

const loadTs = createTsLoader();
const pixBrCode = loadTs(path.join(process.cwd(), "src", "lib", "payments", "pix-brcode.ts"));
const { PixDirectProvider } = loadTs(
  path.join(process.cwd(), "src", "lib", "payments", "providers", "pix-direct.ts")
);
const { InfinitePayProvider } = loadTs(
  path.join(process.cwd(), "src", "lib", "payments", "providers", "infinitepay.ts")
);
const { MercadoPagoProvider } = loadTs(
  path.join(process.cwd(), "src", "lib", "payments", "providers", "mercado-pago.ts")
);
const { PagBankProvider } = loadTs(
  path.join(process.cwd(), "src", "lib", "payments", "providers", "pagbank.ts")
);

test("1. Pix BR Code EMVCo: validação de chaves (CPF, CNPJ, E-mail, Telefone, EVP) e CRC16-CCITT", async () => {
  const emailVal = pixBrCode.validatePixKey("contato@consultorio.com.br");
  assert.equal(emailVal.valid, true);
  assert.equal(emailVal.keyType, "EMAIL");

  const phoneVal = pixBrCode.validatePixKey("+5511998877665");
  assert.equal(phoneVal.valid, true);
  assert.equal(phoneVal.keyType, "PHONE");

  const phoneFormatted = pixBrCode.validatePixKey("(11) 99887-7665");
  assert.equal(phoneFormatted.valid, true);
  assert.equal(phoneFormatted.normalizedKey, "+5511998877665");

  assert.equal(pixBrCode.validatePixKey("12345678909").valid, true);
  assert.equal(pixBrCode.validatePixKey("12345678000199").valid, true);

  assert.equal(
    pixBrCode.validatePixKey("123e4567-e89b-12d3-a456-426614174000").valid,
    true
  );
  assert.equal(pixBrCode.validatePixKey("chave-invalida").valid, false);

  const brcode = pixBrCode.buildPixBrCode({
    pixKey: "contato@consultorio.com.br",
    merchantName: "Consultório Dr. Rômulo",
    merchantCity: "São Paulo",
    amountCents: 18000,
    txid: "PSI12345",
  });

  assert.ok(brcode.startsWith("000201"), "BR Code deve iniciar com 000201");
  assert.ok(brcode.includes("br.gov.bcb.pix"), "BR Code deve conter GUI oficial do Banco Central");
  assert.ok(brcode.includes("5303986"), "BR Code deve usar moeda BRL (986)");
  assert.ok(brcode.includes("5406180.00"), "BR Code deve embutir valor exato 180.00");
  assert.ok(brcode.includes("5802BR"), "BR Code deve definir país BR");
  assert.ok(brcode.includes("SAO PAULO"), "Cidade deve ser sanitizada para ASCII maiúsculo");

  const withoutCrc = brcode.slice(0, -4);
  const embeddedCrc = brcode.slice(-4);
  assert.equal(embeddedCrc, pixBrCode.computePixCrc16(withoutCrc), "CRC16-CCITT deve bater com o payload");

  const qrDataUrl = await pixBrCode.generatePixQrDataUrl(brcode);
  assert.ok(qrDataUrl.startsWith("data:image/png;base64,"), "QR Code gerado deve ser PNG real em base64");
});

test("2. PixDirectProvider (Taxa 0%): validação de chave e emissão de QR Code EMVCo", async () => {
  const provider = new PixDirectProvider();

  const invalidRes = await provider.testConnection(
    { pixKey: "nao-e-chave", merchantName: "Clinica", merchantCity: "SP" },
    "PRODUCTION"
  );
  assert.equal(invalidRes.success, false);

  const validRes = await provider.testConnection(
    {
      pixKey: "contato@consultorioteste.com.br",
      merchantName: "CONSULTORIO PSI TESTE",
      merchantCity: "SAO PAULO",
      bankName: "Nubank",
    },
    "PRODUCTION"
  );
  assert.equal(validRes.success, true);

  const payment = await provider.createPayment(
    {
      paymentId: "pay_pix_direct_001",
      patient: {
        id: "pat_1",
        fullName: "Paciente Teste",
        email: "paciente@teste.com",
        phone: "11999999999",
      },
      amountCents: 22000,
      description: "Primeira Sessão",
    },
    {
      pixKey: "contato@consultorioteste.com.br",
      merchantName: "CONSULTORIO PSI TESTE",
      merchantCity: "SAO PAULO",
      bankName: "Qualquer Banco",
    },
    "PRODUCTION",
    ""
  );

  assert.equal(payment.success, true);
  assert.ok(payment.pixQrCode && payment.pixQrCode.includes("br.gov.bcb.pix"));
  assert.ok(
    payment.pixQrCodeBase64 &&
      (payment.pixQrCodeBase64.startsWith("data:image/png;base64,iVBORw") ||
        payment.pixQrCodeBase64.startsWith("iVBORw")),
    "Deve conter PNG base64 real"
  );
  assert.ok(payment.instructions && payment.instructions.toLowerCase().includes("pix"));
});

test("3. InfinitePayProvider: Sandbox, geração de link + QR Code e proteção de webhook", async () => {
  const provider = new InfinitePayProvider();

  const missingHandle = await provider.testConnection({ handle: "" }, "SANDBOX");
  assert.equal(missingHandle.success, false);

  const okSandbox = await provider.testConnection({ handle: "mock_consultorio_teste" }, "SANDBOX");
  assert.equal(okSandbox.success, true);

  const created = await provider.createPayment(
    {
      paymentId: "pay_inf_001",
      patient: {
        id: "pat_1",
        fullName: "Paciente Teste",
        email: "paciente@teste.com",
        phone: "11999999999",
      },
      amountCents: 18000,
      description: "Psicoterapia Individual",
      returnUrl: "http://localhost:3000/agendar",
    },
    { handle: "mock_consultorio_teste" },
    "SANDBOX",
    "http://localhost:3000/api/webhooks/payments/infinitepay"
  );

  assert.equal(created.success, true);
  assert.ok(created.checkoutUrl && created.checkoutUrl.includes("infinitepay.io"));
  assert.ok(
    created.pixQrCodeBase64 &&
      (created.pixQrCodeBase64.startsWith("data:image/png;base64,iVBORw") ||
        created.pixQrCodeBase64.startsWith("iVBORw"))
  );

  // Rejeita segredo incorreto no webhook
  const badWebhook = await provider.verifyWebhook(
    JSON.stringify({ order_nsu: "pay_inf_001", transaction_nsu: "tx_1", paid: true }),
    { "x-webhook-secret": "errado" },
    { handle: "mock_consultorio_teste", webhookSecret: "segredo-correto" }
  );
  assert.equal(badWebhook.handled, false);

  // Aprova com segredo correto em modo mock
  const goodWebhook = await provider.verifyWebhook(
    JSON.stringify({ order_nsu: "pay_inf_001", transaction_nsu: "tx_1", paid: true }),
    { "x-webhook-secret": "segredo-correto" },
    { handle: "mock_consultorio_teste", webhookSecret: "segredo-correto" }
  );
  assert.equal(goodWebhook.handled, true);
  assert.equal(goodWebhook.newStatus, "APPROVED");
});

test("4. MercadoPagoProvider e PagBankProvider: Checkout Pro/PagBank, QR PNG e assinatura de webhook", async () => {
  const mp = new MercadoPagoProvider();
  const mpCheckout = await mp.createPayment(
    {
      paymentId: "pay_mp_001",
      patient: { id: "p1", fullName: "Ana Paula", email: "ana@teste.com", phone: "11988887777" },
      amountCents: 18000,
      description: "Sessão Online",
    },
    { accessToken: "mock_mp_sandbox_test", checkoutMode: "CHECKOUT" },
    "SANDBOX",
    "http://localhost:3000/api/webhooks/payments/mercadopago"
  );
  assert.equal(mpCheckout.success, true);
  assert.ok(mpCheckout.checkoutUrl && mpCheckout.checkoutUrl.includes("mercadopago"));
  assert.ok(
    mpCheckout.pixQrCodeBase64 &&
      (mpCheckout.pixQrCodeBase64.startsWith("data:image/png;base64,iVBORw") ||
        mpCheckout.pixQrCodeBase64.startsWith("iVBORw"))
  );

  // Assinatura x-signature inválida no Mercado Pago deve ser rejeitada
  const mpForged = await mp.verifyWebhook(
    JSON.stringify({ id: "evt_1", type: "payment", data: { id: "999" } }),
    { "x-signature": "ts=1700000000,v1=0000deadbeef", "x-request-id": "req-1" },
    { accessToken: "APP_USR-123", webhookSecret: "mp_secret_key" }
  );
  assert.equal(mpForged.handled, false);

  // Assinatura HMAC-SHA256 válida deve passar da verificação criptográfica
  const manifest = "id:999;request-id:req-1;ts:1700000000;";
  const validHmac = crypto.createHmac("sha256", "mp_secret_key").update(manifest).digest("hex");
  const mpSignedMock = await mp.verifyWebhook(
    JSON.stringify({ id: "evt_2", type: "payment", data: { id: "999" }, status: "approved", external_reference: "pay_mp_001" }),
    { "x-signature": `ts=1700000000,v1=${validHmac}`, "x-request-id": "req-1" },
    { accessToken: "mock_mp_sandbox_test", webhookSecret: "mp_secret_key" }
  );
  assert.equal(mpSignedMock.handled, true);
  assert.equal(mpSignedMock.newStatus, "APPROVED");

  const pb = new PagBankProvider();
  const pbCheckout = await pb.createPayment(
    {
      paymentId: "pay_pb_001",
      patient: { id: "p1", fullName: "Ana Paula", email: "ana@teste.com", phone: "11988887777" },
      amountCents: 18000,
      description: "Sessão Online",
    },
    { token: "mock_pagbank_sandbox_test", checkoutMode: "CHECKOUT" },
    "SANDBOX",
    "http://localhost:3000/api/webhooks/payments/pagbank"
  );
  assert.equal(pbCheckout.success, true);
  assert.ok(pbCheckout.checkoutUrl && pbCheckout.checkoutUrl.includes("pagbank"));
  assert.ok(
    pbCheckout.pixQrCodeBase64 &&
      (pbCheckout.pixQrCodeBase64.startsWith("data:image/png;base64,iVBORw") ||
        pbCheckout.pixQrCodeBase64.startsWith("iVBORw"))
  );

  // Assinatura x-authenticity-token inválida no PagBank deve ser rejeitada
  const rawPbBody = JSON.stringify({ id: "ORDE_1", reference_id: "pay_pb_001", charges: [{ status: "PAID" }] });
  const pbForged = await pb.verifyWebhook(
    rawPbBody,
    { "x-authenticity-token": "assinatura-forjada" },
    { token: "tok_real_123", webhookSecret: "segredo_pb" }
  );
  assert.equal(pbForged.handled, false);

  const validPbSig = crypto.createHash("sha256").update(`segredo_pb-${rawPbBody}`).digest("hex");
  const pbSigned = await pb.verifyWebhook(
    rawPbBody,
    { "x-authenticity-token": validPbSig },
    { token: "tok_real_123", webhookSecret: "segredo_pb" }
  );
  assert.equal(pbSigned.handled, true);
  assert.equal(pbSigned.newStatus, "APPROVED");
});

test("5. Auditoria de Vídeo e Google Meet: OAuth CSRF state, refresh_token, gating da sala e anti-SSRF", () => {
  const authSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/admin/integrations/google/auth/route.ts"),
    "utf8"
  );
  assert.ok(authSrc.includes("signScopedToken"), "Google OAuth auth deve assinar state anti-CSRF");
  assert.ok(authSrc.includes("google_oauth_state"), "State deve usar propósito isolado google_oauth_state");
  assert.ok(authSrc.includes("resolveGoogleRedirectUri"), "Auth deve usar resolveGoogleRedirectUri dinâmico");

  const cbSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/admin/integrations/google/callback/route.ts"),
    "utf8"
  );
  assert.ok(cbSrc.includes("requireAdmin"), "Google OAuth callback deve exigir sessão ADMIN");
  assert.ok(cbSrc.includes("verifyScopedToken"), "Callback deve validar state assinado");
  assert.ok(cbSrc.includes("verifiedState.adminId !== session.userId"), "Callback deve validar titularidade do state anti-CSRF");
  assert.ok(cbSrc.includes("!effectiveRefreshToken"), "Callback deve validar ausência de refresh_token");
  assert.ok(cbSrc.includes("/admin/integracoes?tab=consultas") && cbSrc.includes("google_connected=1"), "Callback deve redirecionar para Consultas Virtuais em Integrações");

  const calSrc = fs.readFileSync(path.join(process.cwd(), "src/lib/google-calendar.ts"), "utf8");
  assert.ok(calSrc.includes("process.env.GOOGLE_CLIENT_ID"), "Refresh de token deve suportar fallback do .env");
  assert.ok(calSrc.includes("invalid_grant"), "Só deve marcar REVOKED quando erro for invalid_grant");
  assert.ok(calSrc.includes("America/Sao_Paulo"), "Fuso padrão de eventos Google Meet deve ser America/Sao_Paulo");

  const vmSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/virtual-meeting/[token]/route.ts"),
    "utf8"
  );
  assert.ok(
    vmSrc.includes("access.canEnter ?") && vmSrc.includes("rawMeetingUrl: access.canEnter"),
    "Sala virtual não pode vazar rawMeetingUrl antes de canEnter === true"
  );

  const jitsiSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/admin/video-providers/jitsi/test/route.ts"),
    "utf8"
  );
  assert.ok(
    jitsiSrc.includes("anti-SSRF") && jitsiSrc.includes("192\\.168\\."),
    "Teste Jitsi deve bloquear hosts privados/localhost (anti-SSRF)"
  );
  assert.ok(
    jitsiSrc.includes("res.status >= 400"),
    "Teste Jitsi deve rejeitar respostas HTTP 4xx/5xx"
  );

  const vpSrc = fs.readFileSync(path.join(process.cwd(), "src/lib/video-provider.ts"), "utf8");
  assert.ok(vpSrc.includes("randomBytes"), "Provisionamento de vídeo deve usar crypto.randomBytes");
  assert.ok(!vpSrc.includes("Math.random"), "Provisionamento de vídeo não deve usar Math.random");
});
