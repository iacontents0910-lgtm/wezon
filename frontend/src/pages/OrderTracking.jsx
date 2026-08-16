import React, { useState, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import api from "@/lib/api";
import { Package, Truck, Check, Search } from "lucide-react";

const STEPS = ["en préparation", "expédiée", "livrée"];

export default function OrderTracking() {
  const [sp] = useSearchParams();
  const [num, setNum] = useState(sp.get("n") || "");
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  const track = async (n) => {
    setError(""); setOrder(null);
    try { const { data } = await api.get(`/orders/track/${n}`); setOrder(data); }
    catch { setError("Aucune commande trouvée avec ce numéro."); }
  };

  useEffect(() => { if (sp.get("n")) track(sp.get("n")); }, []);

  const stepIndex = order ? STEPS.indexOf(order.status) : -1;

  return (
    <div className="wrap" style={{ padding: "40px 32px 90px", maxWidth: 760 }}>
      <div className="section-head" style={{ display: "block" }}><span className="eyebrow">Suivi</span><h2>Suivre ma commande</h2></div>
      <form className="form-card" onSubmit={(e) => { e.preventDefault(); track(num); }} style={{ display: "flex", gap: 12, alignItems: "flex-end" }}>
        <div className="field" style={{ flex: 1 }}><label>Numéro de commande</label><input value={num} onChange={(e) => setNum(e.target.value)} placeholder="WZ-000000" data-testid="track-input" /></div>
        <button className="btn btn-gold" data-testid="track-submit"><Search size={16} /> Suivre</button>
      </form>

      {error && <div className="card" style={{ marginTop: 20, color: "var(--bordeaux-clair)" }}>{error}</div>}

      {order && (
        <div className="card" style={{ marginTop: 24 }} data-testid="track-result">
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div><strong style={{ fontFamily: "var(--font-mono)" }}>#{order.order_number}</strong><div style={{ fontSize: 12, color: "var(--pierre)" }}>Commandé le {new Date(order.created_at).toLocaleDateString("fr-FR")}</div></div>
            <span className="status-pill deliv" style={{ height: "fit-content" }}>{order.status}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", margin: "34px 0" }}>
            {STEPS.map((s, i) => (
              <React.Fragment key={s}>
                <div style={{ textAlign: "center", flexShrink: 0 }}>
                  <div style={{ width: 46, height: 46, borderRadius: "50%", display: "grid", placeItems: "center", background: i <= stepIndex ? "linear-gradient(180deg,var(--or-clair),var(--or))" : "var(--noir-3)", color: i <= stepIndex ? "var(--noir)" : "var(--pierre)", border: "1px solid var(--line-strong)" }}>
                    {i === 0 ? <Package size={20} /> : i === 1 ? <Truck size={20} /> : <Check size={20} />}
                  </div>
                  <div style={{ fontSize: 11, marginTop: 8, color: i <= stepIndex ? "var(--or-clair)" : "var(--pierre)", textTransform: "capitalize" }}>{s}</div>
                </div>
                {i < STEPS.length - 1 && <div style={{ flex: 1, height: 2, background: i < stepIndex ? "var(--or)" : "var(--line)", margin: "0 8px", marginBottom: 22 }} />}
              </React.Fragment>
            ))}
          </div>
          <div style={{ borderTop: "1px solid var(--line)", paddingTop: 16 }}>
            {order.items.map((it, i) => (
              <div className="cart-item" key={i} style={{ marginBottom: 12 }}><img src={it.image} alt="" /><div style={{ flex: 1 }}><h4>{it.name}</h4><div className="ci-meta">{it.variant} · x{it.qty}</div></div><div className="ci-price">{(it.price * it.qty).toFixed(2)} €</div></div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
