# Documentação de Arquitetura de Software - Modelo C4

> **Projeto:** Sistema de Gestão de Oficina Mecânica (Tech Challenge - Fase 2)  
> **Linguagem & Framework:** Python 3.12 / FastAPI / Uvicorn  
> **Banco de Dados:** PostgreSQL 16  
> **Padrão Arquitetural:** Monólito em Camadas (Layered Monolith) inspirado em Domain-Driven Design (DDD) e Clean Architecture  

---

## 1. Visão Geral do Modelo C4

O **Modelo C4** (criado por Simon Brown) é uma abordagem hierárquica e incremental para documentar a arquitetura de software em quatro níveis de abstração: **Contexto**, **Contêineres**, **Componentes** e **Código**. Esta estrutura permite comunicar a arquitetura de forma clara tanto para partes interessadas do negócio quanto para o time técnico de desenvolvimento.

```
Nível 1: Contexto (System Context) ---> Visão geral das pessoas e sistemas
Nível 2: Contêineres (Containers)  ---> Visão das aplicações e bancos de dados executáveis
Nível 3: Componentes (Components)  ---> Visão dos módulos internos da aplicação Python (src/presentation, application, domain, infrastructure)
Nível 4: Código (Code)             ---> Visão detalhada das classes de domínio, VOs e agregados
```

---

## 2. Nível 1: Diagrama de Contexto (System Context)

O Diagrama de Contexto apresenta o sistema como uma caixa-preta central, mapeando todas as personas e papéis que com ele interagem, divididos nas duas frentes da solução: **Frente da Loja** (acesso autenticado via RBAC) e **Frente do Cliente** (acompanhamento público desautenticado).

### Diagrama de Contexto (Mermaid)

```mermaid
flowchart TD
    subgraph ATORES_LOJA ["🏢 Frente da Loja (Interno - JWT / RBAC)"]
        Atendente["👤 Atendente\n[Pessoa]\nRealiza cadastro de clientes, veículos,\nabertura de OS e entrega de veículos."]
        Mecanico["👤 Mecânico\n[Pessoa]\nRealiza diagnósticos, insere itens/peças,\ncalcula orçamentos e executa serviços."]
        Gerente["👤 Gerente / Admin\n[Pessoa]\nAdministrador com acesso total (CRUD),\nrelatórios e gestão do catálogo/estoque."]
    end

    subgraph SISTEMA ["⚙️ Fronteira do Sistema"]
        OficinaSystem["🚘 Sistema de Gestão de Oficina Mecânica\n[Software System]\nGerencia o ciclo de vida completo de Ordens de Serviço,\ncontrole atômico de estoque, cadastros e acompanhamento público."]
    end

    subgraph ATORES_CLIENTE ["📲 Frente do Cliente (Externo - Público)"]
        Cliente["👤 Cliente\n[Pessoa]\nConsulta o status da OS em tempo real\ne aprova ou rejeita orçamentos propostos."]
    end

    Integrador["🔗 Sistema externo\n[Software System]\nInforma a decisão do cliente\nsobre o orçamento."]

    Atendente -->|"Cadastra clientes/veículos e abre OS\n[HTTPS / REST API / JWT (Role: Atendente)]"| OficinaSystem
    Mecanico -->|"Insere diagnósticos, peças e executa OS\n[HTTPS / REST API / JWT (Role: Mecanico)]"| OficinaSystem
    Gerente -->|"Administra sistema, estoque e relatórios\n[HTTPS / REST API / JWT (Role: Gerente)]"| OficinaSystem
    Cliente -->|"Consulta status da OS (Nº OS + CPF/CNPJ)\ne aprova/rejeita orçamento [HTTPS / REST API Pública]"| OficinaSystem
    Integrador -->|"Notifica a aprovação ou a recusa do orçamento\n[Webhook / X-API-Key]"| OficinaSystem
```

### Relação de Atores e Escopo de Acesso

| Ator | Tipo de Acesso | Interface / Protocolo | Escopo Principal de Atuação |
| :--- | :--- | :--- | :--- |
| **Atendente** | Autenticado (JWT - `Atendente`) | API REST (HTTPS) | Abertura de OS, cadastro/vínculo de cliente e veículo, listagem de catálogo e entrega do veículo. |
| **Mecânico** | Autenticado (JWT - `Mecanico`) | API REST (HTTPS) | Diagnóstico técnico, inclusão de serviços/peças, cálculo de orçamento e execução da manutenção. |
| **Gerente (Admin)** | Autenticado (JWT - `Gerente`) | API REST (HTTPS) | Acesso total administrativo (CRUD amplo), cancelamento de OS com motivo e relatórios de tempos médios. |
| **Cliente** | Público (Sem JWT) | API REST (HTTPS) | Consulta de status em tempo real (Nº OS + CPF/CNPJ), visualização do orçamento e aprovação/rejeição. |
| **Sistema externo** | Chave de API (`X-API-Key`) | Webhook REST | Notificação da aprovação ou da recusa do orçamento (RF-28). |

