# WhatsApp Message Templates (`v4` — Rich Emojis, Buttons & PDF Attachments)

All 10 clinic templates use **Utility (`en`)** category, structured emoji spacing, a clean clinic footer (`Dr. Sharmistha Bhattacharyya · Delhi & NCR`), native Meta buttons (`Call Clinic`, `URL`, `Quick Reply`), and **direct PDF Document headers** for:
- `booking_confirmation_v4` (Consultation Slip PDF)
- `payment_receipt_v4` (Payment Receipt PDF)
- `prescription_ready_v4` (Prescription / Combined Visit PDF)
- `report_ready_v4` (Clinical Report PDF)

Zero-downtime fallback: while any `v4` template is pending Meta approval, `src/lib/integrations/whatsapp.ts` automatically sends the already-approved `v1` template (`booking_confirmation`, etc.) so no patient ever misses a notification.

| Template (`v4`) | Legacy Fallback | Header | Buttons |
|---|---|---|---|
| `booking_confirmation_v4` | `booking_confirmation` | **Document (Consultation Slip PDF)** | `Need to Reschedule` (Quick Reply), `Call Clinic`, `Manage Booking` (URL) |
| `payment_instructions_v4` | *(24h fallback)* | Text: `Consultation Fee Details` | `Payment Sent` (Quick Reply), `Call Clinic`, `Visit Website` (URL) |
| `payment_receipt_v4` | `payment_receipt` | **Document (Payment Receipt PDF)** | `Call Clinic`, `Visit Website` (URL) |
| `appointment_reminder_v4` | `appointment_reminder` | Text: `Consultation Reminder` | `Confirm Attendance`, `Need to Reschedule`, `Call Clinic` |
| `appointment_rescheduled_v4` | `appointment_rescheduled` | Text: `Consultation Rescheduled` | `Confirm New Slot`, `Call Clinic`, `View Website` (URL) |
| `appointment_cancelled_v4` | `appointment_cancelled` | Text: `Consultation Cancelled` | `Call Clinic`, `Book New Slot` (URL) |
| `prescription_ready_v4` | `prescription_ready` | **Document (Prescription PDF)** | `I Have a Question`, `Call Clinic`, `Book Follow-Up` (URL) |
| `report_ready_v4` | `report_ready` | **Document (Report PDF)** | `I Have a Question`, `Call Clinic`, `Book Review` (URL) |
| `followup_checkin_v4` | `followup_checkin` | Text: `Post-Consultation Check-In` | `Everything is Clear`, `Have a Question`, `Book Next Visit` (URL) |
| `start_conversation_v1` | *(no fallback)* | Text: `Message from Clinic Desk` | `Hello` (Quick Reply — unlocks 24h window), `Call Clinic` |

## Env Overrides (Optional)
Override any slot name in Vercel Environment Variables if needed:
- `WHATSAPP_TEMPLATE_BOOKING_CONFIRMATION`
- `WHATSAPP_TEMPLATE_PAYMENT_INSTRUCTIONS`
- `WHATSAPP_TEMPLATE_PAYMENT_RECEIPT`
- `WHATSAPP_TEMPLATE_REMINDER`
- `WHATSAPP_TEMPLATE_RESCHEDULED`
- `WHATSAPP_TEMPLATE_CANCELLED`
- `WHATSAPP_TEMPLATE_PRESCRIPTION_READY`
- `WHATSAPP_TEMPLATE_REPORT_READY`
- `WHATSAPP_TEMPLATE_FOLLOWUP`
- `WHATSAPP_TEMPLATE_START_CONVERSATION`
