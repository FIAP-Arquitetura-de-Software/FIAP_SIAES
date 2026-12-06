variable "project_name" {
  type        = string
  description = "Nome do projeto usado como prefixo e tag nos recursos AWS."
  default     = "siaes"
}

variable "aws_region" {
  type        = string
  description = "Região AWS onde a infraestrutura será provisionada."
  default     = "us-east-1"
}

variable "vpc_cidr" {
  type        = string
  description = "Bloco CIDR da VPC."
  default     = "10.0.0.0/16"
}

variable "availability_zones" {
  type        = list(string)
  description = "Zonas de disponibilidade usadas pelas subnets públicas e privadas."
  default     = ["us-east-1a", "us-east-1b"]
}

variable "public_subnet_cidrs" {
  type        = list(string)
  description = "Blocos CIDR das 2 subnets públicas (nós do EKS e LoadBalancer)."
  default     = ["10.0.1.0/24", "10.0.2.0/24"]
}

variable "private_subnet_cidrs" {
  type        = list(string)
  description = "Blocos CIDR das 2 subnets privadas (RDS PostgreSQL, sem rota para a internet)."
  default     = ["10.0.11.0/24", "10.0.12.0/24"]
}

variable "lab_role_name" {
  type        = string
  description = "Nome da role pré-existente do AWS Academy Learner Lab usada pelo cluster e pelos nós."
  default     = "LabRole"
}

variable "eks_version" {
  type        = string
  description = "Versão fixada do Kubernetes no cluster EKS."
  default     = "1.31"
}

variable "eks_node_instance_type" {
  type        = string
  description = "Tipo de instância EC2 do node group gerenciado do EKS."
  default     = "t3.medium"
}

variable "eks_desired_size" {
  type        = number
  description = "Quantidade desejada de nós no node group do EKS."
  default     = 2
}

variable "eks_min_size" {
  type        = number
  description = "Quantidade mínima de nós no node group do EKS."
  default     = 2
}

variable "eks_max_size" {
  type        = number
  description = "Quantidade máxima de nós no node group do EKS."
  default     = 3
}

variable "rds_engine_version" {
  type        = string
  description = "Versão do PostgreSQL no RDS."
  default     = "16"
}

variable "rds_instance_class" {
  type        = string
  description = "Classe da instância RDS."
  default     = "db.t3.micro"
}

variable "rds_allocated_storage" {
  type        = number
  description = "Armazenamento alocado em GB para o RDS."
  default     = 20
}

variable "rds_db_name" {
  type        = string
  description = "Nome do banco de dados inicial criado no RDS."
  default     = "siaes"
}

variable "rds_username" {
  type        = string
  description = "Usuário administrador do PostgreSQL no RDS."
  default     = "siaes"
}

variable "rds_password" {
  type        = string
  description = "Senha do PostgreSQL no RDS (informada por variável sensível/Secret)."
  sensitive   = true
}

variable "ecr_repository_name" {
  type        = string
  description = "Nome do repositório ECR para a imagem da aplicação."
  default     = "siaes"
}
