package com.plug.shared.spi;

import java.util.UUID;

/**
 * Facts about a customer's relationship with a business, answered by the module that owns them (booking and
 * ordering count visits, marketplace knows followers). Lets promotions check code audiences without reading
 * other modules' tables.
 */
public interface CustomerRelationship {
    /** Completed or confirmed visits / orders with this business. */
    default int visits(UUID businessId, UUID customerId) { return 0; }

    default boolean follows(UUID businessId, UUID customerId) { return false; }
}