---

## 3. Nível 2: Diagrama de Contêineres (Container Diagram)

O Diagrama de Contêineres detalha as unidades de implantação executáveis (contêineres Docker) que compõem a arquitetura do monólito, seus protocolos de comunicação e escolhas de tecnologia. Os contêineres são os mesmos no Docker Compose, no Kubernetes local e na AWS; o que muda é onde cada um roda.

### Diagrama de Contêineres (Mermaid)

```mermaid
flowchart TD
    subgraph CLIENTES ["🌐 Clientes HTTP"]
        BrowserLoja["💻 Interface web /oficina/ ou Swagger UI\n[Web Browser]\nAtendimento, oficina e gestão."]
        BrowserCliente["📱 Interface web /cliente/\n[Web Browser / Mobile]\nAcompanhamento público e decisão do orçamento."]
        Integrador["🔗 Sistema externo\n[Software System]\nNotifica a decisão do orçamento."]
    end

    subgraph SIAES ["⚙️ SIAES"]
        FastAPIApp["⚡ API Back-end Monolítica\n[Container: Python 3.12 / FastAPI / Uvicorn]\nRegras de negócio, autenticação, RBAC,\nmáquina de estados da OS e páginas da interface web."]
        Migration["🧱 Migration\n[Container: mesma imagem da API / Alembic]\nAplica o schema e termina, antes da subida da API."]
        PostgresDB[("🐘 Banco de Dados Relacional\n[Container: PostgreSQL 16]\nPersistência transacional de clientes, veículos,\nserviços, estoque, OS, histórico e notificações.")]
        Mailpit["✉️ Mailpit\n[Container: servidor SMTP de demonstração]\nRecebe os e-mails ao cliente sem entregá-los."]
    end

    BrowserLoja -->|"Chamadas autenticadas\n[JSON / HTTP / Bearer JWT]"| FastAPIApp
    BrowserCliente -->|"Consulta pública e decisão do orçamento\n[JSON / HTTP / Rate-Limited]"| FastAPIApp
    Integrador -->|"Webhook de decisão do orçamento\n[JSON / HTTP / X-API-Key]"| FastAPIApp
    FastAPIApp -->|"Leitura e gravação\n[SQL / TCP 5432 / SQLAlchemy e asyncpg]"| PostgresDB
    Migration -->|"alembic upgrade head\n[SQL / TCP 5432]"| PostgresDB
    FastAPIApp -->|"E-mail de mudança de status\n[SMTP / TCP 1025]"| Mailpit
```

### Detalhamento dos Contêineres

| Contêiner | Tecnologia | Função e Responsabilidade | Protocolos & Portas |
| :--- | :--- | :--- | :--- |
| **API Back-end** | Python 3.12, FastAPI, Uvicorn | Expor endpoints RESTful, entregar as páginas estáticas da interface web na mesma origem, validar tokens JWT, permissões RBAC e a chave do webhook, executar casos de uso, orquestrar a máquina de estados da OS e enviar o e-mail de mudança de status. | HTTP/JSON (Porta 8000) |
| **Migration** | Mesma imagem da API, Alembic | Aplicar o schema do banco com `alembic upgrade head` e terminar, antes da subida da API (ADR 0012). | SQL/TCP (Porta 5432) |
| **Banco de Dados** | PostgreSQL 16 | Armazenamento relacional persistente com suporte a transações ACID, garantindo integridade referencial e baixa atômica de estoque. | SQL/TCP (Porta 5432) |
| **Mailpit** | Mailpit | Receber os e-mails ao cliente e mostrá-los em uma interface web, sem entregá-los (ADR 0008). | SMTP (Porta 1025) e HTTP (Porta 8025) |

### Onde Cada Contêiner Roda

| Contêiner | Docker Compose | Kubernetes local (`k8s/overlays/local`) | AWS (`k8s/overlays/aws` e `infra/`) |
| :--- | :--- | :--- | :--- |
| **API Back-end** | Serviço `app` | Deployment `api`, com HPA de 2 a 6 réplicas | O mesmo Deployment e HPA no EKS, com a imagem do ECR e exposto por um Load Balancer |
| **Migration** | Serviço `migration` | Job `migration` | Job `migration`, executado pelo CD antes da API |
| **Banco de Dados** | Serviço `db` | StatefulSet `postgres` | Amazon RDS, em subnets privadas |
| **Mailpit** | Serviço `mailpit` | Deployment `mailpit`, sem acesso externo | Deployment `mailpit`, sem acesso externo |

Os recursos da AWS e a entrega pelo GitHub Actions estão no [desenho da arquitetura](../fase2/arquitetura.png):

