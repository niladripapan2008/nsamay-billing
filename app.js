// SAMAY BILLING - main program (JavaScript)
// Works together with index.html (page), style.css (design), stamp.js (stamp image).
// Search for the numbered sections below to find what you want to change.

// ============================================================
// 1. HELPER FUNCTIONS (small tools used everywhere)
// ============================================================
// $(id) = short for document.getElementById(id)
// f(n) = format a number as money, fd(date) = 2026-11-22 -> 22/11/2026
const $ = i => document.getElementById(i);
const f = n => n.toLocaleString('en-IN', {
    minimumFractionDigits: 2, maximumFractionDigits: 2
});
const esc = s => String(s || '').replace(/[&<>]/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;'
}[c]));
const fd = v => v ? v.split('-').reverse().join('/') : '';
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const ls = (k, v) => {
    try {
        if (v === undefined)
            return localStorage.getItem(k);
        localStorage.setItem(k, v);
    }
    catch (e) {
        return null;
    }
};
// Small message shown at the bottom of the screen
function toast(m) {
    const t = $('toast');
    t.textContent = m;
    t.classList.add('on');
    clearTimeout(t._t);
    t._t = setTimeout(() => t.classList.remove('on'), 3200);
}
// Returns the stamp image: the one you uploaded, or the default from stamp.js
// The stamp images come from stamp.js. If that file is missing or old, the bill still draws (just without the stamp).
const SHOP_STAMP = typeof STAMP !== 'undefined' ? STAMP : '';
const stamp = () => ls('stamp') || SHOP_STAMP;
// ============================================================
// 2. SHOP SETTINGS (name, address, phone, Google Sheet link)
// ============================================================
// cfg() reads the settings boxes; loadCfg() fills them from the browser memory
function cfg() {
    return {
        name: $('s_name').value || 'SAMAY', tag: $('s_tag').value, addr: $('s_addr').value, ph: $('s_ph').value, url: $('s_url').value.trim(), pin: $('s_pin').value.trim()
    };
}
function loadCfg() {
    let c = {
        name: 'SAMAY Watch Co.', tag: 'by Niladri', addr: 'Kolkata, West Bengal', ph: '', url: '', pin: ''
    };
    try {
        c = {
            ...c, ...JSON.parse(ls('cfg') || '{}')
        };
    }
    catch (e) {
    }
    $('s_name').value = c.name;
    $('s_tag').value = c.tag;
    $('s_addr').value = c.addr;
    $('s_ph').value = c.ph;
    $('s_url').value = c.url;
    $('s_pin').value = c.pin || '';
}
// ============================================================
// 3. INVOICE NUMBER
// ============================================================
// INVOICE NUMBER STYLE. The defaults below give  SAM-270002  (SAM- + year 27 + counter 0002).
// Change them in config.js (the INVOICE settings) - you do not need to edit this file.
//   prefix  : letters at the start, e.g. 'SAM-'
//   useYear : true  -> the 2 digits of the year are added (27 for 2027) and the counter starts again every new year
//   digits  : length of the counter (4 -> 0001)
//   first   : the first counter of a year. first: { default: 1, 2027: 2 }  means 2027 starts at SAM-270002, other years at 1
const INV = Object.assign({ prefix: 'SAM-', useYear: true, digits: 4, first: { default: 1, 2027: 2 } }, typeof INVOICE !== 'undefined' ? INVOICE : {});
function nextNo() {   // next free number of this year's series: never re-uses a number that is already in the history
    const year = new Date().getFullYear(), head = INV.prefix + (INV.useYear ? String(year).slice(-2) : '');
    let n = INV.first[year] || INV.first.default || 1;
    bills().forEach(b => {
        const s = String(b.no);
        if (s.indexOf(head) !== 0)
            return;
        const m = /^\d+$/.exec(s.slice(head.length));
        if (m && +m[0] >= n)
            n = +m[0] + 1;
    });
    return head + String(n).padStart(INV.digits, '0');
}
// Called after a bill is downloaded/shared: saves it to history and moves the counter to the next number
function markDone() {
    saveBill();
    const n = parseInt(($('no').value.match(/\d+/) || [0])[0]);
    if (n && n + 1 > (+ls('invn') || 1))
        ls('invn', String(n + 1));
}
// ============================================================
// 4. FORM (item rows, warranty buttons, reading the form)
// ============================================================
// Adds one item row (description, qty, rate)
function addRow(d = '', q = 1, r = '', p = 0) {   // p = discount % of this item
    const e = document.createElement('div');
    e.className = 'it';
    e.innerHTML = `<input placeholder="Item / model" value="${d}"><input type="number" min="0" value="${q}" title="Qty"><input type="number" min="0" placeholder="Rate" value="${r}"><input type="number" min="0" max="100" placeholder="0" value="${p || ''}" title="Discount %"><div class="am">0.00</div><button class="x" title="Remove">✕</button>`;
    e.querySelector('button').onclick = () => {
        e.remove();
        draw();
    };
    $('items').appendChild(e);
}
// Warranty buttons: sets "valid till" = purchase date + m months (0 = clear)
function wm(m) {
    if (!m)
        $('wd').value = '';
    else {
        const b = $('pd').value ? new Date($('pd').value + 'T00:00:00') : new Date();
        b.setMonth(b.getMonth() + m);
        $('wd').value = ymd(b);
    }
    draw();
}
// Reads all item rows and calculates the bill.
// For every item: g = qty x rate, p = discount %, x = discount amount, a = amount after discount.
// sub = total before discount, itemDs = sum of item discounts, extra = extra flat discount,
// ds = TOTAL DISCOUNT (itemDs + extra), total = sub - ds
function data() {
    const it = [...document.querySelectorAll('#items .it')].map(e => {
        const i = e.querySelectorAll('input'), q = +i[1].value || 0, r = +i[2].value || 0, p = Math.min(100, Math.max(0, +i[3].value || 0));
        const g = q * r, x = g * p / 100;
        e.querySelector('.am').textContent = f(g - x);
        return {
            d: i[0].value.trim(), q, r, p, g, x, a: g - x
        };
    }).filter(i => i.d || i.g);
    const sub = it.reduce((s, i) => s + i.g, 0), itemDs = it.reduce((s, i) => s + i.x, 0);
    const extra = Math.min(Math.max(+$('ds').value || 0, 0), sub - itemDs), ds = itemDs + extra;
    const total = sub - ds;
    const st = pst();   // payment status: Full Paid / Advance Paid / Not Paid Yet
    const adv = st === 'Full Paid' ? total : st === 'Not Paid Yet' ? 0 : Math.min(Math.max(+$('adv').value || 0, 0), total);   // amount paid so far
    return {
        it, sub, itemDs, extra, ds, total, adv, due: total - adv, st   // due = amount still to be paid, st = payment status
    };
}
// ============================================================
// 5. LIVE PREVIEW (the bill shown on screen)
// ============================================================
// draw() rebuilds the bill HTML every time you type. Edit this to change how the bill looks on screen.
const fld = v => v ? `<b>${fd(v)}</b>` : '<u class="bl"></u>';
function drawBill() {
    $('advbox').style.display = pst() === 'Advance Paid' ? '' : 'none';   // advance amount box only for "Advance Paid"
    const d = data(), c = cfg();
    $('prev').innerHTML = `<div class="ph"><div><div class="brand">${esc(c.name.toUpperCase())}</div><div class="by">${esc(c.tag)}</div><div class="ad">${esc(c.addr)}${c.ph ? '\nPh: ' + esc(c.ph) : ''}</div></div>
<div class="inv"><div class="it2">INVOICE</div><div><span>Invoice No.</span><b>${esc($('no').value)}</b></div><div><span>Payment</span><b>${$('pay').value}</b></div><div><span>Status</span><b class="pill ${PAY_CLASS[d.st]}">${PAY_LABEL[d.st]}</b></div></div></div><hr>
<div class="bx"><div><h4>Billed to</h4><b style="font-size:15px">${esc($('cn').value) || '<i style="color:#bbb;font-weight:400">Customer name</i>'}</b><div class="pre">${$('cp').value ? 'Ph: ' + esc($('cp').value) + '\n' : ''}${esc($('ca').value)}</div></div>
<div><h4>Purchase &amp; warranty</h4><p><span>Date of purchase</span>${fld($('pd').value)}</p><p><span>Warranty valid till</span>${fld($('wd').value)}</p></div></div>
<table><tr><th>#</th><th>DESCRIPTION</th><th class="n">QTY</th><th class="n">RATE</th><th class="n">DISC %</th><th class="n">AMOUNT</th></tr>
${d.it.map((i, n) => `<tr><td>${n + 1}</td><td>${esc(i.d)}</td><td class="n">${i.q}</td><td class="n">${f(i.r)}</td><td class="n">${i.p ? i.p + '%' : '–'}</td><td class="n">${f(i.a)}</td></tr>`).join('') || '<tr><td colspan="6" style="color:#bbb;text-align:center">Add items to see them here</td></tr>'}</table>
<div class="tt"><div><span>Subtotal</span><span>₹ ${f(d.sub)}</span></div>${d.extra ? `<div><span>Extra Discount</span><span>- ₹ ${f(d.extra)}</span></div>` : ''}${d.ds ? `<div><span>Total Discount</span><span>- ₹ ${f(d.ds)}</span></div>` : ''}<div class="g"><span>TOTAL</span><span>₹ ${f(d.total)}</span></div>${payLines(d).map(l => `<div${l[2] ? ' class="due"' : ''}><span>${l[0]}</span><span>₹ ${f(l[1])}</span></div>`).join('')}</div>
<div class="ft"><div class="nt">${$('nt').value.trim() ? '<h4>Terms &amp; notes</h4>' + esc($('nt').value) : ''}</div><div class="sg"><img class="stp" src="${stamp()}"><div class="sl">Authorised Signatory</div></div></div>
<div class="th">Thank you for shopping with ${esc(c.name)} ${esc(c.tag)}</div>`;
}
// ---- Payment status helpers ----
// pst() = the selected payment status. The three options are the 3 big buttons in step 3.
const pst = () => document.querySelector('input[name="pst"]:checked').value;
const PAY_LABEL = { 'Full Paid': 'PAID', 'Advance Paid': 'ADVANCE PAID', 'Not Paid Yet': 'NOT PAID YET' };   // text printed on the bill
const PAY_CLASS = { 'Full Paid': 'ok', 'Advance Paid': 'adv', 'Not Paid Yet': 'no' };   // colour of the badge on screen
const PAY_RGB = { 'Full Paid': [26, 127, 68], 'Advance Paid': [160, 105, 0], 'Not Paid Yet': [180, 35, 35] };   // colour in the PDF
const billStatus = b => b.st || (b.adv > 0 ? 'Advance Paid' : 'Full Paid');   // for bills saved before this feature
// Lines printed after TOTAL: [label, amount, isDue]
function payLines(d) {
    const L = [];
    if (d.adv > 0)
        L.push([d.st === 'Full Paid' ? 'Amount Paid' : 'Advance Paid', d.adv, 0]);
    L.push(['DUE AMOUNT', d.due, 1]);
    return L;
}
// draw() = safe wrapper: if something is wrong the bill area says what, instead of staying blank
function draw() {
    try {
        drawBill();
    }
    catch (e) {
        console.error(e);
        $('prev').innerHTML = '<div style="color:#b42323;padding:4px"><b>The bill preview could not be drawn.</b><br>' + esc(e.message) +
            '<br><br>Please upload <b>all</b> the latest files to GitHub (index.html, style.css, app.js, stamp.js, config.js) and press <b>Ctrl + F5</b> (on a phone: close the tab and open the site again).</div>';
    }
}
// Validation: customer name and at least one item are required before making a PDF
function ok() {
    if (!$('cn').value.trim()) {
        toast('Please enter the customer name');
        $('cn').focus();
        return false;
    }
    if (!data().it.length) {
        toast('Add at least one item');
        return false;
    }
    if (pst() === 'Advance Paid' && !(+$('adv').value > 0)) {
        toast('Enter the advance amount, or choose another payment status');
        $('adv').focus();
        return false;
    }
    if ($('ce').value.trim() && !validEmail($('ce').value)) {
        toast('The customer email address looks wrong - please check it');
        $('ce').focus();
        return false;
    }
    // Safety: never overwrite ANOTHER customer's bill that has the same invoice number
    const dup = bills().find(b => b.no === $('no').value && b.no !== editing && String(b.cn).toLowerCase() !== $('cn').value.trim().toLowerCase());
    if (dup) {
        toast(`Invoice no. ${dup.no} already belongs to ${dup.cn}. Please use a new number.`);
        $('no').focus();
        return false;
    }
    return true;
}
// ============================================================
// 6. PDF (made with the jsPDF library)
// ============================================================
// File name of the PDF
const fname = () => ($('no').value + '_' + $('cn').value.trim()).replace(/[^\w\-]+/g, '_') + '.pdf';
// Builds the PDF. All positions are in millimetres on an A4 page (210 x 297).
// Edit this function to change how the PDF looks. Colours: M/G/T = text/lines, L = light grey boxes.
function mkpdf(d) {
    const c = cfg(), p = new window.jspdf.jsPDF(), M = [27, 31, 36], G = [27, 31, 36], T = [27, 31, 36], L = [247, 248, 250], tx = (s, x, y, o) => p.text(String(s), x, y, o);
    p.setTextColor(...M).setFont('helvetica', 'bold').setFontSize(26);
    tx(c.name.toUpperCase(), 15, 26);
    p.setFont('helvetica', 'normal').setFontSize(11).setTextColor(110);
    tx(c.tag, 15, 33);
    p.setFont('helvetica', 'normal').setFontSize(9).setTextColor(110);
    const al = p.splitTextToSize(c.addr + (c.ph ? '\nPh: ' + c.ph : ''), 90);   // shop address (all lines)
    p.text(al, 15, 40);
    const hy = Math.max(48, 40 + al.length * 3.8 + 1);   // the gold line moves down if the address is long
    p.setTextColor(...M).setFont('helvetica', 'bold').setFontSize(22);
    tx('INVOICE', 195, 26, { align: 'right' });
    p.setFont('helvetica', 'normal').setFontSize(9).setTextColor(110);
    tx('Invoice No.', 150, 33);
    tx('Payment', 150, 38.5);
    tx('Status', 150, 44);
    p.setFont('helvetica', 'bold').setTextColor(...T);
    tx($('no').value, 195, 33, { align: 'right' });
    tx($('pay').value, 195, 38.5, { align: 'right' });
    p.setTextColor(...PAY_RGB[d.st]);
    tx(PAY_LABEL[d.st], 195, 44, { align: 'right' });   // PAID / ADVANCE PAID / NOT PAID YET
    p.setDrawColor(...G).setLineWidth(.6).line(15, hy, 195, hy);
    const T0 = hy + 6;   // top of the two boxes (moves down if the shop address is long)
    p.setFont('helvetica', 'bold').setFontSize(12);
    const nm = p.splitTextToSize($('cn').value.trim(), 78);   // customer name (wraps if long)
    p.setFont('helvetica', 'normal').setFontSize(9);
    const ln = [];
    if ($('cp').value)
        ln.push('Ph: ' + $('cp').value);
    ln.push(...p.splitTextToSize($('ca').value, 78));   // FULL customer address (every line is printed)
    const ay = T0 + 14 + (nm.length - 1) * 5.3 + 6;   // y position where the address starts
    const boxH = Math.max(34, ay - T0 + ln.length * 3.8 + 2);   // boxes grow to fit the whole address
    p.setFillColor(...L).roundedRect(15, T0, 88, boxH, 2, 2, 'F').roundedRect(107, T0, 88, boxH, 2, 2, 'F');
    p.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(...M);
    tx('BILLED TO', 20, T0 + 7);
    tx('PURCHASE & WARRANTY', 112, T0 + 7);
    p.setFontSize(12).setTextColor(...T);
    p.text(nm, 20, T0 + 14);
    p.setFont('helvetica', 'normal').setFontSize(9).setTextColor(90);
    p.text(ln, 20, ay);
    tx('Date of Purchase', 112, T0 + 18);
    tx('Warranty Valid Till', 112, T0 + 28);
    [[$('pd').value, T0 + 18], [$('wd').value, T0 + 28]].forEach(([v, y]) => {
        if (v) {
            p.setFont('helvetica', 'bold').setTextColor(...T);
            tx(fd(v), 190, y, { align: 'right' });
        }
        else
            p.setDrawColor(150).setLineWidth(.2).line(148, y + .5, 190, y + .5);
    });
    let y = T0 + boxH + 8;   // the item table starts below the boxes
    p.setFillColor(238, 241, 246).rect(15, y, 180, 8, 'F');
    p.setTextColor(...T).setFont('helvetica', 'bold').setFontSize(9);
    tx('#', 19, y + 5.4);
    tx('DESCRIPTION', 27, y + 5.4);
    tx('QTY', 108, y + 5.4, { align: 'right' });
    tx('RATE', 134, y + 5.4, { align: 'right' });
    tx('DISC %', 158, y + 5.4, { align: 'right' });
    tx('AMOUNT', 191, y + 5.4, { align: 'right' });
    y += 8;
    p.setFont('helvetica', 'normal');
    d.it.forEach((i, n) => {
        const l = p.splitTextToSize(i.d, 70), h = Math.max(9, l.length * 4.5 + 4.5);
        if (y + h > 250) {
            p.addPage();
            y = 20;
        }
        if (n % 2 == 0)
            p.setFillColor(...L).rect(15, y, 180, h, 'F');
        p.setTextColor(...T).setFontSize(9.5);
        tx(n + 1, 19, y + 6);
        p.text(l, 27, y + 6);
        tx(i.q, 108, y + 6, { align: 'right' });
        tx(f(i.r), 134, y + 6, { align: 'right' });
        tx(i.p ? i.p + '%' : '-', 158, y + 6, { align: 'right' });
        tx(f(i.a), 191, y + 6, { align: 'right' });
        y += h;
    });
    p.setDrawColor(...G).setLineWidth(.4).line(15, y, 195, y);
    y += 8;
    const ty = y, nt = $('nt').value.trim();
    const row = (a, b) => {
        p.setFont('helvetica', 'normal').setFontSize(10).setTextColor(90);
        tx(a, 125, y);
        p.setTextColor(...T);
        tx(b, 191, y, { align: 'right' });
        y += 7;
    };
    row('Subtotal', 'Rs. ' + f(d.sub));
    if (d.extra)
        row('Extra Discount', '- Rs. ' + f(d.extra));   // shown only when an extra discount is given
    if (d.ds)
        row('Total Discount', '- Rs. ' + f(d.ds));   // item discounts + extra discount
    p.setDrawColor(...T).setLineWidth(.5).line(120, y - 5, 195, y - 5);
    p.setTextColor(...T).setFont('helvetica', 'bold').setFontSize(12);
    tx('TOTAL', 125, y + 1.5);
    tx('Rs. ' + f(d.total), 191, y + 1.5, { align: 'right' });
    y += 10;
    payLines(d).forEach(([label, amt, isDue]) => {   // Amount Paid / Advance Paid, then DUE AMOUNT
        if (isDue) {
            p.setFillColor(...L).roundedRect(120, y - 5, 75, 10, 2, 2, 'F');
            p.setTextColor(...T).setFont('helvetica', 'bold').setFontSize(11);
            tx(label, 125, y + 1.5);
            tx('Rs. ' + f(amt), 191, y + 1.5, { align: 'right' });
        }
        else
            row(label, 'Rs. ' + f(amt));
    });
    y += 14;
    if (y > 222) {
        p.addPage();
        y = 20;
    }
    const fy = Math.max(y, 222), im = document.querySelector('#prev .stp'), w = 44, h = w * ((im && im.naturalHeight) || 273) / ((im && im.naturalWidth) || 341);
    if (nt) {   // Terms & notes: bottom-left, same place as on the screen
        p.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(...M);
        tx('TERMS & NOTES', 15, fy + 4);
        p.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(90);
        p.text(p.splitTextToSize(nt, 100), 15, fy + 9);
    }
    try {
        if (stamp())
            p.addImage(stamp(), 'PNG', 147, fy, w, h);
    }
    catch (e) {
    }
    p.setDrawColor(150).setLineWidth(.3).line(145, fy + h + 2, 195, fy + h + 2);
    p.setFont('helvetica', 'normal').setFontSize(8).setTextColor(110);
    tx('Authorised Signatory', 170, fy + h + 6.5, { align: 'center' });
    p.setFont('helvetica', 'italic').setFontSize(9).setTextColor(130);
    tx(`Thank you for shopping with ${c.name} ${c.tag}`, 105, 284, { align: 'center' });
    return p;
}
// ============================================================
// 7. GOOGLE SHEETS
// ============================================================
// Sends the bill as one row to your Google Apps Script web app (see Code.gs)
// The Google Sheet link: typed in Shop settings, or written once in config.js
const pinVal = () => $('s_pin').value.trim();   // Access PIN typed in Shop settings (must match PIN in Code.gs)
// Asks the sheet script something (GET): action = ping | list
async function sheetGet(action) {
    const u = sheetUrl();
    const r = await fetch(u + (u.includes('?') ? '&' : '?') + 'action=' + action + '&pin=' + encodeURIComponent(pinVal()));
    return r.json();
}
function sheetUrl() {
    return $('s_url').value.trim() || (typeof SHEET_URL !== 'undefined' ? SHEET_URL : '');
}
const MAIL_FROM = 'nsamay.kolkata.india26@gmail.com';   // shown next to the tick box (the real sender is the Google account that owns the script - see Code.gs, SENDER)
const validEmail = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(e).trim());
const pdfBase64 = doc => doc.output('datauristring').split('base64,')[1];
// Remembers in the history that this bill was e-mailed
function markEmailed(no, text) {
    const a = bills(), b = a.find(x => x.no === no);
    if (b) {
        b.es = text;
        ls('bills', JSON.stringify(a));
    }
}
// Sends the bill to the Google Sheet. If doc (the PDF) is given and e-mailing is wanted, the Sheet script also e-mails the PDF to the customer.
function sheet(silent, doc, force) {
    const url = sheetUrl();
    if (!url) {
        if (!silent)
            toast('Add your Google Sheet link in Shop settings (or config.js)');
        return;
    }
    if (!silent && !ok())
        return;
    const d = data(), mail = $('ce').value.trim();
    const sendMail = !!doc && validEmail(mail) && (force || $('autoem').checked);
    // This is exactly what is sent to the sheet (see Code.gs). Dates go as yyyy-mm-dd.
    const body = {
        invoice: $('no').value, purchaseDate: $('pd').value, warrantyTill: $('wd').value,
        customer: $('cn').value.trim(), phone: $('cp').value, address: $('ca').value, email: mail,
        items: d.it.map(i => `${i.d} x${i.q} @${i.r}${i.p ? ' (-' + i.p + '%)' : ''}`).join('; '),
        subtotal: d.sub, discount: d.ds, total: d.total, payment: $('pay').value,
        payStatus: d.st, paid: d.adv, due: d.due,
        deliveryStatus: $('dst').value, deliveryDate: $('dd').value,
        json: JSON.stringify(billRecord()),   // the full bill, so every device can load it into its history
        pin: pinVal()   // Access PIN (see Code.gs)
    };
    if (sendMail) {   // the PDF goes along, the script e-mails it from MAIL_FROM
        body.emailTo = mail;
        body.emailPdf = pdfBase64(doc);
        body.emailName = fname();
    }
    const opt = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) };
    if (!sendMail)
        opt.mode = 'no-cors';   // (with an e-mail we want to read the answer, so no "no-cors")
    const unsure = 'Bill sent - check "Email Status" in your Google Sheet to confirm the e-mail';
    fetch(url, opt).then(async (r) => {
        if (!sendMail) {
            toast('Sent to Google Sheet ✓');
            return;
        }
        let j = null;
        try {
            j = await r.json();
        }
        catch (e) { }
        if (j && j.email && j.email.ok) {
            markEmailed(body.invoice, 'Sent to ' + mail);
            toast(j.email.greeting && !j.email.greeting.ok ? 'Confirmation e-mailed to ' + mail + ' ✓ (greeting not sent: ' + j.email.greeting.error + ')' : 'Confirmation + greeting + bill e-mailed to ' + mail + ' ✓');
        }
        else if (j && j.email)
            toast('E-mail NOT sent: ' + j.email.error);
        else if (j && j.error === 'wrong pin')
            toast('Wrong Access PIN - nothing was sent');
        else
            toast(unsure);
    }).catch(() => toast(sendMail ? unsure : 'Could not reach Google Sheet'));
}
// "Email bill" button: saves the bill and e-mails the PDF to the customer now
function emailBill() {
    if (!ok())
        return;
    if (!validEmail($('ce').value)) {
        toast("Type the customer's email address first");
        $('ce').focus();
        return;
    }
    if (!sheetUrl()) {
        toast('Connect your Google Sheet first - e-mails are sent through it (see README)');
        return;
    }
    const doc = mkpdf(data());
    markDone();
    sheet(true, doc, true);
    toast('Sending e-mail…');
}
// "Test connection" button in Shop settings
async function testSheet() {
    const url = sheetUrl();
    if (!url) {
        toast('Paste your Google Sheet link first');
        return;
    }
    try {
        const j = await sheetGet('ping');
        toast(!j.ok ? 'The link answered, but not like Samay Billing' : j.pinOk === false ? 'Connected, but the Access PIN is wrong' : 'Connected to Google Sheet ✓' + (j.pinRequired ? ' (PIN OK)' : ''));
    }
    catch (e) {
        toast('Could not connect. Check the link and that access is set to "Anyone"');
    }
}
// ============================================================
// 8. DOWNLOAD & WHATSAPP
// ============================================================
// Download button
function dl() {
    if (!ok())
        return;
    const doc = mkpdf(data());
    doc.save(fname());
    markDone();
    sheet(true, doc);   // also e-mails the PDF if an email address is filled and the tick box is on
    toast('PDF downloaded');
}
// WhatsApp button: phones share the PDF directly, computers download it and open a WhatsApp chat
async function share() {
    if (!ok())
        return;
    const d = data(), doc = mkpdf(d), name = fname(), c = cfg();
    const msg = `Hello ${$('cn').value.trim()}, thank you for shopping with ${c.name} ${c.tag}.\nInvoice ${$('no').value} – Total Rs. ${f(d.total)}` + ($('wd').value ? `\nWarranty valid till ${fd($('wd').value)}` : '');
    const file = new File([doc.output('blob')], name, { type: 'application/pdf' });
    markDone();
    sheet(true, doc);
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
            await navigator.share({
                files: [file], title: 'Invoice ' + $('no').value, text: msg
            });
            return;
        }
        catch (e) {
            if (e.name === 'AbortError')
                return;
        }
    }
    let ph = $('cp').value.replace(/\D/g, '');
    if (ph.length == 10)
        ph = '91' + ph;
    doc.save(name);
    window.open('https://wa.me/' + ph + '?text=' + encodeURIComponent(msg), '_blank');
    toast('PDF downloaded – attach it in the WhatsApp chat');
}
// "New bill" button: clears the form
function reset() {
    editing = '';
    ['cn', 'cp', 'ca', 'wd', 'ce'].forEach(i => $(i).value = '');
    $('ds').value = 0;
    $('adv').value = 0;
    document.querySelector('input[name="pst"][value="Full Paid"]').checked = true;
    $('dst').value = 'Not yet delivered';
    $('dd').value = '';
    $('pd').value = ymd(new Date());
    $('items').innerHTML = '';
    $('no').value = nextNo();
    addRow();
    draw();
}
// ============================================================
// 10. START-UP
// ============================================================
// Re-draw the preview whenever anything is typed; save shop settings when they change
document.addEventListener('input', e => {
    if (e.target.closest('#cfgbox'))
        ls('cfg', JSON.stringify(cfg()));
    draw();
});
$('s_stamp').onchange = e => {
    const fl = e.target.files[0];
    if (!fl)
        return;
    const r = new FileReader();
    r.onload = () => {
        const im = new Image();
        im.onload = () => {
            const k = Math.min(1, 500 / im.width), cv = document.createElement('canvas');
            cv.width = im.width * k;
            cv.height = im.height * k;
            cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
            ls('stamp', cv.toDataURL('image/png'));
            draw();
            toast('Stamp updated');
        };
        im.src = r.result;
    };
    r.readAsDataURL(fl);
};
// ============================================================
// 9. BILL HISTORY (saved in this browser using localStorage)
// ============================================================
// All saved bills
const bills = () => {
    try {
        return JSON.parse(ls('bills') || '[]');
    }
    catch (e) {
        return [];
    }
};
// Saves (or updates) the current bill in history
let editing = '';   // invoice number of the bill that is now in the form (saved or opened from history)
// The whole bill as one object - saved in history AND sent to Google Sheets (so history can be restored)
function billRecord() {
    const d = data(), no = $('no').value;
    return {
        no, cn: $('cn').value.trim(), cp: $('cp').value, ca: $('ca').value, pd: $('pd').value, wd: $('wd').value, ds: $('ds').value, adv: $('adv').value, st: pst(), dst: $('dst').value, dd: $('dd').value, pay: $('pay').value, nt: $('nt').value, items: d.it.map(i => ({
            d: i.d, q: i.q, r: i.r, p: i.p
        })), total: d.total, ts: Date.now(), em: $('ce').value.trim()
    };
}
// Saves (or updates) the current bill in history
function saveBill() {
    const b = billRecord(), a = bills().filter(x => x.no !== b.no);
    a.push(b);
    ls('bills', JSON.stringify(a));
    editing = b.no;
}
// Switches between "New bill" and "Bill history" screens
function tab(n) {
    $('newv').style.display = n === 'new' ? '' : 'none';
    $('hist').style.display = n === 'hist' ? '' : 'none';
    $('t_new').classList.toggle('on', n === 'new');
    $('t_hist').classList.toggle('on', n === 'hist');
    if (n === 'hist') {
        renderHist();
        syncHistory(true);   // get the latest shared history from the Google Sheet
    }
    scrollTo(0, 0);
}
// mk = month key of a bill (2026-11), ml = month name (November 2026)
const mk = b => (b.pd || ymd(new Date(b.ts))).slice(0, 7), ml = k => new Date(k + '-01T00:00:00').toLocaleString('en-IN', {
    month: 'long', year: 'numeric'
});
// Draws the history list grouped by month, with search and month filter
function renderHist() {
    const all = bills().sort((a, b) => (b.pd || '').localeCompare(a.pd || '') || b.ts - a.ts), m = $('hm').value, q = $('hq').value.toLowerCase().trim(), keys = [...new Set(all.map(mk))].sort().reverse();
    $('hm').innerHTML = '<option value="">All months</option>' + keys.map(k => `<option value="${k}">${ml(k)}</option>`).join('');
    $('hm').value = keys.includes(m) ? m : '';
    const list = all.filter(b => (!$('hm').value || mk(b) === $('hm').value) && (!q || (b.cn + ' ' + b.no + ' ' + b.cp).toLowerCase().includes(q)));
    $('hl').innerHTML = !list.length ? '<div class="card hint">No bills found. Bills appear here after you download or share them.</div>' : keys.filter(k => list.some(b => mk(b) === k)).map(k => {
        const g = list.filter(b => mk(b) === k), t = g.reduce((s, b) => s + b.total, 0);
        return `<div class="mh"><b>${ml(k)}</b><span>${g.length} bill${g.length > 1 ? 's' : ''} · ₹ ${f(t)}</span></div>` + g.map(b => {
            const n = encodeURIComponent(b.no);
            return `<div class="bi"><div><b>${esc(b.cn)}</b><div class="hint">${esc(b.no)} · ${fd(b.pd) || '—'}${b.wd ? ' · Warranty till ' + fd(b.wd) : ''} · ${billStatus(b)}${b.es ? ' · ✉ ' + esc(b.es) : b.em ? ' · ✉ ' + esc(b.em) : ''}</div></div><div class="bt">₹ ${f(b.total)}</div><div class="ba"><button class="ch" data-a="open" data-n="${n}">Open / edit</button><button class="ch" data-a="pdf" data-n="${n}">Download PDF</button><button class="ch" data-a="del" data-n="${n}">Delete</button></div></div>`;
        }).join('');
    }).join('');
}
// Loads an old bill back into the form
function openBill(no) {
    const b = bills().find(x => x.no === no);
    if (!b)
        return;
    $('no').value = b.no;
    editing = b.no;
    $('cn').value = b.cn;
    $('cp').value = b.cp;
    $('ca').value = b.ca;
    $('ce').value = b.em || '';
    $('pd').value = b.pd;
    $('wd').value = b.wd;
    $('ds').value = b.ds;
    $('adv').value = b.adv || 0;
    document.querySelector(`input[name="pst"][value="${billStatus(b)}"]`).checked = true;
    $('dst').value = b.dst || 'Not yet delivered';
    $('dd').value = b.dd || '';
    $('pay').value = b.pay;
    $('nt').value = b.nt;
    $('items').innerHTML = '';
    b.items.forEach(i => addRow(esc(i.d), i.q, i.r, i.p || 0));
    if (!b.items.length)
        addRow();
    tab('new');
    draw();
}
$('hl').onclick = e => {
    const t = e.target.closest('button');
    if (!t)
        return;
    const n = decodeURIComponent(t.dataset.n), a = t.dataset.a;
    if (a === 'open')
        openBill(n);
    else if (a === 'pdf') {
        openBill(n);
        dl();
    }
    else if (a === 'del') {
        if (t.textContent !== 'Tap again') {
            t.textContent = 'Tap again';
            setTimeout(renderHist, 3000);
            return;
        }
        ls('bills', JSON.stringify(bills().filter(x => x.no !== n)));
        sheetDelete(n);   // also removes it from the Google Sheet
        renderHist();
        toast('Bill deleted');
    }
};
// ============================================================
// 11. SHARED HISTORY  (the Google Sheet is the one history for every phone / computer / e-mail login)
// ============================================================
// How it works: every bill is sent to the sheet (with its full data). When the site opens - on ANY device -
// it loads the bills from the sheet into Bill history. This device also keeps a copy (works offline).
let lastSync = 0;
const justDeleted = new Set();   // bills deleted in this session (so they do not flash back before the sheet is updated)

