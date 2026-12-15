# PSI — Arquitetura de Banco de Dados e Modelagem Relacional (DATABASE.md)

Este documento especifica o modelo relacional de dados do **PSI — Sistema de Gestão de Consultórios**, seus relacionamentos, índices, regras de integridade e invariantes de domínio.

---

## 1. Princípios de Modelagem

1. **Separação de Ciclos de Vida:**
   - O status do agendamento (`AppointmentStatus`: `PENDING_CONFIRMATION`, `CONFIRMED`, `COMPLETED`, `CANCELLED`, `LATE_CANCELLED`, `NO_SHOW`) **não** é sobrecarregado com status financeiro ou de teleconsulta.
   - Em pedidos do site, `Appointment.publicRequest` exige confirmação do administrador e permite cobrança posterior. As consultas legadas com cobrança em aberto seguem a política de conciliação. A migração de conciliação registra os agendamentos legados corrigidos em `AuditLog` com a ação `APPOINTMENT_PAYMENT_STATUS_RECONCILED`.
   - `AppointmentHold` usa uma transação serializável para gravar a reserva pública. Novas tentativas com o mesmo token e intervalo recuperam o registro ativo com a expiração original.
   - O status do pagamento (`PaymentStatus`: `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`, `REFUNDED`) possui seu próprio ciclo de vida e histórico de tentativas (`PaymentAttempt`) e estornos (`Refund`).
   - A aceitação de pacotes (`PackageAcceptanceStatus`: `PROPOSED`, `ACCEPTED`, `REJECTED`, `EXPIRED`) e a presença do paciente são entidades distintas.

2. **Precisão Monetária e Temporal:**
   - Todos os valores financeiros são armazenados como **inteiros em centavos de Real (`Int` representando BRL cents)**. Ex: R$ 150,00 = `15000`.
   - Todas as datas e horas são armazenadas em UTC (`DateTime`). O fuso horário operacional do profissional é lido da configuração do sistema (`timezone`, ex: `America/Sao_Paulo`) para cálculo de regras de disponibilidade e exibição.

3. **Prevenção de Colisões e Concorrência:**
   - `AppointmentHold`: Tabela de pré-reservas atômicas com `expiresAt` e `holdToken` único para evitar colisões entre agendamentos online simultâneos e propostas de pacotes.
   - Verificação em nível de transação no banco de dados (`$transaction`) comparando intervalos abertos `(startAt < existingEndAt AND endAt > existingStartAt)`.

---

## 2. Entidades Principais e Relacionamentos

```mermaid
erDiagram
    AdminAccount ||--o{ Session : "possui"
    AdminAccount ||--o{ AuditLog : "registra"
    
    Patient ||--o{ Guardian : "possui (se menor)"
    Patient ||--o{ ConsentAcceptance : "aceita"
    Patient ||--o{ PatientProfileChangeRequest : "solicita"
    Patient ||--o{ Appointment : "agenda"
    Patient ||--o{ AppointmentPackage : "contrata"
    Patient ||--o{ AnamnesisSubmission : "preenche"
    Patient ||--o{ ClinicalRecord : "recebe histórico"
    Patient ||--o{ StoredFileShare : "acessa"
    
    Service ||--o{ Appointment : "define regras"
    Service ||--o{ AppointmentPackage : "integra"
    
    Appointment ||--o| VideoMeeting : "possui sala"
    Appointment ||--o| Payment : "vincula pagamento"
    Appointment ||--o| ClinicalRecord : "gera prontuario"
    
    AppointmentPackage ||--o{ Appointment : "composto por"
    AppointmentPackage ||--o| Payment : "vincula pagamento"
    
    Payment ||--o{ PaymentAttempt : "tentativas"
    Payment ||--o{ Refund : "estornos"
    
    AnamnesisTemplate ||--o{ AnamnesisSubmission : "baseia"
    StoredFile ||--o{ StoredFileShare : "concede acesso"
```

---

## 3. Descrição Detalhada dos Modelos

