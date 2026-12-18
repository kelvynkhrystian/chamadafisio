import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Serviços reúne as quatro seções na página e no submenu lateral", () => {
  const layoutPath = path.join(process.cwd(), "src", "app", "admin", "layout.tsx");
  const layoutContent = fs.readFileSync(layoutPath, "utf-8");

  // 1. O menu lateral esquerdo não deve mais conter o item 'Pacotes'
  assert.equal(
    layoutContent.includes('{ href: "/admin/pacotes", label: "Pacotes"'),
    false,
    "Pacotes não deve mais constar como item no menu lateral esquerdo"
  );

  // 2. A página de serviços deve conter as 4 abas integradas
  const servicosPath = path.join(process.cwd(), "src", "app", "admin", "servicos", "page.tsx");
  const servicosContent = fs.readFileSync(servicosPath, "utf-8");
  const tabsContent = fs.readFileSync(path.join(process.cwd(), "src", "lib", "admin-service-tabs.ts"), "utf-8");

  assert.ok(layoutContent.includes("aria-expanded={expanded}"));
  assert.ok(layoutContent.includes("href={serviceTabHref(tab)}"));
  assert.ok(servicosContent.includes('handleTabChange("services")') && tabsContent.includes('services: "Serviços"'));

  assert.ok(
    servicosContent.includes('handleTabChange("packages")') && tabsContent.includes('packages: "Pacotes"'),
    "Serviços deve conter a aba Pacotes"
  );
  assert.ok(
    servicosContent.includes('handleTabChange("horarios")') && tabsContent.includes('horarios: "Horários"'),
    "Serviços deve conter a aba Horários"
  );
  assert.ok(
    servicosContent.includes('handleTabChange("general")') && tabsContent.includes('general: "Configurações Gerais"'),
    "Serviços deve conter a aba Configurações Gerais"
  );
  assert.ok(
    servicosContent.includes("<AdminPackagesPage"),
    "Aba Pacotes deve renderizar AdminPackagesPage"
  );
  assert.ok(
    servicosContent.includes("<HorariosSettingsSection"),
    "Aba Horários deve renderizar HorariosSettingsSection"
  );

  // 3. A página de configurações deve redirecionar tab=horarios para /admin/servicos?tab=horarios
  const configPath = path.join(process.cwd(), "src", "app", "admin", "configuracoes", "page.tsx");
  const configContent = fs.readFileSync(configPath, "utf-8");

  assert.ok(
    configContent.includes('router.push("/admin/servicos?tab=horarios")'),
    "Configurações deve redirecionar requisições de horários para a aba em Serviços"
  );
  assert.equal(
    configContent.includes('onClick={() => setActiveTab("horarios")}'),
    false,
    "Configurações não deve mais exibir o botão de aba Horários"
  );
});
