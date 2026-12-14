import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Valida remoção da opção 'Serviço gratuito por padrão' e adição do toggle switch de 'Serviço ativo'", () => {
  const filePath = path.join(process.cwd(), "src", "app", "admin", "servicos", "page.tsx");
  const content = fs.readFileSync(filePath, "utf-8");

  // 1. Não deve mais existir a checkbox de 'Serviço gratuito por padrão'
  assert.equal(
    content.includes("Serviço gratuito por padrão"),
    false,
    "A opção de 'Serviço gratuito por padrão' deve ter sido removida do modal"
  );

  // 2. Deve conter o toggle switch acessível com role='switch' e id 'service-active-toggle'
  assert.equal(
    content.includes('role="switch"'),
    true,
    "Deve conter o switch com role='switch' para acessibilidade"
  );
  assert.equal(
    content.includes('id="service-active-toggle"'),
    true,
    "Deve conter o switch com id='service-active-toggle'"
  );
  assert.equal(
    content.includes("Serviço ativo"),
    true,
    "Deve exibir o rótulo 'Serviço ativo'"
  );

  // 3. O input de preço não deve mais estar condicionado a disabled={isFree}
  assert.equal(
    content.includes("disabled={isFree}"),
    false,
    "O input de preço não deve ficar desabilitado por isFree"
  );

  // 4. O botão da lixeira deve ter box visível por padrão e ativar cor e animação no hover
  assert.equal(
    content.includes("group/trash"),
    true,
    "Botão de lixeira deve ter group/trash para animação"
  );
  assert.equal(
    content.includes("border-[#E5E5E5] dark:border-[#2E2E2E]"),
    true,
    "Botão de lixeira deve ter box/borda visível por padrão"
  );
  assert.equal(
    content.includes("hover:text-red-600"),
    true,
    "Botão de lixeira deve ativar cor vermelha no hover"
  );
  assert.equal(
    content.includes("group-hover/trash:-rotate-12"),
    true,
    "Ícone da lixeira deve ter animação de rotação/escala no hover"
  );
});
