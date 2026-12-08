/* ==========================================================================
   LoadBridge — FastAPI Platform Logic, 4-Rule Matching & Leaflet Telemetry
   ========================================================================== */

let appTrucks = [];
let appRequests = [];
let appBookings = [];
let currentTruckStops = ["Pune", "Pimpri", "Lonavala", "Panvel", "Mumbai"];
let activeTab = "dashboard";

// --------------------------------------------------------------------------
// Initialization
// --------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
  renderTruckStopsChips();
  runBoxCalculator();
  fetchStats();
  fetchTrucks();
  fetchRequests();
  fetchBookings();
});

// --------------------------------------------------------------------------
// Tab Navigation & Smooth Workspace Jump
// --------------------------------------------------------------------------
function switchTab(tabId, shouldScroll = true) {
  activeTab = tabId;
  const views = ["dashboard", "shipper", "transporter", "matches", "bookings"];

  views.forEach((v) => {
    const viewEl = document.getElementById(`view-${v}`);
    const btnEl = document.getElementById(`nav-btn-${v}`);

    if (v === tabId) {
      if (viewEl) viewEl.classList.remove("hidden");
      if (btnEl) {
        btnEl.classList.add("bg-amber-600", "text-white", "shadow-sm");
        btnEl.classList.remove("text-slate-600", "hover:text-slate-900", "hover:bg-slate-100");
      }
    } else {
      if (viewEl) viewEl.classList.add("hidden");
      if (btnEl) {
        btnEl.classList.remove("bg-amber-600", "text-white", "shadow-sm");
        btnEl.classList.add("text-slate-600", "hover:text-slate-900", "hover:bg-slate-100");
      }
    }
  });

  if (tabId === "matches") {
    loadMatchesForSelectedRequest();
  } else if (tabId === "dashboard") {
    fetchStats();
    fetchTrucks();
  } else if (tabId === "bookings") {
    fetchBookings();
    setTimeout(() => {
      initOrUpdateLedgerMap();
    }, 180);
  }

  if (shouldScroll) {
    const ws = document.getElementById("workspace-section");
    if (ws) ws.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function scrollToCorridorJourney() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// --------------------------------------------------------------------------
// Toast Notifications (Light High-Contrast)
// --------------------------------------------------------------------------
function showToast(message, type = "success") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const toast = document.createElement("div");

  const colors = {
    success: "bg-white/95 border-emerald-300 text-emerald-900 shadow-lg",
    error: "bg-white/95 border-rose-300 text-rose-900 shadow-lg",
    info: "bg-white/95 border-amber-300 text-amber-900 shadow-lg",
  };
  const dotColors = {
    success: "bg-emerald-600",
    error: "bg-rose-600",
    info: "bg-amber-600",
  };

  toast.className = `backdrop-blur-md p-4 rounded-xl border text-xs font-semibold flex items-center space-x-2.5 transition-all transform duration-300 ${colors[type] || colors.info}`;
  toast.innerHTML = `
    <span class="w-2.5 h-2.5 rounded-full ${dotColors[type] || dotColors.info}"></span>
    <span>${message}</span>
  `;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// --------------------------------------------------------------------------
// FastAPI Fetch Helpers
// --------------------------------------------------------------------------
async function fetchStats() {
  try {
    const res = await fetch("/api/stats");
    if (!res.ok) return;
    const data = await res.json();

    const setEl = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.innerText = text;
    };

    setEl("stat-trucks", data.active_trucks);
    setEl("stat-avail-weight", `${data.total_available_weight_kg.toLocaleString()} kg`);
    setEl("stat-weight-util", `${data.weight_utilization_pct}% fleet payload utilized`);
    setEl("stat-avail-volume", `${data.total_available_volume_m3} m³`);
    setEl("stat-volume-util", `${data.volume_utilization_pct}% volume capacity filled`);
    setEl("stat-confirmed-bookings", data.confirmed_bookings);
  } catch (err) {
    console.error("Failed to fetch stats", err);
  }
}

async function fetchTrucks() {
  try {
    const res = await fetch("/api/trucks");
    if (!res.ok) return;
    appTrucks = await res.json();
    renderTrucksGrid(appTrucks);
  } catch (err) {
    console.error("Failed to fetch trucks", err);
  }
}

async function fetchRequests() {
  try {
    const res = await fetch("/api/requests");
    if (!res.ok) return;
    appRequests = await res.json();
    renderRequestsList(appRequests);
    updateMatchesDropdown(appRequests);
  } catch (err) {
    console.error("Failed to fetch requests", err);
  }
}

async function fetchBookings() {
  try {
    const res = await fetch("/api/bookings");
    if (!res.ok) return;
    appBookings = await res.json();
    renderBookingsLedger(appBookings);
    const badge = document.getElementById("nav-pass-badge");
    if (badge) badge.innerText = appBookings.filter((b) => b.status === "CONFIRMED").length;
  } catch (err) {
    console.error("Failed to fetch bookings", err);
  }
}

// --------------------------------------------------------------------------
// Render Trucks Grid with Live Progress Bars
// --------------------------------------------------------------------------
function renderTrucksGrid(trucks) {
  const container = document.getElementById("trucks-grid");
  if (!container) return;

  if (!trucks.length) {
    container.innerHTML = `<div class="col-span-full py-12 text-center text-slate-500">No trucks currently listed.</div>`;
    return;
  }

  container.innerHTML = trucks.map((trk) => {
    const wtPct = Math.round(((trk.total_weight_kg - trk.available_weight_kg) / trk.total_weight_kg) * 100);
    const volPct = Math.round(((trk.total_volume_m3 - trk.available_volume_m3) / trk.total_volume_m3) * 100);

    const routeBadges = trk.route_stops.map((stop, i) => `
      <span class="inline-flex items-center text-[11px] font-semibold text-slate-700 bg-white px-2 py-0.5 rounded-md border border-slate-200">
        ${stop}
      </span>
      ${i < trk.route_stops.length - 1 ? '<span class="text-amber-500 text-xs font-bold">&rarr;</span>' : ""}
    `).join("");

    const cargoTags = trk.allowed_cargo.map((c) => `
      <span class="text-[10px] bg-amber-50 text-amber-800 px-2 py-0.5 rounded font-semibold border border-amber-200">
        ${c}
      </span>
    `).join("");

    const statusBadgeClass = trk.status === "AVAILABLE"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : (trk.status === "PARTIAL" || trk.status === "PARTIALLY_BOOKED"
          ? "bg-amber-50 text-amber-700 border-amber-200"
          : "bg-slate-100 text-slate-600 border-slate-200");

    return `
      <div class="frosted-card rounded-2xl p-5 hover:shadow-xl transition-all space-y-4">
        <div class="flex items-start justify-between">
          <div>
            <div class="flex items-center space-x-2">
              <span class="font-mono font-bold text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">${trk.id}</span>
              <h4 class="font-display font-bold text-slate-900">${trk.transporter_name}</h4>
            </div>
            <p class="text-xs text-slate-600 mt-0.5">${trk.vehicle_body}</p>
          </div>

          <div class="text-right">
            <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full border ${statusBadgeClass}">
              ${trk.status}
            </span>
            <p class="text-[11px] font-mono text-slate-500 mt-1">${trk.masked_phone}</p>
          </div>
        </div>

        <div class="p-3 bg-slate-50/90 rounded-xl border border-slate-200/80 space-y-1">
          <span class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Scheduled Corridor Route</span>
          <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
            ${routeBadges}
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div class="space-y-1">
            <div class="flex justify-between text-xs">
              <span class="text-slate-600 font-medium">Spare Weight:</span>
              <span class="font-mono font-bold text-slate-900">${trk.available_weight_kg} kg <span class="text-slate-500 font-normal">/ ${trk.total_weight_kg}kg</span></span>
            </div>
            <div class="w-full bg-slate-100 h-2 rounded-full overflow-hidden border border-slate-200/60">
              <div class="bg-emerald-600 h-full rounded-full transition-all duration-500" style="width: ${100 - wtPct}%"></div>
            </div>
            <div class="flex justify-between text-[10px] text-slate-500">
              <span>${wtPct}% Booked</span>
              <span class="text-emerald-700 font-semibold">${100 - wtPct}% Available</span>
            </div>
          </div>

          <div class="space-y-1">
            <div class="flex justify-between text-xs">
              <span class="text-slate-600 font-medium">Spare Volume:</span>
              <span class="font-mono font-bold text-slate-900">${trk.available_volume_m3} m³ <span class="text-slate-500 font-normal">/ ${trk.total_volume_m3}m³</span></span>
            </div>
            <div class="w-full bg-slate-100 h-2 rounded-full overflow-hidden border border-slate-200/60">
              <div class="bg-amber-600 h-full rounded-full transition-all duration-500" style="width: ${100 - volPct}%"></div>
            </div>
            <div class="flex justify-between text-[10px] text-slate-500">
              <span>${volPct}% Booked</span>
              <span class="text-amber-700 font-semibold">${100 - volPct}% Available</span>
            </div>
          </div>
        </div>

        <div class="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex items-center space-x-1.5 text-slate-600">
            <svg class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            <span>${trk.date} &bull; ${trk.time_window_start} - ${trk.time_window_end}</span>
          </div>
          <div class="flex flex-wrap gap-1">
            ${cargoTags}
          </div>
        </div>
      </div>
    `;
  }).join("");
}

// --------------------------------------------------------------------------
// Render Open Shipment Requests List
// --------------------------------------------------------------------------
function renderRequestsList(requests) {
  const container = document.getElementById("requests-list");
  if (!container) return;

  if (!requests.length) {
    container.innerHTML = `<div class="py-6 text-center text-slate-500 text-xs">No active shipment requests.</div>`;
    return;
  }

  container.innerHTML = requests.map((r) => `
    <div class="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div class="space-y-1">
        <div class="flex items-center space-x-2">
          <span class="font-mono font-bold text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">${r.id}</span>
          <span class="font-bold text-sm text-slate-900">${r.shipper_name}</span>
          <span class="text-xs px-2 py-0.5 rounded-full font-semibold ${r.status === "OPEN" ? "bg-amber-50 text-amber-800 border border-amber-200" : (r.status === "BOOKED" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-slate-100 text-slate-700")}">
            ${r.status}
          </span>
        </div>
        <p class="text-xs text-slate-600">
          <strong>${r.pickup_stop}</strong> &rarr; <strong>${r.drop_stop}</strong> &bull;
          <span>${r.date} (${r.time_window_start} - ${r.time_window_end})</span>
        </p>
      </div>

      <div class="flex items-center space-x-4">
        <div class="text-right">
          <span class="font-mono font-bold text-xs text-emerald-700">${r.weight_kg} kg</span>
          <span class="text-slate-300">|</span>
          <span class="font-mono font-bold text-xs text-amber-700">${r.volume_m3} m³</span>
          <p class="text-[11px] text-slate-500">${r.cargo_type}</p>
        </div>
        <button onclick="inspectMatchesForRequest('${r.id}')" class="px-3.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-xs rounded-xl border border-amber-200 transition-colors">
          Find Matches &rarr;
        </button>
      </div>
    </div>
  `).join("");
}

function updateMatchesDropdown(requests) {
  const select = document.getElementById("matches-request-select");
  if (!select) return;
  select.innerHTML = requests.map((r) => `
    <option value="${r.id}">${r.id}: ${r.shipper_name} (${r.pickup_stop} &rarr; ${r.drop_stop}, ${r.weight_kg}kg)</option>
  `).join("");
}

function inspectMatchesForRequest(reqId) {
  const select = document.getElementById("matches-request-select");
  if (select) select.value = reqId;
  switchTab("matches");
}

// --------------------------------------------------------------------------
// VIEW 4: Ranked Matches Evaluation (4-Rule Engine)
// --------------------------------------------------------------------------
async function loadMatchesForSelectedRequest() {
  const select = document.getElementById("matches-request-select");
  const reqId = select ? select.value : "REQ-01";
  const container = document.getElementById("matches-container");
  if (!container) return;

  if (!reqId) {
    container.innerHTML = `<div class="p-8 text-center text-slate-500">No request selected.</div>`;
    return;
  }

  const reqObj = appRequests.find((r) => r.id === reqId);
  if (reqObj) {
    document.getElementById("banner-req-id").innerText = reqObj.id;
    document.getElementById("banner-req-shipper").innerText = reqObj.shipper_name;
    document.getElementById("banner-req-route").innerHTML = `${reqObj.pickup_stop} &rarr; ${reqObj.drop_stop}`;
    document.getElementById("banner-req-date").innerText = reqObj.date;
    document.getElementById("banner-req-time").innerText = `${reqObj.time_window_start} - ${reqObj.time_window_end}`;
    document.getElementById("banner-req-cargo").innerText = `${reqObj.weight_kg} kg / ${reqObj.volume_m3} m³ (${reqObj.cargo_type})`;
  }

  container.innerHTML = `<div class="p-12 text-center text-slate-500">Evaluating 4-Rule Engine across corridor fleet...</div>`;

  try {
    const res = await fetch(`/api/matches/${reqId}`);
    if (!res.ok) {
      const errData = await res.json();
      container.innerHTML = `<div class="p-8 text-center text-rose-700 font-semibold bg-rose-50 rounded-xl border border-rose-200">${errData.detail || "Failed to fetch matches"}</div>`;
      return;
    }

    const matches = await res.json();
    renderMatchesCards(matches);
  } catch (err) {
    container.innerHTML = `<div class="p-8 text-center text-rose-700">Error loading matches: ${err.message}</div>`;
  }
}

function renderMatchesCards(matches) {
  const container = document.getElementById("matches-container");
  if (!container) return;

  if (!matches.length) {
    container.innerHTML = `<div class="p-8 text-center text-slate-500 frosted-card rounded-2xl">No trucks currently listed on the corridor.</div>`;
    return;
  }

  container.innerHTML = matches.map((m) => {
    const isComp = m.evaluation.is_compatible;
    const ev = m.evaluation;
    const trk = m.truck;
    const req = m.request;

    let scoreBg = "bg-emerald-600 text-white";
    if (m.fit_score < 75) scoreBg = "bg-amber-600 text-white";
    if (!isComp) scoreBg = "bg-slate-200 text-slate-600";

    const makeRuleBadge = (passed, okText, failText, detail) => passed
      ? `<span class="inline-flex items-center space-x-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-lg text-xs font-semibold" title="${detail}">
          <svg class="w-3.5 h-3.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
          <span>${okText}</span>
        </span>`
      : `<span class="inline-flex items-center space-x-1 bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-1 rounded-lg text-xs font-semibold" title="${detail}">
          <svg class="w-3.5 h-3.5 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          <span>${failText}</span>
        </span>`;

    const rule1Badge = makeRuleBadge(ev.rule_1_route, "Rule 1: Ordered Corridor", "Rule 1: Corridor Stop Failed", ev.rule_1_detail);
    const rule2Badge = makeRuleBadge(ev.rule_2_time, `Rule 2: Time Window (${m.score_breakdown.time_overlap_mins}m overlap)`, "Rule 2: Time Disjoint", ev.rule_2_detail);
    const rule3Badge = makeRuleBadge(ev.rule_3_capacity, "Rule 3: Dual Capacity Fits", "Rule 3: Capacity Deficit", ev.rule_3_detail);
    const rule4Badge = makeRuleBadge(ev.rule_4_suitability, "Rule 4: Cargo & Vehicle Suitability", "Rule 4: Incompatible Cargo/Body", ev.rule_4_detail);

    const afterWt = Math.max(0, trk.available_weight_kg - req.weight_kg);
    const afterVol = Math.max(0, (trk.available_volume_m3 - req.volume_m3).toFixed(2));

    return `
      <div class="frosted-card rounded-2xl p-6 ${isComp ? "hover:border-amber-300" : "opacity-80"} transition-all space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-start space-x-3">
            <div class="w-16 h-16 rounded-2xl ${scoreBg} flex flex-col items-center justify-center font-display shadow-md">
              <span class="text-xl font-extrabold leading-none">${m.fit_score}%</span>
              <span class="text-[9px] font-semibold uppercase tracking-wider mt-0.5">${isComp ? "Fit Score" : "Incompat"}</span>
            </div>

            <div>
              <div class="flex items-center space-x-2">
                <span class="font-mono font-bold text-xs bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-200">${trk.id}</span>
                <h3 class="font-display font-bold text-base text-slate-900">${trk.transporter_name}</h3>
                <span class="text-xs text-slate-300">|</span>
                <span class="text-xs font-medium text-slate-600">${trk.vehicle_body}</span>
              </div>
              <p class="text-xs text-slate-600 mt-1">
                Route: <span class="font-semibold text-slate-800">${trk.route_stops.join(" &rarr; ")}</span>
              </p>
            </div>
          </div>

          <div>
            ${isComp ? `
              <button onclick="handleConfirmBooking('${req.id}', '${trk.id}')" class="w-full sm:w-auto px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center space-x-2">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                <span>Confirm Booking & Issue Pass</span>
              </button>
            ` : `
              <span class="inline-block px-4 py-2 bg-slate-100 text-slate-500 font-semibold text-xs rounded-xl border border-slate-200">
                Operational Constraint Failed
              </span>
            `}
          </div>
        </div>

        <div class="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          ${rule1Badge}
          ${rule2Badge}
          ${rule3Badge}
          ${rule4Badge}
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/90 p-3.5 rounded-xl border border-slate-200/80 text-xs">
          <div>
            <span class="text-slate-500 text-[11px] block">Weight Fill Ratio</span>
            <span class="font-bold text-slate-900">${m.score_breakdown.weight_fill_pct}%</span>
            <span class="text-[10px] text-slate-500 block">${req.weight_kg}kg of ${trk.available_weight_kg}kg</span>
          </div>

          <div>
            <span class="text-slate-500 text-[11px] block">Volume Fill Ratio</span>
            <span class="font-bold text-slate-900">${m.score_breakdown.volume_fill_pct}%</span>
            <span class="text-[10px] text-slate-500 block">${req.volume_m3}m³ of ${trk.available_volume_m3}m³</span>
          </div>

          <div>
            <span class="text-slate-500 text-[11px] block">Time Alignment</span>
            <span class="font-bold text-slate-900">${m.score_breakdown.time_overlap_mins} mins</span>
            <span class="text-[10px] text-slate-500 block">${m.overlap_window || "No overlap"}</span>
          </div>

          <div>
            <span class="text-slate-500 text-[11px] block">After Booking Spare</span>
            <span class="font-bold text-emerald-700 font-mono">${afterWt} kg / ${afterVol} m³</span>
            <span class="text-[10px] text-slate-500 block">Remaining available</span>
          </div>
        </div>

        ${!isComp ? `
          <div class="text-xs text-rose-700 bg-rose-50/80 p-3 rounded-lg border border-rose-200 space-y-1">
            <p class="font-bold">Operational Constraint Explanations:</p>
            <ul class="list-disc list-inside space-y-0.5 text-[11px]">
              ${!ev.rule_1_route ? `<li>${ev.rule_1_detail}</li>` : ""}
              ${!ev.rule_2_time ? `<li>${ev.rule_2_detail}</li>` : ""}
              ${!ev.rule_3_capacity ? `<li>${ev.rule_3_detail}</li>` : ""}
              ${!ev.rule_4_suitability ? `<li>${ev.rule_4_detail}</li>` : ""}
            </ul>
          </div>
        ` : ""}
      </div>
    `;
  }).join("");
}

// --------------------------------------------------------------------------
// Booking Confirmation & Pre-Departure Cancellation
// --------------------------------------------------------------------------
async function handleConfirmBooking(requestId, truckId) {
  try {
    const res = await fetch("/api/bookings/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request_id: requestId, truck_id: truckId }),
    });

    if (!res.ok) {
      const errData = await res.json();
      showToast(errData.detail || "Booking failed", "error");
      return;
    }

    const booking = await res.json();
    showToast(`Booking ${booking.id} confirmed! Coordination Pass issued.`, "success");

    await fetchStats();
    await fetchTrucks();
    await fetchRequests();
    await fetchBookings();

    openPassModal(booking);
  } catch (err) {
    showToast("Error processing booking: " + err.message, "error");
  }
}

