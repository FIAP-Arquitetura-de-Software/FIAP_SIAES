"""Textos compartilhados pelas descrições do OpenAPI (ADR 0006)."""

TABELA_CORRESPONDENCIA_STATUS = """| Status do enunciado | Status do sistema |
| :-- | :-- |
| Recebida | `RECEBIDA` |
| Diagnóstico | `EM_DIAGNOSTICO` |
| Aguardando Aprovação | `AGUARDANDO_APROVACAO` |
| Execução | `AGUARDANDO_PECA`, `AGUARDANDO_EXECUCAO`, `EM_EXECUCAO` |
| Finalizada | `FINALIZADA` |
| Entregue | `ENTREGUE` |
| (não citado) | `CANCELADA` |"""
