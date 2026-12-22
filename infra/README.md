# Infraestrutura AWS (Terraform)

Configuração da infraestrutura do SIAES na AWS Academy Learner Lab (região `us-east-1`), conforme os ADRs [0009](../docs/adr/0009-infraestrutura-aws-learner-lab.md) e [0010](../docs/adr/0010-terraform-state-e-execucao.md).

## Pré-requisitos

- **Terraform** `>= 1.10` (necessário para o lock nativo em S3 com `use_lockfile = true`)
- **AWS CLI** v2
- **kubectl**
- Sessão ativa do **AWS Academy Learner Lab** com as credenciais temporárias exportadas no terminal:

```bash
export AWS_ACCESS_KEY_ID="..."
export AWS_SECRET_ACCESS_KEY="..."
export AWS_SESSION_TOKEN="..."
export AWS_DEFAULT_REGION="us-east-1"
```

---

## Recursos provisionados

| Arquivo | Recursos | Descrição |
| :--- | :--- | :--- |
| `bootstrap/` | `aws_s3_bucket` (versionado, AES256, privado) | Configurado com state local; cria o bucket que guarda o state principal. Executado uma vez por conta do lab. |
| `vpc.tf` | VPC, IGW, 2 subnets públicas, 2 privadas, route tables | Subnets públicas em 2 AZs (`us-east-1a`, `us-east-1b`) para os nós do EKS e `LoadBalancer`; subnets privadas sem rota para a internet e **sem NAT Gateway** para o RDS. |
| `eks.tf` | Cluster EKS (`1.36`), node group (`t3.medium`, 2–3 nós), addon `metrics-server` | Usa a `LabRole` pré-existente do Learner Lab para o control plane e para os nós. |
| `rds.tf` | RDS PostgreSQL `16` (`db.t3.micro`, single-AZ), subnet group privado, security group | `publicly_accessible = false`, armazenamento criptografado, `skip_final_snapshot = true` e acesso na porta `5432` restrito ao security group do cluster EKS. |
| `ecr.tf` | Repositório ECR `siaes` + lifecycle policy | `scan_on_push = true`, `force_delete = true` (permite `destroy` mesmo com imagens) e retenção das 10 imagens mais recentes. |

---

## Variáveis (`variables.tf`)

| Variável | Padrão | Sensível | Descrição |
| :--- | :--- | :--- | :--- |
| `project_name` | `"siaes"` | Não | Prefixo e tag dos recursos |
| `aws_region` | `"us-east-1"` | Não | Região AWS |
| `vpc_cidr` | `"10.0.0.0/16"` | Não | CIDR da VPC |
| `availability_zones` | `["us-east-1a", "us-east-1b"]` | Não | Zonas de disponibilidade |
| `public_subnet_cidrs` | `["10.0.1.0/24", "10.0.2.0/24"]` | Não | CIDRs das subnets públicas |
| `private_subnet_cidrs` | `["10.0.11.0/24", "10.0.12.0/24"]` | Não | CIDRs das subnets privadas |
| `lab_role_name` | `"LabRole"` | Não | Role do Learner Lab para EKS |
| `eks_version` | `"1.36"` | Não | Versão fixada do Kubernetes |
| `eks_node_instance_type` | `"t3.medium"` | Não | Tipo das instâncias dos nós |
| `eks_desired_size` | `2` | Não | Nós desejados no node group |
| `eks_min_size` | `2` | Não | Mínimo de nós no node group |
| `eks_max_size` | `3` | Não | Máximo de nós no node group |
| `rds_engine_version` | `"16"` | Não | Versão do PostgreSQL |
| `rds_instance_class` | `"db.t3.micro"` | Não | Classe da instância RDS |
| `rds_allocated_storage` | `20` | Não | Disco do RDS em GB |
| `rds_db_name` | `"siaes"` | Não | Nome do banco inicial |
| `rds_username` | `"siaes"` | Não | Usuário administrador do banco |
| `rds_password` | *(obrigatória)* | **Sim** | Senha do PostgreSQL (informar via `TF_VAR_rds_password`) |
| `ecr_repository_name` | `"siaes"` | Não | Nome do repositório ECR |

