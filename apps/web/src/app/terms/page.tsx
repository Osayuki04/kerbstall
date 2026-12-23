import type { Metadata } from "next";
import { H, Legal } from "@/components/legal/Legal";

export const metadata: Metadata = { title: "Terms" };

export default function Terms() {
  return (
    <Legal title="Terms of use" updated="22 December 2026">
      <p>Kerbstall lets you book and buy from small local businesses, and lets those businesses take bookings, orders and payments. These terms cover using Kerbstall as a customer and as a business.</p>

      <H>Who you deal with</H>
      <p>When you book or buy, your contract is with the business, not with Kerbstall. The business sets its prices, what is included, its deposit and its cancellation rules, and is responsible for the service or food it provides. Kerbstall runs the app, takes payments on the business&apos;s behalf and passes them on.</p>

      <H>Payments, deposits and refunds</H>
      <p>Payments go through Stripe in the UK and Paystack or Flutterwave in Nigeria and Ghana. A booking may ask for a deposit; the rest is paid as the business says. If you cancel inside the free cancellation window shown before you pay, you get your money back. Later cancellations and missed appointments follow the business&apos;s policy, which is shown on the booking. If a business cancels, you are refunded in full.</p>

      <H>Food</H>
      <p>Food sellers on Kerbstall tell us about their registration and hygiene rating, and list allergens for each dish. Always check the allergen list, and ask the seller if you are unsure. Collection and delivery times are set by the seller.</p>

      <H>For businesses</H>
      <p>You must give true details about yourself and your business, pass our identity checks, and hold any licence, insurance or food registration your work needs. You are responsible for what you sell, your prices, taxes and keeping to your own policies. Kerbstall may take a platform fee on payments, shown on your plan before you agree to it. We may pause or remove a business that misleads customers, does not deliver, or breaks the law.</p>

      <H>Reviews and messages</H>
      <p>Reviews must be about a real visit or order and must be honest. Do not post anything unlawful, abusive or private about someone else. We may hide reviews and messages that break these rules.</p>

      <H>Your account</H>
      <p>You sign in with your phone number and a one-time code. Keep your phone secure. You can delete your account at any time from the app&apos;s settings.</p>

      <H>Changes and problems</H>
      <p>We may update these terms and will tell you in the app before big changes take effect. If something goes wrong with a booking or order, message the business first, then contact us. Nothing here takes away rights you have under consumer law where you live.</p>
    </Legal>
  );
}
