const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTsModule(absFile) {
  const source = fs.readFileSync(absFile, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: absFile,
  });
  const mod = { exports: {} };
  const fn = new Function("require", "module", "exports", "__filename", "__dirname", transpiled.outputText);
  fn(require, mod, mod.exports, absFile, path.dirname(absFile));
  return mod.exports;
}

const setupCodeMod = loadTsModule(path.join(process.cwd(), "src/lib/admin-setup-code.ts"));

test("Modo 1 (/setup + Troca de E-mail pela .env) e Presets Gratuitos de E-mail", async (t) => {
  await t.test("1. verifyAdminSetupCode valida ADMIN_SETUP_CODE em tempo constante", () => {
    const prev = process.env.ADMIN_SETUP_CODE;
    try {
      delete process.env.ADMIN_SETUP_CODE;
      assert.deepEqual(setupCodeMod.verifyAdminSetupCode("qualquer"), {
        configured: false,
        valid: false,
      });

      process.env.ADMIN_SETUP_CODE = "slz-hostinger-2026";
      assert.deepEqual(setupCodeMod.verifyAdminSetupCode("slz-hostinger-2026"), {
        configured: true,
        valid: true,
      });
      assert.deepEqual(setupCodeMod.verifyAdminSetupCode("codigo-errado"), {
        configured: true,
        valid: false,
      });
      assert.deepEqual(setupCodeMod.verifyAdminSetupCode(""), {
        configured: true,
        valid: false,
      });
    } finally {
      if (prev === undefined) delete process.env.ADMIN_SETUP_CODE;
      else process.env.ADMIN_SETUP_CODE = prev;
    }
  });

  await t.test("2. Rota /api/setup trava se já existir admin e exige ADMIN_SETUP_CODE", () => {
    const setupRoute = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/setup/route.ts"),
      "utf-8"
    );
    assert.match(setupRoute, /existingAdminCount > 0/);
    assert.match(setupRoute, /verifyAdminSetupCode\(setupCode\)/);
    assert.match(setupRoute, /INITIAL_ADMIN_SETUP/);

    const setupPage = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/setup/page.tsx"),
      "utf-8"
    );
    assert.match(setupPage, /ADMIN_SETUP_CODE/);
    assert.match(setupPage, /Instalação Já Concluída/);
  });

  await t.test("3. Troca de E-mail Administrativo exige Senha Atual + Código ADMIN_SETUP_CODE da .env", () => {
    const emailRoute = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/admin/profile/email/route.ts"),
      "utf-8"
    );
    assert.match(emailRoute, /setupCode:/);
    assert.match(emailRoute, /verifyAdminSetupCode\(setupCode\)/);
    assert.match(emailRoute, /verifyPassword\(currentPassword, admin\.passwordHash\)/);

    const configPage = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/admin/configuracoes/page.tsx"),
      "utf-8"
    );
    assert.match(configPage, /ADMIN_SETUP_CODE/);
    assert.match(configPage, /emailSetupCode/);
  });

  await t.test("4. Aba E-mail possui presets gratuitos (Gmail 500/dia, Hostinger, Brevo) com prévia interna de desenvolvimento", () => {
    const emailLib = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/integrations-email.ts"),
      "utf-8"
    );
    assert.match(emailLib, /getTestMessageUrl/);
    assert.match(emailLib, /previewUrl/);

    const integracoesPage = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/admin/integracoes/page.tsx"),
      "utf-8"
    );
    assert.match(integracoesPage, /Gmail Grátis \(500\/dia\)/);
    assert.match(integracoesPage, /smtp\.gmail\.com/);
    assert.match(integracoesPage, /myaccount\.google\.com\/apppasswords/);
    assert.match(integracoesPage, /Hostinger \(Grátis no domínio\)/);
    assert.match(integracoesPage, /smtp\.hostinger\.com/);
    assert.match(integracoesPage, /Brevo Grátis \(300\/dia\)/);
    assert.doesNotMatch(integracoesPage, /emailPreviewUrl/);
  });
});
