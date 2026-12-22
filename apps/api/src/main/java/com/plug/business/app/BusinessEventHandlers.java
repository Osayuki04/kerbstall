package com.plug.business.app;

import com.plug.shared.events.Events;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
class BusinessEventHandlers {
    private final BusinessService businesses;

    BusinessEventHandlers(BusinessService businesses) { this.businesses = businesses; }

    @EventListener
    void on(Events.PlanChanged e) { businesses.setPlan(e.businessId(), e.plan()); }
}
