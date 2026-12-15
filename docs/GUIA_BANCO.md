# PSI — Guia Rápido do Banco de Dados (GUIA_BANCO.md)

Este guia prático foi criado para permitir que desenvolvedores, operadores e profissionais encontrem rapidamente onde qualquer informação do **PSI** está armazenada, sem precisar decifrar arquivos técnicos complexos.

---

## 1. Tabela Resumo: Onde Fica Cada Funcionalidade?

| Funcionalidade | Tabela(s) Física(s) MySQL | Modelo(s) Prisma | Principais Relações | Arquivos de Código de Referência |
| :--- | :--- | :--- | :--- | :--- |
| **Administrador / Titular** | `AdminAccount` | `AdminAccount` | `Session` (1:N) | `src/lib/auth.ts`, `src/app/admin/configuracoes/page.tsx` |
| **Pacientes** | `Patient`, `Guardian` | `Patient`, `Guardian` | `Appointment`, `Payment`, `ClinicalRecord` | `src/lib/patients.ts`, `src/app/admin/pacientes/page.tsx` |
| **Confirmação de e-mail no cadastro público** | `PatientRegistrationChallenge`, `PatientRegistrationQuota` | `PatientRegistrationChallenge`, `PatientRegistrationQuota` | Tabelas temporárias sem vínculo com o paciente até a confirmação | `src/lib/patient-registration-code.ts`, `src/app/api/auth/register-patient/` |
| **Sessões e Login Ativo** | `Session` | `Session` | `AdminAccount`, `Patient` | `src/lib/auth.ts`, `src/app/api/auth/login/route.ts` |
| **Catálogo de Serviços** | `Service` | `Service` | `Appointment` (1:N), `AppointmentHold` (1:N) | `src/app/api/services/route.ts`, `src/app/admin/servicos/page.tsx` |
| **Grade de Horários / Folgas** | `WeeklyAvailability`, `AvailabilityException` | `WeeklyAvailability`, `AvailabilityException` | Isoladas por configuração | `src/lib/availability.ts`, `src/app/admin/agenda/configuracoes/page.tsx` |
| **Consultas Agendadas** | `Appointment` | `Appointment` | `Patient` (N:1), `Service` (N:1), `VideoMeeting` (1:1) | `src/lib/appointments.ts`, `src/app/admin/agenda/page.tsx` |
| **Pré-reservas (Hold 15 min)** | `AppointmentHold` | `AppointmentHold` | `Service` (N:1), `Patient` (N:1) | `src/lib/availability.ts`, `src/app/api/appointments/hold/route.ts` |
| **Pacotes de Sessões** | `AppointmentPackage` | `AppointmentPackage` | `Patient` (N:1), `Appointment` (1:N), `Payment` (1:1) | `src/app/admin/pacotes/page.tsx`, `src/app/paciente/pacotes/page.tsx` |
| **Cobranças, Gateways e Pagamentos** | `Payment`, `PaymentAttempt`, `Refund`, `GatewayConfiguration`, `PaymentWebhookEvent` | `Payment`, `PaymentAttempt`, `Refund`, `GatewayConfiguration`, `PaymentWebhookEvent` | `Appointment` (1:1), `Patient` (N:1) | `src/lib/payments/`, `src/app/admin/financeiro/page.tsx`, `src/app/admin/integracoes/page.tsx` |
| **Anamnese (Fichas e Respostas)** | `AnamnesisTemplate`, `AnamnesisSubmission` | `AnamnesisTemplate`, `AnamnesisSubmission` | `Patient` (N:1), `AnamnesisTemplate` (N:1) | `src/app/admin/anamnese/page.tsx`, `src/app/paciente/anamnese/page.tsx` |
| **Prontuários e Evoluções** | `ClinicalRecord`, `ClinicalRecordRevision` | `ClinicalRecord`, `ClinicalRecordRevision` | `Patient` (N:1), `Appointment` (1:1), `StoredFile` (1:N) | `src/app/admin/prontuarios/page.tsx` (ADMIN EXCLUSIVO) |
| **Arquivos e Anexos (Metadados)**| `StoredFile`, `StoredFileShare` | `StoredFile`, `StoredFileShare` | `ClinicalRecord` (N:1), `Patient` (N:1) | `src/app/api/files/[id]/download/route.ts`, `storage/uploads/` |
| **Salas de Teleconsulta** | `VideoMeeting` | `VideoMeeting` | `Appointment` (1:1) | `src/app/sala-virtual/page.tsx`, `src/lib/video.ts` |
| **Notificações no App (Sininho)**| `Notification` | `Notification` | `recipientId` -> `AdminAccount` ou `Patient` | `src/components/NotificationBell.tsx`, `/api/notifications` |
| **Templates de Mensagens** | `SharedNotificationTemplate`, `NotificationTemplate` | `SharedNotificationTemplate`, `NotificationTemplate` | Isoladas por tipo de evento | `src/app/admin/configuracoes/page.tsx?tab=mensagens` |
| **Configurações da Clínica / Site** | `SiteSettings`, `ProfessionalProfile` | `SiteSettings`, `ProfessionalProfile` | Singleton com `id = "default"` | `src/app/admin/minisite/page.tsx`, `src/app/admin/configuracoes/page.tsx?tab=aparencia` |
| **Configurações Técnicas, Monitor 12h e Integrações (E-mail/SMS/WhatsApp)** | `SystemSettings`, `EmailProviderConfig` | `SystemSettings`, `EmailProviderConfig` | Singleton `id = "default"` + slots de roteamento multi-provedor de e-mail gratuito | `src/app/admin/integracoes/page.tsx`, `src/lib/email/registry.ts`, `src/lib/health-monitor.ts` |
| **Suporte e Acesso à API Técnica** | `SupportMonitoringConfig` | `SupportMonitoringConfig` | Singleton `id = "default"` (única tabela com contato em claro e apenas senha criptografada) | `src/app/admin/configuracoes/page.tsx`, `src/app/api/technical/status/route.ts` |
| **Trilha de Auditoria (LGPD)** | `AuditLog`, `TechnicalAccessLog` | `AuditLog`, `TechnicalAccessLog` | `userId` -> Autor da ação | `src/app/admin/auditoria/page.tsx` |
| **Backups do Sistema e Agendamento** | `BackupJob`, `SystemSettings` | `BackupJob`, `SystemSettings` | Isolada por execução; retenção automática via `maxBackupsRetained` | `src/app/admin/arquivos/page.tsx`, `src/lib/auto-backup.ts`, `storage/backups/` |

