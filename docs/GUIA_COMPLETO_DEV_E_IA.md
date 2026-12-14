# Chamada PSI — Guia Completo para Desenvolvedores e Agentes de IA

Este documento foi criado para que **qualquer desenvolvedor ou agente de IA** consiga compreender o projeto **Chamada PSI (v1.0)** em poucos minutos, localizar rapidamente qualquer funcionalidade e evoluir o código sem violar regras de negócio, segurança ou testes existentes.

---

## 1. Resumo Executivo do Projeto

- **Produto:** **Chamada PSI** (versão `1.0`) — Sistema completo de gestão de consultórios para psicólogos e psiquiatras.
- **Modelo de implantação:** **Standalone / Single-tenant** — cada profissional tem sua própria instalação, seu próprio banco MySQL/MariaDB e seus próprios diretórios locais (`storage/` e `public/uploads/`). **Nunca adicionar `tenantId` ou multi-tenancy.**
- **Papéis de usuário (estritos):** apenas `ADMIN` (profissional titular) e `PATIENT` (paciente).
- **Idioma:** código e commits em inglês/português técnico; **toda a interface (UI), validações, toasts, e-mails e textos legais obrigatoriamente em Português do Brasil (`pt-BR`)**.
- **Stack exata:** Next.js `16.4.6` (App Router, build via `--webpack`), React `19.3.0`, TypeScript `5.7` (Strict), Tailwind CSS `v4`, Pulso Icons (`pulsoicon-react`), Prisma `6.19.3` (MySQL/MariaDB), Zod `3.24.2`, `jose`, `bcryptjs`, `gsap`.

---

## 2. Mapa de Pastas do Repositório

```text
agendapsi/
├── prisma/
│   ├── schema.prisma          # Fonte única do banco (42 modelos, 13 enums)
│   ├── migrations/            # Histórico oficial de migrações SQL
│   └── seed.js                # Seed idempotente apenas para dev local
├── public/
│   ├── branding/              # Assets estáticos padrão do produto
│   ├── minisite/              # Assets estáticos (ex: scroll-down.svg)
│   └── uploads/               # IGNORADO NO GIT (apenas .gitkeep versionados)
│       ├── branding/          # logo.<ext>, logoHorizontal.<ext>, favicon.<ext> (nomes fixos)
│       └── icons/             # Ícones personalizados do Site
├── storage/                   # IGNORADO NO GIT (apenas .gitkeep versionados)
│   ├── uploads/               # Documentos privados/clínicos (fora do public/)
│   ├── minisite/              # Mídias do Site (top/, top-mobile/, sobre/)
│   └── backups/               # Arquivos .zip de backup com SHA-256
├── scripts/
│   ├── encrypt-existing-db.mjs # Criptografia idempotente de registros legados no MySQL
│   ├── check-db-docs.mjs       # Valida aderência entre schema.prisma e docs/DICIONARIO_DADOS.md
│   ├── check-theme.mjs         # Valida consistência do sistema de temas
│   └── peer-server.mjs         # Servidor local PeerJS para teleconsulta
├── src/
│   ├── app/                   # 52 páginas + 142 Route Handlers (/api/*) + layout.tsx + globals.css
│   ├── components/            # Componentes React organizados por domínio
│   │   ├── admin/             # Componentes do painel (use-site-media, hero-background-color-panel, settings/*)
│   │   ├── analytics/         # Gráficos e séries do dashboard
│   │   ├── auth/              # Fluxos de login/2FA
│   │   ├── booking/           # BookingHeader, BookingDateTimePicker (/agendar)
│   │   ├── cookie-consent/    # Banner LGPD de cookies
│   │   ├── forms/             # Construtor e renderizador de formulários clínicos
│   │   ├── integrations/      # Abas de Vídeo, E-mail, WhatsApp, SMS, Pagamentos
│   │   ├── minisite/          # Hero, MediaPlayer, SiteFooter, ThemeIcon, IconPickerModal
│   │   ├── notifications/     # Sino e central de notificações
│   │   ├── payments/          # Logos e checkout de gateways
│   │   ├── ui/                # Design System (Button, Card, Modal, Input, Badge, Alert, FeedbackProvider)
│   │   ├── video/             # Sala de teleconsulta (PeerJS / Meet / Jitsi)
│   │   └── theme-provider.tsx # Controle Light/Dark separado para Admin e Paciente
│   └── lib/                   # Motores de negócio e infraestrutura (ver seção 3)
├── tests/                     # 96 arquivos de teste nativos (node --test)
├── docs/                      # Toda a documentação técnica, de rotas e do administrador
├── AGENTS.md                  # Diretrizes permanentes de engenharia (LEIA SEMPRE)
├── next.config.mjs            # Rewrites (/site -> /, /uploads/* -> /api/uploads/*)
└── .env.example               # Template oficial das variáveis de produção
```

---

## 3. Mapa dos Módulos Centrais (`src/lib/`)

