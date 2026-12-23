package com.plug.messaging.app;

import com.plug.shared.money.Country;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

/** Routes each message to the right provider: SMS by the number's country, email, push and WhatsApp. */
@Component
public class ChannelSender {
    private final Map<String, SmsProvider> sms;
    private final EmailSender email;
    private final PushSender push;
    private final WhatsAppClient whatsapp;

    public ChannelSender(List<SmsProvider> sms, EmailSender email, PushSender push, WhatsAppClient whatsapp) {
        this.sms = sms.stream().collect(Collectors.toMap(SmsProvider::name, Function.identity()));
        this.email = email;
        this.push = push;
        this.whatsapp = whatsapp;
    }

    public String sms(String phone, String text) {
        String provider = Country.fromPhone(phone).smsProvider;
        SmsProvider p = sms.get(provider);
        if (p == null) throw new IllegalStateException("No SMS provider " + provider);
        return p.send(phone, text);
    }

    public String email(String to, Templates.Rendered t) {
        return email.send(to, t.subject(), t.text() + "\n\nPlug", html(t));
    }

    public PushSender.Result push(List<String> tokens, Templates.Rendered t, Map<String, Object> data, String category) {
        return push.send(tokens, t.title(), t.text(), data, category);
    }

    /** Outside the 24-hour window WhatsApp only allows approved templates; ours are named after the template keys. */
    public String whatsappTemplate(String phone, String template, Map<String, Object> params) {
        return whatsapp.sendTemplate(phone, "plug_" + template, "en_GB",
            List.of(String.valueOf(params.getOrDefault("business", "Kerbstall"))));
    }

    public String whatsappText(String phone, String text) { return whatsapp.sendText(phone, text); }

    static String html(Templates.Rendered t) {
        String body = HtmlUtils.htmlEscape(t.text()).replaceAll("(https?://\\S+)", "<a href=\"$1\" style=\"color:#0B0B0B;text-decoration:underline\">$1</a>");
        return """
            <!doctype html><html><body style="margin:0;background:#F4F4F3;font-family:Geist,'Helvetica Neue',Arial,sans-serif;color:#0B0B0B">
            <div style="max-width:520px;margin:0 auto;padding:32px 24px">
            <div style="font-weight:700;font-size:20px;letter-spacing:-0.8px;color:#0B0B0B;margin-bottom:24px">plug</div>
            <div style="background:#FFFFFF;border:1px solid #E4E4E2;border-radius:14px;padding:24px">
            <div style="font-weight:600;font-size:17px;line-height:22px;margin-bottom:8px">%s</div>
            <div style="font-size:15px;line-height:22px;color:#4F4F4D">%s</div></div>
            <div style="font-size:12px;line-height:16px;color:#6B6B69;margin-top:16px">You get this because you use Kerbstall. Change what we send in the app under Account, Settings.</div>
            </div></body></html>""".formatted(HtmlUtils.htmlEscape(t.title()), body);
    }
}
