import type { Role } from "./auth";

export type Module = "dashboard" | "schedule" | "appointments" | "patients" | "consultation" | "leads" | "messages" | "billing" | "content" | "team" | "settings" | "audit";

export const modules: { mod: Module; label: string; href: string }[] = [
  { mod: "dashboard", label: "Dashboard", href: "/staff/dashboard" },
  { mod: "schedule", label: "Schedule", href: "/staff/schedule" },
  { mod: "appointments", label: "Appointments", href: "/staff/appointments" },
  { mod: "consultation", label: "Consultation room", href: "/staff/consultation" },
  { mod: "patients", label: "Patients", href: "/staff/patients" },
  { mod: "leads", label: "Enquiries", href: "/staff/leads" },
  { mod: "messages", label: "WhatsApp Inbox", href: "/staff/messages" },
  { mod: "billing", label: "Billing", href: "/staff/billing" },
  { mod: "team", label: "Team and roles", href: "/staff/team" },
  { mod: "settings", label: "Clinical templates", href: "/staff/settings" },
  { mod: "audit", label: "Audit log", href: "/staff/audit" },
];

const all = modules.map((m) => m.mod);
// Dr. Sharmistha signs in as "admin": every module, including the doctor tools.
export const access: Record<Role, Module[]> = {
  admin: all,
  doctor: ["dashboard", "schedule", "appointments", "consultation", "patients", "messages", "settings"],
  receptionist: ["dashboard", "schedule", "appointments", "patients", "leads", "messages", "billing"],
  coordinator: ["dashboard", "schedule", "appointments", "patients", "leads", "messages"],
};
export const can = (role: Role, mod: Module) => access[role].includes(mod);
