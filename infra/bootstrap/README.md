# Bootstrap do state do Terraform (ADR 0010)

Configuração isolada com **state local** responsável apenas por criar o bucket S3 que armazenará o state principal do Terraform em `infra/` (com versionamento habilitado, criptografia padrão AES256 e bloqueio total de acesso público).

## Quando executar

Executar **uma única vez** por conta/lab da AWS Academy Learner Lab antes de inicializar `infra/`.

## Como executar

1. Exporte as credenciais temporárias da sessão do Learner Lab (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`).
2. Inicialize e aplique informando um nome de bucket globalmente único:

```bash
cd infra/bootstrap
terraform init
terraform apply -var="bucket_name=siaes-tfstate-<sua-conta>"
```

3. Informe o `bucket_name` retornado na inicialização de `infra/`, sem gravá-lo em arquivo versionado:

```bash
cd ../
terraform init -backend-config="bucket=<bucket_name>"
```

## No AWS Academy Learner Lab

A política da organização do Learner Lab (SCP) nega `s3:GetBucketObjectLockConfiguration`. O `terraform apply` cria o bucket, mas falha em seguida, quando o provider lê essa configuração (`AccessDenied`), e as outras três configurações não chegam a ser criadas. Nesse caso, configure o bucket pela AWS CLI, com os mesmos itens do `main.tf` (`$BUCKET` é o nome do bucket):

```bash
aws s3api head-bucket --bucket "$BUCKET" || aws s3api create-bucket --bucket "$BUCKET" --region us-east-1

aws s3api put-bucket-versioning --bucket "$BUCKET" \
  --versioning-configuration Status=Enabled

aws s3api put-bucket-encryption --bucket "$BUCKET" \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'

aws s3api put-public-access-block --bucket "$BUCKET" \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
```

Depois, siga o passo 3. O registro do ensaio está em [`docs/evidencias/aws.md`](../../docs/evidencias/aws.md).
