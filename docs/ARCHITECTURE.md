# Chamada PSI — Arquitetura do Sistema e Especificação Técnica

O **Chamada PSI (v1.0)** é um sistema de gestão de consultórios projetado especificamente para psicólogos e psiquiatras, estruturado como uma aplicação **standalone / single-tenant** em **Next.js 16 (App Router)** com **React 19**, **TypeScript Strict**, **Tailwind CSS v4** e banco relacional **MySQL/MariaDB** via **Prisma ORM 6** com criptografia transparente em repouso.

---

## 1. Visão Geral da Arquitetura

O sistema adota uma arquitetura monolítica modular em camadas: regras críticas (agenda, segurança, pagamentos, backup, criptografia, sanitização e detecção de cor) ficam isoladas em `src/lib/*` e são consumidas pelos Route Handlers (`/api/*`) e Server Components.

```mermaid
flowchart TD
    Client["Navegador Desktop / Mobile"]

    subgraph Frontend["Camada de Apresentação (Next.js 16 App Router)"]
        PublicRoutes["Site Público & Auth: /, /agendar, /login, /cadastro, /setup, /recuperar-senha"]
        AdminRoutes["Painel Profissional: /admin/* (27 páginas)"]
        PatientRoutes["Portal do Paciente: /paciente/* (9 páginas)"]
        UIKit["Design System (Tailwind v4 + Pulso Icons + ThemeProvider + FeedbackProvider Toast/Confirm)"]
    end

    subgraph Backend["Camada de Aplicação & APIs (142 Route Handlers)"]
        AuthLayer["Auth & Autorização: JWT HS256 + 2FA TOTP + auth-lookup.ts (fallback legado)"]
        ScheduleEngine["Motor de Agenda & Concorrência (schedule.ts)"]
        PaymentEngine["Multi-Gateway & Webhooks (payments/*: Mercado Pago, PagBank, InfinitePay, PIX)"]
        VideoEngine["Teleconsulta Gated (video-provider.ts: PeerJS, Google Meet, Jitsi)"]
        FormsBackup["Formulários PDF + Backup SHA-256 + Health Monitor 12h"]
        MediaEngine["Mídias do Site + Detector de Cor Hero + Uploads Privados"]
    end

    subgraph Persistence["Persistência & Armazenamento"]
        EncryptedPrisma["Prisma ORM + Extensão AES-256-GCM (42 modelos, 13 enums)"]
        MySQL[("MySQL / MariaDB")]
        PrivateDisk[("storage/uploads, storage/minisite, storage/backups")]
        BrandingDisk[("public/uploads/branding (logo/favicon fixos) + /api/uploads")]
    end

    Client --> Frontend
    Frontend --> Backend
    Backend --> Persistence
```

---

## 2. Separação de Áreas e Papéis

O produto possui **exatamente dois papéis** (`Role`: `ADMIN` e `PATIENT`), sem multi-tenancy (`tenantId`):

- **Público (`/` até `/termos-de-uso`):** Site institucional em 9 seções, agendamento guiado em 3 etapas, autocadastro de paciente, login, recuperação de senha (incluindo recuperação emergencial do titular via `ADMIN_SETUP_CODE`), setup inicial (`/setup`) e páginas legais (LGPD, Privacidade, Termos, Ética).
- **Profissional Titular (`/admin/*`):** Dashboard executivo, Agenda semanal/mensal, Pacientes e Prontuários sigilosos, Documentos privados, Formulários clínicos, Serviços/Pacotes/Horários, Financeiro, Site & Mídias, Páginas Informativas, Lembretes e Logs de Mensagens, Integrações, Backup e Configurações.
- **Paciente (`/paciente/*`):** Painel de próximas consultas e acesso à teleconsulta, Perfil e verificação de e-mail, Anamnese e Formulários atribuídos, Financeiro e aceite atômico de pacotes, Documentos compartilhados e Notificações.

