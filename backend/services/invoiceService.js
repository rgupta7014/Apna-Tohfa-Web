const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

/**
 * Apna Tohfa - Professional Branded PDF Invoice Generator
 * Generates Retail Invoices / Bills of Supply compliant with Indian norms.
 */

// Colors matching Apna Tohfa branding
const COLORS = {
  maroon: '#3b0912',
  maroonDark: '#26050b',
  gold: '#c99831',
  goldDark: '#8a6416',
  goldLight: '#fdf8e8',
  textDark: '#181210',
  textMuted: '#666666',
  borderLight: '#e5e7eb',
  tableHeaderBg: '#3b0912',
  paidGreen: '#15803d',
  paidBg: '#dcfce7'
};

/**
 * Generate invoice PDF as a Buffer
 * @param {Object} order - Full order object
 * @param {Object} settings - Store settings (optional)
 * @returns {Promise<Buffer>}
 */
function generateInvoiceBuffer(order, settings = {}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        margin: 40,
        size: 'A4',
        info: {
          Title: `Invoice - ${order.invoiceNumber || order.orderId}`,
          Author: settings.brandName || 'APNA TOHFA',
          Subject: `Retail Invoice for Order #${order.orderId}`
        }
      });

      const buffers = [];
      doc.on('data', chunk => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', err => reject(err));

      buildInvoiceContent(doc, order, settings);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

function buildInvoiceContent(doc, order, settings = {}) {
  const brandName = settings.brandName || 'APNA TOHFA';
  const brandPhone = settings.phone || '+91 9950263957';
  const brandEmail = settings.email || 'apnatohfa26@gmail.com';
  const brandAddress = settings.address || 'Malviya Nagar, Jaipur, Rajasthan - 302017';
  const website = 'https://apnatohfa.co.in';

  // 1. TOP HEADER & LOGO
  const logoPath = path.join(__dirname, '..', '..', 'assets', 'images', 'logo.png');
  let currentY = 40;

  if (fs.existsSync(logoPath)) {
    try {
      doc.image(logoPath, 40, currentY, { width: 55 });
    } catch (e) {
      // ignore image load error
    }
  }

  // Brand Info (Left)
  doc
    .fontSize(18)
    .font('Helvetica-Bold')
    .fillColor(COLORS.maroon)
    .text(brandName, 105, currentY);

  doc
    .fontSize(8.5)
    .font('Helvetica')
    .fillColor(COLORS.textMuted)
    .text('Premium Festive Hampers & Corporate Gifting', 105, currentY + 22)
    .text(brandAddress, 105, currentY + 34)
    .text(`Phone: ${brandPhone}  |  Email: ${brandEmail}`, 105, currentY + 46)
    .text(`Website: ${website}`, 105, currentY + 58);

  // Document Title & Number (Right)
  doc
    .fontSize(16)
    .font('Helvetica-Bold')
    .fillColor(COLORS.maroon)
    .text('RETAIL INVOICE', 350, currentY, { align: 'right', width: 205 });

  doc
    .fontSize(8)
    .font('Helvetica')
    .fillColor(COLORS.textMuted)
    .text('(Bill of Supply / Retail Cash Memo)', 350, currentY + 20, { align: 'right', width: 205 });

  const invoiceNo = order.invoiceNumber || `INV-${order.orderId.replace(/[^0-9]/g, '') || Date.now()}`;
  const invoiceDate = order.invoiceDate
    ? new Date(order.invoiceDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : new Date(order.datePlaced || Date.now()).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  doc
    .fontSize(9)
    .font('Helvetica-Bold')
    .fillColor(COLORS.textDark)
    .text(`Invoice No: ${invoiceNo}`, 350, currentY + 34, { align: 'right', width: 205 })
    .text(`Order ID: #${order.orderId}`, 350, currentY + 46, { align: 'right', width: 205 })
    .font('Helvetica')
    .fillColor(COLORS.textMuted)
    .text(`Date: ${invoiceDate}`, 350, currentY + 58, { align: 'right', width: 205 });

  // Gold Divider Line
  currentY = 115;
  doc
    .strokeColor(COLORS.gold)
    .lineWidth(2)
    .moveTo(40, currentY)
    .lineTo(555, currentY)
    .stroke();

  // 2. BILL TO & PAYMENT BADGE
  currentY += 15;

  // Bill To (Left Column)
  doc
    .rect(40, currentY, 320, 95)
    .fillColor('#fafafa')
    .strokeColor(COLORS.borderLight)
    .lineWidth(0.8)
    .fillAndStroke();

  doc
    .fontSize(9)
    .font('Helvetica-Bold')
    .fillColor(COLORS.maroon)
    .text('BILLED & DELIVERED TO:', 52, currentY + 10);

  const customer = order.customer || {};
  doc
    .fontSize(9.5)
    .font('Helvetica-Bold')
    .fillColor(COLORS.textDark)
    .text(customer.name || 'Valued Customer', 52, currentY + 25)
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor(COLORS.textMuted)
    .text(`Phone: ${customer.phone || 'N/A'}`, 52, currentY + 39)
    .text(`Email: ${customer.email || 'N/A'}`, 52, currentY + 51)
    .text(`${customer.address || ''}, ${customer.city || ''}, ${customer.state || ''} - ${customer.pincode || ''}`, 52, currentY + 63, { width: 300 });

  // Payment Details (Right Column)
  doc
    .rect(370, currentY, 185, 95)
    .fillColor(COLORS.paidBg)
    .strokeColor(COLORS.paidGreen)
    .lineWidth(1)
    .fillAndStroke();

  doc
    .fontSize(10)
    .font('Helvetica-Bold')
    .fillColor(COLORS.paidGreen)
    .text('✓ PAYMENT CONFIRMED', 380, currentY + 10, { width: 165, align: 'center' });

  doc
    .fontSize(8)
    .font('Helvetica')
    .fillColor(COLORS.textDark)
    .text(`Status: `, 380, currentY + 30, { continued: true })
    .font('Helvetica-Bold')
    .fillColor(COLORS.paidGreen)
    .text('PAID')
    .font('Helvetica')
    .fillColor(COLORS.textDark)
    .text(`Method: ${(order.paymentMethod || 'Razorpay').toUpperCase()}`, 380, currentY + 44)
    .text(`Payment ID:`, 380, currentY + 58)
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .text(order.razorpayPaymentId || 'Direct / UPI', 380, currentY + 70, { width: 165 });

  // 3. ITEMS TABLE
  currentY += 115;

  // Table Header
  doc
    .rect(40, currentY, 515, 22)
    .fillColor(COLORS.tableHeaderBg)
    .fill();

  doc
    .fontSize(8.5)
    .font('Helvetica-Bold')
    .fillColor('#ffffff')
    .text('SR.', 50, currentY + 6, { width: 25 })
    .text('ITEM DESCRIPTION', 80, currentY + 6, { width: 270 })
    .text('PRICE', 355, currentY + 6, { width: 50, align: 'right' })
    .text('QTY', 415, currentY + 6, { width: 40, align: 'center' })
    .text('TOTAL', 465, currentY + 6, { width: 80, align: 'right' });

  currentY += 22;
  const items = Array.isArray(order.items) && order.items.length > 0 ? order.items : [];

  items.forEach((item, index) => {
    const isEven = index % 2 === 0;
    const rowHeight = item.customJars && item.customJars.length > 0 ? 32 : 24;

    doc
      .rect(40, currentY, 515, rowHeight)
      .fillColor(isEven ? '#ffffff' : '#fcfcfc')
      .strokeColor(COLORS.borderLight)
      .lineWidth(0.5)
      .fillAndStroke();

    doc
      .fontSize(8.5)
      .font('Helvetica')
      .fillColor(COLORS.textDark)
      .text(String(index + 1), 50, currentY + 7, { width: 25 })
      .font('Helvetica-Bold')
      .text(item.name || 'Gift Hamper', 80, currentY + 7, { width: 270 });

    if (item.customJars && item.customJars.length > 0) {
      doc
        .fontSize(7)
        .font('Helvetica-Oblique')
        .fillColor(COLORS.textMuted)
        .text(`Custom Jars: ${item.customJars.join(', ')}`, 80, currentY + 19, { width: 270 });
    }

    const price = Number(item.price) || 0;
    const qty = Number(item.quantity) || 1;
    const total = price * qty;

    doc
      .fontSize(8.5)
      .font('Helvetica')
      .fillColor(COLORS.textDark)
      .text(`INR ${price.toFixed(2)}`, 355, currentY + 7, { width: 50, align: 'right' })
      .text(String(qty), 415, currentY + 7, { width: 40, align: 'center' })
      .font('Helvetica-Bold')
      .text(`INR ${total.toFixed(2)}`, 465, currentY + 7, { width: 80, align: 'right' });

    currentY += rowHeight;
  });

  // 4. TOTALS & SUMMARY
  currentY += 10;
  const subtotal = Number(order.subtotal) || 0;
  const shipping = Number(order.shipping) || 0;
  const discount = Number(order.discount) || 0;
  const grandTotal = Number(order.grandTotal) || (subtotal + shipping - discount);

  // Left side note: Gift note or festive message
  const notesX = 40;
  const totalsX = 350;

  if (customer.giftMessage) {
    doc
      .rect(notesX, currentY, 280, 55)
      .fillColor(COLORS.goldLight)
      .strokeColor(COLORS.gold)
      .lineWidth(0.8)
      .fillAndStroke();

    doc
      .fontSize(7.5)
      .font('Helvetica-Bold')
      .fillColor(COLORS.goldDark)
      .text('FESTIVE GREETING NOTE INCLUDED WITH HAMPER:', notesX + 10, currentY + 8)
      .font('Helvetica-Oblique')
      .fontSize(8)
      .fillColor(COLORS.textDark)
      .text(`"${customer.giftMessage}"`, notesX + 10, currentY + 22, { width: 260 });
  }

  // Right side totals table
  const totals = [
    { label: 'Subtotal:', value: `INR ${subtotal.toFixed(2)}` },
    { label: 'Shipping & Festive Handling:', value: shipping === 0 ? 'FREE' : `INR ${shipping.toFixed(2)}` },
  ];

  if (discount > 0) {
    totals.push({ label: `Discount (${order.couponApplied || 'Coupon'}):`, value: `-INR ${discount.toFixed(2)}` });
  }

  totals.push({ label: 'Applicable Taxes (Integrated):', value: 'INR 0.00' });
  totals.push({ label: 'FINAL GRAND TOTAL:', value: `INR ${grandTotal.toFixed(2)}`, isGrand: true });

  let totalsY = currentY;
  totals.forEach(row => {
    if (row.isGrand) {
      doc
        .rect(totalsX, totalsY - 2, 205, 22)
        .fillColor(COLORS.maroon)
        .fill();

      doc
        .fontSize(9.5)
        .font('Helvetica-Bold')
        .fillColor('#ffffff')
        .text(row.label, totalsX + 8, totalsY + 4)
        .text(row.value, totalsX + 100, totalsY + 4, { width: 95, align: 'right' });
      totalsY += 24;
    } else {
      doc
        .fontSize(8.5)
        .font('Helvetica')
        .fillColor(COLORS.textMuted)
        .text(row.label, totalsX + 8, totalsY)
        .font('Helvetica-Bold')
        .fillColor(COLORS.textDark)
        .text(row.value, totalsX + 100, totalsY, { width: 95, align: 'right' });
      totalsY += 16;
    }
  });

  // 5. LEGAL & FOOTER NOTICE
  const footerY = 700;

  doc
    .strokeColor(COLORS.borderLight)
    .lineWidth(0.8)
    .moveTo(40, footerY)
    .lineTo(555, footerY)
    .stroke();

  doc
    .fontSize(7.5)
    .font('Helvetica')
    .fillColor(COLORS.textMuted)
    .text(
      'Tax & Legal Declaration: This is an authentic computer-generated Retail Invoice / Bill of Supply for decorative & gifting merchandise. ' +
      'No physical signature required under Information Technology Act, 2000. ' +
      'Handcrafted with love by Apna Tohfa. For support or corporate orders, reach us at apnatohfa26@gmail.com.',
      40,
      footerY + 10,
      { width: 515, align: 'center', lineGap: 2 }
    );

  doc
    .fontSize(9)
    .font('Helvetica-Bold')
    .fillColor(COLORS.maroon)
    .text('Apno Ke Liye, Dil Se. ✨ Happy Celebrations!', 40, footerY + 44, { width: 515, align: 'center' });
}

module.exports = {
  generateInvoiceBuffer
};
