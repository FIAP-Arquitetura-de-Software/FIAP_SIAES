# SIAES - Sistema Integrado de Atendimento e Execução de Serviços

Sistema de gestão de uma oficina mecânica, desenvolvido para o Tech Challenge da pós-graduação SOAT (Software Architecture) da FIAP. Este README descreve a entrega da **Fase 2**.

| Entregável | Onde está |
| :--- | :--- |
| Desenho da arquitetura | [Componentes](#componentes), [infraestrutura](#infraestrutura-na-aws) e [fluxo de deploy](#fluxo-de-deploy) |
| Collection das APIs | [`docs/postman/`](docs/postman/), com as instruções em [Collection Postman](#collection-postman) |
| Swagger | `/docs` no endereço da API: http://localhost:8000/docs no Docker Compose ([como autenticar](#swagger-e-autenticação)) |
| Vídeo de demonstração | Ainda não publicado (issue [#221](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/issues/221)) |
| Manifestos Kubernetes | [`k8s/`](k8s/README.md) |
| Terraform | [`infra/`](infra/README.md) |
| Pipelines | [`.github/workflows/`](.github/workflows/): `ci.yml`, `terraform.yml` e `cd.yml` |

## Objetivo

Organizar o atendimento da oficina do primeiro contato com o cliente até a entrega do veículo. O sistema controla as ordens de serviço (OS), o orçamento, o estoque de peças e o acompanhamento pelo cliente, com regras de negócio explícitas, rastreabilidade de cada mudança de status e segurança no acesso às informações.

### Objetivos da Fase 2

A oficina vai abrir novas unidades e precisa de alta disponibilidade, deploy automatizado e escala nos horários de pico. Sobre o MVP da Fase 1, esta fase:

- **Refatora o código** para uma Clean Architecture leve, com DTOs, controllers e presenters, e verifica a regra de dependência no CI ([ADR 0002](docs/adr/0002-clean-architecture-leve.md) e [ADR 0003](docs/adr/0003-verificacao-da-arquitetura-com-import-linter.md)).
- **Amplia as APIs:**

  | O que o enunciado pede | Como foi atendido |
  | :--- | :--- |
  | Abertura da OS com cliente, veículo, serviços e peças | `POST /ordens-servico`, que devolve o `id` e o `numero` da OS ([ADR 0004](docs/adr/0004-abertura-da-os-com-itens.md)) |
  | Consulta do status da OS | `POST /acompanhamento` (cliente) e `GET /ordens-servico/{id}` (oficina), com a [correspondência dos status](#correspondência-dos-status) |
  | Notificação externa de aprovação ou recusa do orçamento | `POST /webhooks/orcamento`, com chave de API e reenvio sem efeito duplicado ([ADR 0007](docs/adr/0007-webhook-de-decisao-do-orcamento.md)) |
  | Listagem por prioridade, sem as encerradas | `GET /ordens-servico`, paginada ([ADR 0005](docs/adr/0005-listagem-priorizada-e-paginada.md)) |
  | Atualização de status por e-mail | E-mail ao cliente quando o orçamento fica pronto, a execução começa, a manutenção termina ou a OS é cancelada ([ADR 0008](docs/adr/0008-notificacao-de-status-por-email.md)) |

- **Executa no Kubernetes** com escala automática de 2 a 6 réplicas ([ADR 0012](docs/adr/0012-kubernetes-kustomize-e-hpa.md)).
- **Provisiona a infraestrutura na AWS** com o Terraform ([ADR 0009](docs/adr/0009-infraestrutura-aws-learner-lab.md) e [ADR 0010](docs/adr/0010-terraform-state-e-execucao.md)).
- **Automatiza a entrega** com o GitHub Actions ([ADR 0011](docs/adr/0011-entrega-continua-por-label.md)).

## Solução

A aplicação é uma API REST com três entradas:

| Frente | Quem usa | Acesso | O que oferece |
| :--- | :--- | :--- | :--- |
| **Frente da Loja** | Atendente, Mecânico e Gerente | Autenticado por JWT, com permissões por perfil (RBAC) | Cadastro de clientes, veículos, serviços, peças e usuários; abertura e acompanhamento das OS; diagnóstico, orçamento, execução e entrega; registro no balcão da aprovação ou rejeição dada pelo cliente; relatórios de tempo médio |
| **Frente do Cliente** | Cliente da oficina | Público, identificado pelo número da OS junto com o CPF/CNPJ, com limite de requisições | Consulta do status da OS com a estimativa de entrega; aprovação ou rejeição do orçamento |
| **Webhook** | Sistema externo | Chave de API no cabeçalho `X-API-Key` | Aprovação ou recusa do orçamento |

O centro do sistema é a **máquina de estados da OS**. Cada transição é feita por um método do agregado `OrdemServico`, que bloqueia as transições inválidas e grava um registro no histórico de status:

```mermaid
stateDiagram-v2
    [*] --> RECEBIDA: Atendente abre a OS
    RECEBIDA --> EM_DIAGNOSTICO: Mecânico assume
    EM_DIAGNOSTICO --> AGUARDANDO_APROVACAO: Orçamento finalizado
    AGUARDANDO_APROVACAO --> AGUARDANDO_EXECUCAO: Cliente aprova, peças reservadas
    AGUARDANDO_APROVACAO --> AGUARDANDO_PECA: Cliente aprova, há peças pendentes
    AGUARDANDO_APROVACAO --> CANCELADA: Cliente rejeita
    AGUARDANDO_PECA --> AGUARDANDO_EXECUCAO: Estoque reposto
    AGUARDANDO_EXECUCAO --> EM_EXECUCAO: Mecânico inicia
    EM_EXECUCAO --> FINALIZADA: Mecânico conclui
    FINALIZADA --> ENTREGUE: Atendente entrega
    ENTREGUE --> [*]
    CANCELADA --> [*]
```

O Gerente também pode cancelar a OS de `RECEBIDA` até `EM_EXECUCAO`, informando o motivo.

### Correspondência dos status

O enunciado cita 6 status, e o sistema tem 9, para não perder a informação de peça pendente, de espera pela execução e de cancelamento ([ADR 0006](docs/adr/0006-status-na-consulta.md)):

| Status do enunciado | Status do sistema |
| :--- | :--- |
| Recebida | `RECEBIDA` |
| Diagnóstico | `EM_DIAGNOSTICO` |
| Aguardando Aprovação | `AGUARDANDO_APROVACAO` |
| Execução | `AGUARDANDO_PECA`, `AGUARDANDO_EXECUCAO`, `EM_EXECUCAO` |
| Finalizada | `FINALIZADA` |
| Entregue | `ENTREGUE` |
| (não citado) | `CANCELADA` |

### Orçamento, estoque e métricas

Junto com a OS, o sistema cuida de:

- **Orçamento:** soma dos serviços e das peças com os preços congelados no momento do orçamento, para que uma mudança no catálogo não altere uma OS já orçada.
- **Estoque:** reserva das peças na conclusão do orçamento; registro das peças pendentes quando falta saldo; prioridade para a OS mais antiga quando o estoque é reposto; baixa no início da execução e estorno na rejeição ou no cancelamento. O saldo disponível nunca fica negativo.
- **Métricas:** horários de abertura, início da execução e finalização, usados na estimativa de entrega e no relatório de tempo médio de execução.

Os requisitos completos estão em [`docs/requisitos-funcionais.md`](docs/requisitos-funcionais.md) (RF-01 a RF-29) e [`docs/requisitos-nao-funcionais.md`](docs/requisitos-nao-funcionais.md) (RNF-01 a RNF-19).

## Arquitetura

O sistema é um **monólito em camadas** (RNF-01) modelado com **Domain-Driven Design** e organizado em uma **Clean Architecture leve**. O domínio fica isolado em Python puro, sem framework web, ORM nem biblioteca de JWT (RNF-02). As quatro camadas (`domain`, `application`, `infrastructure` e `presentation`) estão descritas em [Estrutura de diretórios](#estrutura-de-diretórios).

- **Regra de dependência:** as dependências apontam sempre para dentro, em direção ao domínio. O domínio não conhece as outras camadas, e os casos de uso dependem de interfaces (portas), não das implementações.
- **Portas e adaptadores:** cada dependência externa (banco, token, hash de senha, e-mail) é uma interface no domínio ou na aplicação, com a implementação em `infrastructure/`. Só o `presentation/container.py` conhece as implementações e as monta.
- **DTOs, controllers e presenters:** os casos de uso recebem e devolvem DTOs, nunca entidades. O controller converte a requisição, e o presenter converte o DTO na resposta HTTP.
- **Agregados:** `OrdemServico`, com os itens, o orçamento e o histórico de status, e `EstoquePeca`, com as quantidades física e reservada de cada peça.
- **Eventos de domínio:** quando a regra de um agregado precisa alterar o outro (por exemplo, a baixa do estoque ao iniciar a execução), o agregado emite um evento, e o Event Dispatcher síncrono chama o handler dentro da mesma transação.
- **Transações:** cada operação crítica roda em uma única unidade de trabalho, com rollback completo em caso de falha (RNF-08).

### Componentes

```mermaid
flowchart LR
    Oficina[Interface web da oficina]
    Cliente[Página do cliente]
    Integrador[Sistema externo]
    subgraph API[API SIAES - FastAPI]
        Entrada[Routers, controllers e presenters]
        UseCases[Casos de uso e DTOs]
        Dominio[Domínio: OrdemServico, EstoquePeca e eventos]
        Repos[Repositórios PostgreSQL]
        Notificador[Notificador SMTP]
    end
    DB[(PostgreSQL 16)]
    Mailpit[(Mailpit)]
    Oficina -->|JWT| Entrada
    Cliente -->|número da OS e CPF/CNPJ| Entrada
    Integrador -->|X-API-Key| Entrada
    Entrada --> UseCases
    UseCases --> Dominio
    UseCases -->|portas| Repos
    Repos --> DB
    Entrada -->|depois do commit| Notificador
    Notificador -->|SMTP| Mailpit
```

O e-mail sai depois da confirmação da transação, e uma falha no envio não desfaz a mudança de status. O Mailpit recebe as mensagens sem entregá-las a ninguém.

### Infraestrutura na AWS

```mermaid
flowchart TB
    Usuario[Usuários e Postman]
    subgraph AWS[AWS us-east-1]
        subgraph VPC[VPC em 2 zonas de disponibilidade]
            subgraph Publicas[Subnets públicas]
                LB[Load Balancer]
                subgraph EKS[Cluster EKS com 2 nós t3.medium]
                    API[Pods da API: 2 a 6]
                    HPA[HPA: CPU 60%, memória 80%]
                    Job[Job de migration]
                    MP[Mailpit]
                end
            end
            subgraph Privadas[Subnets privadas]
                RDS[(RDS PostgreSQL 16)]
            end
        end
        ECR[(ECR: imagens)]
        S3[(S3: state do Terraform)]
    end
    Usuario -->|HTTP| LB --> API
    HPA -.->|escala| API
    API --> RDS
    Job --> RDS
    API -->|SMTP| MP
    ECR -->|imagem| EKS
```

O desenho completo, com o CI/CD, está em imagem: [`docs/fase2/arquitetura.png`](docs/fase2/arquitetura.png).

O RDS só aceita conexões do cluster e não tem acesso público. Os recursos, as variáveis e o custo por hora estão em [`infra/README.md`](infra/README.md).

### Fluxo de deploy

```mermaid
flowchart TB
    PR[Pull Request] --> CI[ci.yml: lint, regra de dependência, testes, segurança, manifestos e imagem Docker]
    PR -->|altera infra/| Plano[terraform.yml: fmt, validate e plan]
    CI --> Merge[Revisão e merge na main]
    Plano --> Merge
    Merge -->|sem a label deploy| Fim[Nenhum deploy]
    Merge -->|com a label deploy| Imagem
    Manual[Disparo manual do CD na main] --> Imagem
    subgraph CD[cd.yml]
        Imagem[Imagem no ECR, com o SHA como tag] --> Secret[Secret a partir dos GitHub Secrets]
        Secret --> Migration[Job de migration do banco]
        Migration --> Apply[kubectl apply do overlay aws]
        Apply --> Rollout[Rollout da API]
        Rollout --> Saude[GET /health pelo Load Balancer]
    end
    Disparo[Disparo manual do Terraform na main] --> TF[terraform.yml: apply ou destroy]
    TF --> Infra[VPC, EKS, RDS e ECR]
```

O CD, o `plan`, o `apply` e o `destroy` só executam com a variável `DEPLOY_HABILITADO=true` no environment `aws`, porque o ambiente fica ligado apenas durante as sessões do Learner Lab.

A arquitetura está documentada nos quatro níveis do [modelo C4](docs/ddd/c4-model.md) (contexto, contêineres, componentes e diagrama de classes). As regras de onde colocar cada parte do código estão no [guia de desenvolvimento](docs/guia-de-desenvolvimento.md).

## Estrutura de diretórios

```text
.
├── src/
│   ├── domain/               Regras de negócio puras (Python puro)
│   │   ├── entities/             Entidades e raízes de agregado
│   │   ├── value_objects/        Objetos de valor imutáveis e enumerações
│   │   ├── events/               Eventos de domínio, um arquivo por evento
│   │   ├── repositories/         Portas (interfaces ABC) de persistência
│   │   └── exceptions.py         Exceções de regra de negócio
│   ├── application/          Orquestração dos casos de uso
│   │   ├── dtos/                 DTOs de entrada e saída dos casos de uso
│   │   ├── use_cases/            Um arquivo por caso de uso
│   │   ├── ports/                Interfaces de serviços técnicos (token, hash de senha, e-mail, unidade de trabalho)
│   │   ├── events/               Event Dispatcher síncrono em memória
│   │   └── handlers/             Handlers que reagem aos eventos de domínio
│   ├── infrastructure/       Detalhes técnicos (banco, bibliotecas externas)
│   │   ├── config.py             Leitura e validação das variáveis de ambiente
│   │   ├── database/             Engine, sessão, unidade de trabalho e modelos do SQLAlchemy
│   │   ├── notificacoes/         Envio do e-mail de mudança de status (SMTP)
│   │   ├── repositories/         Implementações das portas de repositório (PostgreSQL)
│   │   └── security/             Implementações de JWT e hash de senha
│   └── presentation/         Entrada HTTP
│       ├── main.py               Criação do app FastAPI e registro dos routers
│       ├── container.py          Montagem das dependências (único ponto que importa infrastructure)
│       ├── controllers/          Conversão da requisição em DTO de entrada
│       ├── presenters/           Conversão do DTO de saída na resposta HTTP
│       ├── routers/              Rotas FastAPI, um arquivo por recurso
│       ├── schemas/              DTOs de entrada e saída da API, um arquivo por recurso
│       ├── middlewares/          Validação do token, rate limiting, tratamento de erros e entrega da interface web
│       └── web/                  Páginas da interface web (HTML, CSS e JavaScript)
├── migrations/               Migrations do Alembic
├── tests/
│   ├── unit/                 Testes sem banco e sem HTTP
│   ├── integration/          Testes dos fluxos de ponta a ponta, com PostgreSQL
│   └── desempenho/           Cenário do Locust (RNF-10)
├── k8s/
│   ├── base/                 Manifestos comuns aos ambientes
│   └── overlays/             Ajustes do cluster local e da AWS
├── infra/                    Terraform da AWS (VPC, EKS, RDS e ECR)
│   └── bootstrap/            Bucket S3 do state
├── docs/
│   ├── adr/                  Decisões de arquitetura
│   ├── ddd/                  Event Storming, Linguagem Ubíqua e modelo C4
│   ├── evidencias/           Cobertura de testes, teste de desempenho e escala do HPA
│   ├── fase1/ e fase2/       Planejamento de cada fase
│   ├── postman/              Collection da Fase 2 e ambientes local e AWS
│   └── security/             Análise de vulnerabilidades e revisão de segredos
├── .github/workflows/        Pipelines de CI, de Terraform e de CD
├── .env.example              Variáveis de ambiente, sem valores reais
├── Dockerfile                Imagem multi-stage da aplicação
├── docker-compose.yml        Serviços app, migration, db e mailpit
├── docker-compose.testes.yml Publicação do banco em 127.0.0.1 para os testes de integração
├── alembic.ini               Configuração do Alembic
├── pyproject.toml            Dependências (uv) e configuração do pytest e do Ruff
└── uv.lock                   Versões travadas das dependências
```

O motivo de cada pasta e a regra de dependência entre as camadas estão no [guia de desenvolvimento](docs/guia-de-desenvolvimento.md) e em [`docs/estrutura-de-pastas.md`](docs/estrutura-de-pastas.md).

## Tecnologias

| Área | Tecnologia |
| :--- | :--- |
| Linguagem | Python 3.12 |
| API | FastAPI e Uvicorn, com documentação OpenAPI (Swagger) em `/docs` |
| Banco de dados | PostgreSQL 16 |
| Acesso ao banco | SQLAlchemy 2.0 no modo assíncrono, com o driver asyncpg |
| Migrations | Alembic, aplicado antes da subida da API pelo serviço `migration` do Compose ou pelo Job `migration` do Kubernetes |
| Configuração | pydantic-settings, com as variáveis lidas do ambiente (`.env`) |
| Autenticação | JWT com PyJWT e senhas com hash bcrypt |
| Rate limiting | SlowAPI, nas rotas públicas |
| Dependências | uv, com `pyproject.toml` e lockfile `uv.lock` |
| Testes | pytest, pytest-asyncio, pytest-cov e httpx |
| Lint e regra de dependência | Ruff e import-linter |
| Análise de vulnerabilidades | pip-audit (dependências), Bandit (código) e Trivy (imagem Docker) |
| Teste de desempenho | Locust |
| E-mail | `smtplib`, com o Mailpit como servidor SMTP de demonstração |
| Execução | Docker (imagem multi-stage), Docker Compose e Kubernetes com Kustomize |
| Infraestrutura | Terraform, com EKS, RDS e ECR na AWS |
| CI/CD | GitHub Actions |

## Banco de dados

O banco escolhido é o **PostgreSQL 16** (RNF-09), pelos seguintes motivos:

1. **Estrutura relacional forte.** Os dados formam vínculos rígidos: um cliente tem veículos, cada OS pertence a um cliente e a um veículo, e cada OS tem itens de serviço e de peça. O modelo relacional representa essas relações de forma natural.
2. **Integridade referencial.** Chaves estrangeiras e restrições de unicidade (como o documento do cliente e o e-mail do usuário) impedem que uma exclusão ou um dado duplicado corrompa o histórico de atendimentos e o estoque. A exclusão de clientes, veículos, serviços e peças é lógica, para preservar as OS antigas.
3. **Consistência atômica.** A reserva, a baixa e o estorno de peças alteram ao mesmo tempo a OS e o estoque. As transações ACID garantem que essas alterações aconteçam juntas ou não aconteçam (RNF-08), e o controle de concorrência impede que duas OS reservem o mesmo saldo.

O schema é versionado com o Alembic, em `migrations/`, e aplicado automaticamente, antes da subida da API, pelo serviço `migration` do Compose ou pelo Job `migration` do Kubernetes.

## Pré-requisitos

| Para | Ferramenta |
| :--- | :--- |
| Executar a aplicação | [Docker](https://docs.docker.com/get-docker/) com o Docker Compose v2 (`docker compose`) |
| Executar no Kubernetes local | Docker Desktop com o Kubernetes no modo Kubeadm e o `kubectl` |
| Criar o ambiente na AWS | Uma sessão do AWS Academy Learner Lab; pela linha de comando, também o Terraform 1.10 ou mais novo e a AWS CLI v2 |
| Rodar os testes e desenvolver | Docker e o [uv](https://docs.astral.sh/uv/) **0.8.22**, a versão exigida pelo `pyproject.toml`. O uv instala o Python 3.12 sozinho, se ele não estiver na máquina |

Com outra versão do uv instalada, troque para a 0.8.22 com `uv self update 0.8.22` ou use `uvx uv@0.8.22` no lugar de `uv` nos comandos abaixo.

As portas `8000` (API), `8025` e `1025` (Mailpit) e, para os testes de integração, `5432` (PostgreSQL) precisam estar livres.

## Execução local com Docker Compose

**1. Crie o `.env` a partir do exemplo:**

```bash
cp .env.example .env
```

**2. Preencha as variáveis obrigatórias** no `.env`. A aplicação não inicia se alguma delas estiver vazia (RNF-06):

| Variável | O que informar |
| :--- | :--- |
| `POSTGRES_USER` e `POSTGRES_PASSWORD` | Usuário e senha do banco, criados pelo container `db` na primeira subida |
| `JWT_SECRET_KEY` | Chave de assinatura dos tokens; use um texto aleatório e longo |
| `ADMIN_PASSWORD` | Senha do Gerente padrão, `admin@oficina.com` |
| `WEBHOOK_API_KEY` | Chave que o sistema externo envia no cabeçalho `X-API-Key` do webhook de decisão do orçamento (`POST /webhooks/orcamento`); use um texto aleatório com no mínimo 32 caracteres |
| `SMTP_HOST`, `SMTP_PORTA`, `EMAIL_REMETENTE` e `URL_PUBLICA` | Servidor SMTP, remetente e endereço público da página de acompanhamento, usados no e-mail de mudança de status (RF-29). O `.env.example` já traz os valores do Mailpit; `SMTP_USUARIO` e `SMTP_SENHA` são opcionais |
| `SEED_DEMO`, `DEMO_ATENDENTE_PASSWORD` e `DEMO_MECANICO_PASSWORD` | Opcionais: com `SEED_DEMO=true`, as duas senhas passam a ser obrigatórias (veja [Usuários de demonstração](#usuários-de-demonstração)) |

Para gerar uma chave aleatória para o `JWT_SECRET_KEY` ou o `WEBHOOK_API_KEY`, use um dos comandos:

```bash
openssl rand -base64 48
```

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

As demais variáveis já vêm com valores que funcionam no Docker Compose.

**3. Suba a aplicação e o banco:**

```bash
docker compose up --build
```

Na subida, o container `migration` aplica as migrations do banco e termina; em seguida, o container `app` sobe e cria o Gerente padrão (e os usuários e os dados de demonstração, com `SEED_DEMO=true`). A aplicação está pronta quando os dois serviços aparecem como `healthy` em `docker compose ps` e o `http://localhost:8000/health` responde `{"status": "online", "banco": "disponivel", ...}`. O container `mailpit` recebe os e-mails enviados ao cliente, sem entregá-los a ninguém, e mostra as mensagens em **http://localhost:8025**.

**Para parar:**

```bash
# Mantém os dados do banco para a próxima subida
docker compose down

# Apaga também os dados do banco
docker compose down -v
```

## Execução no Kubernetes local

Com o Kubernetes do Docker Desktop ligado e o `.env` preenchido como na seção anterior, na raiz do projeto. Os comandos funcionam no Git Bash, no WSL, no Linux e no macOS:

```bash
kubectl config use-context docker-desktop
docker build -t siaes:local .

# Secret criado a partir do .env, só com as chaves que a aplicação usa
grep -E '^(POSTGRES_USER|POSTGRES_PASSWORD|JWT_SECRET_KEY|ADMIN_PASSWORD|WEBHOOK_API_KEY|SMTP_USUARIO|SMTP_SENHA|DEMO_ATENDENTE_PASSWORD|DEMO_MECANICO_PASSWORD)=' .env > segredos.env
kubectl create namespace siaes --dry-run=client -o yaml | kubectl apply -f -
kubectl -n siaes create secret generic siaes-segredos --from-env-file=segredos.env
rm segredos.env

kubectl apply -k k8s/overlays/local
kubectl -n siaes wait --for=condition=complete job/migration --timeout=300s
kubectl -n siaes rollout status deployment/api --timeout=300s
```

A API responde em **http://localhost:8080**. O overlay local sobe também o PostgreSQL, o Mailpit e o metrics-server, que o HPA usa. Para remover tudo, inclusive os dados do banco, use `kubectl delete -k k8s/overlays/local`.

O teste de escala com o Locust, a atualização depois de mudar o código e o acesso ao Mailpit estão em [`k8s/README.md`](k8s/README.md).

## Deploy na AWS com Terraform e GitHub Actions

O ambiente roda no AWS Academy Learner Lab e custa cerca de US$ 5,50 por dia ligado, por isso é criado para cada demonstração e destruído em seguida.

**1. Crie o bucket do state**, uma única vez por conta do lab, como descrito em [`infra/bootstrap/README.md`](infra/bootstrap/README.md).

**2. Configure o environment `aws`** do repositório no GitHub:

| Tipo | Nome | Valor |
| :--- | :--- | :--- |
| Secrets | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` e `AWS_SESSION_TOKEN` | Credenciais do lab, que mudam a cada sessão |
| Secrets | `POSTGRES_PASSWORD`, `JWT_SECRET_KEY`, `ADMIN_PASSWORD` e `WEBHOOK_API_KEY` | Os mesmos do `.env`, com valores próprios do ambiente |
| Variáveis | `TF_STATE_BUCKET` | Nome do bucket do passo 1 |
| Variáveis | `DEPLOY_HABILITADO` | `true` |
| Variáveis | `URL_PUBLICA` | Endereço do Load Balancer, que só existe depois do primeiro deploy |

**3. Crie a infraestrutura** em **Actions → Terraform → Run workflow**, com a ação `apply`. Leva de 15 a 20 minutos.

**4. Implante a aplicação:** mescle na `main` um PR com a label `deploy`, ou use **Actions → CD → Run workflow**.

**5. Descubra o endereço da API**, com as credenciais do lab exportadas no terminal:

```bash
aws eks update-kubeconfig --region us-east-1 --name siaes-eks
kubectl -n siaes get service api
```

O endereço está na coluna `EXTERNAL-IP`. Grave-o com `http://` na variável `URL_PUBLICA` e rode o CD de novo, para o link do e-mail ao cliente ficar correto.

**6. Destrua o ambiente ao terminar**, em **Actions → Terraform → Run workflow**, com a ação `destroy`.

Para usar o Terraform pela linha de comando, siga o [`infra/README.md`](infra/README.md), que traz também os recursos, as variáveis e o roteiro de `destroy`.

## Interface web

Com a aplicação no ar, a interface fica no próprio endereço da API. Os endereços abaixo são os do Docker Compose:

| Endereço | Quem usa | O que oferece |
| :--- | :--- | :--- |
| **http://localhost:8000/oficina/** | Atendente, Mecânico e Gerente, com o mesmo login da API | Quadro das OS por status, abertura da OS com cadastro do cliente e do veículo, diagnóstico e orçamento, aprovação ou rejeição registrada no balcão, execução, entrega, cancelamento, clientes e veículos, serviços, peças e estoque, usuários e relatório de tempos médios. O menu e os botões mudam conforme o perfil |
| **http://localhost:8000/cliente/** | Cliente da oficina, sem login | Consulta da OS pelo número e pelo CPF/CNPJ do titular, com a aprovação ou a rejeição do orçamento |

O detalhe de cada OS traz o link de acompanhamento do cliente (`/cliente/#numero=...`), que já preenche o número da OS. As páginas são HTML, CSS e JavaScript sem etapa de build, em `src/presentation/web/`.

## Swagger e autenticação

A documentação interativa da API (OpenAPI/Swagger) fica em `/docs`: **http://localhost:8000/docs** no Docker Compose e **http://localhost:8080/docs** no Kubernetes local.

As rotas da Frente da Loja exigem um token JWT. Para usá-las pelo Swagger:

1. Em **Autenticação**, abra `POST /auth/login`, clique em **Try it out** e envie o e-mail e a senha, por exemplo:
   ```json
   {"email": "admin@oficina.com", "senha": "<valor do ADMIN_PASSWORD>"}
   ```
2. Copie o valor de `access_token` da resposta.
3. Clique no botão **Authorize**, no topo da página, cole o token (sem o prefixo `Bearer`) e confirme.
4. As próximas chamadas do Swagger levam o token. Ele vale por 24 horas (`JWT_EXPIRATION_HOURS`).

Sem token, as rotas protegidas respondem `401`; com um perfil sem permissão para a rota, `403`.

## Collection Postman

A pasta [`docs/postman/`](docs/postman/) traz as chamadas da demonstração da Fase 2: login, abertura da OS com itens, listagem por prioridade, conclusão do orçamento, aprovação pelo webhook e consulta pública.

1. No Postman, importe a [collection](docs/postman/siaes-fase-2.postman_collection.json) e o ambiente [local](docs/postman/local.postman_environment.json) ou [AWS](docs/postman/aws.postman_environment.json), e selecione o ambiente.
2. Preencha no ambiente a `senha_gerente` (valor de `ADMIN_PASSWORD`) e a `webhook_api_key` (valor de `WEBHOOK_API_KEY`). A `url` local é a do Docker Compose; no Kubernetes local, use `http://localhost:8080`, e na AWS, o endereço do LoadBalancer. O `token` é preenchido pelo login.
3. Execute as pastas na ordem, uma requisição por vez ou com **Run collection**. O banco pode estar vazio, porque a pasta "Preparação do catálogo" cadastra o serviço, a peça e o mecânico, e a execução pode ser repetida.

Não versione um ambiente exportado depois de preenchido: ele leva a senha, a chave e o token (RNF-06).

## Usuários de demonstração

A carga inicial (RF-03) sempre cria o Gerente padrão. Com `SEED_DEMO=true` no `.env`, cria também um Atendente e um Mecânico, para testar as permissões de cada perfil:

| E-mail | Perfil | Senha | Criado quando |
| :--- | :--- | :--- | :--- |
| `admin@oficina.com` | Gerente | Valor de `ADMIN_PASSWORD` | Sempre |
| `atendente@oficina.com` | Atendente | Valor de `DEMO_ATENDENTE_PASSWORD` | `SEED_DEMO=true` |
| `mecanico@oficina.com` | Mecânico | Valor de `DEMO_MECANICO_PASSWORD` | `SEED_DEMO=true` |

As senhas não têm valor fixo no repositório: cada uma vem do `.env` (RNF-06). Um usuário que já existe não é recriado nem tem a senha trocada quando o container reinicia; para mudar a senha depois da primeira subida, use as rotas de gestão de usuários com o Gerente ou recomece o banco com `docker compose down -v`.

Com `SEED_DEMO=true`, a carga inicial também preenche o banco para a demonstração:

**Serviços**

| Código | Nome | Valor base | Tempo estimado |
| :--- | :--- | ---: | ---: |
| `SRV-OLEO` | Troca de óleo e filtro | R$ 120,00 | 40 min |
| `SRV-FREIO` | Revisão dos freios | R$ 180,00 | 90 min |
| `SRV-ALINHA` | Alinhamento e balanceamento | R$ 150,00 | 60 min |
| `SRV-ELETRICA` | Diagnóstico elétrico | R$ 200,00 | 120 min |
| `SRV-SUSPENSAO` | Troca de amortecedores | R$ 350,00 | 180 min |

**Peças e estoque**, com as quantidades depois das reservas das OS:

| Código | Nome | Preço unitário | Prazo de reposição | Física | Reservada | Saldo disponível |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| `FLT-OLEO-01` | Filtro de óleo | R$ 45,00 | 2 dias | 15 | 1 | 14 |
| `PST-FREIO-02` | Pastilha de freio dianteira | R$ 160,00 | 3 dias | 6 | 2 | 4 |
| `AMT-DIANT-03` | Amortecedor dianteiro | R$ 420,00 | 7 dias | 0 | 0 | 0 |

**Clientes e veículos**

| Cliente | CPF/CNPJ | E-mail | Telefone | Veículo |
| :--- | :--- | :--- | :--- | :--- |
| Ana Souza | 529.982.247-25 | `ana.souza@exemplo.com` | 11912345678 | `ABC1D23`, Volkswagen Gol 2018 |
| Bruno Lima | 111.444.777-35 | `bruno.lima@exemplo.com` | 11923456789 | `BRA2E19`, Fiat Argo 2021 |
| Carla Mendes | 390.533.447-05 | `carla@exemplo.com` | 21934567890 | `CDE3F45`, Chevrolet Onix 2020 |
| Daniel Rocha | 987.654.321-00 | `daniel@exemplo.com` | 31945678901 | `DEF4567`, Toyota Corolla 2016 |
| Transportes Rápidos Ltda | 11.222.333/0001-81 | `frota@exemplo.com` | 1134567890 | `FRT5G67`, Mercedes-Benz Sprinter 2022 |

**Ordens de serviço**, da mais antiga para a mais nova. A abertura é contada a partir da subida da aplicação; o Atendente e o Mecânico de demonstração aparecem no histórico.

| Abertura | Status | Cliente e veículo | Serviços | Peças | Total |
| :--- | :--- | :--- | :--- | :--- | ---: |
| 40 dias antes | `ENTREGUE` | Daniel Rocha, `DEF4567` | Alinhamento e balanceamento | — | R$ 150,00 |
| 20 dias antes | `ENTREGUE`, depois de 67 h em `AGUARDANDO_PECA` | Transportes Rápidos, `FRT5G67` | Troca de amortecedores, alinhamento e balanceamento | 2 amortecedores (baixados) | R$ 1.340,00 |
| 6 dias antes | `FINALIZADA` | Ana Souza, `ABC1D23` | Troca de óleo e filtro | 1 filtro de óleo (baixado) | R$ 165,00 |
| 4 dias antes | `CANCELADA` (orçamento rejeitado pelo cliente) | Carla Mendes, `CDE3F45` | Diagnóstico elétrico | — | R$ 200,00 |
| 3 dias antes | `EM_EXECUCAO` | Bruno Lima, `BRA2E19` | Revisão dos freios | 1 pastilha (baixada) | R$ 340,00 |
| 2 dias antes | `AGUARDANDO_PECA` | Daniel Rocha, `DEF4567` | Troca de amortecedores | 2 amortecedores (pendentes) | R$ 1.190,00 |
| 40 horas antes | `AGUARDANDO_EXECUCAO` | Transportes Rápidos, `FRT5G67` | Revisão dos freios, troca de óleo e filtro | 1 pastilha e 1 filtro de óleo (reservados) | R$ 505,00 |
| 26 horas antes | `AGUARDANDO_APROVACAO` | Ana Souza, `ABC1D23` | Revisão dos freios | 1 pastilha (reservada) | R$ 340,00 |
| 5 horas antes | `EM_DIAGNOSTICO` | Carla Mendes, `CDE3F45` | Troca de óleo e filtro | 1 filtro de óleo (sem reserva até o orçamento) | — |
| 1 hora antes | `RECEBIDA` | Bruno Lima, `BRA2E19` | — | — | — |

As duas OS entregues são finalizadas com 22 dias de diferença, e uma delas esperou peça, para o relatório de tempos médios ter o que mostrar. As reservas das peças seguem o estoque. Serviço e peça já cadastrados com o mesmo código são mantidos, e as OS só são criadas se o banco não tiver nenhuma; para recriá-las, recomece o banco com `docker compose down -v`.

## Testes

Os testes ficam em `tests/unit/` (domínio e casos de uso, sem banco) e `tests/integration/` (rotas HTTP e repositórios, com PostgreSQL). Antes da primeira execução, instale as dependências:

```bash
uv sync
```

**Testes unitários**, sem banco:

```bash
uv run pytest tests/unit
```

**Testes de integração**, com o `.env` preenchido como na seção [Execução local com Docker Compose](#execução-local-com-docker-compose). Eles usam um banco separado, `<POSTGRES_DB>_test`, recriado a cada execução, sem tocar nos dados da aplicação:

```bash
docker compose -f docker-compose.yml -f docker-compose.testes.yml up -d db
uv run pytest tests/integration
```

Sem o banco no ar, os testes de integração são pulados, e `uv run pytest` roda só os unitários.

**Todos os testes, com a cobertura** do domínio e da aplicação (RNF-14, mínimo de 80%):

```bash
uv run pytest --cov --cov-report=term-missing --cov-fail-under=80
```

A medição salva (100% em `domain/` e em `application/`) está em [`docs/evidencias/cobertura.md`](docs/evidencias/cobertura.md).

**Lint e formatação:**

```bash
uv run ruff check src tests migrations
uv run ruff format --check src tests migrations
```

O CI (`.github/workflows/ci.yml`) roda tudo isso em cada Pull Request, com um PostgreSQL 16, e também a regra de dependência entre as camadas (import-linter), o Bandit e o pip-audit (RNF-07), a renderização dos manifestos Kubernetes e a construção da imagem Docker.

## Desempenho

O tempo de resposta (RNF-10, p95 abaixo de 500 ms) é medido com o Locust, contra a aplicação no ar. Com o `.env` preenchido, `docker compose up --build -d app` e `uv sync` feitos:

```bash
set -a; . ./.env; set +a
uv run locust -f tests/desempenho/locustfile.py --headless --host http://localhost:8000 --users 10 --spawn-rate 5 --run-time 60s
```

O comando sai com código 1 se o p95 passar de 500 ms ou houver erro. O cenário, o resultado (p95 de 62 ms) e o relatório do Locust estão em [`docs/evidencias/desempenho.md`](docs/evidencias/desempenho.md).

## Limitações

- **Limite de requisições por pod.** As rotas públicas aceitam 10 requisições por minuto por IP, mas cada pod tem o próprio contador em memória. Com o HPA entre 2 e 6 réplicas, o limite efetivo fica entre 20 e 60 por minuto. Um contador compartilhado exigiria um Redis ([ADR 0012](docs/adr/0012-kubernetes-kustomize-e-hpa.md)).
- **Ambiente AWS sem TLS.** A API é exposta em HTTP, sem domínio próprio, porque o Learner Lab não permite a role que o Ingress com TLS exige. As senhas, os tokens e a chave do webhook trafegam sem criptografia: use valores só de demonstração e troque-os depois ([ADR 0009](docs/adr/0009-infraestrutura-aws-learner-lab.md)).
- **E-mails de demonstração.** O Mailpit recebe as mensagens, mas não as entrega ao cliente. Uma falha no envio vai para o log, sem nova tentativa ([ADR 0008](docs/adr/0008-notificacao-de-status-por-email.md)).

## Documentação

- [Requisitos funcionais](docs/requisitos-funcionais.md) e [não funcionais](docs/requisitos-nao-funcionais.md)
- [Event Storming (board no Miro e PDF)](docs/ddd/event-storming.md)
- [Linguagem ubíqua](docs/ddd/linguagem-ubiqua.md)
- [Modelo C4](docs/ddd/c4-model.md)
- [Guia de desenvolvimento](docs/guia-de-desenvolvimento.md) e [decisões de arquitetura (ADRs)](docs/adr/README.md)
- [Planejamento da Fase 2](docs/fase2/BLUEPRINT-FASE-2.md)
- Evidências de qualidade: [cobertura de testes](docs/evidencias/cobertura.md), [desempenho](docs/evidencias/desempenho.md), [escala do HPA](docs/evidencias/escala-hpa.md) e [ensaio completo na AWS](docs/evidencias/aws.md)
- Segurança: [análise de vulnerabilidades](docs/security/analise-de-vulnerabilidades.md) e [revisão de segredos](docs/security/revisao-de-segredos.md)
