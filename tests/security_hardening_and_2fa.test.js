const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = process.cwd();

/**
 * Compila um arquivo TypeScript da pasta src/ em memória para testes unitários reais.
 */
function loadTsModule(relPath, mockMap = {}) {
  const absPath = path.join(root, relPath);
  const source = fs.readFileSync(absPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: absPath,
  });

  const mod = { exports: {} };
  const customRequire = (specifier) => {
    if (Object.prototype.hasOwnProperty.call(mockMap, specifier)) {
      return mockMap[specifier];
    }
    return require(specifier);
  };

  const fn = new Function("exports", "require", "module", "__filename", "__dirname", outputText);
  fn(mod.exports, customRequire, mod, absPath, path.dirname(absPath));
  return mod.exports;
}

const fileValidation = loadTsModule("src/lib/file-validation.ts");
const authMod = loadTsModule("src/lib/auth.ts", {
  "next/headers": { cookies: async () => ({ get: () => undefined }) },
  "./prisma": { prisma: {} },
  "@prisma/client": { Role: { ADMIN: "ADMIN", PATIENT: "PATIENT" } },
});
const twoFactor = loadTsModule("src/lib/two-factor.ts", {
  "./auth": authMod,
});

// ============================================================================
// 1. VALIDAÇÃO DE ASSINATURA BINÁRIA (MAGIC BYTES) EM UPLOADS PRIVADOS
// ============================================================================
test("1. Magic bytes: aceita arquivos reais válidos (PDF, PNG, JPEG, WebP, DOC, DOCX)", () => {
  const pdfBuf = Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj", "utf8");
  const pdfRes = fileValidation.validatePrivateDocumentMagicBytes(pdfBuf, "application/pdf", "laudo.pdf");
  assert.strictEqual(pdfRes.mimeType, "application/pdf");
  assert.strictEqual(pdfRes.extension, ".pdf");

  const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const pngRes = fileValidation.validatePrivateDocumentMagicBytes(pngBuf, "image/png", "exame.png");
  assert.strictEqual(pngRes.mimeType, "image/png");
  assert.strictEqual(pngRes.extension, ".png");

  const jpgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  const jpgRes = fileValidation.validatePrivateDocumentMagicBytes(jpgBuf, "image/jpeg", "receita.JPG");
  assert.strictEqual(jpgRes.mimeType, "image/jpeg");
  assert.strictEqual(jpgRes.extension, ".jpg");

  const webpBuf = Buffer.from("RIFF\x24\x00\x00\x00WEBPVP8 ", "latin1");
  const webpRes = fileValidation.validatePrivateDocumentMagicBytes(webpBuf, "image/webp", "foto.webp");
  assert.strictEqual(webpRes.mimeType, "image/webp");
  assert.strictEqual(webpRes.extension, ".webp");

  const docBuf = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00]);
  const docRes = fileValidation.validatePrivateDocumentMagicBytes(docBuf, "application/msword", "relatorio.doc");
  assert.strictEqual(docRes.mimeType, "application/msword");
  assert.strictEqual(docRes.extension, ".doc");

  const docxBuf = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from("...word/document.xml...[Content_Types].xml", "utf8"),
  ]);
  const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const docxRes = fileValidation.validatePrivateDocumentMagicBytes(docxBuf, docxMime, "contrato.docx");
  assert.strictEqual(docxRes.mimeType, docxMime);
  assert.strictEqual(docxRes.extension, ".docx");
});

test("2. Magic bytes: bloqueia spoofing de extensão/MIME, arquivos vazios, HTML/JS, EXE e ZIP genérico", () => {
  // Arquivo vazio
  assert.throws(
    () => fileValidation.validatePrivateDocumentMagicBytes(Buffer.alloc(0), "application/pdf", "vazio.pdf"),
    /vazio/i
  );

  // Script HTML/XSS disfarçado de PDF
  const fakePdf = Buffer.from("<html><script>alert('xss')</script></html>", "utf8");
  assert.throws(
    () => fileValidation.validatePrivateDocumentMagicBytes(fakePdf, "application/pdf", "malicioso.pdf"),
    /assinatura binária inválida/i
  );

  // Executável Windows (MZ) disfarçado de imagem
  const fakeImg = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
  assert.throws(
    () => fileValidation.validatePrivateDocumentMagicBytes(fakeImg, "image/png", "trojan.png"),
    /assinatura binária inválida/i
  );

  // Divergência entre conteúdo real (PNG) e Content-Type declarado (PDF)
  const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  assert.throws(
    () => fileValidation.validatePrivateDocumentMagicBytes(pngBuf, "application/pdf", "falso.pdf"),
    /não corresponde ao tipo informado/i
  );

  // ZIP comum sem estrutura OpenXML disfarçado de .docx
  const plainZip = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from("payload.exe", "utf8"),
  ]);
  const docxMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  assert.throws(
    () => fileValidation.validatePrivateDocumentMagicBytes(plainZip, docxMime, "falso.docx"),
    /não corresponde a um documento Word/i
  );
});