![Desenho da arquitetura na AWS](../fase2/arquitetura.png)

---

## 4. Nível 3: Diagrama de Componentes (Component Diagram)

O Diagrama de Componentes descreve a organização interna do contêiner da aplicação Python, evidenciando o desacoplamento das camadas da **Clean Architecture leve** (ADR 0002) com a entrada centralizada em `src/presentation/` (incluindo `controllers/` para conversão de entrada e `presenters/` para formatação de saída) e DTOs imutáveis em `src/application/dtos/`.

### Diagrama de Componentes (Mermaid)

```mermaid
flowchart TD
    subgraph API_LAYER ["1. Apresentação (src/presentation/)"]
        InterfaceWeb["🖥️ middlewares/interface_web.py\nPáginas de web/ (/oficina/ e /cliente/)\ncom CSP e cabeçalhos de segurança."]
        Guardas["🛡️ middlewares/dependencies.py e rate_limit.py\nJWT e perfil, chave X-API-Key do webhook\ne limite de requisições das rotas públicas."]
        Routers["🛣️ routers/\nUm arquivo por recurso (tabela abaixo)."]
        Controllers["🔀 controllers/\nConverte a requisição em DTO ou VO."]
        Presenters["🎨 presenters/\nConverte o DTO de saída na resposta HTTP."]
        Aviso["✉️ AvisoAoCliente (container.py)\nAgenda o e-mail para depois da resposta."]
    end

    subgraph APPLICATION ["2. Aplicação (src/application/)"]
        UseCases["⚙️ use_cases/\nUm arquivo por caso de uso,\ncom entrada e saída em dtos/."]
        EventDispatcher["⚡ EventDispatcher e handlers/\nReagem aos eventos na mesma transação."]
        Ports["🔌 ports/\nTokenService, PasswordHasher, UnidadeDeTrabalho,\nVerificadorDoBanco, NotificadorDeStatus."]
    end

    subgraph DOMAIN ["3. Domínio (src/domain/, Python puro)"]
        Agregados["🟩 Agregados OrdemServico e EstoquePeca\nMáquina de estados e controle do saldo."]
        Entities["👤 Demais entidades, objetos de valor e eventos"]
        Repositories["🔌 repositories/\nPortas de repositório (ABCs)."]
    end

    subgraph INFRASTRUCTURE ["4. Infraestrutura (src/infrastructure/)"]
        Tecnicos["🔐 security/ e notificacoes/\nJwtTokenService, BcryptPasswordHasher\ne SmtpNotificadorDeStatus."]
        PgDatabase["🐘 database/\nEngine, sessão, unidade de trabalho e modelos."]
        PgRepos["🐘 repositories/\nRepositórios PostgreSQL com SQLAlchemy."]
    end

    InterfaceWeb -->|chama a API| Guardas
    Guardas --> Routers
    Routers --> Controllers
    Controllers --> UseCases
    Controllers --> Presenters
    Controllers --> Aviso
    Aviso --> UseCases
    UseCases --> EventDispatcher
    UseCases --> Ports
    UseCases --> Agregados
    UseCases --> Repositories
    EventDispatcher --> Agregados
    EventDispatcher --> Repositories
    Agregados --> Entities
    Tecnicos -.->|implementa| Ports
    PgDatabase -.->|implementa| Ports
    PgRepos -.->|implementa| Repositories
    PgRepos --> PgDatabase
```

### Rotas e Acesso

| Arquivo em `routers/` | Função | Acesso |
| :--- | :--- | :--- |
| `autenticacao.py` | Login e emissão do JWT | Público |
| `ordens_servico.py` | Abertura, listagem, itens, orçamento e transições da OS | JWT, conforme o perfil |
| `clientes.py`, `veiculos.py`, `servicos.py` e `pecas.py` | Cadastros e estoque | JWT, conforme o perfil |
| `usuarios.py` e `relatorios.py` | Gestão de usuários e relatório de tempos médios | JWT, só Gerente |
| `acompanhamento_publico.py` | Consulta, aprovação e rejeição pelo cliente | Número da OS e CPF/CNPJ, com limite de requisições |
| `webhooks.py` | Decisão do orçamento por sistema externo | Chave `X-API-Key` |
| `saude.py` | `/health`, usada pelas probes do Kubernetes | Público |

### Fluxo dos Eventos de Domínio

