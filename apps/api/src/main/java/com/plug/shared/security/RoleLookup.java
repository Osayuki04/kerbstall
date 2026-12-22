package com.plug.shared.security;

import java.util.Set;
import java.util.UUID;

/** Implemented by the identity module. Kept here so security config does not depend on a module. */
public interface RoleLookup {
    Set<String> rolesFor(UUID userId);
}
