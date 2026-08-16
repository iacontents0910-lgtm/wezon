import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useStore } from "@/context/StoreContext";
import api, { LOGO_URL } from "@/lib/api";
import { Lock, Check, ArrowLeft } from "lucide-react";
import { toast } from "sonner";

const PROMOS = { WEZON10: 0.1, BIENVENUE: 0.15 };

export default function Checkout() {
  const { cart, cartTotal, clearCart, user } = useStore();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [ship, setShip] = useState("standard");
  const [promo, setPromo] = useState("");
  const [discount, setDiscount] = useState(0);
  const [orderNum, setOrderNum] = useState(null);
  const [form, setForm] = useState({
    email: user?.email || "", first_name: "", last_name: "", address: "",
    city: "", zip: "", country: "France", phone: "",
  });
  const [card, setCard] = useState({ number: "", exp: "", cvc: "" });

  const shippingCost = ship === "express" ? 9.9 : 0;
  const discountAmt = cartTotal * discount;
  const total = Math.max(0, cartTotal - discountAmt + shippingCost);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const applyPromo = () => {
    const d = PROMOS[promo.trim().toUpperCase()];
    if (d) { setDiscount(d); toast.success(`Code appliqué : -${d * 100}%`); }
    else { setDiscount(0); toast.error("Code promo invalide"); }
  };

  const validateStep1 = () => {
    for (const k of ["email", "first_name", "last_name", "address", "city", "zip"]) {
      if (!form[k]) { toast.error("Veuillez compléter tous les champs de livraison"); return false; }
    }
    return true;
  };

  const pay = async (e) => {
    e.preventDefault();
    if (!card.number || !card.exp || !card.cvc) { toast.error("Renseignez les informations de carte"); return; }
    try {
      const { data } = await api.post("/orders", {
        items: cart.map((c) => ({ product_id: c.product_id, name: c.name, price: c.price, qty: c.qty, variant: c.variant, image: c.image })),
        address: form, shipping_method: ship, shipping_cost: shippingCost,
        subtotal: cartTotal, total, promo: promo || null,
      });
      setOrderNum(data.order_number);
      clearCart();
      setStep(3);
    } catch { toast.error("Erreur lors de la commande"); }
  };

  if (cart.length === 0 && step !== 3) {
    return (
      <div className="wrap" style={{ padding: "80px 20px", textAlign: "center" }}>
        <h2>Votre panier est vide</h2>
        <Link to="/boutique" className="btn btn-gold" style={{ marginTop: 20 }}>Découvrir la boutique</Link>
      </div>
    );
  }

  return (
    <div>
      <div style={{ borderBottom: "1px solid var(--line)" }}>
        <div className="wrap header-row" style={{ height: 76 }}>
          <Link to="/"><img src={LOGO_URL} alt="WEZON" style={{ height: 50 }} /></Link>
          <div className="eyebrow"><Lock size={13} /> Paiement chiffré & sécurisé (démo)</div>
          <Link to="/" className="icon-btn"><ArrowLeft size={20} /></Link>
        </div>
      </div>

      <div className="wrap" style={{ paddingBottom: 90 }}>
        <h1 style={{ fontSize: 34, marginTop: 40 }}>Finaliser la commande</h1>
        <div style={{ display: "flex", gap: 0, margin: "30px 0" }}>
          {["Livraison", "Paiement", "Confirmation"].map((s, i) => (
            <div key={s} style={{ flex: 1, textAlign: "center", paddingBottom: 14, borderBottom: `2px solid ${step >= i + 1 ? "var(--or)" : "var(--line)"}`, color: step >= i + 1 ? "var(--or-clair)" : "var(--pierre)", fontSize: 12, textTransform: "uppercase", letterSpacing: ".06em", fontWeight: 700 }} data-testid={`step-${i + 1}`}>
              {i + 1}. {s}
            </div>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 40, alignItems: "start" }} className="checkout-layout">
          <div>
            {step === 1 && (
              <div className="form-card" data-testid="checkout-step1">
                <h3 style={{ marginBottom: 20 }}>Coordonnées & livraison</h3>
                <div className="form-row single"><div className="field"><label>E-mail</label><input type="email" value={form.email} onChange={set("email")} data-testid="co-email" /></div></div>
                <div className="form-row"><div className="field"><label>Prénom</label><input value={form.first_name} onChange={set("first_name")} data-testid="co-firstname" /></div><div className="field"><label>Nom</label><input value={form.last_name} onChange={set("last_name")} data-testid="co-lastname" /></div></div>
                <div className="form-row single"><div className="field"><label>Adresse</label><input value={form.address} onChange={set("address")} data-testid="co-address" /></div></div>
                <div className="form-row"><div className="field"><label>Ville</label><input value={form.city} onChange={set("city")} data-testid="co-city" /></div><div className="field"><label>Code postal</label><input value={form.zip} onChange={set("zip")} data-testid="co-zip" /></div></div>
                <div className="form-row"><div className="field"><label>Pays</label><select value={form.country} onChange={set("country")}><option>France</option><option>Belgique</option><option>Suisse</option><option>Allemagne</option><option>Canada</option></select></div><div className="field"><label>Téléphone</label><input value={form.phone} onChange={set("phone")} /></div></div>
                <h3 style={{ margin: "18px 0 14px" }}>Mode de livraison</h3>
                <label className="ship-option facet-opt" style={{ border: "1px solid var(--line-strong)", padding: 16, borderRadius: 8, marginBottom: 10 }}><input type="radio" checked={ship === "standard"} onChange={() => setShip("standard")} /> Standard — 7 à 10 jours <span style={{ marginLeft: "auto", color: "var(--or-clair)", fontFamily: "var(--font-mono)" }}>Offerte</span></label>
                <label className="ship-option facet-opt" style={{ border: "1px solid var(--line-strong)", padding: 16, borderRadius: 8, marginBottom: 18 }}><input type="radio" checked={ship === "express"} onChange={() => setShip("express")} /> Express — 3 à 5 jours <span style={{ marginLeft: "auto", color: "var(--or-clair)", fontFamily: "var(--font-mono)" }}>9,90 €</span></label>
                <button className="btn btn-gold btn-block" onClick={() => validateStep1() && setStep(2)} data-testid="to-payment">Continuer vers le paiement</button>
              </div>
            )}

            {step === 2 && (
              <form className="form-card" onSubmit={pay} data-testid="checkout-step2">
                <h3 style={{ marginBottom: 20 }}>Paiement <span style={{ fontSize: 11, color: "var(--pierre)", fontFamily: "var(--font-mono)" }}>(démo — aucun débit réel)</span></h3>
                <div className="form-row single"><div className="field"><label>Numéro de carte</label><input placeholder="4242 4242 4242 4242" value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value })} data-testid="card-number" /></div></div>
                <div className="form-row"><div className="field"><label>Expiration</label><input placeholder="MM / AA" value={card.exp} onChange={(e) => setCard({ ...card, exp: e.target.value })} data-testid="card-exp" /></div><div className="field"><label>CVC</label><input placeholder="123" value={card.cvc} onChange={(e) => setCard({ ...card, cvc: e.target.value })} data-testid="card-cvc" /></div></div>
                <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
                  <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={() => setStep(1)}>Retour</button>
                  <button type="submit" className="btn btn-gold" style={{ flex: 3 }} data-testid="pay-now">Payer {total.toFixed(2)} €</button>
                </div>
              </form>
            )}

            {step === 3 && (
              <div className="form-card" style={{ textAlign: "center", padding: "60px 30px" }} data-testid="checkout-confirm">
                <div className="confirm-seal" style={{ width: 84, height: 84, borderRadius: "50%", margin: "0 auto 24px", background: "radial-gradient(circle at 34% 28%,var(--or-clair),var(--or) 45%,var(--bordeaux) 100%)", display: "grid", placeItems: "center", color: "var(--noir)" }}><Check size={36} /></div>
                <h2 style={{ fontSize: 30 }}>Merci pour votre commande !</h2>
                <div style={{ fontFamily: "var(--font-mono)", color: "var(--or-clair)", fontSize: 20, margin: "18px 0" }}>#{orderNum}</div>
                <p style={{ color: "var(--pierre)", maxWidth: 440, margin: "0 auto" }}>Un e-mail de confirmation vous a été envoyé. Suivez votre colis avec ce numéro depuis la page de suivi.</p>
                <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 26, flexWrap: "wrap" }}>
                  <Link to={`/suivi?n=${orderNum}`} className="btn btn-outline">Suivre ma commande</Link>
                  <Link to="/boutique" className="btn btn-gold">Continuer mes achats</Link>
                </div>
              </div>
            )}
          </div>

          {step !== 3 && (
            <div className="card" style={{ position: "sticky", top: 110 }}>
              <h3 style={{ fontSize: 17, marginBottom: 16 }}>Résumé</h3>
              {cart.map((c) => (
                <div className="cart-item" key={`${c.product_id}-${c.variant}`} style={{ marginBottom: 14 }}>
                  <img src={c.image} alt="" />
                  <div style={{ flex: 1 }}><h4>{c.name}</h4><div className="ci-meta">{c.variant} · x{c.qty}</div><div className="ci-price">{(c.price * c.qty).toFixed(2)} €</div></div>
                </div>
              ))}
              <div style={{ display: "flex", gap: 8, margin: "16px 0" }}>
                <input className="field" style={{ flex: 1, background: "var(--noir-3)", border: "1px solid var(--line-strong)", borderRadius: 6, padding: "11px 12px", color: "var(--blanc)" }} placeholder="Code promo (WEZON10)" value={promo} onChange={(e) => setPromo(e.target.value)} data-testid="promo-input" />
                <button className="btn btn-outline" onClick={applyPromo} data-testid="promo-apply">OK</button>
              </div>
              <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}><span>Sous-total</span><span>{cartTotal.toFixed(2)} €</span></div>
                {discount > 0 && <div style={{ display: "flex", justifyContent: "space-between", color: "var(--success)" }}><span>Remise</span><span>−{discountAmt.toFixed(2)} €</span></div>}
                <div style={{ display: "flex", justifyContent: "space-between" }}><span>Livraison</span><span>{shippingCost ? `${shippingCost.toFixed(2)} €` : "Offerte"}</span></div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 17, paddingTop: 10, borderTop: "1px solid var(--line)" }}><span>Total</span><strong style={{ color: "var(--or-clair)", fontFamily: "var(--font-mono)" }} data-testid="order-total">{total.toFixed(2)} €</strong></div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
