# PSI — Regras de Negócio e Políticas do Sistema

Este documento detalha as políticas de funcionamento, transições de estado e regras de domínio implementadas no **PSI**.

---

## 1. Agendamento, Disponibilidade e Concorrência

### 1.1 Cálculo de Disponibilidade
- A grade de atendimento é gerada a partir dos registros de `WeeklyAvailability` (dia da semana, horário de início e fim).
- Exceções e bloqueios (`AvailabilityException`) têm precedência sobre a grade semanal, removendo horários bloqueados ou adicionando horários extras.
- O cálculo de conflitos utiliza comparação de intervalos semiabertos:
  $$\text{Conflito} \iff (\text{slotStart} < \text{apptEnd}) \land (\text{slotEnd} > \text{apptStart})$$
- **Buffer de Atendimento:** O intervalo operacional entre atendimentos (`defaultBufferMinutes`) é centralizado nas Configurações Gerais do módulo de Serviços (`SystemSettings`). O motor de agenda garante que o término da consulta mais o buffer não invada o início da próxima sessão.

### 1.2 Separação de Parâmetros de Serviços vs. Configurações Globais

- Ao salvar as Configurações Gerais de Serviços, intervalo, modalidade, política de confirmação e prazo de cancelamento são aplicados aos serviços ativos na mesma transação.
- A aparência configurada em **Serviços → Foto ou ícone** é a mesma usada na seção Atendimentos e na escolha do serviço em Agendar. As fotos publicadas continuam vinculadas ao ID do serviço.
- **Parâmetros Específicos do Serviço:** O formulário de criação/edição de cada serviço em `/admin/servicos` mantém estritamente os campos essenciais do atendimento: Nome, Descrição detalhada, Preço em Reais (com opção de gratuidade), Duração em minutos e visibilidade pública (`isActive`).
- **Políticas Globais de Agendamento:** Fuso horário padrão do consultório (`timezone`), antecedência mínima para reserva (`minBookingNoticeHours`), horizonte máximo de abertura da agenda (`maxBookingHorizonDays`), prazo de cancelamento sem penalidade (`defaultCancellationNoticeDays`), buffer padrão entre sessões (`defaultBufferMinutes`), modalidade padrão (`defaultModality`) e política de confirmação (`defaultConfirmationPolicy`) são centralizados na aba **Configurações Gerais** (`/admin/servicos` -> aba Configurações Gerais) e persistidos na tabela `SystemSettings`. Novos serviços herdam automaticamente esses padrões.

### 1.3 Reserva Temporária (*Draft Hold*)
- Ao selecionar um horário na etapa 2 do agendamento público, o sistema cria um registro `AppointmentHold` com validade de **30 minutos** (meia hora), garantindo tempo hábil para o paciente concluir o pagamento no checkout do gateway escolhido.
- Enquanto o hold estiver ativo, o slot é considerado ocupado para outros usuários.
- Repetir a mesma reserva com o mesmo token recupera a reserva ativa e mantém seu prazo original. Em caso de conflito entre visitantes, somente uma reserva ocupa o intervalo.
- Se a confirmação não for concluída em 30 minutos, o hold expira automaticamente e o horário volta a ficar visível.

### 1.3 Contato via WhatsApp
- O botão "Dúvidas / Agendar via WhatsApp" disponível no MiniSite público gera um link formatado com mensagem descritiva para o aplicativo do WhatsApp.
- **Regra Fundamental:** O contato via WhatsApp **NÃO** cria registro de agendamento (`Appointment`) nem reserva temporária (`AppointmentHold`). O agendamento formal só ocorre através do fluxo de agendamento online ou inserção manual pelo profissional.

### Confirmação e recebimento de consultas avulsas

- Uma consulta com cobrança individual de valor positivo fica em `PENDING_CONFIRMATION` até o pagamento ser aprovado. O agendamento e a cobrança inicial são gravados na mesma transação.
- O pagamento online aprovado confirma automaticamente nas políticas `AUTOMATIC` e `UPON_PAYMENT`. Nas políticas com aprovação do profissional, a consulta permanece pendente até a confirmação administrativa. O recebimento registrado pelo profissional confirma uma consulta pendente.
- A conciliação de registros antigos reclassifica consultas confirmadas com cobrança individual em aberto e registra a alteração na auditoria. Consultas realizadas, faltas, cancelamentos e o aceite de pacotes seguem seus fluxos próprios.

---

## 2. Política de Cancelamento e Falta (No-Show)