async function handleCancelBooking(bookingId) {
  if (!confirm("Are you sure you want to execute pre-departure cancellation? This will atomically restore cargo weight and volume back to the truck.")) {
    return;
  }

  try {
    const res = await fetch(`/api/bookings/${bookingId}/cancel`, { method: "POST" });

    if (!res.ok) {
      const errData = await res.json();
      showToast(errData.detail || "Cancellation failed", "error");
      return;
    }

    await res.json();
    showToast(`Booking ${bookingId} cancelled. Spare capacity fully restored!`, "info");

    closePassModal();
    await fetchStats();
    await fetchTrucks();
    await fetchRequests();
    await fetchBookings();
  } catch (err) {
    showToast("Error cancelling booking: " + err.message, "error");
  }
}

// --------------------------------------------------------------------------
// Modal & Digital Coordination Pass Details
// --------------------------------------------------------------------------
function openPassModal(booking) {
  const p = booking.coordination_pass;
  const modal = document.getElementById("pass-modal");
  const content = document.getElementById("modal-pass-content");
  if (!modal || !content) return;

  const isCancelled = booking.status === "CANCELLED";

  content.innerHTML = `
    <div class="space-y-4">
      <div class="flex items-center justify-between p-3 rounded-xl ${isCancelled ? "bg-rose-50 text-rose-800 border border-rose-200" : "bg-emerald-50 text-emerald-800 border border-emerald-200"}">
        <div class="flex items-center space-x-2">
          <span class="w-2.5 h-2.5 rounded-full ${isCancelled ? "bg-rose-600" : "bg-emerald-600"}"></span>
          <span class="font-bold text-xs uppercase">Booking Status: ${booking.status}</span>
        </div>
        <span class="font-mono text-xs font-semibold">Pass ID: ${p.pass_id}</span>
      </div>

      <div class="bg-amber-50/90 rounded-2xl p-4 border border-amber-200 flex items-center justify-between">
        <div>
          <span class="text-[10px] uppercase font-bold text-amber-800 tracking-wider">Unmasked Driver Contact (Direct Dispatch)</span>
          <h4 class="text-xl font-mono font-extrabold text-slate-900 mt-0.5">${p.unmasked_phone}</h4>
          <p class="text-xs text-slate-700">${p.transporter_name} &bull; ${p.driver_name}</p>
        </div>
        <a href="tel:${p.unmasked_phone}" class="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow flex items-center space-x-1">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/></svg>
          <span>Call Driver</span>
        </a>
      </div>

      <div class="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
        <div>
          <span class="text-slate-500 block text-[11px]">Shipper Organization</span>
          <span class="font-bold text-slate-900">${p.shipper_name}</span>
        </div>
        <div>
          <span class="text-slate-500 block text-[11px]">Assigned Vehicle</span>
          <span class="font-bold text-slate-900">${p.vehicle_body}</span>
        </div>
        <div>
          <span class="text-slate-500 block text-[11px]">Pickup Stop</span>
          <span class="font-bold text-emerald-700">${p.pickup_stop}</span>
        </div>
        <div>
          <span class="text-slate-500 block text-[11px]">Drop Destination</span>
          <span class="font-bold text-amber-700">${p.drop_stop}</span>
        </div>
        <div>
          <span class="text-slate-500 block text-[11px]">Date & Operational Window</span>
          <span class="font-bold text-slate-900">${p.date} &bull; ${p.scheduled_window}</span>
        </div>
        <div>
          <span class="text-slate-500 block text-[11px]">Cargo Specification</span>
          <span class="font-bold text-slate-900">${p.weight_kg} kg / ${p.volume_m3} m³ (${p.cargo_type})</span>
        </div>
      </div>

      <div class="space-y-3 pt-2 border-t border-slate-200">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div class="flex items-center space-x-2">
            <span class="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
            <span class="text-xs font-bold text-slate-900 uppercase tracking-wide">Live Route Map & Vehicle Telemetry</span>
          </div>
          <div class="flex items-center space-x-2">
            <button id="modal-autorefresh-btn" onclick="toggleModalAutoRefresh('${p.truck_id}', '${p.pickup_stop}', '${p.drop_stop}')" class="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center space-x-1 transition-colors">
              <span id="modal-autorefresh-dot" class="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
              <span id="modal-autorefresh-label">Auto-refresh (5s): OFF</span>
            </button>
            <button onclick="refreshModalTelemetryManual('${p.truck_id}', '${p.pickup_stop}', '${p.drop_stop}')" class="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-amber-600 hover:bg-amber-700 text-white shadow-sm flex items-center space-x-1 transition-colors">
              <svg id="modal-refresh-icon" class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
              <span>Refresh Location</span>
            </button>
          </div>
        </div>

        <div class="relative rounded-2xl overflow-hidden border border-slate-200 shadow-inner bg-slate-100">
          <div id="modal-map" style="height: 320px; width: 100%;" class="z-10"></div>
          <div class="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-sm px-2.5 py-1 rounded-lg border border-slate-200 shadow text-[10px] flex items-center space-x-2.5 text-slate-700">
            <span class="flex items-center space-x-1"><span class="w-2 h-2 rounded-full bg-emerald-600"></span> <span>Pickup (${p.pickup_stop})</span></span>
            <span class="flex items-center space-x-1"><span class="w-2 h-2 rounded-full bg-rose-600"></span> <span>Drop (${p.drop_stop})</span></span>
            <span class="flex items-center space-x-1"><span class="w-2 h-2 rounded-full bg-amber-600"></span> <span>Live Truck</span></span>
          </div>
        </div>

        <div id="modal-telemetry-card" class="bg-slate-50 text-slate-900 p-4 rounded-xl border border-slate-200 space-y-3">
          <div class="flex items-center justify-between">
            <div class="flex items-center space-x-2">
              <span class="text-[10px] uppercase font-bold text-slate-500">Status:</span>
              <span id="modal-tel-status-badge" class="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                Loading telemetry...
              </span>
            </div>
            <div class="text-right">
              <span class="text-[10px] text-slate-500">Scheduled: </span>
              <span class="font-mono text-xs text-slate-900 font-bold">${p.scheduled_window}</span>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div class="bg-white p-2.5 rounded-lg border border-slate-200/80">
              <span class="text-slate-500 text-[10px] block uppercase">Current Location</span>
              <span id="modal-tel-location" class="font-bold text-slate-900 truncate block text-xs mt-0.5">Calculating...</span>
            </div>
            <div class="bg-white p-2.5 rounded-lg border border-slate-200/80">
              <span class="text-slate-500 text-[10px] block uppercase">Next Stop</span>
              <span id="modal-tel-next-stop" class="font-bold text-slate-900 truncate block text-xs mt-0.5">Calculating...</span>
            </div>
            <div class="bg-white p-2.5 rounded-lg border border-slate-200/80">
              <span class="text-slate-500 text-[10px] block uppercase">Simulated Speed</span>
              <span id="modal-tel-speed" class="font-mono font-bold text-emerald-700 block text-xs mt-0.5">-- km/h</span>
            </div>
            <div class="bg-white p-2.5 rounded-lg border border-slate-200/80">
              <span class="text-slate-500 text-[10px] block uppercase">Corridor ETA</span>
              <span id="modal-tel-eta" class="font-mono font-bold text-amber-700 block text-xs mt-0.5">--</span>
            </div>
          </div>

          <div class="space-y-1">
            <div class="flex justify-between text-[10px] text-slate-600">
              <span>Transit Progress: <strong id="modal-tel-pct" class="text-slate-900">0%</strong></span>
              <span id="modal-tel-dist">0 km</span>
            </div>
            <div class="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
              <div id="modal-tel-progressbar" class="bg-gradient-to-r from-amber-500 to-emerald-500 h-full rounded-full transition-all duration-500" style="width: 0%"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5 text-xs">
        <span class="text-[11px] font-bold text-slate-700 uppercase">Capacity Deduction Audit</span>
        <div class="flex justify-between text-slate-600">
          <span>Before Booking:</span>
          <span class="font-mono">${p.before_capacity.weight_kg} kg / ${p.before_capacity.volume_m3} m³</span>
        </div>
        <div class="flex justify-between font-bold text-slate-900">
          <span>After Booking (Remaining):</span>
          <span class="font-mono text-emerald-700">${p.after_capacity.weight_kg} kg / ${p.after_capacity.volume_m3} m³</span>
        </div>
      </div>

      <div class="flex items-center justify-between p-3 bg-slate-100 text-slate-800 rounded-xl border border-slate-200 font-mono text-xs">
        <div>
          <span class="text-[10px] text-slate-500 block">Verification Hash</span>
          <span class="text-emerald-700 font-bold tracking-wider">${p.verification_code}</span>
        </div>
        <div class="text-right">
          <span class="text-[10px] text-slate-500 block">Issued Timestamp</span>
          <span class="text-slate-700 text-[11px]">${p.issued_at.slice(0, 19).replace("T", " ")}</span>
        </div>
      </div>

      ${!isCancelled ? `
        <div class="pt-2">
          <button onclick="handleCancelBooking('${booking.id}')" class="w-full py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 transition-colors flex items-center justify-center space-x-1.5">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            <span>Pre-Departure Cancel (Restore Truck Capacity)</span>
          </button>
        </div>
      ` : ""}
    </div>
  `;

  modal.classList.remove("hidden");
  setTimeout(() => {
    initOrUpdateModalMap(p.truck_id, p.pickup_stop, p.drop_stop);
  }, 100);
}

