// Made by Farbod Yekta.
// Car Deal X-Ray engine. Pure functions shared by the web app, REST API and mobile app.
// Values are model estimates built from data/segments.json, never live market prices.

export const LIMITS = {
  newPrice: [1000, 300000], price: [500, 300000], age: [0, 20], mileage: [0, 400000], annualMiles: [0, 60000],
  mpg: [5, 200], twinMpg: [5, 200], hybridPremium: [0, 30000], fuelPrice: [0, 15], kwhPer100: [10, 80], kwhPrice: [0, 2],
  downPayment: [0, 300000], apr: [0, 36], termMonths: [6, 96], taxPct: [0, 15], fees: [0, 15000],
  insuranceYear: [0, 15000], registrationYear: [0, 5000],
};
export const DEFAULTS = {
  segment: "midsize", condition: "good", powertrain: "gas", newPrice: 30000, price: 18000, age: 4, mileage: 48000,
  annualMiles: 12000, mpg: 30, twinMpg: 30, hybridPremium: 0, fuelPrice: 3.25, kwhPer100: 30, kwhPrice: 0.16,
  downPayment: 3000, apr: 7, termMonths: 60, taxPct: 5, fees: 600, insuranceYear: 1500, registrationYear: 120,
};
const HORIZON = 60;

export function normalize(raw, data) {
  const out = { ...DEFAULTS };
  for (const [key, [lo, hi]] of Object.entries(LIMITS)) {
    const given = raw && raw[key];
    const n = given === "" || given === null || given === undefined ? NaN : Number(given);
    if (Number.isFinite(n)) out[key] = Math.min(hi, Math.max(lo, n));
  }
  out.termMonths = Math.round(out.termMonths);
  if (raw && Object.hasOwn(data.segments, raw.segment)) out.segment = raw.segment;
  if (raw && Object.hasOwn(data.conditions, raw.condition)) out.condition = raw.condition;
  if (raw && ["gas", "hybrid", "ev"].includes(raw.powertrain)) out.powertrain = raw.powertrain;
  return out;
}

// Share of the original price kept at a given age. Past the end of the table the last yearly ratio repeats.
export function retentionAt(segment, age) {
  const r = segment.retention;
  const last = r.length - 1;
  if (age >= last) return Math.max(0.04, r[last] * Math.pow(r[last] / r[last - 1], age - last));
  const i = Math.floor(age);
  return r[i] + (r[i + 1] - r[i]) * (age - i);
}

// Each 10,000 miles above or below average moves the value about 3.5%, capped at 30% either way.
export function mileageFactor(age, miles, average) {
  const gap = (miles - age * average) / 10000;
  return Math.min(1.15, Math.max(0.7, 1 - gap * 0.035));
}

export function modelValue(input, data, yearsAhead = 0) {
  const age = input.age + yearsAhead;
  const miles = input.mileage + input.annualMiles * yearsAhead;
  return input.newPrice * retentionAt(data.segments[input.segment], age)
    * mileageFactor(age, miles, data.averageMilesPerYear) * data.conditions[input.condition].factor;
}

export function monthlyPayment(principal, apr, months) {
  if (principal <= 0) return 0;
  const r = apr / 1200;
  return r === 0 ? principal / months : (principal * r) / (1 - Math.pow(1 + r, -months));
}

function runLoan(principal, apr, months) {
  const payment = monthlyPayment(principal, apr, months);
  const balances = [principal];
  let balance = principal, interest = 0, paid = 0;
  for (let m = 1; m <= HORIZON; m++) {
    if (m <= months && balance > 0) {
      const i = (balance * apr) / 1200;
      const p = Math.min(balance, payment - i);
      balance = m === months ? 0 : balance - p;
      interest += i;
      paid += payment;
    }
    balances.push(balance);
  }
  return { payment, interest, paid, balances, totalInterest: Math.max(0, payment * months - principal) };
}

function energyPerYear(input) {
  return input.powertrain === "ev"
    ? (input.annualMiles / 100) * input.kwhPer100 * input.kwhPrice
    : (input.annualMiles / input.mpg) * input.fuelPrice;
}

