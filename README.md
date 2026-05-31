# Email to Excel Automation Tool

A lightweight, reliable Node.js automation script that connects to an email inbox via IMAP, retrieves unseen sales and customer count reports, extracts the relevant fields, and appends them to a formatted Excel spreadsheet.

---

## How It Works

1. **Connection**: Connects securely to your mail server (IMAP) using TLS.
2. **Search**: Searches for unread messages (optionally filtering by subject like "Sales Report").
3. **Parse**: Uses a modular parsing engine to read the email content (extracting Shop Name, Sales, Customers, and Report Date).
4. **Log**: Appends the parsed data as rows into a local Excel file (`.xlsx`). It also calculates the average spend per customer (Average Ticket), adds clean borders, formats numbers properly, and auto-resizes columns.
5. **Acknowledge**: Marks the processed emails as **read** so they are not processed again.

---

## Getting Started

### 1. Prerequisites
Ensure you have [Node.js](https://nodejs.org/) installed (v16 or higher recommended). 

To check if Node.js is installed, run:
```bash
node -v
```

### 2. Installation
Install the project dependencies (done in the workspace directory):
```bash
npm install
```

### 3. Configuration
1. Open the `.env` file in the project folder.
2. Fill in your IMAP connection details:
   - `IMAP_HOST`: The IMAP server host address (e.g. `imap.mail.yahoo.com` or `imap.domain.com`).
   - `IMAP_PORT`: Usually `993` for SSL/TLS.
   - `IMAP_SECURE`: Set to `true` (standard for port 993).
   - `IMAP_USER`: Your email address.
   - `IMAP_PASSWORD`: Your password.
     > [!IMPORTANT]
     > **App Passwords**: If your email provider has 2-Factor Authentication enabled, you must generate and use an **App Password** instead of your primary password.
   - `EXCEL_FILE_PATH`: The relative or absolute path where you want the Excel sheet to live (e.g. `./sales_data.xlsx`).
   - `EMAIL_SUBJECT_FILTER`: Text that must be present in the email subject (e.g. `Sales Report`). If left blank, it will scan all unread emails.
   - `EMAIL_SENDER_FILTER`: Semicolon-separated list of allowed sender email addresses (e.g. `shop1@domain.com;shop2@domain.com`). If left blank, it will process unread emails from any sender address.
   - `EMAIL_MAX_DAYS_BACK`: Max number of days back to look for emails (default is 7). If an email is older than this, it will be skipped.

---

## How to Run & Test

### Run Mock Verification
Verify the parser and Excel engine locally without contacting any email servers:
```bash
npm run test-mock
```
This parses sample inputs and creates `test_sales_data.xlsx` in the project directory.

### Test Email Connection
Verify that your `.env` IMAP credentials are correct:
```bash
npm run test-connection
```

### Run Live Import
Run the main script to retrieve emails, extract data, and save them to Excel:
```bash
npm start
```

---

## Scheduling the Automation (Daily Runs)

To run this automation in the background without manual intervention daily, you can schedule it on your Mac using `cron` or macOS Launchd.

### Scheduling with Cron (Easiest)

1. Open your terminal.
2. Open your crontab editor:
   ```bash
   crontab -e
   ```
3. Add a line to run the script. For example, to run the script **every day at 6:00 PM (18:00)**:
   ```cron
   0 18 * * * cd "/Users/herbet/Projects/email automation excel" && /usr/bin/env node src/index.js >> cron_log.txt 2>&1
   ```

   *Note: Modify the directory path if you move the project. The script will output execution logs to `cron_log.txt` inside the project folder so you can monitor it.*

4. Save and exit the crontab editor.