---

## 2. Perguntas e Respostas Frequentes

### 1. Onde os usuários são salvos?
No PSI, os usuários **não** ficam misturados em uma única tabela genérica. Eles são salvos em duas tabelas distintas:
- Administrador do consultório: tabela **`AdminAccount`**
- Pacientes cadastrados: tabela **`Patient`**

### 2. Onde fica o administrador?
Na tabela **`AdminAccount`** (modelo Prisma `AdminAccount`).
- O profissional titular possui um único registro nesta tabela com seu nome (`name`), e-mail de acesso (`email`), registro profissional (`crpCrm`) e hash de senha (`passwordHash`).
- **Arquivo de referência:** `src/lib/auth.ts`, `prisma/schema.prisma`.

### 3. Onde ficam os pacientes?
Na tabela **`Patient`** (modelo Prisma `Patient`).
- Cada pedido do site cria uma ficha interna com nome e contatos opcionais. O e-mail é anulável e pode ser compartilhado entre fichas. WhatsApp ausente é armazenado como uma string vazia.
- Se o paciente for menor de 18 anos (`isMinor = true`), os dados de seu responsável legal são salvos na tabela vinculada **`Guardian`**.
- Tanto na ficha de cadastro quanto no novo agendamento do painel, o cadastro administrativo salva nome, CPF com 11 dígitos e telefone do responsável legal para menores.
- **Arquivo de referência:** `src/app/admin/pacientes/page.tsx`, `src/lib/patients.ts`.

