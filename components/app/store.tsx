"use client";

import {
  createContext,
  useContext,
  useState,
  useMemo,
  useCallback,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import type { Category, Transaction, Subscription, Budget, Frequency, SubscriptionStatus, Currency, PaymentMethod } from "@/lib/notion/schemas";
import {
  type Period,
  type DateRange,
  rangeFor,
  shiftRange,
  rangeLabel as formatRangeLabel,
  comparisonRange,
  yearsIn,
  addMonthsClamped,
  startOfDay,
  endOfDay,
  startOfMonth,
  toISO,
  parseDate,
} from "@/lib/date-range";
import { type TxFilter, EMPTY_TX_FILTER } from "@/lib/tx-filter";
import { addInterval } from "@/lib/recurrence";
import { fmt } from "@/lib/format";
import { setLocalDay, applyServerLog, revertToConfirmed, monthKey, type HabitDef, type HabitLog } from "@/lib/habits";
import { saveConnBackup } from "@/lib/conn-backup";
import {
  closingCutoff,
  carryFor,
  openingBalance,
  availableFor,
  initialForAvailable,
  type CarryResult,
  type Available,
} from "@/lib/balance";

// ---- UI domain types ----
export type TxType = "expense" | "income";

export interface UICategory {
  id: string;
  name: string;
  icon: string;
  color: string;
  type: TxType;
}

export interface UITx {
  id: string;
  cat: string | null;
  amount: number;
  date: Date;
  note: string;
  type: TxType;
  // Fijo (Subscription) al que corresponde este movimiento, si lo registró el
  // botón "Registrar pago". Alimenta "Pagos registrados" en el editor del fijo.
  sub: string | null;
  // Transferencia entre cuentas: no es ingreso ni gasto, no entra en totales ni saldo.
  transfer: boolean;
  // Moneda del movimiento. La app no convierte: el saldo suma todo sin conversión.
  currency: string;
  // Cómo se pagó (solo gastos, opcional): Efectivo / Bizum / Débito / Crédito.
  pay: PaymentMethod | null;
}

// Recurrentes (gastos/ingresos fijos). Dates stay as YYYY-MM-DD strings —
// unlike UITx, there's no per-month calendar filtering here, and the
// recurrence math in lib/recurrence.ts operates on ISO strings directly.
export interface UISub {
  id: string;
  name: string;
  type: TxType;
  amount: number;
  currency: Currency;
  frequency: Frequency;
  customIntervalDays: number | null;
  dueDay: number | null;
  startDate: string;
  nextChargeDate: string | null;
  lastChargedDate: string | null;
  endDate: string | null;
  status: SubscriptionStatus;
  notes: string;
  cat: string | null;
}

// Presupuesto mensual por categoría (DB Budgets). `month` es el primer día del
// mes en formato ISO (YYYY-MM-01) — un presupuesto por categoría y mes.
export interface UIBudget {
  id: string;
  name: string;
  limit: number;
  currency: AppCurrency;
  month: string;
  recurring: boolean;
  alertAt80: boolean;
  categoryId: string | null;
}

// "system" sigue la apariencia del dispositivo (matchMedia); el tema resuelto
// ("light" | "dark") se escribe en <html data-theme>.
export type Theme = "system" | "light" | "dark";
export interface Notice {
  kind: "error" | "success";
  text: string;
}
export type DashStyle = "A" | "B" | "C";
export type AppCurrency = "ARS" | "USD" | "EUR";
export type Screen = "dashboard" | "movimientos" | "calendario" | "categorias" | "recurrentes" | "habitos" | "ajustes";
export type { HabitDef, HabitLog };
export type NewHabitInput = Omit<HabitDef, "id" | "status" | "createdAt" | "order"> & { order?: number | null };
export type Sim = "normal" | "loading" | "empty" | "error";

interface EntryState {
  open: boolean;
  kind: TxType;
  date: Date | null;
  edit: UITx | null;
  // Si viene seteado, el modal está confirmando este fijo (ver
  // modal-new-entry.tsx): precarga monto/categoría/nota y pide la fecha.
  sub: UISub | null;
}

interface BreakdownItem {
  cat: string;
  total: number;
  name: string;
  color: string;
  icon: string;
  pct: number;
}

interface StoreValue {
  categories: UICategory[];
  byId: Record<string, UICategory>;
  transactions: UITx[];
  visibleTx: UITx[];
  breakdown: BreakdownItem[];
  totals: { income: number; expense: number; balance: number };
  period: Period;
  setPeriod: (p: Period) => void;
  range: DateRange;
  prevRange: DateRange;
  rangeLabel: string;
  navRange: (delta: number) => void;
  setRange: (start: Date, end: Date) => void;
  prevTotals: { income: number; expense: number; balance: number };
  month: number;
  year: number;
  navMonth: (delta: number) => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
  dashStyle: DashStyle;
  setDashStyle: (d: DashStyle) => void;
  currency: AppCurrency;
  setCurrency: (c: AppCurrency) => void;
  focus: TxType;
  setFocus: (f: TxType) => void;
  txFilter: TxFilter;
  setTxFilter: (f: TxFilter) => void;
  sim: Sim;
  setSim: (s: Sim) => void;
  loading: boolean;
  loadError: boolean;
  notice: Notice | null;
  dismissNotice: () => void;
  screen: Screen;
  setScreen: (s: Screen) => void;
  entry: EntryState;
  openEntry: (kind?: TxType, date?: Date | null) => void;
  openEdit: (tx: UITx) => void;
  openConfirmSub: (sub: UISub) => void;
  closeEntry: () => void;
  mode?: "mobile" | "desktop";
  addTransaction: (tx: { cat: string; amount: number; date: Date; note: string; pay?: PaymentMethod | null }) => Promise<void>;
  updateTransaction: (
    id: string,
    patch: { cat?: string; amount?: number; date?: Date; note?: string; pay?: PaymentMethod | null }
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  addCategory: (cat: { name: string; type: TxType; icon: string; color: string }) => Promise<string>;
  updateCategory: (
    id: string,
    patch: { name?: string; type?: TxType; icon?: string; color?: string }
  ) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  subscriptions: UISub[];
  addSubscription: (sub: NewSubInput) => Promise<void>;
  updateSubscription: (id: string, patch: Partial<NewSubInput> & { status?: SubscriptionStatus }) => Promise<void>;
  deleteSubscription: (id: string) => Promise<void>;
  // pagos registrados de un fijo (movimientos enlazados por `sub`), del más
  // nuevo al más viejo; solo cubre los años ya cargados en cache.
  subPayments: (subId: string) => UITx[];
  confirmSubscription: (
    sub: UISub,
    input: { date: Date; amount: number; cat: string | null; note: string; pay?: PaymentMethod | null }
  ) => Promise<void>;
  budgets: UIBudget[];
  setBudget: (categoryId: string, limit: number) => Promise<void>;
  // ---- hábitos ----
  habits: HabitDef[];
  habitLogs: HabitLog[];
  habitsState: "idle" | "loading" | "ready" | "error";
  loadHabits: () => Promise<void>;
  // lanza si falla (el editor muestra el motivo)
  addHabit: (input: NewHabitInput) => Promise<HabitDef>;
  updateHabit: (id: string, patch: Partial<Omit<HabitDef, "id" | "createdAt">>) => Promise<void>;
  archiveHabit: (id: string) => Promise<void>;
  // optimista: tilda/destilda `date` (YYYY-MM-DD) al instante y sincroniza
  toggleHabit: (id: string, date: string) => void;
  // ---- saldo acumulado ("dinero en mi poder") ----
  initialYear: number;
  // "Disponible hoy": saldo inicial + todo lo fechado hasta hoy. No depende del rango.
  available: AvailableState;
  // fija el Disponible de hoy en `amount` recalculando el saldo inicial (puede quedar negativo)
  setAvailableToday: (amount: number) => Promise<void>;
  // día de hoy (YYYY-MM-DD, local); se actualiza al volver a la app y a medianoche
  today: string;
  // hay movimientos todavía sin confirmar en Notion (id "tmp-")
  hasPendingTx: boolean;
  // saldo del período visible (solo la hoja "Tu saldo")
  carry: CarryState;
  retryHistory: () => void;
  // saldo inicial (Notion · Accounts.InitialBalance); null mientras carga
  initialBalance: number | null;
  // no se pudo leer el saldo inicial de Notion (retryHistory reintenta)
  initialBalanceError: boolean;
  setInitialBalance: (n: number) => Promise<void>;
  // todos los movimientos cargados (años en caché + historial), con optimistas
  allTx: UITx[];
  // saldo justo antes de `date` (exclusivo); null si todavía no se puede calcular
  balanceBefore: (date: Date) => number | null;
  // el rango visible depende de años que aún no se trajeron
  rangePending: boolean;
}

export type CarryState =
  | { status: "loading" }
  | { status: "error" }
  | ({ status: "ready" } & CarryResult);

export type AvailableState =
  | { status: "loading" }
  | { status: "error" }
  | ({ status: "ready" } & Available);

export interface NewSubInput {
  name: string;
  type: TxType;
  amount: number;
  currency: Currency;
  frequency: Frequency;
  customIntervalDays?: number;
  dueDay?: number;
  startDate: string;
  nextChargeDate?: string;
  cat: string | null;
  notes?: string;
}

const StoreCtx = createContext<StoreValue | null>(null);

// ---- mappers ----
const DEFAULT_COLOR = "#9aa0a6";

function catToUI(c: Category): UICategory {
  return {
    id: c.id,
    name: c.name,
    icon: c.icon || "Tag",
    color: c.color || DEFAULT_COLOR,
    type: c.kind === "Ingreso" ? "income" : "expense",
  };
}

function txToUI(t: Transaction, byId: Record<string, UICategory>): UITx {
  const cat = t.categoryId ? byId[t.categoryId] : null;
  const type: TxType = cat ? cat.type : t.type === "Ingreso" ? "income" : "expense";
  return {
    id: t.id,
    cat: t.categoryId,
    amount: t.amount,
    date: parseDate(t.date),
    note: t.notes || "",
    type,
    sub: t.subscriptionId,
    transfer: t.type === "Transferencia",
    currency: t.currency ?? "ARS",
    pay: t.paymentMethod,
  };
}

function subToUI(s: Subscription): UISub {
  return {
    id: s.id,
    name: s.name,
    type: s.type === "Ingreso" ? "income" : "expense",
    amount: s.amount,
    currency: s.currency ?? "ARS",
    frequency: s.frequency ?? "Mensual",
    customIntervalDays: s.customIntervalDays,
    dueDay: s.dueDay,
    startDate: s.startDate ?? toISO(new Date()),
    nextChargeDate: s.nextChargeDate,
    lastChargedDate: s.lastChargedDate,
    endDate: s.endDate,
    status: s.status ?? "Activa",
    notes: s.notes ?? "",
    cat: s.categoryId,
  };
}

function budgetToUI(b: Budget): UIBudget {
  return {
    id: b.id,
    name: b.name,
    limit: b.limit,
    currency: b.currency ?? "ARS",
    month: b.month ?? toISO(new Date()),
    recurring: b.recurring,
    alertAt80: b.alertAt80,
    categoryId: b.categoryId,
  };
}

// Cambios locales (crear/editar/borrar) numerados en secuencia. Al llegar la
// foto de un año del servidor (que puede ser anterior a esos cambios), lo que se
// tocó DESPUÉS de lanzar el pedido gana: no se pierde un alta recién confirmada
// ni se resucita algo borrado o movido de año. `year` = año donde vive ahora
// (null = borrado).
interface Touch {
  seq: number;
  year: number | null;
}

function mergeYear(y: number, local: UITx[], fresh: UITx[], touches: Map<string, Touch>, since: number): UITx[] {
  const recent = (id: string) => {
    const t = touches.get(id);
    return t && t.seq > since ? t : undefined;
  };
  const freshIds = new Set(fresh.map((t) => t.id));
  const merged: UITx[] = [];
  for (const t of fresh) {
    const r = recent(t.id);
    if (!r) merged.push(t);
    else if (r.year === y) merged.push(local.find((l) => l.id === t.id) ?? t);
    // si no: se borró o se movió de año después del pedido → no se resucita
  }
  const extras = local.filter((l) => !freshIds.has(l.id) && (l.id.startsWith("tmp-") || recent(l.id)?.year === y));
  return [...extras, ...merged];
}

function persist(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

// crypto.randomUUID solo existe en contextos seguros (https/localhost): sobre
// http://<ip-lan> tira TypeError antes de guardar. Fallback para no depender de eso.
function newTempId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// Respuesta no-2xx de la API. `detail` es el motivo que devolvió el servidor
// (`message` / `code` de Notion o `error`); `expired` = Notion no está conectado
// (cualquier 401 propio; los fallos de Notion llegan como 502).
class HttpError extends Error {
  status: number;
  detail: string | null;
  expired: boolean;
  constructor(status: number, detail: string | null, expired: boolean) {
    super(`HTTP ${status}${detail ? ` · ${detail}` : ""}`);
    this.status = status;
    this.detail = detail;
    this.expired = expired;
  }
}

function httpErrorFrom(res: Response, body: unknown): HttpError {
  const b = (body && typeof body === "object" ? body : {}) as { error?: unknown; code?: unknown; message?: unknown };
  const pick = (v: unknown) => (typeof v === "string" && v ? v : null);
  const detail = pick(b.message) ?? pick(b.code) ?? pick(b.error);
  const expired = res.status === 401;
  return new HttpError(res.status, detail, expired);
}

async function httpError(res: Response): Promise<HttpError> {
  return httpErrorFrom(res, await res.json().catch(() => null));
}

// Texto del toast: dice por qué falló en vez de un genérico.
function failureText(err: unknown, fallback: string): string {
  if (err instanceof HttpError) {
    if (err.expired) return "Notion se desconectó. Volvé a conectar.";
    if (err.status === 429) return err.detail ?? "Demasiadas operaciones. Esperá un minuto.";
    // Notion bloquea crear páginas cuando el workspace agotó los bloques del plan gratis
    if (err.detail && /free blocks/i.test(err.detail)) {
      return "Notion no deja crear más: el workspace llegó al límite de bloques del plan gratis. Hay que liberar espacio o mejorar el plan.";
    }
    return `${fallback} (${err.detail ?? "error " + err.status})`.slice(0, 140);
  }
  if (err instanceof TypeError && /fetch|network|load failed/i.test(err.message)) return `${fallback}: sin conexión`;
  return fallback;
}

export function StoreProvider({
  children,
  initialCategories,
  initialTransactions,
  initialSubscriptions,
  initialYear,
  initialLoadError,
  mode,
}: {
  children: ReactNode;
  initialCategories: Category[];
  initialTransactions: Transaction[];
  initialSubscriptions?: Subscription[];
  initialYear: number;
  // El fetch del servidor falló (Notion caído, token inválido, red). Distinto de
  // "no hay datos": sin esto un 401 se dibuja como "no tenés movimientos".
  initialLoadError?: boolean;
  mode?: "mobile" | "desktop";
}) {
  const [categories, setCategories] = useState<UICategory[]>(() =>
    initialCategories.map(catToUI)
  );

  const [subscriptions, setSubscriptions] = useState<UISub[]>(() =>
    (initialSubscriptions ?? []).map(subToUI)
  );

  const [budgets, setBudgets] = useState<UIBudget[]>([]);
  const [habits, setHabits] = useState<HabitDef[]>([]);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);
  const [habitsState, setHabitsState] = useState<"idle" | "loading" | "ready" | "error">("idle");

  const byId = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c])),
    [categories]
  );

  // transactions cache by year (UI shape). Seeded with initial year.
  const [txByYear, setTxByYear] = useState<Record<number, UITx[]>>(() => {
    const seedById = Object.fromEntries(
      initialCategories.map((c) => [c.id, catToUI(c)])
    );
    return { [initialYear]: initialTransactions.map((t) => txToUI(t, seedById)) };
  });
  // Años cuyo contenido llegó completo (del servidor o de la API). Distinto de
  // "tiene entrada en txByYear": upsertTx puede crear un año con solo un movimiento
  // optimista, y ese año no está cargado.
  const [loadedYears, setLoadedYears] = useState<Set<number>>(() => new Set([initialYear]));
  // Historial anterior a initialYear (saldo arrastrado). Se pide UNA vez.
  const [history, setHistory] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [initialBalance, setInitialBalanceRaw] = useState<number | null>(null);
  const isLoaded = useCallback(
    (y: number) => loadedYears.has(y) || (history === "ready" && y < initialYear),
    [loadedYears, history, initialYear]
  );

  const now = new Date();
  // Hoy (local). Se renueva al volver a la app y a medianoche: el Disponible y el
  // contador de Fijos dependen del día, no del reloj de cada render.
  const [today, setToday] = useState(() => toISO(new Date()));
  const [periodRaw, setPeriodRaw] = useState<Period>("Mes");
  const [anchor, setAnchor] = useState<Date>(() =>
    initialYear === now.getFullYear() ? now : new Date(initialYear, 0, 1)
  );
  const [customRange, setCustomRange] = useState<DateRange | null>(null);
  const month = anchor.getMonth();
  const year = anchor.getFullYear();
  const [loading, setLoading] = useState(false);

  const [theme, setThemeRaw] = useState<Theme>("system");
  const [dashStyle, setDashStyleRaw] = useState<DashStyle>("A");
  const [currency, setCurrencyRaw] = useState<AppCurrency>("EUR");
  const [focus, setFocusRaw] = useState<TxType>("expense");
  // Filtro de Movimientos (tipo + categorías). A propósito NO persiste en
  // localStorage: un filtro que sobrevive al reload y esconde movimientos es
  // una trampa de UX ("¿dónde están mis datos?"). Se resetea al recargar.
  const [txFilter, setTxFilter] = useState<TxFilter>(EMPTY_TX_FILTER);
  const [sim, setSim] = useState<Sim>("normal");
  const loadError = !!initialLoadError;
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [prefsReady, setPrefsReady] = useState(false);

  // hydrate prefs from localStorage (external store) — client only, runs once.
  useEffect(() => {
    const t = (localStorage.getItem("um.theme") as Theme) || "system";
    const d = (localStorage.getItem("um.dash") as DashStyle) || "A";
    const c = (localStorage.getItem("um.currency") as AppCurrency) || "EUR";
    const f = (localStorage.getItem("um.focus") as TxType) || "expense";
    const p = (localStorage.getItem("um.period") as Period) || "Mes";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing from localStorage on mount
    setThemeRaw(t);
    setDashStyleRaw(d);
    setCurrencyRaw(c);
    setFocusRaw(f);
    // preferencia retirada: un solo acento, se borra la clave vieja
    try {
      localStorage.removeItem("um.accent");
    } catch {
      /* ignore */
    }
    // preferencia retirada: siempre acumulado
    try {
      localStorage.removeItem("um.carry");
    } catch {
      /* ignore */
    }
    if (p === "Personalizado") {
      const rs = localStorage.getItem("um.rangeStart");
      const re = localStorage.getItem("um.rangeEnd");
      if (rs && re) {
        setCustomRange({ start: startOfDay(parseDate(rs)), end: endOfDay(parseDate(re)) });
        setPeriodRaw(p);
      }
      // sin rango guardado, se queda en "Mes" (default) en vez de un Personalizado vacío
    } else {
      setPeriodRaw(p);
    }
    setPrefsReady(true);
  }, []);

  // Escribe el tema resuelto en <html> (el script de app/layout.tsx ya lo
  // hizo antes del primer paint; esto lo mantiene al cambiar). "system" escucha
  // los cambios de apariencia del dispositivo. Espera a hidratar las prefs para
  // no pisar el valor guardado con el default.
  useEffect(() => {
    if (!prefsReady) return;
    const root = document.documentElement;
    // La barra de Chrome en Android (y la de Safari hasta iOS 18) se tiñe con
    // theme-color: se iguala al fondo real para que coincida aunque el tema se
    // elija a mano (las metas de app/layout.tsx solo siguen al sistema).
    const syncThemeColor = () => {
      const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
      if (!bg) return;
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
        m.content = bg;
      });
    };
    if (theme !== "system") {
      root.dataset.theme = theme;
      syncThemeColor();
      return;
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      root.dataset.theme = mq.matches ? "dark" : "light";
      syncThemeColor();
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [prefsReady, theme]);

  // renueva `today` al volver a la app y a medianoche (un teléfono en el bolsillo
  // puede pasar días sin recargar)
  useEffect(() => {
    const sync = () =>
      setToday((cur) => {
        const t = toISO(new Date());
        return t === cur ? cur : t;
      });
    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    document.addEventListener("visibilitychange", onVisible);
    const midnight = new Date();
    midnight.setHours(24, 0, 1, 0);
    const timer = setTimeout(sync, Math.max(midnight.getTime() - Date.now(), 1000));
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearTimeout(timer);
    };
  }, [today]);

  const setTheme = useCallback((v: Theme) => {
    setThemeRaw(v);
    persist("um.theme", v);
  }, []);
  const setDashStyle = useCallback((v: DashStyle) => {
    setDashStyleRaw(v);
    persist("um.dash", v);
  }, []);
  const setCurrency = useCallback((v: AppCurrency) => {
    setCurrencyRaw(v);
    persist("um.currency", v);
  }, []);
  const setFocus = useCallback((v: TxType) => {
    setFocusRaw(v);
    persist("um.focus", v);
  }, []);

  const setPeriod = useCallback((p: Period) => {
    setSim((s) => (s === "empty" || s === "error" ? "normal" : s));
    setPeriodRaw(p);
    persist("um.period", p);
  }, []);

  // rango efectivo: derivado del anchor para períodos fijos, o el rango
  // custom elegido en el selector para "Personalizado" (con fallback al mes
  // actual mientras el usuario todavía no eligió fechas).
  const range = useMemo<DateRange>(() => {
    if (periodRaw === "Personalizado") return customRange ?? rangeFor("Mes", anchor);
    return rangeFor(periodRaw, anchor);
  }, [periodRaw, anchor, customRange]);

  // Para períodos fijos compara contra el anterior completo (febrero vs todo
  // enero); "Personalizado" compara contra un tramo del mismo largo.
  const prevRange = useMemo<DateRange>(() => comparisonRange(range, periodRaw), [range, periodRaw]);

  const rangeLabelStr = useMemo(() => formatRangeLabel(range, periodRaw), [range, periodRaw]);

  const navRange = useCallback(
    (delta: number) => {
      setSim((s) => (s === "empty" || s === "error" ? "normal" : s));
      if (periodRaw === "Personalizado") {
        const next = shiftRange(customRange ?? range, "Personalizado", delta);
        setCustomRange(next);
        persist("um.rangeStart", toISO(next.start));
        persist("um.rangeEnd", toISO(next.end));
      } else {
        const next = shiftRange(range, periodRaw, delta);
        setAnchor(next.start);
      }
    },
    [periodRaw, range, customRange]
  );

  const setRangeFn = useCallback((start: Date, end: Date) => {
    setSim((s) => (s === "empty" || s === "error" ? "normal" : s));
    const [s0, e0] = start.getTime() <= end.getTime() ? [start, end] : [end, start];
    const next: DateRange = { start: startOfDay(s0), end: endOfDay(e0) };
    setCustomRange(next);
    setPeriodRaw("Personalizado");
    persist("um.period", "Personalizado");
    persist("um.rangeStart", toISO(next.start));
    persist("um.rangeEnd", toISO(next.end));
  }, []);

  const [entry, setEntry] = useState<EntryState>({
    open: false,
    kind: "expense",
    date: null,
    edit: null,
    sub: null,
  });
  const openEntry = useCallback(
    (kind?: TxType, date?: Date | null) =>
      setEntry({ open: true, kind: kind || "expense", date: date || null, edit: null, sub: null }),
    []
  );
  const openEdit = useCallback((tx: UITx) => {
    // tx optimista aún sin id real de Notion: no se puede editar/borrar todavía
    if (tx.id.startsWith("tmp-")) return;
    setEntry({ open: true, kind: tx.type, date: tx.date, edit: tx, sub: null });
  }, []);
  const openConfirmSub = useCallback((sub: UISub) => {
    setEntry({ open: true, kind: sub.type, date: null, edit: null, sub });
  }, []);

  // avisos: los errores quedan hasta que se cierran (time-boxed UI es un
  // problema de accesibilidad); los éxitos se limpian solos a los 2.5 s.
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showNotice = useCallback((text: string, kind: Notice["kind"] = "error") => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    if (kind === "error") {
      setNotice({ kind, text });
      return;
    }
    // un éxito no tapa un error que todavía no se leyó; el timer solo limpia éxitos
    setNotice((cur) => (cur && cur.kind === "error" ? cur : { kind, text }));
    noticeTimer.current = setTimeout(() => setNotice((cur) => (cur && cur.kind === "success" ? null : cur)), 2500);
  }, []);
  const dismissNotice = useCallback(() => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(null);
  }, []);
  // error de una mutación: muestra el motivo real (la redirección a /setup cuando
  // Notion se desconecta la dispara apiFetch)
  const notifyFailure = useCallback(
    (err: unknown, fallback: string) => {
      console.error(err);
      showNotice(failureText(err, fallback));
    },
    [showNotice]
  );

  // fetch de TODA la app: ante un 401 (Notion desconectado) avisa una sola vez y
  // lleva a /setup. Lecturas y mutaciones pasan por acá.
  const disconnectHandled = useRef(false);
  const apiFetch = useCallback(
    async (input: string, init?: RequestInit) => {
      const res = await fetch(input, init);
      if (res.status === 401 && !disconnectHandled.current) {
        disconnectHandled.current = true;
        // token rechazado por Notion (regenerado / revocado): /setup pide el nuevo
        const body = await res.clone().json().catch(() => null);
        const reason = body?.code === "notion_token_invalid" ? "revoked" : "expired";
        showNotice("Notion se desconectó. Este cambio no se guardó.");
        setTimeout(() => location.replace(`/setup?reason=${reason}`), 1800);
      }
      return res;
    },
    [showNotice]
  );
  const closeEntry = useCallback(() => setEntry((e) => ({ ...e, open: false })), []);

  const transactions = useMemo(() => txByYear[year] || [], [txByYear, year]);

  // fetch a year if not cached (dedup de requests en vuelo)
  const inFlightYears = useRef<Set<number>>(new Set());
  const touches = useRef(new Map<string, Touch>());
  const touchSeq = useRef(0);
  const ensureYear = useCallback(
    async (y: number) => {
      if (isLoaded(y) || inFlightYears.current.has(y)) return;
      inFlightYears.current.add(y);
      setLoading(true);
      const since = touchSeq.current;
      try {
        const res = await apiFetch(`/api/transactions?year=${y}`);
        if (!res.ok) throw new Error(`GET /api/transactions?year=${y} → ${res.status}`);
        const data = await res.json();
        const list: Transaction[] = data.transactions || [];
        // lo que se creó/editó/borró mientras el pedido estaba en vuelo gana
        // sobre la foto del servidor (si no, el fetch lo pisa y el saldo salta)
        const fresh = list.map((t) => txToUI(t, byId));
        setTxByYear((prev) => ({ ...prev, [y]: mergeYear(y, prev[y] ?? [], fresh, touches.current, since) }));
        setLoadedYears((prev) => new Set(prev).add(y));
      } catch (err) {
        console.error(err);
        setSim("error");
      } finally {
        inFlightYears.current.delete(y);
        setLoading(false);
      }
    },
    [apiFetch, isLoaded, byId]
  );

  const navMonth = useCallback(
    (delta: number) => {
      setSim((s) => (s === "empty" || s === "error" ? "normal" : s));
      const next = addMonthsClamped(anchor, delta);
      setAnchor(next);
      if (!isLoaded(next.getFullYear())) void ensureYear(next.getFullYear());
    },
    [anchor, isLoaded, ensureYear]
  );

  // asegura en cache todos los años que tocan el rango visible y el de
  // comparación — cubre pills fijas, navRange y el selector de rango custom.
  useEffect(() => {
    const years = new Set<number>([...yearsIn(range), ...yearsIn(prevRange)]);
    // el Disponible necesita todos los años desde initialYear hasta hoy (o hasta el corte del rango)
    const nowDate = new Date();
    const last = Math.max(nowDate.getFullYear(), closingCutoff(range, nowDate).until.getFullYear());
    for (let y = initialYear; y <= last; y++) years.add(y);
    years.forEach((y) => {
      if (!isLoaded(y)) void ensureYear(y);
    });
  }, [range, prevRange, initialYear, isLoaded, ensureYear]);

  // rango visible con años todavía sin traer: evita mostrar un "Sin movimientos" falso
  const rangePending = useMemo(() => yearsIn(range).some((y) => !isLoaded(y)), [range, isLoaded]);

  // presupuestos del mes que muestra el Calendario/anchor (son mensuales por
  // definición del schema de Notion — no siguen al rango del Resumen).
  useEffect(() => {
    let cancelled = false;
    apiFetch(`/api/budgets?year=${year}&month=${month + 1}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`GET /api/budgets → ${res.status}`))))
      .then((data: { budgets: Budget[] }) => {
        if (!cancelled) setBudgets(data.budgets.map(budgetToUI));
      })
      .catch((err) => console.error(err));
    return () => {
      cancelled = true;
    };
  }, [apiFetch, year, month]);

  const setBudget = useCallback<StoreValue["setBudget"]>(
    async (categoryId, limit) => {
      const existing = budgets.find((b) => b.categoryId === categoryId);
      if (existing) {
        const res = await apiFetch(`/api/budgets/${existing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ limit }),
        });
        if (!res.ok) throw new Error("update budget failed");
        const updated: Budget = await res.json();
        setBudgets((list) => list.map((b) => (b.id === existing.id ? budgetToUI(updated) : b)));
      } else {
        const catName = byId[categoryId]?.name ?? "Presupuesto";
        const res = await apiFetch("/api/budgets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: catName,
            limit,
            currency,
            month: toISO(startOfMonth(anchor)),
            categoryId,
          }),
        });
        if (!res.ok) throw new Error("create budget failed");
        const created: Budget = await res.json();
        setBudgets((list) => [...list, budgetToUI(created)]);
      }
    },
    [apiFetch, budgets, byId, currency, anchor]
  );

  const visibleTx = useMemo(() => {
    if (sim === "empty" || sim === "error" || sim === "loading") return [];
    return yearsIn(range)
      .flatMap((y) => txByYear[y] ?? [])
      .filter((t) => t.date >= range.start && t.date <= range.end);
  }, [txByYear, range, sim]);

  const prevVisibleTx = useMemo(() => {
    return yearsIn(prevRange)
      .flatMap((y) => txByYear[y] ?? [])
      .filter((t) => t.date >= prevRange.start && t.date <= prevRange.end);
  }, [txByYear, prevRange]);

  const prevTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    prevVisibleTx.forEach((x) => {
      if (x.transfer) return;
      if (x.type === "income") income += x.amount;
      else expense += x.amount;
    });
    return { income, expense, balance: income - expense };
  }, [prevVisibleTx]);

  const breakdown = useMemo<BreakdownItem[]>(() => {
    const totals: Record<string, number> = {};
    let grand = 0;
    visibleTx.forEach((x) => {
      if (x.transfer || !x.cat || !byId[x.cat] || byId[x.cat].type !== focus) return;
      totals[x.cat] = (totals[x.cat] || 0) + x.amount;
      grand += x.amount;
    });
    return Object.entries(totals)
      .map(([cat, total]) => ({
        cat,
        total,
        name: byId[cat].name,
        color: byId[cat].color,
        icon: byId[cat].icon,
        pct: grand ? total / grand : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [visibleTx, byId, focus]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    visibleTx.forEach((x) => {
      if (x.transfer) return;
      if (x.type === "income") income += x.amount;
      else expense += x.amount;
    });
    return { income, expense, balance: income - expense };
  }, [visibleTx]);

  // ---- saldo acumulado ----
  const allTx = useMemo(() => Object.values(txByYear).flat(), [txByYear]);

  const loadHistory = useCallback(async () => {
    setHistory("loading");
    const since = touchSeq.current;
    try {
      const res = await apiFetch(`/api/transactions/history?before=${initialYear}-01-01`);
      if (!res.ok) throw await httpError(res);
      const data = await res.json();
      const list: Transaction[] = data.transactions ?? [];
      const byYear: Record<number, UITx[]> = {};
      for (const t of list) {
        const ui = txToUI(t, byId);
        (byYear[ui.date.getFullYear()] ||= []).push(ui);
      }
      setTxByYear((prev) => {
        const next = { ...prev };
        for (const [y, items] of Object.entries(byYear)) {
          // la respuesta puede tardar: lo editado mientras tanto (incluso en un
          // año que ensureYear ya trajo) no se pisa con la foto vieja
          next[Number(y)] = mergeYear(Number(y), prev[Number(y)] ?? [], items, touches.current, since);
        }
        return next;
      });
      setLoadedYears((prev) => {
        const next = new Set(prev);
        Object.keys(byYear).forEach((y) => next.add(Number(y)));
        return next;
      });
      setHistory("ready");
    } catch (err) {
      console.error(err);
      setHistory("error");
    }
  }, [apiFetch, initialYear, byId]);

  // una sola llamada
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- dispara el fetch del historial (sistema externo)
    if (prefsReady && !initialLoadError && history === "idle") void loadHistory();
  }, [prefsReady, initialLoadError, history, loadHistory]);

  // saldo inicial: una vez al montar. Si el workspace no tiene base Accounts (400)
  // no hay nada que leer y vale 0; cualquier otro fallo es un error visible (no un
  // 0 silencioso que mostraría un Disponible equivocado como si fuera real).
  const [initialBalanceError, setInitialBalanceError] = useState(false);
  const [openingAttempt, setOpeningAttempt] = useState(0);
  useEffect(() => {
    if (!prefsReady || initialLoadError) return;
    let cancelled = false;
    apiFetch("/api/accounts/opening")
      .then(async (res) => {
        if (res.status === 400) return { initialBalance: 0 };
        if (!res.ok) throw await httpError(res);
        return res.json() as Promise<{ initialBalance?: number }>;
      })
      .then((d) => {
        if (cancelled) return;
        setInitialBalanceRaw(typeof d.initialBalance === "number" ? d.initialBalance : 0);
        setInitialBalanceError(false);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setInitialBalanceError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [apiFetch, prefsReady, initialLoadError, openingAttempt]);

  const retryHistory = useCallback(() => {
    setHistory((h) => (h === "error" ? "idle" : h));
    if (initialBalanceError) {
      setInitialBalanceError(false);
      setOpeningAttempt((n) => n + 1);
    }
  }, [initialBalanceError]);

  const setInitialBalance = useCallback<StoreValue["setInitialBalance"]>(async (n) => {
    const res = await apiFetch("/api/accounts/opening", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ initialBalance: n }),
    });
    if (!res.ok) throw await httpError(res);
    setInitialBalanceRaw(n);
  }, [apiFetch]);

  // Años completos desde initialYear hasta `lastYear` (y el historial anterior).
  const ledgerReady = useCallback(
    (lastYear: number) => {
      if (initialLoadError || history !== "ready" || initialBalance === null) return false;
      for (let y = initialYear; y <= lastYear; y++) if (!isLoaded(y)) return false;
      return true;
    },
    [initialLoadError, history, initialBalance, initialYear, isLoaded]
  );

  // Disponible hoy: independiente del rango que se esté mirando.
  const available = useMemo<AvailableState>(() => {
    if (initialLoadError || history === "error" || initialBalanceError) return { status: "error" };
    const day = parseDate(today);
    if (!ledgerReady(day.getFullYear())) return { status: "loading" };
    return { status: "ready", ...availableFor(allTx, day, initialBalance ?? 0) };
  }, [initialLoadError, history, initialBalanceError, today, ledgerReady, allTx, initialBalance]);

  const hasPendingTx = useMemo(() => allTx.some((t) => t.id.startsWith("tmp-")), [allTx]);

  // "¿Cuánta plata tenés hoy?": recalcula el saldo inicial para que el Disponible de
  // hoy sea `amount` (con lo que ya está registrado). Nunca con datos a medias.
  const setAvailableToday = useCallback<StoreValue["setAvailableToday"]>(
    async (amount) => {
      if (available.status !== "ready") throw new Error("Todavía se está calculando tu saldo.");
      if (hasPendingTx) throw new Error("Esperá a que se guarde el último movimiento.");
      await setInitialBalance(initialForAvailable(allTx, amount, parseDate(today)));
    },
    [available.status, hasPendingTx, allTx, today, setInitialBalance]
  );

  // Saldo del período visible (hoja "Tu saldo").
  const carry = useMemo<CarryState>(() => {
    if (initialLoadError || history === "error" || initialBalanceError) return { status: "error" };
    const now = new Date();
    const last = closingCutoff(range, now).until.getFullYear();
    if (!ledgerReady(last)) return { status: "loading" };
    if (yearsIn(range).some((y) => !isLoaded(y))) return { status: "loading" };
    return { status: "ready", ...carryFor(allTx, range, now, initialBalance ?? 0) };
  }, [initialLoadError, history, initialBalanceError, range, ledgerReady, isLoaded, allTx, initialBalance]);

  const balanceBefore = useCallback(
    (date: Date): number | null => {
      if (!ledgerReady(new Date(date.getTime() - 1).getFullYear())) return null;
      return openingBalance(allTx, date, initialBalance ?? 0);
    },
    [ledgerReady, allTx, initialBalance]
  );

  // ---- mutations ----
  const upsertTx = useCallback((y: number, tx: UITx) => {
    touches.current.set(tx.id, { seq: ++touchSeq.current, year: y });
    setTxByYear((prev) => {
      const list = prev[y] ? [...prev[y]] : [];
      const i = list.findIndex((t) => t.id === tx.id);
      if (i >= 0) list[i] = tx;
      else list.unshift(tx);
      return { ...prev, [y]: list };
    });
  }, []);

  const removeTx = useCallback((id: string) => {
    touches.current.set(id, { seq: ++touchSeq.current, year: null });
    setTxByYear((prev) => {
      const out: Record<number, UITx[]> = {};
      for (const [k, list] of Object.entries(prev)) {
        out[Number(k)] = list.filter((t) => t.id !== id);
      }
      return out;
    });
  }, []);

  const findTx = useCallback(
    (id: string): UITx | undefined => {
      for (const list of Object.values(txByYear)) {
        const found = list.find((t) => t.id === id);
        if (found) return found;
      }
      return undefined;
    },
    [txByYear]
  );

  // mutaciones optimistas: aplican el cambio local al instante y sincronizan
  // con Notion en background; si falla, revierten y muestran toast.
  const addTransaction = useCallback<StoreValue["addTransaction"]>(
    async ({ cat, amount, date, note, pay }) => {
      const category = byId[cat];
      const kind = category?.type === "income" ? "Ingreso" : "Gasto";
      const tempId = "tmp-" + newTempId();
      upsertTx(date.getFullYear(), {
        id: tempId,
        cat,
        amount,
        date,
        note,
        type: category?.type ?? "expense",
        sub: null,
        transfer: false,
        currency,
        pay: pay ?? null,
      });
      void apiFetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: kind,
          amount,
          currency,
          date: toISO(date),
          categoryId: cat,
          notes: note || undefined,
          paymentMethod: pay || undefined,
        }),
      })
        .then(async (res) => {
          if (!res.ok) throw await httpError(res);
          const created: Transaction = await res.json();
          removeTx(tempId);
          const ui = txToUI(created, byId);
          upsertTx(ui.date.getFullYear(), ui);
          showNotice(`${kind === "Ingreso" ? "Ingreso" : "Gasto"} agregado · ${fmt(amount, currency)}`, "success");
        })
        .catch((err) => {
          removeTx(tempId);
          notifyFailure(err, "No se pudo guardar el movimiento");
        });
    },
    [apiFetch, byId, upsertTx, removeTx, currency, notifyFailure, showNotice]
  );

  const updateTransaction = useCallback<StoreValue["updateTransaction"]>(
    async (id, patch) => {
      const prev = findTx(id);
      if (!prev) return;
      const optimistic: UITx = {
        ...prev,
        cat: patch.cat ?? prev.cat,
        amount: patch.amount ?? prev.amount,
        date: patch.date ?? prev.date,
        note: patch.note !== undefined ? patch.note : prev.note,
        type: patch.cat ? byId[patch.cat]?.type ?? prev.type : prev.type,
        pay: patch.pay !== undefined ? patch.pay : prev.pay,
      };
      // remove from all years then re-insert (date may have changed years)
      removeTx(id);
      upsertTx(optimistic.date.getFullYear(), optimistic);

      const body: Record<string, unknown> = {};
      if (patch.amount != null) body.amount = patch.amount;
      if (patch.note !== undefined) body.notes = patch.note;
      if (patch.date) body.date = toISO(patch.date);
      if (patch.pay !== undefined) body.paymentMethod = patch.pay;
      if (patch.cat) {
        body.categoryId = patch.cat;
        body.type = byId[patch.cat]?.type === "income" ? "Ingreso" : "Gasto";
      }
      void apiFetch(`/api/transactions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
        .then(async (res) => {
          if (!res.ok) throw await httpError(res);
          const updated: Transaction = await res.json();
          removeTx(id);
          const ui = txToUI(updated, byId);
          upsertTx(ui.date.getFullYear(), ui);
        })
        .catch((err) => {
          removeTx(id);
          upsertTx(prev.date.getFullYear(), prev);
          notifyFailure(err, "No se pudieron guardar los cambios");
        });
    },
    [apiFetch, byId, findTx, removeTx, upsertTx, notifyFailure]
  );

  const deleteTransaction = useCallback<StoreValue["deleteTransaction"]>(
    async (id) => {
      const prev = findTx(id);
      removeTx(id);
      void apiFetch(`/api/transactions/${id}`, { method: "DELETE" })
        .then(async (res) => {
          if (!res.ok) throw await httpError(res);
        })
        .catch((err) => {
          if (prev) upsertTx(prev.date.getFullYear(), prev);
          notifyFailure(err, "No se pudo eliminar el movimiento");
        });
    },
    [apiFetch, findTx, removeTx, upsertTx, notifyFailure]
  );

  const addCategory = useCallback<StoreValue["addCategory"]>(
    async ({ name, type, icon, color }) => {
      const res = await apiFetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          kind: type === "income" ? "Ingreso" : "Gasto",
          icon,
          color,
        }),
      });
      if (!res.ok) throw new Error("create category failed");
      const created: Category = await res.json();
      const ui = catToUI(created);
      setCategories((list) => [...list, ui]);
      return ui.id;
    },
    [apiFetch]
  );

  const updateCategory = useCallback<StoreValue["updateCategory"]>(
    async (id, patch) => {
      const body: Record<string, unknown> = {};
      if (patch.name != null) body.name = patch.name;
      if (patch.icon != null) body.icon = patch.icon;
      if (patch.color != null) body.color = patch.color;
      if (patch.type) body.kind = patch.type === "income" ? "Ingreso" : "Gasto";
      const res = await apiFetch(`/api/categories/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("update category failed");
      const updated: Category = await res.json();
      const ui = catToUI(updated);
      setCategories((list) => list.map((c) => (c.id === id ? ui : c)));
    },
    [apiFetch]
  );

  const deleteCategory = useCallback<StoreValue["deleteCategory"]>(
    async (id) => {
      const res = await apiFetch(`/api/categories/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("delete category failed");
      setCategories((list) => list.filter((c) => c.id !== id));
    },
    [apiFetch]
  );

  // ---- subscriptions (recurrentes) mutations ----
  const addSubscription = useCallback<StoreValue["addSubscription"]>(
    async (input) => {
      const res = await apiFetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: input.name,
          type: input.type === "income" ? "Ingreso" : "Gasto",
          amount: input.amount,
          currency: input.currency,
          frequency: input.frequency,
          customIntervalDays: input.customIntervalDays,
          dueDay: input.dueDay,
          startDate: input.startDate,
          nextChargeDate: input.nextChargeDate,
          categoryId: input.cat ?? undefined,
          notes: input.notes || undefined,
        }),
      });
      if (!res.ok) throw await httpError(res);
      const created: Subscription = await res.json();
      setSubscriptions((list) => [...list, subToUI(created)]);
    },
    [apiFetch]
  );

  const updateSubscriptionFn = useCallback<StoreValue["updateSubscription"]>(
    async (id, patch) => {
      const body: Record<string, unknown> = {};
      if (patch.name != null) body.name = patch.name;
      if (patch.type) body.type = patch.type === "income" ? "Ingreso" : "Gasto";
      if (patch.amount != null) body.amount = patch.amount;
      if (patch.currency) body.currency = patch.currency;
      if (patch.frequency) body.frequency = patch.frequency;
      if (patch.customIntervalDays != null) body.customIntervalDays = patch.customIntervalDays;
      if (patch.dueDay != null) body.dueDay = patch.dueDay;
      if (patch.startDate) body.startDate = patch.startDate;
      if (patch.nextChargeDate) body.nextChargeDate = patch.nextChargeDate;
      if (patch.status) body.status = patch.status;
      if (patch.cat !== undefined) body.categoryId = patch.cat ?? undefined;
      if (patch.notes !== undefined) body.notes = patch.notes;
      const res = await apiFetch(`/api/subscriptions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw await httpError(res);
      const updated: Subscription = await res.json();
      setSubscriptions((list) => list.map((s) => (s.id === id ? subToUI(updated) : s)));
    },
    [apiFetch]
  );

  const deleteSubscriptionFn = useCallback<StoreValue["deleteSubscription"]>(
    async (id) => {
      const res = await apiFetch(`/api/subscriptions/${id}`, { method: "DELETE" });
      if (!res.ok) throw await httpError(res);
      setSubscriptions((list) => list.filter((s) => s.id !== id));
    },
    [apiFetch]
  );

  const subPayments = useCallback<StoreValue["subPayments"]>(
    (subId) =>
      Object.values(txByYear)
        .flat()
        .filter((t) => t.sub === subId && !t.id.startsWith("tmp-"))
        .sort((a, b) => b.date.getTime() - a.date.getTime()),
    [txByYear]
  );

  // registra el pago de un fijo con la fecha que eligió el usuario (default
  // hoy): aplica el cambio local al instante (transacción + avance de
  // NextChargeDate) y sincroniza con Notion en background; si falla o el fijo
  // ya se había registrado (409, ver app/api/subscriptions/[id]/pay), revierte
  // y avisa con el motivo del servidor.
  const confirmSubscription = useCallback<StoreValue["confirmSubscription"]>(
    async (sub, input) => {
      const prev = subscriptions.find((s) => s.id === sub.id) ?? sub;
      const dateISO = toISO(input.date);
      const covered = (prev.nextChargeDate ?? dateISO).slice(0, 10);
      const optimisticSub: UISub = {
        ...prev,
        lastChargedDate: dateISO,
        nextChargeDate: addInterval(covered, prev.frequency, prev.customIntervalDays, prev.dueDay),
      };
      const tempId = "tmp-" + newTempId();
      upsertTx(input.date.getFullYear(), {
        id: tempId,
        cat: input.cat,
        amount: input.amount,
        date: input.date,
        note: input.note,
        type: prev.type,
        sub: prev.id,
        transfer: false,
        currency: prev.currency,
        pay: input.pay ?? null,
      });
      setSubscriptions((list) => list.map((s) => (s.id === prev.id ? optimisticSub : s)));

      try {
        const res = await apiFetch(`/api/subscriptions/${prev.id}/pay`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: dateISO,
            expectedNext: prev.nextChargeDate?.slice(0, 10) ?? null,
            amount: input.amount,
            categoryId: input.cat ?? undefined,
            notes: input.note || undefined,
            paymentMethod: input.pay || undefined,
          }),
        });
        const body = await res.json().catch(() => null);
        if (res.status === 409) {
          removeTx(tempId);
          const restored: UISub | null = body?.subscription ? subToUI(body.subscription) : prev;
          setSubscriptions((list) => list.map((s) => (s.id === prev.id ? restored : s)));
          showNotice(typeof body?.error === "string" ? body.error : "Este fijo ya estaba registrado");
          return;
        }
        if (!res.ok || !body) throw httpErrorFrom(res, body);
        const { subscription, transaction }: { subscription: Subscription; transaction: Transaction } = body;
        removeTx(tempId);
        setSubscriptions((list) => list.map((s) => (s.id === prev.id ? subToUI(subscription) : s)));
        const ui = txToUI(transaction, byId);
        upsertTx(ui.date.getFullYear(), ui);
        showNotice(`Pago registrado · ${prev.name}`, "success");
      } catch (err) {
        removeTx(tempId);
        setSubscriptions((list) => list.map((s) => (s.id === prev.id ? prev : s)));
        notifyFailure(err, "No se pudo registrar el pago");
      }
    },
    [apiFetch, subscriptions, byId, upsertTx, removeTx, showNotice, notifyFailure]
  );

  // ---- hábitos ----
  const fetchHabitData = useCallback(async () => {
    const [hRes, lRes] = await Promise.all([apiFetch("/api/habits"), apiFetch("/api/habits/logs")]);
    const notReady = async (r: Response) =>
      r.status === 409 && (await r.clone().json().catch(() => null))?.code === "habits_not_ready";
    if ((await notReady(hRes)) || (await notReady(lRes))) return "not_ready" as const;
    if (!hRes.ok) throw await httpError(hRes);
    if (!lRes.ok) throw await httpError(lRes);
    const h: { habits: HabitDef[] } = await hRes.json();
    const l: { logs: HabitLog[] } = await lRes.json();
    return { habits: h.habits, logs: l.logs };
  }, [apiFetch]);

  // espejo síncrono de habitLogs para los toggles optimistas (se declara antes
  // que loadHabits, que también lo actualiza)
  const habitLogsRef = useRef<HabitLog[]>([]);
  const loadHabits = useCallback<StoreValue["loadHabits"]>(async () => {
    setHabitsState("loading");
    try {
      let data = await fetchHabitData();
      if (data === "not_ready") {
        // conexión vieja sin las bases de Hábitos: se crean una vez y se reintenta
        const res = await apiFetch("/api/habits/prepare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        const body = await res.json().catch(() => null);
        if (!res.ok) throw httpErrorFrom(res, body);
        if (typeof body?.backup === "string") saveConnBackup(body.backup);
        data = await fetchHabitData();
        if (data === "not_ready") throw new Error("Hábitos no preparados");
      }
      setHabits(data.habits);
      habitLogsRef.current = data.logs;
      setHabitLogs(data.logs);
      setHabitsState("ready");
    } catch (err) {
      setHabitsState("error");
      notifyFailure(err, "No se pudieron cargar los hábitos");
    }
  }, [apiFetch, fetchHabitData, notifyFailure]);

  useEffect(() => {
    if (screen !== "habitos" || habitsState !== "idle") return;
    // se difiere un microtask: loadHabits marca "loading" y no debe setear estado en el cuerpo del efecto
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadHabits();
    });
    return () => {
      cancelled = true;
    };
  }, [screen, habitsState, loadHabits]);

  const addHabit = useCallback<StoreValue["addHabit"]>(
    async (input) => {
      const res = await apiFetch("/api/habits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw await httpError(res);
      const created: HabitDef = await res.json();
      setHabits((list) => [...list, created]);
      return created;
    },
    [apiFetch]
  );

  const updateHabit = useCallback<StoreValue["updateHabit"]>(
    async (id, patch) => {
      const res = await apiFetch(`/api/habits/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw await httpError(res);
      const updated: HabitDef = await res.json();
      setHabits((list) => list.map((h) => (h.id === id ? updated : h)));
    },
    [apiFetch]
  );

  const archiveHabit = useCallback<StoreValue["archiveHabit"]>(
    (id) => updateHabit(id, { status: "Archivado" }),
    [updateHabit]
  );

  // Los tildes del mismo hábito+mes escriben la misma página de Notion: se
  // encadenan (nunca dos en vuelo) y solo el último aplica la respuesta del servidor.
  useEffect(() => {
    habitLogsRef.current = habitLogs;
  }, [habitLogs]);
  const toggleQueue = useRef(new Map<string, Promise<void>>());
  const togglePending = useRef(new Map<string, number>());
  // por hábito+mes: estado de cada día confirmado por el servidor (para revertir bien)
  const toggleConfirmed = useRef(new Map<string, Map<number, boolean>>());

  const toggleHabit = useCallback<StoreValue["toggleHabit"]>(
    (id, date) => {
      const habit = habits.find((h) => h.id === id);
      if (!habit) return;
      const month = monthKey(date);
      const day = Number(date.slice(8, 10));
      const key = `${id}:${month}`;
      const wasDone = !!habitLogsRef.current.find((l) => l.habitId === id && l.month === month)?.days.includes(day);
      const done = !wasDone;
      let confirmed = toggleConfirmed.current.get(key);
      if (!confirmed) toggleConfirmed.current.set(key, (confirmed = new Map()));
      if (!confirmed.has(day)) confirmed.set(day, wasDone);
      const apply = (d: boolean) => {
        const next = setLocalDay(habitLogsRef.current, id, month, day, d, "tmp-" + newTempId());
        habitLogsRef.current = next;
        setHabitLogs(next);
      };
      apply(done);
      togglePending.current.set(key, (togglePending.current.get(key) ?? 0) + 1);

      const run = async () => {
        let failure: unknown = null;
        let server: HabitLog | null = null;
        try {
          const res = await apiFetch(`/api/habits/${id}/toggle`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ date, done, name: habit.name }),
          });
          if (!res.ok) throw await httpError(res);
          server = await res.json();
        } catch (err) {
          failure = err;
        }
        const left = (togglePending.current.get(key) ?? 1) - 1;
        if (left > 0) togglePending.current.set(key, left);
        else togglePending.current.delete(key);
        if (!failure && server) toggleConfirmed.current.get(key)?.set(day, server.days.includes(day));
        if (failure) {
          // solo el último fallo revierte (todos los días tocados, a lo confirmado);
          // los anteriores los pisa el siguiente tilde
          if (left === 0) {
            const next = revertToConfirmed(habitLogsRef.current, id, month, toggleConfirmed.current.get(key) ?? new Map(), "tmp-" + newTempId());
            habitLogsRef.current = next;
            setHabitLogs(next);
          }
          notifyFailure(failure, "No se pudo guardar el tilde");
        } else if (server) {
          const next = applyServerLog(habitLogsRef.current, id, month, server, left === 0);
          habitLogsRef.current = next;
          setHabitLogs(next);
        }
        if (left === 0) toggleConfirmed.current.delete(key);
      };
      const prev = toggleQueue.current.get(key) ?? Promise.resolve();
      const chained = prev.then(run);
      toggleQueue.current.set(key, chained);
      void chained.catch(() => {}).finally(() => {
        if (toggleQueue.current.get(key) === chained) toggleQueue.current.delete(key);
      });
    },
    [apiFetch, habits, notifyFailure]
  );

  const value: StoreValue = {
    categories,
    byId,
    transactions,
    visibleTx,
    breakdown,
    totals,
    period: periodRaw,
    setPeriod,
    range,
    prevRange,
    rangeLabel: rangeLabelStr,
    navRange,
    setRange: setRangeFn,
    prevTotals,
    month,
    year,
    navMonth,
    theme,
    setTheme,
    dashStyle,
    setDashStyle,
    currency,
    setCurrency,
    focus,
    setFocus,
    txFilter,
    setTxFilter,
    sim,
    setSim,
    loading,
    loadError,
    notice,
    dismissNotice,
    screen,
    setScreen,
    entry,
    openEntry,
    openEdit,
    openConfirmSub,
    closeEntry,
    mode,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addCategory,
    updateCategory,
    deleteCategory,
    subscriptions,
    addSubscription,
    updateSubscription: updateSubscriptionFn,
    deleteSubscription: deleteSubscriptionFn,
    subPayments,
    confirmSubscription,
    budgets,
    setBudget,
    habits,
    habitLogs,
    habitsState,
    loadHabits,
    addHabit,
    updateHabit,
    archiveHabit,
    toggleHabit,
    initialYear,
    available,
    setAvailableToday,
    today,
    hasPendingTx,
    carry,
    retryHistory,
    initialBalance,
    initialBalanceError,
    setInitialBalance,
    allTx,
    balanceBefore,
    rangePending,
  };

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}

export { toISO, parseDate, failureText };
export type { Period, DateRange };
