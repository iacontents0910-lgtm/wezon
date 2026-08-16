import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api, { LOGO_URL } from "@/lib/api";
import { useStore } from "@/context/StoreContext";
import { Lock } from "lucide-react";
import { toast } from "sonner";

export default function AdminLogin() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const { loginWithToken, user } = useStore();
  const navigate = useNavigate();

  useEffect(() => { if (user?.role === "admin") navigate("/admin"); }, [user]);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post("/auth/login", form);
      if (data.user.role !== "admin") { toast.error("Accès réservé à l'administrateur"); setLoading(false); return; }
      loginWithToken(data.token, data.user);
      navigate("/admin");
    } catch (err) { toast.error(err.response?.data?.detail || "Identifiants incorrects"); }
    setLoading(false);
  };

  return (
    <div className="auth-shell" style={{ minHeight: "100vh" }}>
      <div className="auth-card">
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <img src={LOGO_URL} alt="WEZON" style={{ height: 80, margin: "0 auto 10px" }} />
          <div className="eyebrow" style={{ justifyContent: "center" }}><Lock size={13} /> Espace Administrateur</div>
        </div>
        <form className="form-card" onSubmit={submit}>
          <div className="field" style={{ marginBottom: 16 }}><label>E-mail</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required data-testid="admin-email" /></div>
          <div className="field" style={{ marginBottom: 20 }}><label>Mot de passe</label><input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required data-testid="admin-password" /></div>
          <button className="btn btn-gold btn-block" disabled={loading} data-testid="admin-login-submit">{loading ? "…" : "Se connecter"}</button>
        </form>
      </div>
    </div>
  );
}
