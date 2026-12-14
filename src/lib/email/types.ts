export type EmailProviderKey =
  | "GMAIL"
  | "BREVO"
  | "MAILJET"
  | "RESEND"
  | "MAILGUN"
  | "CUSTOM_SMTP";

export type SmtpEncryptionType = "TLS" | "SSL" | "NONE";

export const EMAIL_PROVIDER_ORDER: EmailProviderKey[] = [
  "GMAIL",
  "BREVO",
  "MAILJET",
  "RESEND",
  "MAILGUN",
  "CUSTOM_SMTP",
];

export const EMAIL_PROVIDER_SLUG_MAP: Record<string, EmailProviderKey> = {
  gmail: "GMAIL",
  google: "GMAIL",
  brevo: "BREVO",
  mailjet: "MAILJET",
  resend: "RESEND",
  mailgun: "MAILGUN",
  smtp: "CUSTOM_SMTP",
  hostinger: "CUSTOM_SMTP",
  "custom-smtp": "CUSTOM_SMTP",
};

export const EMAIL_PROVIDER_KEY_TO_SLUG: Record<EmailProviderKey, string> = {
  GMAIL: "gmail",
  BREVO: "brevo",
  MAILJET: "mailjet",
  RESEND: "resend",
  MAILGUN: "mailgun",
  CUSTOM_SMTP: "smtp",
};

export interface EmailProviderMetadata {
  key: EmailProviderKey;
  slotNumber: number;
  slug: string;
  name: string;
  shortName: string;
  tagline: string;
  costBadge: string;
  freeTierLabel: string;
  isFreePool: boolean;
  defaultDailyLimit: number;
  defaultPriority: number;
  defaultSmtpHost: string;
  defaultSmtpPort: number;
  defaultSmtpEncryption: SmtpEncryptionType;
  smtpUserLabel: string;
  smtpUserPlaceholder: string;
  smtpPassLabel: string;
  smtpPassPlaceholder: string;
  senderEmailPlaceholder: string;
  portalUrl: string;
  portalButtonText: string;
  domainTip: string;
  setupSteps: string[];
}

