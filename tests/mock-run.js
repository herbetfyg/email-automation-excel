const path = require('path');
const fs = require('fs');
const { parseEmailContent } = require('../src/parser');
const { appendSalesToExcel } = require('../src/excel');

const TEST_EXCEL_PATH = path.join(__dirname, '../test_sales_data.xlsx');

// Define mock email scenarios
const mockEmails = [
  {
    id: 'MSG-001',
    subject: 'Daily Report - Downtown Shop',
    date: '2026-05-24T18:30:00.000Z',
    body: `
      Hello Team,
      
      Here is the daily overview:
      Sales: $1,450.50
      Customers: 52
      Date: 2026-05-24
      
      Thanks!
    `
  },
  {
    id: 'MSG-002',
    subject: 'Shop Updates',
    date: '2026-05-24T20:00:00.000Z',
    body: `
      Shop: Uptown Boutique
      Sales: $890.00
      Customers: 30
      Date: 2026-05-24

      Shop: Suburban Outlet
      Sales: $3,210.75
      Customers: 124
      Date: 2026-05-24
    `
  },
  {
    id: 'MSG-003',
    subject: 'Consolidated Sales Report',
    date: '2026-05-25T07:15:00.000Z',
    body: `
      Below is the daily shop consolidation table.
      
      Shop, Sales, Customers, Date
      Downtown Shop, 1200.00, 48, 2026-05-25
      Uptown Boutique, 950.00, 35, 2026-05-25
      Suburban Outlet, 2800.50, 110, 2026-05-25
      
      Generated automatically by ERP system.
    `
  }
];

async function runMockTests() {
  console.log('--- STARTING MOCK EMAIL AUTOMATION TEST ---');
  
  // 1. Clean up existing test file if present
  if (fs.existsSync(TEST_EXCEL_PATH)) {
    console.log(`Cleaning old test file: ${TEST_EXCEL_PATH}`);
    fs.unlinkSync(TEST_EXCEL_PATH);
  }

  // 2. Parse mock emails
  let allParsedRecords = [];
  
  for (const email of mockEmails) {
    console.log(`\nParsing Email ID: ${email.id} (Subject: "${email.subject}")`);
    const parsed = parseEmailContent({
      subject: email.subject,
      body: email.body,
      date: email.date,
      emailId: email.id
    });
    
    console.log(`Parsed ${parsed.length} record(s):`);
    console.log(JSON.stringify(parsed, null, 2));
    
    allParsedRecords = allParsedRecords.concat(parsed);
  }

  // 3. Save to Excel
  console.log(`\nWriting ${allParsedRecords.length} records to Excel sheet: ${TEST_EXCEL_PATH}`);
  try {
    await appendSalesToExcel(TEST_EXCEL_PATH, allParsedRecords);
    console.log('Successfully wrote to Excel file!');
  } catch (error) {
    console.error('Failed to write to Excel:', error);
    process.exit(1);
  }

  // 4. Verify spreadsheet exists
  if (fs.existsSync(TEST_EXCEL_PATH)) {
    const stats = fs.statSync(TEST_EXCEL_PATH);
    console.log(`\nSuccess: File created at ${TEST_EXCEL_PATH}`);
    console.log(`File size: ${stats.size} bytes`);
  } else {
    console.error('Error: Excel file was not found after execution.');
    process.exit(1);
  }

  console.log('\n--- MOCK TEST COMPLETE ---');
}

runMockTests();
