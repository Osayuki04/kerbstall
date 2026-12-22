package com.plug.messaging.api;

import com.plug.messaging.app.Notifier;
import com.plug.messaging.infra.FakeChannels;
import io.swagger.v3.oas.annotations.Hidden;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/** Local only: what the fake SMS, push and WhatsApp channels "sent", and a button to send due messages now. */
@Hidden
@RestController
@Profile("fake-messaging")
public class DevMessagesController {
    private final FakeChannels.FakeOutbox outbox;
    private final Notifier notifier;

    public DevMessagesController(FakeChannels.FakeOutbox outbox, Notifier notifier) {
        this.outbox = outbox;
        this.notifier = notifier;
    }

    @GetMapping("/v1/dev/messages")
    public Object all() { return outbox.all().reversed(); }

    @DeleteMapping("/v1/dev/messages")
    public void clear() { outbox.clear(); }

    @PostMapping("/v1/dev/messages/dispatch")
    public Map<String, Integer> dispatch() { return Map.of("sent", notifier.dispatchDue()); }
}
