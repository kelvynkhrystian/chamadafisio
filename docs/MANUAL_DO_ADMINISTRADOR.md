# Manual do Administrador — Chamada PSI (Guia Prático sem Programação)

Bem-vindo(a) ao **Chamada PSI**! Este manual foi escrito especialmente para **psicólogos, psiquiatras e gestores do consultório**, em linguagem simples e passo a passo — sem precisar saber nada de programação.

---

## 1. Primeiro Acesso e Login

### Como criar sua conta na primeira instalação (`/setup`)
1. Abra o endereço do seu site seguido de `/setup` (ex.: `https://seudominio.com.br/setup`).
2. Informe o **Código de Instalação** fornecido na configuração da hospedagem (`ADMIN_SETUP_CODE`), seu nome, CRP/CRM, nome do consultório, e-mail e uma senha forte (mínimo de 8 caracteres).
3. Ao concluir, a tela `/setup` é bloqueada automaticamente por segurança e você já entra no painel.

### Como entrar no dia a dia (`/login`)
- Acesse `/login` (ou clique em **Login** no topo do seu site) e entre com seu e-mail e senha.
- **Esqueceu a senha?** Clique em **Esqueceu sua senha?** (`/recuperar-senha`).
  - Se você for o profissional titular e o e-mail automático não estiver configurado, clique no link discreto **"Sou o profissional titular — redefinir com código do servidor"** na parte inferior da página, informe o código da hospedagem e defina uma nova senha na hora **sem perder nenhum dado**.

---

## 2. Conhecendo o Painel Principal

No topo da tela você encontra atalhos rápidos sempre disponíveis:
- **Busca rápida (`Ctrl + K`):** encontre pacientes, telas ou ações rapidamente.
- **Ver Site:** abre o seu site público em uma nova aba para conferir alterações na hora.
- **Modo Claro / Escuro:** alterna o visual do painel administrativo (o site público para pacientes permanece sempre em tema claro e legível).
- **Sino de Notificações:** avisa sobre novos agendamentos, cancelamentos, pacotes e solicitações de pacientes.
- **Botão `+ Novo Agendamento`** (menu lateral): abre o agendamento rápido a partir de qualquer tela.

> 💡 **Avisos inteligentes:** sempre que você salvar, editar, desativar ou apagar algo, aparecerá uma caixinha de confirmação (**Toast**) no canto inferior direito por alguns segundos indicando se deu certo ou se há algo para corrigir. Ações destrutivas abrem sempre uma janela bonita de confirmação antes de executar.

---

## 3. Agenda de Consultas (`Admin → Agenda`)

- **Visualização Semanal ou Mensal:** navegue pelas semanas ou clique em qualquer dia no mini-calendário lateral.
- **Criar consulta manual:** clique em **`+ Novo Agendamento`**, escolha paciente, serviço, data, horário livre e forma de pagamento.
- **Gerenciar uma consulta:** clique sobre qualquer cartão da agenda para abrir **Detalhes da Consulta**:
  - **Acessar Sala:** entra imediatamente na sala de teleconsulta (você pode entrar antes do paciente para testar câmera e microfone).
  - **Remarcar:** escolhe nova data e novo horário livre sem risco de choque de horários.
  - **Realizado / Marcar Falta / Cancelar:** atualiza o status e as métricas do painel.
  - **Apagar:** remove o agendamento permanentemente (preservando com segurança o prontuário clínico e eventuais pagamentos já pagos).

---

## 4. Serviços, Pacotes, Horários e Regras (`Admin → Serviços`)

Esta tela concentra 4 abas no topo:

### Aba 1 — Serviços
- Cadastre os tipos de atendimento (ex.: *Psicoterapia Individual Online*, *Presencial*, *Primeira Sessão*).
- Defina valor (ou marque como **Gratuito**), duração, modalidade e política de confirmação.
- **Desativar / Reativar:** oculta o serviço do site público sem perder o histórico de consultas antigas.
- **Apagar (lixeira):** exclui o serviço definitivamente. Se o serviço já tiver consultas registradas no histórico, o sistema protege seus dados automaticamente e oferece apenas desativá-lo.