function closePassModal() {
  if (modalAutoRefreshInterval) {
    clearInterval(modalAutoRefreshInterval);
    modalAutoRefreshInterval = null;
  }
  if (modalMap) {
    modalMap.remove();
    modalMap = null;
  }
  const modal = document.getElementById("pass-modal");
  if (modal) modal.classList.add("hidden");
}

// --------------------------------------------------------------------------
// Render Full Bookings Ledger
// --------------------------------------------------------------------------
function renderBookingsLedger(bookings) {
  const container = document.getElementById("bookings-ledger-container");
  if (!container) return;

  if (!bookings.length) {
    container.innerHTML = `
      <div class="p-12 text-center text-slate-500 frosted-card rounded-2xl">
        No passes issued yet. Match and book capacity from the "Corridor Matches" tab.
      </div>
    `;
    return;
  }

  container.innerHTML = bookings.map((b) => {
    const p = b.coordination_pass;
    const isCancelled = b.status === "CANCELLED";

    return `
      <div class="frosted-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div class="space-y-1.5">
          <div class="flex items-center space-x-2">
            <span class="font-mono font-bold text-xs bg-slate-900 text-white px-2.5 py-0.5 rounded">${p.pass_id}</span>
            <span class="text-xs px-2.5 py-0.5 rounded-full font-bold ${isCancelled ? "bg-rose-50 text-rose-700 border border-rose-200" : "bg-emerald-50 text-emerald-700 border border-emerald-200"}">
              ${b.status}
            </span>
            <span class="text-xs text-slate-300">&bull;</span>
            <span class="text-xs text-slate-500 font-mono">${p.verification_code}</span>
          </div>

          <h4 class="font-display font-bold text-base text-slate-900">${p.shipper_name} &rarr; ${p.transporter_name}</h4>

          <p class="text-xs text-slate-600">
            <strong>${p.pickup_stop}</strong> &rarr; <strong>${p.drop_stop}</strong> &bull;
            <span class="text-slate-500">${p.date} (${p.scheduled_window})</span> &bull;
            <span class="font-semibold text-emerald-700">${p.weight_kg}kg / ${p.volume_m3}m³</span>
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <div class="text-right hidden sm:block mr-1">
            <span class="text-[10px] text-slate-500 block uppercase">Unmasked Driver Phone</span>
            <span class="font-mono font-bold text-xs text-amber-700">${p.unmasked_phone}</span>
          </div>

          <button onclick='trackBookingOnLedgerMap("${b.id}")' class="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-xs rounded-xl border border-amber-200 transition-colors flex items-center space-x-1.5">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"/></svg>
            <span>Track on Map</span>
          </button>

          <button onclick='openPassModal(${JSON.stringify(b)})' class="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition-colors">
            View Pass
          </button>

          ${!isCancelled ? `
            <button onclick="handleCancelBooking('${b.id}')" class="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 transition-colors">
              Cancel
            </button>
          ` : ""}
        </div>
      </div>
    `;
  }).join("");
}