```mermaid
flowchart LR
    FinalizarOrcamento["⚙️ FinalizarOrcamento"]
    Cancelamento["⚙️ CancelarOS, RejeitarOrcamento,\nRejeitarOrcamentoNoBalcao e\nDecidirOrcamentoPorNotificacao (recusa)"]
    IniciarExecucao["⚙️ IniciarExecucao"]
    Reposicao["⚙️ ReporPeca e\nAjustarQuantidadeFisicaDaPeca"]

    ReservaHandler["📦 ReservaPecasHandler\nReserva as peças da OS."]
    EstornoHandler["📦 EstornoReservasHandler\nDevolve as reservas ao saldo."]
    BaixaHandler["📦 BaixaEstoqueHandler\nDá baixa nas peças reservadas."]
    AlocacaoHandler["📦 AlocacaoPecasPendentesHandler\nAloca o saldo à OS mais antiga\ne libera a OS sem pendência."]

    FinalizarOrcamento -->|OrcamentoFinalizadoEvent| ReservaHandler
    Cancelamento -->|OSCanceladaEvent| EstornoHandler
    IniciarExecucao -->|ExecucaoIniciadaEvent| BaixaHandler
    Reposicao -->|SaldoPecaAtualizadoEvent| AlocacaoHandler
    EstornoHandler -->|SaldoPecaAtualizadoEvent| AlocacaoHandler
```

Os agregados emitem os eventos, e o `EventDispatcher` os entrega aos handlers dentro da mesma transação (RNF-08). O `StatusOSAlteradoEvent` fica fora desse fluxo: ele só é tratado depois da confirmação da transação, por `AvisoAoCliente` e `NotificarClienteDaMudancaDeStatus`, para uma falha no e-mail não desfazer a mudança de status (ADR 0008).

---

## 5. Nível 4: Diagrama de Código (Code Diagram)

O Diagrama de Código ilustra a estrutura interna dos agregados (`OrdemServico`, `EstoquePeca`), das entidades (`Cliente`, `Veiculo`, `Usuario`, `Servico`, `Peca`, `ItemServico`, `ItemPeca`, `HistoricoStatusOS`), dos Objetos de Valor (`Documento`, `CPF`, `CNPJ`, `Placa`, `Valor`, `NumeroOS`, `Orcamento`, `StatusOS`, `PerfilUsuario`, `OrigemTransicao`, `PendenciaPeca`, `AlocacaoPeca`) e dos Eventos de Domínio, implementados como **`dataclasses` puras do Python** sem acoplamento com frameworks. Todo preço e todo total usa o objeto de valor `Valor`, com precisão decimal (RNF-11).

### Diagrama de Classes do Domínio (Mermaid / UML)

