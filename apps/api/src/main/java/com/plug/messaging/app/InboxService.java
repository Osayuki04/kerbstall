package com.plug.messaging.app;

import com.plug.business.app.BusinessDirectory;
import com.plug.identity.app.UserService;
import com.plug.messaging.domain.Conversation;
import com.plug.messaging.domain.ConversationRepository;
import com.plug.messaging.domain.Message;
import com.plug.messaging.domain.MessageRepository;
import com.plug.messaging.domain.QuickReply;
import com.plug.messaging.domain.QuickReplyRepository;
import com.plug.shared.error.ApiException;
import com.plug.shared.events.Events;
import com.plug.shared.text.Names;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Limit;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The unified inbox: in-app chat (C16, C17), booking-page messages and WhatsApp (B35).
 *
 * <p>WhatsApp: Kerbstall sends from one WhatsApp Business number. A business can reply freely within 24 hours of the
 * contact's last message; outside that window the contact gets an approved template ("{business} replied, reply here
 * to continue") and the text waits in the thread. Replies to Kerbstall's number go to the thread that last wrote to that
 * number.
 */
@Service
public class InboxService {
    private static final Logger log = LoggerFactory.getLogger(InboxService.class);
    public static final int MAX_BODY = 2000;

    public record PersonRef(UUID id, String name, String initials, String phone) {}

    public record BusinessRef(UUID id, String name, String slug, String logoUrl) {}

    public record ConversationView(UUID id, BusinessRef business, PersonRef contact, String channel, Instant lastMessageAt,
                                   String preview, int unread, boolean archived, boolean windowOpen, Instant windowClosesAt) {}

    public record MessageView(UUID id, String sender, boolean mine, String body, List<Map<String, Object>> attachments,
                              String deliveryStatus, Instant createdAt) {}

    public record Thread(ConversationView conversation, List<MessageView> messages, Instant nextBefore) {}

    public record SendResult(MessageView message, boolean sentAsTemplate) {}

    public record QuickReplyView(UUID id, String title, String body) {}

    private final ConversationRepository conversations;
    private final MessageRepository messages;
    private final QuickReplyRepository quickReplies;
    private final BusinessDirectory directory;
    private final UserService users;
    private final Notifier notifier;
    private final ChannelSender channels;
    private final JdbcClient jdbc;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public InboxService(ConversationRepository conversations, MessageRepository messages, QuickReplyRepository quickReplies,
                        BusinessDirectory directory, UserService users, Notifier notifier, ChannelSender channels, JdbcClient jdbc,
                        ApplicationEventPublisher events, Clock clock) {
        this.conversations = conversations;
        this.messages = messages;
        this.quickReplies = quickReplies;
        this.directory = directory;
        this.users = users;
        this.notifier = notifier;
        this.channels = channels;
        this.jdbc = jdbc;
        this.events = events;
        this.clock = clock;
    }

    // ---- opening threads ----

    /** C10 "Message": the customer's thread with a business (created on first use). */
    @Transactional
    public ConversationView openAsCustomer(UUID customerId, UUID businessId, String channel) {
        directory.get(businessId);
        String ch = "booking_page".equals(channel) ? "booking_page" : "plug";
        jdbc.sql("""
            INSERT INTO conversation (business_id, customer_id, channel) VALUES (:b, :c, :ch)
            ON CONFLICT (business_id, customer_id, channel) WHERE customer_id IS NOT NULL DO NOTHING""")
            .param("b", businessId).param("c", customerId).param("ch", ch).update();
        Conversation c = conversations.findByBusinessIdAndCustomerIdAndChannel(businessId, customerId, ch).orElseThrow();
        return views(List.of(c), false).getFirst();
    }

    /** B35 "New message": the business starts a thread with a client (in the app if they have it, else WhatsApp). */
    @Transactional
    public ConversationView openAsBusiness(UUID businessId, UUID customerId, String phone, String name) {
        if (customerId != null) {
            jdbc.sql("""
                INSERT INTO conversation (business_id, customer_id, channel) VALUES (:b, :c, 'plug')
                ON CONFLICT (business_id, customer_id, channel) WHERE customer_id IS NOT NULL DO NOTHING""")
                .param("b", businessId).param("c", customerId).update();
            return views(List.of(conversations.findByBusinessIdAndCustomerIdAndChannel(businessId, customerId, "plug").orElseThrow()), true).getFirst();
        }
        if (phone == null || !phone.matches("\\+\\d{8,15}")) throw ApiException.badRequest("bad-phone", "Enter the number with its country code, like +44 7700 900123");
        jdbc.sql("""
            INSERT INTO conversation (business_id, contact_phone, contact_name, channel) VALUES (:b, :p, :n, 'whatsapp')
            ON CONFLICT (business_id, contact_phone, channel) WHERE customer_id IS NULL DO NOTHING""")
            .param("b", businessId).param("p", phone).param("n", name).update();
        return views(List.of(conversations.findByBusinessIdAndContactPhoneAndChannelAndCustomerIdIsNull(businessId, phone, "whatsapp")
            .orElseThrow()), true).getFirst();
    }

