"use client";

// Figma (hamkor, telefon): "Hodimlar" ro'yxati 3294:9489, "Xodim qo'shish" 3294:9364, lavozim tanlash 3147:8308.
import { tr } from "@/lib/i18n";
import { useEffect, useState } from "react";
import type { StaffCountsRead, StaffRoleRead, VenueStaffListItem } from "@/lib/api";
import { AddIcon, BackIosIcon, BadgeIcon, CallFillIcon, ChevronIcon, ExpandMoreIcon, InfoIcon, MoreVertIcon, PersonIcon } from "./icons";

type Filter = "all" | "admin" | "manager" | "waiter" | "inactive";

/** Lavozim rangi (Figma: Menejer — to'q sariq, Ofitsiant — ko'k, Admin — binafsha, boshqalar — kulrang) */
function roleTone(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("menej") || n.includes("manag")) return "bg-[#FFF0E5] text-[#FF6A00] dark:bg-[#FF6A00] dark:text-white";
  if (n.includes("ofits") || n.includes("waiter")) return "bg-[#DBEAFE] text-[#2563EB] dark:bg-[#2563EB] dark:text-white";
  if (n.includes("admin") || n.includes("ega") || n.includes("owner")) return "bg-[#F3E8FF] text-[#9333EA] dark:bg-[#9333EA] dark:text-white";
  return "bg-[#F3F4F6] text-[#4B5563] dark:bg-[#616161] dark:text-white";
}
const matches = (m: VenueStaffListItem, f: Filter) => {
  const n = m.role_name.toLowerCase();
  if (f === "all") return true;
  if (f === "inactive") return !m.is_active;
  if (f === "admin") return n.includes("admin");
  if (f === "manager") return n.includes("menej") || n.includes("manag");
  return n.includes("ofits") || n.includes("waiter");
};

const staffName = (m: VenueStaffListItem) => [m.user.first_name, m.user.last_name].filter(Boolean).join(" ") || tr("Xodim");

