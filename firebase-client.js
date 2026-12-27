// Firebase Web SDK v10 (App + Analytics + Firestore) for dvdv-7d301
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAnalytics, logEvent } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-analytics.js";
import {
  getFirestore,
  collection,
  addDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyABx451rO3jWu4a7Pk3N8AAmSaOdGN1Tzc",
  authDomain: "dvdv-7d301.firebaseapp.com",
  projectId: "dvdv-7d301",
  storageBucket: "dvdv-7d301.firebasestorage.app",
  messagingSenderId: "349934003637",
  appId: "1:349934003637:web:b277231c4bee37e37765fc",
  measurementId: "G-FPJ8NDV0G9",
};

const app = initializeApp(firebaseConfig);
let analytics = null;
try {
  analytics = getAnalytics(app);
} catch {
  analytics = null;
}
const db = getFirestore(app);

function getDeviceType() {
  return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "Mobile" : "PC";
}

function getBrowserName() {
  const ua = navigator.userAgent;
  if (ua.includes("Edg")) return "Edge";
  if (ua.includes("Chrome")) return "Chrome";
  if (ua.includes("Firefox")) return "Firefox";
  if (ua.includes("Safari")) return "Safari";
  return "Browser";
}

let cachedGeo = null;
async function getGeoInfo() {
  if (cachedGeo) return cachedGeo;
  try {
    const saved = sessionStorage.getItem("dhaval_geo");
    if (saved) {
      cachedGeo = JSON.parse(saved);
      return cachedGeo;
    }
    const res = await fetch("https://ipapi.co/json/", { signal: AbortSignal.timeout(3500) });
    if (res.ok) {
      const g = await res.json();
      cachedGeo = {
        country: g.country_code || "",
        countryName: g.country_name || "",
        city: g.city || "",
        region: g.region || "",
        ip: g.ip || "",
      };
      sessionStorage.setItem("dhaval_geo", JSON.stringify(cachedGeo));
      return cachedGeo;
    }
  } catch {
    // Fallback gracefully if adblocker blocks geo lookup
  }
  cachedGeo = { country: "", countryName: "", city: "", region: "", ip: "" };
  return cachedGeo;
}

function getVisitorSessionId() {
  let id = sessionStorage.getItem("dhaval_sid");
  if (!id) {
    id = "v_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    sessionStorage.setItem("dhaval_sid", id);
  }
  return id;
}

async function trackVisit(route) {
  if (route === "admin") return;
  const geo = await getGeoInfo();
  const payload = {
    sessionId: getVisitorSessionId(),
    route: route || "home",
    device: getDeviceType(),
    browser: getBrowserName(),
    country: geo.country,
    countryName: geo.countryName,
    city: geo.city,
    region: geo.region,
    referrer: document.referrer || "direct",
    screen: `${window.innerWidth}x${window.innerHeight}`,
    at: Date.now(),
    createdAt: serverTimestamp(),
  };
  try {
    await addDoc(collection(db, "portfolio_visits"), payload);
    if (analytics) logEvent(analytics, "page_view", { page_path: route });
  } catch (e) {
    console.warn("Firestore visit log skipped:", e?.message || e);
  }
}

async function trackEvent(type, details = {}) {
  const geo = await getGeoInfo();
  const payload = {
    sessionId: getVisitorSessionId(),
    type,
    device: getDeviceType(),
    country: geo.country,
    city: geo.city,
    ...details,
    at: Date.now(),
    createdAt: serverTimestamp(),
  };
  try {
    await addDoc(collection(db, "portfolio_events"), payload);
    if (analytics) logEvent(analytics, type, details);
  } catch (e) {
    console.warn("Firestore event skipped:", e?.message || e);
  }
}

async function saveEnquiry(data) {
  const geo = await getGeoInfo();
  const payload = {
    ...data,
    sessionId: getVisitorSessionId(),
    device: getDeviceType(),
    country: geo.country,
    countryName: geo.countryName,
    city: geo.city,
    at: Date.now(),
    createdAt: serverTimestamp(),
  };
  return addDoc(collection(db, "portfolio_enquiries"), payload);
}

async function saveEmailLog(data) {
  return addDoc(collection(db, "portfolio_email_logs"), {
    ...data,
    at: Date.now(),
    createdAt: serverTimestamp(),
  });
}

function subscribeAdminLive({ onVisits, onEnquiries, onEvents, onEmails, onError }) {
  const unsubs = [];
  const bind = (col, cb) => {
    const q = query(collection(db, col), orderBy("at", "desc"), limit(250));
    unsubs.push(
      onSnapshot(
        q,
        (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (err) => onError && onError(col, err)
      )
    );
  };
  bind("portfolio_visits", onVisits);
  bind("portfolio_enquiries", onEnquiries);
  bind("portfolio_events", onEvents);
  bind("portfolio_email_logs", onEmails);
  return () => unsubs.forEach((u) => u());
}

window.DHAVAL_FIREBASE = {
  getGeoInfo,
  getDeviceType,
  trackVisit,
  trackEvent,
  saveEnquiry,
  saveEmailLog,
  subscribeAdminLive,
};
