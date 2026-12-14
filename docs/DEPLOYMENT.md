# PSI — Guia de Implantação em Produção e Operações

Este documento fornece as instruções completas para instalação, configuração e manutenção do **PSI** em servidores dedicados/VPS ou em hospedagens compartilhadas compatíveis com processos persistentes Node.js.

---

## 1. Requisitos do Sistema

- **Runtime:** Node.js 22 LTS, usado pelo Next.js e pelo script de sincronização da identidade.
- **Banco de Dados:** MySQL 8.0+ ou MariaDB 10.5+ com suporte a transações ACID (`InnoDB`).
- **Armazenamento:** Disco local persistente com permissão de escrita fora do diretório público (`./storage/uploads` e `./storage/backups`).
- **Logo, favicon e mídias públicas:** Defina `PUBLIC_UPLOADS_DIR` para o mesmo diretório persistente em todos os deploys. Ao mudar esse caminho, copie os arquivos públicos existentes preservando as subpastas, inclusive `branding/`. As URLs `/uploads/...` são servidas pela aplicação a partir desse diretório.
- **Servidor Web / Proxy Reverso:** Nginx, Apache ou Caddy configurado com terminação SSL/TLS (HTTPS obrigatório para cookies seguros e WebRTC da teleconsulta).
- **Processos Persistentes:** PM2, systemd ou Application Manager do cPanel (Node.js Selector / Passenger).

---

## 2. Preparação do Ambiente e Variáveis

1. Clone o repositório ou transfira o pacote da aplicação para o diretório de destino no servidor:
   ```bash
   cd /var/www/agendapsi
   ```
2. Crie o arquivo `.env` a partir do modelo `.env.example`:
   ```bash
   cp .env.example .env
   ```
3. Configure as variáveis essenciais:
   - `DATABASE_URL`: String de conexão segura com o MySQL (ex: `mysql://usuario:senha_forte@localhost:3306/agendapsi`).
   - `JWT_SECRET`: Chave secreta de alta entropia com no mínimo 32 caracteres gerada aleatoriamente.
   - `TECHNICAL_STATUS_BEARER_TOKEN`: Token secreto utilizado pelo endpoint `/api/technical/status`.
   - `APP_URL`: URL oficial do consultório com `https://` (ex: `https://meuconsultorio.com.br`).
   - `NODE_ENV`: Defina como `production`.
   - `APP_TIMEZONE`: Fuso horário do consultório (ex: `America/Sao_Paulo`).

### Indexação no Google

Use o domínio público da instalação em `APP_URL` e preencha **Nome do Consultório / Site** e **Especialidade / Título Profissional** em **Site → Início / Hero**. A página inicial gera o título, a descrição e a URL canônica a partir desses dados. O arquivo `/sitemap.xml` lista a página inicial e pode ser enviado no Google Search Console da instalação.

---

## 3. Instalação e Migração do Banco de Dados

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Aplique as migrações estruturais do Prisma no banco de produção:
   ```bash
   npx prisma migrate deploy
   ```
   > **Atenção:** Em ambiente de produção, **nunca** utilize `prisma db push --force-reset`. Use sempre `prisma migrate deploy`.

3. O `npm run build` executa as migrações e roda `npm run db:sync-branding` antes de compilar. Em um banco de uma instalação anterior, esse comando aplica os padrões do Chamada Fisio uma vez e preserva a conta, os contatos e as personalizações existentes.
4. Em um banco novo, abra `/setup` e use o `ADMIN_SETUP_CODE` da instalação para criar a conta titular. O assistente grava junto os dados iniciais da Mariana, as mídias do projeto e a paleta verde-oliva. Mantenha o mesmo banco e a mesma `PSI_ENCRYPTION_KEY` nas próximas implantações.

---

## 4. Compilação e Execução

1. Compile a aplicação para produção:
   ```bash
   npm run build
   ```
2. Inicie o processo com PM2:
   ```bash
   pm2 start npm --name "psi-consultorio" -- start
   pm2 save
   pm2 startup
   ```

---

## 5. Configuração do Proxy Reverso (Nginx)

Exemplo de bloco Nginx com encaminhamento de cabeçalhos e suporte a WebSocket/WebRTC:

```nginx
server {
    server_name meuconsultorio.com.br;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        client_max_body_size 25M;
    }

    listen 443 ssl http2;
    ssl_certificate /etc/letsencrypt/live/meuconsultorio.com.br/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/meuconsultorio.com.br/privkey.pem;
}
```

---

## 6. Rotina de Backup e Restauração Segura

### 6.1 Geração de Backup
- O profissional pode acionar o backup manual pela interface em `/admin/arquivos` ou programar a execução via cron.
- Cada arquivo de backup inclui um *manifesto* estruturado com data, versão do esquema e hash SHA-256 do arquivo SQL gerado.

### 6.2 Restauração Assistida (*Runbook*)
Por motivos de integridade e segurança, a substituição integral de um banco de dados em produção não deve ser realizada de forma desprotegida por um clique no navegador. Siga o procedimento seguro:

1. Realize uma cópia de segurança do estado atual antes da restauração:
   ```bash
   mysqldump -u usuario -p agendapsi > backup_emergencial_$(date +%Y%m%d_%H%M%S).sql
   ```
2. Interrompa o serviço Node.js para evitar escritas concorrentes:
   ```bash
   pm2 stop psi-consultorio
   ```
3. Valide o checksum SHA-256 do arquivo de backup contra o valor registrado no manifesto JSON:
   ```bash
   sha256sum backup-agendapsi-2026-11-03.sql
   ```
4. Restaure a base de dados:
   ```bash
   mysql -u usuario -p agendapsi < backup-agendapsi-2026-11-03.sql
   ```
5. Restaure a pasta de arquivos privados correspondente em `./storage/uploads/`.
6. Reinicie a aplicação e verifique a integridade:
   ```bash
   pm2 start psi-consultorio
   ```