---

## 3. Fluxo de Agendamento e Concorrência Atômica

Para impedir colisões (*race conditions*) entre pacientes simultâneos ou com a agenda do profissional, o motor `src/lib/schedule.ts` utiliza intervalos semiabertos `[startAt, endAt)`, buffers de preparo e reservas temporárias (*Draft Holds*):

```mermaid
sequenceDiagram
    actor Paciente as Paciente
    participant Web as Interface /agendar
    participant API as /api/booking/draft-hold
    participant Engine as schedule.ts
    participant DB as MySQL (Prisma)

    Paciente->>Web: Seleciona Serviço, Data e Horário
    Web->>API: POST /api/booking/draft-hold (serviceId, startAt)
    API->>Engine: Valida grade semanal + exceções + buffers + appointments + holds ativos
    alt Conflito Detectado
        Engine-->>API: Slot ocupado
        API-->>Web: 409 Conflict
    else Slot Livre
        Engine->>DB: Cria AppointmentHold (expira em 15 min)
        API-->>Web: 200 OK (holdId)
        Paciente->>Web: Confirma Agendamento
        Web->>API: POST /api/booking/confirm (holdId)
        API->>DB: Transação atômica: converte Hold em Appointment + Payment opcional
        API-->>Web: 201 Created
    end
```

---

## 4. Camada de Segurança e Privacidade

1. **Autenticação & Sessão (`src/lib/auth.ts`):**
   - JWT `HS256` assinado via `jose`, armazenado em cookie `HttpOnly` (`psi_auth_token`), `SameSite=Lax`, `Secure` em produção.
   - Bloqueio progressivo contra força bruta (5 falhas → bloqueio de 15 min) + rate limiting por IP (`src/lib/rate-limit.ts`).
   - **2FA (TOTP)** opcional com códigos de recuperação para a conta `ADMIN` (`src/lib/two-factor.ts`).
   - **Login resiliente (`src/lib/auth-lookup.ts`):** suporta contas legadas em texto puro ou criadas na transição `JWT_SECRET` ↔ `PSI_ENCRYPTION_KEY`, re-criptografando automaticamente após autenticação bem-sucedida.
2. **Criptografia em Repouso Transparente (`src/lib/db-encryption.ts`):**
   - Extensão Prisma (`createEncryptedPrismaClient`) aplica **AES-256-GCM** automaticamente em escrita e leitura para todos os modelos sensíveis (aleatória `enc:v1:` e determinística SIV `enc:d1:` para campos indexados como `email`).
   - Única exceção intencional: `SupportMonitoringConfig` mantém contatos de suporte legíveis em texto puro, armazenando apenas `apiPasswordHash` com bcrypt.
3. **Autorização em Camadas:**
   - Todas as rotas de API e Server Actions validam `requireAdmin()` / `getCurrentUser()` no servidor.
   - `ClinicalRecord` é estritamente restrito ao `ADMIN`; pacientes recebem `403 Forbidden`.
4. **Isolamento de Arquivos:**
   - Documentos clínicos/compartilhados ficam em `storage/uploads/` (fora de `public/`), baixados apenas via `/api/files/[id]/download` com validação de titularidade, revogação e expiração.
   - Mídias do Site ficam em `storage/minisite/` servidas via `/api/minisite/media/[...path]`.
   - Identidade visual (`logo`, `logoHorizontal`, `favicon`) usa nomes fixos em `public/uploads/branding/` servidos dinamicamente via `/api/uploads/[...path]` com `ETag` e revalidação imediata.
5. **Sanitização & Auditoria:**
   - Conteúdos HTML customizáveis passam por `src/lib/sanitize.ts` (prevenção de XSS).
   - Ações administrativas, alterações de prontuário, exclusões, confirmações financeiras, logins e backups são registrados em `AuditLog` (sem jamais gravar senhas ou conteúdo clínico bruto).
