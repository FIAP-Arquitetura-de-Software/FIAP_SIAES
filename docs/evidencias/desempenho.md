# Evidência de Desempenho (RNF-10)

O tempo de resposta da API, medido em condições normais de operação local, deve ter **p95 abaixo de 500 ms**. A medição usa o Locust, com o cenário em [tests/desempenho/locustfile.py](../../tests/desempenho/locustfile.py).

## Cenário

O RNF-10 não define as "condições normais de operação local"; o cenário abaixo foi proposto na issue #113 e registrado na seção 8.1 do guia de desenvolvimento.

| Parâmetro | Valor |
| :--- | :--- |
| Usuários simultâneos | 10, entrando a 5 por segundo |
| Duração | 60 segundos |
| Ambiente | `docker compose up --build`: aplicação e PostgreSQL 16 em containers, em um único Uvicorn |
| Perfil | Gerente, autenticado uma vez por usuário (`POST /auth/login`) |
| Pausa entre ações | de 0,5 a 1,5 s |
| Dados | 30 OS abertas na preparação do teste, cada uma com cliente e veículo próprios |

Rotas medidas, com o peso de cada uma na mistura:

| Rota | Peso |
| :--- | ---: |
| `GET /ordens-servico` (listagem) | 5 |
| `GET /ordens-servico/{id}` (detalhamento) | 3 |
| `GET /ordens-servico?status=RECEBIDA` (listagem filtrada) | 2 |
| `GET /pecas`, `GET /servicos`, `GET /clientes` | 1 cada |
| `POST /ordens-servico` (abertura de OS) | 1 |

As rotas públicas de acompanhamento ficam **fora do cenário**: o limite de 10 requisições por minuto por IP (RNF-05) responderia `429` a quase toda requisição de uma carga vinda de um só endereço. A falha automática é do próprio cenário: ao terminar, se o p95 total passar de 500 ms ou houver qualquer erro, o Locust sai com código 1.

## Resultado

Medição sobre o commit `e4aac7f` da `main`, em 22/12/2026, com os dados de demonstração (`SEED_DEMO=true`) e o banco recriado a cada medição. Foram duas medições do mesmo código, e as duas cumprem o RNF-10:

| Métrica | 1ª medição | 2ª medição |
| :--- | ---: | ---: |
| Requisições | 536 (9,4 por segundo) | 540 (9,2 por segundo) |
| Erros | 0 | 0 |
| Mediana | 52 ms | 50 ms |
| **p95** | **150 ms** | **290 ms** |
| p99 | 310 ms | 840 ms |
| Máximo | 385 ms | 1.049 ms |

O relatório completo da 2ª medição, a mais lenta, está em [desempenho/relatorio-locust.html](desempenho/relatorio-locust.html). Fora o login, que calcula o bcrypt, as rotas mais lentas são a listagem de OS (p95 de 150 e 220 ms) e a listagem filtrada por status (140 e 690 ms).

### Comparação com a Fase 1

A medição de 03/11/2026, sobre o commit `f76907d`, tinha dado p95 de 62 ms. Para saber se a diferença vinha do código, o mesmo commit foi medido de novo em 22/12/2026, no mesmo computador e logo depois das duas medições acima:

| Commit | Data da medição | Mediana | p95 | p95 da listagem de OS |
| :--- | :--- | ---: | ---: | ---: |
| `f76907d` (Fase 1) | 03/11/2026 | 20 ms | 62 ms | 82 ms |
| `f76907d` (Fase 1) | 22/12/2026 | 80 ms | 300 ms | 350 ms |
| `e4aac7f` (Fase 2) | 22/12/2026 | 52 e 50 ms | 150 e 290 ms | 150 e 220 ms |

Nas mesmas condições, o código da Fase 2 não ficou mais lento que o da Fase 1. A diferença para os 62 ms vem do ambiente da medição, e não do código.

## Limitações

A abertura de OS é a única escrita medida. As operações que bloqueiam a OS e o estoque (`FinalizarOrcamento`, `ReporPeca` e `CancelarOS`, com `SELECT ... FOR UPDATE` e a repetição em impasse) ficam fora do cenário, e o p95 acima não diz nada sobre elas. O RNF-10 está medido para a leitura e a abertura de OS.

O resultado varia com a carga do computador: as duas medições do mesmo código deram p95 de 150 e de 290 ms. Durante elas, o cluster Kubernetes local estava ligado, sem carga.

## Como reproduzir

Com o `.env` preenchido (`ADMIN_PASSWORD` é a senha do Gerente padrão) e o uv 0.8.22:

```bash
docker compose up --build -d app
uv sync
set -a; . ./.env; set +a
uv run locust -f tests/desempenho/locustfile.py --headless --host http://localhost:8000 \
  --users 10 --spawn-rate 5 --run-time 60s \
  --html docs/evidencias/desempenho/relatorio-locust.html
```

O teste abre OS no banco de desenvolvimento do Compose. Para voltar ao banco limpo, use `docker compose down -v`. Sem `--headless`, o Locust abre a interface em `http://localhost:8089`.

## Quando refazer

A medição muda com o código. Refaça-a sobre o commit final da entrega e atualize a tabela de resultado e o hash do commit.