## Outputs (`outputs.tf`)

- `vpc_id`, `public_subnet_ids`, `private_subnet_ids`
- `eks_cluster_name`, `eks_cluster_endpoint`, `eks_cluster_security_group_id`
- `rds_endpoint`, `rds_address`, `rds_port`
- `ecr_repository_url`

---

## Custo estimado por hora (~US$ 0,23/h)

| Componente | Custo aproximado |
| :--- | :--- |
| EKS control plane | ~US$ 0,10/h |
| 2x EC2 `t3.medium` (node group) | ~US$ 0,083/h |
| RDS `db.t3.micro` (single-AZ) | ~US$ 0,017/h |
| Service `LoadBalancer` (quando a API estiver publicada) | ~US$ 0,025/h |
| **Total estimado com o ambiente ligado** | **~US$ 0,23/h (~US$ 5,50/dia)** |

---

## Como criar o ambiente

### 1. Bootstrap do bucket S3 (apenas na primeira vez por conta do lab)

```bash
cd infra/bootstrap
terraform init
terraform apply -var="bucket_name=siaes-tfstate-<seu-identificador>"
```

Guarde o nome do bucket criado (`bucket_name`).

### 2. Provisionamento da infraestrutura principal

```bash
cd infra
export TF_VAR_rds_password="uma-senha-forte-aqui"

terraform init -backend-config="bucket=siaes-tfstate-<seu-identificador>"
terraform plan
terraform apply
```

> A criação do cluster EKS e do RDS leva cerca de 15 a 20 minutos.

### 3. Configurar o `kubectl` e validar o cluster

```bash
aws eks update-kubeconfig --region us-east-1 --name siaes-eks
kubectl get nodes
kubectl top nodes
```

### 4. Alternativa: executar pela pipeline (GitHub Actions)

O workflow [`terraform.yml`](../.github/workflows/terraform.yml) (PR #258) executa o `apply` e o `destroy` sem Terraform instalado na máquina. Antes de usá-lo:

1. Crie o bucket de state com o passo 1 (o workflow não faz o bootstrap).
2. No environment `aws` do repositório, mantenha atualizados os secrets `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN` (mudam a cada sessão do lab) e `POSTGRES_PASSWORD`.
3. No mesmo environment, defina as variáveis `TF_STATE_BUCKET` (nome do bucket) e `DEPLOY_HABILITADO` (`true`).

Depois, em **Actions → Terraform → Run workflow**, escolha `apply` ou `destroy`. O botão só aparece quando o workflow está na branch `main`.

---

## Roteiro de `destroy` (obrigatório ao fim de cada sessão)

Para evitar consumo de créditos do Learner Lab, destrua o ambiente ao encerrar a sessão de trabalho:

1. **Remover recursos do Kubernetes que criam Load Balancers na AWS** (se a aplicação já tiver sido implantada no cluster), evitando que ENIs/Load Balancers órfãos travem a exclusão da VPC. Execute a partir da **raiz do repositório**:

```bash
kubectl delete -k k8s/overlays/aws --ignore-not-found
```

A AWS pode levar de 1 a 2 minutos ou mais para remover o Load Balancer. Só siga para o passo 2 quando `kubectl get svc -n siaes` não listar mais nenhum Service. Faça isso também antes de rodar o `destroy` pela pipeline.

2. **Destruir a infraestrutura pelo Terraform:**

```bash
cd infra
export TF_VAR_rds_password="uma-senha-forte-aqui"
terraform destroy
```

3. Confirme digitando `yes` e verifique no output que todos os recursos foram destruídos.

> **Nota:** o bucket de state criado em `infra/bootstrap/` não precisa ser destruído entre sessões (ele armazena o histórico do state sem custo relevante enquanto vazio/pequeno). Só execute `terraform destroy` dentro de `infra/bootstrap/` se for encerrar definitivamente a conta do lab (após esvaziar as versões do bucket no S3).