// ============================================================================
// 2. BLOQUEIO DO PAGAMENTO SIMULADO EM PRODUÇÃO E VALIDAÇÃO NO UPLOAD
// ============================================================================
test("3. Pagamento simulado bloqueado estritamente em produção e rota /api/booking/confirm protegida", () => {
  assert.strictEqual(fileValidation.isSimulatedPaymentAllowed("production"), false);
  assert.strictEqual(fileValidation.isSimulatedPaymentAllowed("development"), true);
  assert.strictEqual(fileValidation.isSimulatedPaymentAllowed("test"), true);

  const bookingConfirmSrc = fs.readFileSync(
    path.join(root, "src", "app", "api", "booking", "confirm", "route.ts"),
    "utf8"
  );
  assert.ok(
    bookingConfirmSrc.includes("isSimulatedPaymentAllowed"),
    "booking/confirm deve importar e consultar isSimulatedPaymentAllowed()"
  );
  assert.ok(
    bookingConfirmSrc.includes('chosenProvider === "ONLINE_SIMULATED"') &&
      bookingConfirmSrc.includes("status: 403"),
    "booking/confirm deve rejeitar ONLINE_SIMULATED em produção com HTTP 403"
  );
  assert.ok(
    bookingConfirmSrc.includes('paymentMethod: z.string().optional().default("IN_PERSON")'),
    "Padrão de paymentMethod não deve mais ser ONLINE_SIMULATED"
  );

  const uploadSrc = fs.readFileSync(
    path.join(root, "src", "app", "api", "files", "upload", "route.ts"),
    "utf8"
  );
  assert.ok(
    uploadSrc.includes("validatePrivateDocumentMagicBytes"),
    "api/files/upload deve validar magic bytes reais antes de gravar no disco"
  );
  assert.ok(
    uploadSrc.includes("validatedFile.extension") && uploadSrc.includes("validatedFile.mimeType"),
    "api/files/upload deve persistir extensão e MIME verificados pelo binário real"
  );
});

