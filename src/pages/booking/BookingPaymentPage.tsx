import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Link } from "react-router-dom";
import SEO from "@/components/SEO";
import { BookingPageShell } from "@/components/booking/BookingPageShell";
import { Button } from "@/components/ui/button";
import { useFlightBooking } from "@/contexts/FlightBookingContext";
import { formatInr, travellerFullName, validateTravelDocuments, validateTravellerBasics } from "@/lib/bookingValidation";
import { createPaymentOrder, FlightPriceChangedError, openCashfreeCheckout } from "@/lib/paymentApi";
import { formatMoney } from "@/services/flightSearchApi";
import { useFlightPromotionQuote } from "@/components/deals/useFlightPromotionQuote";
import { selectPromo, promoMoney } from "@/services/flightPromotions";

const BookingPaymentPage = () => {
  const navigate = useNavigate();
  const { state, setPaymentInfo, updateSelectedFlightPrice, setReviewConsent, isInternational, isHotelOnly, grandTotal } = useFlightBooking();
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");

  const flight = state.selectedFlight;
  const hotel = state.hotel;
  const primary = state.travellers.find((t) => (t.type || "adult") === "adult") || state.travellers[0];
  const pb = state.priceBreakdown;
  const promo = useFlightPromotionQuote(flight?.id, primary ? travellerFullName(primary) : undefined, flight?.priceAuditToken);

  const onPay = async () => {
    setError("");
    if (promo.claimId && !promo.quote) {
      setError(promo.error || "Please wait for promotional eligibility to be checked.");
      return;
    }
    if (!state.reviewConsent) {
      setError("Please confirm details on the review page first.");
      return;
    }
    if (!primary) {
      setError("Primary guest details are missing.");
      return;
    }
    const basicErr = validateTravellerBasics(state.travellers);
    if (Object.keys(basicErr).length) {
      setError("Traveller details are incomplete.");
      navigate("/booking/traveller-details");
      return;
    }
    if (!isHotelOnly && isInternational && flight) {
      const docErr = validateTravelDocuments(state.travellers, flight.departureDate, true);
      if (Object.keys(docErr).length) {
        setError("Passport details are incomplete.");
        navigate("/booking/travel-documents");
        return;
      }
    }
    if (!flight?.id && !hotel?.placeId) {
      setError("Invalid booking — missing flight or hotel reference.");
      return;
    }

    setBusy(true);
    try {
      setStatusMsg("Creating secure payment...");
      // Amount is calculated on the server from the flight offer or hotel deposit.
      const order = await createPaymentOrder({
        flightOfferId: flight?.id || null,
        hotelPlaceId: !flight?.id ? hotel?.placeId || hotel?.id || null : null,
        currency: flight?.currency || "INR",
        priceAuditToken: flight?.priceAuditToken || null,
        promoClaimId: promo.claimId,
        promoQuoteToken: promo.quote?.quoteToken,
        customer: {
          name: travellerFullName(primary),
          email: primary.email.trim(),
          phone: primary.phone.replace(/\D/g, "").slice(-10),
        },
      });

      if (flight && order.priceVerification) {
        const verified = order.priceVerification;
        updateSelectedFlightPrice({
          totalAmount: Number(verified.providerAmount),
          totalAmountRaw: verified.providerAmount,
          currency: verified.providerCurrency,
          fare: verified.providerBaseAmount == null ? null : Number(verified.providerBaseAmount),
          fareCurrency: verified.providerBaseCurrency,
          taxes: verified.providerTaxAmount == null ? null : Number(verified.providerTaxAmount),
          taxesCurrency: verified.providerTaxCurrency,
          offerExpiresAt: verified.offerExpiresAt,
          providerAmount: verified.providerAmount,
          providerCurrency: verified.providerCurrency,
          finalDisplayedAmount: verified.finalAmount,
          finalDisplayedCurrency: verified.finalCurrency,
          priceVerifiedAt: verified.verifiedAt,
          priceAuditToken: flight.priceAuditToken,
          revalidationStatus: "revalidated",
        });
      }

      setPaymentInfo({
        cashfreeOrderId: order.orderId,
        paymentSessionId: order.paymentSessionId,
        paymentStatus: "PENDING",
      });
      if (order.promotion) selectPromo(null);

      sessionStorage.setItem("ipnia_pending_order_id", order.orderId);

      setStatusMsg("Opening secure checkout...");
      await openCashfreeCheckout(order.paymentSessionId);
      navigate(`/booking/payment-status?order_id=${encodeURIComponent(order.orderId)}`);
    } catch (e) {
      if (e instanceof FlightPriceChangedError && flight) {
        const latest = e.latest;
        updateSelectedFlightPrice({
          totalAmount: Number(latest.providerAmount),
          totalAmountRaw: latest.providerAmount,
          currency: latest.providerCurrency,
          fare: latest.baseAmount == null ? null : Number(latest.baseAmount),
          fareCurrency: latest.baseCurrency,
          taxes: latest.taxAmount == null ? null : Number(latest.taxAmount),
          taxesCurrency: latest.taxCurrency,
          offerExpiresAt: latest.offerExpiresAt,
          providerAmount: latest.providerAmount,
          providerCurrency: latest.providerCurrency,
          finalDisplayedAmount: latest.providerAmount,
          finalDisplayedCurrency: latest.providerCurrency,
          priceVerifiedAt: latest.verifiedAt,
          priceAuditToken: latest.priceAuditToken,
          revalidationStatus: "revalidated",
        }, true);
        setReviewConsent(false);
        navigate("/booking/review", { state: { flightPriceChanged: true } });
        setBusy(false);
        setStatusMsg("");
        return;
      }
      setError(e instanceof Error ? e.message : "Payment could not be started");
      setBusy(false);
      setStatusMsg("");
    }
  };

  const travellerLabel = (count: number) => {
    if (isHotelOnly) return `Guest${count > 1 ? "s" : ""}: ${count}`;
    return `Traveller${count > 1 ? "s" : ""}: ${count}`;
  };

  return (
    <BookingPageShell
      step={5}
      require="payment"
      title="Complete Your Payment"
      subtitle="Pay securely via Cashfree hosted checkout."
    >
      <SEO title="Payment | IPNIA" description="Complete your IPNIA booking payment securely." path="/booking/payment" />

      <div className="grid gap-8 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/10 bg-[#0c1a2e] p-5 md:p-6">
          <h2 className="text-lg font-semibold text-[#e2b552]">Trip Summary</h2>
          <div className="mt-4 space-y-2 text-sm text-white/70">
            {flight && (
              <>
                <p className="text-base font-medium text-white">
                  {flight.airline} · {flight.flightNumber}
                </p>
                <p>
                  {flight.origin} → {flight.destination}
                </p>
                <p>
                  {flight.departureTime} → {flight.arrivalTime}
                </p>
                <p>{travellerLabel(flight.travellerCount)}</p>
              </>
            )}
            {hotel && (
              <div className={flight ? "mt-4 border-t border-white/10 pt-4" : undefined}>
                <p className="font-medium text-white">{hotel.name}</p>
                <p>
                  {hotel.checkIn} → {hotel.checkOut}
                </p>
                <p>{travellerLabel(hotel.guests)}</p>
                {hotel.isDeposit && (
                  <p className="mt-2 text-xs text-white/45">
                    Payable now: booking confirmation deposit. Remaining stay amount is confirmed by IPNIA.
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-[#e2b552]/25 bg-[#0c1a2e] p-5 md:p-6">
          <h2 className="text-lg font-semibold text-[#e2b552]">Payment Summary</h2>
          <dl className="mt-4 space-y-2 text-sm text-white/70">
            {flight && (
              <>
                <div className="flex justify-between">
                  <dt>Flight fare</dt>
                  <dd>{flight.fare == null ? "Included in provider total" : formatMoney(String(flight.fare), flight.fareCurrency)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Taxes & fees</dt>
                  <dd>{flight.taxes == null ? "Included in provider total" : formatMoney(String(flight.taxes), flight.taxesCurrency)}</dd>
                </div>
              </>
            )}
            {hotel && (
              <>
                <div className="flex justify-between">
                  <dt>{hotel.isDeposit ? "Hotel booking deposit" : "Hotel price"}</dt>
                  <dd>{formatInr(pb.hotelRoom)}</dd>
                </div>
                {!hotel.isDeposit && (
                  <div className="flex justify-between">
                    <dt>Hotel taxes</dt>
                    <dd>{formatInr(pb.hotelTaxes)}</dd>
                  </div>
                )}
              </>
            )}
            {promo.quote && <div className="flex justify-between text-[#e2b552]">
              <dt>IPNIA credit</dt><dd>−{promoMoney(promo.quote.creditMinor, promo.quote)}</dd>
            </div>}
            {promo.quote && <div className="flex justify-between">
              <dt>Original Duffel total</dt><dd>{promoMoney(promo.quote.originalMinor, promo.quote)}</dd>
            </div>}
            <div className="border-t border-white/15 pt-4">
              <p className="text-sm text-white/50">
                {promo.quote ? "CUSTOMER PAYABLE" : flight ? "TOTAL (latest Duffel offer)" : "DEPOSIT DUE NOW"}
              </p>
              <p className="mt-1 text-4xl font-bold text-[#e2b552]">
                {promo.quote ? promoMoney(promo.quote.payableMinor, promo.quote) : flight ? formatMoney(flight.totalAmountRaw, flight.currency) : formatInr(grandTotal)}
              </p>
              {flight && hotel && !hotel.isDeposit && (
                <p className="mt-2 text-xs text-white/45">
                  Hotel amount is arranged with IPNIA after flight payment confirmation.
                </p>
              )}
            </div>
          </dl>

          <Button
            disabled={busy || Boolean(promo.claimId && !promo.quote)}
            onClick={onPay}
            className="mt-6 w-full bg-[#e2b552] font-semibold text-[#0a1628] hover:bg-[#e0b96a] disabled:opacity-50"
          >
            {busy ? statusMsg || "Processing…" : "Proceed to Secure Payment"}
          </Button>
          <p className="mt-3 text-center text-xs text-white/45">Secure payment powered by Cashfree</p>
          <p className="mt-3 text-center text-xs leading-5 text-white/50">
            Before paying, review our <Link className="underline hover:text-[#e2b552]" to="/terms-and-conditions">Terms & Conditions</Link>, <Link className="underline hover:text-[#e2b552]" to="/privacy-policy">Privacy Policy</Link>, and <Link className="underline hover:text-[#e2b552]" to="/refund-policy">Cancellation & Refund Policy</Link>.
          </p>
          {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
          {promo.error && <p className="mt-3 text-sm text-red-400">{promo.error} <button className="underline" onClick={promo.remove}>Remove offer</button></p>}
        </section>
      </div>
    </BookingPageShell>
  );
};

export default BookingPaymentPage;
