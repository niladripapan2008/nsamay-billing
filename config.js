// SAMAY BILLING - settings you write ONCE.
// Paste your Google Apps Script "Web app URL" between the quotes (see README.md, step "Connect Google Sheets").
// Example: const SHEET_URL = 'https://script.google.com/macros/s/AKfycb.../exec';
// With this, every phone/computer that opens your site is already connected - no typing in Shop settings.
const SHEET_URL = 'https://script.google.com/macros/s/AKfycbxEslCgL8imdZRkbn14_VPRFL-w8Xcwf1iEaD9T26Qd1roJKVxK_Wn2BelA0gEsgYe1/exec';
// INVOICE NUMBERS. Default result: SAM-270002  =  'SAM-' + year '27' + counter '0002'.
//   prefix  : letters at the start
//   useYear : true = add the 2 digits of the year and start counting again every new year
//   digits  : length of the counter (4 -> 0001)
//   first   : the FIRST counter of a year. { default: 1, 2027: 2 } = 2027 starts at SAM-270002, every other year at 0001
// (Keep the same settings in FormBill.gs -> SHOP, so website bills and form bills use one numbering.)
const INVOICE = { prefix: 'SAM-', useYear: true, digits: 4, first: { default: 1, 2027: 2 } };
 
