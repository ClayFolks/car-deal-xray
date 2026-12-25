// Made by Farbod Yekta.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyze, maxPriceForBudget, monthlyPayment, retentionAt, energySavings, normalize } from "../web/core.js";

const read = (f) => JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url)));
const data = read("segments.json");
const examples = read("examples.json").examples;
const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, a + " is not near " + b);

test("monthly payment matches a known loan", () => {
  near(monthlyPayment(20000, 6, 60), 386.66);
  assert.equal(monthlyPayment(6000, 0, 60), 100);
  assert.equal(monthlyPayment(0, 5, 60), 0);
});

test("total cost equals cash out minus equity, for every example", () => {
  for (const e of examples) {
    const r = analyze(e.input, data);
    const paid = r.loan.payment * Math.min(60, r.input.termMonths);
    const running = r.costs.energy + r.costs.insurance + r.costs.maintenance + r.costs.registration;
    near(r.down + paid + running - (r.resale - r.loan.balances[60]), r.total, 0.5);
  }
});

test("loan balance ends at zero, or stays open past five years", () => {
  assert.equal(analyze({ termMonths: 60 }, data).loan.balances[60], 0);
  assert.ok(analyze({ termMonths: 84 }, data).loan.balances[60] > 0);
});

test("retention falls every year, including beyond the table", () => {
  for (const seg of Object.values(data.segments)) for (let a = 0.5; a < 18; a += 0.5) assert.ok(retentionAt(seg, a) <= retentionAt(seg, a - 0.5));
});

test("verdict follows the asking price", () => {
  const fair = analyze({}, data).fair;
  const v = (m) => analyze({ price: fair * m }, data).verdict;
  assert.deepEqual([0.7, 0.93, 1, 1.07, 1.3].map(v), ["suspicious", "good", "fair", "high", "walk"]);
});

test("budget solver returns a price that fits, and null when nothing fits", () => {
  const max = maxPriceForBudget({}, 700, data);
  assert.ok(analyze({ price: max }, data).perMonth <= 700);
  assert.ok(analyze({ price: max + 50 }, data).perMonth > 700);
  assert.equal(maxPriceForBudget({}, 20, data), null);
});

test("hybrid break-even", () => {
  const s = energySavings(normalize({ powertrain: "hybrid", mpg: 50, twinMpg: 25, annualMiles: 10000, fuelPrice: 3, hybridPremium: 1200 }, data));
  near(s.perYear, 600); near(s.breakEvenYears, 2); near(s.fiveYear, 1800);
});

test("bad input falls back to safe values", () => {
  const i = normalize({ price: "abc", age: -4, segment: "constructor", apr: 900, fees: "" }, data);
  assert.equal(i.price, 18000); assert.equal(i.age, 0); assert.equal(i.segment, "midsize"); assert.equal(i.apr, 36); assert.equal(i.fees, 600);
});
