import axios from "axios";
import { API } from "@/lib/api";

// Klien terpisah untuk halaman member. Memakai token member (ll_member_token),
// bukan token admin, supaya keduanya tidak saling menimpa kalau dibuka di browser yang sama.
export const memberApi = axios.create({ baseURL: API });

memberApi.interceptors.request.use((config) => {
  const token = localStorage.getItem("ll_member_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
