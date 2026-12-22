package com.plug.shared.gdpr;

import java.util.Map;
import java.util.UUID;

/**
 * Each module that stores personal data implements this, so GDPR export and account deletion cover every module
 * without one module reading another's tables.
 */
public interface PersonalDataContributor {
    /** Section name in the export file, e.g. "bookings". */
    String section();

    /** Everything this module holds about the user. */
    Object export(UUID userId);

    /** Remove or anonymise the user's data. Records needed for tax or disputes are anonymised, not deleted. */
    void erase(UUID userId);

    static Map<String, Object> section(String name, Object data) { return Map.of(name, data); }
}