```mermaid
classDiagram
    class Cliente {
        +UUID id
        +str nome
        +Documento documento
        +str email
        +str telefone
        +bool ativo
    }

    class Veiculo {
        +UUID id
        +UUID cliente_id
        +Placa placa
        +str marca
        +str modelo
        +int ano
        +bool ativo
    }

    class Usuario {
        +UUID id
        +str nome
        +str email
        +str senha_hash
        +PerfilUsuario perfil
        +bool ativo
    }

    class PerfilUsuario {
        <<enumeration>>
        ATENDENTE
        MECANICO
        GERENTE
    }

    class StatusOS {
        <<enumeration>>
        RECEBIDA
        EM_DIAGNOSTICO
        AGUARDANDO_APROVACAO
        AGUARDANDO_PECA
        AGUARDANDO_EXECUCAO
        EM_EXECUCAO
        FINALIZADA
        ENTREGUE
        CANCELADA
    }

    class OrdemServico {
        +UUID id
        +NumeroOS numero
        +UUID cliente_id
        +UUID veiculo_id
        +UUID atendente_id
        +Optional~UUID~ mecanico_id
        +StatusOS status
        +List~ItemServico~ servicos
        +List~ItemPeca~ pecas
        +datetime data_abertura
        +Optional~datetime~ data_inicio_execucao
        +Optional~datetime~ data_finalizacao
        +Optional~Orcamento~ orcamento
        +Tuple~HistoricoStatusOS~ historico
        +List~DomainEvent~ _domain_events
        +abrir(numero: NumeroOS, cliente_id: UUID, veiculo_id: UUID, atendente_id: UUID) OrdemServico
        +atribuir_mecanico(mecanico: Usuario, responsavel: Usuario) void
        +incluir_servico(servico: Servico) void
        +incluir_peca(peca: Peca, quantidade: int) void
        +remover_servico(servico_id: UUID) void
        +remover_peca(peca_id: UUID) void
        +congelar_valores(servicos_vigentes: List~Servico~, pecas_vigentes: List~Peca~) void
        +finalizar_orcamento(usuario_id: UUID, servicos_vigentes: List~Servico~, pecas_vigentes: List~Peca~) void
        +aprovar_orcamento(usuario_id: Optional~UUID~) void
        +rejeitar_orcamento(usuario_id: Optional~UUID~) void
        +alocar_peca(peca_id: UUID, quantidade: int) void
        +liberar_para_execucao() void
        +iniciar_execucao(usuario: Usuario) void
        +concluir_manutencao(usuario: Usuario) void
        +entregar_veiculo(usuario_id: UUID) void
        +cancelar(usuario_id: UUID, motivo: str) void
        +estimar_entrega(momento_consulta: datetime) Optional~datetime~
        +collect_domain_events() List~DomainEvent~
    }

    class ItemServico {
        +UUID servico_id
        +str nome
        +Valor preco_congelado
        +int tempo_estimado_minutos
        +congelar(servico: Servico) void
    }

    class ItemPeca {
        +UUID peca_id
        +str nome
        +int quantidade
        +int quantidade_reservada
        +int quantidade_pendente
        +Valor preco_unitario_congelado
        +int prazo_reposicao_dias
        +valor_total() Valor
        +congelar(peca: Peca) void
        +marcar_como_pendente() void
    }

    class Orcamento {
        <<Value Object>>
        +Valor subtotal_servicos
        +Valor subtotal_pecas
        +Valor total
    }

    class HistoricoStatusOS {
        +UUID id
        +Optional~StatusOS~ status_anterior
        +StatusOS status_novo
        +datetime data_hora
        +OrigemTransicao origem
        +Optional~UUID~ usuario_id
        +Optional~str~ motivo
    }

    class OrigemTransicao {
        <<enumeration>>
        USUARIO
        CLIENTE
        SISTEMA
    }

    class Servico {
        +UUID id
        +str codigo
        +str nome
        +str descricao
        +Valor valor_base
        +int tempo_estimado_minutos
        +bool ativo
    }

    class Peca {
        +UUID id
        +str codigo_referencia
        +str nome
        +Valor preco_unitario
        +int prazo_reposicao_dias
        +bool ativo
    }

    class EstoquePeca {
        +UUID peca_id
        +int quantidade_fisica
        +int quantidade_reservada
        +List~DomainEvent~ _domain_events
        +saldo_disponivel() int
        +reservar(quantidade: int) tuple
        +alocar_pendencias(pendencias: List~PendenciaPeca~) List~AlocacaoPeca~
        +baixar(quantidade: int) void
        +estornar(quantidade: int) void
        +repor(quantidade: int) void
        +ajustar_quantidade_fisica(nova_quantidade: int) void
        +collect_domain_events() List~DomainEvent~
    }

    class PendenciaPeca {
        <<Value Object>>
        +UUID os_id
        +datetime data_abertura_os
        +int quantidade_pendente
    }

    class AlocacaoPeca {
        <<Value Object>>
        +UUID os_id
        +int quantidade_reservada
    }

    class QuantidadePeca {
        <<Value Object>>
        +UUID peca_id
        +int quantidade
    }

    class Valor {
        <<Value Object>>
        +Decimal valor
        +somar(outro: Valor) Valor
        +multiplicar(quantidade: int) Valor
    }

    class NumeroOS {
        <<Value Object>>
        +str valor
    }

    class Documento {
        <<abstract>>
        +str valor
        +tres_primeiros_digitos() str
    }

    class CPF {
        <<Value Object>>
    }

    class CNPJ {
        <<Value Object>>
    }

    class Placa {
        <<Value Object>>
        +str valor
        +eh_mercosul() bool
    }

    class DomainEvent {
        <<interface>>
        +str event_id
        +datetime occurred_on
    }

    class OrcamentoFinalizadoEvent {
        +UUID os_id
    }

    class OSCanceladaEvent {
        +UUID os_id
        +List~QuantidadePeca~ estornos
    }

    class ExecucaoIniciadaEvent {
        +UUID os_id
        +List~QuantidadePeca~ baixas
    }

    class SaldoPecaAtualizadoEvent {
        +UUID peca_id
        +int saldo_disponivel
    }

    Usuario "1" --> "1" PerfilUsuario : possui
    Cliente --> Documento : documento
    Documento <|-- CPF : pessoa física
    Documento <|-- CNPJ : pessoa jurídica
    NumeroOS ..> Documento : usa tres_primeiros_digitos
    Veiculo "*" --> "1" Cliente : pertence a (cliente_id)
    OrdemServico "*" --> "1" Cliente : referencia (cliente_id)
    OrdemServico "*" --> "1" Veiculo : referencia (veiculo_id)
    OrdemServico "*" --> "1" Usuario : atendente (atendente_id)
    OrdemServico "*" --> "0..1" Usuario : mecanico (mecanico_id)
    OrdemServico "1" *-- "*" ItemServico : contem
    OrdemServico "1" *-- "*" ItemPeca : contem
    OrdemServico --> StatusOS : possui estado
    OrdemServico --> NumeroOS : numero
    OrdemServico "1" *-- "0..1" Orcamento : orcamento
    OrdemServico "1" *-- "*" HistoricoStatusOS : historico
    HistoricoStatusOS --> OrigemTransicao : origem
    ItemServico "*" --> "1" Servico : referencia (servico_id)
    ItemPeca "*" --> "1" Peca : referencia (peca_id)
    EstoquePeca "1" --> "1" Peca : controla o estoque de (peca_id)
    ItemServico --> Valor : preco_congelado
    ItemPeca --> Valor : preco_unitario_congelado
    Servico --> Valor : valor_base
    Peca --> Valor : preco_unitario
    Orcamento --> Valor : subtotais e total
    DomainEvent <|-- OrcamentoFinalizadoEvent : herda de
    DomainEvent <|-- OSCanceladaEvent : herda de
    DomainEvent <|-- ExecucaoIniciadaEvent : herda de
    DomainEvent <|-- SaldoPecaAtualizadoEvent : herda de
    OrdemServico *-- DomainEvent : acumula eventos
    EstoquePeca *-- DomainEvent : acumula eventos
    EstoquePeca ..> PendenciaPeca : recebe
    EstoquePeca ..> AlocacaoPeca : devolve
    OSCanceladaEvent --> QuantidadePeca : estornos
    ExecucaoIniciadaEvent --> QuantidadePeca : baixas
```

