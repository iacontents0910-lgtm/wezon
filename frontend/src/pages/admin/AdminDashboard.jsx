import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { AreaChart, Area, LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { TrendingUp, ShoppingCart, Users, Eye, Percent, Euro, Package, Calendar, RotateCcw } from "lucide-react";
import { CATEGORY_LABELS } from "@/lib/api";
import { toast } from "sonner";

const GOLD = "#c9a24b", BORD = "#96233a", TEAL = "#3f6a7a", GREEN = "#7a9b6e", PURPLE = "#7a6a96";
const PIE_COLORS = [GOLD, BORD, TEAL, GREEN, PURPLE];

const tooltipStyle = { background: "#1c191e", border: "1px solid rgba(201,162,75,0.32)", borderRadius: 8, color: "#f4efe4", fontSize: 12 };

function KPI({ icon, label, value, delta }) {
  return (
    <div className="kpi" data-testid={`kpi-${label}`}>
      <div style={{ display: "flex", justifyContent: "space-between" }}><span className="label">{label}</span><span style={{ color: "var(--or-dim)" }}>{icon}</span></div>
      <div className="val">{value}</div>
      {delta && <div className="delta"><TrendingUp size={12} style={{ display: "inline" }} /> {delta}</div>}
    </div>
  );
}

export default function AdminDashboard() {
  const [d, setD] = useState(null);
  const today = new Date().toISOString().slice(0, 10);
  const ago = new Date(Date.now() - 13 * 86400000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(ago);
  const [to, setTo] = useState(today);

  const load = (f = from, t = to) => api.get("/admin/analytics", { params: { from_date: f, to_date: t } }).then(({ data }) => setD(data));
  useEffect(() => { load(); }, []);

  const reset = async () => {
    if (!window.confirm("Remettre TOUS les compteurs à zéro ? Cette action supprime les commandes de démonstration et remet les ventes/statistiques à zéro. Irréversible.")) return;
    await api.post("/admin/analytics/reset");
    toast.success("Compteurs remis à zéro");
    load();
  };

  const setQuick = (days) => {
    const f = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
    setFrom(f); setTo(today); load(f, today);
  };

  if (!d) return <div className="spinner" />;
  const k = d.kpis;

  return (
    <div>
      <div className="section-head" style={{ marginBottom: 18 }}><div><span className="eyebrow">Analytique</span><h2>Tableau de bord — Ventes & Trafic</h2></div>
        {d.reset && <span className="status-pill deliv">Compteurs remis à zéro</span>}
      </div>

      <div className="analytics-toolbar" data-testid="analytics-toolbar">
        <div className="field"><label>Du</label><input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} data-testid="date-from" /></div>
        <div className="field"><label>Au</label><input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} data-testid="date-to" /></div>
        <button className="btn btn-gold" onClick={() => load()} data-testid="apply-range"><Calendar size={15} /> Appliquer</button>
        <div style={{ display: "flex", gap: 6 }}>
          <button className="btn btn-outline" style={{ padding: "10px 14px" }} onClick={() => setQuick(7)} data-testid="quick-7">7 j</button>
          <button className="btn btn-outline" style={{ padding: "10px 14px" }} onClick={() => setQuick(14)} data-testid="quick-14">14 j</button>
          <button className="btn btn-outline" style={{ padding: "10px 14px" }} onClick={() => setQuick(30)} data-testid="quick-30">30 j</button>
        </div>
        <span className="range-chip">Période : {d.range.from} → {d.range.to}</span>
        <button className="btn btn-bordeaux" style={{ marginLeft: "auto" }} onClick={reset} data-testid="reset-counters"><RotateCcw size={15} /> Remettre à zéro</button>
      </div>

      <div className="kpi-grid" style={{ marginBottom: 16 }}>
        <KPI icon={<Euro size={16} />} label="Revenu total" value={`${k.revenue.toLocaleString("fr-FR")} €`} delta={d.reset ? null : "+12,4% vs période préc."} />
        <KPI icon={<ShoppingCart size={16} />} label="Commandes" value={k.orders} delta={d.reset ? null : "+8,1%"} />
        <KPI icon={<Eye size={16} />} label="Visites" value={k.visits.toLocaleString("fr-FR")} delta={d.reset ? null : "+5,6%"} />
        <KPI icon={<Percent size={16} />} label="Taux conversion" value={`${k.conversion}%`} delta={d.reset ? null : "+0,3 pt"} />
      </div>
      <div className="kpi-grid" style={{ marginBottom: 26 }}>
        <KPI icon={<Euro size={16} />} label="Panier moyen" value={`${k.aov} €`} />
        <KPI icon={<Users size={16} />} label="Clients" value={k.customers} />
        <KPI icon={<Package size={16} />} label="Produits" value={k.products} />
        <KPI icon={<TrendingUp size={16} />} label="Stock faible" value={d.low_stock.length} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 16, marginBottom: 16 }} className="dash-row">
        <div className="chart-card">
          <h4>Chiffre d'affaires ({d.sales_series.length} jours)</h4>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={d.sales_series}>
              <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={GOLD} stopOpacity={0.5} /><stop offset="100%" stopColor={GOLD} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(201,162,75,0.1)" />
              <XAxis dataKey="date" stroke="#948d84" fontSize={11} /><YAxis stroke="#948d84" fontSize={11} />
              <Tooltip contentStyle={tooltipStyle} />
              <Area type="monotone" dataKey="revenue" stroke={GOLD} strokeWidth={2} fill="url(#g1)" name="Revenu (€)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="chart-card">
          <h4>Sources de trafic</h4>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={d.traffic_sources} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={90} paddingAngle={3}>
                {d.traffic_sources.map((e, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${v}%`} />
            </PieChart>
          </ResponsiveContainer>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            {d.traffic_sources.map((s, i) => <span key={i} style={{ fontSize: 11, color: "var(--pierre)", display: "flex", alignItems: "center", gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: PIE_COLORS[i % PIE_COLORS.length] }} />{s.name}</span>)}
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }} className="dash-row">
        <div className="chart-card">
          <h4>Trafic — Visites & conversion</h4>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={d.traffic_series}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(201,162,75,0.1)" />
              <XAxis dataKey="date" stroke="#948d84" fontSize={11} /><YAxis stroke="#948d84" fontSize={11} />
              <Tooltip contentStyle={tooltipStyle} />
              <Line type="monotone" dataKey="visits" stroke={TEAL} strokeWidth={2} dot={false} name="Visites" />
              <Line type="monotone" dataKey="unique" stroke={GREEN} strokeWidth={2} dot={false} name="Visiteurs uniques" />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="chart-card">
          <h4>Ventes par catégorie</h4>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={d.category_sales.map((c) => ({ ...c, label: CATEGORY_LABELS[c.category] || c.category }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(201,162,75,0.1)" />
              <XAxis dataKey="label" stroke="#948d84" fontSize={9} interval={0} angle={-15} textAnchor="end" height={50} /><YAxis stroke="#948d84" fontSize={11} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${v} €`} />
              <Bar dataKey="revenue" fill={BORD} radius={[4, 4, 0, 0]} name="Revenu (€)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 16 }} className="dash-row">
        <div className="chart-card">
          <h4>Top produits</h4>
          <div className="table-wrap" style={{ border: "none" }}>
            <table className="wtable">
              <thead><tr><th>Produit</th><th>Vendus</th><th>Revenu</th><th>Stock</th></tr></thead>
              <tbody>
                {d.top_products.map((p, i) => (
                  <tr key={i} data-testid={`top-product-${i}`}>
                    <td><div style={{ display: "flex", gap: 10, alignItems: "center" }}><img src={p.image} alt="" style={{ width: 38, height: 38, borderRadius: 6, objectFit: "cover" }} />{p.name}</div></td>
                    <td>{p.sold}</td><td style={{ color: "var(--or-clair)", fontFamily: "var(--font-mono)" }}>{p.revenue.toLocaleString("fr-FR")} €</td>
                    <td>{p.stock < 20 ? <span className="status-pill prep">{p.stock}</span> : p.stock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="chart-card">
          <h4>Alertes stock faible</h4>
          {d.low_stock.length === 0 ? <p style={{ color: "var(--pierre)", fontSize: 13 }}>Aucune alerte.</p> :
            d.low_stock.map((s, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid var(--line)", fontSize: 13 }}>
                <span>{s.name}</span><span className="status-pill low" style={{ background: "rgba(150,35,58,.2)", color: "var(--bordeaux-clair)" }}>{s.stock} en stock</span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
