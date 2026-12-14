# Chamada PSI — Catálogo Completo de Rotas e Endpoints (v1.0)

Este documento cataloga **todas as 52 páginas web** e **todos os 142 endpoints REST (`/api/*`)** existentes no sistema **Chamada PSI**, organizados por área, com métodos HTTP exatos, permissões de acesso e finalidades.

---

## 1. Rotas Web Públicas, Autenticação e Páginas Legais (16 páginas)

| Rota | Acesso | Finalidade |
|---|---|---|
| `/` | Público | Site público oficial do consultório (9 seções configuráveis; também acessível via rewrite `/site`) |
| `/agendar` | Público | Fluxo guiado em 3 etapas de agendamento online com reserva temporária (*Draft Hold*) |
| `/login` | Público | Autenticação de profissional (`ADMIN`, com suporte a desafio 2FA) e paciente (`PATIENT`) |
| `/cadastro` | Público | Autocadastro público de novos pacientes (com validação obrigatória de responsável para menores de 18 anos) |
| `/recuperar-senha` | Público | Recuperação de senha (E-mail / SMS / contato do consultório) + redefinição emergencial do titular via `ADMIN_SETUP_CODE` |
| `/redefinir-senha` | Público (token) | Definição de nova senha a partir do link de recuperação recebido |
| `/setup` | Público (bloqueado após 1º admin) | Assistente de instalação inicial do consultório protegido por `ADMIN_SETUP_CODE` |
| `/consulta-virtual/[token]` | Autenticado (Gated) | Sala de espera e videochamada da teleconsulta (liberação de 15 min antes para paciente; irrestrito para admin) |
| `/politica-de-privacidade` | Público | Política de Privacidade e gestão de consentimento de cookies |
| `/privacidade` | Público | Alias / visualização da Política de Privacidade |
| `/termos-de-uso` | Público | Termos e Condições de Uso e políticas de agendamento |
| `/termos` | Público | Alias / visualização dos Termos de Uso |
| `/protecao-de-dados` | Público | Página institucional sobre LGPD e direitos do titular |
| `/lgpd` | Público | Alias / visualização da página LGPD |
| `/etica-profissional` | Público | Compromisso de sigilo clínico e Código de Ética (CFP/CFM) |
| `/cookies` | Público | Redirecionamento / políticas de cookies |

---

## 2. Rotas Web do Painel Administrativo (`/admin/*` — 27 páginas)
*Todas exigem sessão ativa com papel `ADMIN`.*

