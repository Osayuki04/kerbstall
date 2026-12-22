package com.plug.business;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.plug.Fixtures;
import com.plug.IntegrationTest;
import com.plug.business.app.BusinessDirectory;
import com.plug.business.app.BusinessService;
import com.plug.shared.error.ApiException;
import java.time.LocalTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class StaffHoursTest extends IntegrationTest {
    @Autowired Fixtures fx;
    @Autowired BusinessService businesses;
    @Autowired BusinessDirectory directory;

    @Test
    void staffHoursReadBackAsSavedAndStayInTheirBusiness() {
        var shop = fx.liveBusiness("service");
        assertThat(directory.staffHours(shop.businessId(), shop.staffId())).isEmpty();

        businesses.setStaffHours(shop.businessId(), shop.staffId(), List.of(
            new BusinessService.HoursInput(2, LocalTime.of(9, 0), LocalTime.of(17, 0)),
            new BusinessService.HoursInput(6, LocalTime.of(10, 0), LocalTime.of(15, 30))));
        assertThat(directory.staffHours(shop.businessId(), shop.staffId()))
            .extracting(BusinessDirectory.Shift::weekday).containsExactly(2, 6);

        var other = fx.liveBusiness("service");
        assertThatThrownBy(() -> directory.staffHours(other.businessId(), shop.staffId())).isInstanceOf(ApiException.class);
    }
}