### 4. Onde ficam as senhas?

A senha do administrador fica em `AdminAccount.passwordHash` como hash bcrypt. Novas fichas de pacientes são gravadas sem senha. Os campos de autenticação e as sessões históricas de pacientes seguem no esquema para compatibilidade com dados anteriores.

### 5. Quem pode iniciar sessão?

O login e a recuperação consultam `AdminAccount`. O token e o cookie administrativos têm validade de sete dias. O paciente usa links específicos para responder formulários, sem conta própria.

### 6. Onde ficam os agendamentos?
Na tabela **`Appointment`** (modelo Prisma `Appointment`).
- Cada linha representa uma consulta, com data/hora de início (`startAt`), término (`endAt`), modalidade (`modality`: `PRESENTIAL` ou `ONLINE`) e status (`status`: `PENDING_CONFIRMATION`, `CONFIRMED`, `COMPLETED`, `CANCELLED`, etc.). Reservas públicas repetidas com o mesmo token e horário reutilizam o `AppointmentHold` ativo.
- Pedidos do site têm `publicRequest = true` e começam em `PENDING_CONFIRMATION`, sem `Payment`. O envio do pedido consome o hold e grava o agendamento e o paciente na mesma transação. O administrador confirma o pedido e gera o checkout no painel quando necessário.
- Se estiver no meio do processo de agendamento online, o horário fica temporariamente bloqueado na tabela **`AppointmentHold`** por 15 minutos.
- **Arquivo de referência:** `src/lib/appointments.ts`, `src/app/admin/agenda/page.tsx`.

### 7. Como descobrir a qual paciente uma consulta pertence?
Através do campo **`patientId`** na tabela `Appointment`.
- O campo `Appointment.patientId` referencia diretamente a chave primária `Patient.id`.
- No Prisma, basta incluir a relação: `prisma.appointment.findMany({ include: { patient: true } })`.

### 8. Onde ficam os serviços?
Na tabela **`Service`** (modelo Prisma `Service`).
- Armazena o nome da consulta (`name`), preço em centavos (`priceCents`), duração em minutos (`durationMinutes`), intervalo de respiro (`bufferMinutes`) e modalidade permitida (`modality`: `PRESENTIAL`, `ONLINE` ou `BOTH`).
- **Arquivo de referência:** `src/app/admin/servicos/page.tsx`.

### 9. Onde ficam os pagamentos e gateways?
Na tabela **`Payment`** (modelo Prisma `Payment`) e em **`GatewayConfiguration`**.
- O valor da cobrança é gravado no campo `amountCents` (inteiro em centavos de Real: R$ 150,00 = 15000).
- Os meios suportados em `PaymentMethod` incluem `MERCADO_PAGO`, `PAGBANK` (PagBank / PagSeguro), `INFINITEPAY`, `PIX_DIRECT` (Pix Direto Taxa 0% via BR Code EMVCo para qualquer banco), `ASAAS`, `IN_PERSON`, `WHATSAPP_ARRANGED` e `ONLINE_SIMULATED` (apenas dev).
- Cada pagamento se conecta a uma consulta avulsa (`appointmentId`) ou a um pacote de sessões (`packageId`).
- As credenciais criptografadas dos gateways ficam em **`GatewayConfiguration`**, os eventos de webhook em **`PaymentWebhookEvent`**, as tentativas em **`PaymentAttempt`** e eventuais estornos em **`Refund`**.
- **Arquivo de referência:** `src/lib/payments/registry.ts`, `src/app/admin/financeiro/page.tsx`, `src/app/admin/integracoes/page.tsx`.

