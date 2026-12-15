import { test } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

test("Rebranding: Menu Admin possui Chamada PSI, Versão 1.0, logo e botão de suporte", () => {
  const adminLayout = readFileSync(
    resolve(process.cwd(), "src/app/admin/layout.tsx"),
    "utf-8"
  );

  assert.ok(adminLayout.includes("Chamada PSI"), "Menu admin deve exibir 'Chamada PSI'");
  assert.ok(adminLayout.includes("Versão 1.0"), "Menu admin deve exibir 'Versão 1.0'");
  assert.ok(adminLayout.includes("KagendaLogo"), "Menu admin deve utilizar o componente de logo oficial");
  assert.ok(adminLayout.includes("5598991054292"), "Menu admin deve conter o número de WhatsApp 5598991054292");
  assert.ok(
    adminLayout.includes("Ol%C3%A1%2C%20vim%20do%20Chamada%20PSI%2C%20preciso%20de%20suporte"),
    "Menu admin deve conter o link com a mensagem exata codificada para o WhatsApp"
  );
});

test("A rota antiga do portal redireciona para o site", () => {
  const pacienteLayout = readFileSync(
    resolve(process.cwd(), "src/app/paciente/layout.tsx"),
    "utf-8"
  );

  assert.match(pacienteLayout, /redirect\("\/"\)/);
});

test("Configurações: Aba 'Info' adicionada com dados do app, desenvolvedor e suporte", () => {
  const settingsPage = readFileSync(
    resolve(process.cwd(), "src/app/admin/configuracoes/page.tsx"),
    "utf-8"
  );

  assert.ok(settingsPage.includes('"info"'), "Configurações deve incluir a aba 'info'");
  assert.ok(settingsPage.includes("Kelvyn Khrystian"), "Aba Info deve exibir 'Kelvyn Khrystian'");
  assert.ok(
    settingsPage.includes("Desenvolvedor FullStack"),
    "Aba Info deve exibir 'Desenvolvedor FullStack'"
  );
  assert.ok(settingsPage.includes("Chamada Fisio"), "Aba Info deve exibir 'Chamada Fisio'");
  assert.ok(settingsPage.includes("Versão 1.0"), "Aba Info deve exibir 'Versão 1.0'");
  assert.ok(settingsPage.includes("5598991054292"), "Aba Info deve conter o WhatsApp 5598991054292");
  assert.ok(
    settingsPage.includes("Ol%C3%A1%2C%20vim%20do%20Chamada%20Fisio%2C%20preciso%20de%20suporte"),
    "Aba Info deve conter o link do botão de suporte com a mensagem correta"
  );
});
