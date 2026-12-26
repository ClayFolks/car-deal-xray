// Made by Farbod Yekta.
import { analyze, maxPriceForBudget, normalize, LIMITS } from "./core.js";

const $ = (id) => document.getElementById(id);
const usd = (n) => (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString("en-US");
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props || {}); n.append(...kids); return n; };
const KEY = "car-deal-xray";
const store = {
  read() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } },
  write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } },
};

const FIELDS = {
  car: [["segment", "Type"], ["condition", "Condition"], ["price", "Asking price ($)", 100], ["newPrice", "Price when new ($)", 500], ["age", "Age (years)", 1], ["mileage", "Odometer (miles)", 1000]],
  fuel: [["powertrain", "Power"], ["annualMiles", "Miles per year", 500], ["mpg", "Combined MPG", 1], ["fuelPrice", "Gas ($ per gallon)", 0.05], ["kwhPer100", "kWh per 100 miles", 1], ["kwhPrice", "Electricity ($ per kWh)", 0.01], ["twinMpg", "Gas version MPG", 1], ["hybridPremium", "Extra paid vs gas version ($)", 100]],
  loan: [["downPayment", "Down payment ($)", 250], ["apr", "Loan APR (%)", 0.1], ["termMonths", "Loan length (months)", 6], ["taxPct", "Sales tax (%)", 0.05], ["fees", "Dealer and title fees ($)", 50]],
  bills: [["insuranceYear", "Insurance ($ per year)", 50], ["registrationYear", "Registration ($ per year)", 10]],
};
const COSTS = [["depreciation", "Depreciation"], ["energy", "Fuel or charging"], ["insurance", "Insurance"], ["maintenance", "Maintenance and repairs"], ["interest", "Loan interest"], ["taxAndFees", "Sales tax and fees"], ["registration", "Registration"]];
const VERDICT = { suspicious: "Too cheap: verify", good: "Good price", fair: "Fair price", high: "Negotiate down", walk: "Walk away" };

// ---------- ClayFolks Pro gate ----------
let pro = null;
function isPro() { return Boolean(pro && pro.isUnlocked()); }
function needPro(name) { return pro ? pro.requirePro(name) : false; }
function applyProGating() {
  const G = window.ClayFolksGate;
  if (!G) return;
  const locked = !isPro();
  const blocks = [
    [$("chart") && $("chart").closest("section"), "Depreciation & Loan Balance Chart", "See what the car is worth and what you owe, year by year, with Pro."],
    [$("flags") && $("flags").closest("section"), "Check Before You Sign", "Get the deal's warning flags: negative equity, long loans, high mileage and more, with Pro."],
    [document.querySelector("section.budget"), "Budget Back-Calculator", "Work backwards from an all-in monthly budget to the highest price you can afford, with Pro."],
    [$("hybridBlock"), "Fuel Savings Analysis", "Compare hybrid or EV fuel costs with a gas version and see the payback period, with Pro."],
  ];
  for (const [host, title, text] of blocks) {
    if (!host) continue;
    if (locked) G.overlay(host, title, text); else G.removeOverlay(host);
  }
  for (const id of ["save", "copy", "export", "importBtn"]) G.markTab($(id), locked);
  const garage = $("garage");
  if (locked && saved.length) { garage.hidden = false; G.overlay(garage, "Saved Deals Comparison", "Compare up to six saved deals side by side with Pro."); }
  else { G.removeOverlay(garage); garage.hidden = !saved.length; }
}

let data, examples, last, saved = Array.isArray(store.read().saved) ? store.read().saved : [];

function buildForm() {
  const choices = { segment: Object.entries(data.segments).map(([k, v]) => [k, v.label]), condition: Object.entries(data.conditions).map(([k, v]) => [k, v.label]), powertrain: [["gas", "Gas"], ["hybrid", "Hybrid"], ["ev", "Electric"]] };
  for (const [group, list] of Object.entries(FIELDS)) {
    const box = document.querySelector('[data-group="' + group + '"]');
    for (const [key, label, step] of list) {
      const control = choices[key]
        ? el("select", { name: key }, ...choices[key].map(([v, t]) => el("option", { value: v, textContent: t })))
        : el("input", { name: key, type: "number", inputMode: "decimal", min: LIMITS[key][0], max: LIMITS[key][1], step: "any" });
      if (step) control.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        const next = Number(control.value) + (e.key === "ArrowUp" ? step : -step);
        control.value = Math.min(LIMITS[key][1], Math.max(LIMITS[key][0], Math.round(next * 100) / 100));
        render();
      });
      box.append(el("label", {}, label, control));
    }
  }
}
const readForm = () => Object.fromEntries(new FormData($("form")));
function fill(input) {
  const full = normalize(input, data);
  for (const [k, v] of Object.entries(full)) if ($("form").elements[k]) $("form").elements[k].value = v;
  render();
}

