# Plans each environment against a mocked AWS provider, so CI proves the configuration plans
# without cloud credentials. The real plan runs in CI when AWS_DEPLOY_ROLE_ARN is set.

mock_provider "aws" {
  mock_data "aws_availability_zones" {
    defaults = { names = ["eu-west-2a", "eu-west-2b", "eu-west-2c"] }
  }
  mock_data "aws_iam_policy_document" {
    defaults = { json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}" }
  }
  mock_data "aws_iam_openid_connect_provider" {
    defaults = { arn = "arn:aws:iam::000000000000:oidc-provider/token.actions.githubusercontent.com" }
  }
  mock_resource "aws_iam_role" {
    defaults = { arn = "arn:aws:iam::000000000000:role/mock" }
  }
  mock_resource "aws_secretsmanager_secret" {
    defaults = { arn = "arn:aws:secretsmanager:eu-west-2:000000000000:secret:plug/mock" }
  }
  mock_resource "aws_ecr_repository" {
    defaults = { arn = "arn:aws:ecr:eu-west-2:000000000000:repository/plug", repository_url = "000000000000.dkr.ecr.eu-west-2.amazonaws.com/plug" }
  }
  mock_resource "aws_cloudwatch_log_group" {
    defaults = { arn = "arn:aws:logs:eu-west-2:000000000000:log-group:/plug" }
  }
  mock_resource "aws_lb" {
    defaults = { arn = "arn:aws:elasticloadbalancing:eu-west-2:000000000000:loadbalancer/app/plug/1", arn_suffix = "app/plug/1", dns_name = "plug.elb.amazonaws.com" }
  }
  mock_resource "aws_lb_target_group" {
    defaults = { arn = "arn:aws:elasticloadbalancing:eu-west-2:000000000000:targetgroup/plug/1", arn_suffix = "targetgroup/plug/1" }
  }
  mock_resource "aws_lb_listener" {
    defaults = { arn = "arn:aws:elasticloadbalancing:eu-west-2:000000000000:listener/app/plug/1/1" }
  }
  mock_resource "aws_sns_topic" {
    defaults = { arn = "arn:aws:sns:eu-west-2:000000000000:plug-alarms" }
  }
  mock_resource "aws_ecs_task_definition" {
    defaults = { arn = "arn:aws:ecs:eu-west-2:000000000000:task-definition/plug:1" }
  }
}

run "staging_plans" {
  command = plan
  variables {
    environment       = "staging"
    api_domain        = "api.staging.kerbstall.com"
    certificate_arn   = "arn:aws:acm:eu-west-2:000000000000:certificate/staging"
    public_web_url    = "https://staging.kerbstall.com"
    github_repository = "Osayuki04/kerbstall"
  }
  assert {
    condition     = aws_elasticache_replication_group.redis.num_cache_clusters == 1
    error_message = "staging runs one Redis node"
  }
  assert {
    condition     = length(aws_subnet.private) == 2
    error_message = "two private subnets across two zones"
  }
  assert {
    condition     = aws_ecs_service.api.deployment_circuit_breaker[0].rollback
    error_message = "a failed deploy must roll back on its own"
  }
}

run "production_plans" {
  command = plan
  variables {
    environment       = "production"
    api_domain        = "api.kerbstall.com"
    certificate_arn   = "arn:aws:acm:eu-west-2:000000000000:certificate/production"
    public_web_url    = "https://kerbstall.com"
    github_repository = "Osayuki04/kerbstall"
    api_min_count     = 2
  }
  assert {
    condition     = aws_elasticache_replication_group.redis.automatic_failover_enabled
    error_message = "production Redis fails over"
  }
  assert {
    condition     = !aws_ecs_service.api.enable_execute_command
    error_message = "no shell into production tasks"
  }
  assert {
    condition     = aws_secretsmanager_secret.api.recovery_window_in_days == 30
    error_message = "production secrets keep a 30-day recovery window"
  }
}
