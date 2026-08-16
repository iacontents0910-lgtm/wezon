import React, { useState } from "react";
import api, { CATEGORY_LABELS } from "@/lib/api";
import { DownloadCloud, Sparkles, Check } from "lucide-react";
import { toast } from "sonner";

export default function AdminImport() {
  const [url, setUrl] = useState("");
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [imported, setImported] = useState([]);

  const doPreview = async (e) => {
    e.preventDefault();
    if (!url.trim()) return;
    setLoading(true); setPreview(null);
    try { const { data } = await api.post("/admin/import/preview", { url }); setPreview(data); }
    catch { toast.error("Impossible de récupérer le produit"); }
    setLoading(false);
  };

  const confirm = async () => {
    try {
      const { data } = await api.post("/admin/import/confirm", preview);
      toast.success(`« ${data.name} » importé dans le catalogue`);
      setImported((im) => [data, ...im]);
      setPreview(null); setUrl("");
    } catch { toast.error("Erreur d'import"); }
  };

  return (
    <div>
      <div className="section-head"><div><span className="eyebrow">Sourcing</span><h2>Import produits — AliExpress via DSers</h2></div></div>

      <div className="card" style={{ marginBottom: 20 }}>
        <p style={{ color: "var(--pierre)", fontSize: 13, marginBottom: 16 }}>
          Collez l'URL d'un produit AliExpress. La connexion DSers récupère les visuels, les variantes et applique automatiquement votre marge.
          <span style={{ color: "var(--or-dim)" }}> (Mode démo — connectez vos clés DSers pour l'import réel.)</span>
        </p>
        <form onSubmit={doPreview} style={{ display: "flex", gap: 12, alignItems: "flex-end" }}>
          <div className="field" style={{ flex: 1 }}><label>URL produit AliExpress</label><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.aliexpress.com/item/..." data-testid="import-url" /></div>
          <button className="btn btn-gold" disabled={loading} data-testid="import-preview"><DownloadCloud size={16} /> {loading ? "…" : "Récupérer"}</button>
        </form>
      </div>

      {preview && (
        <div className="card" style={{ marginBottom: 20 }} data-testid="import-result">
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
            <img src={preview.images[0]} alt="" style={{ width: 160, height: 160, borderRadius: 10, objectFit: "cover" }} />
            <div style={{ flex: 1, minWidth: 240 }}>
              <span className="eyebrow"><Sparkles size={12} /> {preview.source}</span>
              <h3 style={{ margin: "8px 0" }}>{preview.name}</h3>
              <p style={{ color: "var(--pierre)", fontSize: 13 }}>{preview.description}</p>
              <div style={{ display: "flex", gap: 20, marginTop: 14, flexWrap: "wrap" }}>
                <div><div style={{ fontSize: 11, color: "var(--pierre)" }}>Coût fournisseur</div><strong style={{ fontFamily: "var(--font-mono)" }}>{preview.cost} €</strong></div>
                <div><div style={{ fontSize: 11, color: "var(--pierre)" }}>Prix de vente</div><strong style={{ fontFamily: "var(--font-mono)", color: "var(--or-clair)" }}>{preview.price} €</strong></div>
                <div><div style={{ fontSize: 11, color: "var(--pierre)" }}>Catégorie</div><strong>{CATEGORY_LABELS[preview.category]}</strong></div>
                <div><div style={{ fontSize: 11, color: "var(--pierre)" }}>Stock</div><strong>{preview.stock}</strong></div>
              </div>
            </div>
          </div>
          <button className="btn btn-gold" style={{ marginTop: 18 }} onClick={confirm} data-testid="import-confirm"><Check size={16} /> Importer dans le catalogue</button>
        </div>
      )}

      {imported.length > 0 && (
        <div className="card">
          <h4 style={{ fontFamily: "var(--font-mono)", fontSize: 12, textTransform: "uppercase", color: "var(--or-dim)", marginBottom: 14 }}>Importés cette session</h4>
          {imported.map((p) => (
            <div key={p.slug} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
              <img src={p.images[0]} alt="" style={{ width: 36, height: 36, borderRadius: 6, objectFit: "cover" }} />
              <span style={{ flex: 1 }}>{p.name}</span>
              <span className="status-pill deliv">Importé ✓</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
