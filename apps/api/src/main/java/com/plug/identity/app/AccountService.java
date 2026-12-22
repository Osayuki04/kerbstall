package com.plug.identity.app;

import com.plug.shared.gdpr.PersonalDataContributor;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** GDPR export and account deletion, across every module that holds personal data. */
@Service
public class AccountService {
    private static final Logger log = LoggerFactory.getLogger(AccountService.class);
    private final List<PersonalDataContributor> contributors;

    public AccountService(List<PersonalDataContributor> contributors) { this.contributors = contributors; }

    public Map<String, Object> export(UUID userId) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("exportedAt", Instant.now());
        out.put("userId", userId);
        for (PersonalDataContributor c : contributors) out.put(c.section(), c.export(userId));
        return out;
    }

    @Transactional
    public void delete(UUID userId) {
        for (PersonalDataContributor c : contributors) c.erase(userId);
        log.info("Account erased across {} modules", contributors.size());
    }
}