export function analyze(raw, data) {
  const input = normalize(raw, data);
  const seg = data.segments[input.segment];
  const fair = modelValue(input, data);
  const offer = { opening: fair * 0.92, target: fair * 0.97, ceiling: fair * 1.04, walkAway: fair * 1.1 };
  const tax = (input.price * input.taxPct) / 100;
  const outTheDoor = input.price + tax + input.fees;
  const down = Math.min(input.downPayment, outTheDoor);
  const financed = outTheDoor - down;
  const loan = runLoan(financed, input.apr, input.termMonths);

  const values = [];
  for (let m = 0; m <= HORIZON; m++) values.push(modelValue(input, data, m / 12));
  const resale = values[HORIZON];

  let maintenance = 0;
  for (let y = 0; y < 5; y++) {
    const wear = 1 + Math.min(1.2, ((input.mileage + input.annualMiles * (y + 0.5)) / 100000) * 0.6);
    maintenance += (seg.maintenanceBase + seg.perMile * input.annualMiles) * wear;
  }
  const costs = {
    depreciation: input.price - resale,
    taxAndFees: tax + input.fees,
    interest: loan.interest,
    energy: energyPerYear(input) * 5,
    insurance: input.insuranceYear * 5,
    maintenance,
    registration: input.registrationYear * 5,
  };
  const total = Object.values(costs).reduce((a, b) => a + b, 0);
  const miles = input.annualMiles * 5;

  let underwaterMonths = 0;
  for (let m = 1; m <= HORIZON; m++) if (loan.balances[m] > values[m]) underwaterMonths++;

  const ratio = input.price / fair;
  const verdict = ratio <= 0.85 ? "suspicious" : ratio <= 0.97 ? "good" : ratio <= 1.04 ? "fair" : ratio <= 1.1 ? "high" : "walk";
  const result = {
    input, fair, offer, ratio, verdict, tax, outTheDoor, down, financed,
    loan: { payment: loan.payment, interest5yr: loan.interest, totalInterest: loan.totalInterest, balances: loan.balances },
    values, resale, costs, total, perMonth: total / 60, perMile: miles ? total / miles : null, underwaterMonths,
    savings: energySavings(input),
  };
  result.flags = flags(result, data);
  return result;
}

export function energySavings(input) {
  if (input.powertrain === "gas") return null;
  const gasTwin = (input.annualMiles / input.twinMpg) * input.fuelPrice;
  const perYear = gasTwin - energyPerYear(input);
  return { perYear, fiveYear: perYear * 5 - input.hybridPremium, breakEvenYears: perYear > 0 ? input.hybridPremium / perYear : null };
}

export function flags(r, data) {
  const i = r.input, out = [];
  const add = (level, title, detail) => out.push({ level, title, detail });
  const usd = (n) => "$" + Math.round(n).toLocaleString("en-US");
  if (r.verdict === "suspicious") add("stop", "Price is unusually low", "It sits " + Math.round((1 - r.ratio) * 100) + "% under the model value. Check for a branded title, flood damage, or a scam before sending any deposit.");
  if (r.verdict === "walk") add("stop", "Asking price is past the walk-away line", "You would pay " + usd(i.price - r.fair) + " above the model value.");
  if (r.verdict === "high") add("warn", "Priced above the fair range", "Aim for " + usd(r.offer.target) + " and hold at " + usd(r.offer.ceiling) + ".");
  if (r.underwaterMonths > 12) add("warn", "You owe more than it is worth for " + r.underwaterMonths + " months", "A bigger down payment or a shorter loan protects you if the car is totaled or you need to sell.");
  if (r.financed > 0 && i.termMonths > 60) add("warn", i.termMonths + "-month loan", "The payment looks smaller, but full-term interest comes to " + usd(r.loan.totalInterest) + ".");
  if (r.financed > 0 && i.apr >= 10) add("warn", i.apr + "% APR is expensive", "Get a credit union quote before accepting dealer financing.");
  if (i.fees > 1000) add("warn", usd(i.fees) + " in fees", "Ask for an itemized list and question every add-on that is not a government charge.");
  const typical = i.age * data.averageMilesPerYear;
  if (i.mileage > typical * 1.35 && i.mileage - typical > 15000) add("warn", "Mileage is well above average", "Budget for tires, brakes and suspension, and ask for service records.");
  if (i.age >= 2 && i.mileage < typical * 0.4) add("warn", "Mileage is unusually low", "Compare the odometer with inspection and service records.");
  if (!out.length) add("ok", "No red flags in these numbers", "Still get an independent inspection and a vehicle history report before you buy.");
  return out;
}

// Highest price whose all-in 5-year monthly cost stays inside a budget. Returns null when no price works.
export function maxPriceForBudget(raw, monthlyBudget, data) {
  const input = normalize(raw, data);
  const cost = (price) => analyze({ ...input, price }, data).perMonth;
  let lo = LIMITS.price[0], hi = LIMITS.price[1];
  if (!(cost(lo) <= monthlyBudget)) return null;
  if (cost(hi) <= monthlyBudget) return hi;
  for (let k = 0; k < 50; k++) {
    const mid = (lo + hi) / 2;
    if (cost(mid) <= monthlyBudget) lo = mid; else hi = mid;
  }
  return Math.floor(lo);
}
