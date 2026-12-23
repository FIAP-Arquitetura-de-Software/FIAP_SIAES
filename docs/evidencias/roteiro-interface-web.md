# Roteiro Manual da Interface Web

O JavaScript das telas não tem teste automático (guia, seção 8.1, decisão "Interface web (POC)"). Este roteiro verifica as telas no navegador e é executado a cada mudança em `src/presentation/web/`. A entrega das páginas e os cabeçalhos são cobertos por `tests/integration/test_interface_web.py`.

## Preparação

1. Preencha o `.env` com `SEED_DEMO=true` e suba a aplicação com o banco vazio. O roteiro usa os [dados de demonstração](../../README.md#usuários-de-demonstração). **Atenção:** `docker compose down -v` apaga o banco de desenvolvimento.

   ```bash
   docker compose down -v
   docker compose up --build -d
   ```

2. Abra http://localhost:8000/oficina/ e entre com o usuário indicado em cada passo.
3. Para os passos 36 a 42, abra também o Mailpit, em http://localhost:8025, que recebe os e-mails ao cliente. No `.env`, o `URL_PUBLICA` é `http://localhost:8000`.

## Quadro de OS (RF-14, ADR 0005 e ADR 0013)

| # | Passo | Resultado esperado |
| :-- | :-- | :-- |
| 1 | Entrar como Mecânico e abrir o quadro | Colunas Em execução, Aguardando execução, Aguardando peça, Aguardando aprovação, Em diagnóstico e Recebida, nesta ordem, com 1 OS em cada; rodapé "1 a 6 de 6 OS"; sem botões de página |
| 2 | Escolher Finalizada, Entregue e Cancelada no seletor, uma por vez, e clicar em "Atualizar" | Só a coluna escolhida, com 1, 2 e 1 OS |
| 3 | Marcar "Só as minhas" com o status Recebida e depois com Entregue | "Nenhuma OS encontrada" em Recebida; 2 OS em Entregue |
| 4 | Filtrar pela placa `XX`, ir a "Serviços" e voltar ao quadro | Aviso "Placa inválida" nas duas vezes, com o formulário na tela e sem o quadro anterior |
| 5 | Filtrar pela placa `abc-1d23` e depois pelo documento `987.654.321-00` | 1 OS em cada consulta |
| 6 | Gerar mais de 100 OS com o [cenário do Locust](desempenho.md) (`--run-time 180s`), limpar os filtros e atualizar | 50 OS por página; o rodapé traz o total; "Primeira" e "Anterior" desabilitados na página 1; nas páginas seguintes, a coluna vazia informa "Nenhuma OS nesta página." |
| 7 | Percorrer as páginas com "Próxima" até o fim e usar "Primeira", "Última" e "Anterior" | Nenhuma OS repetida; dentro da coluna, da abertura mais antiga para a mais recente; "Próxima" e "Última" desabilitados na última página; a tela volta ao início do quadro a cada troca; com o teclado, o foco continua no quadro |
| 8 | Na página 2, clicar em "Atualizar", abrir uma OS e voltar ao quadro | O quadro continua na página 2 |
| 9 | Na página 2, mudar o status e atualizar | O quadro volta à página 1 |
| 10 | Na última página, cancelar todas as OS dela (como Gerente, em outra aba) e atualizar | O quadro mostra a nova última página |
| 11 | Parar a API (`docker compose stop app`), clicar em "Próxima", religar a API e clicar de novo | Aviso "Sem conexão com o servidor." visível e botões habilitados; depois de religar, a página seguinte abre sem aviso |
| 12 | Com a rede lenta nas ferramentas do navegador, clicar em "Próxima" e, antes da resposta, escolher Entregue e atualizar | O quadro termina com as OS entregues, sem voltar para a página pedida antes |
| 13 | Repetir os passos 1 e 7 com 375 px de largura | Quadro em lista, sem as colunas vazias e sem rolagem horizontal |

## Fluxo da OS

| # | Passo | Resultado esperado |
| :-- | :-- | :-- |
| 14 | Como Atendente, abrir uma OS com cliente e veículo novos, primeiro com o nome `<b>Eva</b>` e depois com um nome válido | O nome com `<` é recusado com a mensagem da API; a OS válida nasce em Recebida |
| 15 | Como Mecânico, assumir a OS, incluir um serviço e uma peça sem saldo e concluir o orçamento | Em diagnóstico e depois Aguardando aprovação, com a peça pendente |
| 16 | Abrir o link de acompanhamento da OS, informar o CPF e aprovar | O número já vem preenchido; a OS vai a Aguardando peça |
| 17 | Como Mecânico, repor 3 unidades da peça (2 atendem a OS mais antiga da demonstração) | A OS vai a Aguardando execução |
| 18 | Iniciar a execução e concluir a manutenção | Em execução e depois Finalizada; a OS sai do quadro "Em andamento" |
| 19 | Como Atendente, escolher Finalizada no quadro, abrir a OS e entregar o veículo | A OS aparece no filtro Finalizada e, depois da entrega, no filtro Entregue |
| 20 | Como Gerente, abrir uma OS para um cliente e um veículo já cadastrados, atribuir o mecânico, incluir uma peça com saldo e concluir o orçamento | O cliente e o veículo são reconhecidos, sem os campos de cadastro na tela; a peça fica reservada |
| 21 | Cancelar essa OS com `<` no motivo e, em seguida, registrar a rejeição no balcão | O motivo é recusado com a mensagem da API; a rejeição cancela a OS e devolve a reserva ao saldo |
| 22 | Como Gerente, abrir "Relatório" e "Usuários" | Tempos médios por mês e os 3 usuários |
| 23 | Com 375 px de largura, abrir o quadro, "Nova OS", "Peças e estoque" e o detalhe de uma OS | Sem rolagem horizontal |

## Troca de usuário na mesma aba (RF-14)

Os passos usam as OS geradas no passo 6. "Quadro sem filtros" significa formulário vazio, status "Em andamento" e página 1.

| # | Passo | Resultado esperado |
| :-- | :-- | :-- |
| 24 | Como Atendente, filtrar por placa, documento e status, clicar em "Sair" e entrar como Mecânico | Quadro sem filtros |
| 25 | Como Mecânico, marcar "Só as minhas" com o status Entregue, alterar a assinatura do token `siaes.token` no `sessionStorage`, clicar em "Atualizar" e entrar de novo | Aviso "A sessão expirou. Entre de novo." e, depois do login, quadro sem filtros |
| 26 | Ir à página 2, trocar a claim `exp` do token por uma data passada, abrir "Serviços" e entrar como Atendente | O login aparece ao trocar de tela; depois dele, quadro sem filtros |
| 27 | Com a rede lenta, clicar em "Próxima", clicar em "Sair" antes da resposta, esperar a resposta e entrar como Mecânico | Quadro sem filtros |
| 28 | Ir à página 2, abrir "Serviços" e voltar ao quadro, sem sair | O quadro continua na página 2 |

## Abertura da OS com serviços e peças (RF-13, ADR 0004)

| # | Passo | Resultado esperado |
| :-- | :-- | :-- |
| 29 | Como Atendente, abrir "Nova OS", incluir dois serviços e duas peças e remover um dos serviços | Só itens ativos na escolha; o item incluído sai da escolha e aparece na lista, com a quantidade nas peças; o removido volta à escolha |
| 30 | Escolher uma peça com a quantidade 0 e clicar em "Incluir" | O navegador recusa a quantidade e a peça não entra na lista |
| 31 | Escolher um serviço sem clicar em "Incluir" e clicar em "Abrir OS" | Aviso de item escolhido e não incluído; a OS não é aberta |
| 32 | Com um serviço na lista, excluí-lo do catálogo como Gerente, em outra aba, e clicar em "Abrir OS" | Mensagem da API com o nome do item; a OS não é aberta e a lista continua na tela |
| 33 | Remover o item recusado e abrir a OS | A OS nasce em Recebida com os serviços e as peças escolhidos, sem reserva e sem orçamento |
| 34 | Abrir uma OS sem nenhum item | A OS nasce em Recebida, sem serviços nem peças |
| 35 | Com 375 px de largura, incluir todos os serviços e todas as peças | "Nenhum outro item disponível no catálogo." e tela sem rolagem horizontal |

## E-mail de status e página do cliente (RF-29, RF-25 e RF-26, ADR 0008)

Os passos usam duas OS dos dados de demonstração: a de Carla Mendes (placa `CDE3F45`, CPF `390.533.447-05`), em diagnóstico, e a da Transportes Rápidos Ltda (placa `FRT5G67`, CNPJ `11.222.333/0001-81`), que aguarda execução. A página do cliente aceita 10 requisições por minuto (RNF-05); se o aviso de muitas consultas aparecer, espere o tempo indicado.

| # | Passo | Resultado esperado |
| :-- | :-- | :-- |
| 36 | Como Mecânico, concluir o orçamento da OS de Carla e abrir o Mailpit | E-mail "Orçamento aguardando aprovação" para `carla@exemplo.com`, com o número da OS, o valor de R$ 165,00 e o link de acompanhamento, sem o CPF |
| 37 | Clicar no link do e-mail | A página do cliente abre com o número da OS preenchido e o cursor no CPF/CNPJ; o endereço traz só o número, depois do `#` |
| 38 | Consultar com o CPF de outro cliente (`529.982.247-25`) e depois com o de Carla | Primeiro, "Não encontramos uma OS com esse número e esse CPF/CNPJ."; depois, Aguardando aprovação, com o mesmo valor do e-mail e os botões de aprovar e rejeitar |
| 39 | Aprovar o orçamento e voltar ao Mailpit | "Orçamento aprovado. Obrigado!" e Aguardando execução, sem os botões de decisão; nenhum e-mail novo |
| 40 | Como Mecânico, iniciar a execução e concluir a manutenção; depois de cada ação, abrir o link do e-mail novo e consultar | E-mails "Serviço em execução", com a estimativa de entrega, e "Veículo pronto para retirada"; a página mostra Em execução e depois Finalizada, sem botões de decisão |
| 41 | Como Gerente, cancelar a OS da Transportes Rápidos com um motivo, abrir o link do e-mail e consultar com o CNPJ | E-mail "Ordem de serviço cancelada" com o motivo; a página mostra Cancelada, sem previsão de entrega e sem botões de decisão |
| 42 | Com 375 px de largura, abrir o link do e-mail e consultar | Formulário e acompanhamento sem rolagem horizontal |

## Execuções

| Data | Commit | Ambiente | Resultado |
| :-- | :-- | :-- | :-- |
| 16/12/2026 | `6b48981` | Docker Compose em banco vazio, com 182 OS em andamento a partir do passo 6, no navegador integrado do Claude (Chromium) | Passos 1 a 23 aprovados. Os cliques e o preenchimento foram feitos por script na página; os cancelamentos do passo 10, por chamadas à API; e a rede lenta do passo 12, por atraso das respostas no script |
| 16/12/2026 | `ae54914` | Docker Compose em banco vazio, com 101 OS em andamento, no navegador integrado do Claude (Chromium) | Passos 24 a 28 aprovados; os passos 1 a 23 não foram repetidos. Os cliques, o preenchimento e as alterações do token foram feitos por script na página, e a rede lenta do passo 27, por atraso da resposta no script |
| 22/12/2026 | Issue #224 | Uvicorn local e PostgreSQL 16 em banco vazio, com os dados de demonstração, no navegador integrado do Claude (Chromium) | Passos 29 a 35 aprovados, e também o 14 e o 15. Os demais não foram repetidos. Os cliques e o preenchimento foram feitos por script na página, e a exclusão do passo 32, por chamada à API |
| 23/12/2026 | Issue #225, sobre o commit `5e75a36` | Docker Compose em banco vazio, com os dados de demonstração e o Mailpit, no navegador integrado do Claude (Chromium) | Passos 36 a 42 aprovados; os passos 1 a 35 não foram repetidos. A consulta "Em execução" do passo 40 foi feita com a OS de Ana Souza, aprovada no balcão pelo Gerente. Os cliques e o preenchimento foram feitos por script na página |
