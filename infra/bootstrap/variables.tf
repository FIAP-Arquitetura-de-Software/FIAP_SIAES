variable "aws_region" {
  type        = string
  description = "Região AWS onde o bucket do state será criado."
  default     = "us-east-1"
}

variable "bucket_name" {
  type        = string
  description = "Nome globalmente único do bucket S3 que armazenará o state do Terraform."

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$", var.bucket_name))
    error_message = "O nome do bucket deve ter entre 3 e 63 caracteres usando apenas letras minúsculas, números e hífens."
  }
}
