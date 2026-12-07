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
const stamp = () => ls('stamp') || STAMP;
// ============================================================
// 2. SHOP SETTINGS (name, address, phone, Google Sheet link)
// ============================================================
// cfg() reads the settings boxes; loadCfg() fills them from the browser memory
function cfg() {
    return {
        name: $('s_name').value || 'SAMAY', tag: $('s_tag').value, addr: $('s_addr').value, ph: $('s_ph').value, url: $('s_url').value.trim()
    };
}
function loadCfg() {
    let c = {
        name: 'SAMAY', tag: 'by Niladri', addr: 'Kolkata, West Bengal', ph: '', url: ''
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
}
// ============================================================
// 3. INVOICE NUMBER
// ============================================================
// Change the prefix "SAM-" below if you want a different invoice number style
function nextNo() {
    return 'SAM-' + String(+ls('invn') || 1).padStart(4, '0');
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
function draw() {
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
    if (nt) {
        p.setFont('helvetica', 'bold').setFontSize(7.5).setTextColor(...M);
        tx('TERMS & NOTES', 15, ty);
        p.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(90);
        p.text(p.splitTextToSize(nt, 95), 15, ty + 5);
    }
    if (y > 222) {
        p.addPage();
        y = 20;
    }
    const fy = Math.max(y, 222), im = document.querySelector('#prev .stp'), w = 44, h = w * ((im && im.naturalHeight) || 273) / ((im && im.naturalWidth) || 341);
    try {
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
function sheetUrl() {
    return $('s_url').value.trim() || (typeof SHEET_URL !== 'undefined' ? SHEET_URL : '');
}
function sheet(silent) {
    const url = sheetUrl();
    if (!url) {
        if (!silent)
            toast('Add your Google Sheet link in Shop settings (or config.js)');
        return;
    }
    if (!silent && !ok())
        return;
    const d = data();
    // This is exactly what is sent to the sheet (see Code.gs). Dates go as yyyy-mm-dd.
    const body = {
        invoice: $('no').value, purchaseDate: $('pd').value, warrantyTill: $('wd').value,
        customer: $('cn').value.trim(), phone: $('cp').value, address: $('ca').value,
        items: d.it.map(i => `${i.d} x${i.q} @${i.r}${i.p ? ' (-' + i.p + '%)' : ''}`).join('; '),
        subtotal: d.sub, discount: d.ds, total: d.total, payment: $('pay').value,
        payStatus: d.st, paid: d.adv, due: d.due,
        deliveryStatus: $('dst').value, deliveryDate: $('dd').value
    };
    fetch(url, {
        method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body)
    }).then(() => toast('Sent to Google Sheet ✓')).catch(() => toast('Could not reach Google Sheet'));
}
// "Test connection" button in Shop settings
async function testSheet() {
    const url = sheetUrl();
    if (!url) {
        toast('Paste your Google Sheet link first');
        return;
    }
    try {
        const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'action=ping');
        const j = await r.json();
        toast(j.ok ? 'Connected to Google Sheet ✓' : 'The link answered, but not like Samay Billing');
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
    mkpdf(data()).save(fname());
    markDone();
    sheet(true);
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
    sheet(true);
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
    ['cn', 'cp', 'ca', 'wd'].forEach(i => $(i).value = '');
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
function saveBill() {
    const d = data(), no = $('no').value;
    const b = {
        no, cn: $('cn').value.trim(), cp: $('cp').value, ca: $('ca').value, pd: $('pd').value, wd: $('wd').value, ds: $('ds').value, adv: $('adv').value, st: pst(), dst: $('dst').value, dd: $('dd').value, pay: $('pay').value, nt: $('nt').value, items: d.it.map(i => ({
            d: i.d, q: i.q, r: i.r, p: i.p
        })), total: d.total, ts: Date.now()
    };
    const a = bills().filter(x => x.no !== no);
    a.push(b);
    ls('bills', JSON.stringify(a));
}
// Switches between "New bill" and "Bill history" screens
function tab(n) {
    $('newv').style.display = n === 'new' ? '' : 'none';
    $('hist').style.display = n === 'hist' ? '' : 'none';
    $('t_new').classList.toggle('on', n === 'new');
    $('t_hist').classList.toggle('on', n === 'hist');
    if (n === 'hist')
        renderHist();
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
            return `<div class="bi"><div><b>${esc(b.cn)}</b><div class="hint">${esc(b.no)} · ${fd(b.pd) || '—'}${b.wd ? ' · Warranty till ' + fd(b.wd) : ''} · ${billStatus(b)}</div></div><div class="bt">₹ ${f(b.total)}</div><div class="ba"><button class="ch" data-a="open" data-n="${n}">Open / edit</button><button class="ch" data-a="pdf" data-n="${n}">Download PDF</button><button class="ch" data-a="del" data-n="${n}">Delete</button></div></div>`;
        }).join('');
    }).join('');
}
// Loads an old bill back into the form
function openBill(no) {
    const b = bills().find(x => x.no === no);
    if (!b)
        return;
    $('no').value = b.no;
    $('cn').value = b.cn;
    $('cp').value = b.cp;
    $('ca').value = b.ca;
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
        renderHist();
        toast('Bill deleted');
    }
};
loadCfg();
reset();