### 3.1 Autenticação e Administrador

O token e o cookie de acesso administrativo têm validade de sete dias. Somente o administrador recebe uma sessão de acesso.
- `AdminAccount`: Dados do profissional titular (`id`, `name`, `email`, `passwordHash`, `phone`, `crpCrm`, `mustChangePassword`, `twoFactorEnabled`, `twoFactorSecret`, `twoFactorRecoveryCodes`, `twoFactorEnabledAt`, `failedLogins`, `lockedUntil`, `createdAt`, `updatedAt`).
- `Session`: Sessões ativas autenticadas (`id`, `token`, `userId`, `userRole`, `expiresAt`, `ipAddress`, `userAgent`).

### 3.2 Pacientes e Responsáveis
- `Patient`: Cadastro interno do paciente (`id`, `fullName`, `email`, `passwordHash`, `phone`, `cpf`, `birthDate`, `isMinor`, `gender`, `address`, `emergencyContact`, `smsOptIn`, `smsOptInAt`, `isActive`, `createdAt`, `updatedAt`).
- E-mail opcional de contato sem restrição de unicidade, WhatsApp opcional gravado como string vazia na ausência de número e campos de login conservados para compatibilidade histórica.
- `Guardian`: Dados do responsável legal caso o paciente seja menor (`id`, `patientId`, `fullName`, `cpf`, `phone`, `email`, `relationship`).
- O cadastro administrativo, inclusive o iniciado na agenda, exige nome, CPF de 11 dígitos e telefone para criar o vínculo `Guardian` de pacientes menores.
- `PatientProfileChangeRequest`: Histórico de solicitações de alteração de dados sensíveis (`id`, `patientId`, `field`, `oldValue`, `newValue`, `status`, `reviewedAt`, `reviewedBy`).
- `PatientEmailChangeToken`: Tokens temporários e criptografados (SHA-256) para validação autônoma e segura de troca de e-mail (`id`, `patientId`, `oldEmail`, `newEmail`, `tokenHash`, `expiresAt`, `usedAt`, `ipAddress`, `createdAt`).
- `PatientRegistrationChallenge`: Histórico de desafios do cadastro público descontinuado por endereço normalizado, indexado pelo HMAC do e-mail. Armazena o HMAC do código, vencimento, limites e tentativas. O consumo e a criação do paciente são atômicos.
- `PatientRegistrationQuota`: Contadores temporários por IP e instalação para limitar o envio de códigos. As chaves usam HMAC. Desafios e quotas são excluídos da exportação, e a restauração invalida desafios pendentes no destino.
- `ConsentAcceptance`: Aceite formal de termos e políticas LGPD (`id`, `patientId`, `policyType`, `policyVersion`, `ipAddress`, `acceptedAt`).

### 3.3 Serviços e Disponibilidade
- `Service`: Catálogo de procedimentos (`id`, `name`, `description`, `priceCents`, `isFree`, `durationMinutes`, `bufferMinutes`, `modality` [PRESENTIAL/ONLINE/BOTH], `confirmationPolicy`, `cancellationNoticeDays`, `isActive`).
- `WeeklyAvailability`: Grade padrão de funcionamento (`id`, `dayOfWeek` [0-6], `startTime` [HH:mm], `endTime` [HH:mm], `isActive`).
- `AvailabilityException`: Exceções de horários e dias bloqueados (`id`, `date`, `startTime`, `endTime`, `isBlocked`, `reason`).

### 3.4 Agendamentos e Reservas
- `Appointment`: Consultas registradas (`id`, `publicRequest`, `patientId`, `serviceId`, `packageId`, `startAt`, `endAt`, `modality`, `status`, `isAdminOverride`, `cancellationReason`, `cancelledAt`, `cancelledBy`, `isLateCancellation`, `noShowRecordedAt`, `meetingUrlSnapshot`, `createdAt`, `updatedAt`).
- `AppointmentHold`: Bloqueios temporários de horários durante o pedido público ou proposta de pacote (`id`, `holdToken`, `startAt`, `endAt`, `serviceId`, `patientId`, `packageId`, `expiresAt`, `createdAt`).

