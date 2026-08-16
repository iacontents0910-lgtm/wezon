import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "@/lib/api";
import { useStore } from "@/context/StoreContext";
import { User, MapPin, Package, Gift, LogOut, Heart } from "lucide-react";

const STATUS_MAP = {
  "en préparation": { cls: "prep", label: "En préparation", step: 1 },
  "expédiée": { cls: "ship", label: "Expédiée", step: 2 },
  "livrée": { cls: "deliv", label: "Livrée", step: 3 },
};

export default function Account() {
  const { user, authReady, logout } = useStore();
  const navigate = useNavigate();
  const [tab, setTab] = useState("infos");
  const [orders, setOrders] = useState([]);

  useEffect(() => { if (authReady && !user) navigate("/connexion"); }, [authReady, user]);
  useEffect(() => { if (user) api.get("/orders/mine").then(({ data }) => setOrders(data)); }, [user]);

  if (!authReady || !user) return <div className="spinner" />;

  const tier = user.points > 500 ? "Or" : user.points > 200 ? "Argent" : "Bronze";

  return (
    <div className="wrap" style={{ padding: "40px 32px 90px" }}>
      <div className="section-head"><div><span className="eyebrow">Mon espace</span><h2 data-testid="account-title">Bonjour, {user.name?.split(" ")[0]}</h2></div>
        <div className="points-badge" data-testid="loyalty-points"><Gift size={16} /> {user.points || 0} points · {tier}</div>
      </div>

      <div className="acct-grid">
        <aside className="acct-nav">
          <button className={tab === "infos" ? "active" : ""} onClick={() => setTab("infos")} data-testid="tab-infos"><User size={16} /> Infos perso</button>
          <button className={tab === "orders" ? "active" : ""} onClick={() => setTab("orders")} data-testid="tab-orders"><Package size={16} /> Mes commandes</button>
          <button className={tab === "address" ? "active" : ""} onClick={() => setTab("address")} data-testid="tab-address"><MapPin size={16} /> Adresses</button>
          <button className={tab === "loyalty" ? "active" : ""} onClick={() => setTab("loyalty")} data-testid="tab-loyalty"><Gift size={16} /> Fidélité</button>
          <Link to="/wishlist" className="acct-nav-link"><button><Heart size={16} /> Ma wishlist</button></Link>
          <button onClick={logout} style={{ color: "var(--bordeaux-clair)" }} data-testid="logout-btn"><LogOut size={16} /> Déconnexion</button>
        </aside>

        <div>
          {tab === "infos" && (
            <div className="card" data-testid="panel-infos">
              <h3 style={{ marginBottom: 18 }}>Informations personnelles</h3>
              <div className="form-row"><div className="field"><label>Nom</label><input defaultValue={user.name} /></div><div className="field"><label>E-mail</label><input defaultValue={user.email} disabled /></div></div>
              <div className="points-badge" style={{ marginTop: 10 }}>Membre {tier} · {user.points || 0} pts</div>
            </div>
          )}

          {tab === "orders" && (
            <div data-testid="panel-orders">
              {orders.length === 0 ? <div className="card" style={{ color: "var(--pierre)" }}>Aucune commande pour l'instant. <Link to="/boutique" style={{ color: "var(--or-clair)" }}>Découvrir la boutique →</Link></div> :
                orders.map((o) => {
                  const st = STATUS_MAP[o.status] || STATUS_MAP["en préparation"];
                  return (
                    <div className="card" key={o.id} style={{ marginBottom: 16 }} data-testid={`order-${o.order_number}`}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                        <div><strong style={{ fontFamily: "var(--font-mono)" }}>#{o.order_number}</strong><div style={{ fontSize: 12, color: "var(--pierre)" }}>{new Date(o.created_at).toLocaleDateString("fr-FR")}</div></div>
                        <span className={`status-pill ${st.cls}`}>{st.label}</span>
                      </div>
                      <div style={{ display: "flex", gap: 10, margin: "14px 0", flexWrap: "wrap" }}>
                        {o.items.map((it, i) => <img key={i} src={it.image} alt="" style={{ width: 54, height: 54, borderRadius: 6, objectFit: "cover" }} />)}
                        <div style={{ marginLeft: "auto", textAlign: "right" }}><div style={{ color: "var(--or-clair)", fontFamily: "var(--font-mono)" }}>{o.total.toFixed(2)} €</div></div>
                      </div>
                      <div style={{ display: "flex", gap: 4 }}>
                        {[1, 2, 3].map((s) => <div key={s} style={{ flex: 1, height: 4, borderRadius: 2, background: s <= st.step ? "var(--or)" : "var(--line)" }} />)}
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--pierre)", marginTop: 6 }}><span>Préparation</span><span>Expédiée</span><span>Livrée</span></div>
                    </div>
                  );
                })}
            </div>
          )}

          {tab === "address" && (
            <div className="card" data-testid="panel-address">
              <h3 style={{ marginBottom: 18 }}>Mes adresses</h3>
              {orders[0]?.address ? (
                <div style={{ border: "1px solid var(--line-strong)", borderRadius: 10, padding: 18 }}>
                  <strong>{orders[0].address.first_name} {orders[0].address.last_name}</strong>
                  <p style={{ color: "var(--pierre)", marginTop: 6 }}>{orders[0].address.address}<br />{orders[0].address.zip} {orders[0].address.city}<br />{orders[0].address.country}<br />{orders[0].address.phone}</p>
                </div>
              ) : <p style={{ color: "var(--pierre)" }}>Aucune adresse enregistrée. Elle sera sauvegardée lors de votre première commande.</p>}
            </div>
          )}

          {tab === "loyalty" && (
            <div className="card" data-testid="panel-loyalty">
              <h3 style={{ marginBottom: 8 }}>Programme de fidélité Wezon</h3>
              <p style={{ color: "var(--pierre)" }}>Gagnez 1 point par euro dépensé. Échangez vos points contre des remises exclusives.</p>
              <div className="points-badge" style={{ marginTop: 18, fontSize: 18 }}><Gift size={20} /> {user.points || 0} points</div>
              <div style={{ marginTop: 20 }}>
                {[{ t: "Bronze", p: 0 }, { t: "Argent", p: 200 }, { t: "Or", p: 500 }].map((lvl) => (
                  <div key={lvl.t} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid var(--line)", color: (user.points || 0) >= lvl.p ? "var(--or-clair)" : "var(--pierre)" }}>
                    <span>Palier {lvl.t}</span><span>{lvl.p} pts {(user.points || 0) >= lvl.p ? "✓" : ""}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