### 2.1 Cancelamento Tardio (Regra dos 3 Dias)
- O cancelamento solicitado com **menos de 72 horas (3 dias)** de antecedência do início da sessão é classificado como **Cancelamento Tardio** (`LATE_CANCELLED`).
- O sistema permite o cancelamento para desocupar a agenda, mas registra a infração de política nos metadados da consulta e no histórico do paciente.
- Cancelamentos com antecedência igual ou superior a 72 horas são registrados como cancelamentos normais (`CANCELLED`).

### 2.2 Faltas sem Aviso (*No-Show*)
- O profissional pode marcar a consulta como `NO_SHOW` caso o paciente não compareça.
- A ação é registrada em `AuditLog` e atualiza a taxa de assiduidade do paciente no painel administrativo.

---

## 3. Pacotes de Atendimento (Princípio "Tudo ou Nada")

1. **Criação do Pacote:**
   - O profissional propõe um pacote contendo um conjunto de datas/horários pré-definidos e o valor total com desconto em centavos de Real.
   - O sistema reserva todos os horários do pacote em estado pendente.
2. **Aceite pelo Paciente:**
   - O paciente visualiza a proposta completa em `/paciente/financeiro`.
   - O aceite é atômico: o paciente aceita todos os horários propostos de uma só vez. Todos os agendamentos passam para o status `CONFIRMED`.
3. **Rejeição ou Expiração:**
   - Caso o paciente recuse o pacote ou o prazo expire, **todos** os horários retidos são imediatamente liberados na agenda em uma única transação atômica.

---

## 4. Cadastro de Pacientes e Proteção a Menores

A instalação nova começa com a marca Chamada Fisio, o perfil público de Mariana de Oliveira e a paleta verde-oliva. O site lê o nome público, a especialidade, os textos, os indicadores, as imagens e as cores gravados pelo painel. Na atualização de uma instalação existente, o build sincroniza os campos ausentes e os padrões conhecidos do setup anterior uma única vez. Os dados personalizados pelo titular prevalecem.

Ao alterar o nome completo nas configurações, a conta titular e o perfil profissional são atualizados na mesma transação. O nome público acompanha a mudança quando estava igual ao nome completo. Um nome público escolhido separadamente permanece como foi configurado.

O cadastro público, inclusive na etapa de identificação do agendamento, envia um código de seis dígitos para confirmar o endereço de e-mail. O código vale 10 minutos. A conta e a aceitação dos termos são criadas na mesma transação que consome o código. O paciente segue para o fluxo que iniciou o cadastro.

O mesmo e-mail pode pedir outro código após 60 segundos. Após cinco envios, o próximo fica disponível uma hora depois do último. Cinco códigos incorretos bloqueiam a confirmação e novos envios por uma hora. O servidor também limita a emissão a cinco códigos por IP e 30 por instalação por hora. O envio exige um provedor que entregue a mensagem ao destinatário.

O acesso do profissional e do paciente expira sete dias após a emissão da sessão. O token e o cookie usam a mesma duração.

### 4.1 Menores de 18 Anos
- Pacientes com idade inferior a 18 anos exigem obrigatoriamente os dados do **Responsável Legal**:
  - Nome completo do responsável;
  - CPF válido do responsável;
  - Telefone de contato do responsável;
  - Grau de parentesco / relação legal.
- O consentimento para o atendimento deve ser formalizado pelo responsável legal.
- O agendamento do painel permite escolher um paciente cadastrado ou cadastrar um novo na primeira etapa. O cadastro é salvo nessa etapa e o paciente fica selecionado para escolher o serviço. Para menor de idade, o cadastro exige nome, CPF e telefone do responsável legal.

### 4.2 Edição de Perfil e Alteração Segura de E-mail

- A edição administrativa do cadastro apresenta nome, e-mail, telefone e situação da conta, com ações separadas para redefinir a senha. Dados complementares já registrados continuam vinculados ao paciente.
- **Edição Direta do Perfil:** O paciente autenticado pode editar diretamente seus dados cadastrais (nome completo, CPF, data de nascimento, telefone, endereço, gênero e contato de emergência) em `/paciente/perfil` sem necessidade de aprovação pelo Administrador.
- **Validação e Unicidade do CPF:** O CPF informado é validado numericamente e verificado contra duplicidade no banco de dados (rejeitando CPFs já cadastrados para outros pacientes).
- **Alteração Segura de E-mail de Acesso:**
  - Caso o envio de e-mails (SMTP) esteja ativo: o paciente solicita a troca de e-mail, gerando um token de verificação de uso único com expiração curta (15 minutos) e armazenamento de hash seguro SHA-256 (`PatientEmailChangeToken`). O e-mail de login atual permanece ativo até a confirmação via link recebido na nova caixa postal.
  - Caso o serviço de e-mail (SMTP) esteja indisponível: o sistema **não** altera o e-mail silenciosamente nem finge sucesso. Uma mensagem clara instrui o paciente e o e-mail de login vigente permanece totalmente ativo e seguro.