| Arquivo / Pasta | Responsabilidade |
|---|---|
| `prisma.ts` | Instância singleton do Prisma envolvida por `createEncryptedPrismaClient` |
| `db-encryption.ts` | Criptografia transparente AES-256-GCM em repouso (`MODEL_ENCRYPTION_MAP`, `enc:v1:`, `enc:d1:`) |
| `auth.ts` | JWT `HS256` (`psi_auth_token`), `hashPassword`, `verifyPassword`, `getCurrentUser`, `requireAdmin`, tokens escopados |
| `auth-lookup.ts` | Busca resiliente de `AdminAccount` e `Patient` por e-mail com fallback para registros legados / troca de chave e auto-migração |
| `admin-setup-code.ts` | Validação em tempo constante (`timingSafeEqual`) do `ADMIN_SETUP_CODE` da `.env` |
| `two-factor.ts` | Geração/verificação TOTP (2FA) e códigos de recuperação do Admin |
| `rate-limit.ts` | Rate limiting em memória por chave + IP (login, recuperação, webhooks) |
| `schedule.ts` | Cálculo de slots livres, prevenção de colisões `[startAt, endAt)`, buffers, exceções e holds de 15 min |
| `payments/` + `payment-provider.ts` | Provedores de pagamento (Mercado Pago, PagBank, InfinitePay, PIX Direto), idempotência e webhooks |
| `video-provider.ts` + `google-calendar.ts` | Provedores de teleconsulta (PeerJS, Google Meet OAuth, Jitsi) e gating de 15 min para paciente |
| `email/` + `integrations-*.ts` | Roteador de e-mail, WhatsApp, SMS, testes de conexão e verificação de saúde dos canais |
| `notifications.ts` | Motor de envio de lembretes, templates e registro em `MessageLog` |
| `site-sections.ts` | Schema Zod e defaults das 9 seções do Site + atribuição fixa `DEVELOPER_ATTRIBUTION` (`KelvynK`) |
| `minisite-media.ts` + `minisite-icons.ts` | Reconhecimento de mídia por assinatura binária (JPG/PNG/WebP/MP4/WebM/ZIP), velocidades e ícones do Hero |
| `hero-color-detector.ts` | Detector de cor de fundo nas bordas do Hero (com peso anti-vinheta para fotos/vídeos de estúdio) |
| `site-media-cleanup.ts` | Limpeza segura de arquivos órfãos/substituídos com verificação de referências ativas e locks de backup |
| `theme-presets.ts` | Presets de tema, contraste WCAG 2.1 AA (`calculateContrastRatio`, `resolveAccessibleButtonBg`) |
| `sanitize.ts` | Sanitização estrita de HTML para páginas informativas e conteúdos do Site (anti-XSS) |
| `backup.ts` + `auto-backup.ts` | Backup ZIP completo (banco + arquivos + manifesto SHA-256), restauração com lock e política de retenção |
| `health-monitor.ts` | Verificações automáticas de saúde (12h), alertas e status operacional |
| `forms-system.ts` + `forms-pdf.ts` | Modelo permanente de Anamnese, formulários dinâmicos e geração de PDF das respostas |
| `file-validation.ts` | Validação de tipo MIME, tamanho e segurança contra path traversal |
| `phone-utils.ts` + `utils.ts` | Normalização de WhatsApp (DDI 55), formatação de BRL em centavos, datas e rótulos pt-BR |

---

## 4. Conceitos Críticos que Toda Pessoa / IA Precisa Saber

### 4.1 Criptografia em Repouso (`src/lib/db-encryption.ts`)
- O cliente `prisma` exportado por `src/lib/prisma.ts` **criptografa automaticamente na escrita e descriptografa na leitura** todos os modelos listados em `MODEL_ENCRYPTION_MAP`.
- **Dois modos de criptografia:**
  - `"random"` (`enc:v1:...`): AES-256-GCM com IV aleatório (prontuários, nomes, CPFs, senhas hash, configurações).
  - `"deterministic"` / `"deterministic_lower"` (`enc:d1:...`): AES-256-GCM SIV determinístico que permite `where: { email }` e índices `@unique` no MySQL.
- **Chave mestre:** usa `PSI_ENCRYPTION_KEY` (prioritária) ou `JWT_SECRET` (fallback). **Nunca alterar em produção após existir dados no banco.**
- **Exceção intencional:** `SupportMonitoringConfig` não é criptografado nos campos de contato (apenas `apiPasswordHash` usa bcrypt).
- **Atenção em scripts externos:** qualquer script Node que precise ler/escrever dados no MySQL **deve** envolver o `PrismaClient` com `createEncryptedPrismaClient(new PrismaClient())` (nunca gravar e-mail ou campos sensíveis em texto puro com `PrismaClient` cru!).

### 4.2 Autenticação, Recuperação e Fallback
- Cookie de sessão: `psi_auth_token` (JWT HS256, `HttpOnly`, `7d`).
- **Nunca confiar apenas no middleware ou layout:** toda API admin deve chamar `await requireAdmin()` e toda API de paciente deve chamar `await getCurrentUser()` verificando titularidade (`patientId`).
- **Lookups de login/recuperação:** usar sempre `findAdminByEmailResilient` e `findPatientByEmailResilient` (`src/lib/auth-lookup.ts`) em vez de `findUnique` direto em rotas de autenticação, garantindo auto-cura de contas legadas.
- **Emergência do titular:** `POST /api/auth/admin-emergency-reset` permite redefinir e-mail e senha do admin usando `ADMIN_SETUP_CODE` (da `.env`), com rate limit e auditoria.