// --------------------------------------------------------------------------
// Form Handlers: Create Shipment Request
// --------------------------------------------------------------------------
async function handleCreateShipment(e) {
  e.preventDefault();

  const pickup = document.getElementById("req-pickup").value.trim();
  const drop = document.getElementById("req-drop").value.trim();

  if (pickup.toLowerCase() === drop.toLowerCase()) {
    showToast("Pickup and Drop locations cannot be identical!", "error");
    document.getElementById("route-error-badge").classList.remove("hidden");
    return;
  }

  const payload = {
    shipper_name: document.getElementById("req-shipper-name").value.trim(),
    pickup_stop: pickup,
    drop_stop: drop,
    date: document.getElementById("req-date").value,
    time_window_start: document.getElementById("req-time-start").value,
    time_window_end: document.getElementById("req-time-end").value,
    weight_kg: parseFloat(document.getElementById("req-weight").value),
    volume_m3: parseFloat(document.getElementById("req-volume").value),
    cargo_type: document.getElementById("req-cargo-type").value,
    required_vehicle: document.getElementById("req-vehicle-body").value,
  };

  try {
    const res = await fetch("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json();
      showToast(err.detail || "Failed to create shipment request", "error");
      return;
    }

    const newReq = await res.json();
    showToast(`Request ${newReq.id} created successfully!`, "success");

    await fetchRequests();
    inspectMatchesForRequest(newReq.id);
  } catch (err) {
    showToast("Error creating request: " + err.message, "error");
  }
}