- **Auditoria Interna e Privacidade:** Atualizações cadastrais e solicitações de troca de e-mail são registradas em `AuditLog` de forma anonimizada, sem expor senhas, tokens brutos ou informações médicas privadas.
- **Histórico Legado:** Registros prévios de `PatientProfileChangeRequest` permanecem preservados para histórico e auditoria administrativa.

### 4.3 Inativação e Retenção de Prontuários
- O profissional pode inativar um paciente para impedir novos agendamentos.
- **Sigilo e Retenção Ética:** O prontuário clínico (`ClinicalRecord`) e as evoluções **nunca são deletados em cascata**, preservando o histórico para atendimento a exigências legais e resoluções dos conselhos de classe (CFP/CFM).

---

## 5. Pagamentos e Finanças

- Todos os valores monetários são expressos como inteiros em centavos de Real (`Int` BRL cents), eliminando imprecisões de ponto flutuante:
  $$\text{R\$} 150,00 \implies 15000$$
- **Gateways Multi-Provedor (`src/lib/payments/`):** O consultório pode ativar simultaneamente um ou mais provedores em `/admin/integracoes?tab=pagamentos`:
  - **Mercado Pago (`MERCADO_PAGO`):** Pix dinâmico (`/v1/payments`) ou Checkout Pro (`/checkout/preferences` com Pix + Cartão) e validação obrigatória de assinatura `x-signature` (HMAC-SHA256 com `timingSafeEqual`).
  - **PagBank / PagSeguro (`PAGBANK`):** API v4 (`/orders` Pix ou `/checkouts` com Pix + Cartão) e validação de assinatura `x-authenticity-token` (SHA-256).
  - **InfinitePay (`INFINITEPAY`):** Checkout Integrado oficial (`api.infinitepay.io/invoices/public/checkout/links`) via InfiniteTag (`handle`) e revalidação ativa via `POST /payment_check` no webhook.
  - **Pix Direto — Taxa 0% (`PIX_DIRECT`):** Emissão offline de QR Code oficial do Banco Central (**BR Code EMVCo** + CRC16-CCITT `0x1021`) + Pix Copia e Cola usando qualquer Chave Pix de qualquer banco brasileiro (PF ou PJ), com taxa zero e conciliação manual pelo profissional em `/admin/financeiro`.
  - **Asaas (`ASAAS`)** e **Pagamento Presencial (`IN_PERSON`)**.
- **Bloqueio de Simulador em Produção:** O método `ONLINE_SIMULATED` é bloqueado em `NODE_ENV=production` para impedir confirmações artificiais.
- **Estorno (*Refund*):** Transiciona o pagamento para `REFUNDED` e cancela a consulta vinculada, registrando data, valor estornado e identificador no log de auditoria.
- **Conciliação Manual:** O profissional pode confirmar pagamentos realizados por meios externos (`IN_PERSON`, `PIX_DIRECT`, `WHATSAPP_ARRANGED`).
- **Monitor Automático de Disponibilidade (12h) e Contingência:** Quando `SystemSettings.autoHealthMonitorEnabled` está ativo (padrão: a cada 12 horas, via `src/lib/health-monitor.ts`, `src/instrumentation.ts` e `/api/cron/health-monitor`), o sistema verifica todos os meios de pagamento habilitados e o provedor de vídeo ativo:
  - **Pagamentos:** qualquer gateway habilitado que falhar na verificação ao vivo é desativado automaticamente (`isEnabled = false`, `healthStatus = "ERROR"`), promovendo outro gateway saudável para padrão se necessário, com alerta ao administrador. Se **todos** os meios de pagamento (inclusive `IN_PERSON`) estiverem desativados/indisponíveis, o agendamento público (`/agendar`) exibe aviso claro de indisponibilidade de pagamento com direcionamento direto ao **WhatsApp** do consultório, e `/api/booking/confirm` rejeita cobranças pagas com HTTP `503`.
  - **Chamadas de Vídeo (Failover em Cascata):** se o provedor de vídeo ativo falhar na verificação ao vivo, aplica-se failover automático exclusivo para consultas futuras seguindo a cascata `GOOGLE_MEET -> JITSI -> PEERJS` (sala integrada nativa do PSI), preservando intactas todas as consultas históricas e notificando o administrador.
