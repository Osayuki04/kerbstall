package com.plug.site.app;

import java.util.List;

/** Custom domains for booking sites (Cloudflare for SaaS custom hostnames in production). */
public interface DomainProvider {
    /** A DNS record the owner must add at their registrar. */
    record DnsRecord(String type, String name, String value, String purpose) {}

    /** status: pending, active or failed. */
    record Hostname(String id, String hostname, String status, List<DnsRecord> records, String error) {}

    Hostname create(String hostname);

    Hostname get(String id);

    void delete(String id);
}
