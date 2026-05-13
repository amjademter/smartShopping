 
    // =============================
    // Config
    // =============================
    const ADMIN_PIN = "1234"; // غيّرها
    const SNAP_GRID = 6;
    const MAP_MARGIN = 6;
    const NEAR_NODE_THRESHOLD = 15;

    // =============================
    // Status UI
    // =============================
    const statusText = document.getElementById("statusText");
    const buildModeText = document.getElementById("buildModeText");
    const toastContainer = document.getElementById("toastContainer");

    // Extra safe UI tweaks for the latest update
    (function injectSmartCartExtraStyles(){
      if (document.getElementById("smartcart-extra-styles")) return;
      const style = document.createElement("style");
      style.id = "smartcart-extra-styles";
      style.textContent = `
        .toast{
          background: linear-gradient(135deg, #0d6efd, #2563eb) !important;
          color:#fff !important;
          border:1px solid rgba(255,255,255,.18) !important;
          box-shadow:0 12px 30px rgba(37,99,235,.35) !important;
          font-weight:700;
        }
        .toast.success,.toast.info,.toast.warning,.toast.error,.toast.admin{
          background: linear-gradient(135deg, #0d6efd, #2563eb) !important;
          color:#fff !important;
        }
        .price-highlight{
          background: linear-gradient(135deg, rgba(47,107,255,.95), rgba(0,200,255,.70)) !important;
          color:#fff !important;
          border:1px solid rgba(255,255,255,.25) !important;
          box-shadow:0 0 0 3px rgba(47,107,255,.18), 0 10px 26px rgba(47,107,255,.22);
          transform: scale(1.03);
          font-weight:800;
        }
        #trialLogoutBtn{
          margin-top:10px;
          width:100%;
          background: linear-gradient(135deg, rgba(255,77,79,.95), rgba(180,35,35,.95));
        }
        body.admin-mode #userSearchSection{ display:none !important; }
      `;
      document.head.appendChild(style);
    })();

    function showToast(message, type = "info"){
      if (!toastContainer || !message) return;
      const toast = document.createElement("div");
      toast.className = "toast " + type;
      toast.textContent = message;
      toastContainer.appendChild(toast);
      setTimeout(() => toast.classList.add("show"), 20);
      setTimeout(() => {
        toast.classList.remove("show");
        setTimeout(() => toast.remove(), 300);
      }, 5200);
    }

    function setStatus(msg, type = "info"){
      if (statusText) statusText.textContent = msg;
      showToast(msg, type);
    }
    function setBuildMode(msg){ buildModeText.textContent = msg; }


    // =============================
    // Firebase Integration
    // =============================
    let db = null;
    let auth = null;
    let firebaseReady = false;
    let confirmationResult = null;
    let recaptchaVerifier = null;

    function getCurrentPhone(){
      const firebaseUser = (window.firebase && firebase.auth && firebase.auth().currentUser)
        ? firebase.auth().currentUser
        : null;

      const savedPhone =
        localStorage.getItem("smartcart_phone") ||
        localStorage.getItem("user_phone") ||
        (firebaseUser && firebaseUser.phoneNumber) ||
        currentUserPhone ||
        "";

      return normalizePhoneWithPlus(savedPhone);
    }

    // =============================
    // Per-user session isolation
    // =============================
    function getOrCreateLocalGuestId(){
      let id = localStorage.getItem("smartcart_local_guest_id");
      if (!id) {
        id = "guest_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
        localStorage.setItem("smartcart_local_guest_id", id);
      }
      return id;
    }

    function safeDocId(value){
      return String(value || "")
        .replace(/[^a-zA-Z0-9_@.+-]/g, "_")
        .slice(0, 120);
    }

    function getCurrentUserId(){
      const firebaseUser = (window.firebase && firebase.auth && firebase.auth().currentUser)
        ? firebase.auth().currentUser
        : null;

      if (firebaseUser && firebaseUser.uid) return firebaseUser.uid;

      const savedUid = localStorage.getItem("smartcart_uid");
      if (savedUid) return savedUid;

      const phone = getCurrentPhone();
      if (phone && phone !== "+970guest" && phone !== "guest") return "phone_" + safeDocId(phone);

      return getOrCreateLocalGuestId();
    }

    function userScopedKey(base){
      return base + "_" + getCurrentUserId();
    }

    function normalizePhoneWithPlus(p){
      const raw = String(p || "").trim();
      if (raw.startsWith("+")) return raw.replace(/[^+\d]/g, "");
      const digits = raw.replace(/[^\d]/g, "");
      if (digits.startsWith("970")) return "+" + digits;
      if (digits.startsWith("0")) return "+970" + digits.slice(1);
      return digits ? "+970" + digits : "";
    }

    function initFirebase(){
      try{
        db = window.db;
        auth = window.auth;

        if (!db) {
          console.warn("Firebase database is missing. Running with localStorage fallback.");
          firebaseReady = false;
          return;
        }

        firebaseReady = true;
        console.log("Firestore is ready inside main.js");
      } catch(err){
        console.error("Firebase init failed", err);
        firebaseReady = false;
      }
    }

    async function fbSetDoc(collectionName, docId, data){
      if (!firebaseReady || !db) return false;
      try{
        await db.collection(collectionName).doc(docId).set({
          ...data,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge:true });
        return true;
      }catch(err){
        console.error("Firebase set failed:", collectionName, docId, err);
        return false;
      }
    }

    async function fbGetDoc(collectionName, docId){
      if (!firebaseReady || !db) return null;
      try{
        const snap = await db.collection(collectionName).doc(docId).get();
        return snap.exists ? snap.data() : null;
      }catch(err){
        console.error("Firebase get failed:", collectionName, docId, err);
        return null;
      }
    }

    async function fbAdd(collectionName, data){
      if (!firebaseReady || !db) return null;
      try{
        return await db.collection(collectionName).add({
          ...data,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      }catch(err){
        console.error("Firebase add failed:", collectionName, err);
        return null;
      }
    }

    initFirebase();

    // =============================
    // Pages (Tabs)
    // =============================
    const tabMap = document.getElementById("tabMap");
    const tabScan = document.getElementById("tabScan");
    const tabBill = document.getElementById("tabBill");
    const pageMap = document.getElementById("pageMap");
    const pageScan = document.getElementById("pageScan");
    const pageBill = document.getElementById("pageBill");
    const userSearchSection = document.getElementById("userSearchSection");

    function showPage(name){
      const isMap  = (name === "map");
      const isScan = (name === "scan");
      const isBill = (name === "bill");

      pageMap.classList.toggle("active", isMap);
      pageScan.classList.toggle("active", isScan);
      pageBill.classList.toggle("active", isBill);

      tabMap.classList.toggle("active", isMap);
      tabScan.classList.toggle("active", isScan);
      tabBill.classList.toggle("active", isBill);

      if (userSearchSection) userSearchSection.style.display = (isBill || isAdmin) ? "none" : "block";

      document.body.offsetHeight;
      location.hash = isMap ? "#map" : isScan ? "#scan" : "#bill";
      localStorage.setItem("smartcart_last_page", name);

      if (isMap) {
        setTimeout(() => map.invalidateSize(true), 150);
        setTimeout(() => map.invalidateSize(true), 500);
      }
      if (isBill) renderBill();
    }

    tabMap.addEventListener("click", (e) => { e.preventDefault(); stopScanner(true); showPage("map"); setStatus("صفحة الخريطة"); });
    tabScan.addEventListener("click", (e) => { e.preventDefault(); showPage("scan"); setStatus("صفحة الكاميرا"); });
    tabBill.addEventListener("click", (e) => { e.preventDefault(); stopScanner(true); showPage("bill"); setStatus("صفحة الفاتورة"); });

    window.addEventListener("load", () => {
      if (location.hash === "#scan") showPage("scan");
      else if (location.hash === "#bill") showPage("bill");
      else showPage("map");
    });
    window.addEventListener("hashchange", () => {
      if (location.hash === "#scan") showPage("scan");
      else if (location.hash === "#bill") showPage("bill");
      else showPage("map");
    });


    function clearUserMapSelection(){
      try{
        if (typeof productLayer !== "undefined") productLayer.clearLayers();
        if (typeof pathLayer !== "undefined") pathLayer.clearLayers();
        if (typeof userLayer !== "undefined") userLayer.clearLayers();
      }catch(e){}
      meMarker = null;
      hideArrivedButton();
      localStorage.removeItem("smartcart_me_pos");
    }

    function refreshTrialLogoutButton(){
      const isTrial = localStorage.getItem("smartcart_trial_login") === "1";
      let btn = document.getElementById("trialLogoutBtn");
      if (!isTrial) {
        if (btn) btn.remove();
        return;
      }
      if (!btn) {
        btn = document.createElement("button");
        btn.id = "trialLogoutBtn";
        btn.type = "button";
        btn.className = "btn danger";
        btn.textContent = "تسجيل الخروج من الدخول التجريبي";
        btn.addEventListener("click", async () => {
          try { if (window.firebase && firebase.auth) await firebase.auth().signOut(); } catch(e){}
          localStorage.removeItem("logged_in_v3");
          localStorage.removeItem("smartcart_trial_login");
          localStorage.removeItem("smartcart_phone");
          localStorage.removeItem("user_phone");
          localStorage.removeItem("smartcart_uid");
          loggedIn = false;
          currentUserPhone = "";
          refreshTrialLogoutButton();
          openLogin();
          showToast("تم تسجيل الخروج من الدخول التجريبي", "success");
        });
        if (loginModal && loginModal.querySelector(".modal")) loginModal.querySelector(".modal").appendChild(btn);
      }
    }

    // =============================
    // Login (Demo OTP)
    // =============================
    // =============================
// Firebase Phone Login
// =============================

const loginModal = document.getElementById("loginModal");
const phoneInput = document.getElementById("phone");
const sendOtpBtn = document.getElementById("sendOtp");
const verifyOtpBtn = document.getElementById("verifyOtp");
const skipLoginBtn = document.getElementById("skipLogin");
const otpBox = document.getElementById("otpBox");
const otpHint = document.getElementById("otpHint");
const otpInput = document.getElementById("otp");

let loggedIn = false;
let currentUserPhone = localStorage.getItem("smartcart_phone") || "";

function openLogin(){
  loginModal.classList.add("on");
}

function closeLogin(){
  loginModal.classList.remove("on");
}

function normalizePalestinePhone(raw){
  let digits = String(raw || "").replace(/[^\d]/g, "");
  if (digits.startsWith("970")) digits = digits.substring(3);
  if (digits.startsWith("0")) digits = digits.substring(1);
  if (digits.startsWith("59") || digits.startsWith("56")) return "+970" + digits;
  return "";
}

function initRecaptcha(){
  if (recaptchaVerifier) return recaptchaVerifier;

  const recaptchaEl = document.getElementById("recaptcha-container");
  if (!recaptchaEl) {
    showToast("عنصر reCAPTCHA غير موجود في HTML", "error");
    return null;
  }

  recaptchaVerifier = new firebase.auth.RecaptchaVerifier("recaptcha-container", {
    size: "invisible",
    callback: function() {
      console.log("reCAPTCHA verified");
    },
    "expired-callback": function() {
      recaptchaVerifier = null;
      console.warn("reCAPTCHA expired");
    }
  });

  recaptchaVerifier.render();
  return recaptchaVerifier;
}

sendOtpBtn.addEventListener("click", async () => {
  try {
    const phone = normalizePalestinePhone(phoneInput.value);

    if (!phone) {
      showToast("أدخل رقم فلسطيني صحيح مثل 0591234567", "warning");
      return;
    }

    console.log("Sending SMS to:", phone);

    if (!window.auth && !(window.firebase && firebase.auth)) {
      showToast("Firebase Auth غير جاهز. تأكد من إضافة firebase-auth-compat.js", "error");
      return;
    }

    const verifier = initRecaptcha();
    if (!verifier) return;

    sendOtpBtn.disabled = true;
    sendOtpBtn.textContent = "جاري الإرسال...";

    confirmationResult = await firebase.auth().signInWithPhoneNumber(phone, verifier);

    otpBox.style.display = "block";
    otpHint.textContent = "تم إرسال كود التحقق إلى: " + phone;
    currentUserPhone = phone;

    localStorage.setItem("smartcart_phone_pending", phone);

    showToast("تم إرسال كود SMS بنجاح", "success");

  } catch (err) {
    console.error(err);
    showToast("فشل إرسال الكود. تحقق من الرقم أو حد الرسائل اليومي.", "error");

    try {
      if (recaptchaVerifier) {
        recaptchaVerifier.clear();
        recaptchaVerifier = null;
      }
    } catch(e){}
  } finally {
    sendOtpBtn.disabled = false;
    sendOtpBtn.textContent = "إرسال الكود";
  }
});

verifyOtpBtn.addEventListener("click", async () => {
  try {
    const code = (otpInput.value || "").trim();

    if (!confirmationResult) {
      showToast("أرسل كود التحقق أولاً");
      return;
    }

    if (code.length < 4) {
      showToast("أدخل كود صحيح");
      return;
    }

    const result = await confirmationResult.confirm(code);
    const user = result.user;

    loggedIn = true;

    currentUserPhone = user.phoneNumber || currentUserPhone || localStorage.getItem("smartcart_phone_pending") || "";

    localStorage.setItem("logged_in_v3", "1");
    localStorage.setItem("smartcart_phone", currentUserPhone);
    localStorage.setItem("user_phone", currentUserPhone);
    localStorage.setItem("smartcart_uid", user.uid);
    localStorage.removeItem("smartcart_phone_pending");

    if (db) {
      await db.collection("users").doc(user.uid).set({
        phone: currentUserPhone,
        uid: user.uid,
        lastLogin: new Date().toISOString()
      }, { merge: true });
    }

    closeLogin();
    loadSessionState();
    renderBill();
    loadActiveBillFromFirebase();
    showToast("تم تسجيل الدخول بنجاح", "success");

  } catch (err) {
    console.error(err);
    showToast("كود التحقق غير صحيح أو منتهي", "error");
  }
});

skipLoginBtn.addEventListener("click", () => {
  loggedIn = true;
  currentUserPhone = "guest";
  localStorage.setItem("logged_in_v3", "1");
  localStorage.setItem("smartcart_trial_login", "1");
  localStorage.setItem("smartcart_phone", "guest");
  localStorage.setItem("user_phone", "guest");
  localStorage.setItem("smartcart_uid", getOrCreateLocalGuestId());
  closeLogin();
  refreshTrialLogoutButton();
  loadSessionState();
  renderBill();
  loadActiveBillFromFirebase();
  showToast("تم الدخول التجريبي. يمكنك تسجيل الخروج من الزر أسفل نافذة الدخول.", "success");
});

    // =============================
    // Admin Hidden Mode (Long press + PIN)
    // =============================
    const adminModal = document.getElementById("adminModal");
    const adminPinInput = document.getElementById("adminPin");
    const adminLoginBtn = document.getElementById("adminLogin");
    const adminCancelBtn = document.getElementById("adminCancel");
    const brandArea = document.getElementById("brandArea");
    const modeBadge = document.getElementById("modeBadge");
    const adminLogoutBtn = document.getElementById("adminLogout");
    const adminEls = document.querySelectorAll(".admin-only");
    const scanToAddBtn = document.getElementById("scanToAdd");

    let isAdmin = localStorage.getItem("smartcart_is_admin") === "1";
    let pressTimer = null;

    function openAdmin(){
      if (isAdmin) {
        setStatus("أنت داخل وضع الإدارة بالفعل.", "admin");
        return;
      }
      adminModal.classList.add("on");
      adminPinInput.value = "";
      adminPinInput.focus();
    }
    function closeAdmin(){ adminModal.classList.remove("on"); }

    function applyModeUI() {
      document.body.classList.toggle("admin-mode", isAdmin);
      modeBadge.textContent = isAdmin ? "الوضع: إدارة" : "الوضع: مستخدم";
      adminEls.forEach(el => el.style.display = isAdmin ? "block" : "none");
      if (scanToAddBtn) scanToAddBtn.style.display = isAdmin ? "flex" : "none";
      if (tabBill) tabBill.style.display = isAdmin ? "none" : "block";
      if (userSearchSection) userSearchSection.style.display = isAdmin ? "none" : (pageBill && pageBill.classList.contains("active") ? "none" : "block");
      if (isAdmin && pageBill && pageBill.classList.contains("active")) showPage("map");
      renderStoredProductMarkers();

      // Hide graph nodes/edges from normal customers. Customer sees clean map + route only.
      try{
        if (typeof map !== "undefined" && typeof graphNodeLayer !== "undefined" && typeof graphEdgeLayer !== "undefined") {
          if (isAdmin) {
            if (!map.hasLayer(graphNodeLayer)) graphNodeLayer.addTo(map);
            if (!map.hasLayer(graphEdgeLayer)) graphEdgeLayer.addTo(map);
          } else {
            if (map.hasLayer(graphNodeLayer)) map.removeLayer(graphNodeLayer);
            if (map.hasLayer(graphEdgeLayer)) map.removeLayer(graphEdgeLayer);
          }
        }
      }catch(e){}

      if (!isAdmin) {
        mode = "none";
        selectedForEdge = null;
        pickingProduct = false;
        pendingProduct = null;
        setBuildMode("وضع الممرات: متوقف");
      }
    }

    brandArea.addEventListener("touchstart", () => { pressTimer = setTimeout(() => openAdmin(), 900); }, {passive:true});
    brandArea.addEventListener("touchend", () => { clearTimeout(pressTimer); }, {passive:true});
    brandArea.addEventListener("mousedown", () => { pressTimer = setTimeout(() => openAdmin(), 900); });
    brandArea.addEventListener("mouseup", () => { clearTimeout(pressTimer); });
    brandArea.addEventListener("mouseleave", () => { clearTimeout(pressTimer); });

    adminLoginBtn.addEventListener("click", () => {
      const v = (adminPinInput.value || "").trim();
      if (v !== ADMIN_PIN) { setStatus("PIN خطأ."); return; }
      isAdmin = true;
      localStorage.setItem("smartcart_is_admin", "1");
      closeAdmin();
      applyModeUI();
      setStatus("تم فتح وضع الإدارة.");
    });

    adminCancelBtn.addEventListener("click", () => closeAdmin());

    adminLogoutBtn.addEventListener("click", () => {
      isAdmin = false;
      localStorage.removeItem("smartcart_is_admin");
      applyModeUI();
      setStatus("تم الخروج من الإدارة.");
    });

    // =============================
    // Map setup
    // =============================
    const IMG_W = 474;
    const IMG_H = 397;

    const map = L.map('map', {
      crs: L.CRS.Simple,
      minZoom: -1,
      maxZoom: 2,
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      dragging: true,
      touchZoom: true,
      tap: true
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const bounds = [[0, 0], [IMG_H, IMG_W]];
    L.imageOverlay('floor1.png', bounds).addTo(map);
    map.fitBounds(bounds);
    map.setMaxBounds(bounds);

    function clamp(v, min, max){ return Math.max(min, Math.min(max, v)); }
    function snap(v){ return Math.round(v / SNAP_GRID) * SNAP_GRID; }
    function snapToMap(x, y){
      let sx = snap(x), sy = snap(y);
      sx = clamp(sx, MAP_MARGIN, IMG_W - MAP_MARGIN);
      sy = clamp(sy, MAP_MARGIN, IMG_H - MAP_MARGIN);
      return { x:sx, y:sy };
    }

    const graphNodeLayer = L.layerGroup().addTo(map);
    const graphEdgeLayer = L.layerGroup().addTo(map);
    const userLayer = L.layerGroup().addTo(map);
    const pathLayer = L.layerGroup().addTo(map);
    const productLayer = L.layerGroup().addTo(map);
    const adminProductLayer = L.layerGroup();

    window.addEventListener("orientationchange", () => setTimeout(() => map.invalidateSize(true), 400));
    window.addEventListener("resize", () => setTimeout(() => map.invalidateSize(true), 250));

    // =============================
    // Markers
    // =============================
    let meMarker = null;

    // =============================
    // Pick my location (بعد اختيار المنتج)
    // =============================
    let pickingMe = false;
    let pendingUserProduct = null;     // المنتج الذي اختاره المستخدم
    let pendingUserSourceText = "";    // نص مصدر الاختيار (بحث/مسح)

    function startPickMeForProduct(item, sourceText){
      hideArrivedButton();
      pendingUserProduct = item;
      pendingUserSourceText = sourceText || "تم اختيار المنتج. اختر الكمية ثم أضف للعربة.";
      pickingMe = true;

      // ضع علامة المنتج
      productLayer.clearLayers();
      L.marker([item.y, item.x]).addTo(productLayer);

      // انتقل للخريطة واطلب تحديد موقع المستخدم
      stopScanner(true);
      showPage("map");
      setStatus("تم تحديد المنتج. هسا حدد موقعك على الخريطة.");

      // اقتراب من المنتج لتسهيل تحديد موقعك
      map.setView([item.y, item.x], map.getZoom());
    }

    // =============================
    // Graph (Nodes/Edges) + Delete Node
    // =============================
    let mode = "none";       // none | addNode | addEdge | deleteNode
    let nodes = [];          // {id, x, y, marker}
    let edges = {};          // id -> [{to, w}]
    let selectedForEdge = null;

    function dist(a, b) {
      const dx = a.x - b.x, dy = a.y - b.y;
      return Math.sqrt(dx*dx + dy*dy);
    }

    function redrawGraphLayers(){
      graphNodeLayer.clearLayers();
      graphEdgeLayer.clearLayers();

      for (const n of nodes) {
        const m = L.circleMarker([n.y, n.x], { radius: 6 }).addTo(graphNodeLayer);
        n.marker = m;
      }

      const drawn = new Set();
      for (const fromId in edges) {
        for (const e of (edges[fromId] || [])) {
          const key = [fromId, e.to].sort().join("-");
          if (drawn.has(key)) continue;
          drawn.add(key);
          const a = nodes.find(n => n.id === fromId);
          const b = nodes.find(n => n.id === e.to);
          if (a && b) L.polyline([[a.y, a.x], [b.y, b.x]], { color:"#9e9e9e", weight:3, opacity:.6 }).addTo(graphEdgeLayer);
        }
      }
    }

    function addEdgeBidirectional(aId, bId) {
      const a = nodes.find(n => n.id === aId);
      const b = nodes.find(n => n.id === bId);
      if (!a || !b) return;

      const w = dist(a, b);
      edges[aId] = edges[aId] || [];
      edges[bId] = edges[bId] || [];

      const existsAB = edges[aId].some(e => e.to === bId);
      const existsBA = edges[bId].some(e => e.to === aId);
      if (!existsAB) edges[aId].push({ to: bId, w });
      if (!existsBA) edges[bId].push({ to: aId, w });

      redrawGraphLayers();
    }

    function nearestNode(x, y) {
      let best = null, bestD = Infinity;
      for (const n of nodes) {
        const d = Math.hypot(n.x - x, n.y - y);
        if (d < bestD) { bestD = d; best = n; }
      }
      return { node: best, d: bestD };
    }

    function dijkstra(startId, endId) {
      const Q = new Set(nodes.map(n => n.id));
      const distMap = {};
      const prev = {};
      for (const n of nodes) distMap[n.id] = Infinity;
      distMap[startId] = 0;

      while (Q.size) {
        let u = null, best = Infinity;
        for (const id of Q) {
          if (distMap[id] < best) { best = distMap[id]; u = id; }
        }
        if (u === null) break;
        Q.delete(u);
        if (u === endId) break;

        for (const e of (edges[u] || [])) {
          if (!Q.has(e.to)) continue;
          const alt = distMap[u] + e.w;
          if (alt < distMap[e.to]) {
            distMap[e.to] = alt;
            prev[e.to] = u;
          }
        }
      }

      const path = [];
      let cur = endId;
      while (cur !== undefined) {
        path.push(cur);
        if (cur === startId) break;
        cur = prev[cur];
      }
      path.reverse();
      return (path[0] === startId) ? path : [];
    }

    function saveGraphToLocalStorage() {
      const payload = { nodes: nodes.map(n => ({ id: n.id, x: n.x, y: n.y })), edges };
      localStorage.setItem("indoor_graph_v4", JSON.stringify(payload));
      fbSetDoc("smartcartData", "graph", payload);
    }
    function clearGraphLocal() {
      localStorage.removeItem("indoor_graph_v4");
      fbSetDoc("smartcartData", "graph", { nodes: [], edges: {} });
    }

    function loadGraphFromLocalStorage() {
      const raw = localStorage.getItem("indoor_graph_v4");
      let loaded = false;
      if (raw) {
        const payload = JSON.parse(raw);
        nodes = (payload.nodes || []).map(n => ({ ...n, marker: null }));
        edges = payload.edges || {};
        redrawGraphLayers();
        loaded = true;
      }

      // Load cloud version if available; fallback remains localStorage.
      fbGetDoc("smartcartData", "graph").then(payload => {
        if (!payload) return;
        nodes = (payload.nodes || []).map(n => ({ ...n, marker: null }));
        edges = payload.edges || {};
        localStorage.setItem("indoor_graph_v4", JSON.stringify({ nodes: payload.nodes || [], edges }));
        redrawGraphLayers();
        applyModeUI();
        setStatus("تم تحميل شبكة الممرات من Firebase.");
      });

      return loaded;
    }

    const addNodeBtn = document.getElementById("addNode");
    if (addNodeBtn) addNodeBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      mode = "addNode";
      selectedForEdge = null;
      setBuildMode("وضع الممرات: إضافة نقاط");
      setStatus("اضغط على الخريطة لإضافة نقطة");
      showPage("map");
    });

    const addEdgeBtn = document.getElementById("addEdge");
    if (addEdgeBtn) addEdgeBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      mode = "addEdge";
      selectedForEdge = null;
      setBuildMode("وضع الممرات: ربط نقطتين");
      setStatus("اضغط نقطة 1 ثم نقطة 2");
      showPage("map");
    });

    const deleteNodeBtn = document.getElementById("deleteNode");
    if (deleteNodeBtn) deleteNodeBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      mode = "deleteNode";
      selectedForEdge = null;
      setBuildMode("وضع الممرات: حذف نقطة");
      setStatus("اضغط قرب النقطة لحذفها");
      showPage("map");
    });

    const stopModeBtn = document.getElementById("stopMode");
    if (stopModeBtn) stopModeBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      mode = "none";
      selectedForEdge = null;
      setBuildMode("وضع الممرات: متوقف");
      setStatus("تم إيقاف وضع الممرات");
    });

    const saveGraphBtn = document.getElementById("saveGraph");
    if (saveGraphBtn) saveGraphBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      if (nodes.length < 2) { setStatus("لا يوجد شبكة كافية للحفظ."); return; }
      saveGraphToLocalStorage();
      setStatus("تم حفظ الشبكة");
    });

    const loadGraphBtn = document.getElementById("loadGraph");
    if (loadGraphBtn) loadGraphBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      const ok = loadGraphFromLocalStorage();
      setStatus(ok ? "تم تحميل الشبكة" : "لا توجد شبكة محفوظة");
      showPage("map");
      setTimeout(() => map.invalidateSize(true), 250);
    });

    const clearGraphBtn = document.getElementById("clearGraph");
    if (clearGraphBtn) clearGraphBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      clearGraphLocal();
      nodes = [];
      edges = {};
      redrawGraphLayers();
      setStatus("تم مسح الشبكة (محليًا)");
    });

    // =============================
    // Products (No duplicates: SKU + Name) + Delete Product
    // =============================
    let products = []; // { sku, name, price, x, y }
    let pickingProduct = false;
    let pendingProduct = null;
    let editingProductSku = null;
    let pickingEditProductLocation = false;

    function normalizeName(n){
      return (n||"").trim().toLowerCase().replace(/\s+/g, " ");
    }
    function normalizeSku(s){
      return (s||"").trim().toLowerCase();
    }
    function parsePrice(v){
      const n = Number(String(v||"").replace(",", "."));
      return Number.isFinite(n) && n >= 0 ? n : null;
    }

    function existsSku(sku){
      const s = normalizeSku(sku);
      return products.some(p => normalizeSku(p.sku) === s);
    }
    function existsName(name){
      const n = normalizeName(name);
      return products.some(p => normalizeName(p.name) === n);
    }

    function saveProductsToLocalStorage() {
      localStorage.setItem("indoor_products_v4", JSON.stringify(products));
      fbSetDoc("smartcartData", "products", { products });
      renderStoredProductMarkers();
    }
    function loadProductsFromLocalStorage() {
      const raw = localStorage.getItem("indoor_products_v4");
      let loaded = false;
      if (raw) { products = JSON.parse(raw) || []; loaded = true; }

      fbGetDoc("smartcartData", "products").then(payload => {
        if (!payload || !Array.isArray(payload.products)) return;
        products = payload.products;
        localStorage.setItem("indoor_products_v4", JSON.stringify(products));
        renderStoredProductMarkers();
        setStatus("تم تحميل المنتجات من Firebase.", "success");
      });

      return loaded;
    }
    function clearProductsLocal() {
      localStorage.removeItem("indoor_products_v4");
      fbSetDoc("smartcartData", "products", { products: [] });
      renderStoredProductMarkers();
    }

    function findProductBySkuOrName(q){
      const s = normalizeSku(q);
      const n = normalizeName(q);

      let p = products.find(x => normalizeSku(x.sku) === s);
      if (p) return p;

      p = products.find(x => normalizeName(x.name) === n);
      if (p) return p;

      if (n.length >= 2) {
        p = products.find(x => normalizeName(x.name).includes(n));
        if (p) return p;
      }
      return null;
    }


    function renderStoredProductMarkers(onlyProduct = null){
      if (typeof adminProductLayer === "undefined") return;
      adminProductLayer.clearLayers();
      if (!isAdmin) {
        if (map.hasLayer(adminProductLayer)) map.removeLayer(adminProductLayer);
        return;
      }
      const list = onlyProduct ? [onlyProduct] : products;
      list.forEach(p => {
        if (Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))) {
          const marker = L.marker([p.y, p.x]).bindTooltip(`${p.name} - ${Number(p.price).toFixed(2)}`, {
            permanent:false,
            direction:"top"
          });
          marker.addTo(adminProductLayer);
        }
      });
      if (!map.hasLayer(adminProductLayer)) adminProductLayer.addTo(map);
    }

    function addProductStrict({sku, name, price, x, y}){
      const skuN = normalizeSku(sku);
      const nameN = normalizeName(name);

      if (!skuN) return { ok:false, msg:"الباركود إجباري." };
      if (!nameN) return { ok:false, msg:"اسم المنتج إجباري." };
      if (price === null) return { ok:false, msg:"سعر المنتج غير صحيح." };

      if (existsSku(skuN)) return { ok:false, msg:"هذا الباركود موجود مسبقًا. ممنوع التكرار." };
      if (existsName(nameN)) return { ok:false, msg:"اسم المنتج موجود مسبقًا. ممنوع التكرار." };

      products.push({ sku: skuN, name, price, x, y });
      return { ok:true, msg:"تمت إضافة المنتج." };
    }

    const addProductBtn = document.getElementById("addProduct");
    if (addProductBtn) addProductBtn.addEventListener("click", () => {
      if (!isAdmin) return;

      const sku = document.getElementById("sku").value.trim();
      const name = document.getElementById("pname").value.trim();
      const price = parsePrice(document.getElementById("pprice").value);

      if (!sku || !name || price === null) { setStatus("أدخل (باركود + اسم + سعر) أولاً."); return; }
      if (existsSku(sku)) { setStatus("هذا الباركود موجود مسبقًا. ممنوع التكرار."); return; }
      if (existsName(name)) { setStatus("اسم المنتج موجود مسبقًا. ممنوع التكرار."); return; }

      pendingProduct = { sku, name, price };
      pickingProduct = true;
      setStatus("اضغط على الخريطة لتحديد مكان المنتج");
      showPage("map");
    });

    let lastAdminFoundSku = "";
    let lastAdminFoundName = "";
    const adminFindBtn = document.getElementById("adminFind");
    if (adminFindBtn) adminFindBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      const skuValue = (document.getElementById("sku").value || "").trim();
      const nameValue = (document.getElementById("pname").value || "").trim();

      // If the admin changed the name field after a previous search, search by the new name.
      let query = "";
      if (nameValue && normalizeName(nameValue) !== normalizeName(lastAdminFoundName)) query = nameValue;
      else if (skuValue && normalizeSku(skuValue) !== normalizeSku(lastAdminFoundSku)) query = skuValue;
      else query = nameValue || skuValue;

      if (!query) { setStatus("اكتب اسم أو باركود للبحث.", "warning"); return; }
      const item = findProductBySkuOrName(query);
      if (!item) { setStatus("المنتج غير موجود.", "warning"); return; }

      lastAdminFoundSku = item.sku;
      lastAdminFoundName = item.name;
      document.getElementById("sku").value = item.sku;
      document.getElementById("pname").value = item.name;
      document.getElementById("pprice").value = item.price;
      renderStoredProductMarkers(item);
      setStatus("تم العثور على: " + item.name + " | السعر: " + Number(item.price).toFixed(2), "success");
      showPage("map");
      productLayer.clearLayers();
      L.marker([item.y, item.x]).addTo(productLayer);
      map.setView([item.y, item.x], map.getZoom());
    });

    const editProductBtn = document.getElementById("editProductBtn");
    const cancelEditProductBtn = document.getElementById("cancelEditProductBtn");
    const editProductHint = document.getElementById("editProductHint");

    function resetEditProductMode(){
      editingProductSku = null;
      pickingEditProductLocation = false;
      if (cancelEditProductBtn) cancelEditProductBtn.style.display = "none";
      if (editProductHint) editProductHint.textContent = "للتعديل: ابحث عن المنتج أولاً، عدّل الاسم أو السعر، ثم اضغط تعديل. لتعديل الموقع اضغط تعديل ثم اختر المكان الجديد على الخريطة.";
    }

    if (editProductBtn) editProductBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      const sku = document.getElementById("sku").value.trim();
      const name = document.getElementById("pname").value.trim();
      const price = parsePrice(document.getElementById("pprice").value);
      const item = findProductBySkuOrName(sku || name);
      if (!item) { setStatus("ابحث عن المنتج أولاً أو أدخل باركوده الصحيح.", "warning"); return; }
      if (!name || price === null) { setStatus("أدخل الاسم والسعر الجديدين قبل التعديل.", "warning"); return; }

      const newNameKey = normalizeName(name);
      const duplicateName = products.some(p => normalizeSku(p.sku) !== normalizeSku(item.sku) && normalizeName(p.name) === newNameKey);
      if (duplicateName) { setStatus("اسم المنتج مستخدم لمنتج آخر.", "error"); return; }

      editingProductSku = normalizeSku(item.sku);
      item.name = name;
      item.price = price;
      document.getElementById("sku").value = item.sku;
      document.getElementById("pname").value = item.name;
      document.getElementById("pprice").value = item.price;
      saveProductsToLocalStorage();
      renderStoredProductMarkers(item);

      const changeLocation = confirm("تم تحديث الاسم والسعر. هل تريد تعديل موقع المنتج على الخريطة أيضاً؟");
      if (changeLocation) {
        pickingEditProductLocation = true;
        if (cancelEditProductBtn) cancelEditProductBtn.style.display = "inline-flex";
        if (editProductHint) editProductHint.textContent = "اضغط على الموقع الجديد للمنتج على الخريطة، أو اضغط إلغاء التعديل.";
        setStatus("اختر الموقع الجديد للمنتج على الخريطة.", "admin");
        showPage("map");
      } else {
        resetEditProductMode();
        setStatus("تم تحديث بيانات المنتج مع إبقاء موقعه السابق.", "success");
      }
    });

    if (cancelEditProductBtn) cancelEditProductBtn.addEventListener("click", () => {
      resetEditProductMode();
      setStatus("تم إلغاء وضع التعديل.");
    });

    const saveProductsBtn = document.getElementById("saveProducts");
    if (saveProductsBtn) saveProductsBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      saveProductsToLocalStorage();
      setStatus("تم حفظ المنتجات");
    });

    const loadProductsBtn = document.getElementById("loadProducts");
    if (loadProductsBtn) loadProductsBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      const ok = loadProductsFromLocalStorage();
      renderStoredProductMarkers();
      setStatus(ok ? "تم تحميل المنتجات وظهرت مواقعها على الخريطة" : "يتم التحقق من Firebase...", ok ? "success" : "info");
      showPage("map");
    });

    const clearProductsBtn = document.getElementById("clearProducts");
    if (clearProductsBtn) clearProductsBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      clearProductsLocal();
      products = [];
      setStatus("تم مسح المنتجات");
    });

    // Admin: Delete Product
    const delQueryInput = document.getElementById("delQuery");
    const deleteProductBtn = document.getElementById("deleteProductBtn");

    function deleteProductBySkuOrName(raw) {
      const q = (raw || "").trim();
      if (!q) return { ok:false, msg:"أدخل اسم أو باركود للحذف." };

      const skuN = normalizeSku(q);
      const nameN = normalizeName(q);

      const idx = products.findIndex(p =>
        normalizeSku(p.sku) === skuN ||
        normalizeName(p.name) === nameN
      );

      if (idx < 0) return { ok:false, msg:"العنصر غير موجود، لا يمكن حذفه." };

      const removed = products[idx];
      products.splice(idx, 1);
      saveProductsToLocalStorage();

      if (bill && bill[removed.sku]) {
        delete bill[removed.sku];
        renderBill();
      }

      productLayer.clearLayers();
      pathLayer.clearLayers();
      renderStoredProductMarkers();

      return { ok:true, msg:`تم حذف المنتج: ${removed.name} (Barcode: ${removed.sku})` };
    }

    if (deleteProductBtn) deleteProductBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      const q = (document.getElementById("sku").value || document.getElementById("pname").value || (delQueryInput ? delQueryInput.value : "")).trim();
      const item = findProductBySkuOrName(q);
      if (!item) { setStatus("ابحث عن المنتج أو أدخل اسمه/باركوده قبل الحذف.", "warning"); return; }
      const ok = confirm(`هل أنت متأكد من حذف المنتج: ${item.name}؟`);
      if (!ok) return;
      const res = deleteProductBySkuOrName(item.sku);
      setStatus(res.msg, res.ok ? "success" : "error");
      if (res.ok) {
        document.getElementById("sku").value = "";
        document.getElementById("pname").value = "";
        document.getElementById("pprice").value = "";
        if (delQueryInput) delQueryInput.value = "";
        renderStoredProductMarkers();
      }
    });

    // =============================
    // Invoice (Bill)
    // =============================
    let bill = {}; // sku -> {sku,name,price,qty}

    function saveSessionState(){
      try{
        const billKey = userScopedKey("smartcart_bill_v1");
        const posKey = userScopedKey("smartcart_me_pos");

        localStorage.setItem(billKey, JSON.stringify(bill || {}));
        localStorage.setItem("smartcart_last_page", (location.hash || "#map").replace("#", "") || "map");

        if (meMarker) {
          const p = meMarker.getLatLng();
          localStorage.setItem(posKey, JSON.stringify({ lat:p.lat, lng:p.lng }));
        }
      }catch(e){
        console.warn("Could not save user session state", e);
      }
    }

    function loadSessionState(){
      try{
        const billKey = userScopedKey("smartcart_bill_v1");
        const posKey = userScopedKey("smartcart_me_pos");

        // Do not use the old global keys anymore, because they can mix users.
        const savedBill = localStorage.getItem(billKey);
        bill = savedBill ? (JSON.parse(savedBill) || {}) : {};

        const savedPos = localStorage.getItem(posKey);
        if (savedPos) {
          const p = JSON.parse(savedPos);
          if (Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) {
            userLayer.clearLayers();
            meMarker = L.marker([p.lat, p.lng]).addTo(userLayer);
          }
        } else {
          userLayer.clearLayers();
          meMarker = null;
        }
      }catch(e){
        console.warn("Could not load user session state", e);
        bill = {};
      }
    }

    async function loadActiveBillFromFirebase(){
      try{
        const userId = getCurrentUserId();
        const payload = await fbGetDoc("activeBills", userId);
        if (payload && payload.items) {
          bill = payload.items || {};
          localStorage.setItem(userScopedKey("smartcart_bill_v1"), JSON.stringify(bill || {}));
          renderBill();
        }
      }catch(e){
        console.warn("Could not load active bill from Firebase", e);
      }
    }

    function billTotal(){
      let total = 0;
      Object.values(bill).forEach(i => total += (i.price * i.qty));
      return total;
    }

    function renderBill(){
      const tbody = document.querySelector("#billTable tbody");
      tbody.innerHTML = "";

      const items = Object.values(bill);
      items.forEach(item => {
        const tr = document.createElement("tr");
        const line = (item.price * item.qty);

        tr.innerHTML = `
          <td>${item.name}<br><span style="color:rgba(169,182,212,.85); font-size:12px;">${item.sku}</span></td>
          <td>${Number(item.price).toFixed(2)}</td>
          <td>${item.qty}</td>
          <td>${line.toFixed(2)}</td>
          <td>
            <div class="qtyBtns">
              <button class="btn mini" data-act="minus" data-sku="${item.sku}">-</button>
              <button class="btn mini" data-act="plus" data-sku="${item.sku}">+</button>
              <button class="btn mini danger" data-act="del" data-sku="${item.sku}">حذف</button>
            </div>
          </td>
        `;
        tbody.appendChild(tr);
      });

      document.getElementById("billCount").textContent = String(items.length);
      document.getElementById("billTotal").textContent = billTotal().toFixed(2) + " ₪";
      saveSessionState();
    }

    document.getElementById("billTable").addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      const act = btn.getAttribute("data-act");
      const sku = btn.getAttribute("data-sku");
      if (!act || !sku) return;

      if (!bill[sku]) return;
      if (act === "plus") bill[sku].qty += 1;
      if (act === "minus") bill[sku].qty = Math.max(1, bill[sku].qty - 1);
      if (act === "del") delete bill[sku];

      renderBill();
      setStatus("تم تحديث الفاتورة.");
    });

    document.getElementById("clearBill").addEventListener("click", () => {
      const ok = confirm("هل أنت متأكد أنك تريد تفريغ الفاتورة من جميع المنتجات؟");
      if (!ok) return;
      bill = {};
      renderBill();
      localStorage.setItem("smartcart_bill_v1", JSON.stringify({}));
      fbSetDoc("activeBills", getCurrentUserId(), { uid: getCurrentUserId(), phone: getCurrentPhone(), items: {}, total: 0, clearedAt: Date.now() });
      setStatus("تم تفريغ الفاتورة.");
    });

    document.getElementById("payCash").addEventListener("click", async () => {
      const t = billTotal();
      if (t <= 0) { setStatus("الفاتورة فارغة."); return; }
      await fbAdd("purchases", { uid: getCurrentUserId(), phone: getCurrentPhone(), method:"cash", items:Object.values(bill), total:t, paidAt: Date.now() });
      setStatus("تم الدفع نقدًا (محاكاة). الإجمالي: " + t.toFixed(2));
    });

    document.getElementById("payCard").addEventListener("click", async () => {
      const t = billTotal();
      if (t <= 0) { setStatus("الفاتورة فارغة."); return; }
      await fbAdd("purchases", { uid: getCurrentUserId(), phone: getCurrentPhone(), method:"card_mock", items:Object.values(bill), total:t, paidAt: Date.now() });
      setStatus("تم الدفع بالبطاقة (محاكاة). الإجمالي: " + t.toFixed(2));
    });

    document.getElementById("continueShopping").addEventListener("click", () => {
      showPage("scan");
      setStatus("متابعة التسوق: صفحة الكاميرا");
    });

    document.getElementById("backToMap").addEventListener("click", () => {
      showPage("map");
      setStatus("العودة إلى الخريطة");
    });

    // =============================
    // Add To Cart Modal Logic
    // =============================
    const cartModal = document.getElementById("cartModal");
    const cartInfo  = document.getElementById("cartInfo");
    const cartSku   = document.getElementById("cartSku");
    const cartPrice = document.getElementById("cartPrice");
    const qtyVal    = document.getElementById("qtyVal");

    const qtyMinus  = document.getElementById("qtyMinus");
    const qtyPlus   = document.getElementById("qtyPlus");
    const addToCartBtn = document.getElementById("addToCartBtn");
    const noExpiryBtn = document.getElementById("noExpiryBtn");
    const cartCancelBtn = document.getElementById("cartCancelBtn");
    const viewOnMapBtn  = document.getElementById("viewOnMapBtn");
    const expiryDateInput = document.getElementById("expiryDateInput");
    const expiryPhoneInput = document.getElementById("expiryPhoneInput");

    let selectedProduct = null;
    let selectedQty = 1;
    let productReadyToAdd = null;
    const arrivedProductBtn = document.getElementById("arrivedProductBtn");

    function showArrivedButton(product, sourceText){
      productReadyToAdd = { product, sourceText };
      if (arrivedProductBtn) arrivedProductBtn.style.display = "flex";
    }

    function hideArrivedButton(){
      productReadyToAdd = null;
      if (arrivedProductBtn) arrivedProductBtn.style.display = "none";
    }

    if (arrivedProductBtn) arrivedProductBtn.addEventListener("click", () => {
      if (!productReadyToAdd) { setStatus("لا يوجد منتج جاهز للإضافة.", "warning"); return; }
      openCartModal(productReadyToAdd.product, "تم الوصول إلى المنتج. يمكنك اختيار الكمية وإضافة تاريخ انتهاء اختياري.");
    });

    function openCartModal(product, sourceText){
      selectedProduct = product;
      selectedQty = 1;

      cartInfo.textContent = sourceText || "تم العثور على المنتج. أدخل تاريخ الانتهاء ثم أضفه إلى الفاتورة.";
      cartSku.textContent = "Barcode: " + product.sku + " | " + product.name;
      cartPrice.textContent = "السعر: " + Number(product.price).toFixed(2) + " ₪";
      cartPrice.classList.add("price-highlight");
      qtyVal.textContent = String(selectedQty);
      if (expiryDateInput) expiryDateInput.value = "";
      if (expiryPhoneInput) { expiryPhoneInput.value = getCurrentPhone() && getCurrentPhone() !== "guest" ? getCurrentPhone() : ""; expiryPhoneInput.readOnly = true; }

      cartModal.classList.add("on");
    }

    function closeCartModal(){
      cartModal.classList.remove("on");
      if (cartPrice) cartPrice.classList.remove("price-highlight");
      selectedProduct = null;
      selectedQty = 1;
    }

    qtyMinus.addEventListener("click", () => {
      selectedQty = Math.max(1, selectedQty - 1);
      qtyVal.textContent = String(selectedQty);
    });

    qtyPlus.addEventListener("click", () => {
      selectedQty = Math.min(99, selectedQty + 1);
      qtyVal.textContent = String(selectedQty);
    });

    cartCancelBtn.addEventListener("click", () => {
      closeCartModal();
      setStatus("تم الإلغاء.");
    });

    async function saveExpiryReminder(product, qty, expiryDate, phone){
      if (!expiryDate) return;
      const cleanPhone = normalizePhoneWithPlus(phone || getCurrentPhone());
      if (!cleanPhone) {
        showToast("لا يوجد رقم هاتف مرتبط بالمستخدم. سجّل الدخول أولاً.", "warning");
        return;
      }
      const payload = {
        uid: getCurrentUserId(),
        phone: cleanPhone,
        productSku: product.sku,
        productName: product.name,
        quantity: qty,
        expiryDate,
        remindBeforeDays: 3,
        status: "pending",
        source: "smartcart-web"
      };

      await fbAdd("expiryNotifications", payload);

      // This collection is meant to be consumed by Cloud Functions / Twilio later.
      await fbAdd("smsQueue", {
        uid: getCurrentUserId(),
        to: cleanPhone,
        body: `تنبيه SmartCart: المنتج ${product.name} سينتهي بتاريخ ${expiryDate}.`,
        status: "pending",
        expiryDate,
        productSku: product.sku
      });
    }

    if (noExpiryBtn) noExpiryBtn.addEventListener("click", async () => {
      if (expiryDateInput) expiryDateInput.value = "";
      await addSelectedProductToBill(false);
    });

    addToCartBtn.addEventListener("click", async () => {
      await addSelectedProductToBill(true);
    });

    async function addSelectedProductToBill(allowExpiryReminder){
      if (!selectedProduct) { setStatus("لا يوجد منتج محدد."); return; }

      const expiryDate = (allowExpiryReminder && expiryDateInput) ? expiryDateInput.value : "";
      if (allowExpiryReminder && !expiryDate) { setStatus("يرجى تعبئة تاريخ الانتهاء أو استخدام زر: المنتج لا يلزمه تاريخ انتهاء.", "warning"); return; }

      const sku = normalizeSku(selectedProduct.sku);
      if (!bill[sku]) {
        bill[sku] = {
          sku: sku,
          name: selectedProduct.name,
          price: Number(selectedProduct.price) || 0,
          qty: 0
        };
      }
      bill[sku].qty += selectedQty;

      const phoneForSms = getCurrentPhone();
      if (expiryDate) await saveExpiryReminder(selectedProduct, selectedQty, expiryDate, phoneForSms);

      renderBill();
      await fbSetDoc("activeBills", getCurrentUserId(), { uid: getCurrentUserId(), phone: getCurrentPhone(), items: bill, total: billTotal(), updatedAtMs: Date.now() });
      closeCartModal();
      hideArrivedButton();
      const qInput = document.getElementById("q");
      if (qInput) qInput.value = "";
      clearUserMapSelection();
      saveSessionState();
      setStatus(`تمت إضافة ${selectedProduct.name} للفاتورة${expiryDate ? " وحفظ تنبيه الانتهاء" : ""}.`);
      
      showPage("bill");
    }

    // =============================
    // Route drawing (مهم للخط الأخضر)
    // =============================
    function drawRouteToItem(item){
      if (!meMarker) { setStatus("هسا حدد موقعك على الخريطة."); return false; }
      if (nodes.length < 2) { setStatus("شبكة الممرات غير جاهزة."); return false; }

      const mePos = meMarker.getLatLng();
      const startNode = nearestNode(mePos.lng, mePos.lat).node;
      const endNode = nearestNode(item.x, item.y).node;

      if (!startNode || !endNode) { setStatus("لا توجد نقاط ممر قريبة."); return false; }

      const pathIds = dijkstra(startNode.id, endNode.id);
      if (!pathIds.length) { setStatus("لا يوجد مسار. الشبكة تحتاج ربط."); return false; }

      const pathLatLngs = pathIds.map(id => {
        const n = nodes.find(nn => nn.id === id);
        return [n.y, n.x];
      });
      pathLatLngs.push([item.y, item.x]);

      productLayer.clearLayers();
      pathLayer.clearLayers();
      renderStoredProductMarkers();

      const mk = L.marker([item.y, item.x]).addTo(productLayer);
      const outline = L.polyline(pathLatLngs, { color: "#000000", weight: 12, opacity: 0.5, lineJoin: "round", lineCap: "round" }).addTo(pathLayer);
      const green   = L.polyline(pathLatLngs, { color: "#00c853", weight: 8, opacity: 0.95, lineJoin: "round", lineCap: "round" }).addTo(pathLayer);

      // تأكيد الطبقات فوق بعضها
      if (outline.bringToFront) outline.bringToFront();
      if (green.bringToFront) green.bringToFront();
      if (mk.bringToFront) mk.bringToFront();

      const group = L.featureGroup([meMarker, ...productLayer.getLayers(), ...pathLayer.getLayers()]);
      map.fitBounds(group.getBounds().pad(0.2), { maxZoom: 1, animate: true });

      setStatus("تم رسم المسار إلى: " + item.name);
      showPage("map");
      return true;
    }

    // زر عرض المسار من المودال - اختياري إن رجعت الزر لاحقًا
    if (viewOnMapBtn) viewOnMapBtn.addEventListener("click", () => {
      if (!selectedProduct) return;
      closeCartModal();

      if (!meMarker) {
        startPickMeForProduct(selectedProduct, "أدخل تاريخ الانتهاء ثم أضف للفاتورة.");
        return;
      }
      drawRouteToItem(selectedProduct);
    });

    // =============================
    // Map click logic (Me / Product placement / Node actions)
    // =============================
    map.on('click', (e) => {
      let y = e.latlng.lat;
      let x = e.latlng.lng;

      const snapped = snapToMap(x, y);
      x = snapped.x; y = snapped.y;

      // المستخدم يحدد موقعه بعد اختيار المنتج
      if (pickingMe) {
        pickingMe = false;

        userLayer.clearLayers();
        meMarker = L.marker([y, x]).addTo(userLayer);
        saveSessionState();

        setStatus("تم تحديد موقعك");

        // حاول رسم المسار (وإذا فشل، لا تمنع فتح العربة)
        const item = pendingUserProduct;
        const src  = pendingUserSourceText;
        pendingUserProduct = null;
        pendingUserSourceText = "";

        if (item) {
          drawRouteToItem(item);
          showArrivedButton(item, src);
          setStatus("تم رسم المسار. عند الوصول اضغط زر: تم الوصول إلى المنتج.", "success");
        }
        return;
      }

      // Admin: Edit existing product location
      if (isAdmin && pickingEditProductLocation && editingProductSku) {
        const item = products.find(p => normalizeSku(p.sku) === normalizeSku(editingProductSku));
        if (!item) { setStatus("لم يتم العثور على المنتج المراد تعديله.", "error"); resetEditProductMode(); return; }
        item.x = x;
        item.y = y;
        saveProductsToLocalStorage();
        productLayer.clearLayers();
        setStatus("تم تعديل موقع المنتج بنجاح.", "success");
        resetEditProductMode();
        return;
      }

      // Admin: Save product location on map
      if (isAdmin && pickingProduct && pendingProduct) {
        pickingProduct = false;

        const res = addProductStrict({ ...pendingProduct, x, y });
        if (!res.ok) {
          setStatus(res.msg);
          pendingProduct = null;
          return;
        }

        saveProductsToLocalStorage();
        productLayer.clearLayers();

        pendingProduct = null;
        document.getElementById("sku").value = "";
        document.getElementById("pname").value = "";
        document.getElementById("pprice").value = "";
        renderStoredProductMarkers();
        setStatus("تم حفظ المنتج على الخريطة", "success");
        return;
      }

      // Admin: Add node
      if (isAdmin && mode === "addNode") {
        const id = "N" + (nodes.length + 1);
        nodes.push({ id, x, y, marker: null });
        redrawGraphLayers();
        setStatus("تم إضافة نقطة");
        return;
      }

      // Admin: Add edge
      if (isAdmin && mode === "addEdge") {
        const a = nearestNode(x, y);
        if (!a.node) { setStatus("لا يوجد نقاط."); return; }

        if (!selectedForEdge) {
          selectedForEdge = a.node;
          setStatus("اختر النقطة الثانية");
        } else {
          if (selectedForEdge.id === a.node.id) return;
          addEdgeBidirectional(selectedForEdge.id, a.node.id);
          selectedForEdge = null;
          setStatus("تم الربط");
        }
        return;
      }

      // Admin: Delete node
      if (isAdmin && mode === "deleteNode") {
        const hit = nearestNode(x, y);
        if (!hit.node || hit.d > NEAR_NODE_THRESHOLD) { setStatus("اقترب من النقطة لحذفها."); return; }

        const delId = hit.node.id;
        nodes = nodes.filter(n => n.id !== delId);

        delete edges[delId];
        for (const fromId in edges) {
          edges[fromId] = (edges[fromId] || []).filter(e => e.to !== delId);
        }

        redrawGraphLayers();
        setStatus("تم حذف النقطة: " + delId);
        return;
      }
    });

    // =============================
    // Search (by name or sku) -> تحديد موقع المستخدم ثم فتح العربة
    // =============================
    document.getElementById("go").addEventListener("click", () => {
      const raw = document.getElementById("q").value;
      const item = findProductBySkuOrName(raw);
      if (!item) { setStatus("المنتج غير موجود."); return; }
      productLayer.clearLayers();
      pathLayer.clearLayers();

      // دائمًا: بعد اختيار المنتج -> اطلب من المستخدم تحديد موقعه
      startPickMeForProduct(item, "تم العثور على المنتج عبر البحث. اختر الكمية ثم أضف للعربة.");
    });

    // =============================
    // Camera Scanner (Barcode only) -> تحديد موقع المستخدم ثم فتح العربة
    // =============================
    const scanResult = document.getElementById("scanResult");
    const scanOverlay = document.getElementById("scanOverlay");
    function overlayOn(){ if (scanOverlay) scanOverlay.classList.add("on"); }
    function overlayOff(){ if (scanOverlay) scanOverlay.classList.remove("on"); }

    const startScanBtn = document.getElementById("startScan");
    const stopScanBtn = document.getElementById("stopScan");

    const toggleManualBtn = document.getElementById("toggleManual");
    const manualBox = document.getElementById("manualBox");
    const manualCode = document.getElementById("manualCode");
    const manualOpenCart = document.getElementById("manualOpenCart");

    toggleManualBtn.addEventListener("click", () => {
      manualBox.style.display = (manualBox.style.display === "none") ? "block" : "none";
    });

    manualOpenCart.addEventListener("click", () => {
      const q = (manualCode.value || "").trim();
      if (!q) { setStatus("أدخل باركود/اسم يدويًا."); return; }

      const item = findProductBySkuOrName(q);
      if (!item) { setStatus("المنتج غير موجود / غير مسجّل."); scanResult.textContent = "المنتج غير مسجّل."; return; }

      startPickMeForProduct(item, "تم اختيار المنتج بالإدخال اليدوي. اختر الكمية ثم أضف للعربة.");
    });

    let scanner = null;
    let scanning = false;
    let scanMode = "normal"; // normal | adminCapture
    let scanLock = false;

    function setScanText(msg){ scanResult.textContent = msg; }

    async function pickBackCameraId(){
      try{
        const devices = await Html5Qrcode.getCameras();
        if (!devices || !devices.length) return null;
        const preferred = devices.find(d => /back|rear|environment/i.test(d.label));
        return (preferred ? preferred.id : devices[devices.length - 1].id);
      } catch {
        return null;
      }
    }

    function barcodeFormatsOnly(){
      return [
        Html5QrcodeSupportedFormats.EAN_13,
        Html5QrcodeSupportedFormats.EAN_8,
        Html5QrcodeSupportedFormats.UPC_A,
        Html5QrcodeSupportedFormats.UPC_E,
        Html5QrcodeSupportedFormats.CODE_128,
        Html5QrcodeSupportedFormats.CODE_39,
        Html5QrcodeSupportedFormats.ITF,
        Html5QrcodeSupportedFormats.CODABAR,
        Html5QrcodeSupportedFormats.CODE_93
      ];
    }

    function looksLikeBarcode(text){
      const t = String(text||"").trim();
      if (!t) return false;
      if (/^https?:\/\//i.test(t)) return false;
      if (/[ \t]/.test(t)) return false;

      if (/^\d{8}$/.test(t)) return true;
      if (/^\d{12}$/.test(t)) return true;
      if (/^\d{13}$/.test(t)) return true;
      if (/^\d{14}$/.test(t)) return true;

      if (t.length >= 4 && t.length <= 32 && /^[A-Za-z0-9\-\._]+$/.test(t)) return true;
      return false;
    }

    async function startScanner(){
      if (scanning) return;
      scanning = true;

      try{
        if (!scanner) scanner = new Html5Qrcode("reader");

        setScanText("جارٍ تشغيل الكاميرا...");
        setStatus("تشغيل الكاميرا...");

        const camId = await pickBackCameraId();

        await scanner.start(
          camId ? { deviceId: { exact: camId } } : { facingMode: "environment" },
          {
            fps: 25,
            qrbox: (vw, vh) => {
              const width = Math.floor(Math.min(vw * 0.90, 440));
              const height = Math.floor(Math.min(vh * 0.40, 230));
              return { width, height };
            },
            formatsToSupport: barcodeFormatsOnly(),
            rememberLastUsedCamera: true,
            showTorchButtonIfSupported: true,
            showZoomSliderIfSupported: true,
            defaultZoomValueIfSupported: 2
          },
          async (decodedText) => {
            if (!scanning) return;
            if (scanLock) return;

            const code = String(decodedText||"").trim();
            if (!looksLikeBarcode(code)) return;

            scanLock = true;
            setScanText("تمت القراءة: " + code);

            // Admin: capture only
            if (isAdmin && scanMode === "adminCapture") {
              document.getElementById("sku").value = code;
              setStatus("تم التقاط الباركود للإدارة. أدخل الاسم والسعر ثم اضغط إضافة.");
              scanMode = "normal";
              scanLock = false;
              return;
            }

            // User flow: stop scanner then ask user to pick location
            await stopScanner(true);

            const item = products.find(p => normalizeSku(p.sku) === normalizeSku(code));
            if (!item) {
              setStatus("هذا الباركود غير مسجّل (اطلب من الإدارة إضافته).");
              setScanText("المنتج غير مسجّل.");
              scanLock = false;
              return;
            }

            startPickMeForProduct(item, "تم مسح الباركود. اختر الكمية ثم أضف للعربة.");
            scanLock = false;
          },
          () => {}
        );

        overlayOn();
        setScanText("الكاميرا جاهزة.");
        setStatus("الكاميرا تعمل");
      } catch (err){
        scanning = false;
        overlayOff();
        setScanText("تعذر تشغيل الكاميرا.");
        setStatus("فشل تشغيل الكاميرا (تأكد من HTTPS وإذن الكاميرا).");
        console.error(err);
      }
    }

    async function stopScanner(silent=false){
      if (!scanner) { scanning = false; overlayOff(); return; }
      try{
        if (scanner.isScanning) await scanner.stop();
        await scanner.clear();
      } catch(e){
        // ignore
      } finally {
        scanning = false;
        overlayOff();
        scanLock = false;
        if (!silent){
          setScanText("تم إيقاف الكاميرا.");
          setStatus("تم إيقاف الكاميرا");
        }
      }
    }

    startScanBtn.addEventListener("click", () => { scanMode = "normal"; startScanner(); });
    stopScanBtn.addEventListener("click", () => stopScanner(false));

    if (scanToAddBtn) scanToAddBtn.addEventListener("click", () => {
      if (!isAdmin) return;
      scanMode = "adminCapture";
      showPage("scan");
      setStatus("امسح الباركود للإدارة (تعبئة الحقل فقط).");
      startScanner();
    });

    // =============================
    // Auto-load
    // =============================
    loadGraphFromLocalStorage();
    loadProductsFromLocalStorage();
    // User-specific bill/location will be loaded after Firebase Auth resolves.
    applyModeUI();
    renderStoredProductMarkers();
    renderBill();
    setStatus("جاهز");
    refreshTrialLogoutButton();

    firebase.auth().onAuthStateChanged((user) => {

    if (user) {

        loggedIn = true;

        currentUserPhone =
            user.phoneNumber ||
            localStorage.getItem("smartcart_phone") ||
            "";

        localStorage.setItem("logged_in_v3", "1");

        localStorage.setItem("smartcart_phone", currentUserPhone);
        localStorage.setItem("user_phone", currentUserPhone);

        localStorage.setItem("smartcart_uid", user.uid);

        closeLogin();
        localStorage.removeItem("smartcart_trial_login");
        refreshTrialLogoutButton();

        loadSessionState();
        renderBill();
        loadActiveBillFromFirebase();

        const lastPage =
            localStorage.getItem("smartcart_last_page") || "map";

        if (
            ["map", "scan", "bill"].includes(lastPage) &&
            !(isAdmin && lastPage === "bill")
        ) {
            showPage(lastPage);
        }

        showToast("مرحباً بك");

    }

    else {

        loggedIn = false;
        refreshTrialLogoutButton();

        // Until the next user logs in, avoid displaying the previous user's bill.
        bill = {};
        renderBill();
        openLogin();

    }

});
    setTimeout(() => map.invalidateSize(true), 300);
    setTimeout(() => map.invalidateSize(true), 900);



  
 
