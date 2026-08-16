import React from "react";
import { Link } from "react-router-dom";
import { Heart, Scale, Star } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { useI18n } from "@/context/I18nContext";
import { CATEGORY_LABELS } from "@/lib/api";

export function StarRating({ value = 5, count }) {
  return (
    <span className="stars" data-testid="star-rating">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={13} fill={i <= Math.round(value) ? "currentColor" : "none"} className={i <= Math.round(value) ? "" : "empty"} />
      ))}
      {count != null && <span style={{ color: "var(--pierre)", fontSize: 11, marginLeft: 4 }}>({count})</span>}
    </span>
  );
}

function badgeClass(b) {
  if (b === "Nouveau") return "new";
  if (b === "Bestseller") return "best";
  if (b === "Bientôt épuisé") return "low";
  return "";
}

export default function ProductCard({ p }) {
  const { addToCart, toggleWishlist, wishlist, toggleCompare, compare } = useStore();
  const { t } = useI18n();
  const inWish = wishlist.includes(p.slug);
  const inCompare = compare.find((x) => x.slug === p.slug);

  return (
    <div className="pcard" data-testid={`product-card-${p.slug}`}>
      <div className="pcard-badges">
        {(p.badges || []).slice(0, 2).map((b) => (
          <span key={b} className={`pcard-badge ${badgeClass(b)}`}>{b}</span>
        ))}
      </div>
      <div className="pcard-actions">
        <button className={`pcard-icon ${inWish ? "active" : ""}`} onClick={() => toggleWishlist(p.slug)} aria-label="Wishlist" data-testid={`wish-${p.slug}`}>
          <Heart size={15} fill={inWish ? "currentColor" : "none"} />
        </button>
        <button className={`pcard-icon ${inCompare ? "active" : ""}`} onClick={() => toggleCompare(p)} aria-label="Comparer" data-testid={`compare-${p.slug}`}>
          <Scale size={15} />
        </button>
      </div>
      <Link to={`/produit/${p.slug}`} className="pcard-media">
        <img src={p.images[0]} alt={p.name} loading="lazy" />
      </Link>
      <div className="pcard-body">
        <span className="pcard-cat">{CATEGORY_LABELS[p.category] || p.category}</span>
        <h3><Link to={`/produit/${p.slug}`}>{p.name}</Link></h3>
        <StarRating value={p.rating} count={p.reviews_count} />
        <div className="pcard-price">
          <span className="now">{p.price.toFixed(2)} €</span>
          {p.old_price && <span className="old">{p.old_price.toFixed(2)} €</span>}
        </div>
        <div className="pcard-add">
          <button className="btn btn-outline" data-testid={`add-${p.slug}`}
            onClick={() => addToCart({ product_id: p.slug, name: p.name, price: p.price, image: p.images[0], qty: 1 })}>
            {t("card.add")}
          </button>
        </div>
      </div>
    </div>
  );
}
