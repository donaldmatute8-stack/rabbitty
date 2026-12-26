"use client";

import { useState } from "react";
import { trpc } from "../../../lib/trpc-client";
import { Card, Badge, Button, Dialog, Input, Select, toast } from "@rabbitty/ui";
import { Plus, Pencil, Trash2, Users, Shield, Crown, UtensilsCrossed, CreditCard, User, Hash, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@rabbitty/ui";
import { TeamTabs } from "../../../components/TeamTabs";

const roleOptions = [
  { value: "WAITER", label: "Mesero" },
  { value: "CASHIER", label: "Cajero" },
  { value: "MANAGER", label: "Gerente" },
  { value: "ADMIN", label: "Admin" },
];

const roleConfig: Record<string, { label: string; icon: any; color: string; bg: string; badge: "default" | "secondary" | "success" | "warning" | "danger" }> = {
  ADMIN:   { label: "Admin",   icon: Crown,           color: "text-red-400",    bg: "bg-red-500/10 border-red-500/20",     badge: "danger" },
  MANAGER: { label: "Gerente", icon: Shield,           color: "text-amber-400",  bg: "bg-amber-500/10 border-amber-500/20", badge: "warning" },
  CASHIER: { label: "Cajero",  icon: CreditCard,       color: "text-blue-400",   bg: "bg-blue-500/10 border-blue-500/20",   badge: "secondary" },
  WAITER:  { label: "Mesero",  icon: UtensilsCrossed,  color: "text-gray-400",   bg: "bg-gray-500/10 border-gray-500/20",   badge: "default" },
};

type StaffForm = { name: string; email: string; role: string; pinCode: string; hourlyRate: string; commissionPct: string; isActive: boolean };
const defaultForm: StaffForm = { name: "", email: "", role: "WAITER", pinCode: "", hourlyRate: "", commissionPct: "", isActive: true };

// Random avatar bg from user name
function getAvatarColor(name: string) {
  const colors = ["from-pink-500 to-rose-500","from-violet-500 to-purple-500","from-blue-500 to-cyan-500","from-emerald-500 to-teal-500","from-amber-500 to-yellow-500","from-orange-500 to-red-500"];
  const idx = name.charCodeAt(0) % colors.length;
  return colors[idx];
}

export default function StaffPage() {
  const utils = trpc.useUtils();
  const { data: staff } = trpc.staff.getStaff.useQuery({});
  const createStaff = trpc.staff.createStaff.useMutation({ onSuccess: () => { utils.staff.getStaff.invalidate(); toast.success("Personal creado"); setDialog(null); }, onError: (e) => toast.error(e.message) });
  const updateStaff = trpc.staff.updateStaff.useMutation({ onSuccess: () => { utils.staff.getStaff.invalidate(); toast.success("Personal actualizado"); setDialog(null); }, onError: (e) => toast.error(e.message) });
  const deleteStaff = trpc.staff.deleteStaff.useMutation({ onSuccess: () => { utils.staff.getStaff.invalidate(); toast.success("Personal eliminado"); setDelete(null); }, onError: (e) => toast.error(e.message) });

  const [dialog, setDialog] = useState<{ mode: "create" | "edit"; id?: string } | null>(null);
  const [form, setForm] = useState<StaffForm>(defaultForm);
  const [delete_, setDelete] = useState<{ id: string; name: string } | null>(null);
  const [filterRole, setFilterRole] = useState<string>("ALL");
  const [showGuide, setShowGuide] = useState(false);

  const openEdit = (m: NonNullable<typeof staff>[number]) => {
    setForm({ name: m.name, email: m.email, role: m.role, pinCode: "", hourlyRate: String((m as { hourlyRate?: number }).hourlyRate ?? ""), commissionPct: String((m as { commissionPct?: number }).commissionPct ?? ""), isActive: m.isActive !== false });
    setDialog({ mode: "edit", id: m.id });
  };

  const save = () => {
    if (dialog?.mode === "create") {
      createStaff.mutate({ name: form.name, email: form.email, role: form.role as any, pinCode: form.pinCode || undefined });
    } else if (dialog?.id) {
      updateStaff.mutate({
        id: dialog.id,
        name: form.name,
        email: form.email,
        role: form.role as any,
        hourlyRate: form.hourlyRate ? Number(form.hourlyRate) : 0,
        commissionPct: form.commissionPct ? Number(form.commissionPct) : 0,
        isActive: form.isActive,
        // Solo se manda si escribieron uno nuevo (vacío = no tocarlo).
        pinCode: form.pinCode ? form.pinCode : undefined,
      });
    }
  };

  const filtered = filterRole === "ALL" ? (staff ?? []) : (staff ?? []).filter(m => m.role === filterRole);
  const roleGroups = Object.entries(roleConfig).map(([role, cfg]) => ({
    role, cfg, count: (staff ?? []).filter(m => m.role === role).length
  }));

  return (
    <div className="adm-page pb-10">
      <TeamTabs />
      {/* Header */}
      <section className="adm-hero">
        <div>
          <span className="adm-eyebrow">
            <Users className="h-3.5 w-3.5" /> Equipo
          </span>
          <h1>Personal & Roles</h1>
          <p>Gestiona empleados, credenciales PIN y permisos por rol.</p>
        </div>
        <div className="adm-hero-side">
          <a href="/academy?guide=empleados-roles" className="adm-btn">Guía de empleados</a>
          <Button onClick={() => { setForm(defaultForm); setDialog({ mode: "create" }); }}>
            <Plus className="h-4 w-4" /> Agregar Empleado
          </Button>
        </div>
      </section>

      {/* Cómo se opera (colapsado por defecto; disponible si se requiere) */}
      <section className="adm-card adm-card-pad">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="adm-card-title">¿Cómo se opera?</h2>
            <p className="adm-card-sub">Guía rápida de alta de empleado, terminal y apertura de turno.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="adm-btn"
            aria-expanded={showGuide}
          >
            {showGuide ? "Ocultar guía" : "Ver guía"}
            {showGuide ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
        {showGuide && (
          <div className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-[12px]">
            <div className="rounded-xl border p-3.5" style={{ borderColor: "var(--adm-border)", background: "var(--adm-surface-2)" }}>
              <p className="m-0 font-bold text-white">1. Da de alta a la persona</p>
              <p className="m-0 mt-1" style={{ color: "var(--adm-text-2)" }}>Nombre, correo, rol y un PIN de 4 dígitos. El PIN es personal: no se repite entre empleados.</p>
            </div>
            <div className="rounded-xl border p-3.5" style={{ borderColor: "var(--adm-border)", background: "var(--adm-surface-2)" }}>
              <p className="m-0 font-bold text-white">2. Vincula la terminal</p>
              <p className="m-0 mt-1" style={{ color: "var(--adm-text-2)" }}>En el dispositivo (iPad/Mac/celular) entra a <span className="font-mono">/pos/link</span> con la cuenta del negocio y ponle nombre: “Caja 1”.</p>
            </div>
            <div className="rounded-xl border p-3.5" style={{ borderColor: "var(--adm-border)", background: "var(--adm-surface-2)" }}>
              <p className="m-0 font-bold text-white">3. El cajero abre turno</p>
              <p className="m-0 mt-1" style={{ color: "var(--adm-text-2)" }}>En el POS elige su nombre y teclea su PIN. Sin turno no puede cobrar ni anular.</p>
            </div>
            <div className="rounded-xl border p-3.5" style={{ borderColor: "var(--adm-border)", background: "var(--adm-surface-2)" }}>
              <p className="m-0 font-bold text-white">4. Control desde Ajustes</p>
              <p className="m-0 mt-1" style={{ color: "var(--adm-text-2)" }}>Ajustes → Terminales: tipo (Caja/Comandero/KDS), estación, cerrar turno y revocar el dispositivo.</p>
            </div>
        </div>
            <div className="flex flex-wrap gap-3 text-[11px] font-bold">
              <a href="/settings/terminals" className="text-cyan-300 underline">Abrir Ajustes → Terminales</a>
              <a href="/academy?guide=empleados-roles" className="text-cyan-300 underline">Guías y Academy</a>
            </div>
          </div>
        )}
      </section>

      {/* Filtro por rol */}
      <section className="adm-role-grid" aria-label="Filtrar por rol">
        {roleGroups.map(({ role, cfg, count }) => {
          const Icon = cfg.icon;
          const active = filterRole === role;
          return (
            <button
              key={role}
              type="button"
              onClick={() => setFilterRole(active ? "ALL" : role)}
              className={cn("adm-role-card", active && "is-active")}
              aria-pressed={active}
            >
              <div className="adm-role-card-head">
                <span>{cfg.label}</span>
                <Icon className="h-4 w-4" />
              </div>
              <strong>{count}</strong>
              <small>{active ? "Filtro activo · clic para ver todos" : "Clic para filtrar"}</small>
            </button>
          );
        })}
      </section>

      {filterRole !== "ALL" && (
        <div className="flex items-center justify-between">
          <p className="m-0 text-xs" style={{ color: "var(--adm-text-3)" }}>
            Mostrando {filtered.length} empleados con rol {roleConfig[filterRole]?.label ?? filterRole}
          </p>
          <button type="button" onClick={() => setFilterRole("ALL")} className="adm-btn is-ghost">Ver todos</button>
        </div>
      )}

      {/* Empleados */}
      {filtered.length === 0 ? (
        <div className="adm-card adm-empty">
          <User className="h-7 w-7" />
          <p className="m-0 font-bold" style={{ color: "var(--adm-text)" }}>Sin empleados para mostrar</p>
          <p className="m-0">Agrega tu primer empleado con el botón “Agregar Empleado”.</p>
        </div>
      ) : (
        <section className="adm-staff-grid">
          {filtered.map((member) => {
            const cfg = roleConfig[member.role] ?? roleConfig.WAITER;
            const Icon = cfg.icon;
            const avatarGrad = getAvatarColor(member.name);
            const initials = member.name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
            return (
              <article key={member.id} className="adm-staff-card">
                <div className="adm-staff-top">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={cn("adm-avatar bg-gradient-to-br", avatarGrad)}>{initials}</div>
                    <div className="min-w-0">
                      <p className="m-0 text-[13px] font-bold truncate" style={{ color: "var(--adm-text)" }}>{member.name}</p>
                      <p className="m-0 text-[11px] font-mono truncate" style={{ color: "var(--adm-text-3)" }}>{member.email}</p>
                    </div>
                  </div>
                  <div className="adm-staff-actions">
                    <button
                      type="button"
                      onClick={() => openEdit(member)}
                      className="adm-icon-action"
                      aria-label={`Editar a ${member.name}`}
                      title="Editar empleado"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDelete({ id: member.id, name: member.name })}
                      className="adm-icon-action is-danger"
                      aria-label={`Dar de baja a ${member.name}`}
                      title="Dar de baja"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="adm-staff-meta">
                  <span className="adm-chip" data-tone={member.role === "ADMIN" ? "pink" : member.role === "MANAGER" ? "amber" : member.role === "CASHIER" ? "blue" : undefined}>
                    <Icon className="h-3 w-3" /> {cfg.label}
                  </span>
                  <Badge variant={member.isActive ? "success" : "danger"} className="text-[10px]">
                    {member.isActive ? "Activo" : "Inactivo"}
                  </Badge>
                </div>
                <div className="adm-staff-foot">
                  <Hash className="h-3 w-3" />
                  {member.hasPin ? (
                    <span className="text-emerald-400">PIN configurado</span>
                  ) : (
                    <span className="text-amber-400">Sin PIN (no puede abrir turno en el POS)</span>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* ── Create / Edit Dialog ── */}
      <Dialog open={!!dialog} onClose={() => setDialog(null)} title={dialog?.mode === "create" ? "Agregar Empleado" : "Editar Empleado"}>
        <div className="space-y-4">
          <Input label="Nombre" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          <Select label="Rol" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))} options={roleOptions} />
          <Input
            label={dialog?.mode === "create" ? "PIN (4 dígitos)" : "Nuevo PIN (opcional)"}
            maxLength={4}
            inputMode="numeric"
            value={form.pinCode}
            onChange={(e) => setForm((f) => ({ ...f, pinCode: e.target.value.replace(/\D/g, "") }))}
          />
          {dialog?.mode === "edit" && (
            <>
              <label className="flex items-center gap-2 text-xs font-bold text-gray-300">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                  className="h-4 w-4 rounded border-white/20 bg-white/5"
                />
                Empleado activo (puede entrar al POS y abrir turno)
              </label>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Costo por hora (MXN)"
                  inputMode="decimal"
                  value={form.hourlyRate}
                  onChange={(e) => setForm((f) => ({ ...f, hourlyRate: e.target.value.replace(/[^0-9.]/g, "") }))}
                />
                <Input
                  label="Comisión sobre ventas (%)"
                  inputMode="decimal"
                  value={form.commissionPct}
                  onChange={(e) => setForm((f) => ({ ...f, commissionPct: e.target.value.replace(/[^0-9.]/g, "") }))}
                />
              </div>
            </>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setDialog(null)}>Cancelar</Button>
            <Button onClick={save} disabled={createStaff.isPending || updateStaff.isPending}>
              {dialog?.mode === "create" ? "Crear" : "Guardar"}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* ── Delete Confirm ── */}
      <Dialog open={!!delete_} onClose={() => setDelete(null)} title="Confirmar baja">
        <p className="text-sm text-gray-400">
          ¿Dar de baja a <strong className="text-white">{delete_?.name}</strong>?
          El registro se <strong className="text-white">desactiva</strong> (no se borra): deja de poder
          entrar al POS y su PIN deja de servir, pero se conserva su historial de ventas y turnos.
        </p>
        <div className="flex justify-end gap-3 pt-4">
          <Button variant="secondary" onClick={() => setDelete(null)}>Cancelar</Button>
          <Button variant="danger" onClick={() => delete_?.id && deleteStaff.mutate({ id: delete_.id })} disabled={deleteStaff.isPending}>Dar de baja</Button>
        </div>
      </Dialog>
    </div>
  );
}