### 3.5 Pacotes e Recorrências
- `AppointmentPackage`: Pacotes fechados de consultas (`id`, `patientId`, `title`, `description`, `totalPriceCents`, `status` [PROPOSED/ACCEPTED/REJECTED/EXPIRED], `expiresAt`, `acceptedAt`, `createdAt`).

### 3.6 Financeiro e Pagamentos
- `Payment`: Registro da cobrança (`id`, `adminCheckout`, `appointmentId`, `packageId`, `patientId`, `amountCents`, `status` [PENDING/APPROVED/REJECTED/CANCELLED/REFUNDED], `method` [ONLINE_SIMULATED/IN_PERSON/WHATSAPP_ARRANGED/MERCADO_PAGO/ASAAS/PAGBANK/INFINITEPAY/PIX_DIRECT], `isSimulated`, `externalReference`, `gatewayProvider`, `gatewayPaymentId`, `gatewayStatus`, `pixQrCode`, `pixQrCodeBase64`, `checkoutUrl`, `confirmedAt`, `confirmedBy`).
- Links de checkout gerados pelo administrador têm `adminCheckout = true` e ficam fora da rotina de expiração automática legada.
- `PaymentAttempt`: Histórico de tentativas do gateway simulado ou real (`id`, `paymentId`, `amountCents`, `rawStatus`, `rawResponse`, `createdAt`).
- `Refund`: Registro de estornos totais ou parciais (`id`, `paymentId`, `amountCents`, `reason`, `refundedAt`, `refundedBy`).
- `GatewayConfiguration`: Configurações independentes de provedores de pagamento criptografadas em repouso (`MERCADO_PAGO`, `ASAAS`, `PAGBANK` / PagSeguro, `INFINITEPAY`, `PIX_DIRECT` Taxa 0% via BR Code EMVCo e `IN_PERSON`).
- `PaymentWebhookEvent`: Registro idempotente de eventos de webhooks recebidos dos gateways (`provider`, `eventId`, `eventType`, `paymentId`, `processedStatus`).

### 3.7 Módulo Clínico
- `AnamnesisTemplate`: Formulários de anamnese configuráveis (`id`, `title`, `description`, `version`, `fieldsJson`, `isActive`).
- `AnamnesisSubmission`: Respostas preenchidas pelo paciente (`id`, `templateId`, `patientId`, `answersJson`, `status` [PENDING_REVIEW/APPROVED/REVISION_REQUESTED], `reviewedAt`, `notes`).
- `PatientFormAssignment`: Conteúdo congelado e respostas de formulário. A página externa usa assinatura vinculada à atribuição. Uma atualização condicional registra a primeira resposta válida e impede novos envios.
- `ClinicalRecord`: Prontuário eletrônico da sessão (`id`, `appointmentId`, `patientId`, `sessionDate`, `noteRichText`, `moodRating` [1-10], `createdAt`, `updatedAt`).
- `ClinicalRecordRevision`: Histórico de revisões e auditoria do prontuário (`id`, `recordId`, `contentSnapshot`, `revisedAt`, `revisedBy`).
- `StoredFile`: Arquivos privados armazenados em disco (`id`, `title`, `description`, `originalName`, `storedFileName`, `mimeType`, `sizeBytes`, `category`, `uploadedBy`, `createdAt`).
- `StoredFileShare`: Vínculo de arquivo privado com a ficha interna, mantendo campos históricos de permissão (`id`, `fileId`, `patientId`, `canDownload`, `expiresAt`, `revokedAt`, `sharedAt`).

### 3.8 Comunicação, Configuração e Auditoria

