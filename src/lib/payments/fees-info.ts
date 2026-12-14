import type { PaymentProviderKey } from "./types";

export interface GatewayFeeStructure {
  providerKey: PaymentProviderKey;
  name: string;
  pixRate: string;
  pixRelease: string;
  creditSightRate: string;
  creditSightRelease: string;
  creditSightOptions: Array<{ term: string; rate: string }>;
  creditInstallmentRate: string;
  creditInstallmentExamples?: Array<{ installments: string; rate: string }>;
  debitRate?: string;
  debitRelease?: string;
  monthlyFee: string;
  summaryBadge: string;
  minimumRequirements: Array<{ title: string; desc: string; isOptional?: boolean }>;
  pros: string[];
  recommendation: string;
}

export const GATEWAYS_FEES_DATA: Record<PaymentProviderKey, GatewayFeeStructure> = {
  MERCADO_PAGO: {
    providerKey: "MERCADO_PAGO",
    name: "Mercado Pago",
    pixRate: "0,99%",
    pixRelease: "Imediato (D+0)",
    creditSightRate: "A partir de 3,03%",
    creditSightRelease: "D+0 (4,98%), D+14 (3,79%) ou D+30 (3,03%)",
    creditSightOptions: [
      { term: "Na hora (D+0)", rate: "4,98%" },
      { term: "Em 14 dias (D+14)", rate: "3,79%" },
      { term: "Em 30 dias (D+30)", rate: "3,03%" },
    ],
    creditInstallmentRate: "A partir de 5,41% + tarifa por parcela",
    creditInstallmentExamples: [
      { installments: "2x a 6x", rate: "5,41% a 8,99%" },
      { installments: "7x a 12x", rate: "9,99% a 13,85%" },
    ],
    debitRate: "1,99%",
    debitRelease: "Imediato (D+0)",
    monthlyFee: "R$ 0,00 (sem mensalidade)",
    summaryBadge: "Pix 0,99% • Cartão a partir de 3,03%",
    minimumRequirements: [
      {
        title: "Access Token",
        desc: "Basta obter seu Access Token (APP_USR-... para produção ou TEST-... para testes) no painel de desenvolvedores do Mercado Pago.",
        isOptional: false,
      },
      {
        title: "Segredo do Webhook (x-signature)",
        desc: "Opcional, mas altamente recomendado para validar confirmações de pagamento em tempo real.",
        isOptional: true,
      },
    ],
    pros: [
      "Marca de altíssima confiança entre pacientes no Brasil",
      "Suporte a Checkout Pro com Pix, Cartão de Crédito e Débito Virtual Caixa",
      "Saldo em conta rende 100% a 105% do CDI automaticamente",
    ],
    recommendation:
      "Excelente para quem busca máxima confiabilidade, marca conhecida pelo paciente e opção de liberação do dinheiro na hora (D+0).",
  },
  PAGBANK: {
    providerKey: "PAGBANK",
    name: "PagBank / PagSeguro",
    pixRate: "0,99%",
    pixRelease: "Imediato (D+0)",
    creditSightRate: "A partir de 3,19%",
    creditSightRelease: "D+0 (4,99%), D+14 (3,79%) ou D+30 (3,19%)",
    creditSightOptions: [
      { term: "Na hora (D+0)", rate: "4,99%" },
      { term: "Em 14 dias (D+14)", rate: "3,79%" },
      { term: "Em 30 dias (D+30)", rate: "3,19%" },
    ],
    creditInstallmentRate: "Taxa à vista + 2,99% ao mês",
    creditInstallmentExamples: [
      { installments: "2x a 6x", rate: "5,99% a 9,45%" },
      { installments: "7x a 12x", rate: "10,80% a 14,90%" },
    ],
    debitRate: "1,99%",
    debitRelease: "Imediato (D+0)",
    monthlyFee: "R$ 0,00 (sem mensalidade)",
    summaryBadge: "Pix 0,99% • Cartão a partir de 3,19%",
    minimumRequirements: [
      {
        title: "Token de Acesso (API v4)",
        desc: "Basta gerar um Token de desenvolvedor no painel PagBank (seção de Integrações / Vendas Online).",
        isOptional: false,
      },
      {
        title: "Chave Pública / Segredo Webhook",
        desc: "Opcional. Se não preenchido, o sistema valida a autenticidade das notificações usando o próprio token.",
        isOptional: true,
      },
    ],
    pros: [
      "Pioneiro em pagamentos digitais no Brasil",
      "Checkout hospedado com suporte a Pix e Cartões nacionais e internacionais",
      "Conta digital com rendimento do CDI e cartão de crédito sem anuidade",
    ],
    recommendation:
      "Ideal para profissionais que já utilizam a conta digital ou maquininha do PagSeguro/PagBank no consultório físico.",
  },
  INFINITEPAY: {
    providerKey: "INFINITEPAY",
    name: "InfinitePay",
    pixRate: "0,00% (TAXA ZERO / GRÁTIS)",
    pixRelease: "Imediato (D+0)",
    creditSightRate: "2,89% a 3,15%",
    creditSightRelease: "1 dia útil (D+1)",
    creditSightOptions: [
      { term: "Recebimento em 1 dia útil (D+1)", rate: "2,89% a 3,15%" },
    ],
    creditInstallmentRate: "Melhores taxas de parcelamento do mercado (D+1)",
    creditInstallmentExamples: [
      { installments: "2x a 6x", rate: "4,45% a 7,85%" },
      { installments: "7x a 12x", rate: "8,99% a 12,40%" },
    ],
    debitRate: "1,38%",
    debitRelease: "1 dia útil (D+1)",
    monthlyFee: "R$ 0,00 (sem mensalidade)",
    summaryBadge: "Pix 0% Grátis • Cartão a partir de 2,89%",
    minimumRequirements: [
      {
        title: "InfiniteTag (Handle da sua conta)",
        desc: "Basta informar o nome da sua tag InfinitePay (sem o $). Você a encontra direto no app da InfinitePay em Perfil → InfiniteTag.",
        isOptional: false,
      },
      {
        title: "API Key / Webhook Secret",
        desc: "Totalmente opcional! O Checkout da InfinitePay funciona apenas com a InfiniteTag e envia a URL de retorno automaticamente.",
        isOptional: true,
      },
    ],
    pros: [
      "Taxa ZERO no Pix (100% do valor da consulta cai na sua conta sem nenhum desconto)",
      "Menor taxa do Brasil no Cartão de Crédito e parcelamento em até 12x",
      "Compatível com Apple Pay (pagamento via Face ID no iPhone) e Google Pay",
      "Configuração mais fácil de todas: precisa APENAS da sua InfiniteTag!",
    ],
    recommendation:
      "A opção MAIS ECONÔMICA e recomendada pelo Chamada PSI para psicólogos e médicos que querem lucrar o máximo sem pagar tarifas bancárias abusivas.",
  },
  IN_PERSON: {
    providerKey: "IN_PERSON",
    name: "Pagamento Presencial",
    pixRate: "0,00% (Isento no Chamada PSI)",
    pixRelease: "No dia do atendimento",
    creditSightRate: "0,00% (Isento no Chamada PSI)",
    creditSightRelease: "Depende da sua maquininha física",
    creditSightOptions: [
      { term: "Acerto na recepção do consultório", rate: "0% Chamada PSI" },
    ],
    creditInstallmentRate: "Depende da sua maquininha física",
    monthlyFee: "R$ 0,00",
    summaryBadge: "Taxa Zero Chamada PSI (Recebimento Direto)",
    minimumRequirements: [
      {
        title: "Nenhum requisito de API ou chave!",
        desc: "Já vem ativo e pronto para uso. O paciente faz o agendamento sem pagar online e acerta no consultório.",
        isOptional: false,
      },
    ],
    pros: [
      "Zero burocracia: não exige nenhuma conta ou chave bancária cadastrada no app",
      "Permite receber em dinheiro vivo, na maquininha própria de cartão ou via Pix direto do consultório",
      "Ideal para pacientes idosos ou que preferem não colocar cartão na internet",
    ],
    recommendation:
      "Indispensável como opção de contingência ou para atendimentos presenciais onde o paciente prefere acertar no momento da sessão.",
  },
  ASAAS: {
    providerKey: "ASAAS",
    name: "Asaas",
    pixRate: "R$ 0,99 fixo",
    pixRelease: "Imediato",
    creditSightRate: "2,99% + R$ 0,49",
    creditSightRelease: "D+30",
    creditSightOptions: [{ term: "Em 30 dias (D+30)", rate: "2,99% + R$ 0,49" }],
    creditInstallmentRate: "Taxa à vista + 1,49% por parcela",
    monthlyFee: "R$ 0,00",
    summaryBadge: "Descontinuado",
    minimumRequirements: [{ title: "API Key", desc: "Chave Asaas", isOptional: false }],
    pros: [],
    recommendation: "Substituído pela InfinitePay e Mercado Pago.",
  },
  PIX_DIRECT: {
    providerKey: "PIX_DIRECT",
    name: "Pix Direto",
    pixRate: "0,00%",
    pixRelease: "Imediato",
    creditSightRate: "Não se aplica",
    creditSightRelease: "Não se aplica",
    creditSightOptions: [],
    creditInstallmentRate: "Não se aplica",
    monthlyFee: "R$ 0,00",
    summaryBadge: "Descontinuado",
    minimumRequirements: [{ title: "Chave Pix", desc: "Chave cadastrada", isOptional: false }],
    pros: [],
    recommendation: "Substituído pela InfinitePay com Pix 0% e conciliação automática.",
  },
};


