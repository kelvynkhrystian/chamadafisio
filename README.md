# Chamada Fisio

O Chamada Fisio é uma base para um aplicativo de gestão de consultórios de fisioterapia. O projeto parte do código do Chamada PSI no commit `361e7eb`, com banco, credenciais e armazenamento próprios.

Os recursos abaixo descrevem a base técnica herdada. Os fluxos clínicos, os textos específicos de psicologia e a identidade visual completa ainda precisam ser adaptados à fisioterapia.

## O que o sistema oferece

| Área | Recursos |
| --- | --- |
| Site público | Identidade visual, temas, logotipo, favicon, mídias e conteúdo configurável no painel. A página inicial gera metadados de SEO a partir do nome do consultório e da especialidade profissional. |
| Agendamento | Fluxo público de serviço, data e horário, identificação e pagamento. A agenda do profissional tem modos semana, dia e lista, calendário mensal, remarcação e regras de disponibilidade, intervalos e bloqueios. |
| Prontuário | Evoluções clínicas com histórico de revisões, disponíveis exclusivamente ao profissional titular. Inclui anamnese, formulários e compartilhamento de documentos com controle de acesso. |
| Financeiro | Faturas, recebimentos, gráficos, pacotes de sessões, confirmação manual e estornos. Os meios de pagamento dependem da configuração da instalação, com opções como Mercado Pago, InfinitePay, Pix direto e acerto presencial. |
| Teleconsulta | Sala própria com PeerJS ou integração com Google Meet e Jitsi. O acesso à consulta é disponibilizado pelo portal conforme o agendamento. |
| Lembretes e e-mails | Modelos editáveis com entrega no aplicativo e, conforme o evento, por e-mail. O titular pode selecionar um, vários ou todos os pacientes ativos elegíveis em **Envios em massa**, revisar a mensagem e consultar os resultados em **Registros**. O remetente usa o nome cadastrado do consultório. |
| Backup e monitoramento | Backups manuais e automáticos, restauração com modo de manutenção e endpoint técnico autenticado para consultar a saúde da instalação. |

Os pacientes podem marcar consultas, acompanhar pagamentos e pacotes, preencher formulários, acessar documentos compartilhados e entrar na teleconsulta. O cadastro público verifica o endereço de e-mail por código. O prontuário clínico é reservado ao titular.

Uma cobrança pelos meios de checkout online tem prazo de **30 minutos** no aplicativo. O acerto presencial fica disponível sem esse contador. Os prazos de cobrança e de reserva temporária são regras distintas descritas nas [regras de negócio](docs/BUSINESS_RULES.md).

## Executar localmente

Use **Node.js 22 LTS** com npm e um banco **MySQL ou MariaDB** disponível. Na pasta `chamadafisio`, instale as dependências e copie o modelo de ambiente.

```bash
npm ci
cp .env.example .env
```

No PowerShell, o comando equivalente para a última etapa é `Copy-Item .env.example .env`.

Crie um banco local exclusivo chamado `chamadafisio`, ajuste `DATABASE_URL` para esse banco e `APP_URL` para `http://127.0.0.1:3001` e defina valores próprios para `JWT_SECRET`, `PSI_ENCRYPTION_KEY` e `ADMIN_SETUP_CODE`. O arquivo [`.env.example`](.env.example) também documenta as opções de monitoramento e tarefas agendadas.

```bash
npm run prisma:generate
npx prisma migrate deploy
npm run dev -- --hostname 127.0.0.1 --port 3001
```

Abra [http://127.0.0.1:3001](http://127.0.0.1:3001). Se o Chamada PSI estiver aberto ao mesmo tempo, use `localhost` para o PSI e `127.0.0.1` para o Fisio para separar os cookies de desenvolvimento. Em uma instalação vazia, acesse `/setup` com o código definido em `ADMIN_SETUP_CODE` para criar a conta do titular. Para popular somente um banco local de desenvolvimento com dados de exemplo, use `npm run prisma:seed`.

| Caminho | Entrada |
| --- | --- |
| `/` | Site público do consultório |
| `/agendar` | Agendamento público |
| `/login` | Acesso do titular e dos pacientes |
| `/admin` | Painel do profissional titular |
| `/paciente` | Portal do paciente |
| `/admin/lembretes/envios` | Envio manual de e-mails pelo titular |

## Implantação

O servidor precisa de Node.js, acesso ao banco e armazenamento persistente para mídias públicas, arquivos privados e backups. Use HTTPS em produção e configure `APP_URL` com o domínio do consultório. Reserve um caminho persistente em `PUBLIC_UPLOADS_DIR` quando a publicação substituir o diretório da aplicação. Preserve a chave `PSI_ENCRYPTION_KEY` da instalação ao atualizar ou restaurar dados.

```bash
npm ci
npm run build
npm start
```

O build gera o cliente Prisma, **aplica as migrações no banco indicado por `DATABASE_URL`**, sincroniza os padrões da marca quando necessário e compila o Next.js. Confira a conexão antes de executar. Configure os provedores em **Admin → Integrações** e as rotinas agendadas conforme o [guia de implantação](docs/DEPLOYMENT.md).

Para publicar o site nos mecanismos de busca, preencha **Nome do Consultório / Site** e **Especialidade / Título Profissional** em **Admin → Site**. O sitemap da instalação lista a home quando o domínio e os dados de publicação estão configurados.

## Desenvolvimento

O projeto usa **Next.js App Router, React, TypeScript, Tailwind CSS, Prisma, MySQL/MariaDB e Zod**. Dados sensíveis são criptografados com AES-256-GCM. A aplicação separa as autorizações do titular e do paciente e registra operações administrativas em auditoria.

| Comando | Função |
| --- | --- |
| `npm run dev` | Executar com recarregamento em desenvolvimento. |
| `npm run prisma:migrate` | Criar e aplicar migrações no banco de desenvolvimento. |
| `npm test` | Rodar a suíte do Node.js. Use um banco local de testes para os casos de integração. |
| `npx tsc --noEmit` | Conferir a tipagem sem gerar arquivos. |
| `npm run docs:db:check` | Conferir a documentação do esquema Prisma. |
| `npm run theme:check` | Validar os tokens do sistema de temas. |
| `npm run db:encrypt` | Migrar dados legados para o formato criptografado. Consulte o guia do banco antes de usar. |
| `npm run peer:server` | Iniciar o servidor de sinalização da sala própria, caso a instalação use PeerJS. |

## Documentação

- Operação diária do consultório. [Manual do administrador](docs/MANUAL_DO_ADMINISTRADOR.md)
- Ambiente, publicação e tarefas agendadas. [Guia de implantação](docs/DEPLOYMENT.md)
- Integrações, componentes e fluxos da aplicação. [Arquitetura](docs/ARCHITECTURE.md) · [Rotas e APIs](docs/ROUTES.md) · [Guia de desenvolvimento](docs/GUIA_COMPLETO_DEV_E_IA.md)
- Regras de operação clínica e financeira. [Regras de negócio](docs/BUSINESS_RULES.md)
- Modelos, campos, migrações e dados legados. [Dicionário de dados](docs/DICIONARIO_DADOS.md) · [Guia do banco](docs/GUIA_BANCO.md) · [Referência do banco](docs/DATABASE.md)
- Proteção de dados, armazenamento e recuperação. [Segurança](docs/SECURITY.md) · [Backup e restauração](docs/BACKUP_SEGURANCA.md)
- Convenções para mudanças no projeto. [Instruções de engenharia](AGENTS.md)
