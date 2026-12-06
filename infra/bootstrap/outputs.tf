output "bucket_name" {
  description = "Nome do bucket S3 criado para o state do Terraform."
  value       = aws_s3_bucket.terraform_state.bucket
}

output "bucket_arn" {
  description = "ARN do bucket S3 do state."
  value       = aws_s3_bucket.terraform_state.arn
}

output "bucket_region" {
  description = "Região do bucket S3 do state."
  value       = aws_s3_bucket.terraform_state.region
}
