/**
 * Generates a printable prescription HTML page and opens the browser's
 * print dialog pre-configured as "Save as PDF".
 * No external PDF library required — works in every modern browser.
 */

interface PrescriptionItem {
  medicine_name: string
  dosage: string | null
  frequency: string | null
  duration: string | null
  instructions: string | null
}

interface PrintPrescriptionOptions {
  prescription: {
    prescription_date: string
    diagnosis: string | null
    notes: string | null
  }
  patient: { full_name: string; phone: string }
  clinic: { name: string; address: string | null; city: string | null; phone: string | null; registration_number: string | null }
  doctor: { full_name: string | null }
  items: PrescriptionItem[]
}

export function printPrescription(opts: PrintPrescriptionOptions) {
  const { prescription, patient, clinic, doctor, items } = opts

  const rows = items.map((item, i) => `
    <tr class="${i % 2 === 0 ? 'bg-white' : 'bg-gray-50'}">
      <td class="px-3 py-2 font-medium">${i + 1}. ${item.medicine_name}</td>
      <td class="px-3 py-2 text-center">${item.dosage ?? '—'}</td>
      <td class="px-3 py-2 text-center">${item.frequency ?? '—'}</td>
      <td class="px-3 py-2 text-center">${item.duration ?? '—'}</td>
      <td class="px-3 py-2">${item.instructions ?? '—'}</td>
    </tr>
  `).join('')

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <title>Prescription — ${patient.full_name}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 13px; color: #1e293b; padding: 32px; max-width: 800px; margin: auto; }
    .header { border-bottom: 2px solid #0d9488; padding-bottom: 16px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-start; }
    .clinic-name { font-size: 22px; font-weight: 700; color: #0d9488; }
    .clinic-sub { font-size: 12px; color: #64748b; margin-top: 4px; }
    .rx-mark { font-size: 48px; color: #0d9488; font-weight: 300; line-height: 1; }
    .section { margin-bottom: 20px; }
    .section-title { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #94a3b8; font-weight: 600; margin-bottom: 6px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .info-item { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 12px; }
    .info-label { font-size: 10px; color: #94a3b8; }
    .info-value { font-weight: 600; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; }
    th { background: #0d9488; color: white; padding: 10px 12px; text-align: left; font-size: 12px; font-weight: 600; }
    td { padding: 8px 12px; border-bottom: 1px solid #f1f5f9; font-size: 12px; vertical-align: top; }
    .diagnosis { background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 6px; padding: 10px 14px; margin-bottom: 20px; }
    .diagnosis-label { font-size: 10px; color: #0d9488; font-weight: 700; text-transform: uppercase; }
    .footer { margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 16px; display: flex; justify-content: space-between; align-items: flex-end; }
    .signature-box { text-align: center; }
    .signature-line { width: 160px; border-bottom: 1px solid #334155; margin-bottom: 6px; height: 40px; }
    .signature-label { font-size: 10px; color: #64748b; }
    .footer-note { font-size: 10px; color: #94a3b8; }
    @media print {
      body { padding: 16px; }
      @page { size: A4; margin: 1.5cm; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="clinic-name">${clinic.name}</div>
      <div class="clinic-sub">
        ${[clinic.address, clinic.city].filter(Boolean).join(', ')}<br/>
        ${clinic.phone ? `Tel: ${clinic.phone}` : ''}
        ${clinic.registration_number ? ` &nbsp;|&nbsp; Reg: ${clinic.registration_number}` : ''}
      </div>
    </div>
    <div class="rx-mark">℞</div>
  </div>

  ${prescription.diagnosis ? `
  <div class="diagnosis">
    <div class="diagnosis-label">Diagnosis</div>
    <div style="margin-top:4px; font-weight:600">${prescription.diagnosis}</div>
  </div>` : ''}

  <div class="info-grid" style="margin-bottom:20px">
    <div class="info-item">
      <div class="info-label">Patient Name</div>
      <div class="info-value">${patient.full_name}</div>
    </div>
    <div class="info-item">
      <div class="info-label">Phone</div>
      <div class="info-value">${patient.phone}</div>
    </div>
    <div class="info-item">
      <div class="info-label">Date</div>
      <div class="info-value">${new Date(prescription.prescription_date).toLocaleDateString('en-IN', { day:'2-digit', month:'long', year:'numeric' })}</div>
    </div>
    <div class="info-item">
      <div class="info-label">Prescribed by</div>
      <div class="info-value">Dr. ${doctor.full_name ?? 'Doctor'}</div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Medicines</div>
    <table>
      <thead>
        <tr>
          <th>Medicine</th>
          <th style="width:80px;text-align:center">Dosage</th>
          <th style="width:120px;text-align:center">Frequency</th>
          <th style="width:80px;text-align:center">Duration</th>
          <th style="width:140px">Instructions</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  </div>

  ${prescription.notes ? `
  <div class="info-item" style="margin-bottom:20px">
    <div class="info-label">Notes</div>
    <div style="margin-top:4px">${prescription.notes}</div>
  </div>` : ''}

  <div class="footer">
    <div class="footer-note">
      This is a computer-generated prescription.<br/>
      Valid only with doctor's authorisation.
    </div>
    <div class="signature-box">
      <div class="signature-line"></div>
      <div class="signature-label">Dr. ${doctor.full_name ?? 'Doctor'}<br/>Signature &amp; Stamp</div>
    </div>
  </div>
</body>
</html>`

  const win = window.open('', '_blank', 'width=900,height=700')
  if (!win) return
  win.document.write(html)
  win.document.close()
  win.onload = () => {
    setTimeout(() => {
      win.print()
      win.close()
    }, 300)
  }
}
