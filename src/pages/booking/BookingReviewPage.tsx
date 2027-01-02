import { Link, useLocation, useNavigate } from "react-router-dom";
import SEO from "@/components/SEO";
import { BookingPageShell } from "@/components/booking/BookingPageShell";
import { Button } from "@/components/ui/button";
import { useFlightBooking } from "@/contexts/FlightBookingContext";
import { formatInr, travellerFullName } from "@/lib/bookingValidation";
import { formatMoney } from "@/services/flightSearchApi";
import { useFlightPromotionQuote } from "@/components/deals/useFlightPromotionQuote";
import { promoMoney } from "@/services/flightPromotions";
import { CheckoutFlightBenefits } from "@/components/deals/CheckoutFlightBenefits";

const BookingReviewPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { state, setReviewConsent, isInternational, isHotelOnly } = useFlightBooking();
  const flight = state.selectedFlight;
  const hotel = state.hotel;
  const pb = state.priceBreakdown;
  const primary = state.travellers.find(t => t.type === "adult") || state.travellers[0];
  const promo = useFlightPromotionQuote(flight?.id, primary ? travellerFullName(primary) : undefined, flight?.priceAuditToken);
  const flightPriceChanged = Boolean((location.state as { flightPriceChanged?: boolean } | null)?.flightPriceChanged);

  const onContinue = () => {
    if (!state.reviewConsent || (promo.claimId && !promo.quote)) return;
    navigate("/booking/payment");
  };

  return (
    <BookingPageShell
      step={4}
      require="hotel"
      title="Review Your Trip"
      subtitle="Verify every detail before you pay."
    >
      <SEO title="Review Booking | IPNIA" description="Review your IPNIA booking before payment." path="/booking/review" />

      <div className="space-y-6">
        {flight && <CheckoutFlightBenefits onSelect={promo.selectClaim} selected={Boolean(promo.quote)} />}
        {flightPriceChanged && (
          <div role="alert" className="rounded-2xl border border-amber-300/40 bg-amber-500/10 p-4 text-sm text-amber-100">
            The airline fare changed during verification. The latest Duffel price is shown below. Review it and confirm again before continuing to payment.
          </div>
        )}
        {flight && (
          <section className="rounded-2xl border border-[#e2b552]/25 bg-[#0c1a2e] p-5 md:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-[#e2b552]">Flight</h2>
            </div>
            <p className="mt-3 text-xl font-semibold">
              {flight.airline} · {flight.flightNumber}
            </p>
            <p className="mt-1 text-white/70">
              {flight.origin} → {flight.destination}
            </p>
            <p className="mt-2 text-lg">
              {flight.departureTime} → {flight.arrivalTime}
            </p>
            <p className="text-sm text-white/50">
              {flight.duration} · {flight.stops === 0 ? "Non-stop" : `${flight.stops} stop(s)`}
            </p>
            <div className="mt-4 grid gap-2 text-sm text-white/65 sm:grid-cols-2">
              <p>Date: {flight.departureDate || "TBC"}</p>
              <p>Cabin: {flight.cabin}</p>
              <p>Travellers: {flight.travellerCount}</p>
              {flight.fare != null && <p>Provider base fare: {formatMoney(String(flight.fare), flight.fareCurrency)}</p>}
              {flight.taxes != null && <p>Provider taxes & fees: {formatMoney(String(flight.taxes), flight.taxesCurrency)}</p>}
              <p className="font-semibold text-[#e2b552]">Duffel total: {formatMoney(flight.totalAmountRaw, flight.currency)}</p>
              <p>Price source: Duffel {flight.liveMode ? "Live" : "Test"} API · IPNIA markup: {formatMoney(flight.ipniaMarkupAmount, flight.currency)}</p>
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-white/10 bg-[#0c1a2e] p-5 md:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#e2b552]">
              {isHotelOnly ? "Guests" : "Travellers"}
            </h2>
            <Link to="/booking/traveller-details" className="text-sm text-[#e2b552] hover:underline">
              Edit
            </Link>
          </div>
          <div className="mt-4 space-y-4">
            {state.travellers.map((t, i) => (
              <div key={t.id} className="border-t border-white/10 pt-4 first:border-0 first:pt-0">
                <p className="font-medium">{travellerFullName(t)}</p>
                <p className="mt-1 text-sm text-white/55">DOB: {t.dateOfBirth}</p>
                <p className="text-sm text-white/55">Nationality: {t.nationality}</p>
                <p className="text-sm text-white/55">
                  {t.email} · {t.phone}
                </p>
                {!isHotelOnly && isInternational && (
                  <p className="mt-1 text-sm text-white/55">
                    Passport {t.document.passportNumber} · {t.document.issuingCountry} · Exp{" "}
                    {t.document.expiryDate}
                  </p>
                )}
                <p className="mt-1 text-xs text-white/40">
                  {(t.type || "adult").charAt(0).toUpperCase() + (t.type || "adult").slice(1)} · #{i + 1}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0c1a2e] p-5 md:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#e2b552]">Hotel</h2>
            {!isHotelOnly && !state.hotel && (
              <Link to="/booking/hotel" className="text-sm text-[#e2b552] hover:underline">
                Add Hotel
              </Link>
            )}
          </div>
          {hotel ? (
            <div className="mt-3 space-y-1 text-sm text-white/70">
              <p className="text-base font-medium text-white">{hotel.name}</p>
              <p>{hotel.location}</p>
              <p>Room: {hotel.roomType}</p>
              <p>
                {hotel.checkIn} → {hotel.checkOut} · {hotel.nights} night
                {hotel.nights > 1 ? "s" : ""} · {hotel.guests} guest
                {hotel.guests > 1 ? "s" : ""}
              </p>
              {hotel.isDeposit ? (
                <p className="font-semibold text-[#e2b552]">
                  Booking deposit: {formatInr(hotel.totalPrice)}
                </p>
              ) : (
                <>
                  <p>
                    Room: {formatInr(hotel.roomPrice)} · Taxes: {formatInr(hotel.taxes)}
                  </p>
                  <p className="font-semibold text-[#e2b552]">Total: {formatInr(hotel.totalPrice)}</p>
                </>
              )}
            </div>
          ) : (
            <p className="mt-3 text-white/55">Hotel not added</p>
          )}
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0c1a2e] p-5 md:p-6">
          <h2 className="text-lg font-semibold text-[#e2b552]">Price Breakdown</h2>
          <dl className="mt-4 space-y-2 text-sm">
            {flight && (
              <>
                <Row label="Flight total (Duffel)" value={formatMoney(flight.totalAmountRaw, flight.currency)} />
              </>
            )}
            {hotel && (
              <Row
                label={hotel.isDeposit ? "Hotel booking deposit" : "Hotel"}
                value={formatInr(pb.hotelRoom)}
              />
            )}
            {hotel && !hotel.isDeposit && <Row label="Hotel Taxes" value={formatInr(pb.hotelTaxes)} />}
            {promo.quote && <Row label="IPNIA promotional credit" value={`−${promoMoney(promo.quote.creditMinor, promo.quote)}`} />}
            {pb.discount > 0 && <Row label="Discount" value={`−${formatInr(pb.discount)}`} />}
            <div className="border-t border-white/15 pt-3">
              <Row
                label={flight ? "Grand Total" : "Deposit Due Now"}
                value={promo.quote ? promoMoney(promo.quote.payableMinor, promo.quote) : flight ? formatMoney(flight.totalAmountRaw, flight.currency) : formatInr(pb.grandTotal)}
                strong
              />
            </div>
          </dl>
        </section>
        {promo.claimId && <div className="rounded-2xl border border-[#e2b552]/30 bg-[#0c1a2e] p-4 text-sm text-white/75">
          <p>{promo.error || (promo.quote ? "IPNIA credit applied to the customer payment. The airline fare remains unchanged." : "Checking promotional eligibility…")}</p>
          <button className="mt-2 text-[#e2b552] underline" onClick={promo.remove}>Remove promotional offer</button>
        </div>}

        <section className="rounded-2xl border border-white/10 bg-[#0c1a2e] p-5 md:p-6">
          <h2 className="text-lg font-semibold text-[#e2b552]">Important Information</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-white/65">
            <li>Please verify that all names and contact details entered above are correct before continuing.</li>
            {!isHotelOnly && isInternational && (
              <li>Passport details must match the travel document used for travel.</li>
            )}
            {flight && (
              <li>Flight tickets and PNR will be issued after supplier confirmation (not generated at payment alone).</li>
            )}
            {hotel?.isDeposit && (
              <li>
                You are paying a booking confirmation deposit. IPNIA will confirm the final stay amount and room
                availability after payment.
              </li>
            )}
          </ul>
        </section>

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-[#0c1a2e] p-5">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 accent-[#e2b552]"
            checked={state.reviewConsent}
            onChange={(e) => setReviewConsent(e.target.checked)}
          />
          <span className="text-sm text-white/80">
            I confirm that the traveller and booking details entered above are correct.
          </span>
        </label>

        <Button
          disabled={!state.reviewConsent || Boolean(promo.claimId && !promo.quote)}
          onClick={onContinue}
          className="bg-[#e2b552] font-semibold text-[#0a1628] hover:bg-[#e0b96a] disabled:opacity-40"
        >
          Continue to Payment
        </Button>
      </div>
    </BookingPageShell>
  );
};

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-4 ${strong ? "text-lg font-bold text-[#e2b552]" : "text-white/70"}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export default BookingReviewPage;
