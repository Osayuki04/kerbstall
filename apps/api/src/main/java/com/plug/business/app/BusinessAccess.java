package com.plug.business.app;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.plug.business.domain.Business;
import com.plug.business.domain.BusinessRepository;
import com.plug.business.domain.Staff;
import com.plug.business.domain.StaffRepository;
import com.plug.shared.security.CurrentUser;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Business-scoped authorisation, used on every business endpoint:
 * {@code @PreAuthorize("@access.can(#businessId, 'edit_services')")}.
 * Owners can do everything; staff need the named permission; admins can read and act on any business.
 */
@Component("access")
public class BusinessAccess {
    public static final String MEMBER = "member";

    private final BusinessRepository businesses;
    private final StaffRepository staff;
    private final Cache<String, Optional<Staff>> cache = Caffeine.newBuilder().expireAfterWrite(Duration.ofSeconds(20)).maximumSize(20_000).build();

    public BusinessAccess(BusinessRepository businesses, StaffRepository staff) {
        this.businesses = businesses;
        this.staff = staff;
    }

    /** @param permission one of own_calendar, all_bookings, payouts, edit_services, "member" (any active staff) or "owner". */
    public boolean can(UUID businessId, String permission) {
        if (businessId == null) return false;
        if (CurrentUser.hasRole("admin")) return true;
        Optional<UUID> user = CurrentUser.optionalId();
        if (user.isEmpty()) return false;
        Optional<Staff> member = membership(businessId, user.get());
        if (member.isEmpty()) {
            // Owner without a staff row (should not happen, but never lock an owner out).
            return businesses.findById(businessId).map(b -> b.ownerId.equals(user.get())).orElse(false);
        }
        Staff s = member.get();
        if (!s.active) return false;
        if ("owner".equals(permission)) return s.role == Staff.Role.owner;
        if (MEMBER.equals(permission)) return true;
        if (s.role == Staff.Role.manager && !"payouts".equals(permission)) return true;
        return s.can(permission);
    }

    /** The signed-in user's staff id in this business, if any. Used to limit "own_calendar" staff to their own bookings. */
    public Optional<UUID> staffId(UUID businessId) {
        return CurrentUser.optionalId().flatMap(u -> membership(businessId, u)).map(s -> s.id);
    }

    /** True when the user may see every booking, not just their own. */
    public boolean seesAllBookings(UUID businessId) {
        return can(businessId, "all_bookings");
    }

    public void evict(UUID businessId, UUID userId) { cache.invalidate(businessId + ":" + userId); }

    private Optional<Staff> membership(UUID businessId, UUID userId) {
        return cache.get(businessId + ":" + userId, k -> staff.findByBusinessIdAndUserId(businessId, userId));
    }

    boolean isOwner(Business b) { return CurrentUser.optionalId().map(b.ownerId::equals).orElse(false); }
}