### Decisões do Diagrama de Classes

* **`Peca` e `EstoquePeca` são entidades separadas, na relação 1:1.** `Peca` guarda o cadastro (código de referência, nome, preço unitário, prazo de reposição e exclusão lógica), alterado só pelo Gerente (RF-12). `EstoquePeca` é a raiz do agregado de estoque e guarda as quantidades física e reservada. A separação faz a reserva, a baixa e o estorno bloquearem apenas o registro de estoque, sem disputar o registro do cadastro.
* **Tempo estimado e prazo de reposição são congelados no item.** Na inclusão do item e, de novo, em `finalizar_orcamento` (com os valores vigentes do catálogo), junto com os preços (RF-17), a OS copia `Servico.tempo_estimado_minutos` para `ItemServico` e `Peca.prazo_reposicao_dias` para `ItemPeca`. Assim, `estimar_entrega` (RF-25) usa só os dados da OS, e a estimativa corresponde ao orçamento apresentado ao cliente. Uma alteração posterior no catálogo não muda a estimativa das OS já orçadas.
* **Estimativa de entrega.** `estimar_entrega(momento_consulta)` segue a tabela do RF-25 e devolve data e hora com fuso, ou nada nos status `RECEBIDA`, `EM_DIAGNOSTICO` e `CANCELADA`. A duração soma os tempos estimados dos serviços, e o prazo das peças é o maior entre os itens com quantidade pendente (peça já reservada não conta). O momento da consulta vem de fora, para o cálculo ser testável, e deve ter fuso horário. Uma OS em `EM_EXECUCAO` sem início registrado, ou em `FINALIZADA` ou `ENTREGUE` sem finalização registrada, é um agregado inconsistente e levanta `OrdemServicoInvalida`, assim como prazos que estouram o limite de datas; o caso de uso da consulta pública precisa tratar esse erro.
* **A OS não consulta o catálogo.** `congelar_valores` recebe do caso de uso o `Servico` e a `Peca` vigentes de cada item, atualiza os valores congelados e calcula o `Orcamento`; recusa com `ItemIndisponivel`, sem alterar nenhum item, o serviço ou a peça excluída do catálogo depois de incluída; `finalizar_orcamento(usuario_id, servicos_vigentes, pecas_vigentes)` o chama antes da transição, depois de validar o status de origem. Os itens só mudam em `EM_DIAGNOSTICO` (RF-17), e a OS recusa itens inativos, o mesmo serviço ou peça repetidos e peça com quantidade que não seja um inteiro maior que zero. `Orcamento` guarda os subtotais de serviços e de peças e calcula o total na criação. Incluir ou remover um item descarta o orçamento já calculado, para ele nunca contradizer os itens, e os valores só ficam definitivos quando a OS sai do diagnóstico e os itens deixam de mudar.
* **Documento do cliente.** `CPF` e `CNPJ` são objetos de valor separados, por decisão do grupo na issue #14, e herdam da base abstrata `Documento`. A base guarda só os dígitos, aplica o cálculo do módulo 11 com o tamanho e os pesos de cada subclasse e expõe `tres_primeiros_digitos()`, usado no número da OS (RF-05, RF-13). `Cliente.documento` é do tipo `Documento`, e por isso `Cliente` e a consulta pública (RF-25) trabalham com um só tipo.
* **Transições e quem as executa.** Cada método da máquina de estados declara de quais status parte, e só `_mudar_status` altera o `status`, o ponto onde o histórico e os eventos se encaixam. `atribuir_mecanico` recebe o mecânico e o responsável como `Usuario`: o Mecânico só atribui a OS a si mesmo e o Gerente a qualquer mecânico (outro responsável recebe `AcessoNegado`, `403`), o indicado precisa ser um mecânico ativo (`MecanicoIndisponivel`, `422`) e o histórico grava o responsável, que executa a transição. `iniciar_execucao` e `concluir_manutencao` recebem o `Usuario` e só aceitam o mecânico atribuído à OS ou o Gerente; outro usuário recebe `AcessoNegado` (`403`). `liberar_para_execucao` recusa a OS que ainda tem peça pendente (`PecasPendentes`), e `cancelar` exige o motivo (`MotivoObrigatorio`). `rejeitar_orcamento` e `cancelar` descartam as pendências dos itens (RF-18), e as quantidades reservadas ficam até o estorno devolvê-las ao estoque, porque o `OSCanceladaEvent` as usa para calcular as quantidades a estornar. As duas também recusam o usuário desativado (`AcessoNegado`). `finalizar_orcamento` deixa toda a quantidade de cada `ItemPeca` pendente, e a reserva de estoque converte a pendente em reservada (RF-18). A conferência do perfil (Mecânico, Gerente, Atendente) de cada operação fica na camada `presentation`.
* **Histórico de status.** `_mudar_status` é o único ponto que altera o `status` e grava um `HistoricoStatusOS` por transição, com o mesmo instante de `data_inicio_execucao` e `data_finalizacao`. A origem segue a coluna "Quem executa" da Linguagem Ubíqua: as transições feitas por Mecânico, Gerente ou Atendente gravam `USUARIO` e o `usuario_id` (por isso os métodos recebem o usuário como primeiro parâmetro); `aprovar_orcamento` e `rejeitar_orcamento` gravam `CLIENTE`, sem usuário, quando o próprio cliente decide pela rota pública, e `USUARIO` com o `usuario_id` do Atendente ou do Gerente que registra no balcão a decisão do cliente (RF-26); `liberar_para_execucao` grava `SISTEMA`, sem usuário. O registro da abertura nasce na fábrica `OrdemServico.abrir`, sem status anterior e com o atendente como usuário; o construtor só reconstitui uma OS e nunca inventa registro, por isso o adaptador de persistência precisa carregar o histórico completo e em ordem (o construtor recusa um histórico que não seja uma sequência de registros, que não esteja encadeado ou que não termine no status da OS). `cancelar` grava o motivo. Os registros são imutáveis (`dataclass` congelada), com data e hora com fuso horário, e o `historico` da OS é uma tupla somente leitura: só os métodos de transição o ampliam, e nada o altera nem remove (RF-24).
* **Prioridade pela OS mais antiga.** `EstoquePeca.alocar_pendencias` recebe as pendências da peça, ordena pela data de abertura da OS e reserva o saldo da mais antiga para a mais nova (RF-18, RF-19). A conclusão do orçamento (o `ReservaPecasHandler`, que inclui a OS nova entre as pendências, depois das OS que já esperam a peça) e o aumento de saldo usam o mesmo método, e `OrdemServico.alocar_peca` converte a quantidade pendente do item em reservada por `ItemPeca.alocar`, que recusa quantidade acima da pendente. A OS em `AGUARDANDO_PECA` que fica sem pendência passa a `AGUARDANDO_EXECUCAO` (origem `SISTEMA`); em `AGUARDANDO_APROVACAO` a reserva não muda o status, e o cliente ainda decide sobre o orçamento. Uma alocação recusada não altera a OS, e o método não emite evento. O método ordena de forma estável (no empate de data vale a ordem recebida), reserva cada pendência com `reservar` e devolve só as OS que receberam alguma quantidade; não emite evento, porque a reserva não aumenta o saldo. Valida a lista inteira antes de reservar: uma pendência de tipo errado ou duas da mesma OS (`AlocacaoInvalida`) não deixam reserva nenhuma. A `PendenciaPeca` exige a data de abertura com fuso horário.
* **Estorno e baixa.** `cancelar` e `rejeitar_orcamento` calculam as quantidades a estornar a partir do status da OS e as enviam em `OSCanceladaEvent.estornos`. A OS cancelada em `EM_EXECUCAO` envia a lista vazia, porque `iniciar_execucao` já deu baixa em todas as reservas (RF-20); por isso `ItemPeca` não guarda quantidade baixada.
* **Reserva e limites do estoque.** `reservar` reserva o menor valor entre o pedido e o saldo disponível e devolve o par (reservada, pendente); `OrdemServico.alocar_peca` e `alocar_pendencias` o usam. `baixar` e `estornar` aceitam no máximo a quantidade reservada, e quantidade que não seja um inteiro maior que zero é recusada. Nenhuma operação deixa a reservada acima da física nem o saldo negativo, e quando é recusada não altera o estado. `SaldoPecaAtualizadoEvent` leva o `peca_id` e o saldo disponível do instante da operação; como duas operações na mesma transação geram dois eventos, o handler e `alocar_pendencias` usam o saldo atual do agregado, não o do evento. Só `repor`, `estornar` e o ajuste para cima o acumulam; `baixar` e `reservar` não aumentam o saldo.
* **Ajuste de estoque.** `ajustar_quantidade_fisica` corrige a quantidade física para perda, quebra ou inventário (RF-12). O valor novo não pode ficar abaixo da quantidade reservada, e o método emite `SaldoPecaAtualizadoEvent` só quando o saldo disponível aumenta.
* **Eventos de domínio.** O diagrama mostra os 4 eventos do catálogo da seção 7 de `docs/ddd/event-storming.md`, com o identificador do agregado emissor e as quantidades que o consumidor precisa. `OrdemServico` e `EstoquePeca` acumulam os eventos e os entregam por `collect_domain_events()`, que esvazia a lista; só uma transição ou operação concluída acumula evento. O `OSCanceladaEvent` leva em `estornos`, e o `ExecucaoIniciadaEvent` leva em `baixas`, a quantidade reservada de cada peça (a lista de estornos vai vazia no cancelamento em `EM_EXECUCAO`); `QuantidadePeca` recusa quantidade que não seja inteiro maior que zero, por isso as peças sem reserva ficam fora das listas.

