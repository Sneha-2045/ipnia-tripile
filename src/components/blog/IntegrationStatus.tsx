import { useCallback, useEffect, useState } from "react";
import { getApiBase } from "@/lib/apiBase";
import { getAuthToken } from "@/lib/authApi";

type Status = { database: string; integrations: Record<string, { configured: boolean; missing: string[] }> };

export default function IntegrationStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    try {
      const response = await fetch(`${getApiBase()}/api/admin/integrations`, {
        headers: { Authorization: `Bearer ${getAuthToken() || ""}` },
      });
      if (!response.ok) throw new Error("Integration status is unavailable.");
      setStatus(await response.json());
      setError("");
    } catch {
      setError("Integration status is unavailable. Check the backend connection.");
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return <section className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4 text-white">
    <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Backend integrations</h3><button type="button" onClick={() => void refresh()} className="text-sm text-[#f0ca72]">Refresh</button></div>
    <p className="mt-1 text-xs text-white/60">Configuration presence only. Provider connectivity is not tested here.</p>
    {error && <p role="status" className="mt-2 text-sm text-amber-200">{error}</p>}
    {status && <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(status.integrations).map(([name, item]) =>
      <div key={name} className="rounded-lg bg-black/15 p-3"><p className="text-sm font-semibold">{name}</p><p className={`text-xs ${item.configured ? "text-emerald-300" : "text-amber-200"}`}>{item.configured ? "Configured" : `Missing ${item.missing.join(", ")}`}</p></div>)}
      <p className="text-xs text-white/60">Database: {status.database}</p>
    </div>}
  </section>;
}
