import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Validação estrutural: Consultas Virtuais em Integrações e Monitores de Disponibilidade Separados", () => {
  const integracoesPath = path.resolve(process.cwd(), "src/app/admin/integracoes/page.tsx");
  const integracoesCode = fs.readFileSync(integracoesPath, "utf-8");

  // 1. Aba Consultas Virtuais adicionada antes de Pagamentos
  assert.match(
    integracoesCode,
    /<TabsTrigger[^>]*value="consultas"[^>]*>[\s\S]*?<TabsTrigger[^>]*value="pagamentos"/,
    "A aba Consultas Virtuais deve estar posicionada antes de Pagamentos em Integrações"
  );
  assert.match(
    integracoesCode,
    /<TabsContent[^>]*value="consultas">[\s\S]*?<VideoProvidersTab[\s\S]*?<\/TabsContent>[\s\S]*?<TabsContent[^>]*value="pagamentos">/,
    "O conteúdo de Consultas Virtuais deve renderizar VideoProvidersTab antes do conteúdo de Pagamentos"
  );

  // 2. VideoProvidersTab usa HealthMonitorCard com mode="video"
  const videoTabPath = path.resolve(process.cwd(), "src/components/integrations/video-providers-tab.tsx");
  assert.ok(fs.existsSync(videoTabPath), "video-providers-tab.tsx deve existir em src/components/integrations/");
  const videoTabCode = fs.readFileSync(videoTabPath, "utf-8");
  assert.match(
    videoTabCode,
    /<HealthMonitorCard[^>]*mode="video"/,
    "VideoProvidersTab deve invocar HealthMonitorCard exclusivamente no modo video"
  );

  // 3. PaymentsTab usa HealthMonitorCard com mode="payments"
  const paymentsTabPath = path.resolve(process.cwd(), "src/components/integrations/payments-tab.tsx");
  const paymentsTabCode = fs.readFileSync(paymentsTabPath, "utf-8");
  assert.match(
    paymentsTabCode,
    /<HealthMonitorCard[^>]*mode="payments"/,
    "PaymentsTab deve invocar HealthMonitorCard exclusivamente no modo payments"
  );

  // 4. HealthMonitorCard suporta modos específicos e renderiza condicionalmente
  const healthCardPath = path.resolve(process.cwd(), "src/components/admin/health-monitor-card.tsx");
  const healthCardCode = fs.readFileSync(healthCardPath, "utf-8");
  assert.match(
    healthCardCode,
    /mode\?:\s*"all"\s*\|\s*"video"\s*\|\s*"payments"/,
    "HealthMonitorCardProps deve tipar mode como 'all' | 'video' | 'payments'"
  );
  assert.match(
    healthCardCode,
    /mode\s*===\s*"all"\s*\|\|\s*mode\s*===\s*"video"/,
    "HealthMonitorCard deve isolar a exibição de vídeo para mode='all' ou mode='video'"
  );
  assert.match(
    healthCardCode,
    /mode\s*===\s*"all"\s*\|\|\s*mode\s*===\s*"payments"/,
    "HealthMonitorCard deve isolar a exibição de pagamentos para mode='all' ou mode='payments'"
  );

  // 5. Configuracoes não possui mais o botão de Consultas Virtuais e redireciona
  const configPath = path.resolve(process.cwd(), "src/app/admin/configuracoes/page.tsx");
  const configCode = fs.readFileSync(configPath, "utf-8");
  assert.doesNotMatch(
    configCode,
    /<button[^>]*>[\s\S]*?Consultas Virtuais[\s\S]*?<\/button>/,
    "A página de Configurações não deve mais exibir o botão de Consultas Virtuais"
  );
  assert.match(
    configCode,
    /router\.(push|replace)\("\/admin\/integracoes\?tab=consultas"/,
    "Configurações deve redirecionar parâmetros de teleconsulta/vídeo para /admin/integracoes?tab=consultas"
  );

  // 6. Google OAuth callback redireciona para a nova localização
  const googleCallbackPath = path.resolve(process.cwd(), "src/app/api/admin/integrations/google/callback/route.ts");
  const googleCallbackCode = fs.readFileSync(googleCallbackPath, "utf-8");
  assert.match(
    googleCallbackCode,
    /\/admin\/integracoes\?tab=consultas/,
    "O callback do Google OAuth deve redirecionar para /admin/integracoes?tab=consultas"
  );
});
