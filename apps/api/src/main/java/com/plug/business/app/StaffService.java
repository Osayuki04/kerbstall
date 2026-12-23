package com.plug.business.app;

import com.plug.business.domain.Business;
import com.plug.business.domain.BusinessRepository;
import com.plug.business.domain.Staff;
import com.plug.business.domain.StaffInvite;
import com.plug.business.domain.StaffInviteRepository;
import com.plug.business.domain.StaffRepository;
import com.plug.identity.app.UserService;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Team members, permissions and invites (B41). */
@Service
public class StaffService {
    private static final SecureRandom RANDOM = new SecureRandom();

    public record StaffView(UUID id, UUID userId, String displayName, String title, String initials, String role, String accessLabel,
                            Map<String, Boolean> permissions, List<UUID> services, UUID locationId, String colour, boolean active,
                            boolean invitePending) {}

    public record Invite(String displayName, String phone, String email, String role, Map<String, Boolean> permissions,
                         List<UUID> services, UUID locationId, String title) {}

    public record StaffUpdate(String displayName, String role, Map<String, Boolean> permissions, List<UUID> services,
                              UUID locationId, String colour, Boolean active, String title) {}

    private final StaffRepository staff;
    private final StaffInviteRepository invites;
    private final BusinessRepository businesses;
    private final UserService users;
    private final ApplicationEventPublisher events;
    private final BusinessAccess access;
    private final String webUrl;

    public StaffService(StaffRepository staff, StaffInviteRepository invites, BusinessRepository businesses, UserService users,
                        ApplicationEventPublisher events, BusinessAccess access, @Value("${plug.public-web-url}") String webUrl) {
        this.staff = staff;
        this.invites = invites;
        this.businesses = businesses;
        this.users = users;
        this.events = events;
        this.access = access;
        this.webUrl = webUrl;
    }

    public List<StaffView> list(UUID businessId) {
        return staff.findByBusinessIdOrderByCreatedAtAsc(businessId).stream().map(this::view).toList();
    }

    @Transactional
    public StaffView invite(UUID businessId, Invite in) {
        Business b = businesses.findById(businessId).orElseThrow(() -> ApiException.notFound("Business"));
        if (staff.countByBusinessIdAndActiveTrue(businessId) >= 1 && b.plan != Business.Plan.pro) {
            throw ApiException.unprocessable("pro-required", "Adding team members needs Kerbstall Pro");
        }
        if (in.phone() == null && in.email() == null) throw ApiException.badRequest("contact-required", "Add a phone number or email");
        Staff s = new Staff();
        s.businessId = businessId;
        s.displayName = in.displayName();
        s.title = blankToNull(in.title());
        s.role = in.role() == null ? Staff.Role.staff : Staff.Role.valueOf(in.role());
        if (s.role == Staff.Role.owner) throw ApiException.badRequest("bad-role", "There is only one owner");
        s.permissions = permissions(in.permissions());
        s.services = in.services() == null ? new ArrayList<>() : new ArrayList<>(in.services());
        s.locationId = in.locationId();
        staff.save(s);

        StaffInvite inv = new StaffInvite();
        inv.staffId = s.id;
        inv.phone = in.phone();
        inv.email = in.email();
        byte[] bytes = new byte[24];
        RANDOM.nextBytes(bytes);
        inv.token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        inv.expiresAt = Instant.now().plus(Duration.ofDays(7));
        invites.save(inv);
        events.publishEvent(new Events.StaffInvited(s.id, businessId, b.name, in.phone(), in.email(), webUrl + "/join/" + inv.token));
        return view(s);
    }

    /** What the invite page shows before someone signs in: who invited them, and whether the link still works. */
    public record InvitePreview(UUID businessId, String businessName, String businessLogoUrl, String displayName, String role, String title,
                                String status) {}

