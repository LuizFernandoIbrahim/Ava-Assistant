# LIA — Assistente Inteligente para Ambientes Virtuais de Aprendizagem

A LIA é um assistente de IA integrado ao Moodle por **LTI 1.3**. O estudante pergunta dentro da própria disciplina e recebe respostas baseadas nos **materiais enviados pelo docente** (RAG). O modelo de linguagem roda em **servidor da instituição**, sem enviar dados para a nuvem.

Trabalho de Conclusão de Curso em Engenharia de Software da Universidade de Vassouras (Univassouras), defendido em 26/11/2026.

- **Autores:** Luiz Fernando Ibrahim Rebello Cabral, Marcos Fabiano Toledo Lebre Nascimento e Marcos Paulo Chagas Severiano de Souza
- **Orientador:** Prof. Dr. Anrafel Fernandes Pereira

## O que a LIA faz

- **Consulta contextual (RAG):** responde com trechos dos materiais da disciplina; se não há material relacionado, avisa em vez de inventar.
- **Perfis por papel do Moodle:** o docente vê a gestão de materiais (`/conteudos`) e o estudante vê o chat (`/chat`). O papel vem do launch LTI.
- **Gestão de materiais (docente):** upload de PDF, Word, PowerPoint e imagens, renomear, remover, liberar download ao aluno, baixar em lote (ZIP) e painel de uso da turma (exportável em PDF).
- **Histórico de conversas:** salvo por disciplina e apagado automaticamente após 150 dias; exportação da conversa em PDF.
- **Acessibilidade:** tradução em Libras (VLibras), leitura em voz alta, ajuste do tamanho da fonte e ditado por voz (Whisper).

## Arquitetura

```
Moodle ──LTI 1.3──► lti-service (ltijs + MongoDB) ──cookie de sessão──► app Next.js
                                                                         │
                                          ┌──────────────────────────────┼───────────────┐
                                          ▼                              ▼               ▼
                              PostgreSQL + pgvector          Ollama (LLM + embeddings)   Whisper (voz)
                              (materiais, chunks,            qwen3:4b · nomic-embed-text faster-whisper
                               conversas, uso)
```

| Serviço | Papel |
|---|---|
| `app` | Next.js 16 (React, TypeScript): interface, API, RAG e sessão |
| `lti` | Serviço LTI 1.3 (ltijs): login OIDC, validação do `id_token`, leitura dos papéis |
| `postgres` | PostgreSQL 16 com pgvector: materiais, trechos (`vector(768)`), conversas, feedback, uso |
| `mongo` | MongoDB 7, usado **apenas** pelo estado interno do ltijs (chaves, nonces, sessões de login) |
| `whisper` | Transcrição de voz (faster-whisper, em CPU) |
| `caddy` | Proxy reverso com HTTPS automático |
| `migrate` / `cleanup` | Migrações do Prisma e limpeza diária de conversas expiradas |

O servidor de IA (Ollama) **não** vem neste repositório: ele precisa estar acessível a partir dos contêineres (variável `AI_BASE_URL`).

## Estrutura do repositório

```
ava-assistant-main/   aplicação Next.js (app, components, lib, prisma, scripts)
lti-service/          serviço LTI 1.3
deploy/               Caddyfile e inicialização do Postgres (extensão vector)
docs-projeto/         guias de implantação, execução local e atualizações
docker-compose.yml        produção
docker-compose.local.yml  desenvolvimento local (Postgres, MongoDB e Whisper)
.env.example              variáveis de ambiente (copie para .env)
```

## Como subir (produção)

Requisitos: Ubuntu com Docker e Docker Compose, domínio público apontando para o servidor, um servidor Ollama acessível e o *client ID* da ferramenta externa criado no Moodle.

```bash
cp .env.example .env
chmod 600 .env
# edite o .env: domínio, senhas, segredos e endereço do servidor de IA
docker compose config
docker compose up -d --build
```

Depois, cadastre a ferramenta no Moodle com os endpoints `/lti/login`, `/lti/launch` e `/lti/keys` do seu domínio e informe o *client ID* em `LTI_CLIENT_ID`. O passo a passo está em [`docs-projeto/DEPLOYMENT.md`](docs-projeto/DEPLOYMENT.md).

Para rodar localmente, veja [`docs-projeto/LEIA-ME-LOCAL.md`](docs-projeto/LEIA-ME-LOCAL.md).

## Variáveis de ambiente principais

| Variável | Para que serve |
|---|---|
| `DOMAIN` | Domínio público (o Caddy emite o certificado) |
| `POSTGRES_*`, `MONGO_ROOT_*` | Credenciais dos bancos |
| `SESSION_JWT_SECRET` | Assina o cookie de sessão; precisa ser o mesmo no app e no serviço LTI |
| `LTI_SIGNING_KEY` | Segredo interno do ltijs |
| `MOODLE_URL`, `LTI_CLIENT_ID` | Endereço do Moodle e *client ID* da ferramenta |
| `AI_BASE_URL`, `AI_CHAT_MODEL`, `AI_EMBED_MODEL` | Servidor Ollama e modelos (padrão: `qwen3:4b` e `nomic-embed-text`) |
| `STT_BASE_URL`, `STT_MODEL` | Transcrição de voz (deixe `STT_BASE_URL` vazio para desligar o microfone) |

## Segurança

- **Nunca** faça commit de `.env`, `.env.local` ou dumps de banco. O `.gitignore` já cobre os arquivos de ambiente.
- Gere segredos próprios (`openssl rand -hex 32`); os valores do `.env.example` são apenas exemplos.
- Em produção só o Caddy publica portas (80 e 443). Não exponha 5432 nem 27017.
- As credenciais `ava`/`ava` do `docker-compose.local.yml` servem apenas para desenvolvimento local.
- O acesso à aplicação exige o launch pelo Moodle; abrir o link direto não cria sessão.

## Licença

Ainda não definida. Defina a licença antes de tornar o repositório público.
