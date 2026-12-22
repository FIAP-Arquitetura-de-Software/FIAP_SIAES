# Evidência do Primeiro Deploy Completo na AWS (RNF-17 a RNF-19)

Registro do ensaio completo do ambiente na AWS, da criação ao destroy (issue #213): o `terraform.yml` cria a infraestrutura, o `cd.yml` implanta a API no EKS, as rotas respondem pelo endereço do Service, o HPA escala com a carga do Locust e o `terraform.yml` destrói tudo ao final.

## Ambiente

| Item | Valor |
| :--- | :--- |
| Conta | AWS Academy Learner Lab, região `us-east-1` |
| Cluster | EKS `siaes-eks`, Kubernetes v1.36.7, 2 nós `t3.medium` (`eks_desired_size = 2`) |
| Banco | RDS PostgreSQL `siaes-postgres`, classe `db.t3.micro` |
| Imagem | ECR `siaes`, com o commit `e4aac7f` como tag |
| Manifestos | `kubectl apply -k k8s/overlays/aws`, preparado pelo `cd.yml` |
| Pods da API | Requests de 250m de CPU e 256Mi; limits de 500m e 512Mi; HPA de 2 a 6 réplicas (CPU 60%, memória 80%) |
| Métricas | metrics-server instalado como addon do EKS |
| Data | 22/12/2026 |

## Execuções

| Etapa | Execução | Resultado |
| :--- | :--- | :--- |
| Bucket do state (bootstrap) | CloudShell, ver "Desvio no bootstrap" | Bucket criado com versionamento, AES256 e bloqueio de acesso público |
| `terraform.yml` (`apply`) | [50961589352](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50961589352) | 20 recursos criados em cerca de 15 minutos |
| `cd.yml`, primeiro deploy | [50964647624](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50964647624) | Imagem publicada, migration concluída, rollout e `GET /health` ok |
| `cd.yml`, com `URL_PUBLICA` | [50965033893](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50965033893) | Link do e-mail ao cliente apontando para o endereço do Service |
| `cd.yml`, após trocar a senha do Gerente | [50971148845](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50971148845) | Secret atualizado e API reiniciada |
| `terraform.yml` (`destroy`) | [50978203558](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50978203558) | Service `api` removido, depois 20 recursos destruídos em cerca de 13 minutos |

O primeiro deploy foi também a primeira execução do `yq`, do `kubectl` e da migration dentro do `cd.yml`, e funcionou sem ajuste de código.

## Chamadas pelo endereço do Service

Sem login, pelo endereço do LoadBalancer (`http://<hostname>.us-east-1.elb.amazonaws.com`):

| Chamada | Resultado |
| :--- | :--- |
| `GET /health` | 200, `{"status":"online","banco":"disponivel"}`, em 0,27 s |
| `GET /docs` e `GET /openapi.json` | 200, com 36 rotas |
| `GET /clientes`, `/pecas` e `/ordens-servico` sem token | 401 |
| `POST /auth/login` com senha errada | 401 `NAO_AUTENTICADO` |

Com login como Gerente (`admin@oficina.com`), o cenário do Locust percorreu o login, a listagem e o detalhe de clientes, peças, serviços e OS, e a abertura de OS, sem nenhuma falha (tabela abaixo).

## Carga e escala do HPA

| Parâmetro | Valor |
| :--- | :--- |
| Usuários simultâneos | 50, entrando a 10 por segundo |
| Duração | 5 minutos (04:43:21 a 04:48:48 UTC) |
| Origem da carga | Computador do desenvolvedor (WSL), pela internet |
| Alvo | Service `LoadBalancer` do EKS |

Registro do HPA (`kubectl get hpa -n siaes -w`). A coluna "Idade" é a idade do HPA exibida pelo comando, e o horário é aproximado a partir dela:

| Idade do HPA | CPU | Memória | Réplicas | Fase |
| ---: | ---: | ---: | ---: | :--- |
| 64 min | 0% | 27% | 2 | antes da carga |
| 66 min | 46% | 28% | 2 | carga começou (cerca de 04:43) |
| 66 min | 184% | 30% | 2 | |
| 66 min | 184% | 29% | 4 | primeira escalada |
| 66 min | 126% | 28% | 6 | no máximo do HPA |
| 67 a 70 min | 59% a 64% | 28% a 29% | 6 | carga estável |
| 71 min | 25%, depois 0% | 29% | 6 | carga terminou (04:48:48) |
| 72 a 75 min | 0% | 29% | 6 | janela de estabilização |
| 76 min | 0% | 33% | 3 | primeira redução |
| 81 min | 0% | 36% | 2 | de volta ao mínimo |

Eventos do HPA (`kubectl describe hpa api -n siaes`):

```text
Normal  SuccessfulRescale  New size: 4; reason: cpu resource utilization (percentage of request) above target
Normal  SuccessfulRescale  New size: 6; reason: cpu resource utilization (percentage of request) above target
Normal  SuccessfulRescale  New size: 3; reason: All metrics below target
Normal  SuccessfulRescale  New size: 2; reason: All metrics below target
```

- **Subida:** de 2 para 4 e para 6 réplicas, o máximo, em cerca de 1 minuto depois do pico de CPU (184%). Com 6 réplicas a CPU média ficou entre 59% e 64%, na meta de 60%.
- **Descida:** começou cerca de 5 minutos depois do fim da carga, a janela de estabilização padrão do HPA, e voltou a 2 réplicas aos 10 minutos. A redução parou em 3 réplicas no primeiro passo por causa da memória: 6 pods a 33% pedem `ceil(6 × 33 / 80) = 3` réplicas.
- Os dois avisos `FailedGetResourceMetric` do histórico (38 minutos antes da consulta) vêm do reinício dos pods da API pelo último deploy: durante a subida, o metrics-server ainda não tinha as métricas dos pods novos. Não afetaram a escala.

Os critérios de aceite do HPA foram cumpridos: a subida de 2 para 6 réplicas durante a carga e a descida depois dela.

### Tempos de resposta durante o teste

| Rota | Requisições | Falhas | Mediana | p95 | p99 |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `POST /auth/login` | 50 | 0 | 7.900 ms | 13.000 ms | 14.000 ms |
| `GET /clientes` | 698 | 0 | 190 ms | 450 ms | 620 ms |
| `GET /ordens-servico` | 3.347 | 0 | 590 ms | 1.400 ms | 2.400 ms |
| `GET /ordens-servico/{id}` | 1.988 | 0 | 220 ms | 600 ms | 980 ms |
| `GET /ordens-servico?status` | 1.342 | 0 | 590 ms | 1.400 ms | 2.300 ms |
| `GET /pecas` | 693 | 0 | 190 ms | 490 ms | 840 ms |
| `GET /servicos` | 633 | 0 | 190 ms | 440 ms | 670 ms |
| `POST /ordens-servico` | 688 | 0 | 270 ms | 680 ms | 1.600 ms |
| **Total** | **9.439** | **0** | **340 ms** | **1.300 ms** | **2.900 ms** |

A taxa foi de 28,8 requisições por segundo. O relatório completo está em [desempenho/relatorio-locust-aws.html](desempenho/relatorio-locust-aws.html).

O p95 do conjunto passou dos 500 ms do RNF-10. Esse teste não mede o RNF-10: a carga foi escolhida para saturar a CPU e disparar o HPA. O login concentra os 50 cálculos de bcrypt na entrada dos usuários e responde em segundos. As listagens de OS são as rotas mais lentas, como no teste local de [escala-hpa.md](escala-hpa.md). Os tempos incluem a latência da internet entre o computador e a AWS.

## Destroy

O `terraform.yml` com `destroy` primeiro removeu o Service `api` (`kubectl delete service api --wait=true`), para a AWS apagar o LoadBalancer antes da VPC, e então rodou `terraform destroy`:

```text
service "api" deleted from siaes namespace
Destroy complete! Resources: 20 destroyed.
```

A quantidade destruída (20) é a mesma criada pelo `apply`. O bucket do state, criado fora do Terraform principal, permanece, e o `destroy` do `terraform.yml` não mexe nele.

## Desvio no bootstrap do state

O `infra/bootstrap` falhou no Learner Lab: o `terraform apply` cria o bucket e, em seguida, o provider da AWS lê a configuração de Object Lock. Uma política da organização (SCP) nega `s3:GetBucketObjectLockConfiguration` ao usuário do lab, e o erro de `AccessDenied` interrompe o `apply`, que deixa o bucket criado sem as outras três configurações. O bucket foi configurado pela AWS CLI, com os mesmos itens do `main.tf`: `put-bucket-versioning` (Enabled), `put-bucket-encryption` (AES256) e `put-public-access-block` (os quatro bloqueios). O procedimento está em [infra/bootstrap/README.md](../../infra/bootstrap/README.md).

## Limitações

- A carga saiu do computador do desenvolvedor, pela internet. O p95 inclui essa latência e o limite de banda do computador.
- O teste mostra que o HPA reage à métrica, e não quanto a capacidade cresce por réplica. O projeto não escala nós: o cluster fica com 2 nós `t3.medium`.
- O limite de 6 réplicas foi atingido, e a CPU média ficou na meta, sem folga.