function render() {
  const raw = readForm();
  const r = last = analyze(raw, data);
  const i = r.input;
  const form = $("form").elements;
  const show = (name, on) => { form[name].parentElement.hidden = !on; };
  show("mpg", i.powertrain !== "ev"); show("kwhPer100", i.powertrain === "ev"); show("kwhPrice", i.powertrain === "ev");
  show("twinMpg", i.powertrain !== "gas"); show("hybridPremium", i.powertrain !== "gas"); 

  $("carName").textContent = (i.age === 0 ? "New " : i.age + "-year-old ") + data.segments[i.segment].label.toLowerCase();
  $("carMeta").textContent = usd(i.price) + " asking, " + i.mileage.toLocaleString("en-US") + " miles, " + data.conditions[i.condition].label.toLowerCase() + " condition";
  $("verdict").textContent = VERDICT[r.verdict]; $("verdict").dataset.v = r.verdict;

  $("peekVerdict").textContent = VERDICT[r.verdict]; $("peekTotal").textContent = usd(r.total) + " over 5 years";
  const blank = [...$("form").querySelectorAll("label:not([hidden]) input")].filter((f) => f.value === "").length;
  if (blank) $("carMeta").textContent += ". " + (blank === 1 ? "A blank field uses" : blank + " blank fields use") + " a typical value.";

  renderOffer(r);
  $("total").textContent = usd(r.total);
  $("totalSub").textContent = usd(r.perMonth) + " a month all-in" + (r.perMile === null ? "" : ", or " + (r.perMile * 100).toFixed(0) + " cents a mile") + ". The loan payment alone is " + usd(r.loan.payment) + ".";
  const max = Math.max(...Object.values(r.costs), 1);
  $("costs").tBodies[0].replaceChildren(...COSTS.map(([k, label]) => {
    const bar = el("i"); bar.style.width = Math.max(0, (r.costs[k] / max) * 100) + "%";
    return el("tr", {}, el("th", { scope: "row", textContent: label }), el("td", { className: "meter" }, bar), el("td", { textContent: usd(r.costs[k]) }));
  }));
  renderChart(r);
  $("hybridBlock").hidden = !r.savings;
  if (r.savings) {
    const s = r.savings;
    $("hybridText").textContent = s.perYear <= 0
      ? "At these prices this car costs " + usd(-s.perYear) + " more a year to fuel than the gas version."
      : "You save " + usd(s.perYear) + " a year against a " + i.twinMpg + " MPG gas version. " + (i.hybridPremium > 0 ? "The extra " + usd(i.hybridPremium) + " pays for itself in " + s.breakEvenYears.toFixed(1) + " years, leaving you " + usd(Math.abs(s.fiveYear)) + (s.fiveYear >= 0 ? " ahead" : " behind") + " after five." : "That is " + usd(s.fiveYear) + " over five years.");
  }
  $("flags").replaceChildren(...r.flags.map((f) => el("li", { className: f.level }, el("div", {}, el("strong", { textContent: f.title }), f.detail))));
  renderBudget(raw);
  store.write({ input: i, saved, budget: $("budget").value });
  applyProGating();
}

function renderOffer(r) {
  const o = r.offer, price = r.input.price;
  const lo = Math.min(o.opening * 0.92, price * 0.97), hi = Math.max(o.walkAway * 1.06, price * 1.03);
  const x = (v) => ((v - lo) / (hi - lo)) * 100;
  const seg = (a, b, color) => { const s = el("span", { className: "seg" }); s.style.cssText = "left:" + x(a) + "%;width:" + (x(b) - x(a)) + "%;background:" + color; return s; };
  const p = x(price);
  const pin = el("span", { className: "pin" + (p < 18 ? " left" : p > 82 ? " right" : ""), textContent: "Asking " + usd(price) });
  pin.style.left = p + "%";
  $("offerBar").replaceChildren(seg(lo, o.opening, "#cfd4cf"), seg(o.opening, o.target, "#1d7044"), seg(o.target, o.ceiling, "#2b6ca3"), seg(o.ceiling, o.walkAway, "#ffc83d"), seg(o.walkAway, hi, "#b3261e"), pin);
  $("offers").replaceChildren(...[["Open at", o.opening, "#1d7044"], ["Aim for", o.target, "#2b6ca3"], ["Most to pay", o.ceiling, "#ffc83d"], ["Walk away at", o.walkAway, "#b3261e"]].map(([t, v, c]) => {
    const d = el("div", {}, el("dt", { textContent: t }), el("dd", { textContent: usd(v) })); d.style.setProperty("--c", c); return d;
  }));
}