export function StaffTab({
  staff,
  counts,
  loading,
  submitting,
  loadRoles,
  onToggleActive,
  onChangeRole,
  onInvite,
}: {
  staff: VenueStaffListItem[];
  counts: StaffCountsRead | null;
  loading: boolean;
  submitting: boolean;
  loadRoles: () => Promise<StaffRoleRead[]>;
  onToggleActive: (id: number, active: boolean) => void;
  /** null — saqlandi, aks holda xato matni */
  onChangeRole: (member: VenueStaffListItem, roleId: number) => Promise<string | null>;
  /** true qaytarsa — forma yopiladi */
  onInvite: (data: { name: string; phone: string; roleId: number }) => Promise<boolean>;
}) {
  const [view, setView] = useState<"list" | "add" | "role">("list");
  const [filter, setFilter] = useState<Filter>("all");
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<StaffRoleRead | null>(null);
  const [roles, setRoles] = useState<StaffRoleRead[] | null>(null);
  const [rolesError, setRolesError] = useState(false);
  /** Lavozimi o'zgartirilayotgan hodim (bo'lmasa — yangi hodim uchun tanlanadi) */
  const [editing, setEditing] = useState<VenueStaffListItem | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState("");

  useEffect(() => {
    if (view === "list" || roles || rolesError) return;
    loadRoles()
      .then((r) => setRoles([...r].filter((x) => x.slug !== "owner").sort((a, b) => a.sort_order - b.sort_order)))
      .catch(() => setRolesError(true));
  }, [view, roles, rolesError, loadRoles]);

  const total = counts?.total ?? staff.length;
  const active = counts?.active ?? staff.filter((s) => s.is_active).length;
  const inactive = counts?.inactive ?? staff.filter((s) => !s.is_active).length;
  const shown = staff.filter((s) => matches(s, filter));

  const formHeader = (title: string, back: () => void) => (
    <div className="relative flex h-[75px] items-center justify-center border-b border-[#E5E7EB] px-4 dark:border-[#777777]">
      <button type="button" onClick={back} aria-label={tr("Orqaga")} className="absolute left-4 grid h-[51px] w-10 place-items-center text-[#FF6A00] dark:text-white">
        <BackIosIcon className="size-6" />
      </button>
      <h1 className="text-[16px] font-bold text-[#111827] dark:text-white">{title}</h1>
    </div>
  );

  const selectedRole = editing ? picked : role?.id;
  const closeEdit = () => {
    if (saving) return;
    setEditing(null);
    setView("list");
  };
  const saveRole = async () => {
    if (!editing || picked === null || saving) return;
    setSaving(true);
    setEditError("");
    const failed = await onChangeRole(editing, picked);
    setSaving(false);
    if (failed) return setEditError(failed);
    setEditing(null);
    setView("list");
  };

  // ---- Lavozim tanlash (3147:8308) ----
  if (view === "role") {
    return (
      <div className="flex flex-col pb-[calc(110px+var(--tg-safe-bottom))] text-left">
        {editing ? formHeader(tr("Lavozimni o‘zgartirish"), closeEdit) : formHeader(tr("Xodim qo‘shish"), () => setView("add"))}
        {editing && <p className="mt-5 px-[18px] text-[16px] font-semibold text-black dark:text-white">{staffName(editing)}</p>}
        <div className="mt-5 flex flex-col gap-3 px-[18px]">
          {rolesError && (
            <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center text-[14px] text-[#94A3B8]">
              <p>{tr("Lavozimlarni yuklab bo‘lmadi")}</p>
              <button type="button" onClick={() => setRolesError(false)} className="text-[16px] font-semibold text-[#FF6A00]">{tr("Qayta urinish")}</button>
            </div>
          )}
          {roles?.length === 0 && <p className="py-8 text-center text-[14px] text-[#94A3B8]">{tr("Serverda lavozimlar kiritilmagan")}</p>}
          {roles?.map((r) => (
            <button
              key={r.id}
              type="button"
              disabled={saving}
              aria-pressed={selectedRole === r.id}
              onClick={() => {
                if (editing) {
                  setEditError("");
                  return setPicked(r.id);
                }
                setRole(r);
                setView("add");
              }}
              className={`flex h-[52px] items-center justify-between rounded-[14px] border px-3 text-[16px] text-black dark:text-white ${selectedRole === r.id ? "border-[#FF6A00] dark:bg-[#3B3B3B]" : "border-[#5C5C5C] dark:bg-[#3B3B3B]"}`}
            >
              {r.name}
              {!editing && <ChevronIcon className="size-6 text-black dark:text-white" />}
            </button>
          ))}
          {editing && (
            <>
              {editError && <p role="alert" className="text-center text-[14px] text-[#EF4444]">{editError}</p>}
              <button
                type="button"
                disabled={saving || picked === null || picked === editing.staff_role_id || !roles?.some((r) => r.id === picked)}
                onClick={saveRole}
                className="mt-4 flex h-14 items-center justify-center rounded-[64px] bg-[#FF6A00] text-[16px] font-medium text-white disabled:bg-[#FADCCC] dark:disabled:bg-[#FF6A00]/40"
              >
                {saving ? tr("Saqlanmoqda...") : tr("Saqlash")}
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  // ---- Xodim qo'shish (3294:9364) ----
  if (view === "add") {
    const input = "h-[54px] w-full rounded-[12px] border border-black bg-white pl-[52px] pr-4 text-[16px] text-[#111827] outline-none placeholder:text-[#8F949B] focus:border-[#FF6A00] dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white";
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!role) return setView("role");
          const ok = await onInvite({ name: name.trim(), phone: phone.trim(), roleId: role.id });
          if (ok) {
            setName("");
            setPhone("");
            setRole(null);
            setView("list");
          }
        }}
        className="flex flex-col pb-[calc(110px+var(--tg-safe-bottom))] text-left"
      >
        {formHeader(tr("Xodim qo‘shish"), () => setView("list"))}
        <div className="mt-5 flex flex-col gap-8 px-[30px]">
          <p className="text-[14px] leading-[17px] text-[#6B7280] dark:text-white">{tr("Yangi xodim ma'lumotlarini kiriting. Ular tizimga kirish uchun login va vaqtinchalik parol oladi.")}</p>
          <div className="flex flex-col gap-6">
            <label className="flex flex-col gap-2">
              <span className="text-[14px] font-medium text-[#374151] dark:text-white">{tr("Ism")}</span>
              <span className="relative">
                <PersonIcon className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-[#9CA3AF]" />
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Xodimning to‘liq ismi")} className={input} />
              </span>
            </label>
            <label className="flex flex-col gap-2">
              <span className="text-[14px] font-medium text-[#374151] dark:text-white">{tr("Telefon raqami")}</span>
              <span className="relative">
                <CallFillIcon className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-[#9CA3AF]" />
                <input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998 90 123 45 67" className={input} />
              </span>
            </label>
            <div className="flex flex-col gap-2">
              <span className="text-[14px] font-medium text-[#374151] dark:text-white">{tr("Lavozim")}</span>
              <button type="button" onClick={() => setView("role")} className="relative flex h-[54px] w-full items-center rounded-[12px] border border-black bg-white pl-[52px] pr-10 text-left text-[16px] text-[#111827] dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white">
                <BadgeIcon className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-[#9CA3AF]" />
                {role ? role.name : <span className="text-[#8F949B]">{tr("Lavozimni tanlang")}</span>}
                <ExpandMoreIcon className="absolute right-4 top-1/2 size-6 -translate-y-1/2 text-[#FF6A00] dark:text-white" />
              </button>
            </div>
            <div className="flex gap-3 rounded-[12px] bg-[#FFF0E5] p-4 dark:bg-[#FF6A00]">
              <InfoIcon className="size-6 shrink-0 text-[#E85102] dark:text-white" />
              <p className="text-[14px] leading-[17px] text-black dark:text-white">{tr("Login va vaqtinchalik parol avtomatik yaratiladi — keyingi oynada ko‘rsatiladi, ularni xodimga yetkazing.")}</p>
            </div>
            <button type="submit" disabled={submitting || !name.trim() || !phone.trim()} className="flex h-14 items-center justify-center gap-2 rounded-[64px] bg-[#FF6A00] text-[16px] font-medium text-white disabled:bg-[#FADCCC] dark:disabled:bg-[#FF6A00]/40">
              {tr("Xodimni taklif qilish")}
            </button>
          </div>
        </div>
      </form>
    );
  }

  // ---- Ro'yxat (3294:9489) ----
  const FILTERS: { id: Filter; label: string }[] = [
    { id: "all", label: tr("Hammasi") },
    { id: "admin", label: tr("Admin") },
    { id: "manager", label: tr("Menejer") },
    { id: "waiter", label: tr("Ofitsiant") },
    { id: "inactive", label: tr("Noaktiv") },
  ];
  return (
    <div className="flex flex-col pb-[calc(110px+var(--tg-safe-bottom))] text-left" onClick={() => setMenuFor(null)}>
      <header className="flex flex-col gap-1 border-b border-[#E5E7EB] pt-0 dark:border-[#777777]">
        <div className="flex h-[68px] items-center justify-between pl-5 pr-[18px]">
          <h1 className="text-[16px] font-bold text-[#111827] dark:text-white">{tr("Hodimlar")}</h1>
          <button type="button" onClick={() => setView("add")} className="flex h-9 items-center gap-1.5 rounded-[20px] bg-[#FF6A00] px-4 text-[14px] text-white active:scale-95">
            {tr("Qo‘shish")}{" "}<AddIcon className="size-3.5" />
          </button>
        </div>
        <div className="flex h-11 items-start gap-6 px-5">
          <span className="flex items-baseline gap-1.5 text-[14px] font-medium text-[#6B7280] dark:text-white">{tr("Jami:")}{" "}<b className="text-[18px] text-[#FF6A00]">{total}</b></span>
          <span className="flex items-baseline gap-1.5 text-[14px] font-medium text-[#6B7280] dark:text-white">{tr("Aktiv:")}{" "}<b className="text-[18px] text-[#2DCD47]">{active}</b></span>
          <span className="flex items-baseline gap-1.5 text-[14px] font-medium text-[#6B7280] dark:text-white">{tr("Noaktiv:")}{" "}<b className="text-[18px] text-[#9CA3AF] dark:text-white">{inactive}</b></span>
        </div>
        <div className="-mt-0 flex h-[50px] gap-3.5 overflow-x-auto px-5 scrollbar-none">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`h-[34px] shrink-0 rounded-full border px-4 text-[14px] font-medium ${filter === f.id ? "border-[#FF6A00] bg-[#FF6A00] text-white" : "border-[#E5E7EB] bg-white text-[#4B5563] dark:border-[#3B3B3B] dark:bg-[#3B3B3B] dark:text-white"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>

      <main className="mt-5 flex flex-col gap-3 px-[18px]">
        {loading && shown.length === 0 ? null : shown.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-[14px] text-[#94A3B8]">{staff.length === 0 ? tr("Hali xodimlar qo‘shilmagan") : tr("Bu bo‘limda xodim yo‘q")}</p>
            {staff.length === 0 && (
              <button type="button" onClick={() => setView("add")} className="flex h-11 items-center gap-1.5 rounded-[20px] bg-[#FF6A00] px-5 text-[14px] text-white">
                {tr("Xodim qo‘shish")}{" "}<AddIcon className="size-4" />
              </button>
            )}
          </div>
        ) : (
          shown.map((m) => {
            const fullName = staffName(m);
            return (
              <div key={m.id} className={`relative flex h-[100px] items-center justify-between rounded-[12px] border bg-white py-4 pl-4 pr-0.5 dark:bg-[#3B3B3B] ${m.is_active ? "border-[#F3F4F6]" : "border-[#F5F6F8]"} dark:border-[#3B3B3B]`}>
                <div className="flex min-w-0 items-center gap-4">
                  <span className="relative size-[52px] shrink-0">
                    <span className="grid size-full place-items-center overflow-hidden rounded-full bg-[#FFF0E5] text-[16px] font-bold text-[#FF6A00]">
                      {m.user.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.user.avatar_url} alt="" className="size-full object-cover" />
                      ) : (
                        `${m.user.first_name?.[0] ?? ""}${m.user.last_name?.[0] ?? ""}`.toUpperCase() || "X"
                      )}
                    </span>
                    <span className={`absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-white dark:border-[#3B3B3B] ${m.is_active ? "bg-[#22C55E]" : "bg-[#9CA3AF]"}`} aria-hidden="true" />
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className={`truncate text-[16px] font-bold ${m.is_active ? "text-[#111827] dark:text-white" : "text-[#4B5563] dark:text-white/60"}`}>{fullName}</span>
                    <span className="flex items-center gap-2">
                      <span className={`rounded px-2 py-0.5 text-[12px] ${roleTone(m.role_name)}`}>{m.role_name}</span>
                      {!m.is_active && <span className="text-[12px] text-[#9CA3AF]">{tr("• Noaktiv")}</span>}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={tr("Amallar")}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuFor(menuFor === m.id ? null : m.id);
                  }}
                  className="grid h-[47px] w-10 place-items-center text-[#9CA3AF] dark:text-white"
                >
                  <MoreVertIcon className="size-6" />
                </button>
                {menuFor === m.id && (
                  <div className="absolute right-3 top-[70px] z-20 min-w-[170px] rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-lg dark:border-[#5C5C5C] dark:bg-[#2C2C2C]">
                    {/* Tarmoq darajasidagi hodim (egasi) tahrirlanmaydi */}
                    {m.venue_id !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuFor(null);
                          setEditError("");
                          setPicked(m.staff_role_id);
                          setEditing(m);
                          setView("role");
                        }}
                        className="w-full rounded-lg px-3 py-2.5 text-left text-[14px] font-medium text-[#111827] hover:bg-[#F3F4F6] dark:text-white dark:hover:bg-white/10"
                      >
                        {tr("Lavozimni o‘zgartirish")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuFor(null);
                        onToggleActive(m.id, m.is_active);
                      }}
                      className="w-full rounded-lg px-3 py-2.5 text-left text-[14px] font-medium text-[#111827] hover:bg-[#F3F4F6] dark:text-white dark:hover:bg-white/10"
                    >
                      {m.is_active ? tr("Noaktiv qilish") : tr("Faollashtirish")}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </main>
    </div>
  );
}
