output "alb_dns_name" {
  description = "Point the api_domain CNAME at this (Cloudflare DNS, proxied off so ACM and the ALB see real TLS)."
  value       = aws_lb.api.dns_name
}

output "ecr_repository_url" {
  value = aws_ecr_repository.api.repository_url
}

output "cluster" {
  value = aws_ecs_cluster.main.name
}

output "service" {
  value = aws_ecs_service.api.name
}

output "api_task_family" {
  value = aws_ecs_task_definition.api.family
}

output "migrate_task_family" {
  value = aws_ecs_task_definition.migrate.family
}

output "private_subnets" {
  value = aws_subnet.private[*].id
}

output "api_security_group" {
  value = aws_security_group.api.id
}

output "api_secret_name" {
  value = aws_secretsmanager_secret.api.name
}

output "deploy_role_arn" {
  description = "Set as the AWS_DEPLOY_ROLE_ARN variable on the matching GitHub environment."
  value       = aws_iam_role.deploy.arn
}

output "nat_ip" {
  description = "Outbound IP of the API, for providers that allow-list callers."
  value       = aws_eip.nat.public_ip
}