// ============================================================================
// 3. MOTOR 2FA TOTP (RFC 6238), QR CODE, CÓDIGOS DE RECUPERAÇÃO E TOKENS
// ============================================================================
test("4. Motor TOTP RFC 6238: Base32, geração/verificação ±1 janela e vetor padrão RFC 6238", () => {
  // Round-trip Base32
  const raw = Buffer.from("12345678901234567890", "utf8");
  const encoded = twoFactor.base32Encode(raw);
  assert.strictEqual(encoded, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.deepStrictEqual(twoFactor.base32Decode(encoded), raw);

  // Vetor oficial RFC 6238 (SHA1, segredo ASCII "12345678901234567890", t = 59s -> 287082, t = 1111111109s -> 081804)
  assert.strictEqual(twoFactor.generateTotpCode(encoded, 59 * 1000), "287082");
  assert.strictEqual(twoFactor.generateTotpCode(encoded, 1111111109 * 1000), "081804");

  // Geração aleatória e verificação na janela exata, ±1 passo e rejeição fora da janela
  const secret = twoFactor.generateTotpSecret();
  assert.ok(/^[A-Z2-7]{32}$/.test(secret), `Segredo Base32 de 160 bits deve ter 32 chars (recebido: ${secret})`);

  const now = 1_795_000_000_000;
  const currentCode = twoFactor.generateTotpCode(secret, now);
  const prevCode = twoFactor.generateTotpCode(secret, now - 30_000);
  const nextCode = twoFactor.generateTotpCode(secret, now + 30_000);
  const staleCode = twoFactor.generateTotpCode(secret, now - 120_000);

  assert.strictEqual(twoFactor.verifyTotpCode(secret, currentCode, { timeMs: now }), true);
  assert.strictEqual(twoFactor.verifyTotpCode(secret, prevCode, { timeMs: now }), true);
  assert.strictEqual(twoFactor.verifyTotpCode(secret, nextCode, { timeMs: now }), true);
  assert.strictEqual(twoFactor.verifyTotpCode(secret, staleCode, { timeMs: now }), false);
  assert.strictEqual(twoFactor.verifyTotpCode(secret, "000000", { timeMs: now, window: 0 }), currentCode === "000000");
  assert.strictEqual(twoFactor.verifyTotpCode(secret, "abc123", { timeMs: now }), false);
});

test("5. QR Code otpauth:// e códigos de recuperação de uso único (hash bcrypt + anti-replay)", async () => {
  const secret = twoFactor.generateTotpSecret();
  const uri = twoFactor.buildOtpAuthUri({
    secret,
    accountEmail: "admin@consultorio.com.br",
    issuer: "Consultório PSI",
  });
  assert.ok(uri.startsWith("otpauth://totp/"), "URI deve começar com otpauth://totp/");
  assert.ok(uri.includes(`secret=${secret}`), "URI deve conter o segredo Base32");
  assert.ok(uri.includes("digits=6") && uri.includes("period=30"), "URI deve especificar 6 dígitos e período de 30s");

  const qrDataUrl = await twoFactor.generateQrCodeDataUrl(uri);
  assert.ok(
    qrDataUrl.startsWith("data:image/png;base64,") && qrDataUrl.length > 200,
    "QR Code deve ser gerado em PNG base64 válido"
  );

  // 8 códigos de recuperação de uso único no formato XXXX-XXXX
  const codes = twoFactor.generateRecoveryCodes();
  assert.strictEqual(codes.length, 8);
  for (const code of codes) {
    assert.ok(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code), `Formato inválido de recovery code: ${code}`);
  }

  const hashedJson = await twoFactor.hashRecoveryCodes(codes);
  assert.strictEqual(twoFactor.countRecoveryCodes(hashedJson), 8);
  assert.strictEqual(hashedJson.includes(codes[0]), false, "Códigos em texto puro nunca podem ser salvos no JSON");

  // Consumo válido na primeira tentativa (mesmo sem hífen e em minúsculas)
  const firstUse = await twoFactor.consumeRecoveryCode(codes[0].replace("-", "").toLowerCase(), hashedJson);
  assert.strictEqual(firstUse.matched, true);
  assert.strictEqual(firstUse.remainingCount, 7);

  // Replay do mesmo código deve ser rejeitado
  const replay = await twoFactor.consumeRecoveryCode(codes[0], firstUse.remainingHashesJson);
  assert.strictEqual(replay.matched, false);
  assert.strictEqual(replay.remainingCount, 7);

  // Código inexistente deve ser rejeitado
  const invalid = await twoFactor.consumeRecoveryCode("AAAA-BBBB", firstUse.remainingHashesJson);
  assert.strictEqual(invalid.matched, false);
});

test("6. Isolamento criptográfico de JWTs: tokens 2FA não podem ser usados como sessão nem trocados entre fluxos", async () => {
  const challengeToken = await twoFactor.signTwoFactorChallengeToken({
    adminId: "admin-123",
    email: "admin@teste.com",
  });
  const setupToken = await twoFactor.signTwoFactorSetupToken({
    adminId: "admin-123",
    secret: twoFactor.generateTotpSecret(),
  });
  const sessionToken = await authMod.signToken({
    userId: "admin-123",
    email: "admin@teste.com",
    name: "Dra. Teste",
    role: "ADMIN",
  });

  // Verificação correta nos seus respectivos escopos
  const verifiedChallenge = await twoFactor.verifyTwoFactorChallengeToken(challengeToken);
  assert.strictEqual(verifiedChallenge?.adminId, "admin-123");

  const verifiedSetup = await twoFactor.verifyTwoFactorSetupToken(setupToken);
  assert.strictEqual(verifiedSetup?.adminId, "admin-123");

  const verifiedSession = await authMod.verifyToken(sessionToken);
  assert.strictEqual(verifiedSession?.userId, "admin-123");
  assert.strictEqual(verifiedSession?.role, "ADMIN");

  // Rejeição estrita entre escopos (anti-JWT confusion)
  assert.strictEqual(await authMod.verifyToken(challengeToken), null, "Challenge token 2FA NUNCA pode ser aceito como sessão");
  assert.strictEqual(await authMod.verifyToken(setupToken), null, "Setup token 2FA NUNCA pode ser aceito como sessão");
  assert.strictEqual(await twoFactor.verifyTwoFactorChallengeToken(setupToken), null, "Setup token não pode passar como challenge token");
  assert.strictEqual(await twoFactor.verifyTwoFactorSetupToken(challengeToken), null, "Challenge token não pode passar como setup token");
  assert.strictEqual(await twoFactor.verifyTwoFactorChallengeToken(sessionToken), null, "Session token não pode passar como challenge token");
});

