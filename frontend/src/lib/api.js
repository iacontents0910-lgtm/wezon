import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

const api = axios.create({ baseURL: API, withCredentials: true });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("wezon_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const CATEGORY_LABELS = {
  beaute: "Beauté & Bien-être",
  mode: "Mode & Accessoires",
  maison: "Maison & Déco",
  tech: "Tech & Gadgets",
  sport: "Sport & Outdoor",
  enfant: "Enfant & Bébé",
};

export const LOGO_URL =
  "https://customer-assets-cm19k8pv.emergentagent.net/job_aef20768-9c4e-42a0-b5f8-c029750e786c/artifacts/52ypt8e1_1.%20logo_wezon.png";
export const HERO_URL =
  "https://customer-assets-wrfwihn1.emergentagent.net/job_premium-checkout-28/artifacts/u5r6guiy_hero.jpeg";

export default api;