| Rota | Finalidade |
|---|---|
| `/admin` | Painel Geral (Dashboard) com métricas financeiras, agenda do dia, taxa de comparecimento e atalhos |
| `/admin/agenda` | Calendário semanal/mensal, criação de agendamentos, remarcação, alteração de status, exclusão segura e acesso à teleconsulta |
| `/admin/pacientes` | Lista e busca de pacientes cadastrados, filtros de status e solicitações cadastrais |
| `/admin/pacientes/novo` | Cadastro manual completo de novo paciente com dados clínicos/responsável |
| `/admin/pacientes/[id]` | Ficha completa do paciente: resumo, anamnese, prontuário sigiloso (`ClinicalRecord`), documentos, formulários, consultas e financeiro |
| `/admin/pacientes/[id]/editar` | Edição cadastral completa do paciente |
| `/admin/prontuarios` | Redirecionamento de segurança para `/admin/pacientes` (prontuários são geridos privativamente na ficha do paciente) |
| `/admin/documentos` | Central de documentos e arquivos privados com busca, download e exclusão |
| `/admin/formularios` | Biblioteca de modelos de formulários clínicos (inclui Ficha de Anamnese permanente), pré-visualização, duplicação e exclusão/arquivamento |
| `/admin/formularios/novo` | Construtor visual de novo modelo de formulário clínico |
| `/admin/formularios/[id]/editar` | Editor de perguntas, ordem e status de um modelo de formulário existente |
| `/admin/formularios/importar` | Importação automática de perguntas a partir de arquivo PDF |
| `/admin/servicos` | Central de Serviços & Políticas em 4 abas: Serviços (com desativar/reativar e exclusão real), Pacotes, Horários (grade semanal + bloqueios) e Configurações Gerais |
| `/admin/pacotes` | Criação, acompanhamento e exclusão de propostas de pacotes de sessões |
| `/admin/financeiro` | Fluxo de caixa, conciliação manual, cancelamento e estorno de pagamentos |
| `/admin/minisite` | Editor do Site & Presença Digital dividido nas 9 seções oficiais + mídias + painel visual de cor de fundo do Hero |
| `/admin/paginas-informativas` | Gestão das páginas legais/informativas (Termos, Privacidade, LGPD, Ética) |
| `/admin/paginas-informativas/[id]` | Editor completo de página informativa com preview ao vivo e restauração do modelo padrão |
| `/admin/lembretes` | Configuração de templates e disparos de lembretes automáticos |
| `/admin/lembretes/registros` | Histórico completo de envios de mensagens (E-mail, WhatsApp, SMS), filtros, limpeza de simulados e reenvio |
| `/admin/lembretes/registros/[id]` | Detalhes técnicos de uma entrega de mensagem e reenvio manual |
| `/admin/integracoes` | Central de integrações (Vídeo, E-mail, WhatsApp, SMS e Pagamentos) |
| `/admin/integracoes/email/[provider]` | Configuração dedicada de provedor de e-mail |
| `/admin/integracoes/pagamentos/[provider]` | Configuração dedicada de gateway de pagamento (Mercado Pago, PagBank, InfinitePay, PIX) |
| `/admin/arquivos` | Backup manual/automático, restauração, importação, monitoramento de armazenamento e limpeza de mídias órfãs |
| `/admin/notificacoes` | Central interna de notificações do profissional |
| `/admin/configuracoes` | Configurações do sistema: Perfil (nome, suporte, e-mail, senha), Aparência (temas, cores, logo/favicon), Segurança & Monitoramento (2FA + Health Monitor) e Info |

---

## 3. Rotas Web do Portal do Paciente (`/paciente/*` — 9 páginas)
*Todas exigem sessão ativa com papel `PATIENT` (exceto validação de token em `/paciente/verificar-email`).*

| Rota | Finalidade |
|---|---|
| `/paciente` | Painel inicial do paciente com próximas consultas, status e atalho para sala virtual |
| `/paciente/perfil` | Visualização e edição de dados cadastrais, senha e solicitação de troca de e-mail |
| `/paciente/verificar-email` | Confirmação de token para alteração segura do e-mail do paciente |
| `/paciente/anamnese` | Preenchimento e visualização da Ficha de Anamnese |
| `/paciente/formularios` | Lista de formulários clínicos atribuídos ao paciente (pendentes e concluídos) |
| `/paciente/formularios/[assignmentId]` | Preenchimento de formulário atribuído e download do PDF das respostas |
| `/paciente/financeiro` | Faturas, pagamento online (checkout multi-gateway) e aceite/recusa atômica de pacotes |
| `/paciente/documentos` | Visualização e download de documentos compartilhados pelo profissional dentro da validade |
| `/paciente/notificacoes` | Central de notificações internas do paciente |

---

## 4. Endpoints REST (`/api/*` — 142 rotas)