    // ---- lists ----

    @Transactional(readOnly = true)
    public List<ConversationView> forCustomer(UUID customerId) {
        return views(conversations.findByCustomerIdOrderByLastMessageAtDesc(customerId).stream()
            .filter(c -> c.lastMessagePreview != null).toList(), false);
    }

    /** filter: all | unread | archived, or a channel: whatsapp | plug | booking_page */
    private static final java.util.Set<String> CHANNELS = java.util.Set.of("whatsapp", "plug", "booking_page");

    @Transactional(readOnly = true)
    public List<ConversationView> forBusiness(UUID businessId, String filter) {
        boolean archived = "archived".equals(filter);
        return views(conversations.findByBusinessIdAndArchivedOrderByLastMessageAtDesc(businessId, archived).stream()
            .filter(c -> !"unread".equals(filter) || c.unreadBusiness > 0)
            .filter(c -> !CHANNELS.contains(filter) || filter.equals(c.channel))
            .filter(c -> c.lastMessagePreview != null || "whatsapp".equals(c.channel))
            .toList(), true);
    }

    @Transactional(readOnly = true)
    public int unreadForCustomer(UUID customerId) {
        return jdbc.sql("SELECT COALESCE(sum(unread_customer), 0) FROM conversation WHERE customer_id = :c").param("c", customerId)
            .query(Integer.class).single();
    }

    @Transactional(readOnly = true)
    public int unreadForBusiness(UUID businessId) {
        return jdbc.sql("SELECT COALESCE(sum(unread_business), 0) FROM conversation WHERE business_id = :b AND NOT archived").param("b", businessId)
            .query(Integer.class).single();
    }

    // ---- threads ----

    @Transactional
    public Thread threadForCustomer(UUID conversationId, UUID customerId, Instant before, int limit) {
        Conversation c = conversations.lock(conversationId).filter(x -> customerId.equals(x.customerId))
            .orElseThrow(() -> ApiException.notFound("Conversation"));
        c.unreadCustomer = 0;
        return thread(c, false, before, limit);
    }

    @Transactional
    public Thread threadForBusiness(UUID businessId, UUID conversationId, Instant before, int limit) {
        Conversation c = owned(businessId, conversationId);
        c.unreadBusiness = 0;
        return thread(c, true, before, limit);
    }

    private Thread thread(Conversation c, boolean forBusiness, Instant before, int limit) {
        int n = Math.min(Math.max(limit, 1), 100);
        List<Message> page = messages.findByConversationIdAndCreatedAtBeforeOrderByCreatedAtDesc(c.id,
            before == null ? clock.instant().plusSeconds(1) : before, Limit.of(n));
        List<MessageView> out = new ArrayList<>(page.stream().map(m -> view(m, forBusiness)).toList());
        java.util.Collections.reverse(out);
        Instant next = page.size() == n ? page.getLast().createdAt : null;
        return new Thread(views(List.of(c), forBusiness).getFirst(), out, next);
    }

    // ---- sending ----

    @Transactional
    public SendResult sendAsCustomer(UUID conversationId, UUID customerId, String body, List<Map<String, Object>> attachments) {
        Conversation c = conversations.lock(conversationId).filter(x -> customerId.equals(x.customerId))
            .orElseThrow(() -> ApiException.notFound("Conversation"));
        Message m = save(c, "customer", customerId, body, attachments);
        c.unreadBusiness++;
        c.archived = false;
        events.publishEvent(new Events.MessageReceived(c.id, c.businessId, customerId, c.channel));
        notifyBusiness(c, users.contact(customerId).map(UserService.UserContact::name).orElse("A client"), m);
        return new SendResult(view(m, false), false);
    }