function renderChart(r) {
  const W = $("chart").clientWidth < 480 ? 420 : 760, H = W === 420 ? 260 : 280, L = 52, R = 14, T = 26, B = 30;
  const top = Math.max(...r.values, ...r.loan.balances) * 1.08;
  const x = (m) => L + (m / 60) * (W - L - R), y = (v) => T + (1 - v / top) * (H - T - B);
  const path = (list) => list.map((v, m) => (m ? "L" : "M") + x(m).toFixed(1) + " " + y(v).toFixed(1)).join("");
  const step = [1000, 2000, 5000, 10000, 20000, 50000, 100000].find((s) => top / s <= 5) || 100000;
  let g = "";
  for (let v = 0; v <= top; v += step) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#dfe3df"/><text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">$' + v / 1000 + (v ? "k" : "") + "</text>";
  for (let yr = 0; yr <= 5; yr++) g += '<text x="' + x(yr * 12) + '" y="' + (H - 8) + '" text-anchor="' + (yr === 5 ? "end" : yr ? "middle" : "start") + '">' + (yr ? "Year " + yr : "Today") + "</text>";
  let under = "";
  for (let m = 0; m < 60; m++) if (r.loan.balances[m] > r.values[m]) under += "M" + x(m) + " " + y(r.loan.balances[m]) + "L" + x(m + 1) + " " + y(Math.max(r.loan.balances[m + 1], r.values[m + 1])) + "L" + x(m + 1) + " " + y(r.values[m + 1]) + "L" + x(m) + " " + y(r.values[m]) + "Z";
  $("chart").innerHTML = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Estimated value falls from ' + usd(r.values[0]) + " to " + usd(r.resale) + " over five years. Loan balance starts at " + usd(r.financed) + '.">' + g +
    '<path d="' + under + '" fill="#b3261e" opacity=".2"/><path d="' + path(r.values) + '" fill="none" stroke="#2b6ca3" stroke-width="3.5"/>' +
    (r.financed > 0 ? '<path d="' + path(r.loan.balances) + '" fill="none" stroke="#b3261e" stroke-width="3" stroke-dasharray="8 5"/>' : "") +
    '<text class="lab" x="' + (W - R) + '" y="14" text-anchor="end"><tspan fill="#2b6ca3">Car value</tspan>' + (r.financed > 0 ? '<tspan dx="14" fill="#b3261e">Loan balance</tspan>' : "") + "</text></svg>";
  $("chartNote").textContent = "Estimated resale after five years: " + usd(r.resale) + ". " + (r.financed <= 0 ? "Paid in cash, so nothing is owed." : r.underwaterMonths ? "You owe more than the car is worth for " + r.underwaterMonths + " of the first 60 months." : "The loan stays below the car's value the whole way.");
}

function renderBudget(raw) {
  const b = Number($("budget").value);
  if (!(b > 0)) { $("budgetOut").textContent = "Enter a monthly amount above zero."; return; }
  const max = maxPriceForBudget(raw, b, data);
  $("budgetOut").textContent = max === null
    ? "Running this car already costs more than " + usd(b) + " a month, even at the lowest price. Look for cheaper insurance or better MPG."
    : "You can pay up to " + usd(max) + " for this car and stay within " + usd(b) + " a month, counting fuel, insurance, repairs and lost value.";
}

