package com.plug.business;

import static org.assertj.core.api.Assertions.assertThat;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.business.app.BusinessDirectory;
import com.plug.business.app.BusinessService;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class LocationsTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired BusinessDirectory directory;
    @Autowired BusinessService businesses;

    @Test
    void overviewSharingAndClientScope() {
        var shop = fx.liveBusiness("service");
        var overview = directory.locationsOverview(shop.businessId(), Fixtures.tomorrowAt(10));
        assertThat(overview.locations()).hasSize(1);
        var main = overview.locations().getFirst();
        assertThat(main.main()).isTrue();
        assertThat(main.statusLabel()).isEqualTo("Main");
        assertThat(main.openNow()).isTrue(); // fixture hours are 08:00–20:00 every day
        assertThat(main.staffCount()).isEqualTo(1);
        assertThat(overview.sharing()).isEqualTo(new BusinessDirectory.Sharing(true, true, true));
        assertThat(overview.canAddMore()).isFalse(); // a second location needs Pro

        UUID stylist = UUID.randomUUID();
        fx.jdbc().sql("INSERT INTO staff (id, business_id, location_id, display_name, role, permissions) VALUES (?, ?, ?, 'Leon Brooks', 'staff', '{}'::jsonb)")
            .params(stylist, shop.businessId(), shop.locationId()).update();
        assertThat(directory.clientScope(shop.businessId(), stylist)).isEmpty();

        businesses.setSharing(shop.businessId(), new BusinessDirectory.Sharing(true, false, false));
        assertThat(directory.locationsOverview(shop.businessId(), Instant.now()).sharing()).isEqualTo(new BusinessDirectory.Sharing(true, false, false));
        assertThat(directory.clientScope(shop.businessId(), stylist)).contains(shop.locationId());
        assertThat(directory.clientScope(shop.businessId(), shop.staffId())).isEmpty(); // the owner sees everyone
    }
}
