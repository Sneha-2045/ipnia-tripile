import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, GraduationCap, HeartHandshake } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { promoRequest, selectPromo, usd, type PromoCampaign, type PromoClaim, type PromoType } from "@/services/flightPromotions";

const cards = [
  { type: "student" as const, title: "Student international travel", image: "/assets/ipnia/education-travel.jpg",
    alt: "Students walking together on a university campus", icon: GraduationCap, cta: "Claim Student Offer",
    description: "Your student journey deserves more savings. Explore international flights for study and adventure." },
  { type: "senior" as const, title: "Senior citizen international travel", image: "/assets/deals/senior-travel.jpg",
    alt: "An older couple relaxing on a beach", icon: HeartHandshake, cta: "Claim Senior Offer",
    description: "Explore the world with greater savings on eligible international flight bookings." },
];
function creditLabel(cents: number) {
  return cents % 100 === 0 ? `$${cents / 100}` : usd(cents);
}

export function FlightPromotionCards() {
  const { user } = useAuth();
  const [campaign, setCampaign] = useState<PromoCampaign | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [type, setType] = useState<PromoType | null>(null);
  const [claim, setClaim] = useState<PromoClaim | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    promoRequest<{ campaign: PromoCampaign | null }>("campaign").then(d => setCampaign(d.campaign))
      .catch(() => setCampaign(null)).finally(() => setLoaded(true));
  }, []);
  useEffect(() => {
    if (!type || !user || !campaign) return;
    let live = true;
    promoRequest<{ claim: PromoClaim | null }>("claim").then(d => { if (live) setClaim(d.claim); })
      .catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [type, user, campaign]);
  async function apply() {
    if (!type || !campaign || !accepted) return;
    setBusy(true); setError("");
    try {
      const d = await promoRequest<{ claim: PromoClaim }>("claim", { type, termsVersion: campaign.termsVersion });
      setClaim(d.claim);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to submit request."); }
    finally { setBusy(false); }
  }
  return <>
    <div className="grid gap-6 lg:grid-cols-2">
      {cards.map(({ type: kind, title, image, alt, icon: Icon, cta, description }) => <article key={kind}
        className="group overflow-hidden rounded-3xl border border-[#dce4ed] bg-white shadow-[0_12px_36px_rgba(20,45,75,.07)]">
        <div className="relative h-48 overflow-hidden sm:h-56">
          <img src={image} alt={alt} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
          <span className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full bg-[#102942] px-3 py-1.5 text-xs font-semibold text-[#f1cf78]"><Icon className="h-4 w-4" /> {kind === "student" ? "Student travel" : "Senior travel"}</span>
        </div>
        <div className="p-6 sm:p-7">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-[#956b12]">{campaign ? `${creditLabel(campaign.amountUsdCents)} off · IPNIA credit` : "International flight programme"}</p>
          <h3 className="mt-2 font-heading text-2xl font-bold text-[#17365a]">{campaign ? `${creditLabel(campaign.amountUsdCents)} OFF International Flights for ${kind === "student" ? "Students" : "Senior Citizens"}` : title}</h3>
          <p className="mt-3 text-sm leading-6 text-[#51647b]">{campaign
            ? kind === "student" ? `Your student journey deserves more savings. Enjoy an exclusive ${creditLabel(campaign.amountUsdCents)} discount on eligible international flight bookings with IPNIA.`
              : `Explore the world with greater savings. Enjoy an exclusive ${creditLabel(campaign.amountUsdCents)} discount on eligible international flight bookings with IPNIA.`
            : description}</p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button disabled={!loaded || !campaign} className="bg-[#17365a] text-white hover:bg-[#244b73]" onClick={() => {
              setClaim(null); setAccepted(false); setError(""); setType(kind);
            }}>{cta} <ArrowRight className="ml-2 h-4 w-4" /></Button>
            {!campaign && loaded && <span className="text-xs text-[#64758a]">Offer currently unavailable</span>}
          </div>
          {kind === "senior" && <p className="mt-3 text-[11px] text-[#64758a]">Photo by <a className="underline" href="https://commons.wikimedia.org/wiki/File:An_old_couple_relaxing_on_the_beach.jpg">Hector Alejandro</a>, <a className="underline" href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a> · resized</p>}
        </div>
      </article>)}
    </div>
    <Dialog open={Boolean(type)} onOpenChange={open => { if (!open) setType(null); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto bg-white text-[#17365a]">
        <DialogHeader><DialogTitle>{type === "student" ? "Claim Student Offer" : "Claim Senior Offer"}</DialogTitle>
          <DialogDescription>Eligibility is reviewed before any credit can be used.</DialogDescription></DialogHeader>
        {!user ? <Button asChild><Link to="/login" state={{ redirectTo: "/deals#special-offers" }}>Sign in to continue</Link></Button>
          : claim ? <div className="space-y-3">
            <p>Request status · {claim.status}</p>
            <p className="break-all text-xs text-[#64758a]">Request reference · {claim.id}</p>
            {claim.type !== type && <p className="text-sm">You already have a {claim.type} request for this campaign.</p>}
            {claim.status === "pending" && <p className="text-sm">Contact <Link to="/contact" className="underline">IPNIA</Link> to complete the approved evidence review process. Return here to check your status.</p>}
            {claim.status === "approved" && !claim.used && <Button asChild><Link to="/flights/search" onClick={() => selectPromo(claim.id)}>Use offer on a flight</Link></Button>}
            {claim.used && <p>This offer has already been reserved or used.</p>}
            <Button variant="outline" onClick={async () => { try { const d = await promoRequest<{ claim: PromoClaim | null }>("claim"); setClaim(d.claim); } catch (e) { setError(String(e)); } }}>Refresh status</Button>
          </div> : <div className="space-y-3 text-sm">
            <p>{type === "student" ? "Current student status must be verified through IPNIA’s review process." : `You must be at least ${campaign?.seniorAge} on departure. IPNIA will review identity and age evidence.`}</p>
            <p>Eligible international USD fares must exceed the credit. The verified person must be the primary traveller.</p>
            <p className="whitespace-pre-wrap rounded-lg bg-[#f3f6fa] p-3">{campaign?.terms}</p>
            <label className="flex items-start gap-2"><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} /> I accept the promotion terms.</label>
            <Button disabled={!accepted || busy} onClick={apply}>Submit for review</Button>
          </div>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </DialogContent>
    </Dialog>
  </>;
}