As referências de mídia pública guardam o caminho da versão publicada. Salvar uma imagem nova troca a referência para o arquivo correspondente àquela posição.
- `VideoMeeting`: Dados da sala de vídeo (`id`, `appointmentId`, `provider`, `roomName`, `psiEntryToken`, `conferenceUrl`, `calendarEventId`, `createdAt`).
- `NotificationTemplate`: Modelos de mensagens legados (`id`, `type`, `channel` [EMAIL/WHATSAPP/SMS], `subject`, `bodyTemplate`).
- `NotificationDelivery`: Registro de disparos, tentativas e auditoria de entrega de mensagens externas via SMTP, SMS (TextBee) ou WhatsApp (Meta Cloud API / OpenWA) (`id`, `recipient`, `maskedRecipient`, `channel`, `templateType`, `messageType`, `subjectOrCategory`, `provider`, `providerMessageId`, `attemptCount`, `attemptedAt`, `acceptedAt`, `deliveredAt`, `failedAt`, `status`, `simulated`, `errorCode`, `sanitizedErrorMessage`, `relatedAppointmentId`, `metadataJson`, `createdAt`, `updatedAt`).
- `Notification`: Notificações internas persistentes no aplicativo para Admin e Paciente (`id`, `recipientId`, `recipientRole`, `eventType`, `title`, `message`, `targetUrl`, `isRead`, `readAt`, `relatedEntityType`, `relatedEntityId`, `createdAt`).
- `SharedNotificationTemplate`: Mensagens padrão unificadas por tipo de evento (`id`, `eventType`, `title`, `body`, `deliveryMode`, `updatedAt`).
- `SiteSettings`: Configurações visuais, textos e seções configuráveis do Site (`sectionsConfigJson`), logos (padrão e horizontal), favicon, tema global (`themeName`), paleta de cores customizável (primária, secundária, destaque, botões, fundo, texto), 3 áreas de mídia com reconhecimento automático de formato (Hero Desktop em `storage/minisite/top/`, Hero Mobile em `storage/minisite/top-mobile/` com fallback para o Hero Desktop, e Sobre Mim único compartilhado em `storage/minisite/sobre/`), controle simplificado de velocidade (`0.5x`, `1x`, `2x` via `heroPlaybackSpeed`, `heroMobilePlaybackSpeed`, `aboutPlaybackSpeed`), uma cor de fundo para a capa e os fluxos públicos, com detecção automática e fallback para a cor detectada na mídia móvel (`heroBgMode`, `heroBgDetectedColor`, `heroBgCustomColor`, `heroBgStatus`, `heroBgMediaRef`, `heroMobileBgDetectedColor`, `heroMobileBgStatus`, `heroMobileBgMediaRef`), benefícios e ícones do Hero, dados de localização física com Google Maps (com opção de desativação para profissionais 100% online), integração com WhatsApp e configurações de rodapé.
  - O array `sectionsConfigJson.diferenciais.items` guarda a ordem e a configuração de cada card. `sectionsConfigJson.atendimentos.cardMedia` guarda a mídia por ID de serviço e pode ser alterado no editor do site ou no catálogo de Serviços. Em ambos, `mediaMode` escolhe foto ou ícone. Fotos enviadas ficam em `storage/minisite/diferenciais/` e são referenciadas por `portraitUrl`, incluído na coleta de mídias para backup e limpeza.
  - O array `sectionsConfigJson.siteServiceOrder` guarda a ordem dos IDs de `Service` para a seção de Atendimentos do site. Os serviços ativos sem posição salva são exibidos depois dos serviços ordenados, do menor para o maior preço.
  - `sectionsConfigJson.atendimentos.ctaLabel` define o texto do botão inferior. A leitura converte os rótulos anteriores “Agendar” e “Ver todas as demandas & agendar” para “Agende aqui!”.