- **Agendamento Automático e Retenção de Backups:** O administrador pode configurar em `/admin/arquivos` (`PUT /api/admin/backup/settings`) a execução automática de backups completos (`.zip`) com frequência **Diária** (`DAILY`), **Semanal** (`WEEKLY`) ou **Mensal** (`MONTHLY`), além da quantidade máxima de backups mantidos no servidor (`maxBackupsRetained`, de `1` a `100`). Ao ultrapassar o limite configurado, os backups mais antigos são removidos automaticamente tanto do diretório privado `storage/backups/` quanto da tabela `BackupJob` (sem remover backups em restauração ativa), com auditoria em `AuditLog` (`BACKUP_RETENTION_PRUNED`).
- **Acesso após restauração:** O e-mail, a senha e a autenticação em dois fatores do administrador da instalação de destino são preservados. Backups novos omitem essas credenciais do administrador.
- **Roteamento Multi-Provedor Gratuito de E-mails (`EmailProviderConfig` / `src/lib/email/`):** O administrador pode ativar simultaneamente múltiplos provedores de e-mail (iniciando por **Google / Gmail** 500/dia, **Brevo** 300/dia, **Mailjet** 200/dia, **Resend** 100/dia, **Mailgun** 100/dia e **Hostinger / SMTP Próprio**), somando mais de 1.200 disparos diários gratuitos (custo R\$ 0). Cada provedor possui toggle independente de ativação (`isEnabled`), toggle independente de aplicação de limite diário (`enforceDailyLimit`), cota configurável (`dailyLimit`), contador diário com reset automático à meia-noite no fuso `America/Sao_Paulo` (`sentTodayCount` / `sentTodayDate`) e página dedicada de configuração (`/admin/integracoes/email/[provider]`). Quando um provedor ativo atinge o limite diário (com `enforceDailyLimit = true`) ou apresenta falha SMTP, o roteador distribui automaticamente o disparo para o próximo provedor elegível por ordem de prioridade (`priority ASC, slotNumber ASC`). Se nenhum provedor do pool estiver ativo/configurado, o sistema utiliza o fallback de `SystemSettings`.

---

## 6. Teleconsulta e Controle de Provedores de Vídeo

### 6.1 Seleção Exclusiva de Provedor Padrão de Vídeo (Task 9 / Phase 1, 2 e 3)
- **Um Único Provedor Ativo:** O sistema suporta 3 provedores de teleconsulta arquitetados e totalmente integrados, porém **apenas um provedor é configurado como o padrão ativo** em cada momento, na seguinte ordem prioritária:
  1. `PEERJS`: **PSI Teleconsulta (PeerJS / WebRTC)** — Provedor padrão oficial integrado diretamente ao PSI. Sinalização provisionada automaticamente pelo sistema (sem configuração manual pelo profissional de saúde), com suporte transparente a STUN/TURN sob gestão interna de infraestrutura;
  2. `JITSI`: **Jitsi Meet** — Alternativa mantida com salas integradas nativas criptografadas e domínio customizável;
  3. `GOOGLE_MEET`: **Google Meet** — Alternativa para geração automática de reuniões na Google Agenda do consultório via Google OAuth 2.0 e Google Calendar API.
- **Validação Estrita de Ativação (Gating):**
  - O PSI Teleconsulta (PeerJS) opera como padrão nativo do PSI com sinalização automática interna, pronto para novas instalações e atendimentos.
  - O Google Meet exige Client ID, Client Secret e autorização OAuth concluída com refresh token válido (`googleMeetStatus === "CONNECTED"`).
  - Em caso de falha ou credenciais ausentes em provedores externos, a seleção é rejeitada e o provedor anterior é preservado.
- **Imutabilidade e Preservação de Consultas Históricas:**
  - Alterar o provedor padrão afeta **exclusivamente consultas futuras**.
  - Consultas já agendadas preservam permanentemente o provedor, a sala e o token original com os quais foram criadas (`VideoMeeting.provider`).
  - Históricos clínicos, prontuários e links existentes nunca são regravados ou alterados na troca de provedor.
- **Não Fallback Silencioso:** Se o Google Meet estiver ativo e a API falhar no momento do agendamento, o sistema emite erro transparente para intervenção do administrador, sem alternar silenciosamente para outro provedor.

### 6.2 Janela de Acesso e Autorização de Entrada (*Gating*)
- **Autorização Server-Side Estrita:** A rota `/api/virtual-meeting/[token]` exige autenticação. Apenas o profissional (`ADMIN`) ou o paciente titular daquela consulta específica têm permissão de acesso (401/403).
- **Janela de Acesso do Paciente:** O paciente só é liberado para entrar na sala a partir de **15 minutos antes** do horário de início da sessão. Tentativas prévias recebem mensagem com contador regressivo.
- **Acesso do Profissional:** O profissional possui acesso irrestrito para preparação da sala a qualquer momento.

