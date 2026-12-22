terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.80" }
  }
  # State lives in S3 with native locking. Pick the environment at init:
  #   terraform init -backend-config=envs/staging.s3.tfbackend
  backend "s3" {}
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { app = "plug", environment = var.environment, managed_by = "terraform" }
  }
}
