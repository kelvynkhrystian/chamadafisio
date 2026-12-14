import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

test("1. Arquivos SVG das Logos Oficiais Originais na Pasta Pública", () => {
  const brandingDir = path.join(process.cwd(), "public", "branding", "payments");
  assert.ok(fs.existsSync(brandingDir), "Diretório public/branding/payments deve existir");

  const mpSvg = path.join(brandingDir, "mercadopago.svg");
  assert.ok(fs.existsSync(mpSvg), "mercadopago.svg deve existir");
  const mpContent = fs.readFileSync(mpSvg, "utf-8");
  assert.ok(mpContent.includes("#009EE3"), "mercadopago.svg deve conter a cor oficial #009EE3");
  assert.ok(mpContent.includes("mercado"), "mercadopago.svg deve conter a tipografia mercado");

  const pbSvg = path.join(brandingDir, "pagbank.svg");
  assert.ok(fs.existsSync(pbSvg), "pagbank.svg deve existir");
  const pbContent = fs.readFileSync(pbSvg, "utf-8");
  assert.ok(pbContent.includes("#00A868"), "pagbank.svg deve conter a cor oficial #00A868");
  assert.ok(pbContent.includes("#FFE72D"), "pagbank.svg deve conter a espiral amarela #FFE72D");

  const ipSvg = path.join(brandingDir, "infinitepay.svg");
  assert.ok(fs.existsSync(ipSvg), "infinitepay.svg deve existir");
  const ipContent = fs.readFileSync(ipSvg, "utf-8");
  assert.ok(ipContent.includes("#00EF26") || ipContent.includes("infinitepay_grad"), "infinitepay.svg deve conter o degradê oficial neon");

  const pixSvg = path.join(brandingDir, "pix.svg");
  assert.ok(fs.existsSync(pixSvg), "pix.svg deve existir");
  const pixContent = fs.readFileSync(pixSvg, "utf-8");
  assert.ok(pixContent.includes("#32BCAD"), "pix.svg deve conter a cor oficial Pix #32BCAD");
});

test("2. Componente React PaymentProviderLogo com Vetores Oficiais", () => {
  const compPath = path.join(process.cwd(), "src", "components", "payments", "payment-provider-logo.tsx");
  assert.ok(fs.existsSync(compPath), "payment-provider-logo.tsx deve existir em src/components/payments/");

  const content = fs.readFileSync(compPath, "utf-8");
  assert.ok(content.includes("MercadoPagoLogo"), "Deve exportar MercadoPagoLogo");
  assert.ok(content.includes("PagBankLogo"), "Deve exportar PagBankLogo");
  assert.ok(content.includes("InfinitePayLogo"), "Deve exportar InfinitePayLogo");
  assert.ok(content.includes("InPersonLogo"), "Deve exportar InPersonLogo");
  assert.ok(content.includes("PixBadgeIcon"), "Deve exportar PixBadgeIcon");
  assert.ok(content.includes("PaymentProviderLogo"), "Deve exportar PaymentProviderLogo");
});

test("3. Painel Admin (payments-tab.tsx) — Apenas Gateways Oficiais e Remoção de Asaas e Pix Direto", () => {
  const tabPath = path.join(process.cwd(), "src", "components", "integrations", "payments-tab.tsx");
  assert.ok(fs.existsSync(tabPath), "payments-tab.tsx deve existir");

  const content = fs.readFileSync(tabPath, "utf-8");
  assert.ok(content.includes("PaymentProviderLogo"), "payments-tab.tsx deve utilizar PaymentProviderLogo");
  assert.ok(!content.includes('"PIX_DIRECT"'), "GATEWAY_ORDER não deve conter PIX_DIRECT");
  assert.ok(!content.includes('"ASAAS"'), "GATEWAY_ORDER não deve conter ASAAS");
  assert.ok(content.includes('"MERCADO_PAGO"'), "GATEWAY_ORDER deve conter MERCADO_PAGO");
  assert.ok(content.includes('"PAGBANK"'), "GATEWAY_ORDER deve conter PAGBANK");
  assert.ok(content.includes('"INFINITEPAY"'), "GATEWAY_ORDER deve conter INFINITEPAY");
  assert.ok(content.includes('"IN_PERSON"'), "GATEWAY_ORDER deve conter IN_PERSON");
});

test("4. Fluxo Público de Agendamento (/agendar) — Logos Oficiais e Badges Informativos", () => {
  const agendarPath = path.join(process.cwd(), "src", "app", "agendar", "page.tsx");
  assert.ok(fs.existsSync(agendarPath), "page.tsx de agendamento deve existir");

  const content = fs.readFileSync(agendarPath, "utf-8");
  assert.ok(content.includes("PaymentProviderLogo"), "Fluxo de agendamento deve exibir PaymentProviderLogo");
  assert.ok(content.includes("PixBadgeIcon"), "Fluxo de agendamento deve exibir PixBadgeIcon");
  assert.ok(content.includes("Pix Instantâneo"), "Deve rotular Pix Instantâneo");
  assert.ok(content.includes("Cartão de Crédito"), "Deve rotular Cartão de Crédito");
  assert.ok(content.includes("filter"), "Deve filtrar gateways removendo Asaas e Pix Direto");
});

test("5. Registro de Gateways e Opções Ativas (/lib/payments/registry.ts)", () => {
  const registryPath = path.join(process.cwd(), "src", "lib", "payments", "registry.ts");
  assert.ok(fs.existsSync(registryPath), "registry.ts deve existir");

  const content = fs.readFileSync(registryPath, "utf-8");
  assert.ok(content.includes('providerKey: "MERCADO_PAGO"'), "DEFAULT_GATEWAYS_METADATA deve conter MERCADO_PAGO");
  assert.ok(content.includes('providerKey: "PAGBANK"'), "DEFAULT_GATEWAYS_METADATA deve conter PAGBANK");
  assert.ok(content.includes('providerKey: "INFINITEPAY"'), "DEFAULT_GATEWAYS_METADATA deve conter INFINITEPAY");
  assert.ok(content.includes('providerKey: "IN_PERSON"'), "DEFAULT_GATEWAYS_METADATA deve conter IN_PERSON");
  assert.ok(content.includes("supportedKeys"), "getActivePaymentOptions deve filtrar apenas supportedKeys");
});
