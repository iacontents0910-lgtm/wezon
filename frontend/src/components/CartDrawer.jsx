import React from "react";
import { useNavigate } from "react-router-dom";
import { X, Trash2 } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { useI18n } from "@/context/I18nContext";

export default function CartDrawer() {
  const { cartOpen, setCartOpen, cart, updateQty, removeFromCart, cartTotal } = useStore();
  const { t } = useI18n();
  const navigate = useNavigate();

  const go = () => { setCartOpen(false); navigate("/checkout"); };

  return (
    <>
      <div className={`overlay ${cartOpen ? "open" : ""}`} onClick={() => setCartOpen(false)} />
      <aside className={`cart-drawer ${cartOpen ? "open" : ""}`} data-testid="cart-drawer">
        <div className="cart-head">
          <h3>{t("cart.title")} ({cart.reduce((s, x) => s + x.qty, 0)})</h3>
          <button className="close-btn" onClick={() => setCartOpen(false)} data-testid="close-cart"><X size={18} /></button>
        </div>
        <div className="cart-items">
          {cart.length === 0 && <div className="cart-empty">{t("cart.empty")}</div>}
          {cart.map((item) => {
            const key = `${item.product_id}__${item.variant || ""}`;
            return (
              <div className="cart-item" key={key} data-testid={`cart-item-${item.product_id}`}>
                <img src={item.image} alt={item.name} />
                <div style={{ flex: 1 }}>
                  <h4>{item.name}</h4>
                  {item.variant && <div className="ci-meta">{item.variant}</div>}
                  <div className="ci-price">{item.price.toFixed(2)} €</div>
                  <div className="ci-qty">
                    <button onClick={() => updateQty(key, -1)}>−</button>
                    <span>{item.qty}</span>
                    <button onClick={() => updateQty(key, 1)}>+</button>
                    <button style={{ marginLeft: "auto", color: "var(--pierre)" }} onClick={() => removeFromCart(key)}><Trash2 size={15} /></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="cart-foot">
          <div className="cart-sub"><span>{t("cart.subtotal")}</span><strong data-testid="cart-subtotal">{cartTotal.toFixed(2)} €</strong></div>
          <button className="btn btn-gold btn-block" disabled={cart.length === 0} onClick={go} data-testid="checkout-btn">{t("cart.checkout")}</button>
        </div>
      </aside>
    </>
  );
}