// ============================================================================
// 4. CRIPTOGRAFIA EM REPOUSO, APIs 2FA, LOGIN EM DUAS ETAPAS E UI
// ============================================================================
test("7. Contrato completo de 2FA: banco criptografado, APIs, login em 2 etapas e card em Segurança", () => {
  const encSrc = fs.readFileSync(path.join(root, "src", "lib", "db-encryption.ts"), "utf8");
  assert.ok(
    encSrc.includes('twoFactorSecret: "random"') && encSrc.includes('twoFactorRecoveryCodes: "random"'),
    "Segredo TOTP e códigos de recuperação do Admin DEVEM ser criptografados no banco"
  );

  const loginApi = fs.readFileSync(path.join(root, "src", "app", "api", "auth", "login", "route.ts"), "utf8");
  assert.ok(
    loginApi.includes("admin.twoFactorEnabled") &&
      loginApi.includes("requiresTwoFactor: true") &&
      loginApi.includes("signTwoFactorChallengeToken"),
    "/api/auth/login deve emitir challengeToken sem gravar cookie de sessão quando 2FA está ativo"
  );

  const login2faApi = fs.readFileSync(path.join(root, "src", "app", "api", "auth", "login", "2fa", "route.ts"), "utf8");
  assert.ok(
    login2faApi.includes("verifyTwoFactorChallengeToken") &&
      login2faApi.includes("verifyTotpCode") &&
      login2faApi.includes("consumeRecoveryCode") &&
      login2faApi.includes("AUTH_COOKIE_NAME") &&
      login2faApi.includes("checkRateLimit"),
    "/api/auth/login/2fa deve aplicar rate limit, validar TOTP ou recovery code e só então emitir sessão"
  );

  const admin2faApi = fs.readFileSync(path.join(root, "src", "app", "api", "admin", "security", "2fa", "route.ts"), "utf8");
  assert.ok(
    admin2faApi.includes("requireAdmin()") &&
      admin2faApi.includes("verify-enable") &&
      admin2faApi.includes("regenerate-recovery-codes") &&
      admin2faApi.includes("verifyPassword(data.currentPassword") &&
      admin2faApi.includes("ADMIN_2FA_ENABLED") &&
      admin2faApi.includes("ADMIN_2FA_DISABLED"),
    "/api/admin/security/2fa deve exigir ADMIN, senha atual para desativar e auditar todas as ações"
  );

  const cardUi = fs.readFileSync(
    path.join(root, "src", "components", "admin", "settings", "TwoFactorSecurityCard.tsx"),
    "utf8"
  );
  assert.ok(
    cardUi.includes("/api/admin/security/2fa") &&
      cardUi.includes("Configurar 2FA (QR Code)") &&
      cardUi.includes("Ativar 2FA"),
    "TwoFactorSecurityCard deve renderizar o fluxo completo de configuração 2FA"
  );

  const settingsPage = fs.readFileSync(
    path.join(root, "src", "app", "admin", "configuracoes", "page.tsx"),
    "utf8"
  );
  assert.ok(
    settingsPage.includes("<TwoFactorSecurityCard"),
    "Aba Segurança & Monitoramento deve montar TwoFactorSecurityCard"
  );

  const loginPage = fs.readFileSync(path.join(root, "src", "app", "login", "page.tsx"), "utf8");
  assert.ok(
    loginPage.includes("/api/auth/login/2fa") &&
      loginPage.includes("requiresTwoFactor") &&
      loginPage.includes("Verificação em Dois Fatores"),
    "Tela /login deve oferecer a 2ª etapa de verificação 2FA"
  );
});
