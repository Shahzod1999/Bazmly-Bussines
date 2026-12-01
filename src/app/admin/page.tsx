"use client";

import { tr } from "@/lib/i18n";
import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "@/components/theme-provider";
import { useAuth } from "@/contexts/AuthContext";
import { PanelBottomNav, PanelTopBar } from "@/components/partner/chrome";
import { OrdersTab } from "@/components/partner/orders-tab";
import { HomeTab } from "@/components/partner/home-tab";
import { takePanelNotice } from "@/lib/panel-notice";
import { publishVenue } from "@/lib/publish-venue";
import { MenuTab } from "@/components/partner/menu-tab";
import type { CartLine } from "@/components/partner/order-flow";
import { CateringPackages } from "@/components/partner/catering-packages";
import { SettingsTab, type VenueSettings } from "@/components/partner/settings-tab";
import { StaffTab } from "@/components/partner/staff-tab";
import { BranchesScreen } from "@/components/partner/branches-screen";
import { MenuItemWizard, type WizardResult } from "@/components/partner/menu-item-wizard";
import {
  Trash2,
  Plus,
  Users,
  Check,
  X,
  QrCode,
  CheckCircle2,
  Loader2,
  Copy,
} from "lucide-react";
import {
  partnerService,
  orderService,
  geoService,
  RegionRead,
  DistrictRead,
  venueService,
  type VenueTypeSlug,
  VenueRead,
  VenueDetailRead,
  BookingListItem,
  VenueStaffListItem,
  MenuItemListItem,
  MenuCategoryRead,
  DashboardRead,
  TableBoardRow,
  VenueZoneRead,
  StaffCountsRead,
  VenueUpdate,
  StaffInvitationCreated,
  getAccessToken,
  clearTokens,
} from "@/lib/api";

interface VenueDisplay {
  id: string | number;
  name: string;
  location: string;
  capacity: string;
  capacityNum?: number;
  priceText: string;
  priceNum?: number;
  rating: number;
  category: "restoran" | "toyxona";
  emoji: string;
  tags?: string[];
}

function getFoodEmoji(name: string): string {
  const n = (name || "").toLowerCase();
  if (n.includes("osh") || n.includes("palov")) return "🍚";
  if (n.includes("kabob") || n.includes("shashlik") || n.includes("go'sht") || n.includes("jizz") || n.includes("stake") || n.includes("steik")) return "🥩";
  if (n.includes("somsa") || n.includes("manti") || n.includes("lag'mon") || n.includes("chuchvara") || n.includes("non") || n.includes("patir")) return "🥟";
  if (n.includes("salat") || n.includes("achchiq") || n.includes("suzma") || n.includes("pomidor") || n.includes("olivye") || n.includes("sezar")) return "🥗";
  if (n.includes("choy") || n.includes("sharbat") || n.includes("suv") || n.includes("kola") || n.includes("kofe") || n.includes("ichimlik") || n.includes("pepsi")) return "🍵";
  if (n.includes("tort") || n.includes("shirinlik") || n.includes("desert") || n.includes("paxlava") || n.includes("muzqaymoq")) return "🍰";
  if (n.includes("sho'rva") || n.includes("mastava") || n.includes("lagman")) return "🍲";
  return "🍽️";
}

/** Xodim uchun 14 belgili tasodifiy parol (crypto.getRandomValues; o'xshash belgilarsiz) */
function generateStaffPassword(length = 14): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** Mijozlarga ko'rinmaydigan holatlar (katalog faqat `active` muassasalarni ko'rsatadi) */
const VENUE_STATUS_NOTE: Record<string, { title: string; text: string }> = {
  pending: { title: tr("Muassasa tekshirilmoqda"), text: tr("Tasdiqlangach, mijozlar ilovasida ko‘rinadi.") },
  blocked: { title: tr("Muassasa bloklangan"), text: tr("Mijozlar ilovasida ko‘rinmaydi.") },
};

const NO_LINES: CartLine[] = [];
const NO_TABLES: TableBoardRow[] = [];