// Turns one Google Sheet row into a history bill. Uses the full bill saved in the sheet ("Bill Data") when there is one,
// and then applies what the sheet says NOW for payment and delivery (you can change those in the sheet).
function fromSheetRow(x) {
    let b = null;
    try {
        b = JSON.parse(x.json);
    }
    catch (e) { }
    if (!b || !b.no) {   // older rows without "Bill Data": rebuild from the columns
        const items = String(x.items || '').split('; ').filter(Boolean).map(s => {   // "Watch x2 @1000 (-10%)"
            const m = s.match(/^(.*) x([\d.]+) @([\d.]+)(?: \(-([\d.]+)%\))?$/);
            return m ? { d: m[1], q: +m[2], r: +m[3], p: +(m[4] || 0) } : { d: s, q: 1, r: 0, p: 0 };
        });
        const itemDs = items.reduce((s, i) => s + i.q * i.r * i.p / 100, 0);
        b = {
            no: x.invoice, cn: x.customer, cp: x.phone, ca: x.address, pd: x.purchaseDate, wd: x.warrantyTill,
            ds: Math.max(0, Math.round(((+x.discount || 0) - itemDs) * 100) / 100), pay: x.payment || 'Cash',
            nt: 'Warranty valid only with this invoice.\nGoods once sold will not be taken back.',
            items, total: +x.total || 0, ts: new Date((x.purchaseDate || '2000-01-01') + 'T00:00:00').getTime()
        };
    }
    b.st = x.payStatus || b.st || 'Full Paid';   // payment + delivery: the sheet is the latest word
    b.adv = +x.paid || 0;
    b.dst = x.deliveryStatus || b.dst || 'Not yet delivered';
    b.dd = x.deliveryDate || '';
    if (x.email)
        b.em = x.email;   // (only added when there is one - old bills stay exactly as they were)
    if (x.emailStatus)
        b.es = x.emailStatus;
    return b;
}
// Sheet bills win - unless the copy on this device was saved later (it is still on its way to the sheet).
// SAFETY: this only ever ADDS or UPDATES bills on this device. It never removes one, whatever the sheet says
// (an empty or broken sheet must never wipe the history on this device).
function mergeFromSheet(list) {
    const map = new Map(bills().map(b => [b.no, b]));
    let changed = 0;
    list.forEach(s => {
        if (justDeleted.has(s.no))
            return;
        s.sy = 1;   // sy = "this bill is in the sheet"
        const l = map.get(s.no);
        if (!l || !(l.ts > s.ts)) {
            if (JSON.stringify(l) !== JSON.stringify(s))
                changed++;
            map.set(s.no, s);
        }
    });
    if (changed)
        ls('bills', JSON.stringify([...map.values()]));
    return changed;
}
// Loads the shared history from the Google Sheet (when the site opens, when you open Bill history, and on the Refresh button)
async function syncHistory(silent) {
    const url = sheetUrl(), st = $('hstat');
    if (!url) {
        st.className = 'hstat off';
        st.innerHTML = '⚠ Not connected to a Google Sheet – history is saved only in this browser. Put your Sheet link in <b>config.js</b> (see README) to share it on every device.';
        if (!silent)
            toast('Add your Google Sheet link first (config.js or Shop settings)');
        return 0;
    }
    try {
        const j = await sheetGet('list');
        if (!j.ok)
            throw new Error(j.error === 'wrong pin' ? 'pin' : (j.error || 'bad'));
        lastSync = Date.now();
        const n = mergeFromSheet(j.bills.map(fromSheetRow));
        const mine = bills().length;
        st.className = 'hstat on';
        if (!j.bills.length && mine) {
            st.className = 'hstat off';
            st.textContent = '⚠ The Google Sheet has no bills, but this device still has ' + mine + '. Nothing was deleted here. Press "Send this device\'s bills to the sheet" to put them back.';
        }
        else
        st.textContent = '☁ Connected to Google Sheet – the same history on every phone and computer · ' + j.bills.length + ' bill' + (j.bills.length === 1 ? '' : 's') + ' in the sheet';
        if (n || !silent)
            toast(n ? 'History updated from Google Sheet ✓' : 'History is up to date');
        if (n) {
            renderHist();
            if (!$('cn').value && editing === '')
                $('no').value = nextNo();   // continue after the latest invoice number
        }
        return n;
    }
    catch (e) {
        st.className = 'hstat off';
        st.textContent = e.message === 'pin' ? '🔒 Wrong or missing Access PIN – enter it in Shop settings (same as PIN in Code.gs).' : '⚠ Could not read the Google Sheet' + (e.message && e.message !== 'bad' && !/fetch|network/i.test(e.message) ? ' (' + e.message + ')' : '') + ' – showing the history saved on this device. Check the link, and that Code.gs is the newest version (Deploy → New version).';
        if (!silent)
            toast(e.message === 'pin' ? 'Wrong Access PIN' : 'Could not read the Google Sheet');
        return 0;
    }
}
// The sheet record of a bill saved on this device (same numbers the bill itself shows)
function payloadFromRecord(b) {
    const it = (b.items || []).map(i => ({ ...i, g: i.q * i.r, x: i.q * i.r * (i.p || 0) / 100 }));
    const sub = it.reduce((s, i) => s + i.g, 0), itemDs = it.reduce((s, i) => s + i.x, 0);
    const extra = Math.min(Math.max(+b.ds || 0, 0), sub - itemDs), ds = itemDs + extra, total = sub - ds, st = billStatus(b);
    const paid = st === 'Full Paid' ? total : st === 'Not Paid Yet' ? 0 : Math.min(Math.max(+b.adv || 0, 0), total);
    return {
        invoice: b.no, purchaseDate: b.pd, warrantyTill: b.wd, customer: b.cn, phone: b.cp, address: b.ca, email: b.em || '',
        items: it.map(i => `${i.d} x${i.q} @${i.r}${i.p ? ' (-' + i.p + '%)' : ''}`).join('; '),
        subtotal: sub, discount: ds, total, payment: b.pay, payStatus: st, paid, due: total - paid,
        deliveryStatus: b.dst || 'Not yet delivered', deliveryDate: b.dd || '', json: JSON.stringify(b), pin: pinVal()
    };
}
// Bill history -> "Send this device's bills to the sheet": puts back any bill that is on this device but missing in the sheet
async function pushToSheet() {
    const url = sheetUrl();
    if (!url) {
        toast('Add your Google Sheet link first (config.js or Shop settings)');
        return;
    }
    try {
        const j = await sheetGet('list');
        if (!j.ok)
            throw new Error(j.error || 'bad');
        const inSheet = new Set(j.bills.map(x => x.invoice));
        const missing = bills().filter(b => !inSheet.has(b.no)).sort((a, b) => (a.ts || 0) - (b.ts || 0));   // oldest first, so the newest ends on top
        if (!missing.length) {
            toast('The sheet already has every bill of this device ✓');
            return;
        }
        for (let i = 0; i < missing.length; i++) {
            toast(`Sending bill ${i + 1} of ${missing.length} to the sheet…`);
            await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payloadFromRecord(missing[i])) });
        }
        toast(`${missing.length} bill${missing.length > 1 ? 's' : ''} sent to the Google Sheet ✓`);
        setTimeout(() => syncHistory(true), 2500);
    }
    catch (e) {
        toast('Could not send: ' + (e.message === 'pin' || e.message === 'wrong pin' ? 'wrong Access PIN' : e.message));
    }
}
// Delete button: removes the bill from the Google Sheet too
function sheetDelete(no) {
    justDeleted.add(no);
    const url = sheetUrl();
    if (url)
        fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'delete', invoice: no, pin: pinVal() }) }).catch(() => { });
}
// ---- Optional: backup file (Export / Import) ----
// Adds bills from a file that are not in the history yet
function mergeBills(list) {
    const have = new Set(bills().map(b => b.no)), add = list.filter(b => b && b.no && !have.has(b.no));
    if (add.length)
        ls('bills', JSON.stringify(bills().concat(add)));
    return add.length;
}
function exportBackup() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(bills())], { type: 'application/json' }));
    a.download = 'samay-bills-backup-' + ymd(new Date()) + '.json';
    a.click();
    toast('Backup file downloaded');
}
function importBackup(file) {
    if (!file)
        return;
    const r = new FileReader();
    r.onload = () => {
        try {
            const n = mergeBills(JSON.parse(r.result));
            renderHist();
            toast(n ? `Imported ${n} bill${n > 1 ? 's' : ''} ✓` : 'Nothing new in this file');
        }
        catch (e) {
            toast('This is not a valid backup file');
        }
    };
    r.readAsText(file);
}
loadCfg();
reset();
// Ask the browser not to delete our saved data when it is short of space
if (navigator.storage && navigator.storage.persist)
    navigator.storage.persist();
// E-mail option: the tick box remembers its setting; the sender address is shown next to it
$('mailfrom').textContent = MAIL_FROM;
$('autoem').checked = ls('autoem') !== '0';
$('autoem').onchange = () => ls('autoem', $('autoem').checked ? '1' : '0');
// Load the shared history from the Google Sheet every time the site opens, and again when you come back to the tab
syncHistory(true);
document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - lastSync > 20000)
        syncHistory(true);
});
