package com.plug.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.admin.app.AdminService;
import com.plug.booking.app.BookingService;
import com.plug.marketplace.app.ReportService;
import com.plug.shared.error.ApiException;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class AdminTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired AdminService admin;
    @Autowired ReportService reports;
    @Autowired BookingService bookings;

    @Test
    void verificationDecisionsAreAuditedAndNeedReasonsWhenNotApproved() {
        var shop = fx.liveBusiness("service");
        UUID adminId = fx.customer();
        UUID v = fx.jdbc().sql("""
            INSERT INTO verification (user_id, business_id, type, status, provider, documents)
            VALUES (?, ?, 'licence', 'pending', 'manual', '{}') RETURNING id""").params(shop.ownerId(), shop.businessId()).query(UUID.class).single();
        assertThat(admin.queue()).extracting(q -> q.verification().id()).contains(v);

        assertThatThrownBy(() -> admin.decide(adminId, v, "rejected", " ")).isInstanceOf(ApiException.class);
        assertThat(admin.decide(adminId, v, "needs_info", "The photo of the licence is blurry").status()).isEqualTo("needs_info");
        assertThat(admin.audit(v)).extracting(AdminService.AuditEntry::action).containsExactly("verification.needs_info");
    }

    @Test
    void reportCanSuspendABusinessWhichStopsBookingsUntilReinstated() {
        var shop = fx.liveBusiness("service");
        UUID service = fx.service(shop.businessId(), 60, 0, 0);
        UUID adminId = fx.customer();
        var report = reports.report(fx.customer(), "business", shop.businessId(), "scam", "Took a deposit and never replied");

        admin.resolve(adminId, report.id(), "suspend_business", "Deposits taken without bookings");
        assertThat(admin.businesses("suspended", null)).extracting(AdminService.BusinessRow::id).contains(shop.businessId());
        assertThatThrownBy(() -> bookings.book(new BookingService.BookRequest(fx.customer(), shop.businessId(), service, shop.staffId(),
            Fixtures.tomorrowAt(10), List.of(), null, null, null, false, "marketplace", null, null)))
            .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("not-live"));
        assertThat(admin.reports()).extracting(ReportService.ReportView::id).doesNotContain(report.id());

        fx.jdbc().sql("UPDATE business SET verified_at = now() WHERE id = ?").param(shop.businessId()).update();
        assertThat(admin.suspend(adminId, shop.businessId(), false, "Refunds made").status()).isEqualTo("live");
        assertThat(admin.audit(shop.businessId())).extracting(AdminService.AuditEntry::action)
            .containsExactly("business.reinstate", "business.suspend");
    }
}
