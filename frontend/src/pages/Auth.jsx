import React, { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "@/lib/api";
import { useStore } from "@/context/StoreContext";
import { toast } from "sonner";

export default function Auth() {
  const [tab, setTab] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const { loginWithToken, user } = useStore();
  const navigate = useNavigate();

  useEffect(() => { if (user) navigate(user.role === "admin" ? "/admin" : "/compte"); }, [user]);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const url = tab === "login" ? "/auth/login" : "/auth/register";
      const payload = tab === "login" ? { email: form.email, password: form.password } : form;
      const { data } = await api.post(url, payload);
      loginWithToken(data.token, data.user);
      toast.success(tab === "login" ? "Bienvenue !" : "Compte créé avec succès");
      navigate(data.user?.role === "admin" ? "/admin" : "/compte");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Erreur d'authentification");
    }
    setLoading(false);
  };

  const google = () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = window.location.origin + "/compte";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="section-head" style={{ marginBottom: 24, display: "block", textAlign: "center" }}>
          <span className="eyebrow" style={{ justifyContent: "center" }}>Espace client</span>
          <h2 style={{ marginTop: 12 }}>{tab === "login" ? "Content de vous revoir" : "Rejoignez la Maison"}</h2>
        </div>
        <div className="auth-tabs">
          <button className={tab === "login" ? "active" : ""} onClick={() => setTab("login")} data-testid="tab-login">Connexion</button>
          <button className={tab === "register" ? "active" : ""} onClick={() => setTab("register")} data-testid="tab-register">Inscription</button>
        </div>

        <button className="google-btn" onClick={google} data-testid="google-login">
          <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
          Se connecter avec Google
        </button>
        <div className="divider">ou</div>

        <form className="form-card" onSubmit={submit}>
          {tab === "register" && (
            <div className="field" style={{ marginBottom: 16 }}><label>Nom complet</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required data-testid="auth-name" /></div>
          )}
          <div className="field" style={{ marginBottom: 16 }}><label>E-mail</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required data-testid="auth-email" /></div>
          <div className="field" style={{ marginBottom: 20 }}><label>Mot de passe</label><input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required data-testid="auth-password" /></div>
          <button className="btn btn-gold btn-block" disabled={loading} data-testid="auth-submit">{loading ? "…" : tab === "login" ? "Se connecter" : "Créer mon compte"}</button>
        </form>
        <p style={{ textAlign: "center", color: "var(--pierre)", fontSize: 12, marginTop: 18 }}>
          En continuant, vous acceptez nos <Link to="/cgv" style={{ color: "var(--or-clair)" }}>CGV</Link>.
        </p>
      </div>
    </div>
  );
}

export function AuthCallback() {
  const { setUser, checkAuth } = useStore();
  const processed = useRef(false);
  useEffect(() => {
    if (processed.current) return;
    processed.current = true;
    const hash = window.location.hash;
    const sid = new URLSearchParams(hash.replace("#", "")).get("session_id");
    (async () => {
      try {
        const { data } = await api.post("/auth/session", { session_id: sid });
        if (data.token) localStorage.setItem("wezon_token", data.token);
        setUser(data.user);
        window.history.replaceState(null, "", "/compte");
        await checkAuth();
      } catch { window.location.href = "/connexion"; return; }
      window.location.href = "/compte";
    })();
  }, []);
  return <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}><div className="spinner" /></div>;
}