### 4.1 Instalação, Autenticação e Conta (11 rotas)
| Métodos | Endpoint | Permissão | Finalidade |
|---|---|---|---|
| `GET, POST` | `/api/setup` | Público (1º uso) | Consulta status da instalação e cria o 1º administrador via `ADMIN_SETUP_CODE` |
| `POST` | `/api/auth/login` | Público | Login de Admin/Paciente (JWT `HS256`, fallback legado + auto-migração, gatilho 2FA) |
| `POST` | `/api/auth/login/2fa` | Token 2FA | Valida código TOTP (ou código de recuperação) e conclui login administrativo |
| `POST` | `/api/auth/logout` | Autenticado | Encerra sessão e remove cookie `psi_auth_token` |
| `GET` | `/api/auth/me` | Autenticado | Retorna sessão atual e dados básicos do usuário logado |
| `POST` | `/api/auth/register-patient` | Público | Autocadastro de paciente (com validação de responsável legal para menores) |
| `GET, POST` | `/api/auth/recover-password` | Público | Consulta canais de recuperação e gera token de redefinição (15 min) |
| `POST` | `/api/auth/reset-password` | Público (token) | Redefine senha usando token válido de recuperação |
| `POST` | `/api/auth/admin-emergency-reset` | `ADMIN_SETUP_CODE` | Redefinição emergencial do e-mail e senha do titular via código da `.env` (rate limited + auditado) |
| `POST` | `/api/auth/change-password` | Autenticado | Alteração da própria senha mediante confirmação da senha atual |
| `GET, POST` | `/api/admin/security/2fa` | Admin Only | Consulta, gera QR Code TOTP, ativa, regenera códigos ou desativa 2FA do Admin |

### 4.2 Perfil Administrativo, Aparência, Site e Mídias (14 rotas)
| Métodos | Endpoint | Permissão | Finalidade |
|---|---|---|---|
| `GET` | `/api/site/settings` | Público | Retorna dados públicos do Site, perfil profissional, seções, serviços ativos e cores |
| `PUT` | `/api/admin/site/settings` | Admin Only | Salva configurações do Site (suporta salvamento parcial por aba de `sectionsConfig`) |
| `GET, PUT` | `/api/admin/profile` | Admin Only | Consulta e atualiza dados da conta administrativa (nome, telefone de suporte) |
| `PUT` | `/api/admin/profile/email` | Admin Only | Troca segura do e-mail administrativo (exige senha atual + `ADMIN_SETUP_CODE`) |
| `GET, PUT` | `/api/admin/appearance` | Admin Only | Consulta e salva tema, paleta acessível WCAG AA e URLs de identidade visual |
| `POST` | `/api/admin/appearance/upload` | Admin Only | Upload de `logo`, `logoHorizontal` e `favicon` com **nome fixo** e substituição do antigo |
| `GET` | `/api/uploads/[...path]` | Público | Serve arquivos de `public/uploads/*` dinamicamente (com `ETag`/revalidação para branding e fallback de nomes legados) |
| `GET, PUT` | `/api/admin/minisite/media/settings` | Admin Only | Consulta e salva mídias de Hero Desktop, Hero Mobile e Sobre Mim + cores do Hero |
| `POST` | `/api/admin/minisite/media/upload` | Admin Only | Upload de imagem, vídeo ou animação ZIP para os slots do Site |
| `POST` | `/api/admin/minisite/media/import-local` | Admin Only | Importação de mídia local para o armazenamento gerenciado do Site |
| `POST` | `/api/admin/minisite/hero-color` | Admin Only | Detecta cor de fundo dominante do Hero (quadros de vídeo, imagem ou ZIP) |
| `POST` | `/api/admin/minisite/icons/upload` | Admin Only | Upload de ícone personalizado (PNG/SVG/WebP) para benefícios e diferenciais |
| `POST` | `/api/admin/minisite/diferenciais/upload` | Admin Only | Envia uma foto JPG, PNG ou WebP de até 5 MB para associar a um card de Diferenciais |
| `GET` | `/api/minisite/media/[...path]` | Público | Serve mídias gerenciadas de `storage/minisite/*` com streaming/Range |
| `GET, POST` | `/api/admin/storage/cleanup-media` | Admin Only | Escaneia e remove mídias órfãs respeitando período de carência e locks de backup |

