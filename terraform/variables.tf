variable "aws_region" {
  description = "AWS region to deploy into"
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Prefix used in resource names"
  type        = string
  default     = "task-manager"
}

variable "instance_type" {
  description = "EC2 size (t3.micro is free-tier eligible)"
  type        = string
  default     = "t3.micro"
}

variable "public_key_path" {
  description = "Path to your SSH public key"
  type        = string
  default     = "~/.ssh/id_rsa.pub"
}

variable "private_key_path" {
  description = "Path to the matching SSH private key (written into the Ansible inventory)"
  type        = string
  default     = "~/.ssh/id_rsa"
}

variable "my_ip_cidr" {
  description = "Your public IP in CIDR form, allowed to SSH (e.g. 203.0.113.5/32)"
  type        = string
  default     = "0.0.0.0/0"
}