    @Transactional
    public SendResult sendAsBusiness(UUID businessId, UUID conversationId, UUID senderUserId, String body, List<Map<String, Object>> attachments) {
        Conversation c = owned(businessId, conversationId);
        Message m = save(c, "business", senderUserId, body, attachments);
        c.unreadCustomer++;
        var b = directory.get(businessId);
        boolean template = false;
        if ("whatsapp".equals(c.channel)) {
            String phone = c.contactPhone != null ? c.contactPhone : users.contact(c.customerId).map(UserService.UserContact::phone).orElse(null);
            if (phone == null) throw ApiException.unprocessable("no-phone", "This contact has no WhatsApp number");
            if (c.windowOpen(clock.instant())) {
                m.channelMessageId = channels.whatsappText(phone, b.name() + ": " + m.body);
            } else {
                // Outside 24 hours: send the approved template once per thread until they reply.
                template = true;
                notifier.enqueue(Notifier.toContact(phone, null).template("whatsapp_reply_notice").business(businessId)
                    .param("business", b.name()).channels("whatsapp").ref("conversation", c.id)
                    .dedupe("wa-notice:" + c.id + ":" + (c.lastInboundAt == null ? "never" : c.lastInboundAt.getEpochSecond())));
            }
        } else if (c.customerId != null) {
            notifier.enqueue(Notifier.to(c.customerId).template("new_message").business(businessId).topic("messages")
                .param("from", b.name()).param("preview", preview(m)).channels("push").ref("conversation", c.id));
        }
        return new SendResult(view(m, true), template);
    }

    private Message save(Conversation c, String sender, UUID senderUserId, String body, List<Map<String, Object>> attachments) {
        String text = body == null ? "" : body.strip();
        List<Map<String, Object>> files = attachments == null ? List.of() : attachments;
        if (text.isEmpty() && files.isEmpty()) throw ApiException.badRequest("empty-message", "Write a message");
        if (text.length() > MAX_BODY) throw ApiException.badRequest("message-too-long", "Keep messages under " + MAX_BODY + " characters");
        if (files.size() > 6) throw ApiException.badRequest("too-many-files", "Send up to 6 photos at a time");
        Message m = new Message();
        m.conversationId = c.id;
        m.sender = sender;
        m.senderUserId = senderUserId;
        m.body = text.isEmpty() ? null : text;
        m.attachments = new ArrayList<>(files);
        m.createdAt = clock.instant();
        messages.saveAndFlush(m);
        c.lastMessageAt = m.createdAt;
        c.lastMessagePreview = (sender.equals("business") ? "You: " : "") + preview(m);
        return m;
    }

    private static String preview(Message m) {
        if (m.body == null) return m.attachments.size() == 1 ? "Photo" : m.attachments.size() + " photos";
        return m.body.length() > 80 ? m.body.substring(0, 77) + "..." : m.body;
    }

    /** Push to the owner and everyone who sees all bookings. */
    private void notifyBusiness(Conversation c, String from, Message m) {
        Set<UUID> staffUsers = directory.staff(c.businessId).stream()
            .filter(s -> s.active() && s.userId() != null && ("owner".equals(s.role()) || "manager".equals(s.role())
                || Boolean.TRUE.equals(s.permissions().get("all_bookings"))))
            .map(BusinessDirectory.StaffInfo::userId).collect(Collectors.toSet());
        for (UUID u : staffUsers) {
            notifier.enqueue(Notifier.to(u).template("new_message").business(c.businessId).topic("messages")
                .param("from", from).param("preview", preview(m)).channels("push").ref("conversation", c.id));
        }
    }

    // ---- WhatsApp webhook ----

    /** An incoming WhatsApp message. Idempotent on the WhatsApp message id. */
    @Transactional
    public void receiveWhatsApp(String fromPhone, String profileName, String text, String waMessageId, Instant at) {
        if (messages.findByChannelMessageId(waMessageId).isPresent()) return;
        String phone = fromPhone.startsWith("+") ? fromPhone : "+" + fromPhone;
        Conversation c = conversations.latestWhatsApp(phone).orElse(null);
        if (c == null) {
            log.info("WhatsApp message from an unknown number; pointing them to the app");
            channels.whatsappText(phone, "Thanks for your message. To talk to a business, open their Kerbstall page and tap Message.");
            return;
        }
        c = conversations.lock(c.id).orElseThrow();
        Message m = new Message();
        m.conversationId = c.id;
        m.sender = "customer";
        m.body = text == null || text.isBlank() ? "(unsupported message)" : text.strip();
        m.channelMessageId = waMessageId;
        m.deliveryStatus = "delivered";
        m.createdAt = at == null ? clock.instant() : at;
        messages.saveAndFlush(m);
        c.lastMessageAt = m.createdAt;
        c.lastInboundAt = m.createdAt;
        c.lastMessagePreview = preview(m);
        c.unreadBusiness++;
        c.archived = false;
        if (c.contactName == null && profileName != null) c.contactName = profileName;
        events.publishEvent(new Events.MessageReceived(c.id, c.businessId, c.customerId, "whatsapp"));
        notifyBusiness(c, c.contactName != null ? c.contactName : "WhatsApp contact", m);
    }