export interface GuideStep {
  number: number;
  title: string;
  desc: string;
  badge?: string;
}

export interface GatewayGuideData {
  title: string;
  subtitle: string;
  portalUrl: string;
  portalButtonText: string;
  secondaryPortalUrl?: string;
  secondaryPortalText?: string;
  appStoreUrl?: string;
  playStoreUrl?: string;
  steps: GuideStep[];
  tip: string;
  securityNote: string;
}

export const GATEWAYS_CONNECTION_GUIDES: Record<PaymentProviderKey, GatewayGuideData> = {
  INFINITEPAY: {
    title: "Como Conectar a InfinitePay (2 passos)",
    subtitle: "Sem chaves complexas — basta ativar o Checkout Integrado e informar sua InfiniteTag",
    portalUrl: "https://app.infinitepay.io/external-checkout#configuracoes",
    portalButtonText: "Ativar Checkout Integrado",
    secondaryPortalUrl: "https://app.infinitepay.io/external-checkout#documentacao",
    secondaryPortalText: "Documentação",
    steps: [
      {
        number: 1,
        title: "Ative o Checkout Integrado",
        desc: "Clique no botão acima, entre na sua conta InfinitePay e ative o Checkout Integrado.",
        badge: "1 Clique",
      },
      {
        number: 2,
        title: "Informe sua InfiniteTag abaixo e Salve",
        desc: "Digite sua InfiniteTag sem o $ (ex: seunome) e clique em Salvar. Funciona direto em Produção (Pix 0% + Cartão até 12x) com confirmação automática.",
        badge: "Sem Sandbox",
      },
    ],
    tip: "A API Key nas Opções Avançadas só é necessária se quiser assumir parcelas sem juros ou dar desconto. Estornos InfinitePay são feitos manualmente no app deles.",
    securityNote: "Nenhuma senha é pedida. Pagamentos validados via API oficial InfinitePay.",
  },
  MERCADO_PAGO: {
    title: "Como Pegar o Token do Mercado Pago (Somente pelo PC)",
    subtitle: "O app de celular não exibe o token — acesse pelo navegador no computador",
    portalUrl: "https://www.mercadopago.com.br/developers/panel/app",
    portalButtonText: "Abrir Mercado Pago Developers (PC)",
    steps: [
      {
        number: 1,
        title: "Acesse pelo computador e crie uma aplicação",
        desc: "Clique no botão acima no PC, faça login e clique em 'Criar aplicação' → Pagamentos online → Checkout Pro.",
        badge: "Somente PC",
      },
      {
        number: 2,
        title: "Copie o Access Token do ambiente escolhido",
        desc: "No menu lateral, abra 'Credenciais de Produção' (APP_USR-...) para cobranças reais ou 'Credenciais de Teste' (TEST-...) para Sandbox.",
        badge: "APP_USR / TEST",
      },
      {
        number: 3,
        title: "Cole abaixo, teste e salve",
        desc: "Tokens de Produção e Sandbox ficam salvos separadamente. Quando subir em HTTPS, cadastre a URL de Webhook abaixo no painel deles.",
      },
    ],
    tip: "Para o Pix aparecer no Checkout Pro, cadastre pelo menos 1 Chave Pix (pode ser aleatória) no app do Mercado Pago em Área Pix → Minhas Chaves. Sem chave Pix na conta, o Mercado Pago exibe apenas Cartão e Saldo.",
    securityNote: "Tokens criptografados com AES-256-GCM no banco de dados.",
  },
  PAGBANK: {
    title: "Como Pegar o Token do PagBank (Somente pelo PC)",
    subtitle: "O app de celular não exibe o token — gere pelo navegador no computador",
    portalUrl: "https://minhaconta.pagbank.com.br/venda-online/integracoes/configuracoes",
    portalButtonText: "Gerar Token Produção (PC)",
    secondaryPortalUrl: "https://acesso.pagbank.com.br/portaldev",
    secondaryPortalText: "Portal Sandbox / Testes (PC)",
    steps: [
      {
        number: 1,
        title: "Produção (Real): abra pelo PC em Vendas → Integrações",
        desc: "Clique em 'Gerar Token Produção (PC)' acima, clique em 'Gerar token' e copie o código enviado para o seu e-mail.",
        badge: "Somente PC",
      },
      {
        number: 2,
        title: "Sandbox (Testes): use o Portal do Desenvolvedor no PC",
        desc: "Se quiser testar sem conta real, clique em 'Portal Sandbox (PC)', entre em Perfis de Integração → Vendedor e copie o token de testes.",
        badge: "Opcional",
      },
      {
        number: 3,
        title: "Escolha o ambiente abaixo, cole o token e salve",
        desc: "Produção e Sandbox guardam tokens separados. O paciente é direcionado direto para o Checkout PagBank (Pix + Cartão).",
      },
    ],
    tip: "Em Produção, além de gerar o token pelo PC, o PagBank exige a liberação única da conta na Allowlist de Produção (formulário oficial: app.pipefy.com/public/form/2e56YZLK). Enquanto aguarda a liberação do PagBank, o Sandbox já funciona normalmente e InfinitePay/Mercado Pago funcionam em Produção na hora.",
    securityNote: "Token protegido com criptografia AES-256-GCM e validação SHA-256 nos webhooks.",
  },
  IN_PERSON: {
    title: "Como Operar o Pagamento Presencial no Consultório",
    subtitle: "Atendimento direto no balcão sem intermediários digitais",
    portalUrl: "",
    portalButtonText: "",
    steps: [
      {
        number: 1,
        title: "Agendamento pelo Paciente",
        desc: "O paciente escolhe 'Pagamento Presencial' na etapa de confirmação do agendamento. O horário é bloqueado com status Pendente.",
      },
      {
        number: 2,
        title: "Cobrança no Dia da Consulta",
        desc: "No momento do atendimento, você realiza o acerto na sua própria maquininha de cartão física, em dinheiro vivo ou via Pix direto.",
        badge: "Sua Maquininha ou Dinheiro",
      },
      {
        number: 3,
        title: "Confirmação com 1 Clique",
        desc: "Acesse 'Admin → Financeiro' ou 'Admin → Agenda' e clique em 'Confirmar Pagamento' para registrar a receita no balanço do consultório.",
        badge: "Admin → Financeiro",
      },
    ],
    tip: "Não requer nenhuma integração técnica, chave de API nem aplicativo externo. Mantenha sempre ativo para flexibilidade dos seus pacientes.",
    securityNote: "Nenhum dado financeiro transita pela internet neste método.",
  },
  ASAAS: {
    title: "Guia Asaas",
    subtitle: "Descontinuado",
    portalUrl: "",
    portalButtonText: "",
    steps: [],
    tip: "",
    securityNote: "",
  },
  PIX_DIRECT: {
    title: "Guia Pix Direto",
    subtitle: "Descontinuado",
    portalUrl: "",
    portalButtonText: "",
    steps: [],
    tip: "",
    securityNote: "",
  },
};