### 4.3 Agenda, Disponibilidade, Serviços e Pacotes (17 rotas)
| Métodos | Endpoint | Permissão | Finalidade |
|---|---|---|---|
| `GET, POST` | `/api/services` | Público (GET) / Admin (POST) | Lista serviços do consultório e cria novos serviços |
| `GET, PUT, DELETE` | `/api/services/[id]` | Público (GET) / Admin | Consulta, edita, desativa (`?mode=deactivate`) ou apaga permanentemente serviço sem histórico |
| `GET, PUT` | `/api/admin/services/settings` | Admin Only | Consulta e salva políticas globais (fuso, antecedência, horizonte, buffer, modalidade) |
| `GET, POST` | `/api/availability/weekly` | Admin Only | Consulta e salva grade semanal de horários de atendimento |
| `GET, POST` | `/api/availability/exceptions` | Admin Only | Lista e cadastra bloqueios de agenda / férias / expedientes extras |
| `PUT, DELETE` | `/api/availability/exceptions/[id]` | Admin Only | Atualiza ou remove exceção/bloqueio de agenda |
| `GET` | `/api/availability/slots` | Público | Calcula horários livres disponíveis para data e serviço considerando buffers e conflitos |
| `POST` | `/api/booking/draft-hold` | Público | Cria reserva temporária atômica (*Draft Hold* de 15 min) durante o agendamento |
| `POST` | `/api/booking/confirm` | Público | Converte hold em agendamento confirmado de forma atômica |
| `GET, POST` | `/api/appointments` | Autenticado | Lista agendamentos (filtrados por paciente se `PATIENT`) e cria agendamento |
| `DELETE` | `/api/appointments/[id]` | Admin Only | Apaga agendamento de forma atômica e auditada preservando pagamentos pagos e prontuários |
| `POST, PATCH` | `/api/appointments/[id]/reschedule` | Autenticado | Remarca data/horário validando colisões e políticas |
| `PATCH` | `/api/appointments/[id]/status` | Autenticado | Atualiza status (confirmado, realizado, falta, cancelado, cancelamento tardio) |
| `GET, POST` | `/api/packages` | Autenticado / Admin | Lista pacotes de sessões e cria proposta com reservas atômicas |
| `DELETE` | `/api/packages/[id]` | Admin Only | Exclui pacote liberando holds e opcionalmente cancelando sessões futuras |
| `POST` | `/api/packages/[id]/accept` | Paciente | Aceite atômico "tudo ou nada" confirmando todos os horários do pacote |
| `POST` | `/api/packages/[id]/reject` | Paciente | Recusa do pacote com liberação imediata de todos os horários |

