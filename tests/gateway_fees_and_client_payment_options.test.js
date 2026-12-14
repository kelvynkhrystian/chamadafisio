import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { GATEWAYS_FEES_DATA, GATEWAYS_CONNECTION_GUIDES } from "../src/lib/payments/fees-info.ts";

test("Validação de Taxas Oficiais e Configuração dos Gateways", () => {
  // 1. Dados de taxas atualizados 2025/2026
  const ip = GATEWAYS_FEES_DATA.INFINITEPAY;
  assert.equal(ip.pixRate, "0,00% (TAXA ZERO / GRÁTIS)", "InfinitePay deve possuir Pix 0% Grátis");
  assert.match(ip.creditSightRate, /2,89%/, "InfinitePay deve possuir taxa a partir de 2,89% no crédito");
  assert.ok(
    ip.minimumRequirements.some((r) => r.title.includes("InfiniteTag")),
    "InfinitePay deve ter InfiniteTag como requisito principal"
  );

  const mp = GATEWAYS_FEES_DATA.MERCADO_PAGO;
  assert.equal(mp.pixRate, "0,99%", "Mercado Pago Pix é 0,99%");
  assert.match(mp.creditSightRate, /3,03%/, "Mercado Pago crédito à vista a partir de 3,03%");
  assert.ok(
    mp.minimumRequirements.some((r) => r.title.includes("Access Token")),
    "Mercado Pago deve ter Access Token como requisito mínimo"
  );

  const pb = GATEWAYS_FEES_DATA.PAGBANK;
  assert.equal(pb.pixRate, "0,99%", "PagBank Pix é 0,99%");
  assert.match(pb.creditSightRate, /3,19%/, "PagBank crédito à vista a partir de 3,19%");
  assert.ok(
    pb.minimumRequirements.some((r) => r.title.includes("Token de Acesso")),
    "PagBank deve ter Token da API v4 como requisito mínimo"
  );

  const ps = GATEWAYS_FEES_DATA.IN_PERSON;
  assert.match(ps.pixRate, /0,00%/, "Pagamento presencial tem 0% taxa no Kagenda");

  // 2. Integração com formulário de configuração do gateway e guia de conexão com links diretos
  const formPath = path.resolve(process.cwd(), "src/components/integrations/payment-provider-form.tsx");
  const formCode = fs.readFileSync(formPath, "utf-8");
  assert.match(
    formCode,
    /<GatewayFeeCard[^>]*providerKey=\{providerKey\}/,
    "PaymentProviderConfigPage deve renderizar GatewayFeeCard para exibir taxas e requisitos"
  );
  assert.match(
    formCode,
    /<GatewayConnectionGuide[^>]*providerKey=\{providerKey\}/,
    "PaymentProviderConfigPage deve renderizar GatewayConnectionGuide com links oficiais e passo a passo"
  );

  // 3. Guia de Conexão com Links Oficiais
  assert.ok(GATEWAYS_CONNECTION_GUIDES.INFINITEPAY.portalUrl.includes("infinitepay.io"));
  assert.ok(GATEWAYS_CONNECTION_GUIDES.MERCADO_PAGO.portalUrl.includes("mercadopago.com.br"));
  assert.ok(new URL(GATEWAYS_CONNECTION_GUIDES.PAGBANK.portalUrl).hostname === "minhaconta.pagbank.com.br");
  const ipSteps = GATEWAYS_CONNECTION_GUIDES.INFINITEPAY.steps;
  assert.ok(ipSteps.some((step) => step.title.includes("Checkout Integrado")));
  assert.ok(ipSteps.some((step) => step.title.includes("InfiniteTag")));

  // 4. Integração na visão geral dos gateways (PaymentsTab)
  const tabPath = path.resolve(process.cwd(), "src/components/integrations/payments-tab.tsx");
  const tabCode = fs.readFileSync(tabPath, "utf-8");
  assert.match(
    tabCode,
    /Comparar Taxas/,
    "PaymentsTab deve possuir o botão de Comparar Taxas"
  );
  assert.match(
    tabCode,
    /<GatewayFeeComparisonModal/,
    "PaymentsTab deve renderizar o modal de Comparativo de Taxas"
  );
  assert.match(
    tabCode,
    /GATEWAYS_FEES_DATA\[key\]\.summaryBadge/,
    "PaymentsTab deve exibir os badges resumidos de taxa nos cards"
  );
  assert.match(
    tabCode,
    /GATEWAY_OFFICIAL_LINKS/,
    "PaymentsTab deve possuir links diretos para os portais oficiais dos gateways"
  );

  // 5. Seletor de forma de pagamento na tela do cliente (/agendar)
  const agendarPath = path.resolve(process.cwd(), "src/app/agendar/page.tsx");
  const agendarCode = fs.readFileSync(agendarPath, "utf-8");
  assert.match(
    agendarCode,
    /paymentFilter/,
    "A tela de agendamento deve controlar o filtro de pagamento por método"
  );
  assert.match(
    agendarCode,
    /setPaymentFilter\("PIX"\)/,
    "A tela de agendamento deve permitir filtrar por Pix"
  );
  assert.match(
    agendarCode,
    /setPaymentFilter\("CARD"\)/,
    "A tela de agendamento deve permitir filtrar por Cartão de Crédito"
  );
  assert.match(
    agendarCode,
    /setPaymentFilter\("IN_PERSON"\)/,
    "A tela de agendamento deve permitir filtrar por Pagamento no Consultório"
  );
});