function swapShipmentStops() {
  const p = document.getElementById("req-pickup");
  const d = document.getElementById("req-drop");
  const temp = p.value;
  p.value = d.value;
  d.value = temp;
  validateStopsLive();
}

function validateStopsLive() {
  const p = document.getElementById("req-pickup").value;
  const d = document.getElementById("req-drop").value;
  const badge = document.getElementById("route-error-badge");
  if (p.toLowerCase() === d.toLowerCase()) {
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

// --------------------------------------------------------------------------
// Form Handlers: Publish Truck Capacity
// --------------------------------------------------------------------------
async function handlePublishTruck(e) {
  e.preventDefault();

  if (currentTruckStops.length < 2) {
    showToast("Truck route must contain at least 2 stops!", "error");
    return;
  }

  const cargoCheckboxes = document.querySelectorAll('input[name="trk-cargo"]:checked');
  const allowedCargo = Array.from(cargoCheckboxes).map((c) => c.value);

  if (!allowedCargo.length) {
    showToast("Select at least one permitted cargo category!", "error");
    return;
  }

  const payload = {
    transporter_name: document.getElementById("trk-transporter-name").value.trim(),
    phone: document.getElementById("trk-phone").value.trim(),
    vehicle_body: document.getElementById("trk-vehicle-body").value,
    date: document.getElementById("trk-date").value,
    route_stops: currentTruckStops,
    time_window_start: document.getElementById("trk-time-start").value,
    time_window_end: document.getElementById("trk-time-end").value,
    available_weight_kg: parseFloat(document.getElementById("trk-avail-weight").value),
    available_volume_m3: parseFloat(document.getElementById("trk-avail-volume").value),
    allowed_cargo: allowedCargo,
  };

  try {
    const res = await fetch("/api/trucks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json();
      showToast(err.detail || "Failed to publish truck", "error");
      return;
    }

    const newTruck = await res.json();
    showToast(`Truck ${newTruck.id} published to corridor!`, "success");

    await fetchStats();
    await fetchTrucks();
    switchTab("dashboard");
  } catch (err) {
    showToast("Error publishing truck: " + err.message, "error");
  }
}

function renderTruckStopsChips() {
  const container = document.getElementById("truck-stops-chips");
  const countEl = document.getElementById("route-stops-count");
  if (!container) return;

  if (countEl) countEl.innerText = `${currentTruckStops.length} Stops`;

  container.innerHTML = currentTruckStops.map((stop, i) => `
    <span class="inline-flex items-center space-x-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold px-2.5 py-1 rounded-lg border border-slate-200">
      <span class="text-[10px] text-amber-600 font-bold">${i + 1}.</span>
      <span>${stop}</span>
      <button type="button" onclick="removeRouteStop(${i})" class="text-slate-400 hover:text-rose-600 font-bold ml-1">&times;</button>
    </span>
  `).join("");
}

function addRouteStop(stopName) {
  if (!currentTruckStops.includes(stopName)) {
    currentTruckStops.push(stopName);
    renderTruckStopsChips();
  }
}

function removeRouteStop(idx) {
  if (currentTruckStops.length > 2) {
    currentTruckStops.splice(idx, 1);
    renderTruckStopsChips();
  } else {
    showToast("A route corridor must have at least 2 stops.", "error");
  }
}

// --------------------------------------------------------------------------
// Quick Box-to-Volume Calculator Logic
// --------------------------------------------------------------------------
const boxPresets = {
  "auto-spares": { len: 45, wid: 35, hgt: 30, wt: 12 },
  "fmcg-medium": { len: 50, wid: 40, hgt: 40, wt: 15 },
  "bulk-industrial": { len: 60, wid: 50, hgt: 50, wt: 25 },
  "textile-bale": { len: 70, wid: 50, hgt: 40, wt: 18 },
};

function runBoxCalculator() {
  const presetEl = document.getElementById("calc-preset");
  const countEl = document.getElementById("calc-count");
  if (!presetEl || !countEl) return;

  const presetKey = presetEl.value;
  const customRow = document.getElementById("calc-custom-row");
  const count = parseInt(countEl.value) || 1;

  let len, wid, hgt, avgWt;

  if (presetKey === "custom") {
    customRow.classList.remove("hidden");
    customRow.classList.add("grid");
    len = parseFloat(document.getElementById("calc-len").value) || 40;
    wid = parseFloat(document.getElementById("calc-wid").value) || 30;
    hgt = parseFloat(document.getElementById("calc-hgt").value) || 30;
    avgWt = 10;
  } else {
    customRow.classList.add("hidden");
    customRow.classList.remove("grid");
    const spec = boxPresets[presetKey] || boxPresets["auto-spares"];
    len = spec.len;
    wid = spec.wid;
    hgt = spec.hgt;
    avgWt = spec.wt;
  }

  const singleVolM3 = (len * wid * hgt) / 1000000;
  const totalVolM3 = Math.max(0.05, singleVolM3 * count);
  const totalWtKg = avgWt * count;

  document.getElementById("calc-single-vol").innerText = `${singleVolM3.toFixed(3)} m³`;
  document.getElementById("calc-result-vol").innerText = `${totalVolM3.toFixed(2)} m³`;
  document.getElementById("calc-result-wt").innerText = `${Math.round(totalWtKg)} kg`;
}

function setBoxCount(n) {
  document.getElementById("calc-count").value = n;
  runBoxCalculator();
}

function applyCalculatorToForm() {
  const vol = parseFloat(document.getElementById("calc-result-vol").innerText);
  const wt = parseFloat(document.getElementById("calc-result-wt").innerText);

  document.getElementById("req-volume").value = vol.toFixed(1);
  document.getElementById("req-weight").value = wt;

  showToast(`Applied ${wt} kg and ${vol.toFixed(1)} m³ to Shipment Request Form!`, "success");
}

// --------------------------------------------------------------------------
// Preload Scenario Helpers
// --------------------------------------------------------------------------
function fillSampleShipperRequest() {
  document.getElementById("req-shipper-name").value = "Pimpri Auto Spares Pvt Ltd";
  document.getElementById("req-pickup").value = "Pimpri";
  document.getElementById("req-drop").value = "Panvel";
  document.getElementById("req-date").value = "2026-10-20";
  document.getElementById("req-time-start").value = "08:00";
  document.getElementById("req-time-end").value = "10:30";
  document.getElementById("req-weight").value = "600";
  document.getElementById("req-volume").value = "3.5";
  document.getElementById("req-cargo-type").value = "Auto Parts";
  document.getElementById("req-vehicle-body").value = "Closed Container";
  validateStopsLive();
  showToast("Filled Pimpri Auto Spares corridor parameters.", "info");
}

function fillSampleTruckPublish() {
  document.getElementById("trk-transporter-name").value = "Kalyani Freight Lines";
  document.getElementById("trk-phone").value = "+91 98220-11223";
  document.getElementById("trk-vehicle-body").value = "19ft Closed Container";
  document.getElementById("trk-date").value = "2026-10-20";
  currentTruckStops = ["Pune", "Pimpri", "Talegaon", "Panvel", "Thane"];
  renderTruckStopsChips();
  document.getElementById("trk-time-start").value = "07:30";
  document.getElementById("trk-time-end").value = "11:30";
  document.getElementById("trk-avail-weight").value = "1500";
  document.getElementById("trk-avail-volume").value = "9.5";
  showToast("Loaded Kalyani Freight corridor details.", "info");
}

function loadSampleScenario() {
  fillSampleShipperRequest();
  switchTab("matches");
  showToast("Loaded Pune-Mumbai highway scenario with TRK-101 and TRK-108.", "info");
}

// ==========================================================================
// Leaflet Map & Corridor Live Telemetry Engine (NH-48)
// ==========================================================================
let ledgerMap = null;
let ledgerRouteLine = null;
let ledgerTruckMarker = null;
let ledgerPickupMarker = null;
let ledgerDropMarker = null;
let ledgerWaypointMarkers = [];
let ledgerAutoRefreshInterval = null;
let ledgerActiveTruckId = "TRK-101";

let modalMap = null;
let modalRouteLine = null;
let modalTruckMarker = null;
let modalPickupMarker = null;
let modalDropMarker = null;
let modalWaypointMarkers = [];
let modalAutoRefreshInterval = null;
let modalActiveTruckId = null;
let modalActivePickup = null;
let modalActiveDrop = null;

const simProgressMap = {
  "TRK-101": 0.48,
  "TRK-108": 0.35,
};

function getSimulatedProgress(truckId) {
  if (simProgressMap[truckId] === undefined) {
    simProgressMap[truckId] = 0.42;
  }
  return simProgressMap[truckId];
}

function advanceTruckProgress(truckId, delta = 0.05) {
  let cur = getSimulatedProgress(truckId) + delta;
  if (cur > 1.0) cur = 0.04;
  simProgressMap[truckId] = Math.round(cur * 100) / 100;
  return simProgressMap[truckId];
}

function createPickupMarkerIcon(label) {
  return L.divIcon({
    className: "custom-pin-pickup",
    html: `
      <div class="flex flex-col items-center pointer-events-auto transform -translate-x-1/2 -translate-y-full">
        <div class="px-2 py-0.5 bg-emerald-700 text-white rounded text-[10px] font-bold shadow whitespace-nowrap mb-0.5 border border-emerald-500">
          Pickup: ${label}
        </div>
        <div class="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-lg border-2 border-white ring-2 ring-emerald-400">
          P
        </div>
        <div class="w-1 h-2 bg-emerald-800"></div>
      </div>
    `,
    iconSize: [28, 40],
    iconAnchor: [14, 40],
  });
}

function createDropMarkerIcon(label) {
  return L.divIcon({
    className: "custom-pin-drop",
    html: `
      <div class="flex flex-col items-center pointer-events-auto transform -translate-x-1/2 -translate-y-full">
        <div class="px-2 py-0.5 bg-rose-700 text-white rounded text-[10px] font-bold shadow whitespace-nowrap mb-0.5 border border-rose-500">
          Drop: ${label}
        </div>
        <div class="w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center font-bold text-xs shadow-lg border-2 border-white ring-2 ring-rose-400">
          D
        </div>
        <div class="w-1 h-2 bg-rose-800"></div>
      </div>
    `,
    iconSize: [28, 40],
    iconAnchor: [14, 40],
  });
}

function createAnimatedTruckIcon(truckId, status) {
  const isTransit = status === "In Transit";
  const isDelivered = status === "Delivered";
  const bgCol = isTransit
    ? "bg-amber-600 ring-2 ring-amber-300"
    : (isDelivered ? "bg-emerald-600 ring-2 ring-emerald-300" : "bg-slate-700 ring-2 ring-slate-300");

  return L.divIcon({
    className: "custom-pin-truck",
    html: `
      <div class="relative flex items-center justify-center -translate-x-1/2 -translate-y-1/2">
        ${isTransit ? '<span class="absolute w-12 h-12 rounded-full bg-amber-500/30 animate-ping"></span>' : ""}
        ${isTransit ? '<span class="absolute w-9 h-9 rounded-full bg-amber-500/40 animate-pulse"></span>' : ""}
        <div class="relative w-8 h-8 rounded-full ${bgCol} text-white flex items-center justify-center shadow-2xl border-2 border-white">
          <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
            <path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/>
          </svg>
        </div>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

async function fetchTelemetryData(truckId, forceProgress = null) {
  try {
    let url = `/api/trucks/${encodeURIComponent(truckId)}/telemetry`;
    const prog = forceProgress !== null ? forceProgress : getSimulatedProgress(truckId);
    url += `?progress=${prog}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Telemetry failed: ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn("Failed to fetch telemetry", err);
    return null;
  }
}

async function initOrUpdateLedgerMap(targetTruckId, customPickup, customDrop) {
  if (targetTruckId) ledgerActiveTruckId = targetTruckId;

  const selectEl = document.getElementById("ledger-track-select");
  if (selectEl) {
    const options = [];
    if (appBookings && appBookings.length) {
      appBookings.forEach((b) => {
        const p = b.coordination_pass;
        options.push(`<option value="${p.truck_id}" ${p.truck_id === ledgerActiveTruckId ? "selected" : ""}>${p.booking_id} (${p.truck_id}: ${p.pickup_stop} &rarr; ${p.drop_stop})</option>`);
      });
    }
    if (appTrucks && appTrucks.length) {
      appTrucks.forEach((t) => {
        if (!options.some((opt) => opt.includes(`value="${t.id}"`))) {
          options.push(`<option value="${t.id}" ${t.id === ledgerActiveTruckId ? "selected" : ""}>${t.id} (${t.route_stops[0]} &rarr; ${t.route_stops[t.route_stops.length - 1]})</option>`);
        }
      });
    }
    if (!options.length) {
      options.push(`<option value="TRK-101">TRK-101 (Pune &rarr; Mumbai)</option>`);
    }
    selectEl.innerHTML = options.join("");
    if (ledgerActiveTruckId) selectEl.value = ledgerActiveTruckId;
  }

  const mapContainer = document.getElementById("ledger-map");
  if (!mapContainer) return;

  if (!ledgerMap) {
    ledgerMap = L.map("ledger-map", { zoomControl: true, scrollWheelZoom: false }).setView([18.75, 73.4], 9);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(ledgerMap);
  }

  await updateLedgerTelemetry(ledgerActiveTruckId, customPickup, customDrop);
  setTimeout(() => {
    if (ledgerMap) ledgerMap.invalidateSize();
  }, 200);
}

function onLedgerTrackSelectChange(truckId) {
  ledgerActiveTruckId = truckId;
  updateLedgerTelemetry(truckId);
}

async function updateLedgerTelemetry(truckId, customPickup, customDrop) {
  const targetId = truckId || ledgerActiveTruckId || "TRK-101";
  const tel = await fetchTelemetryData(targetId);
  if (!tel || !ledgerMap) return;

  const coords = tel.corridor_waypoints.map((w) => [w.lat, w.lng]);
  if (ledgerRouteLine) {
    ledgerRouteLine.setLatLngs(coords);
  } else {
    ledgerRouteLine = L.polyline(coords, {
      color: "#D97706",
      weight: 5,
      opacity: 0.88,
      dashArray: "8, 8",
      lineCap: "round",
    }).addTo(ledgerMap);
  }

  ledgerWaypointMarkers.forEach((m) => m.remove());
  ledgerWaypointMarkers = [];
  tel.corridor_waypoints.forEach((w) => {
    const dot = L.circleMarker([w.lat, w.lng], {
      radius: 4.5,
      color: "#0F172A",
      fillColor: "#F59E0B",
      fillOpacity: 0.9,
      weight: 1.5,
    }).bindTooltip(`${w.stop_name} (Milestone)`, { direction: "top" }).addTo(ledgerMap);
    ledgerWaypointMarkers.push(dot);
  });

  let pStop = customPickup;
  let dStop = customDrop;
  if (!pStop || !dStop) {
    const matched = appBookings.find((b) => b.truck_id === targetId && b.status === "CONFIRMED");
    if (matched) {
      pStop = matched.coordination_pass.pickup_stop;
      dStop = matched.coordination_pass.drop_stop;
    } else {
      pStop = tel.corridor_waypoints[0].stop_name;
      dStop = tel.corridor_waypoints[tel.corridor_waypoints.length - 1].stop_name;
    }
  }

  const pW = tel.corridor_waypoints.find((w) => w.stop_name.toLowerCase() === (pStop || "").toLowerCase()) || tel.corridor_waypoints[0];
  const dW = tel.corridor_waypoints.find((w) => w.stop_name.toLowerCase() === (dStop || "").toLowerCase()) || tel.corridor_waypoints[tel.corridor_waypoints.length - 1];

  if (ledgerPickupMarker) {
    ledgerPickupMarker.setLatLng([pW.lat, pW.lng]);
    ledgerPickupMarker.setIcon(createPickupMarkerIcon(pW.stop_name));
  } else {
    ledgerPickupMarker = L.marker([pW.lat, pW.lng], { icon: createPickupMarkerIcon(pW.stop_name) }).addTo(ledgerMap);
  }

  if (ledgerDropMarker) {
    ledgerDropMarker.setLatLng([dW.lat, dW.lng]);
    ledgerDropMarker.setIcon(createDropMarkerIcon(dW.stop_name));
  } else {
    ledgerDropMarker = L.marker([dW.lat, dW.lng], { icon: createDropMarkerIcon(dW.stop_name) }).addTo(ledgerMap);
  }

  if (ledgerTruckMarker) {
    ledgerTruckMarker.setLatLng([tel.current_lat, tel.current_lng]);
    ledgerTruckMarker.setIcon(createAnimatedTruckIcon(tel.truck_id, tel.status));
  } else {
    ledgerTruckMarker = L.marker([tel.current_lat, tel.current_lng], {
      icon: createAnimatedTruckIcon(tel.truck_id, tel.status),
    }).addTo(ledgerMap);
  }
  ledgerTruckMarker.bindPopup(`<b>${tel.truck_id}</b><br><span class="text-xs font-semibold">${tel.status}</span><br>Speed: ${tel.speed_kmh} km/h<br>Next: ${tel.next_stop}`);

  ledgerMap.fitBounds(ledgerRouteLine.getBounds(), { padding: [35, 35] });

  const idEl = document.getElementById("ledger-telemetry-truck-id");
  if (idEl) idEl.innerText = tel.truck_id;

  const badgeEl = document.getElementById("ledger-telemetry-status-badge");
  if (badgeEl) {
    const isTransit = tel.status === "In Transit";
    const isDelivered = tel.status === "Delivered";
    const sClass = isTransit
      ? "bg-amber-50 text-amber-800 border-amber-200"
      : (isDelivered ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-slate-100 text-slate-700 border-slate-200");
    const pClass = isTransit ? "bg-amber-500 animate-pulse" : (isDelivered ? "bg-emerald-600" : "bg-slate-500");
    badgeEl.className = `px-2.5 py-1 rounded-full text-xs font-bold border flex items-center space-x-1.5 ${sClass}`;
    badgeEl.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${pClass}"></span><span>${tel.status}</span>`;
  }

  const setTxt = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.innerText = txt;
  };
  setTxt("ledger-telemetry-speed", `${tel.speed_kmh} km/h`);
  setTxt("ledger-telemetry-eta", tel.eta);
  setTxt("ledger-telemetry-location", tel.current_location);
  setTxt("ledger-telemetry-next-stop", tel.next_stop);
  setTxt("ledger-telemetry-pct", `${tel.progress_pct}%`);
  setTxt("ledger-telemetry-distance", `${tel.distance_covered_km} / ${tel.total_distance_km} km`);

  const pbarEl = document.getElementById("ledger-telemetry-progressbar");
  if (pbarEl) pbarEl.style.width = `${tel.progress_pct}%`;
}

function toggleLedgerAutoRefresh() {
  const btn = document.getElementById("ledger-autorefresh-btn");
  const indicator = document.getElementById("ledger-autorefresh-indicator");
  const text = document.getElementById("ledger-autorefresh-text");

  if (ledgerAutoRefreshInterval) {
    clearInterval(ledgerAutoRefreshInterval);
    ledgerAutoRefreshInterval = null;
    if (indicator) indicator.className = "w-2 h-2 rounded-full bg-slate-400";
    if (text) text.innerText = "Auto-refresh Telemetry (every 5s): OFF";
    if (btn) {
      btn.classList.remove("bg-emerald-600", "text-white", "border-emerald-600");
      btn.classList.add("bg-slate-100", "text-slate-700", "border-slate-200");
    }
    showToast("Auto-refresh disabled.", "info");
  } else {
    advanceTruckProgress(ledgerActiveTruckId, 0.03);
    updateLedgerTelemetry();
    ledgerAutoRefreshInterval = setInterval(() => {
      advanceTruckProgress(ledgerActiveTruckId, 0.03);
      updateLedgerTelemetry();
    }, 5000);
    if (indicator) indicator.className = "w-2 h-2 rounded-full bg-white animate-ping";
    if (text) text.innerText = "Auto-refresh Telemetry (every 5s): ON";
    if (btn) {
      btn.classList.add("bg-emerald-600", "text-white", "border-emerald-600");
      btn.classList.remove("bg-slate-100", "text-slate-700", "border-slate-200");
    }
    showToast("Auto-refresh active (polling telemetry every 5s).", "success");
  }
}

async function refreshLedgerTelemetryManual() {
  const icon = document.getElementById("ledger-refresh-icon");
  if (icon) icon.classList.add("animate-spin");
  setTimeout(() => { if (icon) icon.classList.remove("animate-spin"); }, 700);

  advanceTruckProgress(ledgerActiveTruckId, 0.04);
  await updateLedgerTelemetry();
  showToast("Corridor vehicle position refreshed.", "success");
}

function advanceLedgerTick() {
  advanceTruckProgress(ledgerActiveTruckId, 0.10);
  updateLedgerTelemetry();
  showToast("Advanced truck transit simulation by +10%.", "info");
}

async function trackBookingOnLedgerMap(bookingId) {
  const booking = appBookings.find((b) => b.id === bookingId);
  if (!booking) return;

  const p = booking.coordination_pass;
  ledgerActiveTruckId = p.truck_id;
  const selectEl = document.getElementById("ledger-track-select");
  if (selectEl) selectEl.value = p.truck_id;

  await updateLedgerTelemetry(p.truck_id, p.pickup_stop, p.drop_stop);
  const mapCard = document.getElementById("ledger-map");
  if (mapCard) {
    mapCard.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  showToast(`Tracking ${p.truck_id} (${p.pickup_stop} -> ${p.drop_stop}) on corridor map.`, "info");
}

// Modal Map Engine
async function initOrUpdateModalMap(truckId, pickupStop, dropStop) {
  modalActiveTruckId = truckId;
  modalActivePickup = pickupStop;
  modalActiveDrop = dropStop;

  const modalMapContainer = document.getElementById("modal-map");
  if (!modalMapContainer) return;

  if (modalMap) {
    modalMap.remove();
    modalMap = null;
    modalRouteLine = null;
    modalTruckMarker = null;
    modalPickupMarker = null;
    modalDropMarker = null;
    modalWaypointMarkers = [];
  }

  modalMap = L.map("modal-map", { zoomControl: true, scrollWheelZoom: false }).setView([18.75, 73.4], 9);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(modalMap);

  await updateModalTelemetry(truckId, pickupStop, dropStop);
  setTimeout(() => {
    if (modalMap) {
      modalMap.invalidateSize();
      if (modalRouteLine) modalMap.fitBounds(modalRouteLine.getBounds(), { padding: [35, 35] });
    }
  }, 250);
}

async function updateModalTelemetry(truckId, pickupStop, dropStop) {
  const targetId = truckId || modalActiveTruckId;
  const pStop = pickupStop || modalActivePickup;
  const dStop = dropStop || modalActiveDrop;

  const tel = await fetchTelemetryData(targetId);
  if (!tel || !modalMap) return;

  const coords = tel.corridor_waypoints.map((w) => [w.lat, w.lng]);
  if (modalRouteLine) {
    modalRouteLine.setLatLngs(coords);
  } else {
    modalRouteLine = L.polyline(coords, {
      color: "#D97706",
      weight: 5,
      opacity: 0.88,
      dashArray: "8, 8",
      lineCap: "round",
    }).addTo(modalMap);
  }

  modalWaypointMarkers.forEach((m) => m.remove());
  modalWaypointMarkers = [];
  tel.corridor_waypoints.forEach((w) => {
    const dot = L.circleMarker([w.lat, w.lng], {
      radius: 4.5,
      color: "#0F172A",
      fillColor: "#F59E0B",
      fillOpacity: 0.9,
      weight: 1.5,
    }).bindTooltip(`${w.stop_name} (Milestone)`, { direction: "top" }).addTo(modalMap);
    modalWaypointMarkers.push(dot);
  });

  const pW = tel.corridor_waypoints.find((w) => w.stop_name.toLowerCase() === (pStop || "").toLowerCase()) || tel.corridor_waypoints[0];
  const dW = tel.corridor_waypoints.find((w) => w.stop_name.toLowerCase() === (dStop || "").toLowerCase()) || tel.corridor_waypoints[tel.corridor_waypoints.length - 1];

  if (modalPickupMarker) {
    modalPickupMarker.setLatLng([pW.lat, pW.lng]);
    modalPickupMarker.setIcon(createPickupMarkerIcon(pW.stop_name));
  } else {
    modalPickupMarker = L.marker([pW.lat, pW.lng], { icon: createPickupMarkerIcon(pW.stop_name) }).addTo(modalMap);
  }

  if (modalDropMarker) {
    modalDropMarker.setLatLng([dW.lat, dW.lng]);
    modalDropMarker.setIcon(createDropMarkerIcon(dW.stop_name));
  } else {
    modalDropMarker = L.marker([dW.lat, dW.lng], { icon: createDropMarkerIcon(dW.stop_name) }).addTo(modalMap);
  }

  if (modalTruckMarker) {
    modalTruckMarker.setLatLng([tel.current_lat, tel.current_lng]);
    modalTruckMarker.setIcon(createAnimatedTruckIcon(tel.truck_id, tel.status));
  } else {
    modalTruckMarker = L.marker([tel.current_lat, tel.current_lng], {
      icon: createAnimatedTruckIcon(tel.truck_id, tel.status),
    }).addTo(modalMap);
  }
  modalTruckMarker.bindPopup(`<b>${tel.truck_id}</b><br><span class="text-xs font-semibold">${tel.status}</span><br>Speed: ${tel.speed_kmh} km/h`);

  const badgeEl = document.getElementById("modal-tel-status-badge");
  if (badgeEl) {
    const isTransit = tel.status === "In Transit";
    const isDelivered = tel.status === "Delivered";
    const sClass = isTransit
      ? "bg-amber-50 text-amber-800 border-amber-200"
      : (isDelivered ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-slate-100 text-slate-700 border-slate-200");
    const pClass = isTransit ? "bg-amber-500 animate-pulse" : (isDelivered ? "bg-emerald-600" : "bg-slate-500");
    badgeEl.className = `px-2 py-0.5 rounded-full text-xs font-bold border flex items-center space-x-1 ${sClass}`;
    badgeEl.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${pClass}"></span><span>${tel.status}</span>`;
  }

  const setTxt = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.innerText = txt;
  };
  setTxt("modal-tel-speed", `${tel.speed_kmh} km/h`);
  setTxt("modal-tel-eta", tel.eta);
  setTxt("modal-tel-location", tel.current_location);
  setTxt("modal-tel-next-stop", tel.next_stop);
  setTxt("modal-tel-pct", `${tel.progress_pct}%`);
  setTxt("modal-tel-dist", `${tel.distance_covered_km} / ${tel.total_distance_km} km`);

  const pbarEl = document.getElementById("modal-tel-progressbar");
  if (pbarEl) pbarEl.style.width = `${tel.progress_pct}%`;
}

function toggleModalAutoRefresh(truckId, pickupStop, dropStop) {
  const btn = document.getElementById("modal-autorefresh-btn");
  const dot = document.getElementById("modal-autorefresh-dot");
  const label = document.getElementById("modal-autorefresh-label");

  if (modalAutoRefreshInterval) {
    clearInterval(modalAutoRefreshInterval);
    modalAutoRefreshInterval = null;
    if (dot) dot.className = "w-1.5 h-1.5 rounded-full bg-slate-400";
    if (label) label.innerText = "Auto-refresh (5s): OFF";
    if (btn) {
      btn.classList.remove("bg-emerald-600", "text-white", "border-emerald-600");
      btn.classList.add("bg-slate-100", "text-slate-700", "border-slate-200");
    }
    showToast("Modal auto-refresh stopped.", "info");
  } else {
    advanceTruckProgress(truckId, 0.03);
    updateModalTelemetry(truckId, pickupStop, dropStop);
    modalAutoRefreshInterval = setInterval(() => {
      advanceTruckProgress(truckId, 0.03);
      updateModalTelemetry(truckId, pickupStop, dropStop);
    }, 5000);
    if (dot) dot.className = "w-1.5 h-1.5 rounded-full bg-white animate-ping";
    if (label) label.innerText = "Auto-refresh (5s): ON";
    if (btn) {
      btn.classList.add("bg-emerald-600", "text-white", "border-emerald-600");
      btn.classList.remove("bg-slate-100", "text-slate-700", "border-slate-200");
    }
    showToast("Modal auto-refresh active (5s interval).", "success");
  }
}

async function refreshModalTelemetryManual(truckId, pickupStop, dropStop) {
  const icon = document.getElementById("modal-refresh-icon");
  if (icon) icon.classList.add("animate-spin");
  setTimeout(() => { if (icon) icon.classList.remove("animate-spin"); }, 700);

  advanceTruckProgress(truckId, 0.04);
  await updateModalTelemetry(truckId, pickupStop, dropStop);
  showToast("Live vehicle position refreshed.", "success");
}

