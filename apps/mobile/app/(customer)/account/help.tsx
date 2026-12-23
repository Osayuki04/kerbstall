import { router } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { ChevronDown, ChevronUp, Mail, MessageCircle } from "lucide-react-native";
import { Header, List, Row, Screen, Section, T, colors } from "@/components/ui";
import { config } from "@/lib/config";

const FAQ: { q: string; a: string }[] = [
  { q: "How do deposits work?", a: "Some businesses take a deposit to hold your time. It comes off the price, and you pay the rest at the appointment. If you cancel inside the business's cancellation window, the deposit is not refunded." },
  { q: "How do I cancel or change a booking?", a: "Open Bookings, choose the booking, then Change time or Cancel booking. Free cancellation times are shown on the booking." },
  { q: "When do I get a refund?", a: "Refunds go back to the card or account you paid with. Most arrive in 3 to 5 working days." },
  { q: "My food order is late or wrong", a: "Message the business from the order screen first. If it isn't sorted, email us with the order number and we will step in." },
  { q: "What does Verified mean?", a: "The Kerbstall team has checked the business owner's ID, and for food businesses their council registration. It is not a review of their work." },
  { q: "I'm not getting my login code", a: "Check the number, wait a minute, then ask for the code again. You can also have it sent by WhatsApp." },
];

/** C24 Help and support: common questions, then a way to reach a person. */
export default function Help() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Screen>
      <Header title="Help and support" />
      <Section title="Common questions">
        <View style={{ gap: 8 }}>
          {FAQ.map((f, i) => {
            const on = open === i;
            return (
              <Pressable
                key={f.q}
                accessibilityRole="button"
                accessibilityState={{ expanded: on }}
                onPress={() => setOpen(on ? null : i)}
                style={{ backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 16, gap: 8 }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <T v="bodyStrong" style={{ flex: 1 }}>{f.q}</T>
                  {on ? <ChevronUp size={18} color={colors.ink2} strokeWidth={1.75} /> : <ChevronDown size={18} color={colors.ink2} strokeWidth={1.75} />}
                </View>
                {on && <T tone="ink2">{f.a}</T>}
              </Pressable>
            );
          })}
        </View>
      </Section>
      <Section title="Still stuck?">
        <List>
          <Row left={<MessageCircle size={20} color={colors.ink} strokeWidth={1.75} />} title="Message the business" sub="Fastest for anything about a booking or order" onPress={() => router.push("/(customer)/(tabs)/inbox")} chevron />
          <Row left={<Mail size={20} color={colors.ink} strokeWidth={1.75} />} title="Email Kerbstall support" sub={`${config.supportEmail} · we reply within a day`} onPress={() => void Linking.openURL(`mailto:${config.supportEmail}?subject=${encodeURIComponent("Help with Kerbstall")}`)} chevron />
        </List>
      </Section>
    </Screen>
  );
}
