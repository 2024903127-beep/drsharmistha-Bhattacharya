# WhatsApp message templates (submit in Meta Business Manager)

WhatsApp only lets a business start a conversation outside the 24-hour customer chat window using an **APPROVED** template. Create these 8 in **WhatsApp Manager → Message templates**, category **Utility**, language **English (`en`)**.
- Template names must match exactly (or override any name using `WHATSAPP_TEMPLATE_*` in Vercel Environment Variables).
- For `prescription_ready`, `report_ready`, and `payment_receipt`, set **Header = Media → Document (PDF)** so Meta delivers the **actual PDF file directly as an attachment** 24/7 (even if the patient has not messaged first)!

| Name | Header | Body text | Button |
|---|---|---|---|
| `booking_confirmation` | none | Hello {{1}}, your online consultation for {{2}} with Dr. Sharmistha Bhattacharyya is confirmed for {{3}} at {{4}} (IST). Google Meet link: {{5}}. Please join 5 minutes early. | none |
| `payment_receipt` | **Document (PDF)** | Hello {{1}}, we have received your payment of Rs. {{2}}. Please find your receipt ({{3}}) attached above. | none |
| `appointment_reminder` | none | Hello {{1}}, a reminder of your consultation with Dr. Sharmistha Bhattacharyya on {{2}} at {{3}} (IST). Google Meet link: {{4}}. Please contact us if you need to reschedule. | none |
| `appointment_rescheduled` | none | Hello {{1}}, your consultation with Dr. Sharmistha Bhattacharyya has been moved to {{2}} at {{3}} (IST). Google Meet link: {{4}}. Please contact us if you need any help. | none |
| `appointment_cancelled` | none | Hello {{1}}, your consultation on {{2}} has been cancelled. Please contact us to book a new time. | none |
| `prescription_ready` | **Document (PDF)** | Hello {{1}}, please find your prescription from Dr. Sharmistha Bhattacharyya attached above. Reply here if you have any questions. | none |
| `report_ready` | **Document (PDF)** | Hello {{1}}, please find your clinical report from Dr. Sharmistha Bhattacharyya's clinic attached above. | none |
| `followup_checkin` | none | Hello {{1}}, thank you for consulting with Dr. Sharmistha Bhattacharyya. If you have any questions about your plan, reply to this message or call +91 96672 07009. | none |

Notes
- **Direct PDF attachment vs link:** When a Media-Header template is approved in Meta, patients receive the **PDF file directly** at any time (even outside 24 hours). Inside a 24-hour chat window, the app also attaches the PDF file directly even if the Meta template hasn't been approved yet.
- For photo prescriptions uploaded as JPG/PNG, note Meta Media Header `Document` templates accept PDFs while 24h fallback attaches images directly; the email notification also attaches the PDF/image alongside a 30-day backup link.
- Variables in `{{ }}` cannot be empty. The app sends text such as `"shared before your consultation"` when no Meet link exists yet.
- If your Meta Business Manager uses different template names, override any slot in Vercel Environment Variables (`WHATSAPP_TEMPLATE_BOOKING_CONFIRMATION`, `WHATSAPP_TEMPLATE_PAYMENT_RECEIPT`, `WHATSAPP_TEMPLATE_REMINDER`, `WHATSAPP_TEMPLATE_RESCHEDULED`, `WHATSAPP_TEMPLATE_CANCELLED`, `WHATSAPP_TEMPLATE_PRESCRIPTION_READY`, `WHATSAPP_TEMPLATE_REPORT_READY`, `WHATSAPP_TEMPLATE_FOLLOWUP`).