function renderGarage() {
  $("garage").hidden = !saved.length;
  if (!saved.length) return;
  const rs = saved.map((s) => analyze(s, data));
  const rows = [["Asking price", (r) => r.input.price], ["Model value", (r) => r.fair, 1], ["Over or under", (r) => r.input.price - r.fair], ["Loan payment", (r) => r.loan.payment], ["5-year cost", (r) => r.total], ["All-in per month", (r) => r.perMonth]];
  const head = el("tr", {}, el("th", { textContent: "Deal" }), ...rs.map((r, n) => {
    const b = el("button", { type: "button", textContent: "Remove", ariaLabel: "Remove deal " + (n + 1) });
    b.onclick = () => { saved.splice(n, 1); renderGarage(); render(); };
    return el("th", { scope: "col" }, r.input.age + "-yr " + data.segments[r.input.segment].label, el("br"), b);
  }));
  const body = rows.map(([t, f, high]) => {
    const vals = rs.map(f), best = high ? null : Math.min(...vals);
    return el("tr", {}, el("th", { scope: "row", textContent: t }), ...vals.map((v) => el("td", { textContent: usd(v), className: rs.length > 1 && v === best ? "best" : "" })));
  });
  $("garageTable").replaceChildren(el("thead", {}, head), el("tbody", {}, ...body));
}

const note = (t) => { $("note").textContent = t; clearTimeout(note.t); note.t = setTimeout(() => { $("note").textContent = ""; }, 4000); };

async function start() {
  try {
    [data, examples] = await Promise.all(["data/segments.json", "data/examples.json"].map((u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); })));
  } catch {
    document.querySelector("main").replaceChildren(el("p", { textContent: "The app data did not load. Open this page from a web server (npm start) and reload." }));
    return;
  }
  if (window.ClayFolksPro && window.ClayFolksProConfig) {
    const cfg = window.ClayFolksProConfig;
    pro = window.ClayFolksPro.init({
      app: cfg.slug, buyBundleUrl: cfg.buyBundleUrl, buyAllUrl: cfg.buyAllUrl,
      mount: "header.top", freeLabel: "Free Mode",
      onChange: () => { if (last) render(); renderGarage(); applyProGating(); },
    });
  }
  buildForm();
  $("example").append(el("option", { value: "", textContent: "My own numbers" }), ...examples.examples.map((e) => el("option", { value: e.id, textContent: e.label })));
  $("example").onchange = (e) => { const hit = examples.examples.find((x) => x.id === e.target.value); if (hit) fill(hit.input); };
  $("form").addEventListener("input", () => { $("example").value = ""; render(); });
  $("form").addEventListener("submit", (e) => e.preventDefault());
  $("budget").addEventListener("input", render);
  $("save").onclick = () => { if (!isPro()) { needPro("Save to compare"); return; } if (saved.length >= 6) return note("You can compare six deals. Remove one first."); saved.push(last.input); renderGarage(); render(); note("Saved below."); };
  $("copy").onclick = async () => { if (!isPro()) { needPro("Copy summary"); return; }
    const r = last;
    const text = "Asking " + usd(r.input.price) + "; model value " + usd(r.fair) + " (" + VERDICT[r.verdict].toLowerCase() + ")\nOffer: open " + usd(r.offer.opening) + ", aim " + usd(r.offer.target) + ", most " + usd(r.offer.ceiling) + "\n5-year cost " + usd(r.total) + ", " + usd(r.perMonth) + "/month all-in\nLoan payment " + usd(r.loan.payment);
    try { await navigator.clipboard.writeText(text); note("Summary copied."); } catch { note("Your browser blocked copying."); }
  };
  $("export").onclick = () => { if (!isPro()) { needPro("Export JSON"); return; }
    const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify({ app: KEY, input: last.input, saved }, null, 2)], { type: "application/json" })), download: "car-deal.json" });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $("importBtn").onclick = () => { if (!isPro()) { needPro("Import JSON"); return; } $("import").click(); };
  $("import").onchange = async (e) => {
    try {
      const j = JSON.parse(await e.target.files[0].text());
      if (!j || typeof j.input !== "object" || !j.input) throw 0;
      saved = Array.isArray(j.saved) ? j.saved.slice(0, 6).map((s) => normalize(s, data)) : [];
      fill(j.input); renderGarage(); note("Deal imported.");
    } catch { note("That file is not a Car Deal X-Ray export."); }
    e.target.value = "";
  };
  const s = store.read();
  if (s.budget) $("budget").value = s.budget;
  if (s.input) fill(s.input); else { $("example").value = "hybrid-sedan"; fill(examples.examples[0].input); }
  renderGarage();
  let w = innerWidth; addEventListener("resize", () => { if (w !== innerWidth) { w = innerWidth; renderChart(last); } });
}
start();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
