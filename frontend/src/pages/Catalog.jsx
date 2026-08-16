import React, { useEffect, useState, useCallback } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import api, { CATEGORY_LABELS } from "@/lib/api";
import ProductCard from "@/components/ProductCard";

export default function Catalog() {
  const { cat } = useParams();
  const [sp, setSp] = useSearchParams();
  const search = sp.get("search") || "";
  const [products, setProducts] = useState([]);
  const [filters, setFilters] = useState({ brands: [], colors: [], sizes: [], min_price: 0, max_price: 200 });
  const [loading, setLoading] = useState(true);

  const [color, setColor] = useState("");
  const [size, setSize] = useState("");
  const [brand, setBrand] = useState("");
  const [maxPrice, setMaxPrice] = useState(null);
  const [avail, setAvail] = useState(false);
  const [sort, setSort] = useState("featured");

  useEffect(() => { api.get("/filters").then(({ data }) => { setFilters(data); setMaxPrice(data.max_price); }); }, []);

  const fetchProducts = useCallback(() => {
    setLoading(true);
    const params = { sort };
    if (cat) params.category = cat;
    if (search) params.search = search;
    if (color) params.color = color;
    if (size) params.size = size;
    if (brand) params.brand = brand;
    if (maxPrice != null) params.max_price = maxPrice;
    if (avail) params.availability = "instock";
    api.get("/products", { params }).then(({ data }) => { setProducts(data); setLoading(false); });
  }, [cat, search, color, size, brand, maxPrice, avail, sort]);

  useEffect(() => { fetchProducts(); }, [fetchProducts]);

  const title = cat ? CATEGORY_LABELS[cat] : search ? `Résultats : « ${search} »` : "Toute la boutique";

  const reset = () => { setColor(""); setSize(""); setBrand(""); setAvail(false); setMaxPrice(filters.max_price); setSp({}); };

  return (
    <div className="wrap" style={{ padding: "30px 32px 90px" }}>
      <div className="breadcrumb"><Link to="/">Accueil</Link><span>/</span><Link to="/boutique">Boutique</Link>{cat && <><span>/</span><span style={{ color: "var(--blanc)" }}>{title}</span></>}</div>
      <div className="section-head">
        <div><span className="eyebrow">Catalogue Wezon</span><h2 data-testid="catalog-title">{title}</h2></div>
        <div className="field" style={{ minWidth: 200 }}>
          <select value={sort} onChange={(e) => setSort(e.target.value)} data-testid="sort-select">
            <option value="featured">Recommandés</option>
            <option value="new">Nouveautés</option>
            <option value="price_asc">Prix croissant</option>
            <option value="price_desc">Prix décroissant</option>
            <option value="rating">Mieux notés</option>
          </select>
        </div>
      </div>

      <div className="catalog-grid">
        <aside className="facet" data-testid="facet-panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: 13 }}>Filtres</strong>
            <button className="nav-link" style={{ fontSize: 11 }} onClick={reset} data-testid="reset-filters">Réinitialiser</button>
          </div>

          <h4>Prix max : {maxPrice}€</h4>
          <input type="range" min={filters.min_price} max={filters.max_price} value={maxPrice ?? filters.max_price} onChange={(e) => setMaxPrice(Number(e.target.value))} style={{ width: "100%", accentColor: "var(--or)" }} data-testid="price-slider" />

          <h4>Couleur</h4>
          <div className="swatches">
            {filters.colors.map((c) => {
              const hex = { Or: "#c9a24b", Bordeaux: "#6e1423", Noir: "#1c191e", Ivoire: "#e8e0d0" }[c] || "#888";
              return <button key={c} className={`facet-color ${color === c ? "active" : ""}`} style={{ background: hex }} title={c} onClick={() => setColor(color === c ? "" : c)} data-testid={`facet-color-${c}`} />;
            })}
          </div>

          <h4>Taille</h4>
          <div className="swatches">
            {filters.sizes.map((s) => <button key={s} className={`swatch-size ${size === s ? "active" : ""}`} onClick={() => setSize(size === s ? "" : s)} data-testid={`facet-size-${s}`}>{s}</button>)}
          </div>

          <h4>Marque</h4>
          {filters.brands.map((b) => (
            <label key={b} className="facet-opt"><input type="radio" name="brand" checked={brand === b} onChange={() => setBrand(brand === b ? "" : b)} onClick={() => brand === b && setBrand("")} />{b}</label>
          ))}

          <h4>Disponibilité</h4>
          <label className="facet-opt"><input type="checkbox" checked={avail} onChange={(e) => setAvail(e.target.checked)} data-testid="facet-instock" />En stock uniquement</label>
        </aside>

        <div>
          {loading ? <div className="spinner" /> : products.length === 0 ? (
            <div className="card" style={{ textAlign: "center", color: "var(--pierre)" }}>Aucun produit ne correspond à vos filtres.</div>
          ) : (
            <>
              <p style={{ color: "var(--pierre)", fontSize: 13, marginBottom: 18 }}>{products.length} produit(s)</p>
              <div className="product-grid">{products.map((p) => <ProductCard key={p.slug} p={p} />)}</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