### 4.3 Dinheiro e Datas
- **Dinheiro:** SEMPRE em **centavos inteiros (`Int`)** (`priceCents`, `amountCents`, `totalPriceCents`). Nunca usar `Float`.
- **Datas:** SEMPRE armazenadas em **UTC** no banco e formatadas no fuso horário do consultório (padrão `America/Sao_Paulo`).

### 4.4 UI, Design System, Toasts e Modais
- **Zero `alert()` / `confirm()` / `prompt()` nativos do navegador.** Sempre usar `useToast()` e `useConfirm()` de `src/components/ui/feedback-provider.tsx` (já montado globalmente em `src/app/layout.tsx`).
- **Ícones:** importar sempre de `pulsoicon-react` (não usar `lucide-react`, pois o projeto migrou para Pulso Icons).
- **Variantes de `<Button>`:** `"primary" | "secondary" | "outline" | "ghost" | "destructive" | "link"` (não existe `"danger"`).
- **Variantes de `<Badge>`:** `"success" | "default" | "warning" | "simulated" | "secondary" | "outline" | "destructive"` (não existe `"info"`).
- **Largura no Desktop:** controlada centralmente pela escala ergonômica em `src/lib/layout-containers.ts` aplicada nos shells `admin/layout.tsx` e `paciente/layout.tsx` (`reading` `max-w-3xl`, `focused` `max-w-4xl`, `standard` `max-w-6xl` ~75–80%, `wide` `max-w-[1360px]` para Agenda/editor split-view); páginas internas usam `w-full` sem duplicar `max-w-*`.
- **Site Público (`/`, `/agendar`, `/login`, `/cadastro`):** sempre renderiza em tema claro (`data-theme="light"`), usando `--primary-text` e `--button-bg` calculados para contraste WCAG AA (`>= 4.5:1`).

### 4.5 Uploads, Mídias e `.gitignore`
- `public/uploads/branding/`: arquivos de identidade visual usam **nomes fixos** (`logo.<ext>`, `logoHorizontal.<ext>`, `favicon.<ext>`), sobrescrevendo a versão anterior no upload e retornando `?v=<timestamp>`. Servidos em produção via rewrite `/uploads/:path*` → `/api/uploads/:path*` com `ETag` e `must-revalidate`.
- `public/uploads/**`, `storage/uploads/**`, `storage/backups/**`, `storage/minisite/**` ficam no `.gitignore` (somente `.gitkeep` é versionado).

### 4.6 Campos do `AuditLog`
Ao gravar auditoria (`prisma.auditLog.create`), os campos oficiais no schema são:
```ts
{
  userId: string,
  userRole: "ADMIN" | "PATIENT",
  action: string,
  resource: string,
  resourceId: string,
  details?: string, // JSON.stringify(...) — NUNCA gravar senhas ou texto clínico bruto
  ipAddress?: string,
}
```

---

## 5. Armadilhas Comuns e Regras de Ouro (Evite Quebrar Testes!)

1. **Testes contratuais em `tests/`:** vários testes leem o código-fonte de `src/` para validar regras obrigatórias:
   - `tests/site_reorg_terminology_and_footer.test.js`: a UI visível deve usar **"Site"** (nunca "MiniSite"), manter a ordem exata das 9 seções (`sec-1`..`sec-9`), não ter `customHtml` no Site, manter `DEVELOPER_ATTRIBUTION` apontando para `KelvynK`, e manter `siteSectionsConfigSchema.partial().optional()` no `PUT /api/admin/site/settings`.
   - `tests/minisite_media_simplify.test.js`: `minisite-media-slot-card.tsx` não deve expor controles avançados (`FPS`, `type="range"`) e `admin/minisite/page.tsx` não deve conter rótulos legados (`"Modo de Reprodução"`, `"Direção do Loop"`, `"Enquadramento / Posicionamento"`).
   - `tests/profile_settings_and_whatsapp_support.test.js`: dados da conta (`Configurações → Perfil`) devem permanecer isolados dos dados públicos do Site (`Admin → Site`).
2. **Alterou `prisma/schema.prisma`?**
   - É **obrigatório** atualizar `docs/DICIONARIO_DADOS.md` (e docs correlatos) na mesma tarefa e rodar `npm run docs:db:check`!
3. **Build em Windows / Produção:**
   - Use `npx next build --webpack` (o mesmo configurado em `npm run build`).
   - Em Windows PowerShell 5.1, não encadeie comandos com `&&`; use `; if ($LASTEXITCODE -eq 0) { ... }`.
4. **Antes de considerar qualquer entrega pronta (*Definition of Done*):**
   ```bash
   npx tsc --noEmit
   npm test
   npm run docs:db:check   # sempre que tocar em schema.prisma
   npm run build
   ```
