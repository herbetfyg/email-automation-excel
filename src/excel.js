const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

/**
 * Appends sales data rows to an Excel spreadsheet.
 * Creates the file and sheet if they don't exist.
 * 
 * @param {string} filePath - Absolute or relative path to the Excel file.
 * @param {Array<Object>} dataRows - Array of objects containing sales info.
 * @param {string} dataRows[].shopName - Name of the shop.
 * @param {number|string} dataRows[].sales - Sales amount.
 * @param {number|string} dataRows[].customers - Customer count.
 * @param {string} [dataRows[].reportDate] - Date of the report.
 * @param {string} [dataRows[].emailId] - Unique ID of the email source.
 */
async function appendSalesToExcel(filePath, dataRows) {
  if (!dataRows || dataRows.length === 0) {
    return;
  }

  // Ensure target directory exists
  const targetDir = path.dirname(filePath);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const workbook = new ExcelJS.Workbook();
  let worksheet;
  const sheetName = 'Sales Log';

  // Read existing workbook or initialize a new one
  if (fs.existsSync(filePath)) {
    try {
      await workbook.xlsx.readFile(filePath);
      worksheet = workbook.getWorksheet(sheetName);
      if (!worksheet) {
        worksheet = workbook.addWorksheet(sheetName);
      }
    } catch (error) {
      console.warn(`Could not read existing Excel file: ${error.message}. Creating new one.`);
      worksheet = workbook.addWorksheet(sheetName);
    }
  } else {
    worksheet = workbook.addWorksheet(sheetName);
  }

  // Check if headers need initialization
  const isNewSheet = worksheet.actualRowCount === 0;

  // Define structured columns with styling and numeric formats
  const columnsDefinition = [
    { header: 'Shop Name', key: 'shopName', width: 20 },
    { header: 'Sales Amount', key: 'sales', width: 16, style: { numFmt: '"$"#,##0.00' } },
    { header: 'Customer Count', key: 'customers', width: 16, style: { numFmt: '#,##0' } },
    { header: 'Average Ticket', key: 'avgTicket', width: 16, style: { numFmt: '"$"#,##0.00' } },
    { header: 'Report Date', key: 'reportDate', width: 15 },
    { header: 'Processed At', key: 'processedAt', width: 20 },
    { header: 'Email ID', key: 'emailId', width: 35 }
  ];

  if (isNewSheet) {
    worksheet.columns = columnsDefinition;

    // Apply premium styling to the header row
    const headerRow = worksheet.getRow(1);
    headerRow.font = { name: 'Segoe UI', size: 11, bold: true, color: { argb: 'FFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: '1F4E78' } // Premium Navy Blue
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    headerRow.height = 28;
  } else {
    // If workbook already existed, preserve headers but map the keys
    worksheet.columns = columnsDefinition.map((col, idx) => {
      // Retain existing header string if available
      const existingCol = worksheet.getColumn(idx + 1);
      return {
        header: existingCol.header || col.header,
        key: col.key,
        width: col.width,
        style: col.style
      };
    });
  }

  // Add the records
  for (const row of dataRows) {
    const salesNum = parseFloat(row.sales);
    const custNum = parseInt(row.customers, 10);
    
    // Calculate derived field: Average Ticket
    let avgTicket = 0;
    if (!isNaN(salesNum) && !isNaN(custNum) && custNum > 0) {
      avgTicket = salesNum / custNum;
    }

    const addedRow = worksheet.addRow({
      shopName: row.shopName || 'Unknown Shop',
      sales: isNaN(salesNum) ? row.sales : salesNum,
      customers: isNaN(custNum) ? row.customers : custNum,
      avgTicket: avgTicket,
      reportDate: row.reportDate || row.date || new Date().toISOString().split('T')[0],
      processedAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
      emailId: row.emailId || 'Local Test / Manual'
    });

    // Style the added row cells with standard borders and alignment
    addedRow.height = 22;
    addedRow.alignment = { vertical: 'middle' };
    
    addedRow.eachCell((cell, colNumber) => {
      // Cell borders for professional layout
      cell.border = {
        top: { style: 'thin', color: { argb: 'E0E0E0' } },
        left: { style: 'thin', color: { argb: 'E0E0E0' } },
        bottom: { style: 'thin', color: { argb: 'E0E0E0' } },
        right: { style: 'thin', color: { argb: 'E0E0E0' } }
      };

      // Alignment adjustments
      if ([2, 3, 4].includes(colNumber)) {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else if ([5, 6].includes(colNumber)) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
    });
  }

  // Auto-fit column widths based on longest cell content
  worksheet.columns.forEach(column => {
    let maxLen = 0;
    column.eachCell({ includeEmpty: false }, cell => {
      let valueStr = '';
      if (cell.value !== null && cell.value !== undefined) {
        if (cell.value instanceof Date) {
          valueStr = cell.value.toISOString();
        } else if (typeof cell.value === 'object' && cell.value.text) {
          valueStr = cell.value.text;
        } else {
          valueStr = cell.value.toString();
        }
      }
      if (valueStr.length > maxLen) {
        maxLen = valueStr.length;
      }
    });
    // Add extra padding and bound within [12, 45]
    column.width = Math.min(Math.max(maxLen + 4, 12), 45);
  });

  // Save the workbook
  await workbook.xlsx.writeFile(filePath);
}

module.exports = { appendSalesToExcel };