---

## 7. Mensageria, Notificações e Histórico de Entregas

### 7.1 Idempotência e Disparo de Lembretes
- O disparador de lembretes (`/api/notifications/run-reminders`) é idempotente: verifica registros já existentes em `NotificationDelivery` antes de realizar novos disparos para evitar mensagens repetidas a pacientes.
- Somente o profissional titular pode enviar comunicados a pacientes ativos com e-mail válido. Cada destinatário recebe um envio individual com a identidade do consultório, e cada lote registra no máximo uma tentativa por paciente.

### 7.2 Fidelidade e Ciclo de Vida de Status de Entrega
O sistema rejeita estados falsos ou presumidos de entrega, registrando apenas evidências comprovadas:
- **`QUEUED` / `PROCESSING`:** Mensagem aguardando envio na fila ou em processamento pelo serviço local.
- **`ACCEPTED` (Aceito pelo Servidor):** O servidor SMTP local/remoto aceitou a transação e o handshake de envio. Não equivale a entrega na caixa de entrada do destinatário.
- **`DELIVERED` (Entregue Comprovado):** Status atribuído exclusivamente quando há confirmação formal de entrega recebida via webhook ou recibo de leitura/entrega do provedor de mensageria.
- **`FAILED` (Falha de Envio):** O servidor SMTP, API ou gateway recusou o envio (código de erro e mensagem técnica higienizada são gravados em `errorCode` e `sanitizedErrorMessage`).
- **`SIMULATED` (Simulação):** Quando integrações de mensageria estão desativadas ou em ambiente de desenvolvimento, o envio é simulado para garantir integridade e testes sem impacto externo.
- **`WHATSAPP_OPENED`:** Abertura ou redirecionamento para o link de conversa (`wa.me`). Não comprova que a mensagem foi efetivamente enviada ou lida pelo contato.

### 7.3 Privacidade, LGPD e Mascaramento de Destinatários
- Em todas as telas administrativas e respostas de API de logs (`/admin/lembretes/registros`), os contatos dos destinatários são exibidos com mascaramento protetivo (ex.: `j***@gmail.com` ou `(11) 98***-**12`).
- Dados clínicos sigilosos, senhas ou tokens brutos de autorização **nunca** são persistidos no assunto, categoria ou metadados de entrega da notificação.

### 7.4 Travas de Segurança para Reenvio Manual
A ação de reenvio de mensagens (`POST /api/admin/message-logs/[id]/resend`) possui regras estritas de proteção:
- **Agendamentos Inativos:** É estritamente vedado reenviar lembretes ou confirmações associadas a consultas com status `COMPLETED`, `CANCELLED`, `LATE_CANCELLED` ou `NO_SHOW`.
- **Tokens de Senha Expirados:** Notificações de recuperação de senha com tokens já utilizados ou expirados não podem ser reenviadas; o usuário deve iniciar uma nova solicitação.
- **Auditoria Obrigatória:** Todo reenvio manual incrementa `attemptCount`, atualiza `attemptedAt` e gera um registro detalhado em `AuditLog`.

### 7.5 Integração de e-mail e compatibilidade histórica
- **Estado do e-mail:** O sistema distingue ativação, verificação real de conexão e disponibilidade para envio.
- **Consentimentos históricos:** `Patient.smsOptIn` e `Patient.smsOptInAt` são preservados para compatibilidade com registros e backups anteriores.
- **Política ao Desativar E-mail (`emailDisabledRecoveryStrategy`):** Quando o e-mail é desativado, a recuperação de acesso orienta o atendimento assistido pelo consultório. O envio automático de lembretes usa aplicativo e e-mail. Templates antigos com `ALL_CHANNELS` passam a usar esses dois canais.
- **Lembretes de Consultas Futuras:** A rotina `/api/notifications/run-reminders` processa exclusivamente consultas com `startAt > now`, ignorando janelas já expiradas sem disparar mensagens atrasadas para sessões passadas.
- **Privacidade e Criptografia de Credenciais:** Senhas SMTP, chaves TextBee, tokens da Meta Cloud API (`whatsappMetaAccessToken`, `whatsappMetaAppSecret`) e chave OpenWA (`openWaApiKey`) são criptografados com **AES-256-GCM** antes da gravação em banco (`enc:v1:...`), mascarados nas respostas administrativas. O backup completo preserva credenciais de integração legadas para compatibilidade e deve ser guardado em armazenamento privado.

