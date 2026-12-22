# Evidência de Cobertura de Testes (RNF-14)

A cobertura dos módulos críticos precisa ser de pelo menos **80%** em `src/domain` e em `src/application`. O `source` do `pytest-cov` já está limitado a essas duas pastas em `pyproject.toml` (`[tool.coverage.run]`), então o relatório mede só elas.

## Resultado

Medição feita em 22/12/2026 sobre o commit `e4aac7f` da `main`, com PostgreSQL 16 no ar:

| Pasta | Arquivos | Instruções | Não cobertas | Cobertura |
| :--- | ---: | ---: | ---: | ---: |
| `src/domain` | 48 | 1292 | 0 | **100%** |
| `src/application` | 80 | 1536 | 0 | **100%** |
| **Total** | 128 | 2828 | 0 | **100%** |

2003 testes passando (1340 unitários e 663 de integração), com a meta de 80% atingida (`--cov-fail-under=80`). O relatório completo, arquivo por arquivo, está em [cobertura.txt](cobertura.txt).

Os testes rodaram em seis partes simultâneas, com as medições reunidas por `coverage combine`. A [execução do CI](https://github.com/FIAP-Arquitetura-de-Software/FIAP_SIAES/actions/runs/50955943439) do mesmo commit, em uma parte só, deu os mesmos números: 2003 testes, 2828 instruções e 100%.

## Como reproduzir

Com o `.env` preenchido e o PostgreSQL de testes no ar (guia de desenvolvimento, seção 5.7):

```bash
docker compose -f docker-compose.yml -f docker-compose.testes.yml up -d db
CI=true uv run pytest --cov --cov-report=term-missing --cov-fail-under=80
```

Para o relatório navegável, acrescente `--cov-report=html`; a pasta `htmlcov/` é ignorada pelo Git. O CI executa o mesmo comando com `--cov-fail-under=80` em cada PR e em cada push na `main`, então a meta é verificada continuamente.

## Quando refazer

A cobertura muda a cada merge. Refaça a medição, atualize a tabela acima, o hash do commit e o `cobertura.txt` sobre o commit final da entrega (o informado no PDF).
