// Роли сотрудников и что каждой можно.
//   owner  — владелец: всё, включая назначение администраторов и других владельцев;
//   admin  — администратор: меню, заказы, приглашение и удаление официантов;
//   waiter — официант: заказы и отметка «есть / нет в наличии».

export const ROLES = ["owner", "admin", "waiter"] as const;
export type Role = (typeof ROLES)[number];

export function asRole(value: unknown): Role {
  return value === "owner" || value === "admin" ? value : "waiter";
}

export const canEditMenu = (role: Role) => role === "owner" || role === "admin";
export const canManageStaff = (role: Role) => role === "owner" || role === "admin";

// Какие роли может выдать (при приглашении или смене роли) сотрудник с ролью actor
export function assignableRoles(actor: Role): Role[] {
  if (actor === "owner") return ["waiter", "admin", "owner"];
  if (actor === "admin") return ["waiter"];
  return [];
}

// Может ли actor удалить сотрудника / отменить приглашение с ролью target
export function canManageRole(actor: Role, target: Role) {
  return assignableRoles(actor).includes(target);
}

// Может ли конкретный сотрудник управлять другим (менять роль, удалять, задавать пароль).
// Владельцами управляет только тот владелец, который стал владельцем РАНЬШЕ:
// так новый владелец не может понизить или удалить того, кто его назначил.
export type StaffRef = { userId: string; role: Role; ownerSince?: string | null };
export function canManageMember(actor: StaffRef, target: StaffRef) {
  if (actor.userId === target.userId) return false;
  if (target.role !== "owner") return canManageRole(actor.role, target.role);
  if (actor.role !== "owner" || !actor.ownerSince) return false;
  if (!target.ownerSince) return true;
  return new Date(actor.ownerSince).getTime() < new Date(target.ownerSince).getTime();
}

// Имя для списков и заказов: «Ерлан Абаев»
export const fullName = (s: { name?: string | null; last_name?: string | null }) =>
  [s.name, s.last_name].map((x) => (x ?? "").trim()).filter(Boolean).join(" ");
