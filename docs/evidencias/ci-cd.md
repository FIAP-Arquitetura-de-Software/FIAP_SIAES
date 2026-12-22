# Evidência do CI e do CD (RNF-19)

Execuções dos pipelines no GitHub Actions sobre o commit `e4aac7f` da `main`, em 22/12/2026 (horários em UTC). O funcionamento de cada workflow está na seção 8.1 do [guia de desenvolvimento](../guia-de-desenvolvimento.md).

| Workflow | Gatilho | Execução | Duração | Resultado |
| :--- | :--- | :--- | ---: | :--- |
| `ci.yml` | Push na `main` | [50955943439](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50955943439) | 2 min 15 s | Lint, regra de dependência, 2003 testes com 100% de cobertura, análise de vulnerabilidades, manifestos e imagem Docker |
| `terraform.yml` | Manual, `apply` | [50961589352](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50961589352) | 15 min 30 s | VPC, EKS, RDS e ECR criados |
| `cd.yml` | Manual | [50964647624](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50964647624) | 2 min | Primeiro deploy: imagem no ECR, migration, rollout e `GET /health` |
| `cd.yml` | Manual | [50965033893](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50965033893) | 1 min 7 s | Novo deploy, com a `URL_PUBLICA` |
| `cd.yml` | Manual | [50971148845](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50971148845) | 1 min 12 s | Novo deploy, com a senha do Gerente trocada |
| `terraform.yml` | Manual, `destroy` | [50978203558](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50978203558) | 12 min 45 s | Ambiente destruído |
| `terraform.yml` | PR #263 | [50980884944](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50980884944) | 35 s | `fmt`, `validate` e `plan` |

A execução do PR #263 é sobre o commit `40c5e1d`, do próprio PR. O ensaio na AWS está descrito em [aws.md](aws.md).

## Limitação

Os três deploys foram disparados à mão. O disparo pelo merge de um PR com a label `deploy` ([ADR 0011](../adr/0011-entrega-continua-por-label.md)) ainda não tem execução registrada: o [merge do PR #260](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50955943892), sem a label, foi ignorado pelo CD, como esperado.