### 4.4 Pacientes, Prontuário, Anamnese, Documentos e Formulários (27 rotas)
| Métodos | Endpoint | Permissão | Finalidade |
|---|---|---|---|
| `GET, POST` | `/api/patients` | Admin Only | Lista pacientes e cadastra novo paciente |
| `GET, PATCH, DELETE` | `/api/patients/[id]` | Admin Only | Detalhes, atualização cadastral/status e exclusão/arquivamento seguro do paciente |
| `GET` | `/api/patients/[id]/deletion-check` | Admin Only | Verifica vínculos clínicos/financeiros antes de excluir ou arquivar paciente |
| `POST` | `/api/patients/[id]/send-password-reset` | Admin Only | Dispara link de redefinição de senha para o paciente |
| `POST` | `/api/admin/patients/[id]/anamnesis-reset` | Admin Only | Solicita novo preenchimento de anamnese mantendo histórico auditado |
| `PATCH` | `/api/admin/profile-changes/[id]` | Admin Only | Aprova ou rejeita solicitação de alteração cadastral de paciente |
| `GET, POST` | `/api/clinical-records` | **Admin Only** | Lista e cria evoluções de prontuário (estritamente bloqueado para pacientes) |
| `GET, PUT` | `/api/clinical-records/[id]` | **Admin Only** | Consulta e edita evolução com versionamento automático em `ClinicalRecordRevision` |
| `GET, POST` | `/api/anamnesis` | Autenticado | Consulta modelo/respostas e envia preenchimento de anamnese |
| `GET` | `/api/admin/documents` | Admin Only | Lista documentos privados do consultório |
| `POST` | `/api/files/upload` | Admin Only | Faz upload de arquivo privado para `storage/uploads/` |
| `GET, DELETE` | `/api/files/[id]` | Admin Only | Consulta metadados ou exclui arquivo privado do disco e banco |
| `GET` | `/api/files/[id]/download` | Autenticado | Download autenticado validando propriedade, revogação e expiração |
| `POST` | `/api/files/[id]/share` | Admin Only | Compartilha documento privado com paciente e prazo de validade |
| `PATCH` | `/api/files/shares/[shareId]` | Admin Only | Revoga ou reativa compartilhamento de documento |
| `GET, POST` | `/api/admin/forms` | Admin Only | Lista e cria modelos de formulários clínicos |
| `GET, PUT, DELETE` | `/api/admin/forms/[id]` | Admin Only | Consulta, edita e exclui/arquiva modelo de formulário |
| `POST` | `/api/admin/forms/[id]/duplicate` | Admin Only | Duplica um modelo de formulário existente |
| `POST` | `/api/admin/forms/import-pdf` | Admin Only | Extrai perguntas estruturadas a partir de um arquivo PDF |
| `GET, POST` | `/api/patients/[id]/forms` | Admin Only | Lista atribuições e envia modelo de formulário para o paciente |
| `GET, DELETE` | `/api/admin/forms/assignments/[assignmentId]` | Admin Only | Visualiza respostas ou cancela atribuição de formulário |
| `GET` | `/api/admin/forms/assignments/[assignmentId]/pdf` | Admin Only | Gera e baixa PDF formatado das respostas do formulário |
| `POST` | `/api/admin/forms/assignments/[assignmentId]/resend` | Admin Only | Reenvia lembrete de preenchimento de formulário ao paciente |
| `GET, PATCH` | `/api/patient/profile` | Paciente | Consulta e atualiza dados pessoais do próprio paciente |
| `POST` | `/api/patient/profile-change` | Paciente | Solicita alteração cadastral sensível sujeita à revisão |
| `POST` | `/api/patient/email-change/request` | Paciente | Solicita troca de e-mail com token SHA-256 |
| `POST` | `/api/patient/email-change/verify` | Público (token) | Valida token e conclui migração de e-mail do paciente |

### 4.5 Área Exclusiva do Paciente (5 rotas adicionais)
| Métodos | Endpoint | Permissão | Finalidade |
|---|---|---|---|
| `GET` | `/api/patient/documents` | Paciente | Lista documentos compartilhados válidos para o paciente logado |
| `GET` | `/api/patient/forms` | Paciente | Lista formulários atribuídos ao paciente |
| `GET, PUT` | `/api/patient/forms/[assignmentId]` | Paciente | Carrega perguntas e salva/envia respostas do formulário |
| `GET` | `/api/patient/forms/[assignmentId]/pdf` | Paciente | Baixa PDF das próprias respostas enviadas |
| `GET` | `/api/patient/support` | Paciente | Retorna canal oficial de suporte (WhatsApp) configurado pelo titular |

### 4.6 Financeiro, Gateways e Webhooks (13 rotas)
| Métodos | Endpoint | Permissão | Finalidade |
|---|---|---|---|
| `GET` | `/api/payments` | Autenticado | Lista cobranças e histórico financeiro |
| `GET` | `/api/payments/options` | Público/Autenticado | Retorna meios de pagamento ativos (Online, PIX Direto, Presencial) |
| `POST` | `/api/payments/[id]/pay` | Autenticado | Gera checkout/link de pagamento no gateway selecionado |
| `POST` | `/api/payments/[id]/confirm-manual` | Admin Only | Confirma manualmente pagamento presencial ou PIX |
| `POST` | `/api/payments/[id]/cancel` | Admin Only | Cancela cobrança pendente |
| `POST` | `/api/payments/[id]/refund` | Admin Only | Registra estorno de pagamento |
| `POST` | `/api/payments/mercadopago/confirm-return` | Autenticado | Confirma retorno de checkout do Mercado Pago |
| `POST` | `/api/payments/infinitepay/confirm-return` | Autenticado | Confirma retorno de checkout da InfinitePay |
| `GET, POST` | `/api/webhooks/payments/[provider]` | Webhook (assinado) | Receptor unificado de eventos de pagamento por provedor |
| `GET, POST` | `/api/webhooks/mercadopago` | Webhook | Receptor de notificações IPN/Webhook do Mercado Pago |
| `GET, POST` | `/api/webhooks/pagbank` | Webhook | Receptor de notificações do PagBank |
| `GET, POST` | `/api/webhooks/asaas` | Webhook | Receptor de notificações do Asaas |
| `GET, POST` | `/api/webhooks/messages` | Webhook | Receptor de status de entrega de mensagens externas |