- `ProfessionalProfile`: Dados do profissional (nome, biografia, foto, CRP/CRM).
- O setup inicial grava `SiteSettings` e `ProfessionalProfile` na mesma transação da conta titular. Os novos registros recebem a paleta verde-oliva, os textos da Mariana, as URLs das imagens incluídas na aplicação e os indicadores da capa. O comando `npm run db:sync-branding`, executado pelo build após as migrações, atualiza instalações anteriores em uma transação serializável. O evento `INITIALIZE_CHAMADA_FISIO_BRANDING` em `AuditLog` evita reaplicar os padrões em implantações futuras.
- `LegalPage`: Conteúdo dos termos legais (Privacidade, Termos, Cookies, LGPD).
- `SystemSettings`: Preferências globais (fuso horário, prazos, provedor de vídeo ativo [Jitsi/PeerJS/Meet], sinalização PeerJS WebRTC com suporte STUN/TURN, integração Google Meet OAuth com Google Calendar API, monitor automático de disponibilidade a cada 12h com failover em cascata de vídeo `GOOGLE_MEET -> JITSI -> PEERJS` e desativação automática de gateways de pagamento offline, agendamento automático de backups [`autoBackupEnabled`, `autoBackupFrequency` (`DAILY`/`WEEKLY`/`MONTHLY`), `maxBackupsRetained`, `autoBackupLastRunAt`], canais independentes de E-mail [Padrão `.env` ou SMTP Personalizado com health status real e estratégia de fallback], SMS via TextBee [Cloud/Self-Hosted, dispositivo Android, API Key criptografada AES-256-GCM], WhatsApp exclusivo [Meta Official Cloud API ou OpenWA com saúde real], flags de pagamento).
- `EmailProviderConfig`: Configuração individual de múltiplos provedores de e-mail para roteamento gratuito (`GMAIL`, `BREVO`, `MAILJET`, `RESEND`, `MAILGUN`, `CUSTOM_SMTP`) com toggle de ativação, toggle de limite diário (`enforceDailyLimit`), cota configurável (`dailyLimit`), contador diário com reset automático em `America/Sao_Paulo` (`sentTodayCount`, `sentTodayDate`), credenciais SMTP criptografadas em repouso (`smtpPassEncrypted`) e failover automático entre provedores ativos.
- `SupportMonitoringConfig`: Tabela dedicada de suporte técnico (`id`, `contactName`, `contactPhone`, `contactEmail` em texto puro e `apiPasswordHash` criptografado/hasheado via `bcrypt` como único campo protegido) utilizada para autenticar e alimentar o contato de suporte no endpoint `GET /api/technical/status`.
- `AuditLog`: Log de segurança de operações sensíveis (`id`, `userId`, `userRole`, `action`, `resource`, `resourceId`, `details`, `ipAddress`, `createdAt`).
- `TechnicalAccessLog`: Log de acessos ao endpoint `/api/technical/status`.
- `NotificationDelivery.historyHiddenAt`: Indica que o registro de e-mail saiu do histórico administrativo. As agregações técnicas incluem esse registro. O backup preserva o campo ao restaurar os dados.
- Os comunicados de **Envios em massa** usam `NotificationDelivery.templateType = BULK_EMAIL` e `idempotencyKey` única por profissional, lote e paciente.
- As preferências e os registros legados de mensageria permanecem no banco. O fluxo atual de lembretes usa aplicativo e e-mail, e a recuperação de senha usa e-mail ou atendimento assistido.
- Logos, favicons e ícones enviados usam `PUBLIC_UPLOADS_DIR` quando configurado. O mesmo diretório participa do backup e da restauração.
- `BackupJob`: Registro de backups gerados e integridade (`id`, `filename`, `sizeBytes`, `checksumSha256`, `status`, `details`, `createdAt`).

---

## 4. Criptografia Transparente em Repouso (`AES-256-GCM`)
- Todos os campos de dados textuais e JSON de todas as tabelas (exceto os 3 campos de contato de `SupportMonitoringConfig`) são criptografados automaticamente em repouso pela extensão Prisma em `src/lib/db-encryption.ts` (`enc:v1:...` aleatório, `enc:d1:...` determinístico para chaves únicas/índices e wrapper `{"__psi_enc__":"enc:v1:..."}` para colunas `Json`).
