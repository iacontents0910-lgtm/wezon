import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { X } from "lucide-react";
import { toast } from "sonner";

const STATUSES = ["en préparation", "expédiée", "livrée", "annulée"];
const cls = (s) => ({ "en préparation": "prep", "expédiée": "ship", "livrée": "deliv" }[s] || "prep");

export default function AdminOrders() {
  const [orders, setOrders] = useState([]);
  const [detail, setDetail] = useState(null);

  const load = () => api.get("/admin/orders").then(({ data }) => setOrders(data));
  useEffect(() => { load(); }, []);

  const updateStatus = async (id, status) => {
    await api.put(`/admin/orders/${id}/status`, { status });
    toast.success("Statut mis à jour");
    setOrders((os) => os.map((o) => (o.id === id ? { ...o, status } : o)));
    if (detail?.id === id) setDetail({ ...detail, status });
  };

  return (
    <div>
      <div className="section-head"><div><span className="eyebrow">Gestion</span><h2>Commandes & Clients ({orders.length})</h2></div></div>

      <div className="table-wrap">
        <table className="wtable">
          <thead><tr><th>N° Commande</th><th>Client</th><th>Adresse</th><th>Articles</th><th>Total</th><th>Statut</th><th></th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} data-testid={`order-row-${o.order_number}`}>
                <td style={{ fontFamily: "var(--font-mono)" }}>#{o.order_number}<div style={{ fontSize: 11, color: "var(--pierre)" }}>{new Date(o.created_at).toLocaleDateString("fr-FR")}</div></td>
                <td>{o.address.first_name} {o.address.last_name}<div style={{ fontSize: 11, color: "var(--pierre)" }}>{o.address.email}</div></td>
                <td style={{ fontSize: 12, color: "var(--pierre)" }}>{o.address.address}, {o.address.zip} {o.address.city}, {o.address.country}</td>
                <td>{o.items.reduce((s, i) => s + i.qty, 0)}</td>
                <td style={{ color: "var(--or-clair)", fontFamily: "var(--font-mono)" }}>{o.total.toFixed(2)} €</td>
                <td>
                  <select value={o.status} onChange={(e) => updateStatus(o.id, e.target.value)} className={`status-pill ${cls(o.status)}`} style={{ background: "var(--noir-3)", border: "1px solid var(--line-strong)", padding: "6px 8px", borderRadius: 6, color: "var(--blanc)" }} data-testid={`status-${o.order_number}`}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td><button className="nav-link" style={{ fontSize: 11 }} onClick={() => setDetail(o)} data-testid={`view-${o.order_number}`}>Détails</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {detail && (
        <div className="overlay open" style={{ display: "grid", placeItems: "center", zIndex: 500, padding: 20 }} onClick={() => setDetail(null)}>
          <div className="card" style={{ maxWidth: 560, width: "100%" }} onClick={(e) => e.stopPropagation()} data-testid="order-detail">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}><h3 style={{ fontFamily: "var(--font-mono)" }}>#{detail.order_number}</h3><button className="close-btn" onClick={() => setDetail(null)}><X size={16} /></button></div>
            <div style={{ border: "1px solid var(--line-strong)", borderRadius: 10, padding: 16, marginBottom: 16 }}>
              <strong>{detail.address.first_name} {detail.address.last_name}</strong>
              <p style={{ color: "var(--pierre)", fontSize: 13, marginTop: 6 }}>{detail.address.email} · {detail.address.phone}<br />{detail.address.address}<br />{detail.address.zip} {detail.address.city}, {detail.address.country}</p>
            </div>
            {detail.items.map((it, i) => (
              <div className="cart-item" key={i} style={{ marginBottom: 12 }}><img src={it.image} alt="" /><div style={{ flex: 1 }}><h4>{it.name}</h4><div className="ci-meta">{it.variant} · x{it.qty}</div></div><div className="ci-price">{(it.price * it.qty).toFixed(2)} €</div></div>
            ))}
            <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 14, borderTop: "1px solid var(--line)", marginTop: 10 }}><span>Total</span><strong style={{ color: "var(--or-clair)", fontFamily: "var(--font-mono)" }}>{detail.total.toFixed(2)} €</strong></div>
          </div>
        </div>
      )}
    </div>
  );
}
