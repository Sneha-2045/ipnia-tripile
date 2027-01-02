import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { promoRequest, type PromoCampaign, type PromoClaim, type PromoType } from "@/services/flightPromotions";

export function FlightOfferDialog({ type, onClose, onUse }: {
  type: PromoType | null; onClose: () => void; onUse: (id: string) => void;
}) {
  const { user } = useAuth();
  const location = useLocation();
  const [campaign, setCampaign] = useState<PromoCampaign | null>(null);
  const [creditAvailable, setCreditAvailable] = useState(false);
  const [claim, setClaim] = useState<PromoClaim | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [birthDate, setBirthDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!type) return;
    let live = true;
    setClaim(null); setCampaign(null); setCreditAvailable(false); setAccepted(false); setConfirmed(false); setBirthDate(""); setError(""); setLoading(true);
    (async () => {
      const c = await promoRequest<{ policy: PromoCampaign; creditAvailable: boolean }>("eligibility");
      if (!live) return;
      setCampaign(c.policy);
      setCreditAvailable(c.creditAvailable);
      if (user) {
        const d = await promoRequest<{ claim: PromoClaim | null }>("claim");
        if (live) setClaim(d.claim);
      }
    })().catch(e => { if (live) setError(e.message); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [type, user, reload]);
  async function submit() {
    if (!type || !campaign || !accepted || !confirmed) return;
    setLoading(true); setError("");
    try {
      const d = await promoRequest<{ claim: PromoClaim }>("claim", {
        type, termsVersion: campaign.termsVersion, statusConfirmed: confirmed,
        ...(type === "senior" ? { birthDate } : {}),
      });
      setClaim(d.claim);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to submit request."); }
    finally { setLoading(false); }
  }
  async function acceptCampaign() {
    if (!claim || !campaign || !accepted) return;
    setLoading(true); setError("");
    try {
      await promoRequest("accept-terms", { claimId: claim.id, termsVersion: campaign.termsVersion });
      setClaim({ ...claim, termsAccepted: true });
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to accept terms."); }
    finally { setLoading(false); }
  }
  return <Dialog open={Boolean(type)} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90vh] overflow-y-auto bg-white text-[#17365a]">
      <DialogHeader>
        <DialogTitle>{type === "student" ? "Claim Student Offer" : "Claim Senior Offer"}</DialogTitle>
        <DialogDescription>Verify your eligibility for the $100 IPNIA flight credit.</DialogDescription>
      </DialogHeader>
      {loading ? <p role="status">Loading offer details…</p> : error ? <div>
        <p role="alert" className="text-sm text-red-700">{error}</p>
        <Button variant="outline" onClick={() => setReload(n => n + 1)}>Retry</Button>
      </div> : !user ? <Button asChild><Link to="/login" state={{ redirectTo: location.pathname + location.hash }}>Sign in to continue</Link></Button>
        : claim ? <div className="space-y-3 text-sm">
          <p>Verification status · {claim.status}</p>
          {claim.type !== type && <p>Your existing verification is for {claim.type} travel.</p>}
          {claim.status === "pending" && <p>Submit your {claim.type === "student" ? "student ID or current enrolment document" : "identity or age evidence"} through IPNIA’s approved verification process. <Link to="/contact" className="underline">Contact IPNIA</Link> for submission instructions. Your credit can be used after review.</p>}
          {claim.status === "rejected" && <p>Contact <Link to="/contact" className="underline">IPNIA</Link> for help with your verification.</p>}
          {claim.status === "approved" && creditAvailable && claim.termsAccepted === false && campaign && <div className="space-y-3">
            <p className="whitespace-pre-wrap rounded-lg bg-[#f3f6fa] p-3">{campaign.terms}</p>
            <label className="flex items-start gap-2"><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} /> I accept the promotion terms.</label>
            <Button disabled={!accepted} onClick={acceptCampaign}>Accept terms</Button>
          </div>}
          {claim.status === "approved" && creditAvailable && claim.termsAccepted !== false && <Button onClick={() => { onUse(claim.id); onClose(); }}>Use verified offer</Button>}
          {claim.status === "approved" && !creditAvailable && <p>Your eligibility is verified. Checkout will confirm the credit for a qualifying flight.</p>}
          <Button variant="outline" onClick={() => setReload(n => n + 1)}>Refresh status</Button>
        </div> : campaign && <div className="space-y-3 text-sm">
          <p>{type === "student" ? "You must be currently enrolled. A student ID or valid enrolment document will be reviewed by IPNIA." : `You must be at least ${campaign.seniorAge} on departure. IPNIA will review your identity and age evidence.`}</p>
          {type === "senior" && <label className="block">Date of birth
            <input className="mt-1 block rounded border p-2" type="date" value={birthDate} max={new Date().toISOString().slice(0, 10)} onChange={e => setBirthDate(e.target.value)} />
          </label>}
          <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
            {type === "student" ? "I confirm I am an enrolled student." : "I confirm the date of birth is correct."}</label>
          <p className="whitespace-pre-wrap rounded-lg bg-[#f3f6fa] p-3">{campaign.terms}</p>
          <label className="flex items-start gap-2"><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} /> I accept the promotion terms.</label>
          <Button disabled={!accepted || !confirmed || (type === "senior" && !birthDate)} onClick={submit}>Submit for verification</Button>
        </div>}
    </DialogContent>
  </Dialog>;
}
