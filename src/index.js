require('dotenv').config();
const path = require('path');
const {
  createImapClient,
  testConnection,
  fetchUnreadEmails,
  markEmailsAsRead
} = require('./imap');
const { parseEmailContent } = require('./parser');
const { appendSalesToExcel } = require('./excel');

async function main() {
  // Resolve excel file path relative to current workspace or system path
  const rawExcelPath = process.env.EXCEL_FILE_PATH || './sales_data.xlsx';
  
  const config = {
    host: process.env.IMAP_HOST,
    port: process.env.IMAP_PORT,
    secure: process.env.IMAP_SECURE,
    user: process.env.IMAP_USER,
    password: process.env.IMAP_PASSWORD,
    folder: process.env.IMAP_FOLDER || 'INBOX',
    excelPath: path.isAbsolute(rawExcelPath) ? rawExcelPath : path.resolve(process.cwd(), rawExcelPath),
    subjectFilter: process.env.EMAIL_SUBJECT_FILTER,
    senderFilter: process.env.EMAIL_SENDER_FILTER,
    maxDaysBack: process.env.EMAIL_MAX_DAYS_BACK || '7'
  };

  // 1. Connection Test Mode
  if (process.argv.includes('--test-connection')) {
    console.log('Running in IMAP Connection Test mode...');
    
    if (!config.host || !config.user || !config.password) {
      console.error('ERROR: Missing required credentials (IMAP_HOST, IMAP_USER, IMAP_PASSWORD) in .env file.');
      process.exit(1);
    }

    const ok = await testConnection(config);
    process.exit(ok ? 0 : 1);
  }

  console.log('==================================================');
  console.log('       EMAIL TO EXCEL AUTOMATION RUNNING          ');
  console.log('==================================================');
  console.log(`Timestamp:            ${new Date().toLocaleString()}`);
  console.log(`Target Spreadsheet:   ${config.excelPath}`);
  console.log(`Subject Filter:       "${config.subjectFilter || '(none)'}"`);
  console.log(`Sender Filter:        "${config.senderFilter || '(none)'}"`);
  console.log(`Max Days Back:        ${config.maxDaysBack} day(s)`);
  console.log(`Mailbox Folder:       "${config.folder}"`);
  console.log('--------------------------------------------------');

  // 2. Validate Credentials
  if (!config.host || !config.user || !config.password) {
    console.error('ERROR: Required IMAP configuration missing in .env file.');
    console.error('Please configure the following variables in your .env file:');
    console.error('  - IMAP_HOST');
    console.error('  - IMAP_USER');
    console.error('  - IMAP_PASSWORD');
    process.exit(1);
  }

  const client = createImapClient(config);

  try {
    console.log('Connecting to email server...');
    await client.connect();
    console.log('Connection established.');

    // 3. Fetch unread emails
    const emails = await fetchUnreadEmails(config, client);
    if (emails.length === 0) {
      console.log('No new matching unread emails found. Exiting.');
      await client.logout();
      console.log('==================================================');
      return;
    }

    const allRecords = [];
    const processedUids = [];

    // 4. Parse content
    for (const email of emails) {
      const records = parseEmailContent({
        subject: email.subject,
        body: email.body,
        date: email.date,
        emailId: email.messageId
      });

      if (records.length > 0) {
        console.log(`Parsed ${records.length} sales records from email (UID: ${email.uid}).`);
        allRecords.push(...records);
        processedUids.push(email.uid);
      } else {
        console.warn(`WARNING: Could not parse any valid sales data from email (UID: ${email.uid}).`);
        // We still mark it as read so the automation doesn't get stuck processing the same invalid email.
        processedUids.push(email.uid);
      }
    }

    // 5. Append records to Excel spreadsheet
    if (allRecords.length > 0) {
      console.log(`Appending ${allRecords.length} records to the spreadsheet...`);
      await appendSalesToExcel(config.excelPath, allRecords);
      console.log('Spreadsheet updated successfully.');
    }

    // 6. Mark processed emails as read
    if (processedUids.length > 0) {
      await markEmailsAsRead(config, client, processedUids);
    }

    console.log('Closing email connection...');
    await client.logout();
    console.log('Automation complete. Goodbye.');
    console.log('==================================================');
  } catch (error) {
    console.error('CRITICAL: Automation failed due to an error:', error.message);
    try {
      await client.logout();
    } catch (_) {}
    process.exit(1);
  }
}

main();
