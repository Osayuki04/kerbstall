variable "environment" {
  description = "staging or production"
  type        = string
  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "environment must be staging or production"
  }
}

variable "region" {
  type    = string
  default = "eu-west-2" # London: closest to the first customers, and UK data residency
}

variable "vpc_cidr" {
  type    = string
  default = "10.40.0.0/16"
}

variable "api_domain" {
  description = "Hostname the API is served on, e.g. api.staging.kerbstall.com. DNS is on Cloudflare: point a CNAME at alb_dns_name."
  type        = string
}

variable "certificate_arn" {
  description = "ACM certificate for api_domain in this region (validated through Cloudflare DNS)."
  type        = string
}

variable "image_tag" {
  description = "API image tag to run. The deploy workflow passes the commit SHA."
  type        = string
  default     = "latest"
}

variable "api_cpu" {
  type    = number
  default = 512
}

variable "api_memory" {
  type    = number
  default = 1024
}

variable "api_min_count" {
  type    = number
  default = 1
}

variable "api_max_count" {
  type    = number
  default = 4
}

variable "redis_node_type" {
  type    = string
  default = "cache.t4g.micro"
}

variable "spring_profiles" {
  description = "Spring profiles for the API. Staging may add fake-* profiles for providers whose keys are not ready."
  type        = string
  default     = "prod"
}

variable "public_web_url" {
  type = string
}

variable "github_repository" {
  description = "owner/name of the GitHub repository allowed to deploy through OIDC"
  type        = string
}

variable "alarm_email" {
  description = "Where CloudWatch alarms are sent. Empty: no email subscription."
  type        = string
  default     = ""
}