### Aba 2 — Pacotes
- Crie propostas de pacotes (ex.: 4 sessões mensais com valor fechado) escolhendo as datas na hora.
- O paciente recebe a proposta no Portal do Paciente e decide em modelo **"tudo ou nada"**: se aceitar, todos os horários são confirmados de uma vez; se recusar ou vencer o prazo, todos os horários voltam a ficar livres.

### Aba 3 — Horários
- **Grade Semanal:** ligue ou desligue os dias da semana e adicione intervalos (ex.: `08:00–12:00` e `14:00–18:00`).
- **Períodos Indisponíveis (Férias / Feriados / Bloqueios):** cadastre dias inteiros ou faixas de horário bloqueadas para que nenhum paciente agende nesses momentos.

### Aba 4 — Configurações Gerais
- Ajuste fuso horário (padrão `America/Sao_Paulo`), antecedência mínima para agendar, quantos dias à frente a agenda fica aberta, intervalo de descanso (*buffer*) entre sessões e se o paciente pode remarcar sozinho.

---

## 5. Pacientes, Prontuário Sigiloso e Documentos (`Admin → Pacientes`)

Ao clicar em um paciente, você acessa a ficha completa dividida em abas:
- **Visão Geral:** dados de contato, responsável legal (obrigatório para menores de 18 anos), botão para **Desativar/Reativar** acesso e botão para enviar link de redefinição de senha.
- **Prontuário Clínico (100% Sigiloso):** somente você (Admin) tem acesso. Pacientes **nunca** enxergam nenhum registro clínico. Inclui editor de evolução, escala visual de humor e histórico automático de revisões.
- **Anamnese e Formulários:** acompanhe a Ficha de Anamnese e envie qualquer outro formulário clínico; visualize respostas e baixe em PDF.
- **Documentos Privados:** envie recibos, declarações ou laudos com prazo de validade (15, 30, 60, 90 dias ou sem expiração). Você pode **Revogar** ou **Reativar** o acesso do paciente a qualquer momento.
- **Consultas e Financeiro:** veja todo o histórico individual daquele paciente.

---

## 6. Formulários Clínicos (`Admin → Formulários`)

- Crie seus próprios questionários (texto curto, texto longo, múltipla escolha, sim/não, data, número, seções informativas).
- **Importar de PDF:** envie um questionário em PDF e o sistema sugere as perguntas automaticamente para você revisar e publicar.
- **Ficha de Anamnese:** é o formulário padrão permanente do sistema (pode ser editado, mas não excluído).
- **Duplicar / Excluir:** modelos ainda não enviados podem ser excluídos definitivamente; modelos já respondidos por pacientes são arquivados para preservar o histórico clínico.

---

## 7. Financeiro (`Admin → Financeiro`)

- Acompanhe entradas confirmadas, valores pendentes e status de cada consulta ou pacote.
- **Confirmar Manualmente:** use quando o paciente pagar por PIX direto ou presencialmente no consultório.
- **Cancelar / Estornar:** registre cancelamentos ou estornos mantendo a trilha de auditoria financeira.

---

## 8. Personalizando seu Site Público (`Admin → Site`)

O editor do Site segue exatamente a **mesma ordem das 9 seções** que o visitante vê na página inicial:

1. **Início / Hero:** nome do consultório, nome público, especialidade/título, CRP/CRM, subtítulo, 3 indicadores de benefícios, mídias **Hero — Desktop** e **Hero — Mobile** (imagem, vídeo que toca 1 vez sem repetir ou animação ZIP) e o **Painel Visual de Cor de Fundo do Hero** — onde você pode clicar em **Detectar da mídia** para puxar a cor automaticamente, escolher um preset claro de estúdio ou trocar manualmente vendo a prévia ao vivo.
2. **Atendimentos:** textos de apresentação da lista automática dos seus serviços ativos.
   Para mudar a ordem em que os serviços aparecem no site, acesse **Serviços → Ordenar no site**, use **Subir** ou **Descer** e clique em **Salvar ordem**.
