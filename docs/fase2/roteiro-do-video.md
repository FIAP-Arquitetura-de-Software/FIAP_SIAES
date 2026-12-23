# Roteiro do Vídeo da Fase 2

Roteiro do vídeo de demonstração (issue #220). O enunciado pede até **15 minutos** e quatro demonstrações: o deploy da aplicação, a execução do CI/CD, o consumo das APIs e a escalabilidade automática. O roteiro soma **14 min 10 s**, com 50 s de margem.

O `terraform apply` leva cerca de 15 minutos, o `destroy` cerca de 13 e a redução do HPA até 10. Por isso, o ambiente é criado antes da gravação, o `destroy` fica fora do vídeo e a redução das réplicas aparece com um corte.

## Resumo

| Início | Fim | Cena | O que o enunciado pede |
| ---: | ---: | :--- | :--- |
| 0:00 | 0:30 | 1. Abertura | — |
| 0:30 | 2:30 | 2. Arquitetura | Desenho da arquitetura |
| 2:30 | 4:00 | 3. Infraestrutura com o Terraform | Deploy da aplicação |
| 4:00 | 6:30 | 4. CI/CD com a label `deploy` | Execução do CI/CD e deploy |
| 6:30 | 10:00 | 5. APIs e e-mail | Consumo das APIs |
| 10:00 | 13:40 | 6. Escala automática | Escalabilidade automática |
| 13:40 | 14:10 | 7. Encerramento | — |

## Antes de gravar

A sessão do Learner Lab dura cerca de 4 horas. Reserve 1 hora para esta preparação.

### Ambiente

1. Inicie o Learner Lab e atualize no environment `aws` do GitHub os secrets `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` e `AWS_SESSION_TOKEN`.
2. Mude a variável `DEPLOY_HABILITADO` para `true`. Com `false`, o `apply` falha e o CD termina sem implantar.
3. Rode **Actions → Terraform → Run workflow** com `apply` e espere terminar (cerca de 15 min).
4. Rode **Actions → CD → Run workflow** na `main` (cerca de 2 min).
5. Exporte as credenciais do lab no terminal e descubra o endereço novo da API:

   ```bash
   aws eks update-kubeconfig --region us-east-1 --name siaes-eks
   kubectl -n siaes get service api
   ```

6. Grave o endereço, com `http://`, na variável `URL_PUBLICA`. O valor antigo é de um Load Balancer já destruído. O deploy da cena 4 aplica o valor novo, e o link do e-mail fica correto.

### Pull request da cena 4

Reserve um PR **já aprovado e com o CI verde**, com a label `deploy`, e não o mescle antes da gravação. Pode ser um PR só de documentação: o CD publica uma imagem nova, com o SHA do merge como tag, e isso basta para mostrar o deploy.

### Dados e ferramentas

1. No Postman, importe a [collection](../postman/siaes-fase-2.postman_collection.json) e o ambiente [AWS](../postman/aws.postman_environment.json). Preencha a `url`, a `senha_gerente` e a `webhook_api_key`.
2. Execute a collection inteira **duas vezes**. O banco da AWS começa vazio, e assim a listagem da cena 5 já tem OS em outro status para mostrar a prioridade.
3. Abra o Mailpit em um terminal separado e deixe-o rodando. A interface fica em http://localhost:8025:

   ```bash
   kubectl -n siaes port-forward service/mailpit 8025:8025
   ```

4. Prepare o terminal do Locust, na raiz do projeto, com o uv 0.8.22 e `uv sync` feito. Use o Git Bash, o WSL, o Linux ou o macOS. A senha é a do Gerente na AWS, digitada fora da gravação:

   ```bash
   read -rs ADMIN_PASSWORD && export ADMIN_PASSWORD
   export URL_DA_API="http://<endereço do Load Balancer>"
   ```

5. Confira se o HPA mostra a CPU, e não `<unknown>`:

   ```bash
   kubectl -n siaes get hpa api
   ```

### O que não pode aparecer na gravação

- O painel **AWS Details** do lab, os secrets do GitHub e o `.env`.
- Os valores do ambiente do Postman e a resposta do login, que traz o token. Faça o login antes de gravar.
- Notificações, outras abas e o histórico do terminal com credenciais.

Aumente a fonte do terminal e o zoom do navegador antes de começar.

## Cenas

### 1. Abertura (0:00 a 0:30)

**Tela:** início do README no GitHub.

**Fala:** "Este é o SIAES, o sistema de gestão de oficina do nosso grupo. Na Fase 1, entregamos o MVP. Na Fase 2, ele ganhou novas APIs, passou a rodar no Kubernetes, com escala automática, e a infraestrutura e o deploy foram automatizados. Vamos mostrar tudo isso na AWS."

### 2. Arquitetura (0:30 a 2:30)

**Tela:** o [desenho da arquitetura](arquitetura.png) e, nos últimos 40 segundos, o diagrama de componentes do README.

**Fala:**

- "Três tipos de cliente acessam a API: a oficina, com JWT; o cliente, com o número da OS e o documento; e um sistema externo, pelo webhook, com uma chave de API."
- "O Load Balancer distribui as requisições entre os pods da API, no EKS. O HPA mantém de 2 a 6 pods, conforme a CPU e a memória."
- "O banco é um PostgreSQL no RDS, em subnets privadas, e só aceita conexões do cluster. A migration roda em um Job separado, antes da API."
- "A imagem fica no ECR, e o state do Terraform, no S3."
- "No código, usamos uma Clean Architecture leve. O domínio não depende de framework nem de banco, e o CI verifica essa regra em cada pull request."

### 3. Infraestrutura com o Terraform (2:30 a 4:00)

**Tela:** a execução do `apply` no GitHub Actions, o `infra/` no repositório e o terminal.

```bash
kubectl get nodes
kubectl -n siaes get deployments,services,hpa
```

**Fala:**

- "O Terraform cria a rede, o cluster, o banco e o repositório de imagens. O `apply` roda pelo GitHub Actions e leva cerca de 15 minutos, por isso foi executado antes da gravação."
- "O cluster está no ar, com dois nós. Aqui estão a API, o Mailpit, o Load Balancer e o HPA."
- "Para não gastar os créditos do laboratório, o mesmo workflow destrói o ambiente no fim."

### 4. CI/CD com a label `deploy` (4:00 a 6:30)

**Tela:** o PR reservado, a execução do CD e o terminal.

1. Mostre no PR o CI verde, a aprovação e a label `deploy`.
2. Clique em **Merge** e abra a execução do CD, em **Actions**.
3. Acompanhe os passos. O deploy leva de 1 a 2 minutos; corte a espera se passar disso.
4. No terminal, mostre a imagem nova, com o SHA do merge:

   ```bash
   kubectl -n siaes get deployment api -o jsonpath='{.spec.template.spec.containers[0].image}{"\n"}'
   ```

**Fala:**

- "Cada pull request passa pelo CI: lint, regra de dependência entre as camadas, testes com cobertura, análise de segurança, manifestos e imagem Docker."
- "A `main` é protegida: o merge exige o CI verde e a aprovação de outra pessoa. A label `deploy` indica que este merge vai para a AWS."
- "O CD publica a imagem no ECR, atualiza os segredos, roda a migration do banco, aplica os manifestos e espera o rollout. No fim, ele confere a saúde da API pelo endereço público."
- "A imagem em execução é a do commit que acabamos de mesclar."

### 5. APIs e e-mail (6:30 a 10:00)

**Tela:** o Swagger (`/docs`), a pasta "Demonstração" da collection e o Mailpit.

| Início | Ação | Fala |
| ---: | :--- | :--- |
| 6:30 | Mostrar o Swagger | "Todas as rotas estão documentadas no Swagger. Vamos seguir uma OS pela collection." |
| 6:50 | 1. Abrir OS com itens | "A abertura recebe o cliente, o veículo, os serviços e as peças em uma só chamada, e devolve o identificador e o número da OS." |
| 7:25 | 2. Listar OS por prioridade | "A listagem ordena por prioridade de status e, dentro dele, da mais antiga para a mais nova. As finalizadas e entregues ficam fora." |
| 8:00 | 3. Atribuir mecânico e 4. Concluir orçamento | "O mecânico assume a OS e conclui o orçamento, que reserva as peças e congela os preços." |
| 8:35 | Mailpit, com o e-mail do orçamento | "O cliente recebe um e-mail com o valor e o link para acompanhar a OS. O Mailpit só guarda as mensagens da demonstração." |
| 9:05 | 5. Aprovar orçamento pelo webhook | "Um sistema externo informa a aprovação pelo webhook. Se a mesma notificação chegar de novo, nada é duplicado." |
| 9:35 | 6. Consultar OS como cliente | "E o cliente consulta o status, só com o número da OS e o documento." |

### 6. Escala automática (10:00 a 13:40)

**Tela:** dois terminais lado a lado, o HPA à esquerda e o Locust à direita.

1. Às 10:00, comece a acompanhar o HPA:

   ```bash
   kubectl -n siaes get hpa api -w
   ```

2. Às 10:20, dispare a carga:

   ```bash
   uv run locust -f tests/desempenho/locustfile.py --headless --host "$URL_DA_API" \
     --users 50 --spawn-rate 10 --run-time 5m --only-summary
   ```

3. Grave até as réplicas chegarem a 6 e a CPU estabilizar, e corte.
4. Às 13:00, mostre o mesmo terminal cerca de 10 minutos depois do fim da carga, com as réplicas de volta a 2, e os eventos:

   ```bash
   kubectl -n siaes describe hpa api
   ```

**Fala:**

- "O HPA começa com 2 réplicas. Vamos simular 50 usuários com o Locust."
- "A CPU passa da meta de 60%, e o HPA aumenta as réplicas para 4 e depois para 6, o máximo."
- "Com 6 réplicas, a CPU fica perto da meta."
- "Depois da carga, o HPA espera cerca de 5 minutos antes de reduzir, para não oscilar. Aqui, com um corte na gravação, ele já voltou a 2 réplicas, e os eventos mostram cada mudança."

No ensaio de 22/12/2026, a escala de 2 para 6 réplicas levou cerca de 1 minuto. O Locust pode terminar com código de saída 1, porque a carga satura a CPU de propósito e o p95 passa dos 500 ms; isso não é uma falha da demonstração.

### 7. Encerramento (13:40 a 14:10)

**Tela:** a tabela de entregáveis do README.

**Fala:** "Mostramos a infraestrutura criada com o Terraform, o deploy pelo GitHub Actions, as APIs da Fase 2 e a escala automática no Kubernetes. O código, a collection e as instruções estão no repositório. Obrigado."

## Se algo falhar

| Problema | O que fazer |
| :--- | :--- |
| A sessão do lab expirou | Inicie o lab de novo, atualize os 3 secrets da AWS e as credenciais do terminal, e regrave a cena |
| O CD falhou | Leia o log do passo e rode **CD → Run workflow**; para regravar o merge, use outro PR com a label |
| O HPA mostra `<unknown>` | Espere alguns minutos: depois de um deploy, o metrics-server ainda não tem as métricas dos pods novos |
| Não há crédito ou acesso à AWS | Grave as cenas 5 e 6 no [Kubernetes local](../../k8s/README.md#cluster-local-docker-desktop) e mostre as execuções do Terraform e do CD já registradas no GitHub |

## Depois de gravar

1. Rode **Actions → Terraform → Run workflow** com `destroy` e confira se terminou com sucesso (cerca de 13 min).
2. Volte a variável `DEPLOY_HABILITADO` para `false`.
3. Troque a `WEBHOOK_API_KEY`, a `ADMIN_PASSWORD` e a `JWT_SECRET_KEY` no environment `aws`, porque elas trafegaram sem TLS ([ADR 0009](../adr/0009-infraestrutura-aws-learner-lab.md)).
4. Confira se o vídeo tem até 15 minutos e se nenhum segredo aparece, publique-o no YouTube ou no Vimeo como público ou não listado e coloque o link no README (issue #221).

## Ensaio cronometrado

**Pendente.** Preencha com os tempos de um ensaio completo, falado e no ambiente da AWS.

| Cena | Previsto | Ensaio |
| :--- | ---: | ---: |
| 1. Abertura | 0:30 | |
| 2. Arquitetura | 2:00 | |
| 3. Infraestrutura com o Terraform | 1:30 | |
| 4. CI/CD com a label `deploy` | 2:30 | |
| 5. APIs e e-mail | 3:30 | |
| 6. Escala automática | 3:40 | |
| 7. Encerramento | 0:30 | |
| **Total** | **14:10** | |

Data do ensaio: ____. Participantes: ____. Ajustes feitos no roteiro: ____.
