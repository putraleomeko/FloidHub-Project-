/**
 * FloidHub — Konfigurasi Utama Aplikasi, EmailJS & Akun Developer
 * ==============================================================
 * Isi kunci EmailJS Anda dari https://dashboard.emailjs.com agar
 * kode OTP benar-benar terkirim ke kotak masuk email setiap pendaftar.
 */

window.FLOID_CONFIG = {
  APP_NAME: "FloidHub",
  STORAGE_KEYS: {
    USERS: "floidhub_final_users_v1",
    POSTS: "floidhub_final_posts_v1",
    CHATS: "floidhub_final_chats_v1",
    NOTIFS: "floidhub_final_notifs_v1",
    SESSION: "floidhub_final_session_v1"
  },

  // Konfigurasi EmailJS (Ganti dengan ID asli dari akun EmailJS Anda)
  EMAILJS: {
    PUBLIC_KEY: "YOUR_EMAILJS_PUBLIC_KEY",
    SERVICE_ID: "YOUR_EMAILJS_SERVICE_ID",
    TEMPLATE_OTP_ID: "YOUR_EMAILJS_OTP_TEMPLATE_ID",
    TEMPLATE_REPORT_ID: "YOUR_EMAILJS_REPORT_TEMPLATE_ID"
  },

  // Email tujuan laporan konten (Tersembunyi dari UI pengguna)
  DEVELOPER_REPORT_EMAILS: {
    primaryDevEmail: "ryogetsubo@gmail.com",
    secondaryDevEmail: "partner.dev@gmail.com"
  },

  // Akun Khusus Developer (#1) — Satu-satunya akun bawaan di versi final
  DEVELOPER_ACCOUNT: {
    uid: "dev_ryogetsubo_001",
    accountId: "#1",
    name: "Ryo Putra",
    username: "ryoputra",
    email: "ryogetsubo@gmail.com",
    password: "Nurhidins",
    bio: "Founder & Developer FloidHub.",
    avatarUrl: "",
    isDeveloper: true,
    isPrivate: false,
    followers: [],
    following: [],
    createdAt: "2026-12-04T00:00:00.000Z"
  }
};
