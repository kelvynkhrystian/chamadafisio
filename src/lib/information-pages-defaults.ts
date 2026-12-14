export interface InformationPageDefault {
  id: "terms" | "privacy" | "lgpd" | "ethics";
  title: string;
  description: string;
  publicSlug: string;
  alternateSlug: string;
  version: string;
  contentHtml: string;
}

export const INFORMATION_PAGES_DEFAULTS: Record<string, InformationPageDefault> = {
  terms: {
    id: "terms",
    title: "Termos de Uso",
    description: "Condições gerais de navegação, solicitação de consultas e uso da plataforma do consultório.",
    publicSlug: "/termos-de-uso",
    alternateSlug: "/termos",
    version: "1.0",
    contentHtml: `
<h2>1. Finalidade do Site e da Plataforma</h2>
<p>Este ambiente digital pertence ao consultório profissional e destina-se à apresentação de serviços de saúde mental, informações institucionais e agendamento de consultas psicológicas e psiquiátricas presenciais ou online.</p>
<p>A simples navegação pelo site não estabelece vínculo terapêutico imediato nem substitui uma avaliação diagnóstica presencial ou teleconsulta individualizada.</p>

<h2>2. Agendamento e Reservas de Horários</h2>
<p>O agendamento de consultas é realizado em etapas transparentes:</p>
<ul>
  <li><strong>Reserva Temporária:</strong> Ao selecionar uma data e horário disponíveis, o sistema garante uma reserva temporária de 15 minutos para que o paciente preencha seus dados de identificação e escolha a forma de pagamento.</li>
  <li><strong>Confirmação de Agendamento:</strong> O agendamento torna-se efetivo após a validação cadastral e a conformidade com a política de confirmação do consultório.</li>
  <li><strong>Menores de Idade:</strong> O agendamento para crianças e adolescentes requer expressamente o fornecimento do nome, CPF e telefone de contato de pelo menos um responsável legal, nos termos do Estatuto da Criança e do Adolescente (ECA) e das resoluções do Conselho Federal de Psicologia.</li>
</ul>

<h2>3. Responsabilidades do Usuário</h2>
<p>Ao utilizar os formulários e a área do paciente, o usuário compromete-se a:</p>
<ul>
  <li>Fornecer dados cadastrais verídicos, exatos e atualizados.</li>
  <li>Manter a confidencialidade de suas credenciais de acesso ao Painel do Paciente.</li>
  <li>Comparecer pontualmente às sessões agendadas ou avisar com a antecedência necessária.</li>
</ul>

<h2>4. Política de Cancelamento e Remarcação</h2>
<p>Para resguardar a disponibilidade da agenda e o respeito aos demais pacientes, cancelamentos ou remarcações devem ser comunicados com antecedência mínima de 3 dias úteis (conforme as diretrizes do contrato terapêutico). Cancelamentos fora desse prazo impedem o remanejamento do horário e poderão ensejar a cobrança da sessão reservada.</p>

<h2>5. Teleconsultas e Atendimento Virtual</h2>
<p>As sessões virtuais ocorrem por meio de ambiente criptografado, acessível pelo link único enviado ao paciente. O acesso à sala de espera virtual é liberado 15 minutos antes do horário marcado. É de responsabilidade do paciente assegurar um ambiente privado e silencioso com conexão estável à internet.</p>

<h2>6. Contato e Esclarecimento de Dúvidas</h2>
<p>Para dúvidas sobre estes termos ou solicitações de agendamento, entre em contato diretamente pelos canais oficiais de telefone, WhatsApp ou e-mail disponibilizados no rodapé do consultório.</p>
`.trim(),
  },

  privacy: {
    id: "privacy",
    title: "Política de Privacidade e Tratamento de Dados",
    description: "Relação detalhada de todos os dados coletados, finalidades, sigilo clínico, bases legais da LGPD e retenção.",
    publicSlug: "/politica-de-privacidade",
    alternateSlug: "/privacidade",
    version: "2.0",
    contentHtml: `
<h2>1. Identificação do Controlador e Responsável pelo Tratamento</h2>
<p>Esta Política de Privacidade disciplina o tratamento de dados pessoais realizado pelo consultório do profissional de saúde devidamente habilitado (o "Controlador"), operando em ambiente tecnológico seguro, dedicado e autônomo (arquitetura <em>standalone</em> com banco de dados isolado), em estrita observância à Lei Geral de Proteção de Dados Pessoais (LGPD - Lei Federal nº 13.709/2018), ao Marco Civil da Internet (Lei nº 12.965/2014), ao Código de Defesa do Consumidor (Lei nº 8.078/1990) e ao Código de Ética Profissional do Psicólogo (Resolução CFP nº 010/2005).</p>

<h2>2. Relação Exaustiva de Todos os Dados Pessoais Coletados e suas Finalidades</h2>
<p>Para assegurar a máxima segurança jurídica, o atendimento clínico adequado e a transparência irrestrita com os pacientes, discriminamos abaixo todas as categorias de dados pessoais coletadas pelo consultório:</p>

<h3>A. Dados Cadastrais e de Identificação Civil</h3>
<ul>
  <li><strong>Campos Coletados:</strong> Nome completo, CPF, data de nascimento, gênero/identidade, endereço residencial completo com CEP, número de telefone celular / WhatsApp e endereço de e-mail.</li>
  <li><strong>Finalidades Específicas:</strong> Criação de conta e autenticação segura no portal do paciente; confirmação e envio de lembretes de consultas; identificação inequívoca perante os registros de saúde; emissão de recibos fiscais com validade legal para dedução de despesas de saúde no Imposto de Renda (IRPF) e declarações para solicitação de reembolso junto a operadoras de plano de saúde.</li>
</ul>

<h3>B. Dados de Menores de Idade e Responsáveis Legais (Art. 14 da LGPD)</h3>
<ul>
  <li><strong>Campos Coletados:</strong> Nome completo do responsável legal, telefone de contato e vínculo de representação (mãe, pai, tutor legal ou curador).</li>
  <li><strong>Finalidades Específicas:</strong> Cumprimento obrigatório do Estatuto da Criança e do Adolescente (ECA - Lei nº 8.069/1990) e do Art. 14 da LGPD, viabilizando o consentimento formal e informado prévio para o atendimento psicológico de crianças e adolescentes.</li>
</ul>

<h3>C. Dados Sensíveis de Saúde Mental, Anamnese e Prontuário Clínico (Art. 11 da LGPD)</h3>
<ul>
  <li><strong>Campos Coletados:</strong> Queixa principal, histórico do sintoma ou demanda atual; histórico prévio de psicoterapia e acompanhamento psiquiátrico; uso de medicamentos contínuos ou psiquiátricos e dosagens; histórico médico e condições crônicas; hábitos de sono e rotina; respostas a questionários clínicos e escalas de avaliação (ex: GAD-7, PHQ-9, fichas de triagem); registros e notas de evolução de sessão redigidos pelo profissional de saúde.</li>
  <li><strong>Finalidades Específicas:</strong> Elaboração de diagnóstico psicológico, condução do processo psicoterapêutico, monitoramento de metas terapêuticas e cumprimento das exigências regulatórias do Conselho de Classe.</li>
  <li><strong>Sigilo e Proteção Técnica:</strong> Tais dados são classificados como <em>altamente sensíveis</em> e são protegidos por criptografia forte em repouso (padrão AES-256-GCM). O acesso a anotações clínicas de prontuário é <strong>exclusivo e privativo do profissional titular</strong>, não sendo compartilhado com terceiros e nem acessível por outros usuários.</li>
</ul>

<h3>D. Dados Financeiros, Transações e Faturamento</h3>
<ul>
  <li><strong>Campos Coletados:</strong> Valor contratado por sessão ou pacote de consultas, modalidade de pagamento selecionada (Pix, Cartão de Crédito via gateway parceiro ou Pagamento Presencial), data da transação, identificador da cobrança e status da liquidação ou eventual estorno.</li>
  <li><strong>Proteção de Cartão de Crédito (PCI-DSS):</strong> O consultório <strong>não coleta nem armazena números de cartão de crédito, datas de validade ou códigos de segurança (CVV)</strong>. Todo o processamento de cartões é intermediado diretamente por Instituições de Pagamento parceiras autorizadas pelo Banco Central do Brasil em ambiente com certificação internacional PCI-DSS.</li>
</ul>

<h3>E. Dados de Conexão, Teleconsulta e Logs Técnicos (Marco Civil da Internet)</h3>
<ul>
  <li><strong>Campos Coletados:</strong> Endereço IP do dispositivo conectado, data e hora exata da conexão (timestamp UTC), registros de autenticação com sucesso ou falha, identificadores efêmeros de sala de videoconferência para teleconsulta (WebRTC, Google Meet ou Jitsi Meet) e cookie essencial criptografado de sessão (<code>psi_auth_token</code>).</li>
  <li><strong>Finalidades Específicas:</strong> Cumprimento da obrigação legal de guarda de registros de acesso a aplicações de internet pelo prazo de 6 meses (Art. 15 da Lei nº 12.965/2014 - Marco Civil da Internet), prevenção contra acessos indevidos e auditoria de segurança da informação.</li>
</ul>

<h3>F. Documentos, Laudos e Arquivos Clínicos Compartilhados</h3>
<ul>
  <li><strong>Campos Coletados:</strong> Laudos, relatórios psicológicos, encaminhamentos e declarações em formato PDF trocados de forma estritamente privada entre o profissional e o paciente.</li>
  <li><strong>Finalidades Específicas:</strong> Armazenamento seguro em repositório privado, com acesso intermediado por links protegidos com prazo de validade determinado (expiração automática), nunca expostos publicamente na internet.</li>
</ul>

<h2>3. Bases Legais Rigorosas para o Tratamento (LGPD)</h2>
<p>O tratamento de todas as categorias de dados acima descritas está fundamentado nas seguintes hipóteses legais estritas da LGPD:</p>
<ul>
  <li><strong>Tutela da Saúde (Art. 7º, VIII e Art. 11, II, 'f'):</strong> Tratamento de dados de saúde mental realizado exclusivamente por profissional legalmente habilitado em procedimento terapêutico.</li>
  <li><strong>Cumprimento de Obrigação Legal e Regulatória (Art. 7º, II e Art. 11, II, 'a'):</strong> Guarda de registros e prontuários por determinação legal do Conselho Federal de Psicologia (Resolução CFP nº 01/2009 e normas correlatas) e do Marco Civil da Internet (Art. 15).</li>
  <li><strong>Execução de Contrato (Art. 7º, V):</strong> Viabilização do agendamento, prestação dos serviços profissionais e gestão dos pagamentos acordados.</li>
  <li><strong>Consentimento do Titular ou Representante Legal (Art. 7º, I e Art. 14):</strong> Formalizado eletronicamente no momento do cadastro e aceite prévio.</li>
</ul>

<h2>4. Compartilhamento e Subprocessadores Autorizados</h2>
<p><strong>Nenhum dado pessoal ou clínico é vendido, alugado ou transferido para terceiros para fins comerciais, publicitários ou de marketing.</strong> O compartilhamento com operadores técnicos terceirizados restringe-se estritamente ao necessário para a execução do serviço:</p>
<ul>
  <li><strong>Intermediadores de Pagamento:</strong> Instituições reguladas pelo Banco Central do Brasil (Mercado Pago, PagBank ou InfinitePay) recebem os dados estritamente necessários para emitir a cobrança Pix ou processar o cartão de crédito/débito.</li>
  <li><strong>Infraestrutura de Videoconferência:</strong> Provedores homologados de teleconsulta (Google Meet, Jitsi Meet ou sala interna WebRTC) recebem metadados de conexão para estabelecer a chamada criptografada entre paciente e terapeuta.</li>
  <li><strong>Serviços de Comunicação e Notificações:</strong> Plataformas de mensageria (Meta WhatsApp Cloud API e gateways SMS/SMTP) recebem número de telefone e e-mail apenas para disparar lembretes e links de confirmação de sessão solicitados pelo usuário.</li>
</ul>

<h2>5. Prazos de Retenção e Guarda Obrigatória de Prontuários</h2>
<p>Os dados pessoais são mantidos pelos períodos estritamente necessários para o cumprimento de suas finalidades ou exigências legais:</p>
<ul>
  <li><strong>Prontuários e Registros Clínicos:</strong> Devem ser mantidos pelo prazo mínimo obrigatório de <strong>20 (vinte) anos</strong> a contar do último atendimento, conforme exigência expressa da Resolução CFM nº 1.821/2007, Lei Federal nº 13.787/2018 e resoluções do Conselho Federal de Psicologia. Em caso de encerramento ou inativação de conta a pedido do paciente, o prontuário é lacrado e preservado em arquivo morto digital para proteção técnica e jurídica de ambas as partes.</li>
  <li><strong>Registros de Conexão e Acesso (IPs):</strong> Mantidos por <strong>6 (seis) meses</strong>, em conformidade com o Art. 15 do Marco Civil da Internet.</li>
  <li><strong>Documentos Fiscais e Comprovantes Financeiros:</strong> Retidos por <strong>5 (cinco) anos</strong> para atendimento às exigências tributárias e fiscais brasileiras.</li>
  <li><strong>Reservas Temporárias de Horário:</strong> Expiram e são liberadas automaticamente em <strong>15 minutos</strong> se a contratação não for concluída.</li>
</ul>

<h2>6. Uso de Cookies e Recursos Locais</h2>
<p id="cookies">Nosso site não utiliza rastreadores invasivos de comportamento ou cookies de terceiros para publicidade direcionada. Utilizamos exclusivamente:</p>
<ul>
  <li><strong>Cookies Essenciais de Autenticação:</strong> Cookie protegido com flags <code>HttpOnly</code>, <code>SameSite</code> e <code>Secure</code> (<code>psi_auth_token</code>), indispensável para manter o login ativo e prevenir ataques de sequestro de sessão.</li>
  <li><strong>Armazenamento Local de Preferências:</strong> Registro no navegador para memorizar sua preferência de tema visual (claro/escuro) e a ciência sobre o banner de cookies.</li>
</ul>

<h2>7. Direitos do Titular de Dados e Encarregado (DPO)</h2>
<p>Nos termos do Artigo 18 da LGPD, o paciente possui os direitos de confirmar a existência de tratamento, acessar seus dados cadastrais, solicitar a correção de dados incompletos ou inexatos e solicitar a inativação de sua conta de acesso.</p>
<p>Para exercer quaisquer desses direitos ou apresentar esclarecimentos, o titular pode entrar em contato diretamente com o profissional de saúde responsável pelo consultório através dos canais oficiais informados no rodapé deste site.</p>
`.trim(),
  },

  lgpd: {
    id: "lgpd",
    title: "Proteção de Dados (LGPD) e Direitos do Titular",
    description: "Diretrizes de conformidade da LGPD (Lei 13.709/2018), segurança standalone e canal de atendimento aos pacientes.",
    publicSlug: "/protecao-de-dados",
    alternateSlug: "/lgpd",
    version: "2.0",
    contentHtml: `
<h2>1. A Lei Geral de Proteção de Dados (LGPD) no Consultório</h2>
<p>A Lei Geral de Proteção de Dados Pessoais (Lei Federal nº 13.709/2018) estabelece parâmetros para assegurar a inviolabilidade da intimidade, a privacidade e a autodeterminação informativa de todas as pessoas. Em nosso consultório, a governança de dados é tratada com o mais alto rigor técnico e ético, integrando as exigências da lei aos deveres sagrados de sigilo profissional impostos pelo Conselho Federal de Psicologia (CFP) e pelo Conselho Federal de Medicina (CFM).</p>

<h2>2. Diferencial Arquitetural: Instalação Standalone Isolada</h2>
<p>Diferente de sistemas compartilhados em nuvem pública (SaaS genéricos multitenant), este consultório opera em uma <strong>instalação dedicada e exclusiva</strong>:</p>
<ul>
  <li><strong>Banco de Dados Privativo:</strong> Seus dados de cadastro, consultas e prontuário estão gravados em um banco de dados próprio, sem qualquer compartilhamento de tabelas ou risco de vazamento cruzado com pacientes de outros profissionais.</li>
  <li><strong>Criptografia em Repouso AES-256:</strong> As informações sensíveis armazenadas no banco de dados utilizam criptografia forte em padrão AES-256-GCM, tornando-as indecifráveis sem as chaves mestras de segurança do consultório.</li>
  <li><strong>Sigilo Clínico Inviolável:</strong> As anotações de evolução de sessão são mantidas sob guarda privativa do terapeuta, sendo inacessíveis a quaisquer terceiros ou funcionários técnicos.</li>
</ul>

<h2>3. Quadro de Direitos dos Pacientes (Artigo 18 da LGPD)</h2>
<p>Como titular dos seus dados pessoais, você pode exercer diretamente os seguintes direitos:</p>
<ul>
  <li><strong>Confirmação da Existência e Acesso aos Dados:</strong> Confirmar se tratamos seus dados e acessar as informações cadastrais e histórico de sessões em seu painel pessoal.</li>
  <li><strong>Correção de Dados Incompletos ou Inexatos:</strong> Solicitar a atualização imediata de endereço, telefone ou e-mail diretamente pelo painel do paciente ou pelos canais do consultório.</li>
  <li><strong>Informações sobre Uso e Subprocessadores:</strong> Conhecer detalhadamente as entidades parceiras com as quais operamos (instituições de pagamento e plataformas de videoconferência para teleconsulta).</li>
  <li><strong>Inativação de Conta:</strong> Solicitar a suspensão de seu acesso ao consultório a qualquer momento, ficando preservado o prontuário em arquivo morto seguro pelo prazo legal de 20 anos determinado pelos órgãos de classe.</li>
</ul>

<h2>4. Canal Direto com o Encarregado de Dados (DPO)</h2>
<p>Para exercer quaisquer de seus direitos de titular ou encaminhar dúvidas sobre a proteção de suas informações, você pode falar diretamente com o profissional de saúde responsável pelo consultório por meio do e-mail e telefone informados no rodapé desta página.</p>
`.trim(),
  },

  ethics: {
    id: "ethics",
    title: "Ética Profissional",
    description: "Compromisso ético, sigilo profissional e conformidade com o Código de Ética Profissional do Psicólogo (CFP).",
    publicSlug: "/etica-profissional",
    alternateSlug: "/etica-profissional",
    version: "1.0",
    contentHtml: `
<h2>1. Compromisso Ético e Responsabilidade Profissional</h2>
<p>A prática clínica deste consultório é fundamentada no compromisso irrestrito com a dignidade humana, o respeito à liberdade, a promoção da saúde e o cumprimento rigoroso dos preceitos éticos e técnico-científicos estabelecidos pelos órgãos reguladores da profissão.</p>

<h2>2. O Código de Ética Profissional</h2>
<p>No exercício da psicologia clínica, a atuação profissional orienta-se integralmente pelos princípios do <strong>Código de Ética Profissional do Psicólogo</strong> (Resolução CFP nº 010/2005), destacando-se:</p>
<ul>
  <li><strong>Respeito à Dignidade e Integridade:</strong> O profissional trabalhará visando promover a saúde e a qualidade de vida das pessoas e das coletividades, atuando contra quaisquer formas de discriminação, preconceito, exploração ou violência.</li>
  <li><strong>Sigilo Profissional Absoluto (Art. 9º):</strong> O psicólogo protegerá, por meio da confidencialidade, a intimidade das pessoas, grupos ou organizações a que tenha acesso no exercício profissional. Informações compartilhadas durante as sessões jamais serão divulgadas a terceiros sem autorização formal.</li>
  <li><strong>Aprimoramento Contínuo:</strong> Compromisso constante com a atualização técnica, científica e teórica no campo da psicologia.</li>
  <li><strong>Consentimento e Relação Terapêutica:</strong> Transparência nos objetivos do tratamento, na frequência das sessões, no valor dos honorários e nas condições de atendimento.</li>
</ul>

<h2>3. Atendimento de Crianças e Adolescentes</h2>
<p>O atendimento a menores de 18 anos obedece estritamente às normas do Estatuto da Criança e do Adolescente (Lei nº 8.069/1990) e às resoluções do CFP, exigindo a prévia autorização e o envolvimento responsável de pais ou tutores legais, resguardando simultaneamente o espaço ético de confidencialidade com o paciente.</p>

<h2>4. Acesso ao Código de Ética Oficial</h2>
<p>Para consultar a íntegra oficial das normas e resoluções que regem o exercício profissional da psicologia no Brasil, acesse o portal do Conselho Federal de Psicologia:</p>
<p><a href="https://site.cfp.org.br/legislacao/codigo-de-etica/" target="_blank" rel="noopener noreferrer">Conselho Federal de Psicologia — Código de Ética Profissional do Psicólogo (CFP)</a></p>

<h2>5. Informações e Contato</h2>
<p>O profissional responsável por este consultório encontra-se devidamente registrado e ativo perante o respectivo Conselho Regional de Psicologia (CRP). Informações adicionais sobre o registro profissional podem ser solicitadas diretamente através dos canais de contato disponíveis no site.</p>
`.trim(),
  },
};