---

## 8. Monitoramento Técnico e Métricas de Instalação (`/api/technical/status`)

- **Objetivo e Governança:** Fornece métricas estruturadas de saúde física e operacional da instância standalone em tempo real, sem necessidade de varreduras pesadas de banco ou disco.
- **Isolamento de Segurança:**
  - O endpoint requer Bearer Token de alta entropia (`TECHNICAL_STATUS_BEARER_TOKEN`) ou sessão administrativa autenticada.
  - Tentativas sem autorização são registradas em `TechnicalAccessLog`.
  - Dados sensíveis como senhas, hashes bcrypt, chaves de API, credenciais SMTP/WhatsApp, anotações de evolução clínica ou listas nominais de pacientes **nunca** são expostos.
  - Dados cadastrais do administrador são isolados no grupo `administrator`, permitindo restrição granular caso o endpoint seja exposto a sistemas externos.
- **Acesso Desautenticado em Desenvolvimento Local (Fase 4):**
  - **Princípio Fail-Closed:** Apenas e tão somente se `NODE_ENV === "development"`, com a flag explícita `PSI_LOCAL_TECHNICAL_STATUS_PUBLIC=true` e requisição recebida estritamente via interface de loopback (`127.0.0.1`, `localhost`, `::1`), sem túneis nem proxies.
  - Se qualquer condição for ambígua ou se executado em produção, o acesso desautenticado é terminantemente rejeitado com `401 Unauthorized`.
  - No modo local não autenticado, a resposta sofre higienização prévia, omitindo todos os dados do administrador e identificadores de instalação, exibindo apenas métricas agregadas operacionais.
- **Veracidade e Integridade dos Dados:**
  - Todos os números correspondem a agregações reais do banco de dados MySQL e do sistema de arquivos.
  - Métricas não mensuráveis pelo ambiente retornam explicitamente `null` (ex.: espaço livre em disco quando não suportado pelo sistema operacional).
  - A disponibilidade operacional do e-mail considera o histórico real de disparos registrado em `NotificationDelivery`. O monitoramento inclui e-mail, teleconsulta e pagamentos.
  - O status técnico informa provedores de e-mail configurados, aceitação, entrega confirmada e falhas no histórico e nas últimas 24 horas. Também informa bytes usados por área, espaço livre do disco, quantidade e data dos backups completos disponíveis. As métricas agregadas ficam em cache por até 30 segundos.
  - Remover um e-mail do histórico oculta o registro da lista, dos detalhes e do reenvio, com auditoria. A operação preserva os totais e a idempotência. O conteúdo dos códigos de cadastro não é gravado no histórico. Novos códigos são solicitados pela tela de cadastro.
- Em desenvolvimento, o simulador de e-mail pode registrar disparos de teste na tabela com status `SIMULATED`.

---

## 10. Sistema de Aparência Global e MiniSite Público (Fases 1 a 5)

### 10.1 Presets de Cores e Tokens Globais
- O sistema oferece 8 paletas pré-definidas (`AMARELO`, `LARANJA`, `VERMELHO`, `ROSA`, `VERDE`, `AZUL`, `ROXO`, `CINZA`) e suporte a tema `PERSONALIZADO`.
- A paleta selecionada injeta variáveis CSS semânticas (`--primary`, `--secondary`, `--accent`, `--button-bg`, `--ring`, `--theme-bg`, `--theme-text`) no elemento `:root`.
- As variáveis controlam os botões, ícones, destaques, links e elementos decorativos no Admin, Paciente e MiniSite.

### 10.2 Isolamento Estrito de Modo Escuro (*Dark Mode Isolation*)
- O modo escuro é permitido e preservado exclusivamente nas rotas autenticadas do sistema (`/admin/*` e `/paciente/*`).
- O MiniSite público e páginas abertas institucionais operam invariavelmente em modo claro, assegurando identidade visual acolhedora conforme os padrões da psicologia clínica.

### 10.3 Áreas de Mídia do MiniSite (Hero Desktop, Hero Mobile & Sobre Mim)
- O painel administrativo oferece **3 áreas de mídia de apresentação** com reconhecimento automático de arquivo (JPG, JPEG, PNG, WebP, MP4, WebM ou ZIP de frames sequenciais):
  1. **Hero — Desktop (`hero`):** Mídia de fundo exibida em telas grandes (`storage/minisite/top/`).
  2. **Hero — Mobile (`hero_mobile`):** Mídia independente exibida no topo do layout mobile (`storage/minisite/top-mobile/`). Caso esteja vazia, utiliza automaticamente a mídia e cor de fundo do **Hero — Desktop** como fallback.
  3. **Sobre Mim (`about`):** Mídia única compartilhada entre desktop e mobile (`storage/minisite/sobre/`).
