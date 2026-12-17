import { jsPDF } from 'jspdf';
import type { FeeReceipt, Payslip } from '../types/gym';
import { formatCurrency, formatShortDate, formatTimeOnly } from './gymLogic';

export type ReceiptPrintFormat = 'a4' | 'thermal';

function drawGymQuotsBadge(doc: jsPDF, x: number, y: number, size: number): void {
  // Electric lime square mark with dumbbell bar lines
  doc.setFillColor(184, 255, 59); // #B8FF3B
  doc.roundedRect(x, y, size, size, 1.5, 1.5, 'F');
  doc.setDrawColor(9, 11, 14);
  doc.setLineWidth(size * 0.11);
  const cy = y + size / 2;
  doc.line(x + size * 0.28, y + size * 0.28, x + size * 0.28, y + size * 0.72);
  doc.line(x + size * 0.72, y + size * 0.28, x + size * 0.72, y + size * 0.72);
  doc.line(x + size * 0.17, y + size * 0.36, x + size * 0.17, y + size * 0.64);
  doc.line(x + size * 0.83, y + size * 0.36, x + size * 0.83, y + size * 0.64);
  doc.line(x + size * 0.28, cy, x + size * 0.72, cy);
}

export function downloadFeeReceiptPdf(
  receipt: FeeReceipt,
  gymName: string,
  format: ReceiptPrintFormat = 'a4'
): void {
  const coverageText = `${formatShortDate(receipt.coverageStart)} - ${formatShortDate(receipt.coverageEnd)}`;
  const dateText = `${formatShortDate(receipt.paidAt)} · ${formatTimeOnly(receipt.paidAt)}`;

  if (format === 'thermal') {
    // 80mm thermal slip (~200mm height)
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [80, 196],
    });

    const pageW = 80;
    const margin = 5;
    let y = 8;

    // Header bar
    doc.setFillColor(9, 11, 14);
    doc.rect(0, 0, pageW, 24, 'F');
    drawGymQuotsBadge(doc, margin, 5, 8);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('GymQuots', margin + 10.5, 10.5);

    doc.setTextColor(184, 255, 59);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(gymName, margin + 10.5, 15.2);

    doc.setTextColor(200, 200, 208);
    doc.setFontSize(6.5);
    doc.text('Powered by GoMet Digital Marketing Agency', margin, 21.2);

    y = 31;
    doc.setTextColor(9, 11, 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('OFFICIAL FEE RECEIPT', pageW / 2, y, { align: 'center' });

    y += 5;
    doc.setFont('courier', 'bold');
    doc.setFontSize(9);
    doc.text(receipt.receiptNo, pageW / 2, y, { align: 'center' });

    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(82, 82, 91);
    doc.text(dateText, pageW / 2, y, { align: 'center' });

    y += 4;
    doc.setDrawColor(212, 212, 216);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(margin, y, pageW - margin, y);
    doc.setLineDashPattern([], 0);

    const drawRow = (label: string, value: string, bold = false) => {
      y += 5.2;
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(8);
      doc.setTextColor(82, 82, 91);
      doc.text(label, margin, y);
      doc.setTextColor(9, 11, 14);
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      const lines = doc.splitTextToSize(value, 42) as string[];
      doc.text(lines, pageW - margin, y, { align: 'right' });
      if (lines.length > 1) {
        y += (lines.length - 1) * 3.8;
      }
    };

    drawRow('Member Name', receipt.memberName, true);
    drawRow('Member ID', receipt.memberCode);
    drawRow('Phone', receipt.memberPhone || 'N/A');
    drawRow('Plan', receipt.plan);
    drawRow('Coverage Dates', coverageText);
    drawRow('Payment Method', receipt.paymentMethod);

    y += 4;
    doc.setDrawColor(212, 212, 216);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(margin, y, pageW - margin, y);
    doc.setLineDashPattern([], 0);

    drawRow('Standard Fee', formatCurrency(receipt.standardFee));
    drawRow('Discount', `-${formatCurrency(receipt.discount)}`);
    drawRow('Amount Paid', formatCurrency(receipt.totalAmount), true);
    drawRow('Balance Due', formatCurrency(receipt.balanceDue), receipt.balanceDue > 0);

    y += 6;
    doc.setFillColor(244, 244, 245);
    doc.roundedRect(margin, y, pageW - margin * 2, 13, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(9, 11, 14);
    doc.text('PAID IN FULL / RECEIVED', margin + 3, y + 5.5);
    doc.setFont('courier', 'bold');
    doc.text(formatCurrency(receipt.totalAmount), pageW - margin - 3, y + 5.5, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(82, 82, 91);
    doc.text(`Issued by: ${receipt.issuedBy}`, margin + 3, y + 10.2);

    if (receipt.notes) {
      y += 18;
      doc.setFontSize(7.5);
      doc.text(`Note: ${receipt.notes}`, margin, y, { maxWidth: pageW - margin * 2 });
    }

    y += 18;
    doc.setDrawColor(228, 228, 231);
    doc.line(margin, y, pageW - margin, y);
    y += 4.5;
    doc.setFontSize(6.5);
    doc.setTextColor(113, 113, 122);
    doc.text('Thank you for training with GymQuots!', pageW / 2, y, { align: 'center' });
    y += 3.8;
    doc.text('Powered by GoMet Digital Marketing Agency', pageW / 2, y, { align: 'center' });

    doc.save(`${receipt.receiptNo}-80mm.pdf`);
    return;
  }

  // Standard A4 Invoice / Receipt PDF
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const margin = 18;

  // Dark Athletic Header Band
  doc.setFillColor(9, 11, 14);
  doc.rect(0, 0, pageW, 42, 'F');
  doc.setFillColor(184, 255, 59);
  doc.rect(0, 0, pageW, 3, 'F');

  drawGymQuotsBadge(doc, margin, 11, 13);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('GymQuots', margin + 17, 18.5);

  doc.setTextColor(184, 255, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(gymName, margin + 17, 24.5);

  doc.setTextColor(161, 161, 170);
  doc.setFontSize(8.5);
  doc.text('Powered by GoMet Digital Marketing Agency', margin + 17, 30.5);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('OFFICIAL FEE SLIP', pageW - margin, 17, { align: 'right' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(184, 255, 59);
  doc.text(receipt.receiptNo, pageW - margin, 24, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(212, 212, 216);
  doc.text(dateText, pageW - margin, 30, { align: 'right' });

  // Member & Plan Summary Cards
  let y = 54;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(margin, y, 84, 34, 2, 2, 'FD');
  doc.roundedRect(margin + 90, y, 84, 34, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text('BILLED TO MEMBER', margin + 5, y + 7);
  doc.text('PLAN & COVERAGE', margin + 95, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(9, 11, 14);
  doc.text(receipt.memberName, margin + 5, y + 14.5);
  doc.text(receipt.plan, margin + 95, y + 14.5);

  doc.setFont('courier', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(63, 63, 70);
  doc.text(`Member ID: ${receipt.memberCode}`, margin + 5, y + 21.5);
  doc.text(`Phone: ${receipt.memberPhone || 'Not provided'}`, margin + 5, y + 27.5);

  doc.setFont('helvetica', 'normal');
  doc.text(`Coverage: ${coverageText}`, margin + 95, y + 21.5);
  doc.text(`Method: ${receipt.paymentMethod}`, margin + 95, y + 27.5);

  // Payment Breakdown Table
  y += 46;
  doc.setFillColor(244, 244, 245);
  doc.rect(margin, y, pageW - margin * 2, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(63, 63, 70);
  doc.text('FEE DESCRIPTION', margin + 4, y + 6.6);
  doc.text('AMOUNT', pageW - margin - 4, y + 6.6, { align: 'right' });

  const tableRows: Array<{ label: string; value: string; highlight?: 'green' | 'amber' }> = [
    { label: `Membership Plan (${receipt.plan}) — Standard Fee`, value: formatCurrency(receipt.standardFee) },
    { label: 'Coverage Period', value: coverageText },
    { label: 'Member Discount Applied', value: `-${formatCurrency(receipt.discount)}` },
    { label: `Amount Paid (${receipt.paymentMethod})`, value: formatCurrency(receipt.totalAmount), highlight: 'green' },
    { label: 'Remaining Balance Due', value: formatCurrency(receipt.balanceDue), highlight: receipt.balanceDue > 0 ? 'amber' : undefined },
  ];

  y += 10;
  for (const row of tableRows) {
    doc.setDrawColor(228, 228, 231);
    doc.line(margin, y + 11, pageW - margin, y + 11);
    doc.setFont('helvetica', row.highlight ? 'bold' : 'normal');
    doc.setFontSize(10);
    doc.setTextColor(39, 39, 42);
    doc.text(row.label, margin + 4, y + 7.2);

    if (row.highlight === 'green') {
      doc.setTextColor(22, 163, 74);
    } else if (row.highlight === 'amber') {
      doc.setTextColor(217, 119, 6);
    } else {
      doc.setTextColor(9, 11, 14);
    }
    doc.setFont('courier', 'bold');
    doc.text(row.value, pageW - margin - 4, y + 7.2, { align: 'right' });
    y += 11;
  }

  // Highlighted Paid Summary Banner
  y += 8;
  doc.setFillColor(9, 11, 14);
  doc.roundedRect(margin, y, pageW - margin * 2, 18, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text('TOTAL AMOUNT RECEIVED', margin + 6, y + 11);
  doc.setFont('courier', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(184, 255, 59);
  doc.text(formatCurrency(receipt.totalAmount), pageW - margin - 6, y + 11.4, { align: 'right' });

  y += 28;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  doc.text(`Issued By: ${receipt.issuedBy}`, margin, y);
  doc.text(`Period Label: ${receipt.periodLabel}`, margin, y + 6);
  if (receipt.notes) {
    doc.text(`Notes: ${receipt.notes}`, margin, y + 12, { maxWidth: pageW - margin * 2 });
  }

  // Footer
  doc.setDrawColor(228, 228, 231);
  doc.line(margin, 272, pageW - margin, 272);
  doc.setFontSize(8.5);
  doc.setTextColor(113, 113, 122);
  doc.text('GymQuots — Powered by GoMet Digital Marketing Agency', pageW / 2, 280, {
    align: 'center',
  });

  doc.save(`${receipt.receiptNo}-a4.pdf`);
}

export function downloadPayslipPdf(payslip: Payslip, gymName: string): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const margin = 18;

  // Header Band
  doc.setFillColor(9, 11, 14);
  doc.rect(0, 0, pageW, 42, 'F');
  doc.setFillColor(184, 255, 59);
  doc.rect(0, 0, pageW, 3, 'F');

  drawGymQuotsBadge(doc, margin, 11, 13);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('GymQuots', margin + 17, 18.5);

  doc.setTextColor(184, 255, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(gymName, margin + 17, 24.5);

  doc.setTextColor(161, 161, 170);
  doc.setFontSize(8.5);
  doc.text('Powered by GoMet Digital Marketing Agency', margin + 17, 30.5);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('MONTHLY STAFF PAYSLIP', pageW - margin, 17, { align: 'right' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(184, 255, 59);
  doc.text(payslip.payslipNo, pageW - margin, 24, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(212, 212, 216);
  doc.text(`Pay Period: ${payslip.monthLabel}`, pageW - margin, 30, { align: 'right' });

  // Staff Info Box
  let y = 54;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(margin, y, 84, 34, 2, 2, 'FD');
  doc.roundedRect(margin + 90, y, 84, 34, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text('EMPLOYEE DETAILS', margin + 5, y + 7);
  doc.text('PAYOUT STATUS', margin + 95, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(9, 11, 14);
  doc.text(payslip.staffName, margin + 5, y + 14.5);
  doc.text(payslip.status.toUpperCase(), margin + 95, y + 14.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(63, 63, 70);
  doc.text(`${payslip.staffCode || 'STF'} · ${payslip.role}`, margin + 5, y + 21.5);
  doc.text(`Phone: ${payslip.staffPhone || 'On file'}`, margin + 5, y + 27.5);

  doc.text(`Generated: ${formatShortDate(payslip.generatedAt)}`, margin + 95, y + 21.5);
  doc.text(
    payslip.paidAt ? `Paid On: ${formatShortDate(payslip.paidAt)}` : 'Payment Pending',
    margin + 95,
    y + 27.5
  );

  // Earnings & Deductions Table
  y += 46;
  doc.setFillColor(244, 244, 245);
  doc.rect(margin, y, pageW - margin * 2, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(63, 63, 70);
  doc.text('EARNINGS & DEDUCTIONS', margin + 4, y + 6.6);
  doc.text('AMOUNT', pageW - margin - 4, y + 6.6, { align: 'right' });

  const rateText =
    payslip.sessionRate > 0
      ? ` (${payslip.sessionsCompleted} sessions × ${formatCurrency(payslip.sessionRate)})`
      : ` (${payslip.sessionsCompleted} sessions)`;

  const rows: Array<{ label: string; value: string; color?: [number, number, number] }> = [
    { label: 'Base Monthly Salary', value: formatCurrency(payslip.baseSalary) },
    { label: `PT Session Commissions${rateText}`, value: `+${formatCurrency(payslip.sessionCommission)}` },
    { label: 'Performance Bonuses', value: `+${formatCurrency(payslip.bonus)}`, color: [22, 163, 74] },
    { label: 'Deductions & Advances', value: `-${formatCurrency(payslip.deductions)}`, color: [220, 38, 38] },
  ];

  y += 10;
  for (const row of rows) {
    doc.setDrawColor(228, 228, 231);
    doc.line(margin, y + 11.5, pageW - margin, y + 11.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(39, 39, 42);
    doc.text(row.label, margin + 4, y + 7.5);
    if (row.color) {
      doc.setTextColor(row.color[0], row.color[1], row.color[2]);
    } else {
      doc.setTextColor(9, 11, 14);
    }
    doc.setFont('courier', 'bold');
    doc.text(row.value, pageW - margin - 4, y + 7.5, { align: 'right' });
    y += 11.5;
  }

  // Net Pay Banner
  y += 10;
  doc.setFillColor(9, 11, 14);
  doc.roundedRect(margin, y, pageW - margin * 2, 19, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text('NET PAYABLE SALARY', margin + 6, y + 11.5);
  doc.setFont('courier', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(184, 255, 59);
  doc.text(formatCurrency(payslip.netPay), pageW - margin - 6, y + 12, { align: 'right' });

  if (payslip.notes) {
    y += 28;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(82, 82, 91);
    doc.text(`Payroll Notes: ${payslip.notes}`, margin, y, { maxWidth: pageW - margin * 2 });
  }

  // Signature & Agency Credit Footer
  doc.setDrawColor(212, 212, 216);
  doc.line(margin, 245, margin + 60, 245);
  doc.line(pageW - margin - 60, 245, pageW - margin, 245);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text('Authorized Gym Manager', margin, 251);
  doc.text('Employee Signature', pageW - margin - 60, 251);

  doc.setDrawColor(228, 228, 231);
  doc.line(margin, 272, pageW - margin, 272);
  doc.setFontSize(8.5);
  doc.setTextColor(113, 113, 122);
  doc.text('GymQuots — Powered by GoMet Digital Marketing Agency', pageW / 2, 280, {
    align: 'center',
  });

  doc.save(`${payslip.payslipNo}.pdf`);
}