    public InvitePreview preview(String token) {
        StaffInvite inv = invites.findByToken(token).orElseThrow(() -> ApiException.notFound("Invite"));
        Staff s = staff.findById(inv.staffId).orElseThrow(() -> ApiException.notFound("Invite"));
        Business b = businesses.findById(s.businessId).orElseThrow(() -> ApiException.notFound("Invite"));
        String status = inv.acceptedAt != null ? "used" : inv.expiresAt.isBefore(Instant.now()) ? "expired" : "open";
        return new InvitePreview(b.id, b.name, b.logoUrl, s.displayName, s.role.name(), s.title, status);
    }

    @Transactional
    public StaffView accept(String token) {
        StaffInvite inv = invites.findByToken(token).orElseThrow(() -> ApiException.notFound("Invite"));
        if (inv.acceptedAt != null) throw ApiException.conflict("invite-used", "This invite was already used");
        if (inv.expiresAt.isBefore(Instant.now())) throw ApiException.unprocessable("invite-expired", "This invite has expired. Ask for a new one.");
        var me = users.ensureCurrent();
        Staff s = staff.findById(inv.staffId).orElseThrow(() -> ApiException.notFound("Invite"));
        if (staff.findByBusinessIdAndUserId(s.businessId, me.id()).isPresent()) {
            throw ApiException.conflict("already-member", "You are already on this team");
        }
        s.userId = me.id();
        if (me.name() != null && (s.displayName == null || s.displayName.isBlank())) s.displayName = me.name();
        inv.acceptedAt = Instant.now();
        users.addRole(me.id(), "staff");
        access.evict(s.businessId, me.id());
        return view(s);
    }

    @Transactional
    public StaffView update(UUID businessId, UUID staffId, StaffUpdate u) {
        Staff s = staff.findById(staffId).filter(x -> x.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Staff member"));
        if (u.displayName() != null) s.displayName = u.displayName();
        if (u.title() != null) s.title = blankToNull(u.title());
        if (s.role != Staff.Role.owner) {
            if (u.role() != null) {
                Staff.Role r = Staff.Role.valueOf(u.role());
                if (r == Staff.Role.owner) throw ApiException.badRequest("bad-role", "There is only one owner");
                s.role = r;
            }
            if (u.permissions() != null) s.permissions = permissions(u.permissions());
            if (u.active() != null) s.active = u.active();
        }
        if (u.services() != null) s.services = new ArrayList<>(u.services());
        if (u.locationId() != null) s.locationId = u.locationId();
        if (u.colour() != null) s.colour = u.colour();
        if (s.userId != null) access.evict(businessId, s.userId);
        return view(s);
    }

    private static Map<String, Boolean> permissions(Map<String, Boolean> in) {
        Map<String, Boolean> p = new HashMap<>(Map.of("own_calendar", true, "all_bookings", false, "payouts", false, "edit_services", false));
        if (in != null) in.forEach((k, v) -> {
            if (!Staff.PERMISSIONS.contains(k)) throw ApiException.badRequest("bad-permission", "Unknown permission " + k);
            p.put(k, Boolean.TRUE.equals(v));
        });
        return p;
    }

    private StaffView view(Staff s) {
        return new StaffView(s.id, s.userId, s.displayName, s.title, com.plug.shared.text.Names.initials(s.displayName), s.role.name(),
            accessLabel(s), s.permissions, s.services, s.locationId, s.colour, s.active, s.userId == null);
    }

    /** "all services", "own calendar", "all bookings · payouts" for the B41 list. */
    static String accessLabel(Staff s) {
        if (s.role == Staff.Role.owner) return "all services";
        if (s.role == Staff.Role.manager) return "manager";
        List<String> parts = new ArrayList<>();
        parts.add(Boolean.TRUE.equals(s.permissions.get("all_bookings")) ? "all bookings" : "own calendar");
        if (Boolean.TRUE.equals(s.permissions.get("payouts"))) parts.add("payouts");
        if (Boolean.TRUE.equals(s.permissions.get("edit_services"))) parts.add("edits services");
        return String.join(" · ", parts);
    }

    private static String blankToNull(String v) {
        if (v == null || v.isBlank()) return null;
        if (v.strip().length() > 40) throw ApiException.badRequest("title-too-long", "Keep the job title under 40 characters");
        return v.strip();
    }
}
