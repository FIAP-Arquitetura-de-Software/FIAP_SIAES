# 0013. Quadro de OS por prioridade, com filtro de status e páginas

- Status: Aceito
- Data: 2026-12-15
- Requisitos: RF-14
- Documentos alterados: `docs/guia-de-desenvolvimento.md` (seção 3 e decisão "Interface web (POC)" da seção 8.1), `docs/estrutura-de-pastas.md`

## Contexto e Problema

O [ADR 0005](0005-listagem-priorizada-e-paginada.md) mudou a listagem de OS: ordem por prioridade de status, 50 OS por página e encerradas só com o filtro `status`, que aceita um valor por consulta. Ele deixou o ajuste do quadro da Frente da Loja para a Fase 8 (issue #223), sem definir como a tela apresenta as páginas nem como o usuário chega às encerradas.

## Fatores de Decisão

- Critérios de aceite da issue #223: ordem por prioridade, navegação entre páginas, filtro das encerradas por status e lista no celular.
- Número de requisições por carga do quadro (RNF-10).
- O contrato da API não muda.

## Alternativas Consideradas

Apresentação da página:

| Alternativa | Ganho | Custo |
| :-- | :-- | :-- |
| Uma coluna por status, em ordem de prioridade, com uma página da listagem por vez | 1 requisição por carga; mantém a visão por status da Fase 1 | O contador da coluna conta só a página atual, e as páginas podem ter colunas vazias |
| Lista única priorizada | Mostra a ordem exata da API | Perde a visão por colunas; exige CSS novo para o celular |
| Uma consulta paginada por coluna | Contador exato em cada coluna | 6 requisições por carga em vez de 1; a prioridade calculada pela API deixa de ser usada |

Filtro de status:

| Alternativa | Ganho | Custo |
| :-- | :-- | :-- |
| "Em andamento" e os 9 status | Com muitas OS, leva direto a um status, sem percorrer as páginas | 10 opções no seletor, além do que a issue pede |
| "Em andamento" e as 3 encerradas | 4 opções, o mínimo que atende ao critério de aceite | Não isola um status em andamento |

Navegação:

| Alternativa | Ganho | Custo |
| :-- | :-- | :-- |
| 50 por página, com Primeira, Anterior, Próxima e Última | Alcança em 1 clique as encerradas recentes, que ficam na última página | 4 botões, em duas linhas no celular |
| 50 por página, só com Anterior e Próxima | Menos controles | Com 500 OS entregues, são 9 cliques até as mais recentes |
| Tamanho escolhido pelo usuário (50, 100 ou 200) | Menos trocas de página | Mais um controle e respostas até 4 vezes maiores |

Botão "Atualizar":

| Alternativa | Ganho | Custo |
| :-- | :-- | :-- |
| Mantém a página quando os filtros não mudaram | Quem acompanha a página 2 não perde a posição | Exige comparar os filtros e tratar a página que deixou de existir |
| Volta sempre à primeira página | Regra única | Cada atualização a partir da página 2 exige navegar de novo |

## Decisão

- O quadro mostra uma coluna por status em andamento, na ordem do ADR 0005, com uma página de 50 OS por vez e os botões Primeira, Anterior, Próxima e Última.
- O seletor de status traz "Em andamento" (padrão) e os 9 status. Com um status escolhido, o quadro mostra só a coluna dele, com os cartões em grade.
- O rodapé mostra a faixa exibida e o `total` da API.
- "Atualizar" mantém a página quando os filtros não mudaram e volta à primeira quando mudaram. Se a consulta com filtros novos falhar, o quadro anterior sai da tela e fica só o aviso. Se a página deixou de existir, o quadro mostra a última.

## Consequências

- Positivas: todas as OS ficam alcançáveis pela interface, inclusive as encerradas, com 1 requisição por carga.
- Negativas: a ordem das colunas em `oficina/quadro.js` repete a de `PrioridadeStatusOS`, e uma mudança no domínio exige mudar a tela; `tests/unit/test_quadro.py` falha se as duas divergirem. A OS `FINALIZADA` sai do quadro padrão, e para entregar o veículo o Atendente escolhe "Finalizada" no seletor.
- Ações: manter o [roteiro manual](../evidencias/roteiro-interface-web.md) com os passos do quadro, porque a lógica em JavaScript das telas não tem teste automático.
