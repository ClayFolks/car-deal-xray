// Made by Farbod Yekta.
import React, { useMemo, useState } from "react";
import { SafeAreaView, ScrollView, View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { StatusBar } from "expo-status-bar";
import { analyze } from "./src/core";
import data from "./data/segments.json";
import examples from "./data/examples.json";

const usd = (n) => (n < 0 ? "-$" : "$") + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const FIELDS = [
  ["price", "Asking price ($)"], ["newPrice", "Price when new ($)"], ["age", "Age (years)"], ["mileage", "Odometer (miles)"],
  ["annualMiles", "Miles per year"], ["mpg", "Combined MPG", "fuel"], ["fuelPrice", "Gas ($ per gallon)"], ["kwhPer100", "kWh per 100 miles", "ev"], ["kwhPrice", "Electricity ($ per kWh)", "ev"],
  ["twinMpg", "Gas version MPG", "alt"], ["hybridPremium", "Extra paid vs gas version ($)", "alt"],
  ["downPayment", "Down payment ($)"], ["apr", "Loan APR (%)"], ["termMonths", "Loan months"], ["taxPct", "Sales tax (%)"], ["fees", "Fees ($)"],
  ["insuranceYear", "Insurance per year ($)"], ["registrationYear", "Registration per year ($)"],
];
const VERDICT = { suspicious: ["Too cheap: verify", "#b3261e"], good: ["Good price", "#1d7044"], fair: ["Fair price", "#2b6ca3"], high: ["Negotiate down", "#9a5b00"], walk: ["Walk away", "#b3261e"] };
const COSTS = [["depreciation", "Depreciation"], ["energy", "Fuel or charging"], ["insurance", "Insurance"], ["maintenance", "Maintenance"], ["interest", "Loan interest"], ["taxAndFees", "Tax and fees"], ["registration", "Registration"]];

function Chips({ options, value, onChange }) {
  return (
    <View style={s.chips}>
      {options.map(([key, label]) => (
        <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: value === key }} onPress={() => onChange(key)} style={[s.chip, value === key && s.chipOn]}>
          <Text style={[s.chipText, value === key && s.chipTextOn]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
const Row = ({ label, value, strong }) => (
  <View style={s.row}><Text style={[s.body, strong && s.bold]}>{label}</Text><Text style={[s.body, s.bold]}>{value}</Text></View>
);

export default function App() {
  const [form, setForm] = useState(examples.examples[0].input);
  const [example, setExample] = useState(examples.examples[0].id);
  const r = useMemo(() => analyze(form, data), [form]);
  const set = (key, value) => { setForm((f) => ({ ...f, [key]: value })); setExample(null); };
  const power = r.input.powertrain;
  const visible = (kind) => !kind || (kind === "ev" ? power === "ev" : kind === "fuel" ? power !== "ev" : power !== "gas");
  const [verdict, color] = VERDICT[r.verdict];

  return (
    <SafeAreaView style={s.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={s.h1}>Car Deal X-Ray</Text>
        <Chips options={examples.examples.map((e) => [e.id, e.label])} value={example} onChange={(id) => { setExample(id); setForm(examples.examples.find((e) => e.id === id).input); }} />

        <View style={s.card}>
          <View style={[s.verdict, { backgroundColor: color }]}><Text style={s.verdictText}>{verdict}</Text></View>
          <Text style={s.big}>{usd(r.total)}</Text>
          <Text style={s.body}>True 5-year cost, or {usd(r.perMonth)} a month all-in</Text>
          <Text style={s.h2}>What to offer</Text>
          <Row label="Open at" value={usd(r.offer.opening)} />
          <Row label="Aim for" value={usd(r.offer.target)} />
          <Row label="Most to pay" value={usd(r.offer.ceiling)} />
          <Row label="Walk away at" value={usd(r.offer.walkAway)} />
          <Text style={s.h2}>Where the money goes</Text>
          {COSTS.map(([k, label]) => <Row key={k} label={label} value={usd(r.costs[k])} />)}
          <Row label="Loan payment per month" value={usd(r.loan.payment)} strong />
          <Text style={s.h2}>Check before you sign</Text>
          {r.flags.map((f) => <View key={f.title} style={s.flag}><Text style={[s.body, s.bold]}>{f.title}</Text><Text style={s.body}>{f.detail}</Text></View>)}
        </View>

        <Text style={s.h2}>Your numbers</Text>
        <Chips options={Object.entries(data.segments).map(([k, v]) => [k, v.label])} value={r.input.segment} onChange={(v) => set("segment", v)} />
        <Chips options={Object.entries(data.conditions).map(([k, v]) => [k, v.label])} value={r.input.condition} onChange={(v) => set("condition", v)} />
        <Chips options={[["gas", "Gas"], ["hybrid", "Hybrid"], ["ev", "Electric"]]} value={power} onChange={(v) => set("powertrain", v)} />
        {FIELDS.filter((f) => visible(f[2])).map(([key, label]) => (
          <View key={key} style={s.field}>
            <Text style={[s.body, s.fieldLabel]}>{label}</Text>
            <TextInput accessibilityLabel={label} style={s.input} keyboardType="decimal-pad" value={String(form[key] ?? r.input[key])} onChangeText={(v) => set(key, v)} />
          </View>
        ))}
        <Text style={s.small}>Values come from an editable model, not live listings.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#e9ebe6" },
  content: { padding: 16, paddingTop: 28, paddingBottom: 48 },
  h1: { fontSize: 30, fontWeight: "800", color: "#17324d", marginBottom: 12 },
  h2: { fontSize: 19, fontWeight: "800", color: "#14202b", marginTop: 20, marginBottom: 8 },
  big: { fontSize: 46, fontWeight: "800", color: "#14202b" },
  body: { fontSize: 16, lineHeight: 22, color: "#14202b", flexShrink: 1 },
  small: { fontSize: 14, color: "#4c5861", marginTop: 16 },
  bold: { fontWeight: "700" },
  card: { backgroundColor: "#fff", borderWidth: 3, borderColor: "#14202b", padding: 16, marginTop: 4 },
  verdict: { margin: -16, marginBottom: 14, padding: 14 },
  verdictText: { color: "#fff", fontSize: 22, fontWeight: "800" },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderBottomWidth: 1, borderColor: "#cfd4cf" },
  flag: { marginBottom: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderWidth: 1, borderColor: "#8b959c", backgroundColor: "#fff", borderRadius: 3 },
  chipOn: { backgroundColor: "#17324d", borderColor: "#17324d" },
  chipText: { fontSize: 15, color: "#14202b" },
  chipTextOn: { color: "#fff", fontWeight: "700" },
  field: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 8 },
  fieldLabel: { flex: 1 },
  input: { width: 120, minHeight: 44, borderWidth: 1, borderColor: "#8b959c", backgroundColor: "#fff", borderRadius: 3, paddingHorizontal: 10, fontSize: 16, color: "#14202b" },
});
