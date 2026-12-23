package com.plug.site.infra;

import com.plug.site.app.DomainProvider;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Local and test stand-in for Cloudflare, stateless (the id carries the hostname). A domain turns active on the first status check, except names under
 * {@code .invalid}, which fail, and names under {@code .pending.test}, which stay pending.
 */
@Component
@Profile("fake-domains")
public class FakeDomains implements DomainProvider {
    private static List<DnsRecord> records(String hostname) {
        return List.of(new DnsRecord("CNAME", hostname, "sites.kerbstall.com", "Points your domain at Kerbstall"),
            new DnsRecord("TXT", "_cf-custom-hostname." + hostname, "fake-ownership-token", "Proves you own the domain"));
    }

    @Override
    public Hostname create(String hostname) {
        String id = "fake:" + hostname;
        return new Hostname(id, hostname, "pending", records(hostname), null);
    }

    @Override
    public Hostname get(String id) {
        String hostname = id.startsWith("fake:") ? id.substring(5) : "unknown.invalid";
        if (hostname.endsWith(".invalid")) return new Hostname(id, hostname, "failed", records(hostname), "DNS records not found");
        if (hostname.endsWith(".pending.test")) return new Hostname(id, hostname, "pending", records(hostname), null);
        return new Hostname(id, hostname, "active", records(hostname), null);
    }

    @Override
    public void delete(String id) { /* nothing held */ }
}
