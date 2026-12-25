# Car Deal X-Ray

A used-car deal checker. Enter the asking price, mileage, fuel economy and loan terms to see what the car should cost, what to offer, and what it will really cost to own for five years.

**Live app:** https://clayfolks.github.io/car-deal-xray/

## What it does

- Gives a fair-offer range: where to open, what to aim for, the most to pay, and when to walk away
- Adds up depreciation, fuel or charging, insurance, repairs, interest, tax and fees over 60 months
- Charts the car's value against the loan balance and counts the months you would owe more than it is worth
- Works out when a hybrid or electric car pays back its extra cost against a gas version
- Finds the highest price that fits an all-in monthly budget
- Flags suspicious prices, long loans, high APR, large fees and odd mileage
- Compares up to six saved deals, with JSON export and import
- Installs as an app and works offline; your numbers stay in your browser

## How values are estimated

`data/segments.json` holds a depreciation curve and maintenance assumptions for each vehicle type. The model multiplies the original price by the share kept at that age, then adjusts for mileage and condition. **These are planning assumptions, not live market prices.** Edit the file to match your area and compare with local listings before you negotiate.

## Run it

```bash
npm start        # web app and API on http://localhost:3000
npm test
npm run sync     # after editing data/ or web/core.js
```

No packages to install for the web app or API (Node 20 or newer).

### REST API

| Method | Path | Body |
| --- | --- | --- |
| GET | `/api/health` | |
| GET | `/api/segments` | |
| GET | `/api/examples` | |
| POST | `/api/analyze` | `{ "segment": "hybrid", "price": 23900, "age": 3, "mileage": 41000, "mpg": 48 }` |
| POST | `/api/budget` | `{ "monthlyBudget": 650, "input": { "segment": "hybrid" } }` |

```bash
curl -X POST localhost:3000/api/analyze -H 'Content-Type: application/json' \
  -d '{"segment":"hybrid","price":23900,"newPrice":32000,"age":3,"mileage":41000,"mpg":48}'
```

### Mobile app (Expo)

```bash
cd mobile
npm install
npm start
```

## Layout

```
web/      installable web app, no build step
data/     vehicle assumptions and example listings
api/      REST API
mobile/   React Native app
tests/    engine tests
```

## License

MIT. Copyright (c) 2026 ClayFolks.
