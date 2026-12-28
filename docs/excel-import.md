# Importing showroom customers and bikes

Use the [blank workbook](import-template.xlsx) on a trusted staff computer.
This is a one-time command-line utility. Keep the workbook and rejection reports
private. The importer sends matching values and accepted records to Supabase
Postgres. It never uploads the workbook or sends WhatsApp messages.

## Prepare one worksheet

Keep row 1 for column names. Put one bike on each row and repeat the same phone
for each bike owned by that customer. Customer-only rows are supported.

| Column | How to fill it in |
|---|---|
| phone | Required. Indian mobile number, preferably formatted as Text. Local, 0, 91, +91 and 0091 prefixes are supported. |
| name, area, city, address | Optional text. Leave unknown fields empty. |
| model | Required when any bike information is provided. Saved as model_name_text. |
| registration_no, chassis_no | Include at least one for a bike. Use Text to preserve leading zeros. Letters become uppercase and spaces and hyphens are removed. |
| purchase_date | Optional Excel date or DD-MM-YYYY. DD/MM/YYYY and ISO dates also work. |

Use values instead of formulas. Check hidden rows because they are read too.
Extra worksheets, unknown or duplicate column names, missing phone header and
more than 100,000 data rows stop the preview. Split large files into batches.
The importer does not accept consent, pricing or service history columns.

## Preview and review

Run from the repository root after installing the locked dependencies with
`npm ci`. Provide `IMPORT_DATABASE_URL` through the operator's private environment.
Use the intended Supabase Postgres connection URI with credentials encoded,
preferably a dedicated account with access only to required customer and vehicle
operations. The database account needs visibility of existing matches.
Hosted connections require verified TLS. Do not paste passwords into chat,
commands, workbooks or committed files. The CLI does not load .env files.

```powershell
npm.cmd run import:excel -- --dry-run "C:\Imports\customers.xlsx"
```

The preview uses a read-only transaction. It checks both workbook rows and
existing database records. It reports new and updated customers and bikes,
unchanged rows and rejected rows. Counts refer to different things, so one
row can add both a customer and a bike.

1. Match customers by normalized phone. Fill missing fields only. Preserve
   existing opt-in and opt-out details. New customers start opted out of marketing
   with opted_in false and source excel_import.
2. Match bikes by registration or chassis. Include a consistent identifier on
   repeat imports. Two rows with no shared identifier cannot be linked reliably.
   Model alone never identifies a bike. A different bike can share a customer.
3. Within the sheet, the first accepted value wins. Conflicts, inactive records,
   ambiguous matches and different owners reject the entire later row.
4. Check `import-reports/review-*/rejected_rows.csv`. It includes the original
   Excel row number, reasons and input fields. Spreadsheet-sensitive text may
   have a protective apostrophe. Correct the source workbook and preview again.

Show the summary to the owner before applying. Confirm the target project,
accepted counts and any rows being skipped. Keep the review code from that run.
It identifies the preview and does not replace the owner's decision.

## Apply only after approval

```powershell
npm.cmd run import:excel -- --apply "C:\Imports\customers.xlsx" REVIEW_CODE
```

Replace REVIEW_CODE with the exact code from the approved preview. The tool
rechecks the parsed rows, target and plan. If these change, preview again.
Only accepted changes go into one serializable transaction. Customers are
written first, then vehicles use their customer IDs. A failed write rolls
back the transaction. If the connection drops, preview again to check the
actual outcome. A repeat preview should show zero new or updated records.

After review, store or remove the reports according to showroom privacy
practices. They contain personal information and are excluded from Git.