3. **Sobre Mim:** sua biografia/abordagem terapêutica e a foto ou vídeo lateral.
4. **Diferenciais:** edite títulos, descrições e visibilidade dos cards. Use **Adicionar foto** ou **Trocar foto** para enviar uma imagem JPG, PNG ou WebP de até 5 MB. Os cards sem foto usam ícones. Use **Subir** e **Descer** para mudar a ordem e depois clique em **Salvar Alterações (Diferenciais)**.
5. **Como Funciona:** os 3 passos da jornada do paciente.
6. **Depoimentos:** cadastre relatos respeitando a ética profissional (apenas depoimentos marcados como visíveis **e** com consentimento confirmado aparecem no site).
7. **Localização & Contato:** endereço completo, mapa/link do Google Maps (pode ocultar se atender 100% online), WhatsApp comercial, telefone, e-mail público e botão flutuante do WhatsApp.
8. **Chamada Final:** textos e botões do bloco final de agendamento.
9. **Rodapé:** descrição institucional, copyright e ativação dos links legais.

> 💡 **Lembre-se:** cada aba tem seu próprio botão **Salvar Alterações** no rodapé. Se você tentar trocar de aba com edições pendentes, o sistema avisa para você não perder nada.

---

## 9. Páginas Informativas (`Admin → Páginas Info`)

Edite **Política de Privacidade**, **Termos de Uso**, **LGPD** e **Ética Profissional** com pré-visualização lado a lado. Se quiser voltar ao texto jurídico original a qualquer momento, use o botão **Restaurar Padrão**.

---

## 10. Lembretes, Integrações, Backup e Configurações

- **Lembretes (`Admin → Lembretes`):** personalize os textos de confirmação e lembrete de consulta e acompanhe em **Registros** se cada e-mail/WhatsApp/SMS foi entregue (com opção de reenviar).
- **Integrações (`Admin → Integrações`):**
  - **Vídeo:** escolha entre **PeerJS** (próprio do sistema, sem custo extra), **Google Meet** (conectando sua conta Google) ou **Jitsi Meet**.
  - **E-mail / WhatsApp / SMS:** configure seus canais de envio e use o botão de teste.
  - **Pagamentos:** ative **Mercado Pago**, **PagBank**, **InfinitePay**, **PIX Direto** e/ou **Presencial**.
- **Backup (`Admin → Backup`):** crie cópias completas de segurança (banco + arquivos), ative backup automático com retenção, baixe o arquivo `.zip` ou restaure quando precisar.
- **Configurações (`Admin → Configurações`):**
  - **Perfil:** nome completo do titular, WhatsApp de suporte do portal do paciente, troca segura de **E-mail Administrativo** e troca de **Senha**.
  - **Aparência:** escolha a paleta de cores do sistema e envie sua **Logo**, **Logo Horizontal** e **Favicon** (ao enviar uma nova imagem, ela substitui automaticamente a antiga).
  - **Segurança & Monitoramento:** ative a **Autenticação em 2 Fatores (2FA)** com Google Authenticator/Authy e acompanhe o **Monitor de Saúde** do sistema.

---

## 11. Dúvidas Frequentes (Solução Rápida)

- **Troquei a logo ou favicon e ainda aparece a antiga no navegador:** aperte `Ctrl + F5` (recarregamento forçado). O sistema já substitui o arquivo antigo automaticamente e envia a versão nova.
- **Não consigo apagar um serviço:** se o serviço já teve consultas agendadas no passado, o sistema bloqueia a exclusão definitiva para não danificar seu histórico financeiro/clínico. Use o botão **Desativar** para escondê-lo do site.
- **O paciente disse que não consegue entrar na teleconsulta:** por segurança, a sala abre automaticamente para o paciente **15 minutos antes** do horário agendado. Você (Admin) consegue entrar a qualquer momento.
- **A cor do fundo atrás da minha foto/vídeo no topo ficou estranha:** vá em **Admin → Site → 1. Início / Hero**, role até o painel **Cor de Fundo do Hero**, clique em **Detectar da mídia** ou escolha uma cor na paleta/seletor visual e clique em **Aplicar Cor**.
- **Perdi minha senha de administrador:** acesse `/recuperar-senha` e use a opção **"Sou o profissional titular — redefinir com código do servidor"** com o `ADMIN_SETUP_CODE` da sua hospedagem.