- Para **vídeos** e **animações ZIP**, cada área armazena independentemente o multiplicador de velocidade (`0.5x`, `1x`, `2x` via `heroPlaybackSpeed`, `heroMobilePlaybackSpeed`, `aboutPlaybackSpeed`), preservando a cadência base (`FPS`) em `1x` e ocultando o seletor para imagens estáticas.
- Regras padrão preservam autoplay, loop, ordenação numérica dos frames e os modos `FORWARD`/`ALTERNATE`, `AUTOMATIC`/`SCROLL` e enquadramento sem expor painéis técnicos ao administrador.

### 10.4 Segurança e Processamento de ZIP de Frames
- O arquivo ZIP é validado contra *Path Traversal* (rejeição de caminhos com `..` ou barras iniciais) e contra *ZIP Bomb* (limite de 150MB descompactado e 100MB compactado).
- Requer entre 2 e 150 frames em formatos válidos (WebP, PNG, JPG). Arquivos ocultos e metadados (`__MACOSX`, `.DS_Store`) são descartados.
- Os frames são ordenados por ordenação numérica natural (ex: `001`, `002` ... `040`).

### 10.5 Indicadores de Benefício e Biblioteca de Ícones
- O topo do MiniSite suporta 3 indicadores de benefícios customizáveis com ordenação e visibilidade configurável.
- Ícones nativos da biblioteca Lucide herdam automaticamente a cor do tema selecionado (`text-[var(--primary)]`).
- Ícones personalizados enviados em formato SVG são rigorosamente sanitizados no servidor para neutralização de scripts, handlers `onload`/`onerror` e elementos `<foreignObject>`.
- Em **Site → Diferenciais**, o administrador pode ordenar os cards e atribuir uma foto pública de até 5 MB, em JPG, PNG ou WebP, mediante validação da assinatura do arquivo. A foto aparece após salvar a seção. Um card sem foto usa seu ícone. O site começa pelo laranja, alterna com cards claros e, no celular, abre no primeiro card visível e permite voltar continuamente entre o primeiro e o último.
- Em **Serviços → Ordenar no site**, o administrador define a sequência dos atendimentos ativos na página inicial. Os serviços sem posição salva aparecem depois, em ordem crescente de preço. O primeiro card é laranja e o segundo é claro, com alternância nas posições seguintes.
- O botão inferior de **Atendimentos** abre `/agendar` e usa “Agende aqui!” por padrão. O administrador pode editar seu texto em **Site → Atendimentos**.

### 10.6 Localização Flexível (Suporte a Atendimento 100% Online)
- Profissionais que realizam atendimentos exclusivamente online podem desativar a seção de localização (`showLocation: false`).
- Quando desativada, a seção física e os links correspondentes nos menus de cabeçalho e rodapé são completamente ocultados do MiniSite público.
- Para atendimento presencial, o sistema disponibiliza o botão "Como chegar" e incorporação segura de mapa sem exposição de credenciais privadas de API.

### 10.7 Ações de WhatsApp e Privacidade Clínica
- O número de WhatsApp é sanitizado com inclusão automática do código de país (+55).
- A mensagem inicial é personalizável e codificada com segurança na URL.
- Nenhuma informação clínica, prontuário, anotação ou diagnóstico de paciente trafega nos parâmetros de contato do WhatsApp.

### 10.8 Detecção Automática e Estável da Cor de Fundo do Hero (Desktop e Mobile)
- A capa usa a mesma cor no desktop e no celular. O login, o cadastro, o agendamento, a recuperação de senha e a tela 404 usam essa cor. A escolha manual válida (`heroBgCustomColor` com `heroBgMode` manual) tem prioridade. No modo automático, o site usa `heroBgDetectedColor`, com fallback para `heroMobileBgDetectedColor`. A detecção explícita pelo painel grava a cor compartilhada a partir da mídia principal ou, quando só ela está disponível, da mídia móvel. Os metadados `heroBgStatus` e `heroBgMediaRef` acompanham a detecção.
- Cada Atendimento e Diferencial pode exibir foto ou ícone. A escolha de Atendimentos é vinculada ao serviço e vale no site e no agendamento.
- Em imagens estáticas, analisa-se uma cópia reduzida priorizando bordas e cantos por clustering quantizado e estimação robusta por mediana dentro do cluster predominante. Em vídeos e animações ZIP, analisam-se múltiplos quadros representativos ao longo da duração/sequência para isolar o fundo estável e evitar sujeitos em movimento.
- A cor permanece estável durante toda a reprodução (sem piscar frame a frame), aplica-se exclusivamente via `--hero-background-color` (Desktop e Mobile independentes, com o Hero Mobile herdando a cor do Desktop em caso de fallback) sem alterar a paleta global de aparência ou a seção **Sobre Mim**, e recorre ao fallback neutro seguro `#FAF7F2` (ou última cor válida) se falhar.