### 4.7 Teleconsulta, Integrações e Comunicações (29 rotas)
| Métodos | Endpoint | Permissão | Finalidade |
|---|---|---|---|
| `GET` | `/api/virtual-meeting/[token]` | Autenticado | Valida sala de teleconsulta e aplica janela de 15 min para paciente |
| `GET` | `/api/admin/integrations` | Admin Only | Visão consolidada do status de todas as integrações |
| `GET, PUT` | `/api/admin/video-providers` | Admin Only | Consulta e salva provedor de vídeo ativo (PeerJS, Google Meet, Jitsi) |
| `POST` | `/api/admin/video-providers/test` | Admin Only | Testa conectividade do provedor de vídeo |
| `POST` | `/api/admin/video-providers/jitsi/test` | Admin Only | Testa domínio Jitsi configurado |
| `POST` | `/api/admin/video-providers/google/test` | Admin Only | Testa emissão de link no Google Meet |
| `GET` | `/api/admin/integrations/google/auth` | Admin Only | Inicia fluxo OAuth com conta Google |
| `GET` | `/api/admin/integrations/google/callback` | Admin Only | Callback OAuth do Google Calendar/Meet |
| `POST` | `/api/admin/integrations/google/disconnect` | Admin Only | Desconecta conta Google integrada |
| `POST, PUT` | `/api/admin/integrations/email` | Admin Only | Salva configuração legada/direta de e-mail SMTP |
| `GET, PUT` | `/api/admin/integrations/email/providers` | Admin Only | Gerencia provedores de e-mail no roteador multi-provedor |
| `POST` | `/api/admin/integrations/email/providers/[provider]/test` | Admin Only | Envia e-mail de teste por provedor específico |
| `POST` | `/api/admin/integrations/email/test` | Admin Only | Envia e-mail de teste no provedor ativo |
| `POST` | `/api/admin/integrations/email/verify` | Admin Only | Verifica credenciais e conexão SMTP |
| `POST, PUT` | `/api/admin/integrations/whatsapp` | Admin Only | Salva configuração da integração de WhatsApp |
| `POST` | `/api/admin/integrations/whatsapp/test` | Admin Only | Envia mensagem de teste via WhatsApp |
| `POST` | `/api/admin/integrations/whatsapp/verify` | Admin Only | Verifica status da sessão/credenciais do WhatsApp |
| `GET, POST` | `/api/admin/integrations/whatsapp/openwa/qr` | Admin Only | Obtém QR Code da sessão OpenWA |
| `POST` | `/api/admin/integrations/whatsapp/openwa/reconnect` | Admin Only | Reconecta sessão OpenWA |
| `POST` | `/api/admin/integrations/whatsapp/openwa/disconnect` | Admin Only | Desconecta sessão OpenWA |
| `POST, PUT` | `/api/admin/integrations/sms` | Admin Only | Salva configuração de gateway SMS |
| `POST` | `/api/admin/integrations/sms/devices` | Admin Only | Lista dispositivos disponíveis no gateway SMS |
| `POST` | `/api/admin/integrations/sms/test` | Admin Only | Envia SMS de teste |
| `POST` | `/api/admin/integrations/sms/verify` | Admin Only | Verifica credenciais de SMS |
| `GET, PUT` | `/api/admin/integrations/payments` | Admin Only | Consulta e salva credenciais/gateways de pagamento |
| `POST` | `/api/admin/integrations/payments/[provider]/test` | Admin Only | Testa credenciais de gateway de pagamento |
| `GET` | `/api/admin/notification-templates` | Admin Only | Lista templates de mensagens e lembretes |
| `PUT` | `/api/admin/notification-templates/[eventType]` | Admin Only | Edita template de notificação por evento |
| `POST` | `/api/admin/notification-templates/restore-default` | Admin Only | Restaura templates oficiais padrão |