### 10. Onde ficam as notificações?
Em duas tabelas, dependendo do tipo:
- **Notificações internas (sininho do cabeçalho):** ficam na tabela **`Notification`** (modelo Prisma `Notification`), com `recipientId`, `title`, `message`, `isRead` e `targetUrl`.
- **Registro de e-mails, SMS e WhatsApp externos:** ficam na tabela **`NotificationDelivery`** (modelo Prisma `NotificationDelivery`), que grava para quem foi enviado (mascarado para LGPD), o canal (`EMAIL`, `SMS` ou `WHATSAPP`), o provedor e o status real de aceitação, entrega ou falha.
- **Envios em massa:** cada destinatário gera um `NotificationDelivery` com tipo `BULK_EMAIL` e chave idempotente por lote e paciente. O resultado é auditado.
- **Monitoramento externo:** `/api/technical/status` usa `EmailProviderConfig`, `NotificationDelivery` e `BackupJob` para retornar métricas agregadas. Registros de e-mail removidos da lista têm `historyHiddenAt` preenchido e permanecem nos totais.
- **Arquivo de referência:** `src/components/NotificationBell.tsx`, `src/app/api/notifications/route.ts`.

### 11. Onde ficam as mensagens personalizadas?
Na tabela **`SharedNotificationTemplate`** (modelo Prisma `SharedNotificationTemplate`).
- Contém os modelos editáveis de mensagens para cada evento (ex: `APPOINTMENT_CONFIRMED`, `REMINDER_24H`), com tags dinâmicas como `{nome_paciente}`, `{data}`, `{hora}`, `{servico}` e `{local}`.
- **Arquivo de referência:** `src/app/admin/configuracoes/page.tsx` (aba "Mensagens").

### 12. Onde ficam os prontuários?
Na tabela **`ClinicalRecord`** (modelo Prisma `ClinicalRecord`).
- Contém a anotação de evolução clínica da sessão (`noteRichText`), o resumo (`summary`), a nota de humor (`moodRating`) e a data (`sessionDate`).
- O histórico de alterações anteriores é preservado na tabela **`ClinicalRecordRevision`**.
- **Regra de Sigilo Absoluto:** Apenas o Administrador pode ler esses registros. Nenhuma rota de paciente possui permissão de leitura.
- **Arquivo de referência:** `src/app/admin/prontuarios/page.tsx`.

### 13. Onde ficam os anexos?
Os **metadados** dos anexos (nome original, tamanho em bytes, tipo MIME, data) ficam na tabela **`StoredFile`**.
- As permissões para que um paciente possa baixar um anexo com data de validade ficam na tabela **`StoredFileShare`**.
- **Arquivo de referência:** `src/app/api/files/[id]/download/route.ts`.

### 14. Os arquivos ficam no banco ou no disco?
**No disco físico!**
- Os arquivos físicos (.pdf, .jpg, .png) **NUNCA** são gravados como binários BLOB dentro do MySQL.
- Eles são armazenados de forma criptografada/hasheada no diretório privado local do servidor:
  ```
  storage/uploads/
  ```
- O banco de dados armazena apenas o nome do arquivo gerado no disco (`storedFileName`), o nome original e o tamanho em bytes.

### 15. Onde ficam as configurações de aparência?
Na tabela **`SiteSettings`** (modelo Prisma `SiteSettings`, linha fixa `id = "default"`).
- O primeiro acesso grava a paleta verde-oliva, o perfil de Mariana de Oliveira e os caminhos das mídias da marca incluídas na aplicação. Ao implantar sobre um banco existente, o build executa `npm run db:sync-branding` após as migrações. A sincronização usa a camada de criptografia da aplicação e é aplicada uma vez. Ela preenche valores ausentes, substitui padrões herdados conhecidos e preserva as credenciais e personalizações.
- Guarda os caminhos do logotipo padrão (`logoUrl`), logotipo horizontal (`logoHorizontalUrl`), favicon (`faviconUrl`) e os códigos HEX da paleta de cores:
  - `primaryColor` (cor primária)
  - `secondaryColor` (cor secundária)
  - `accentColor` (cor de destaque)
  - `buttonColor` (cor dos botões)
  - `heroBgMode`, `heroBgDetectedColor`, `heroBgCustomColor`, `heroBgStatus`, `heroBgMediaRef` (cor de fundo compartilhada pela capa e pelos fluxos públicos. Sem cor manual ou detectada, usa o fundo da paleta, com `#F8FAF5` como padrão.)
  - `heroMobileMediaType`, `heroMobileMediaUrl`, `heroMobilePlaybackSpeed`, `heroMobileBgDetectedColor`, `heroMobileBgStatus`, `heroMobileBgMediaRef` (mídia móvel independente e metadados de detecção. A cor detectada na mídia móvel serve de fallback para a cor automática compartilhada.)
  - `heroPlaybackSpeed`, `aboutPlaybackSpeed` (multiplicadores de velocidade `0.5x`, `1x`, `2x` para vídeos e ZIPs)