---

## 6. Rastreabilidade da Arquitetura com a Estrutura de Pastas no Código

A estrutura física do repositório reflete exatamente o desacoplamento proposto pelo C4 Model e pelo DDD:

```text
src/
├── presentation/                  # Nível 3 (Camada de Entrada, Routers HTTP & Middlewares)
│   ├── main.py                    # Criação do app FastAPI e registro dos routers
│   ├── container.py               # Montagem das dependências (único ponto que importa infrastructure)
│   ├── controllers/               # Conversão do schema de entrada em DTO/VO de entrada (ADR 0002)
│   ├── presenters/                # Conversão do DTO de saída no schema HTTP de resposta (ADR 0002)
│   ├── routers/                   # Routers FastAPI, um arquivo por recurso (autenticacao, usuarios, clientes, veiculos, servicos, pecas, ordens_servico, acompanhamento_publico, relatorios, webhooks, saude)
│   ├── middlewares/               # JWT Auth & Rate Limiting Guards (Depends / Security), tratamento de erros e entrega da interface web
│   ├── schemas/                   # Pydantic DTOs, um arquivo por recurso (Validação de Entrada/Saída HTTP)
│   └── web/                       # Interface web (POC): páginas estáticas da Frente da Loja (oficina/) e da Frente do Cliente (cliente/)
├── application/                   # Nível 3 (Camada de Aplicação & Casos de Uso)
│   ├── dtos/                      # DTOs imutáveis de entrada e saída, um arquivo por recurso (ADR 0002)
│   ├── use_cases/                 # Serviços de Orquestração (CriarOS, AprovarOrcamento, AutenticarUsuario)
│   ├── ports/                     # Interfaces Abstratas de Serviços (TokenService, PasswordHasher, NotificadorDeStatus)
│   ├── events/                    # Event Dispatcher In-Memory
│   └── handlers/                  # Event Handlers (ReservaPecasHandler, EstornoReservasHandler, BaixaEstoqueHandler, AlocacaoPecasPendentesHandler)
├── domain/                        # Nível 4 (Núcleo Puro de Negócio em Python Dataclasses)
│   ├── entities/                  # Dataclasses de Agregados e Entidades (OrdemServico, EstoquePeca, Cliente, Veiculo, Usuario, Servico, Peca)
│   ├── value_objects/             # VOs Imutáveis (Documento, CPF, CNPJ, Placa, Valor, NumeroOS, Orcamento, StatusOS, PerfilUsuario, OrigemTransicao, PendenciaPeca, AlocacaoPeca)
│   ├── events/                    # Eventos de Domínio (catálogo na seção 7 de docs/ddd/event-storming.md)
│   └── repositories/              # Interfaces Abstratas dos Repositórios (ABCs)
└── infrastructure/                # Nível 3 (Adaptadores I/O & Infraestrutura)
    ├── config.py                  # Leitura e validação das variáveis de ambiente (pydantic-settings)
    ├── database/                  # Engine SQLAlchemy, Sessions, Unidade de Trabalho e Modelos do ORM
    ├── notificacoes/              # Envio do e-mail de mudança de status (SmtpNotificadorDeStatus)
    ├── repositories/              # Implementações Concretas com SQLAlchemy (Postgres)
    └── security/                  # Implementações Concretas de Segurança (JwtTokenService com PyJWT, BcryptPasswordHasher com bcrypt)
```

> A árvore acima foi aprovada pelo grupo na issue #9 e coincide com as seções 2 e 3 de `docs/guia-de-desenvolvimento.md`. As migrations do Alembic ficam na pasta `migrations/`, na raiz do projeto.