### 4.8 Notificações, Logs, Páginas Informativas, Backup, Monitoramento e Cron (26 rotas)
| Métodos | Endpoint | Permissão | Finalidade |
|---|---|---|---|
| `GET` | `/api/notifications` | Autenticado | Lista notificações internas do usuário logado |
| `PATCH` | `/api/notifications/[id]/read` | Autenticado | Marca uma notificação como lida |
| `POST` | `/api/notifications/mark-all-read` | Autenticado | Marca todas as notificações como lidas |
| `POST` | `/api/notifications/run-reminders` | Admin / Cron Secret | Executa rotina de disparo de lembretes pendentes |
| `GET, DELETE` | `/api/admin/message-logs` | Admin Only | Lista histórico de envios e limpa registros simulados |
| `GET` | `/api/admin/message-logs/[id]` | Admin Only | Consulta detalhes técnicos e timeline de uma mensagem |
| `POST` | `/api/admin/message-logs/[id]/resend` | Admin Only | Reenvia uma mensagem com nova tentativa registrada |
| `GET` | `/api/admin/dashboard-stats` | Admin Only | Métricas executivas, séries financeiras e indicadores do painel |
| `GET` | `/api/admin/information-pages` | Admin Only | Lista páginas legais/informativas |
| `GET, PUT` | `/api/admin/information-pages/[id]` | Admin Only | Lê e edita HTML sanitizado e metadados da página informativa |
| `POST` | `/api/admin/information-pages/[id]/publish` | Admin Only | Publica ou oculta página informativa |
| `POST` | `/api/admin/information-pages/[id]/restore-default` | Admin Only | Restaura o texto jurídico padrão da página |
| `GET, POST` | `/api/admin/backup` | Admin Only | Lista backups existentes e inicia geração de novo backup ZIP |
| `DELETE` | `/api/admin/backup/[id]` | Admin Only | Remove backup armazenado |
| `GET` | `/api/admin/backup/[id]/download` | Admin Only | Baixa arquivo ZIP do backup |
| `GET, POST` | `/api/admin/backup/[id]/restore` | Admin Only | Verifica manifesto SHA-256 e restaura backup com lock de manutenção |
| `POST` | `/api/admin/backup/cancel` | Admin Only | Cancela backup em andamento |
| `POST` | `/api/admin/backup/import` | Admin Only | Importa arquivo `.zip` de backup externo |
| `GET` | `/api/admin/backup/progress` | Admin Only | Consulta progresso em tempo real do backup |
| `GET, PUT` | `/api/admin/backup/settings` | Admin Only | Configura agendamento automático e política de retenção de backups |
| `GET, PUT` | `/api/admin/health-monitor` | Admin Only | Consulta histórico e configurações do monitor de saúde (12h) |
| `POST` | `/api/admin/health-monitor/run` | Admin Only | Dispara verificação manual imediata de saúde |
| `GET, PUT` | `/api/admin/technical/config` | Admin Only | Configura contato de suporte e parâmetros do endpoint técnico |
| `GET` | `/api/technical/status` | Bearer Token | Monitoramento técnico *pull-only* (métricas agregadas sem PII ou dados clínicos) |
| `POST` | `/api/cron/backup` | `CRON_SECRET` | Gatilho agendado de backup automático |
| `POST` | `/api/cron/health-monitor` | `CRON_SECRET` | Gatilho agendado de verificação de saúde (12h) |

Em `/api/technical/status`, `integrations.video.lastTestedAt` e `testStatus` correspondem ao provedor ativo. Google Meet e Jitsi usam o último diagnóstico registrado pelo monitor de saúde. Sem diagnóstico aplicável, os campos de teste ficam nulos. Para o Google Meet, `connectedAt` indica quando a conta foi conectada via OAuth.
