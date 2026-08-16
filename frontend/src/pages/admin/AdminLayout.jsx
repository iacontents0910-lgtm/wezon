import React, { useEffect } from "react";
import { NavLink, Outlet, useNavigate, Link } from "react-router-dom";
import { useStore } from "@/context/StoreContext";
import { LayoutDashboard, Package, Package2, ShoppingCart, DownloadCloud, LogOut, ExternalLink } from "lucide-react";

export default function AdminLayout() {
  const { user, authReady, logout } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (authReady && (!user || user.role !== "admin")) navigate("/admin/login");
  }, [authReady, user]);

  if (!authReady) return <div className="spinner" />;
  if (!user || user.role !== "admin") return null;

  const nav = ({ isActive }) => (isActive ? "active" : "");

  return (
    <div className="admin-shell">
      <aside className="admin-side">
        <div className="logo-mono">✦ WEZON</div>
        <div className="tag">Console Admin</div>
        <nav>
          <NavLink to="/admin" end className={nav} data-testid="nav-dashboard">{({ isActive }) => <><LayoutDashboard size={16} /> Tableau de bord</>}</NavLink>
          <NavLink to="/admin/produits" className={nav} data-testid="nav-products"><Package size={16} /> Produits</NavLink>
          <NavLink to="/admin/packs" className={nav} data-testid="nav-bundles"><Package2 size={16} /> Packs & Bundles</NavLink>
          <NavLink to="/admin/commandes" className={nav} data-testid="nav-orders"><ShoppingCart size={16} /> Commandes</NavLink>
          <NavLink to="/admin/import" className={nav} data-testid="nav-import"><DownloadCloud size={16} /> Import DSers</NavLink>
        </nav>
        <div style={{ marginTop: 30, borderTop: "1px solid var(--line)", paddingTop: 16 }}>
          <Link to="/" className="admin-side-link"><button style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", background: "none", border: "none", color: "var(--pierre)", padding: "12px 14px", fontSize: 13, fontWeight: 600 }}><ExternalLink size={16} /> Voir la boutique</button></Link>
          <button onClick={() => { logout(); navigate("/admin/login"); }} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", background: "none", border: "none", color: "var(--bordeaux-clair)", padding: "12px 14px", fontSize: 13, fontWeight: 600 }} data-testid="admin-logout"><LogOut size={16} /> Déconnexion</button>
        </div>
      </aside>
      <main className="admin-main"><Outlet /></main>
    </div>
  );
}
