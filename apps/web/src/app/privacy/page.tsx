import type { Metadata } from "next";
import { H, Legal } from "@/components/legal/Legal";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <Legal title="Privacy" updated="22 December 2026">
      <p>This explains what Kerbstall collects, why, who it is shared with and the choices you have.</p>

      <H>What we collect</H>
      <ul>
        <li>Your phone number, name and, if you give it, your email and photo.</li>
        <li>Your bookings, orders, payments (we never see or keep full card numbers), reviews and messages.</li>
        <li>Your rough location when you search nearby, if you allow it. We do not track you in the background.</li>
        <li>For businesses: identity check results, licences and documents you upload, payout details and your business&apos;s records.</li>
        <li>Basic device and crash information, so we can fix problems.</li>
      </ul>

      <H>Why we use it</H>
      <p>To run your bookings and orders, take and pass on payments, send reminders and receipts, keep Kerbstall safe from fraud, and improve the app. We send offers only if you turn them on.</p>

      <H>Who we share it with</H>
      <p>The business you book or buy from sees what it needs to serve you: your name, phone number, what you booked or ordered and any notes. We use trusted providers to run Kerbstall: Supabase (accounts and storage), Stripe, Paystack and Flutterwave (payments and identity checks), Smile ID (identity checks in Nigeria and Ghana), Twilio and Termii (texts), Meta (WhatsApp messages), Resend (email), Expo (notifications), Cloudflare (custom web addresses), Sentry (error reports) and Anthropic (the business assistant, which never receives your payment details). We do not sell your data.</p>

      <H>How long we keep it</H>
      <p>We keep your account while you use Kerbstall. Payment records are kept for as long as tax and financial law requires. Identity documents are kept only as long as needed to complete and evidence the check.</p>

      <H>Your choices and rights</H>
      <p>You can download your data and delete your account from the app&apos;s settings, change which notifications you get, and turn off location. Depending on where you live (for example under UK GDPR or Nigeria&apos;s and Ghana&apos;s data protection laws) you can also ask us to correct or stop using your data, and complain to your data protection authority.</p>

      <H>Contact</H>
      <p>Email <a href="mailto:admin@kerbstall.com">admin@kerbstall.com</a> about anything to do with your data.</p>
    </Legal>
  );
}