---

## 11. Módulo de Formulários Clínicos Personalizados e Importação de PDF

### 11.1 Construtor e Ciclo de Vida de Modelos
- Os modelos de formulários (`FormTemplate`) são criados exclusivamente em `/admin/formularios`.
- Suportam 9 tipos de campos: Resposta curta, Parágrafo, Escolha única (radio), Múltipla escolha (checkbox), Lista suspensa (select), Número, Data, Sim ou Não, e Título/Texto informativo.
- Modelos possuem status `DRAFT`, `PUBLISHED` e `ARCHIVED`. Somente modelos com status `PUBLISHED` podem ser atribuídos a pacientes.

### 11.2 Imutabilidade e Versionamento de Atribuições
- Cada atribuição a paciente (`PatientFormAssignment`) armazena um snapshot imutável (`snapshot`) de todas as perguntas, opções e enunciados no instante do envio.
- Edições subsequentes no modelo original geram novas versões e nunca corrompem ou alteram questionários respondidos anteriormente.
- Um mesmo formulário pode ser reenviado ao paciente múltiplas vezes ao longo do tratamento, criando novos registros independentes sem sobrescrever respostas anteriores.

### 11.3 Importação Inteligente de Questionários em PDF
- O profissional pode importar arquivos PDF em `/admin/formularios/importar`. O extrator lê o texto estruturado, detecta numerações e enunciados, identifica alternativas de escolha e sugere os tipos de campo correspondentes.
- A importação gera obrigatoriamente um rascunho para revisão humana (`/admin/formularios/revisar`), permitindo correções, adição ou remoção de questões antes de salvar ou publicar. Documentos puramente digitalizados/escaneados sem texto selecionável reportam limitação honesta.

### 11.4 Preenchimento no Portal do Paciente e Sigilo
- O paciente visualiza e responde formulários diretamente na sua área restrita (`/paciente/formularios`).
- O sistema suporta salvamento de rascunhos parciais (`IN_PROGRESS`). Na submissão (`COMPLETED`), os campos obrigatórios são validados e as respostas tornam-se imutáveis.
- Notificações de formulários nunca trafegam respostas clínicas por e-mail, SMS ou WhatsApp.

### 11.5 Exportação Profissional em PDF
- Respostas submetidas podem ser exportadas em PDF formatado no padrão A4 com cabeçalho contendo identificação visual do profissional (logo, nome, CRP/CRM), dados do paciente, data de preenchimento, paginação e corpo estruturado com perguntas e respostas.

---

## 12. Blindagem de Produção, Validação Binária de Uploads e 2FA Administrativo

### 12.1 Bloqueio de Pagamento Simulado em Produção
- O método `ONLINE_SIMULATED` nunca é aceito em ambiente de produção (`NODE_ENV === "production"`) na rota `/api/booking/confirm`, que rejeita tentativas com HTTP `403` antes de criar qualquer agendamento ou registro financeiro.

### 12.2 Validação de Assinatura Binária (*Magic Bytes*) em Documentos Privados
- Todo documento enviado para `/api/files/upload` tem sua assinatura binária verificada no servidor (PDF `%PDF-`, JPEG, PNG, WebP, DOC OLE e DOCX OpenXML) antes da gravação no armazenamento privado (`storage/uploads/`), impedindo falsificação de `Content-Type` ou extensão.

### 12.3 Autenticação em Dois Fatores (2FA TOTP) para Contas Administrativas
- A conta titular (`AdminAccount`) suporta 2FA via TOTP padrão RFC 6238 (compatível com Google Authenticator, Authy, Microsoft Authenticator e 1Password) com 8 códigos de recuperação de uso único.
- O segredo `twoFactorSecret` e os hashes bcrypt de `twoFactorRecoveryCodes` ficam criptografados em repouso (AES-256-GCM).
- Quando `twoFactorEnabled === true`, o login em `/api/auth/login` emite apenas um desafio assinado de curta duração (5 minutos) sem criar sessão, exigindo validação do código TOTP ou código de recuperação em `/api/auth/login/2fa` (com rate-limit e trava contra força bruta). A desativação do 2FA exige confirmação de senha atual + código 2FA válido.



