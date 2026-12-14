import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Valida que BookingHeader possui todas as opções de navegação completas e sincronizadas com o MiniSite", () => {
  const headerPath = path.join(process.cwd(), "src", "components", "booking", "booking-header.tsx");
  const headerContent = fs.readFileSync(headerPath, "utf-8");

  // 1. Deve conter Atendimentos e Diferenciais no menu móvel
  assert.ok(
    headerContent.includes('id: "atendimentos"') && headerContent.includes('label: "Atendimentos"'),
    "BookingHeader deve conter a opção Atendimentos no menu móvel"
  );
  assert.ok(
    headerContent.includes('id: "diferenciais"') && headerContent.includes('label: "Diferenciais"'),
    "BookingHeader deve conter a opção Diferenciais no menu móvel"
  );

  // 2. Deve conter Atendimentos e Diferenciais na barra desktop
  assert.ok(
    headerContent.includes('href="/#atendimentos"'),
    "BookingHeader deve conter link desktop para /#atendimentos"
  );
  assert.ok(
    headerContent.includes('href="/#diferenciais"'),
    "BookingHeader deve conter link desktop para /#diferenciais"
  );

  // 3. Deve exibir crpCrm tanto no mobile quanto no desktop
  assert.ok(
    headerContent.includes("crpCrm"),
    "BookingHeader deve aceitar e exibir crpCrm"
  );

  // 4. /agendar deve repassar as opções e o crpCrm
  const agendarPath = path.join(process.cwd(), "src", "app", "agendar", "page.tsx");
  const agendarContent = fs.readFileSync(agendarPath, "utf-8");
  assert.ok(
    agendarContent.includes("crpCrm={profile?.crpCrm}"),
    "/agendar deve repassar profile?.crpCrm para BookingHeader"
  );
  assert.ok(
    agendarContent.includes("atendimentos:"),
    "/agendar deve configurar a visibilidade de atendimentos"
  );
  assert.ok(
    agendarContent.includes("diferenciais:"),
    "/agendar deve configurar a visibilidade de diferenciais"
  );
});

test("Agendamento, login e cadastro usam o cabeçalho da home com navegação de retorno", () => {
  const read = (...parts) => fs.readFileSync(path.join(process.cwd(), "src", ...parts), "utf-8");
  const booking = read("components", "booking", "booking-header.tsx");
  assert.ok(booking.includes("if (siteLayout) return <MiniSiteHeader {...props} />"));
  for (const route of ["agendar", "login", "cadastro"]) {
    const page = read("app", route, "page.tsx");
    assert.match(page, /<BookingHeader\s+siteLayout[\s\S]*?onBack=\{handleBack\}/);
    assert.ok(page.includes("public-flow-root"));
  }
  const shared = read("components", "minisite", "header.tsx");
  assert.match(shared, /aria-label="Voltar"/);
  assert.ok(shared.includes("absolute left-1/2 -translate-x-1/2"));
});
