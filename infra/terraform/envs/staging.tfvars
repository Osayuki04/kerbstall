environment       = "staging"
api_domain        = "api.staging.plug.to"
certificate_arn   = "arn:aws:acm:eu-west-2:000000000000:certificate/replace-with-staging-certificate"
public_web_url    = "https://staging.plug.to"
github_repository = "Osayuki04/plug"
api_min_count     = 1
api_max_count     = 2
# Staging runs real providers in test mode. Add fake-* profiles here for any whose keys are not issued yet.
spring_profiles = "prod"
