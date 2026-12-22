package com.plug.promotions;

import static org.assertj.core.api.Assertions.assertThat;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.promotions.app.PromotionService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class PackagesTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired PromotionService promotions;

    @Test
    void aPackageShowsItsSavingAndCountsOnlyPaidSales() {
        var shop = fx.liveBusiness("service");
        var service = fx.service(shop.businessId(), 60, 3500, 0);
        var pack = promotions.savePackage(shop.businessId(), null, new PromotionService.PackageInput("10-session pack", null, service, 10, 30000L, 120, true));
        assertThat(pack.saving()).isEqualTo(5000);
        assertThat(pack.perSession()).isEqualTo(3000);
        assertThat(pack.sold()).isZero();

        for (String status : new String[] {"active", "used", "pending_payment"}) {
            fx.jdbc().sql("INSERT INTO package_purchase (package_id, customer_id, sessions_left, status, expires_at) VALUES (?, ?, 10, ?, now() + interval '120 days')")
                .params(pack.id(), fx.customer(), status).update();
        }
        assertThat(promotions.packages(shop.businessId(), false).getFirst().sold()).isEqualTo(2);
    }
}