    /** sent / delivered / read / failed receipts from WhatsApp. */
    @Transactional
    public void whatsAppStatus(String waMessageId, String status) {
        if (!Set.of("sent", "delivered", "read", "failed").contains(status)) return;
        messages.findByChannelMessageId(waMessageId).ifPresent(m -> m.deliveryStatus = status);
    }

    // ---- housekeeping ----

    @Transactional
    public void archive(UUID businessId, UUID conversationId, boolean archived) {
        owned(businessId, conversationId).archived = archived;
    }

    @Transactional(readOnly = true)
    public List<QuickReplyView> quickReplies(UUID businessId) {
        return quickReplies.findByBusinessIdOrderByTitleAsc(businessId).stream().map(q -> new QuickReplyView(q.id, q.title, q.body)).toList();
    }

    @Transactional
    public QuickReplyView saveQuickReply(UUID businessId, UUID id, String title, String body) {
        if (title == null || title.isBlank() || body == null || body.isBlank()) throw ApiException.badRequest("quick-reply", "Add a title and the reply");
        QuickReply q = id == null ? new QuickReply() : quickReplies.findById(id).filter(x -> x.businessId.equals(businessId))
            .orElseThrow(() -> ApiException.notFound("Quick reply"));
        q.businessId = businessId;
        q.title = title.strip();
        q.body = body.strip();
        quickReplies.save(q);
        return new QuickReplyView(q.id, q.title, q.body);
    }

    @Transactional
    public void deleteQuickReply(UUID businessId, UUID id) {
        quickReplies.findById(id).filter(x -> x.businessId.equals(businessId)).ifPresent(quickReplies::delete);
    }

    /** For the assistant's auto-reply drafts: the latest customer message and the thread so far (oldest first). */
    @Transactional(readOnly = true)
    public List<MessageView> recent(UUID businessId, UUID conversationId, int n) {
        Conversation c = conversations.findById(conversationId).filter(x -> x.businessId.equals(businessId))
            .orElseThrow(() -> ApiException.notFound("Conversation"));
        List<MessageView> out = new ArrayList<>(messages.findByConversationIdAndCreatedAtBeforeOrderByCreatedAtDesc(c.id,
            clock.instant().plusSeconds(1), Limit.of(n)).stream().map(m -> view(m, true)).toList());
        java.util.Collections.reverse(out);
        return out;
    }

    // ---- views ----

    private Conversation owned(UUID businessId, UUID conversationId) {
        return conversations.lock(conversationId).filter(c -> c.businessId.equals(businessId)).orElseThrow(() -> ApiException.notFound("Conversation"));
    }

    private static MessageView view(Message m, boolean forBusiness) {
        boolean mine = forBusiness ? "business".equals(m.sender) : "customer".equals(m.sender);
        return new MessageView(m.id, m.sender, mine, m.body, m.attachments, m.deliveryStatus, m.createdAt);
    }

    private List<ConversationView> views(List<Conversation> list, boolean forBusiness) {
        Set<UUID> people = new HashSet<>();
        list.forEach(c -> { if (c.customerId != null) people.add(c.customerId); });
        var contacts = users.contacts(people);
        Instant now = clock.instant();
        return list.stream().map(c -> {
            var b = directory.get(c.businessId);
            var u = c.customerId == null ? null : contacts.get(c.customerId);
            String name = u != null && u.name() != null ? u.name() : c.contactName != null ? c.contactName : "Client";
            String phone = forBusiness ? (u != null ? u.phone() : c.contactPhone) : null;
            return new ConversationView(c.id, new BusinessRef(b.id(), b.name(), b.slug(), b.logoUrl()),
                new PersonRef(c.customerId, name, Names.initials(name), phone), c.channel, c.lastMessageAt,
                forBusiness ? c.lastMessagePreview : Objects.requireNonNullElse(c.lastMessagePreview, "").replaceFirst("^You: ", ""),
                forBusiness ? c.unreadBusiness : c.unreadCustomer, c.archived, c.windowOpen(now), c.windowClosesAt());
        }).toList();
    }
}
