# Ledger — Budget Tracker

**[Try Ledger live ↗](https://budget.carlosrcardoza.uk/)** · [View portfolio](https://carlosrcardoza.uk/)

Switch between **Español** and **English** without leaving the current month or resetting your form.

Selecciona **Probar datos de ejemplo** y revisa los ingresos, gastos y saldo del mes.

Track income and expenses by month with Angular and a Spring Boot API. Use the month picker to browse entries. Choose a suggested category or enter your own.

Select **Try sample data**. Edit **Weekly groceries**, change the amount from `145.60` to `100.00` and select **Save changes**. The balance should rise to **$2,652.00**.

The live demo gives you a separate 30-minute session. Use fictional data only. The local version below saves entries to an H2 database on disk.

## Local application features

- Add, edit, delete, search, and filter income and expenses.
- Monthly income, expenses, balance, and expense categories.
- Precise decimal accounting in the backend, with positive USD amounts and two decimal places.
- File-backed H2 storage that survives application restarts.
- An explicit sample-data action for an empty ledger; existing entries are preserved.
- Responsive interface, labeled forms, validation feedback, and loading/error states.

## Stack

| Component | Version |
| --- | --- |
| Java | 21 |
| Spring Boot | 4.2.0 |
| Angular | 21.2.27 (LTS line) |
| Angular CLI/build | 21.2.33 |
| PrimeNG / Aura theme | 21.1.10 / @primeuix/themes 2.0.3 |
| TypeScript | 5.9.3 |
| Node.js | 20.19+, 22.12+, or 24+ as supported by Angular 21 |
| Maven | 3.6.3+ |
| Database | H2, managed by Spring Boot |

The frontend dependencies are locked in `frontend/package-lock.json`. Maven dependency versions are managed by the Spring Boot parent.

## Run as one application

Build the frontend first:

```powershell
Set-Location frontend
npm ci
npm run build
Set-Location ../backend
mvn clean verify
java -jar target/budget-tracker-1.0.0.jar
```

Open **http://127.0.0.1:8081**. The Maven build includes the built Angular files in the application JAR.

## Development

In one terminal:

```powershell
Set-Location backend
mvn spring-boot:run
```

In another terminal:

```powershell
Set-Location frontend
npm ci
npm start
```

Open **http://127.0.0.1:4200**. The development server forwards `/api/**` to the backend on port 8081.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/transactions?month=2026-12` | List a month, sorted by date and ID descending |
| POST | `/api/transactions` | Create an income or expense |
| PUT | `/api/transactions/{id}` | Replace an entry |
| DELETE | `/api/transactions/{id}` | Delete an entry |
| GET | `/api/summary?month=2026-12` | Monthly totals and expense categories |
| POST | `/api/demo` | Load five fictional entries into an empty ledger |

Example transaction:

```json
{
  "type": "EXPENSE",
  "description": "Weekly groceries",
  "category": "Food",
  "amount": "45.90",
  "date": "2026-12-14"
}
```

The demo endpoint requires JSON `{"confirm":true}`. Amounts must be between 0.01 and 9999999.99 with at most two decimal places; dates are restricted to years 1900–2100. Monetary totals are calculated using `BigDecimal`. Validation errors use problem-detail JSON.

## Verify

```powershell
Set-Location frontend
npm ci
npm run build
Set-Location ../backend
mvn clean verify
```

Integration tests start the real HTTP server against an isolated in-memory database. They cover CRUD, exact monetary totals, month isolation, invalid input, missing entries, and simultaneous sample-data requests.

## Data and scope

This is a **single-user local portfolio application**. It binds to `127.0.0.1`, has no authentication or bank connections, and should be used locally. The H2 files are created under `backend/data/` when launched from the backend folder; this directory is ignored by Git. Back up that folder while the application is stopped if you want to preserve your local entries.

All values are USD. Category names are case-sensitive. Month summaries use transaction dates; the sample-data month is determined in UTC. The application serializes database writes through a lock row, including the sample-data action. It has not been designed for distributed, multi-user financial workloads.