- O painel oferece lembretes no aplicativo e por e-mail. Registros históricos dos outros canais são preservados no banco para auditoria e compatibilidade.
- O caminho `PUBLIC_UPLOADS_DIR` é compartilhado por uploads públicos, backup e restauração. Use um subdiretório persistente em produção.
- A ordem dos cards fica em `sectionsConfigJson.diferenciais.items`. As opções de mídia dos serviços ficam em `sectionsConfigJson.atendimentos.cardMedia`, por ID do serviço. Nas duas seções, `mediaMode` seleciona foto ou ícone e `portraitUrl` referencia fotos enviadas em `storage/minisite/diferenciais/`. Configurações antigas mantêm os padrões existentes.
- A ordem dos serviços na seção **Atendimentos** fica em `sectionsConfigJson.siteServiceOrder`, um array de IDs de `Service`. A configuração é salva em **Serviços → Ordenar no site**.
- **Serviços → Foto ou ícone** atualiza a entrada do serviço em `sectionsConfigJson.atendimentos.cardMedia`. A gravação das Configurações Gerais atualiza os serviços ativos junto com `SystemSettings`.
- O texto do botão inferior fica em `sectionsConfigJson.atendimentos.ctaLabel` e pode ser editado em **Site → Atendimentos**. O padrão é “Agende aqui!”.
- **Arquivo de referência:** `src/app/admin/configuracoes/page.tsx` (aba "Aparência").

### 16. Como uma alteração no banco afeta o frontend?
No PSI, a comunicação entre o banco e as telas do frontend segue um fluxo previsível:
1. **Banco MySQL** armazena os dados.
2. **Prisma Client** faz a leitura tipada no servidor Next.js.
3. **Rotas de API (`src/app/api/*`)** serializam os dados em JSON e aplicam regras de autorização (`getCurrentUser()`).
4. **Páginas e Componentes React (`src/app/*`)** consomem essas rotas via `fetch` e renderizam os dados na interface.
- Se você adicionar ou renomear uma coluna no banco:
  - Deve atualizar a consulta Prisma correspondente;
  - Deve atualizar o esquema Zod e a tipagem TypeScript da API;
  - Deve ajustar a tela que exibe aquele campo para ler o novo nome;
  - E executar `npm run docs:db:check` para garantir que a documentação foi atualizada!

### 17. Como funciona a persistência de Formulários Clínicos?
- `FormTemplate`: Mantém o modelo e versão do questionário (`DRAFT`, `PUBLISHED`, `ARCHIVED`).
- `FormQuestion`: Guarda as perguntas ordenadas (`orderIndex`) com seus 9 tipos suportados e alternativas (`options` em JSON).
- `PatientFormAssignment`: Registra a atribuição para um paciente específico com um `snapshot` imutável da estrutura do formulário no instante do envio, garantindo que edições posteriores no modelo não alterem respostas históricas.


### Formulários e documentos internos

`PatientFormAssignment` guarda o conteúdo congelado, o estado e as respostas. A URL é assinada para a atribuição e sua assinatura não é armazenada no banco. Um único envio válido passa o registro para `COMPLETED` de forma atômica. O administrador conserva acesso à ficha e ao PDF. Os vínculos em `StoredFileShare` são usados para localizar documentos na ficha interna e o download exige sessão administrativa.

`Payment.adminCheckout` sinaliza links de pagamento gerados pelo administrador, que ficam fora da rotina legada de expiração automática em 30 minutos.