export const EMAIL_PROVIDERS_META: Record<EmailProviderKey, EmailProviderMetadata> = {
  GMAIL: {
    key: "GMAIL",
    slotNumber: 1,
    slug: "gmail",
    name: "Google / Gmail",
    shortName: "Google",
    tagline: "Envios diretos com sua conta Google usando Senha de App (até 500/dia grátis).",
    costBadge: "Grátis • R$ 0",
    freeTierLabel: "500/dia",
    isFreePool: true,
    defaultDailyLimit: 500,
    defaultPriority: 10,
    defaultSmtpHost: "smtp.gmail.com",
    defaultSmtpPort: 465,
    defaultSmtpEncryption: "SSL",
    smtpUserLabel: "Seu e-mail do Gmail",
    smtpUserPlaceholder: "seunome@gmail.com",
    smtpPassLabel: "Senha de App do Google (16 dígitos)",
    smtpPassPlaceholder: "xxxx xxxx xxxx xxxx",
    senderEmailPlaceholder: "seunome@gmail.com",
    portalUrl: "https://myaccount.google.com/apppasswords",
    portalButtonText: "Gerar Senha de App no Google",
    domainTip:
      "Funciona imediatamente sem configurar DNS. Use o mesmo e-mail do Gmail no usuário SMTP e no remetente.",
    setupSteps: [
      "Ative a Verificação em 2 Etapas na sua Conta Google (Segurança).",
      "Acesse Senhas de App no Google, crie uma senha com o nome 'Chamada PSI' e copie o código de 16 letras.",
      "Cole seu e-mail do Gmail em Usuário SMTP e o código de 16 letras em Senha de App, depois clique em Testar Conexão.",
    ],
  },
  BREVO: {
    key: "BREVO",
    slotNumber: 2,
    slug: "brevo",
    name: "Brevo",
    shortName: "Brevo",
    tagline: "Infraestrutura profissional transacional com logs de entrega (300 e-mails/dia grátis).",
    costBadge: "Grátis • R$ 0",
    freeTierLabel: "300/dia",
    isFreePool: true,
    defaultDailyLimit: 300,
    defaultPriority: 20,
    defaultSmtpHost: "smtp-relay.brevo.com",
    defaultSmtpPort: 587,
    defaultSmtpEncryption: "TLS",
    smtpUserLabel: "Login SMTP da Brevo",
    smtpUserPlaceholder: "seu-login@smtp-brevo.com",
    smtpPassLabel: "Chave SMTP (SMTP Key)",
    smtpPassPlaceholder: "xsmtpsib-...",
    senderEmailPlaceholder: "agenda@seudominio.com.br",
    portalUrl: "https://app.brevo.com/settings/keys/smtp",
    portalButtonText: "Abrir Painel SMTP da Brevo",
    domainTip:
      "Autentique seu domínio (SPF/DKIM) na Brevo para disparar como agenda@seudominio.com.br com alta entregabilidade.",
    setupSteps: [
      "Crie sua conta gratuita na Brevo e valide seu domínio ou e-mail remetente em Senders & IP.",
      "Acesse SMTP & API → aba SMTP e gere uma nova Chave SMTP (xsmtpsib-...).",
      "Preencha o Login SMTP, a Chave SMTP e o E-mail Remetente validado, depois clique em Testar Conexão.",
    ],
  },
  MAILJET: {
    key: "MAILJET",
    slotNumber: 3,
    slug: "mailjet",
    name: "Mailjet",
    shortName: "Mailjet",
    tagline: "Relay SMTP confiável com plano gratuito permanente de 200 e-mails/dia (6.000/mês).",
    costBadge: "Grátis • R$ 0",
    freeTierLabel: "200/dia",
    isFreePool: true,
    defaultDailyLimit: 200,
    defaultPriority: 30,
    defaultSmtpHost: "in-v3.mailjet.com",
    defaultSmtpPort: 587,
    defaultSmtpEncryption: "TLS",
    smtpUserLabel: "API Key (Usuário SMTP)",
    smtpUserPlaceholder: "Sua API Key do Mailjet",
    smtpPassLabel: "Secret Key (Senha SMTP)",
    smtpPassPlaceholder: "Sua Secret Key do Mailjet",
    senderEmailPlaceholder: "agenda@seudominio.com.br",
    portalUrl: "https://app.mailjet.com/account/apikeys",
    portalButtonText: "Abrir API Keys do Mailjet",
    domainTip:
      "Pode apontar para o mesmo domínio configurado na Brevo (basta incluir o SPF/DKIM do Mailjet no DNS).",
    setupSteps: [
      "Crie sua conta gratuita no Mailjet e valide seu domínio ou remetente em Sender Domains & Addresses.",
      "Acesse Account Settings → SMTP and SEND API Settings para copiar sua API Key e Secret Key.",
      "Cole a API Key como Usuário SMTP, a Secret Key como Senha SMTP e valide com Testar Conexão.",
    ],
  },
  RESEND: {
    key: "RESEND",
    slotNumber: 4,
    slug: "resend",
    name: "Resend",
    shortName: "Resend",
    tagline: "Plataforma moderna focada em entregabilidade e logs em tempo real (100 e-mails/dia grátis).",
    costBadge: "Grátis • R$ 0",
    freeTierLabel: "100/dia",
    isFreePool: true,
    defaultDailyLimit: 100,
    defaultPriority: 40,
    defaultSmtpHost: "smtp.resend.com",
    defaultSmtpPort: 465,
    defaultSmtpEncryption: "SSL",
    smtpUserLabel: "Usuário SMTP (sempre 'resend')",
    smtpUserPlaceholder: "resend",
    smtpPassLabel: "API Key do Resend (re_...)",
    smtpPassPlaceholder: "re_...",
    senderEmailPlaceholder: "agenda@seudominio.com.br",
    portalUrl: "https://resend.com/api-keys",
    portalButtonText: "Abrir API Keys do Resend",
    domainTip:
      "Configure o domínio principal ou um subdomínio (ex: mail.seudominio.com.br) em Domains no Resend.",
    setupSteps: [
      "Acesse resend.com, adicione e verifique seu domínio (ou subdomínio) na aba Domains.",
      "Vá em API Keys, clique em Create API Key com permissão Sending access e copie a chave (re_...).",
      "Mantenha o Usuário SMTP como 'resend', cole a API Key na senha e informe o e-mail remetente do domínio verificado.",
    ],
  },
  MAILGUN: {
    key: "MAILGUN",
    slotNumber: 5,
    slug: "mailgun",
    name: "Mailgun",
    shortName: "Mailgun",
    tagline: "Infraestrutura robusta de disparos transacionais com logs detalhados (100 e-mails/dia grátis).",
    costBadge: "Grátis • R$ 0",
    freeTierLabel: "100/dia",
    isFreePool: true,
    defaultDailyLimit: 100,
    defaultPriority: 50,
    defaultSmtpHost: "smtp.mailgun.org",
    defaultSmtpPort: 587,
    defaultSmtpEncryption: "TLS",
    smtpUserLabel: "Usuário SMTP do Domínio",
    smtpUserPlaceholder: "postmaster@mg.seudominio.com.br",
    smtpPassLabel: "Senha SMTP do Mailgun",
    smtpPassPlaceholder: "Senha gerada em SMTP credentials",
    senderEmailPlaceholder: "agenda@mg.seudominio.com.br",
    portalUrl: "https://app.mailgun.com/mg/sending/domains",
    portalButtonText: "Abrir Domínios no Mailgun",
    domainTip:
      "Recomenda-se usar um subdomínio dedicado (ex: mg.seudominio.com.br) para coexistir sem conflito com outros provedores.",
    setupSteps: [
      "No Mailgun, acesse Sending → Domains e cadastre um subdomínio (ex: mg.seudominio.com.br).",
      "Em Domain Settings → SMTP credentials, crie ou copie o usuário SMTP (postmaster@...) e a senha.",
      "Preencha as credenciais abaixo (use smtp.eu.mailgun.org se sua conta for da região Europa) e teste a conexão.",
    ],
  },
  CUSTOM_SMTP: {
    key: "CUSTOM_SMTP",
    slotNumber: 6,
    slug: "smtp",
    name: "Hostinger / SMTP Próprio",
    shortName: "SMTP Próprio",
    tagline: "Use o e-mail profissional do seu domínio na Hostinger ou qualquer servidor SMTP.",
    costBadge: "Domínio Próprio",
    freeTierLabel: "500/dia",
    isFreePool: false,
    defaultDailyLimit: 500,
    defaultPriority: 60,
    defaultSmtpHost: "smtp.hostinger.com",
    defaultSmtpPort: 465,
    defaultSmtpEncryption: "SSL",
    smtpUserLabel: "E-mail / Usuário SMTP",
    smtpUserPlaceholder: "contato@seudominio.com.br",
    smtpPassLabel: "Senha da Caixa de E-mail",
    smtpPassPlaceholder: "Senha da conta SMTP",
    senderEmailPlaceholder: "contato@seudominio.com.br",
    portalUrl: "https://hpanel.hostinger.com",
    portalButtonText: "Abrir Painel Hostinger",
    domainTip:
      "Ideal para usar o e-mail já incluso no seu plano Hostinger (smtp.hostinger.com • porta 465 SSL).",
    setupSteps: [
      "Crie uma conta de e-mail profissional no hPanel da Hostinger (ou no seu provedor de hospedagem).",
      "Confirme o host SMTP (smtp.hostinger.com), porta 465 (SSL) ou 587 (TLS).",
      "Informe o e-mail completo e a senha da caixa postal e valide com Testar Conexão.",
    ],
  },
};

export interface EmailProviderDTO {
  id: string;
  slotNumber: number;
  providerKey: EmailProviderKey;
  slug: string;
  name: string;
  isEnabled: boolean;
  enforceDailyLimit: boolean;
  dailyLimit: number;
  sentTodayCount: number;
  sentTodayDate: string | null;
  remainingToday: number | null;
  limitReached: boolean;
  priority: number;
  smtpHost: string;
  smtpPort: number;
  smtpEncryption: SmtpEncryptionType;
  smtpUser: string;
  hasPassword: boolean;
  maskedPassword: string | null;
  senderEmail: string;
  senderName: string;
  replyTo: string;
  isConfigured: boolean;
  missingFields: string[];
  healthStatus: string;
  healthMessage: string | null;
  lastCheckedAt: string | null;
  lastTestedAt: string | null;
  lastSentAt: string | null;
  updatedAt: string;
}

export interface EmailRouterSummaryDTO {
  todayDate: string;
  totalProviders: number;
  activeCount: number;
  configuredCount: number;
  readyToSendCount: number;
  totalDailyLimit: number;
  totalSentToday: number;
  totalRemainingToday: number;
  hasUnlimitedActive: boolean;
  freePoolPotentialDaily: number;
}
