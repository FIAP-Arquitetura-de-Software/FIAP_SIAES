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
