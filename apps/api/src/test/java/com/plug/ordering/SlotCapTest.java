package com.plug.ordering;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.ordering.app.DropService;
import com.plug.shared.error.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class SlotCapTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired DropService drops;

    @Test
    void capMovesOnALiveDropButNeverBelowWhatIsBooked() {
        var shop = fx.liveBusiness("food");
        var product = fx.product(shop.businessId(), "food", "Jollof rice", 900, false);
        var drop = fx.liveDrop(shop, product, 20, 4);
        fx.jdbc().sql("UPDATE fulfilment_slot SET orders_count = 3 WHERE id = ?").param(drop.slotId()).update();

        var v = drops.setSlotCap(shop.businessId(), drop.dropId(), drop.slotId(), 6);
        assertThat(v.slots().getFirst().maxOrders()).isEqualTo(6);
        assertThat(v.slots().getFirst().placesLeft()).isEqualTo(3);

        assertThatThrownBy(() -> drops.setSlotCap(shop.businessId(), drop.dropId(), drop.slotId(), 2))
            .isInstanceOf(ApiException.class);
        assertThat(drops.setSlotCap(shop.businessId(), drop.dropId(), drop.slotId(), 3).slots().getFirst().full()).isTrue();

        var other = fx.liveBusiness("food");
        assertThatThrownBy(() -> drops.setSlotCap(other.businessId(), drop.dropId(), drop.slotId(), 5))
            .isInstanceOf(ApiException.class);
    }
}