export default function AdminPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { user, isAuthenticated, logout, refreshUser } = useAuth();
  const isDark = theme === "dark";
  const [mounted, setMounted] = useState(false);
  const [authorized, setAuthorized] = useState(false);

  // Active Venue Selection
  const [activeVenueId, setActiveVenueId] = useState<number | null>(null);
  const [venuesList, setVenuesList] = useState<VenueRead[]>([]);
  const [partnerName, setPartnerName] = useState("");
  // Muassasa ma'lumotlari backend'dan (/venues/{id}) — qo'lda yozilgan qiymatlarsiz
  const [venueHours, setVenueHours] = useState("");
  const [partnerLocation, setPartnerLocation] = useState("");
  const [venuePhoto, setVenuePhoto] = useState<string | null>(null);
  const [venueSettings, setVenueSettings] = useState<VenueSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [showVenueDropdown, setShowVenueDropdown] = useState(false);
  // Asosiy ichidagi ekranlar (Figma): "Kutilayotgan mijozlar" 3150:10417, "Filiallar" 3148:8941
  /** Avtomatik nashr o'tmagan muassasalar: id → sabab */
  const [publishErrors, setPublishErrors] = useState<Record<number, string>>({});
  const publishTried = React.useRef(new Set<number>());
  const [homeView, setHomeView] = useState<"main" | "queue" | "branches">("main");
  // Bronlar qaysi kunlar uchun yuklanadi (backend: bitta so'rov — bitta kun). OrdersTab tanlovidan keladi.
  const [bookingDays, setBookingDays] = useState<string[]>(() => {
    const d = new Date();
    return [`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`];
  });

  // API Data
  const [staffKnown, setStaffKnown] = useState(false);
  const [analytics, setAnalytics] = useState<DashboardRead | null>(null);
  const [bookings, setBookings] = useState<BookingListItem[]>([]);
  /** Taxta qaysi filialniki: almashganda boshqa filial stollari ko'rinmasin */
  const [tableBoard, setTableBoard] = useState<{ venueId: number | null; rows: TableBoardRow[] }>({ venueId: null, rows: NO_TABLES });
  const boardRows = tableBoard.venueId === activeVenueId ? tableBoard.rows : NO_TABLES;
  const [boardError, setBoardError] = useState(false);
  const [zones, setZones] = useState<VenueZoneRead[]>([]);
  const [bookingsSubTab, setBookingsSubTab] = useState<"list" | "table-board">("list");
  const [staff, setStaff] = useState<VenueStaffListItem[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemListItem[]>([]);
  const [allMenuItems, setAllMenuItems] = useState<MenuItemListItem[]>([]);
  const [totalMenuCount, setTotalMenuCount] = useState<number>(0);
  const [categories, setCategories] = useState<MenuCategoryRead[]>([]);
  /** Bir marta yuklangan bo'limlar: qayta kirilganda eski ma'lumot ko'rinib turadi, bo'sh holat chaqnamaydi */
  const [loadedViews, setLoadedViews] = useState<ReadonlySet<string>>(() => new Set());
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const [noVenue, setNoVenue] = useState(false);
  /** Hisob yaroqli, lekin server muassasani bermadi (hodim filiali aniqlanmadi) */
  const [noAccess, setNoAccess] = useState(false);

  // Tab State: "home" | "bookings" | "menu" | "staff" | "settings"
  const [activeTab, setActiveTab] = useState<"home" | "bookings" | "menu" | "staff" | "settings">("home");
  const [toastMessage, setToastMessage] = useState("");

  // QR Check-in states
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [checkInToken, setCheckInToken] = useState("");
  const [checkInLoading, setCheckInLoading] = useState(false);
  const [checkInResult, setCheckInResult] = useState<{
    success: boolean;
    message: string;
    booking?: any;
  } | null>(null);

  // Add Venue Modal
  const [myGroupId, setMyGroupId] = useState<number | null>(null);
  const [showAddVenueModal, setShowAddVenueModal] = useState(false);
  const [newVenueName, setNewVenueName] = useState("");
  const [newVenuePhone, setNewVenuePhone] = useState("");
  const [newVenueSeats, setNewVenueSeats] = useState("");
  const [newVenueOpens, setNewVenueOpens] = useState("09:00");
  const [newVenueCloses, setNewVenueCloses] = useState("23:00");
  const [newVenueStreet, setNewVenueStreet] = useState("");
  const [newVenueHouse, setNewVenueHouse] = useState("");
  const [newVenueRegionId, setNewVenueRegionId] = useState<number | null>(null);
  const [newVenueDistrictId, setNewVenueDistrictId] = useState<number | null>(null);
  const [newVenueCoords, setNewVenueCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [venueRegions, setVenueRegions] = useState<RegionRead[]>([]);
  const [venueDistricts, setVenueDistricts] = useState<DistrictRead[]>([]);
  const [locatingVenue, setLocatingVenue] = useState(false);
  const [isAddingVenue, setIsAddingVenue] = useState(false);

  // Xodimlar
  const [staffCounts, setStaffCounts] = useState<StaffCountsRead | null>(null);
  const [createdInvitation, setCreatedInvitation] = useState<StaffInvitationCreated | null>(null);
  const [activatedStaff, setActivatedStaff] = useState<{ name: string; login: string; password: string } | null>(null);
  const [isSubmittingStaff, setIsSubmittingStaff] = useState(false);

  // Add Menu Item Modal
  const [showAddMenuModal, setShowAddMenuModal] = useState(false);
  const [selectedMenuCategory, setSelectedMenuCategory] = useState<number | "all">("all");
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [isSubmittingMenu, setIsSubmittingMenu] = useState(false);
  /** Ofitsiant buyurtmasi savati: filialga bog'langan */
  const [orderCart, setOrderCart] = useState<{ venueId: number | null; lines: CartLine[] }>({ venueId: null, lines: NO_LINES });
  const [itemToDelete, setItemToDelete] = useState<MenuItemListItem | null>(null);

  const toastTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (msg: string, ms = 3000) => {
    // Yangi xabar avvalgisining taymeri bilan erta yopilib qolmasin
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastMessage(msg);
    toastTimer.current = setTimeout(() => setToastMessage(""), ms);
  };

  // Hamkor sessiyasi: faqat mavjud token va backend'dagi muassasa bilan ishlaydi.
  // Token yo'q yoki yaroqsiz bo'lsa — /login. Muassasa topilmasa — "muassasa yo'q" holati
  // (avval bu yerda soxta akkaunt va muassasa avtomatik yaratilar edi — olib tashlandi).
  const ensurePartnerSession = useCallback(async (): Promise<{ venueId: number } | null> => {
    if (!getAccessToken()) {
      router.replace("/login");
      return null;
    }
    try {
      const myGrp = await partnerService.getMyGroup();
      if (!myGrp?.id) {
        setNoVenue(true);
        return null;
      }
      setMyGroupId(myGrp.id);
      const branchesRes = await partnerService.getGroupBranches(myGrp.id);
      const branches = branchesRes?.branches || [];
      if (branches.length === 0) {
        setNoVenue(true);
        return null;
      }
      const mappedBranches: any[] = branches.map((b: any) => ({
        id: b.id,
        group_id: myGrp.id,
        name: b.name,
        slug: b.name.toLowerCase().replace(/\s+/g, "-"),
        venue_type: myGrp.primary_venue_type || "restoran",
        phone: b.phone || "",
        street: b.street || "",
        house_number: b.house_number || "",
        status: b.status,
        total_seats: b.total_seats ?? null,
      }));
      setVenuesList(mappedBranches);
      setNoVenue(false);
      setActiveVenueId(mappedBranches[0].id);
      setPartnerName(mappedBranches[0].name);
      return { venueId: mappedBranches[0].id };
    } catch (err: any) {
      if (err?.status === 401) {
        clearTokens();
        router.replace("/login");
        return null;
      }
      // 403 — hisob yaroqli, lekin tarmoqni ko'rishga ruxsat yo'q (masalan, hodim): sababsiz chiqarib yuborilmaydi
      if (err?.status === 403) {
        setNoAccess(true);
        return null;
      }
      if (err?.status === 404) {
        const profile = await refreshUser();
        if (profile?.role === "venue_staff") setNoAccess(true);
        else setNoVenue(true);
        return null;
      }
      throw err;
    }
  }, [router]);

  // Filial qo'shish oynasi: viloyatlar va tanlangan viloyat tumanlari
  useEffect(() => {
    if (!showAddVenueModal || venueRegions.length) return;
    geoService.getRegions().then(setVenueRegions).catch(() => showToast(tr("Viloyatlarni yuklab bo'lmadi")));
  }, [showAddVenueModal, venueRegions.length]);
  useEffect(() => {
    if (!newVenueRegionId) return;
    geoService.getDistricts(newVenueRegionId).then(setVenueDistricts).catch(() => setVenueDistricts([]));
  }, [newVenueRegionId]);

  // Tanlangan filial: manzil, ish vaqti va rasm
  useEffect(() => {
    if (!activeVenueId) return;
    let alive = true;
    venueService
      .getVenueDetail(activeVenueId)
      .then((d) => {
        if (!alive) return;
        const v = d.venue;
        setPartnerLocation([v.street, v.house_number].filter(Boolean).join(", "));
        setVenuePhoto(d.photos.find((p) => p.is_cover)?.url ?? d.photos[0]?.url ?? null);
        const todayApi = (new Date().getDay() + 6) % 7; // API: 0 = dushanba
        const day = d.working_hours.find((h) => h.weekday === todayApi && !h.is_closed) ?? d.working_hours.find((h) => !h.is_closed);
        const hours = day?.opens_at && day?.closes_at ? `${day.opens_at.slice(0, 5)} - ${day.closes_at.slice(0, 5)}` : "";
        setVenueHours(hours);
        setVenueSettings({
          name: v.name,
          venueType: v.venue_type ?? d.venue_type,
          totalSeats: v.total_seats ?? null,
          minAdvanceDays: v.min_advance_booking_days ?? 1,
          opens: day?.opens_at?.slice(0, 5) ?? "",
          closes: day?.closes_at?.slice(0, 5) ?? "",
          address: {
            districtId: v.district_id,
            street: v.street,
            house: v.house_number ?? "",
            lat: Number(v.latitude),
            lng: Number(v.longitude),
          },
          workdays: Array.from({ length: 7 }, (_, i) => {
            const h = d.working_hours.find((x) => x.weekday === i);
            return d.working_hours.length === 0 ? true : !!h && !h.is_closed;
          }),
        });
      })
      .catch(() => {
        if (alive) setPartnerLocation("");
      });
    return () => {
      alive = false;
    };
  }, [activeVenueId]);

  // Sozlamalarni saqlash: faqat o'zgargan maydonlar yuboriladi (PATCH venue + PUT ish vaqti).
  const handleSaveSettings = async (next: VenueSettings): Promise<boolean> => {
    if (!activeVenueId || !venueSettings) return false;
    const prev = venueSettings;
    setSavingSettings(true);
    try {
      const patch: VenueUpdate = {};
      if (next.name !== prev.name) patch.name = next.name;
      if (next.venueType !== prev.venueType) patch.venue_type = next.venueType;
      if (next.totalSeats !== prev.totalSeats) patch.total_seats = next.totalSeats;
      if (next.minAdvanceDays !== prev.minAdvanceDays) patch.min_advance_booking_days = next.minAdvanceDays;
      const from = prev.address;
      const to = next.address;
      if (to.districtId !== from.districtId) patch.district_id = to.districtId;
      if (to.street !== from.street) patch.street = to.street;
      if (to.house !== from.house) patch.house_number = to.house;
      if (to.lat !== from.lat || to.lng !== from.lng) {
        patch.latitude = to.lat;
        patch.longitude = to.lng;
      }
      if (Object.keys(patch).length) await partnerService.updateVenue(activeVenueId, patch);
      const hoursChanged = next.opens !== prev.opens || next.closes !== prev.closes || next.workdays.join() !== prev.workdays.join();
      if (hoursChanged && next.opens && next.closes) {
        await partnerService.updateWorkingHours(activeVenueId, {
          days: next.workdays.map((on, weekday) =>
            on ? { weekday, opens_at: `${next.opens}:00`, closes_at: `${next.closes}:00`, is_closed: false } : { weekday, is_closed: true }
          ),
        });
        setVenueHours(`${next.opens} - ${next.closes}`);
      }
      setVenueSettings(next);
      setPartnerLocation([to.street, to.house].filter(Boolean).join(", "));
      if (patch.name) {
        setPartnerName(next.name);
        setVenuesList((p) => p.map((v) => (v.id === activeVenueId ? { ...v, name: next.name } : v)));
      }
      showToast(tr("Sozlamalar saqlandi"));
      return true;
    } catch (err: any) {
      showToast(err?.message || tr("Sozlamalarni saqlab bo'lmadi"));
      return false;
    } finally {
      setSavingSettings(false);
    }
  };

  /** To'yxona filiali bo'lsa — zallar, dasturxon paketlari shu filial uchun */
  const hallVenueId = venueSettings?.venueType === "toyxona" ? activeVenueId : null;

  const initDoneRef = React.useRef(false);

  const startSession = () => {
    setSessionError("");
    setNoAccess(false);
    ensurePartnerSession()
      .then(() => refreshUser())
      .catch((err) => setSessionError(err instanceof Error && err.message ? err.message : tr("Noma'lum xatolik")));
  };

  // Auth check and initial load - run ONLY once on mount
  useEffect(() => {
    setMounted(true);
    setAuthorized(true);

    if (initDoneRef.current) return;
    initDoneRef.current = true;

    const name = user?.first_name || "";
    setPartnerName(name);

    startSession();
    const notice = takePanelNotice();
    if (notice) showToast(notice, 6000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Joriy hamkor guruhi ID'si; noma'lum bo'lsa null (avval 1 ga — boshqa hamkorning guruhiga — tushib qolardi) */
  const resolveGroupId = (): number | null => {
    const v = venuesList.find((x) => x.id === activeVenueId) as any;
    return myGroupId || v?.venue_group_id || v?.group_id || null;
  };

  const fetchBookings = useCallback(
    async (venueId: number, days: string[]) => {
      const lists = await Promise.all(days.map((d) => orderService.getVenueBookings(venueId, d).catch(() => null)));
      if (lists.every((l) => l === null)) {
        showToast(tr("Bronlarni yuklab bo'lmadi"));
        return;
      }
      setBookings(
        lists
          .flatMap((l) => l ?? [])
          .sort((a, b) => (a.booking_date + a.start_time).localeCompare(b.booking_date + b.start_time))
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Load venue data whenever activeVenueId or tab changes
  const loadVenueData = useCallback(async () => {
    if (!activeVenueId) return;
    try {
      const currentGroup = resolveGroupId();
    if (!currentGroup) return;

      if (activeTab === "home") {
        const [ana, items, staffList] = await Promise.all([
          partnerService.getDashboardAnalytics(currentGroup, activeVenueId).catch(() => null),
          partnerService.listMenuItems(activeVenueId).catch(() => []),
          partnerService.listStaff(currentGroup).catch(() => null),
        ]);
        // Yuklanmasa — noma'lum: boshqa filialning raqamlari yoki nol ko'rsatilmaydi
        setAnalytics(ana);
        setStaffKnown(!!staffList);
        setMenuItems(items);
        setAllMenuItems(items);
        setTotalMenuCount(items.length);
        setStaff(staffList ?? []);
        if (homeView === "queue") await fetchBookings(activeVenueId, bookingDays);
      } else if (activeTab === "bookings") {
        const [, tbList, zoneList] = await Promise.all([
          fetchBookings(activeVenueId, bookingDays),
          orderService.getTableBoard(activeVenueId).catch(() => null),
          partnerService.listZones(activeVenueId).catch(() => []),
        ]);
        // Xato bo'lsa eski taxta qoladi: "stollar kiritilmagan" deb ko'rsatib, ikkinchi marta yaratilmasin
        if (tbList) setTableBoard({ venueId: activeVenueId, rows: tbList });
        setBoardError(!tbList);
        setZones(zoneList);
      } else if (activeTab === "staff") {
        const [staffList, counts] = await Promise.all([
          partnerService.listStaff(currentGroup).catch(() => []),
          partnerService.getStaffCounts(currentGroup).catch(() => null),
        ]);
        setStaff(staffList);
        if (counts) setStaffCounts(counts);
      } else if (activeTab === "menu") {
        let [cats, allVenueItems] = await Promise.all([
          partnerService.listCategories(currentGroup, activeVenueId).catch(() => []),
          partnerService.listMenuItems(activeVenueId).catch(() => []),
        ]);

        setCategories(cats);
        setAllMenuItems(allVenueItems);
        setTotalMenuCount(allVenueItems.length);

        if (selectedMenuCategory === "all") {
          setMenuItems(allVenueItems);
        } else {
          const filtered = await partnerService.listMenuItems(
            activeVenueId,
            selectedMenuCategory
          ).catch(() => []);
          setMenuItems(filtered);
        }
      }
    } finally {
      setLoadedViews((prev) => new Set(prev).add(`${activeVenueId}:${activeTab}:${homeView}`));
    }
  }, [activeVenueId, activeTab, myGroupId, selectedMenuCategory, homeView, bookingDays, fetchBookings]);

  useEffect(() => {
    loadVenueData();
  }, [loadVenueData]);

  useEffect(() => {
    if (activeTab !== "home") setHomeView("main");
  }, [activeTab]);


  const handleLogout = async () => {
    try {
      await logout();
    } catch {}
    showToast(tr("Tizimdan chiqildi."));
    router.push("/login");
  };

  const handleBookingAction = async (bookingId: number | string, action: "confirmed" | "rejected") => {
    if (!activeVenueId) return;
    try {
      if (action === "confirmed") {
        await orderService.confirmBooking(bookingId, activeVenueId);
        showToast(tr("Buyurtma tasdiqlandi!"));
      } else {
        await orderService.rejectBooking(bookingId, undefined, activeVenueId);
        showToast(tr("Buyurtma rad etildi."));
      }
      loadVenueData();
    } catch (err: any) {
      showToast(err?.message || (action === "confirmed" ? tr("Buyurtmani tasdiqlab bo'lmadi") : tr("Buyurtmani rad etib bo'lmadi")));
    }
  };

  const handleCheckIn = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!checkInToken.trim() || !activeVenueId) {
      showToast(tr("Iltimos, QR tokenni kiriting!"));
      return;
    }
    setCheckInLoading(true);
    try {
      const res = await orderService.checkInBooking({
        qr_token: checkInToken.trim(),
        venue_id: activeVenueId,
      });

      // Update local storage if matching booking exists
      try {
        const localRaw = localStorage.getItem("my_local_bookings");
        if (localRaw) {
          const list = JSON.parse(localRaw);
          const updated = list.map((b: any) =>
            b.status === "confirmed" ? { ...b, status: "checked_in" } : b
          );
          localStorage.setItem("my_local_bookings", JSON.stringify(updated));
        }
      } catch {}

      setCheckInResult({
        success: true,
        message: tr("Mijoz muvaffaqiyatli qabul qilindi (Check-In)!"),
        booking: res,
      });
      showToast(tr("Mijoz muvaffaqiyatli qabul qilindi!"));
      loadVenueData();
    } catch (err: any) {
      setCheckInResult({ success: false, message: err?.message || tr("QR kod yaroqsiz yoki bron topilmadi"), booking: null });
      showToast(err?.message || tr("Check-in amalga oshmadi"));
    } finally {
      setCheckInLoading(false);
    }
  };

  const handleCheckOut = async (bookingId: number | string) => {
    if (!activeVenueId) return;
    try {
      await orderService.checkOutBooking(bookingId, activeVenueId);
      showToast(tr("Mijoz tashrifi yakunlandi (Check-out)!"));
      loadVenueData();
    } catch (err: any) {
      showToast(err?.message || tr("Check-out amalga oshmadi"));
    }
  };

  const generatingTables = React.useRef(false);
  const handleGenerateTables = async (counts: Record<string, number>): Promise<boolean> => {
    // Ikki marta bosilsa stollar ikki barobar yaratilib qolmasin
    if (generatingTables.current || !activeVenueId) return false;
    generatingTables.current = true;
    try {
      const created = await partnerService.createTablesBulk(activeVenueId, { counts });
      showToast(tr("{0} ta stol yaratildi", Array.isArray(created) ? created.length : Object.values(counts).reduce((a, b) => a + b, 0)));
      loadVenueData();
      return true;
    } catch (err: any) {
      showToast(err?.message || tr("Stollarni yaratishda xatolik yuz berdi."));
      return false;
    } finally {
      generatingTables.current = false;
    }
  };

  // Yangi filial: manzil, tuman va koordinatalar foydalanuvchidan olinadi (soxta qiymatlarsiz).
  // Faoliyat turi so'ralmaydi — tarmoqdagi joriy filial turi (to'yxona yoki restoran) olinadi.
  const branchType: VenueTypeSlug = venueSettings?.venueType ?? "restoran";
  const handleAddVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newVenueName.trim();
    const digitsPhone = newVenuePhone.replace(/\D/g, "").replace(/^998/, "");
    const phone = digitsPhone ? `+998${digitsPhone}` : "";
    if (!name) return showToast(tr("Filial nomini kiriting"));
    if (!newVenueDistrictId) return showToast(tr("Viloyat va tumanni tanlang"));
    if (!newVenueStreet.trim() || !newVenueHouse.trim()) return showToast(tr("Ko'cha va uy raqamini kiriting"));
    if (!newVenueCoords) return showToast(tr("Joylashuvni aniqlang"));
    if (digitsPhone.length !== 9) return showToast(tr("Telefon raqamini to'liq kiriting"));
    if (!newVenueOpens || !newVenueCloses) return showToast(tr("Ish vaqtini kiriting"));

    const branch = {
      district_id: newVenueDistrictId,
      street: newVenueStreet.trim(),
      house_number: newVenueHouse.trim(),
      latitude: newVenueCoords.lat,
      longitude: newVenueCoords.lng,
      name,
      venue_type: branchType,
      phone,
      total_seats: Number(newVenueSeats) || null,
    };
    setIsAddingVenue(true);
    try {
      let currentGroupId = myGroupId;
      if (!currentGroupId) {
        const meGroup = await partnerService.getMyGroup().catch(() => null);
        if (meGroup?.id) {
          currentGroupId = meGroup.id;
          setMyGroupId(meGroup.id);
        }
      }

      let createdVenue: any;
      if (currentGroupId) {
        createdVenue = await partnerService.createVenue(branch, currentGroupId);
      } else {
        const groupRes = await partnerService.createGroupWithBranch({
          group: { name, primary_venue_type: branchType },
          branch,
        });
        setMyGroupId(groupRes.group.id);
        createdVenue = groupRes.branches[0];
      }

      // Ish vaqti (Figma: Boshlanish — Tugash) — har kuni bir xil
      let problem = "";
      await partnerService
        .updateWorkingHours(createdVenue.id, {
          days: Array.from({ length: 7 }, (_, weekday) => ({ weekday, opens_at: `${newVenueOpens}:00`, closes_at: `${newVenueCloses}:00`, is_closed: false })),
        })
        .catch(() => {
          problem = tr("Filial qo'shildi, lekin ish vaqtini saqlab bo'lmadi — Sozlamalardan kiriting");
        });
      // Yangi filial `draft` — nashr qilinmaguncha mijozlarga ko'rinmaydi (ish vaqtisiz nashr qilinmaydi)
      if (!problem) {
        try {
          createdVenue = { ...createdVenue, status: await publishVenue(createdVenue.id) };
        } catch (err: unknown) {
          problem = tr("Filial qo'shildi, lekin nashr qilinmadi: {0}", err instanceof Error ? err.message : "xatolik");
        }
      }

      setVenuesList((prev) => [createdVenue, ...prev]);
      setActiveVenueId(createdVenue.id);
      setPartnerName(createdVenue.name);
      setNoVenue(false);
      setShowAddVenueModal(false);
      setNewVenueName("");
      setNewVenuePhone("");
      setNewVenueStreet("");
      setNewVenueHouse("");
      setNewVenueCoords(null);
      showToast(problem || tr("Filial qo'shildi va mijozlar katalogida ko'rinadi"));
    } catch (err: any) {
      showToast(err?.message || tr("Filialni qo'shib bo'lmadi"));
    } finally {
      setIsAddingVenue(false);
    }
  };

  // Qoralama (`draft`) muassasalar avtomatik nashr qilinadi: egasi alohida tugma bosmaydi.
  // Ish vaqtisiz (chala yaratilgan) muassasa nashr qilinmaydi. Har biri panel ochilganda bir marta uriniladi.
  // Nashr — egasining ishi: hodim nomidan boshlanmaydi.
  useEffect(() => {
    if (!user || user.role === "venue_staff") return;
    for (const { id, status } of venuesList) {
      if (status !== "draft" || publishTried.current.has(id)) continue;
      publishTried.current.add(id);
      (async () => {
        try {
          const published = await publishVenue(id);
          setVenuesList((prev) => prev.map((v) => (v.id === id ? { ...v, status: published } : v)));
        } catch (err: unknown) {
          setPublishErrors((prev) => ({ ...prev, [id]: err instanceof Error ? err.message : tr("Noma'lum xatolik") }));
        }
      })();
    }
  }, [venuesList, user]);

  const detectVenueLocation = () => {
    if (!navigator.geolocation) return showToast(tr("Qurilma joylashuvni aniqlay olmaydi"));
    setLocatingVenue(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNewVenueCoords({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) });
        setLocatingVenue(false);
      },
      () => {
        setLocatingVenue(false);
        showToast(tr("Joylashuvga ruxsat berilmadi"));
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  // Lavozimlar faqat backenddan: taxminiy id bilan hodimga noto'g'ri lavozim (va ruxsat) berilib qolmasin
  const loadStaffRoles = useCallback(() => partnerService.listStaffRoles("venue"), []);

  /** null — saqlandi, aks holda xato matni */
  const handleChangeStaffRole = async (member: VenueStaffListItem, roleId: number): Promise<string | null> => {
    if (member.venue_id === null) return tr("Lavozimni o‘zgartirib bo‘lmadi");
    try {
      // Ruxsat hodim ishlaydigan filial bo'yicha tekshiriladi
      const updated = await partnerService.updateStaff(member.id, member.venue_id, { staff_role_id: roleId });
      setStaff((prev) => prev.map((s) => (s.id === member.id ? updated : s)));
      showToast(tr("Lavozim o‘zgartirildi"));
      return null;
    } catch (err) {
      return (err instanceof Error && err.message) || tr("Lavozimni o‘zgartirib bo‘lmadi");
    }
  };

  const handleToggleStaffActive = async (staffId: number, currentActive: boolean) => {
    if (!activeVenueId) return;
    const currentGroup = resolveGroupId();
    if (!currentGroup) return;

    try {
      await partnerService.setStaffActive(staffId, activeVenueId, !currentActive);
      setStaff((prev) =>
        prev.map((s) => (s.id === staffId ? { ...s, is_active: !currentActive } : s))
      );
      showToast(!currentActive ? tr("Xodim faollashtirildi") : tr("Xodim nofaol qilindi"));
      partnerService.getStaffCounts(currentGroup).then((c) => { if (c) setStaffCounts(c); }).catch(() => null);
    } catch (err: any) {
      showToast(err?.message || tr("Holatni o'zgartirishda xatolik"));
    }
  };

  const handleAddStaff = async ({ name, phone, roleId }: { name: string; phone: string; roleId: number }): Promise<boolean> => {
    if (!name || !phone || !activeVenueId) {
      showToast(tr("Barcha maydonlarni to'ldiring!"));
      return false;
    }
    const currentGroup = resolveGroupId();
    if (!currentGroup) return false;

    setIsSubmittingStaff(true);
    try {
      const cleanPhone = phone.startsWith("+") ? phone : `+${phone}`;
      const res = await partnerService.inviteStaff(
        currentGroup,
        { full_name: name, phone: cleanPhone, staff_role_id: roleId, venue_id: activeVenueId },
        activeVenueId
      );
      setCreatedInvitation(res);
      showToast(tr("Xodim taklifnomasi yaratildi!"));
      loadVenueData();
      return true;
    } catch (err: any) {
      showToast(err?.message || tr("Xodim taklif qilishda xatolik yuz berdi"));
      return false;
    } finally {
      setIsSubmittingStaff(false);
    }
  };

  // Xodimni darhol faollashtirish: har bir xodimga alohida, kriptografik tasodifiy parol
  // (avval hammasiga bir xil "Password123!" qo'yilardi). Parol egaga bir marta ko'rsatiladi.
  const handleQuickActivateStaff = async (invitation: StaffInvitationCreated) => {
    try {
      setIsSubmittingStaff(true);
      const newPassword = generateStaffPassword();
      await partnerService.acceptInvitation(invitation.phone, {
        login: invitation.login,
        temporary_password: invitation.temporary_password,
        new_password: newPassword,
      });
      showToast(tr("{0} muvaffaqiyatli faollashtirildi!", invitation.full_name));
      setCreatedInvitation(null);
      setActivatedStaff({ name: invitation.full_name, login: invitation.login, password: newPassword });
      loadVenueData();
    } catch (err: any) {
      showToast(err?.message || tr("Faollashtirishda xatolik"));
    } finally {
      setIsSubmittingStaff(false);
    }
  };

  const handleSelectCategory = async (catId: number | "all") => {
    setSelectedMenuCategory(catId);
    if (!activeVenueId) return;
    if (catId === "all") {
      setMenuItems(allMenuItems);
      return;
    }
    setMenuItems([]);
    setCategoryLoading(true);
    try {
      const items = await partnerService.listMenuItems(
        activeVenueId,
        catId
      );
      setMenuItems(items);
    } catch {
      setMenuItems([]);
    } finally {
      setCategoryLoading(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim() || !activeVenueId) {
      showToast(tr("Kategoriya nomini kiriting!"));
      return;
    }
    const currentGroup = resolveGroupId();
    if (!currentGroup) return;
    try {
      setIsSubmittingMenu(true);
      const newCat = await partnerService.createCategory(
        { name: newCategoryName.trim(), sort_order: categories.length + 1 },
        currentGroup,
        activeVenueId
      );
      showToast(tr("\"{0}\" toifasi qo'shildi!", newCat.name));
      setNewCategoryName("");
      setShowAddCategoryModal(false);
      const cats = await partnerService.listCategories(currentGroup, activeVenueId).catch(() => []);
      setCategories(cats);
      setSelectedMenuCategory(newCat.id);
      setMenuItems([]);
    } catch (err: any) {
      showToast(err?.message || tr("Kategoriya yaratishda xatolik"));
    } finally {
      setIsSubmittingMenu(false);
    }
  };

  // Taom qo'shish (Figma 4 bosqichli forma). Xato bo'lsa — haqiqiy xabar, yolg'on "qo'shildi" yo'q.
  const handleAddMenuItem = async (r: WizardResult): Promise<boolean> => {
    if (!activeVenueId) return false;
    const currentGroup = resolveGroupId();
    if (!currentGroup) return false;
    setIsSubmittingMenu(true);
    try {
      const item = await partnerService.createMenuItem(
        {
          payload: {
            menu_category_id: r.categoryId,
            name: r.name,
            description: r.description || null,
            photo_url: r.photoUrl,
            base_price: r.basePrice,
            currency: "UZS",
            sort_order: (allMenuItems.length || menuItems.length) + 1,
            has_variants: r.hasVariants,
            discount_percent: r.discount || null,
          },
          variants: r.hasVariants ? r.variants.map((v, i) => ({ name: v.name, price: v.price, sort_order: i + 1 })) : null,
        },
        activeVenueId
      );
      await partnerService.attachMenuItemToBranches(
        item.id,
        { venue_ids: r.branchIds, ...(Object.keys(r.overrides).length ? { price_overrides: r.overrides } : {}) },
        activeVenueId
      );
      // Yaratish sxemasida holat yo'q: yashirish alohida so'rov. O'tmasa, taom qo'shilgan, lekin ko'rinib turadi
      if (!r.available) {
        await partnerService.updateMenuItem(item.id, { is_available: false }, activeVenueId).catch(() => showToast(tr("Taom qo‘shildi, lekin uni yashirib bo‘lmadi"), 5000));
      }

      const [updatedCats, updatedItems] = await Promise.all([
        partnerService.listCategories(currentGroup, activeVenueId).catch(() => categories),
        partnerService.listMenuItems(activeVenueId).catch(() => allMenuItems),
      ]);
      setCategories(updatedCats);
      setAllMenuItems(updatedItems);
      setTotalMenuCount(updatedItems.length);
      setMenuItems(updatedItems);
      setSelectedMenuCategory("all");
      return true;
    } catch (err: any) {
      showToast(err?.message || tr("Taom qo'shishda xatolik yuz berdi"));
      return false;
    } finally {
      setIsSubmittingMenu(false);
    }
  };

  const handleDeleteMenuItem = async (itemId: number) => {
    if (!activeVenueId) return;
    setIsSubmittingMenu(true);
    try {
      // Filialdan taomni olib tashlash
      await partnerService.attachMenuItemToBranches(itemId, { venue_ids: [] }, activeVenueId);
      showToast(tr("Taom filial menyusidan o'chirildi!"));
      setItemToDelete(null);
      const [updatedCats, allItems] = await Promise.all([
        (() => {
          const g = resolveGroupId();
          return g ? partnerService.listCategories(g, activeVenueId).catch(() => []) : Promise.resolve(categories);
        })(),
        partnerService.listMenuItems(activeVenueId).catch(() => []),
      ]);
      setCategories(updatedCats);
      setAllMenuItems(allItems);
      setTotalMenuCount(allItems.length);
      if (selectedMenuCategory === "all") {
        setMenuItems(allItems);
      } else {
        const filtered = await partnerService.listMenuItems(activeVenueId, selectedMenuCategory).catch(() => []);
        setMenuItems(filtered);
      }
    } catch (err: any) {
      showToast(err?.message || tr("O'chirishda xatolik"));
    } finally {
      setIsSubmittingMenu(false);
    }
  };

  if (!mounted || !authorized) return null;

  const viewLoading = !noVenue && !noAccess && !sessionError && !loadedViews.has(`${activeVenueId}:${activeTab}:${homeView}`);

  const activeStatus: string | undefined = venuesList.find((v) => v.id === activeVenueId)?.status;
  const publishError = activeVenueId ? publishErrors[activeVenueId] : undefined;
  const statusNote =
    activeStatus === "draft"
      ? publishError && { title: tr("Muassasa mijozlar ilovasida ko‘rinmayapti"), text: publishError }
      : activeStatus && VENUE_STATUS_NOTE[activeStatus];
  const pendingCount = bookings.filter((b) => b.status === "pending").length;

  return (
    <div
      className={`flex flex-col flex-1 w-full min-h-[calc(var(--tg-viewport-height)-var(--tg-safe-top))] bg-[var(--background)] ${
        isDark ? "text-white" : "text-zinc-900"
      } relative select-none`}
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-[calc(var(--tg-safe-top)+16px)] left-1/2 transform -translate-x-1/2 z-[100] px-4 py-2.5 rounded-xl bg-primary text-white text-xs font-bold shadow-xl flex items-center gap-2 border border-white/20">
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-white" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Sessiya yuklanmadi (aloqa yoki server xatosi): bo'sh panel o'rniga sabab va qayta urinish */}
      {sessionError && (
        <div role="alert" className="mx-[18px] mt-3 rounded-2xl border border-[#FFE1CC] bg-[#FFF0E5] px-4 py-3 text-[14px] text-[#0F172A]">
          <p className="font-semibold">{sessionError}</p>
          <button type="button" onClick={startSession} className="mt-3 h-10 rounded-lg bg-[#FF6A00] px-4 text-[14px] font-medium text-white active:scale-95">
            {tr("Qayta urinish")}
          </button>
        </div>
      )}

      {/* Hodim filiali aniqlanmadi: ro'yxatdan o'tish taklif qilinmaydi */}
      {mounted && noAccess && (
        <div role="alert" className="mx-[18px] mt-3 rounded-2xl border border-[#FFE1CC] bg-[#FFF0E5] px-4 py-3 text-[14px] text-[#0F172A]">
          <p className="font-semibold">{tr("Filialingiz aniqlanmadi")}</p>
          <p className="mt-1 text-[#64748B]">{tr("Server bu hisobga muassasa ma’lumotini bermadi. Muassasa egasiga murojaat qiling.")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={startSession} className="h-10 rounded-lg bg-[#FF6A00] px-4 text-[14px] font-medium text-white active:scale-95">
              {tr("Qayta urinish")}
            </button>
            <button type="button" onClick={handleLogout} className="h-10 rounded-lg border border-[#FF6A00] px-4 text-[14px] font-medium text-[#FF6A00] active:scale-95">
              {tr("Boshqa akkaunt bilan kirish")}
            </button>
          </div>
        </div>
      )}

      {/* Akkauntda muassasa yo'q — ro'yxatdan o'tishni yakunlash kerak */}
      {mounted && noVenue && (
        <div role="alert" className="mx-[18px] mt-3 rounded-2xl border border-[#FFE1CC] bg-[#FFF0E5] px-4 py-3 text-[14px] text-[#0F172A]">
          <p className="font-semibold">{tr("Muassasa topilmadi")}</p>
          <p className="mt-1 text-[#64748B]">{tr("Panelni ishlatish uchun hamkor sifatida ro'yxatdan o'tib, muassasangizni qo'shing.")}</p>
          <button
            type="button"
            onClick={() => router.push("/login")}
            className="mt-3 h-10 rounded-lg bg-[#FF6A00] px-4 text-[14px] font-medium text-white active:scale-95"
          >
            {tr("Ro'yxatdan o'tish")}
          </button>
        </div>
      )}

      {/* Yuqori panel — Figma (hamkor): avatar, muassasa nomi, qo'ng'iroqcha */}
      {((activeTab === "home" && homeView === "main") || activeTab === "bookings") && (
        <PanelTopBar
          name={partnerName}
          hasNotice={pendingCount > 0}
          onNameClick={() => setShowVenueDropdown(!showVenueDropdown)}
          onBellClick={() => setActiveTab("bookings")}
        >
              {/* Venue Switcher Dropdown */}
              {showVenueDropdown && (
                <div className="absolute top-12 left-0 w-64 rounded-2xl bg-[#2C2C2E] border border-white/10 shadow-2xl p-2 z-50 text-left">
                  <div className="px-3 py-1.5 text-[10px] font-bold text-zinc-400 uppercase">
                    {tr("Mening filiallarim (")}{venuesList.length})
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1">
                    {venuesList.map((v) => (
                      <button
                        key={v.id}
                        onClick={() => {
                          setActiveVenueId(v.id);
                          setPartnerName(v.name);
                          setShowVenueDropdown(false);
                          showToast(tr("{0} filialiga o'tildi", v.name));
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-xs font-bold text-left flex items-center justify-between transition-colors ${
                          activeVenueId === v.id
                            ? "bg-primary text-white"
                            : "text-white/80 hover:bg-white/10"
                        }`}
                      >
                        <span className="truncate">{v.name}</span>
                        {activeVenueId === v.id && <Check className="h-3.5 w-3.5" />}
                      </button>
                    ))}
                  </div>
                  <div className="pt-2 mt-1 border-t border-white/10">
                    <button
                      onClick={() => {
                        setShowVenueDropdown(false);
                        setShowAddVenueModal(true);
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-primary text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{tr("Yangi filial ochish")}</span>
                    </button>
                  </div>
                </div>
              )}
        </PanelTopBar>
      )}

      {/* TAB 1: ASOSIY — Figma (hamkor) "Homepage" 3122:9801 */}
      {activeTab === "home" && homeView === "queue" && (
        <OrdersTab
          mode="queue"
          onBack={() => setHomeView("main")}
          bookings={bookings}
          tableBoard={boardRows}
          zones={zones}
          loading={viewLoading}
          onConfirm={(id) => handleBookingAction(id, "confirmed")}
          onReject={(id) => handleBookingAction(id, "rejected")}
          onCheckIn={() => setShowCheckInModal(true)}
          onCheckOut={(id) => handleCheckOut(id)}
          onGenerateTables={handleGenerateTables}
          onDaysChange={(days) => setBookingDays((p) => (p.join() === days.join() ? p : days))}
        />
      )}

      {activeTab === "home" && homeView === "branches" && (
        <BranchesScreen
          branches={venuesList.map((v) => ({ id: v.id, name: v.name, street: v.street, house_number: v.house_number, venue_type: v.venue_type }))}
          activeId={activeVenueId}
          onBack={() => setHomeView("main")}
          onAdd={() => setShowAddVenueModal(true)}
          onManage={(id) => {
            if (id !== activeVenueId) {
              const v = venuesList.find((x) => x.id === id);
              setActiveVenueId(id);
              if (v) setPartnerName(v.name);
            }
            setHomeView("main");
          }}
        />
      )}

      {activeTab === "home" && homeView === "main" && statusNote && (
        <div role="status" className="mx-[18px] mt-3 rounded-2xl border border-[#FFE1CC] bg-[#FFF0E5] px-4 py-3 text-left text-[14px] text-[#0F172A]">
          <p className="font-bold">{statusNote.title}</p>
          <p className="mt-1 text-[13px] text-[#475569]">{statusNote.text}</p>
        </div>
      )}

      {activeTab === "home" && homeView === "main" && (
        <HomeTab
          hours={venueHours}
          isOpen={analytics?.is_open_now ?? null}
          queueCount={analytics?.queue_count ?? null}
          week={analytics && (analytics.week ?? []).map((w) => ({ weekday: w.weekday, bookings_count: Number(w.bookings_count) || 0 }))}
          monthBookings={analytics?.month_bookings ?? null}
          bookingsDelta={analytics?.comparison?.bookings_delta_percent}
          branchesTotal={analytics?.branches_total ?? (venuesList.length || null)}
          staffTotal={analytics?.staff_total ?? (staffKnown ? staff.length : null)}
          onQueue={() => setHomeView("queue")}
          onBranches={() => setHomeView("branches")}
          onStaff={() => setActiveTab("staff")}
        />
      )}

      {/* TAB 2: BUYURTMALAR — Figma (hamkor) "Buyurtmalar" 3318:13758 / 3188:8496 */}
      {activeTab === "bookings" && (
        <OrdersTab
          bookings={bookings}
          tableBoard={boardRows}
          zones={zones}
          loading={viewLoading}
          onConfirm={(id) => handleBookingAction(id, "confirmed")}
          onReject={(id) => handleBookingAction(id, "rejected")}
          onCheckIn={() => setShowCheckInModal(true)}
          onCheckOut={(id) => handleCheckOut(id)}
          onGenerateTables={handleGenerateTables}
          onDaysChange={(days) => setBookingDays((p) => (p.join() === days.join() ? p : days))}
          key={hallVenueId ?? "restoran"}
          venueId={hallVenueId ? null : activeVenueId}
          boardError={boardError}
          onReload={loadVenueData}
          onAddDishes={() => setActiveTab("menu")}
          hallVenueId={hallVenueId}
        />
      )}

      {/* TAB 3: MENYU — Figma (hamkor) "Menyu" 3318:14454 / 3197:9246 */}
      {activeTab === "menu" && (
        <div className="flex flex-col flex-1">
          <MenuTab
            categories={categories}
            items={menuItems}
            totalCount={totalMenuCount}
            selected={selectedMenuCategory}
            loading={viewLoading || categoryLoading}
            hasNotice={pendingCount > 0}
            onSelectCategory={handleSelectCategory}
            onAddCategory={() => setShowAddCategoryModal(true)}
            onAddItem={() => setShowAddMenuModal(true)}
            onDeleteItem={(item) => setItemToDelete(item)}
            onBell={() => setActiveTab("bookings")}
            venueId={activeVenueId}
            cart={activeVenueId !== null && orderCart.venueId === activeVenueId ? orderCart.lines : NO_LINES}
            onCart={(fn) => activeVenueId !== null && setOrderCart((p) => ({ venueId: activeVenueId, lines: fn(p.venueId === activeVenueId ? p.lines : NO_LINES) }))}
            cateringSlot={hallVenueId ? <CateringPackages key={hallVenueId} venueId={hallVenueId} onToast={showToast} /> : undefined}
          />

          {/* Modal 1: Add Category Modal */}
          {showAddCategoryModal && (
            <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm flex items-end justify-center">
              <div className="absolute inset-0" onClick={() => setShowAddCategoryModal(false)} />
              <div
                className={`w-full max-w-md rounded-t-[32px] px-6 pt-4 pb-[calc(32px+var(--tg-safe-bottom))] flex flex-col gap-4 z-10 border-t relative text-left ${
                  isDark ? "bg-[#3B3B3B] border-[#5C5C5C]" : "bg-white border-zinc-200"
                }`}
              >
                <div className={`w-12 h-1 rounded-full mx-auto mb-2 ${isDark ? "bg-white/20" : "bg-zinc-250"}`} />
                <div className="flex justify-between items-center">
                  <h3 className="font-black text-base">{tr("Yangi toifa (kategoriya) qo'shish")}</h3>
                  <button
                    onClick={() => setShowAddCategoryModal(false)}
                    className="p-1 rounded-full text-zinc-400 hover:text-zinc-600"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <form onSubmit={handleAddCategory} className="space-y-4">
                  <div>
                    <label className="text-xs font-bold opacity-70 block mb-1">{tr("Toifa nomi")}</label>
                    <input
                      type="text"
                      required
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder={tr("Masalan: Issiq taomlar")}
                      className={`w-full px-4 py-3 rounded-xl border text-sm font-bold outline-none ${
                        isDark ? "border-white/10 bg-[#393939]" : "border-zinc-200 bg-zinc-50"
                      }`}
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold opacity-60 block mb-2">{tr("Tavsiya etilgan toifalar:")}</label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        "Asosiy taomlar",
                        "Salatlar & Gazaklar",
                        "Xamir taomlar",
                        "Ichimliklar",
                        "Shirinliklar",
                        "Kebab & Gril",
                      ].map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setNewCategoryName(tag)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                            newCategoryName === tag
                              ? "bg-[#FF5A00] text-white border-[#FF5A00]"
                              : isDark
                              ? "bg-white/5 border-white/10 text-zinc-300"
                              : "bg-zinc-100 border-zinc-200 text-zinc-700"
                          }`}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingMenu}
                    className="w-full py-3.5 bg-[#FF5A00] hover:bg-[#FF5A00]/90 text-white font-extrabold text-xs rounded-2xl shadow-lg mt-2 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <span>{tr("Toifani saqlash")}</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Taom qo'shish — Figma 3197:9352 / 3197:9417 / 3199:10996 / 3199:11112 */}
          {showAddMenuModal && (
            <MenuItemWizard
              categories={categories}
              branches={venuesList.map((v) => ({ id: v.id, name: v.name }))}
              activeVenueId={activeVenueId}
              submitting={isSubmittingMenu}
              onAddCategory={() => setShowAddCategoryModal(true)}
              onSubmit={handleAddMenuItem}
              onClose={() => setShowAddMenuModal(false)}
            />
          )}

          {/* Modal 3: Delete Confirmation Modal */}
          {itemToDelete && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="absolute inset-0" onClick={() => setItemToDelete(null)} />
              <div
                className={`w-full max-w-sm rounded-3xl p-6 flex flex-col gap-4 z-10 border text-center ${
                  isDark ? "bg-[#3B3B3B] border-[#5C5C5C] text-white" : "bg-white border-zinc-200 text-zinc-900"
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center mx-auto">
                  <Trash2 className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-black text-base">{tr("Taomni o'chirish")}</h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    {tr("Haqiqatan ham")}{" "}<strong className="text-foreground font-bold">"{itemToDelete.name}"</strong>{" "}{tr("taomini filial menyusidan olib tashlamoqchimisiz?")}
                  </p>
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setItemToDelete(null)}
                    className={`flex-1 py-3 rounded-xl font-bold text-xs border transition-colors cursor-pointer ${
                      isDark ? "border-white/10 hover:bg-white/5" : "border-zinc-200 hover:bg-zinc-50"
                    }`}
                  >
                    {tr("Bekor qilish")}
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingMenu}
                    onClick={() => handleDeleteMenuItem(itemToDelete.id)}
                    className="flex-1 py-3 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-red-500/20 cursor-pointer disabled:opacity-50"
                  >
                    <span>{tr("O'chirish")}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: XODIMLAR — Figma 3294:9489 / 3294:9364 */}
      {activeTab === "staff" && (
        <div className="flex flex-1 flex-col">
          <StaffTab
            staff={staff}
            counts={staffCounts}
            loading={viewLoading}
            submitting={isSubmittingStaff}
            loadRoles={loadStaffRoles}
            onToggleActive={handleToggleStaffActive}
            onChangeRole={handleChangeStaffRole}
            onInvite={handleAddStaff}
          />

          {/* Created Staff Invitation Credentials Modal */}
          {createdInvitation && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div
                className={`w-full max-w-sm rounded-3xl p-6 flex flex-col gap-4 z-10 border relative text-left shadow-2xl ${
                  isDark ? "bg-[#3B3B3B] border-[#5C5C5C]" : "bg-white border-zinc-200"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <button
                    onClick={() => setCreatedInvitation(null)}
                    className="p-2 rounded-xl text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div>
                  <h3 className="text-base font-black">{tr("Xodim taklifnomasi yaratildi!")}</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {tr("Ushbu login va parolni xodimga taqdim eting.")}
                  </p>
                </div>

                <div className={`p-4 rounded-2xl border space-y-2.5 ${isDark ? "bg-[#393939]/40 border-white/10" : "bg-zinc-50 border-zinc-200"}`}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400 font-semibold">{tr("Xodim:")}</span>
                    <span className="font-extrabold">{createdInvitation.full_name}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400 font-semibold">{tr("Telefon:")}</span>
                    <span className="font-extrabold">{createdInvitation.phone}</span>
                  </div>
                  <div className="border-t border-zinc-200/50 dark:border-white/5 pt-2 flex items-center justify-between">
                    <div className="text-xs">
                      <span className="text-zinc-400 block font-semibold text-[10px]">{tr("Login:")}</span>
                      <span className="font-mono font-black text-sm text-[#FF5A00]">{createdInvitation.login}</span>
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(createdInvitation.login);
                        showToast(tr("Login nusxalandi!"));
                      }}
                      className="p-1.5 rounded-lg bg-zinc-200 dark:bg-white/10 hover:bg-zinc-300 text-xs font-bold cursor-pointer"
                      title={tr("Nusxa olish")}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="text-xs">
                      <span className="text-zinc-400 block font-semibold text-[10px]">{tr("Vaqtinchalik parol:")}</span>
                      <span className="font-mono font-black text-sm text-emerald-500">{createdInvitation.temporary_password}</span>
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(createdInvitation.temporary_password);
                        showToast(tr("Parol nusxalandi!"));
                      }}
                      className="p-1.5 rounded-lg bg-zinc-200 dark:bg-white/10 hover:bg-zinc-300 text-xs font-bold cursor-pointer"
                      title={tr("Nusxa olish")}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    onClick={() => handleQuickActivateStaff(createdInvitation)}
                    disabled={isSubmittingStaff}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    <span>{tr("Darhol faollashtirish (ro'yxatga qo'shish)")}</span>
                  </button>
                  <button
                    onClick={() => {
                      const shareText = tr("Bazmly tizimiga xodim taklifnomasi:\nIsm: {0}\nLogin: {1}\nParol: {2}", createdInvitation.full_name, createdInvitation.login, createdInvitation.temporary_password);
                      navigator.clipboard.writeText(shareText);
                      showToast(tr("Barcha ma'lumotlar nusxalandi!"));
                      setCreatedInvitation(null);
                    }}
                    className="w-full py-2.5 rounded-xl border border-zinc-200 dark:border-white/10 text-xs font-bold transition-all cursor-pointer"
                  >
                    {tr("Ma'lumotlarni nusxalab yopish")}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Faollashtirilgan xodimning yangi paroli — bir marta ko'rsatiladi */}
      {activatedStaff && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className={`w-full max-w-sm rounded-3xl p-6 flex flex-col gap-4 text-left ${isDark ? "bg-[#2C2C2E]" : "bg-white"}`}>
            <h3 className="text-base font-bold">{activatedStaff.name}{" "}{tr("faollashtirildi")}</h3>
            <p className="text-xs text-zinc-500">
              {tr("Quyidagi parolni xodimga xavfsiz tarzda bering. Bu oynani yopgandan keyin parol qayta ko'rsatilmaydi.")}
            </p>
            <div className={`p-4 rounded-2xl space-y-2 font-mono text-sm ${isDark ? "bg-white/5" : "bg-zinc-50"}`}>
              <div className="flex justify-between gap-3"><span className="text-zinc-400">{tr("Login")}</span><span className="font-bold">{activatedStaff.login}</span></div>
              <div className="flex justify-between gap-3"><span className="text-zinc-400">{tr("Parol")}</span><span className="font-bold text-emerald-600 break-all">{activatedStaff.password}</span></div>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(tr("Login: {0}\nParol: {1}", activatedStaff.login, activatedStaff.password));
                showToast(tr("Login va parol nusxalandi"));
              }}
              className="h-11 rounded-xl border border-zinc-200 dark:border-white/10 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Copy className="w-4 h-4" />{" "}{tr("Nusxa olish")}
            </button>
            <button type="button" onClick={() => setActivatedStaff(null)} className="h-11 rounded-xl bg-[#FF6A00] text-white text-xs font-bold">
              {tr("Yopish")}
            </button>
          </div>
        </div>
      )}

      {/* TAB 5: SOZLAMALAR — Figma (hamkor) "Settings" 3299:10567 */}
      {activeTab === "settings" && (
        <SettingsTab
          name={partnerName}
          location={partnerLocation}
          photo={venuePhoto}
          venueId={activeVenueId}
          onPhotosSaved={(urls) => setVenuePhoto(urls[0] ?? null)}
          venue={venueSettings}
          dark={isDark}
          saving={savingSettings}
          onSave={handleSaveSettings}
          onAddBranch={() => setShowAddVenueModal(true)}
          onMessages={() => setActiveTab("bookings")}
          onToggleTheme={toggleTheme}
          onHelp={() => showToast(tr("Yordam bo'limi tez orada"))}
          onLogout={handleLogout}
        />
      )}

      {/* Pastki menyu — Figma (hamkor) "Botton navigation" */}
      <PanelBottomNav active={activeTab} onChange={setActiveTab} dark={isDark} />

      {/* QR Check-in Modal */}
      {showCheckInModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div className="absolute inset-0" onClick={() => setShowCheckInModal(false)} />
          <div
            className={`w-full max-w-md rounded-[32px] p-6 flex flex-col gap-4 z-10 border relative text-left shadow-2xl ${
              isDark ? "bg-[#3B3B3B] border-[#5C5C5C]" : "bg-white border-zinc-200"
            }`}
          >
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-[#FF6B00]/10 text-[#FF6B00]">
                  <QrCode className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-black text-base">{tr("QR Check-In")}</h3>
                  <p className="text-[11px] text-zinc-400 font-bold">{partnerName}</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowCheckInModal(false);
                  setCheckInResult(null);
                }}
                className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {checkInResult ? (
              <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-500 text-white flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/20">
                  <Check className="w-6 h-6 stroke-[3px]" />
                </div>
                <h4 className="font-extrabold text-sm text-emerald-400">{checkInResult.message}</h4>
                <p className="text-xs text-zinc-400">
                  {tr("Stol:")}{" "}<strong>{checkInResult.booking?.table_number || 4}{tr("-stol")}</strong>{" "}{tr("• Mehmonlar:")}{" "}
                  <strong>{checkInResult.booking?.guests_count || 4}{" "}{tr("kishi")}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCheckInResult(null);
                    setCheckInToken("");
                    setShowCheckInModal(false);
                  }}
                  className="w-full py-3 rounded-xl bg-emerald-500 text-white text-xs font-bold shadow-md cursor-pointer"
                >
                  {tr("Tushunarli")}
                </button>
              </div>
            ) : (
              <form onSubmit={handleCheckIn} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold opacity-60">{tr("Mijoz QR Tokeni yoki Chipta kodi")}</label>
                  <input
                    type="text"
                    required
                    value={checkInToken}
                    onChange={(e) => setCheckInToken(e.target.value)}
                    placeholder={tr("Masalan: BZMLY-1-1788... yoki chipta kodi")}
                    className={`w-full px-4 py-3.5 rounded-xl border text-sm font-mono font-bold outline-none ${
                      isDark ? "border-white/10 bg-[#1E1E1E]" : "border-zinc-200 bg-zinc-50"
                    }`}
                  />
                </div>

                {/* Quick Paste recent tokens from localStorage if available */}
                {typeof window !== "undefined" && localStorage.getItem("my_booking_tokens") && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-zinc-400 uppercase">{tr("Oxirgi chiptalar:")}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(
                        JSON.parse(localStorage.getItem("my_booking_tokens") || "{}")
                      )
                        .slice(0, 2)
                        .map(([bId, tok]: any) => (
                          <button
                            type="button"
                            key={bId}
                            onClick={() => setCheckInToken(tok)}
                            className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-mono text-primary font-bold border border-white/5 cursor-pointer"
                          >
                            {tr("Bron #")}{bId}
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={checkInLoading}
                  className="w-full py-4 bg-[#FF6B00] hover:bg-[#E05000] text-white font-extrabold text-xs tracking-wider rounded-2xl shadow-lg shadow-[#FF6B00]/20 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{tr("MIJOZNI QABUL QILISH (CHECK-IN)")}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Add Venue Modal */}
      {/* Yangi filial qo'shish — Figma 3149:9390 (to'liq ekran) */}
      {showAddVenueModal && (
        <div className="fixed inset-0 z-[70] mx-auto flex max-w-md flex-col bg-white text-left dark:bg-[#2C2C2C]">
          <header className="relative flex h-[75px] shrink-0 items-center justify-center border-b border-[#E5E7EB] px-4 pt-[var(--tg-safe-top)] box-content dark:border-[#777777]">
            <button type="button" onClick={() => setShowAddVenueModal(false)} aria-label={tr("Orqaga")} className="absolute left-4 grid h-[51px] w-10 place-items-center text-[#FF6A00] dark:text-white">
              <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true"><path d="M17.77 3.77L16 2 6 12l10 10 1.77-1.77L9.54 12z" /></svg>
            </button>
            <h3 className="text-[16px] font-bold text-[#111827] dark:text-white">{tr("Yangi filial qo‘shish")}</h3>
          </header>

          <form onSubmit={handleAddVenue} className="flex flex-1 flex-col gap-6 overflow-y-auto px-5 pt-4 pb-8 [&>*]:shrink-0">
            {(() => {
              const label = "text-[14px] font-medium text-[#374151] dark:text-white";
              // iOS: time maydoni o'z ichki kengligi bilan katakdan chiqmasin
              const timeFix = "block min-w-0 max-w-full appearance-none py-0 leading-[50px] [&::-webkit-date-and-time-value]:leading-[50px] [&::-webkit-date-and-time-value]:text-left [&::-webkit-date-and-time-value]:min-h-[1.5em]";
              const inp = "h-[52px] w-full rounded-[12px] border border-[#C6C6C6] bg-white px-4 text-[16px] text-[#111827] outline-none placeholder:text-[#888B93] focus:border-[#FF6A00] dark:border-[#5C5C5C] dark:bg-[#3B3B3B] dark:text-white";
              return (
                <>
                  <label className="flex flex-col gap-1.5">
                    <span className={label}>{tr("Filial nomi")}</span>
                    <input required value={newVenueName} onChange={(e) => setNewVenueName(e.target.value)} placeholder={tr("Masalan: Tashkent City filiali")} className={inp} />
                  </label>

                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
                    <label className="flex min-w-0 flex-col gap-1.5">
                      <span className={label}>{tr("Viloyat")}</span>
                      <select
                        required
                        value={newVenueRegionId ?? ""}
                        onChange={(e) => {
                          setNewVenueRegionId(Number(e.target.value) || null);
                          setNewVenueDistrictId(null);
                          setVenueDistricts([]);
                        }}
                        className={inp}
                      >
                        <option value="">{tr("Tanlang")}</option>
                        {venueRegions.map((r) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex min-w-0 flex-col gap-1.5">
                      <span className={label}>{tr("Tuman")}</span>
                      <select required disabled={!newVenueRegionId} value={newVenueDistrictId ?? ""} onChange={(e) => setNewVenueDistrictId(Number(e.target.value) || null)} className={`${inp} disabled:opacity-50`}>
                        <option value="">{tr("Tanlang")}</option>
                        {venueDistricts.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className={label}>{tr("Manzil")}</span>
                    <div className="grid grid-cols-[1fr_88px] gap-3">
                      <span className="relative">
                        <svg viewBox="0 0 24 24" className="absolute left-4 top-1/2 size-5 -translate-y-1/2 text-[#9CA3AF]" fill="currentColor" aria-hidden="true"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5z" /></svg>
                        <input required value={newVenueStreet} onChange={(e) => setNewVenueStreet(e.target.value)} placeholder={tr("Ko‘cha")} className={`${inp} pl-11`} />
                      </span>
                      <input required value={newVenueHouse} onChange={(e) => setNewVenueHouse(e.target.value)} placeholder={tr("Uy")} aria-label={tr("Uy raqami")} className={inp} />
                    </div>
                  </div>

                  {/* Xarita o'rniga: joylashuvni aniqlash (Figma'dagi my_location tugmasi) */}
                  <button
                    type="button"
                    onClick={detectVenueLocation}
                    disabled={locatingVenue}
                    className={`relative flex h-[144px] flex-col items-center justify-center gap-2 overflow-hidden rounded-[12px] border text-center ${newVenueCoords ? "border-[#22C55E] bg-[#F0FDF4]" : "border-[#E5E7EB] bg-[#F8F7F5] dark:border-[#5C5C5C] dark:bg-[#3B3B3B]"}`}
                  >
                    {locatingVenue ? (
                      <Loader2 className="size-9 animate-spin text-[#FF6A00]" />
                    ) : (
                      <svg viewBox="0 0 24 24" className={`size-9 ${newVenueCoords ? "text-[#22C55E]" : "text-[#FF6A00]"}`} fill="currentColor" aria-hidden="true"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5z" /></svg>
                    )}
                    <span className="rounded-md bg-white px-2 py-1 text-[12px] font-medium text-[#111827] shadow-sm">
                      {newVenueCoords ? tr("Joylashuv aniqlandi ({0}, {1})", newVenueCoords.lat.toFixed(4), newVenueCoords.lng.toFixed(4)) : tr("Joylashuvni aniqlash — filialda turib bosing")}
                    </span>
                  </button>

                  <div className="flex flex-col gap-1.5">
                    <span className={label}>{tr("Ish vaqti")}</span>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3">
                      <label className="flex min-w-0 flex-col gap-1">
                        <input type="time" required value={newVenueOpens} onChange={(e) => setNewVenueOpens(e.target.value)} className={`${inp} ${timeFix}`} />
                        <span className="text-[12px] text-[#6B7280]">{tr("Boshlanish")}</span>
                      </label>
                      <span className="flex h-[52px] items-center text-[16px] text-[#9CA3AF]">-</span>
                      <label className="flex min-w-0 flex-col gap-1">
                        <input type="time" required value={newVenueCloses} onChange={(e) => setNewVenueCloses(e.target.value)} className={`${inp} ${timeFix}`} />
                        <span className="text-[12px] text-[#6B7280]">{tr("Tugash")}</span>
                      </label>
                    </div>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className={label}>{tr("Telefon")}</span>
                    <span className="flex h-[52px] items-center rounded-[12px] border border-[#C6C6C6] bg-white focus-within:border-[#FF6A00] dark:border-[#5C5C5C] dark:bg-[#3B3B3B]">
                      <span className="flex items-center gap-2 pr-2 pl-4 text-[14px] font-medium text-[#6B7280]">+998<i className="h-4 w-px bg-[#D1D5DB]" /></span>
                      <input
                        type="tel"
                        required
                        inputMode="numeric"
                        value={newVenuePhone}
                        onChange={(e) => setNewVenuePhone(e.target.value.replace(/[^\d ]/g, "").slice(0, 12))}
                        placeholder="90 123 45 67"
                        className="h-full min-w-0 flex-1 bg-transparent pr-4 text-[16px] text-[#111827] outline-none placeholder:text-[#888B93] dark:text-white"
                      />
                    </span>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className={label}>{tr("Umumiy joylar soni (ixtiyoriy)")}</span>
                    <input inputMode="numeric" value={newVenueSeats} onChange={(e) => setNewVenueSeats(e.target.value.replace(/\D/g, "").slice(0, 5))} placeholder={tr("Masalan: 120")} className={inp} />
                  </label>

                  <button
                    type="submit"
                    disabled={isAddingVenue}
                    className="mt-2 flex h-14 shrink-0 items-center justify-center gap-2 rounded-[64px] bg-[#FF6A00] text-[18px] font-bold text-white disabled:opacity-60 active:scale-[0.99]"
                  >
                    {tr("Filialni qo‘shish")}
                  </button>
                  <p className="text-center text-[12px] text-[#6B7280]">{tr("Filial qo‘shilgach, mijozlar katalogida ko‘rinadi.")}</p>
                </>
              );
            })()}
          </form>
        </div>
      )}
    </div>
  );
}
