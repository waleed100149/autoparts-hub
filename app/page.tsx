"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Icon,
  inputCls,
  textareaCls,
  labelCls,
  panelCls,
  btnPrimary,
  btnGhost,
  fmt,
  formatDate,
  StatusBadge,
  CategoryBadge,
  PaymentBadge,
  EmptyState,
  SectionHeader,
  Logo,
  gridBg,
  FONT_CSS,
} from "./components/ui";
import { MerchantSignup } from "./components/MerchantSignup";
import { MerchantProfile, MerchantSales, MerchantStatusScreen, StoreAvatar } from "./components/MerchantPanels";
import { AdminMerchants } from "./components/AdminMerchants";
import { AdminSupport, SupportInbox, SupportWidget } from "./components/Support";
import { previewCommission, type AdminMerchant, type Merchant } from "./components/merchant-types";

/* =========================================================
   Types
   ========================================================= */
interface Part {
  id: number;
  part_name: string;
  make: string;
  model: string;
  year: number;
  vin: string;
  price: number;
  category: "parts" | "salvage";
  image_url?: string;
  merchant_id?: number | null;
  store_name?: string | null;
  store_logo?: string | null;
}

interface CartItem extends Part {
  quantity: number;
}

interface User {
  id: number;
  name: string;
  email: string;
  role: "client" | "admin" | "merchant";
}

interface OrderItem {
  id?: number;
  part_name?: string;
  image_url?: string | null;
  quantity?: number;
  price?: number;
  store_name?: string | null;
  merchant_id?: number | null;
  commission_amount?: number | string | null;
  item_status?: string;
}

interface Order {
  id: number;
  user_name: string;
  user_email: string;
  total_price: number;
  items_summary: string;
  payment_method?: string;
  status: string;
  created_at: string;
  // حقول اختيارية لصورة الطلب — تُقرأ إن أرجعها الـ API
  image_url?: string | null;
  items?: OrderItem[] | string | null;
}

interface CustomRequest {
  id: number;
  user_id: number;
  user_name: string;
  user_email: string;
  part_name: string;
  make: string;
  model: string;
  year?: number;
  vin?: string;
  notes?: string;
  category?: "parts" | "salvage";
  status: string;
  admin_reply?: string;
  merchant_id?: number | null;
  store_name?: string | null;
  store_city?: string | null;
  created_at: string;
}

interface StoreOption {
  id: number;
  store_name: string;
  city?: string | null;
}

type Tab =
  | "store"
  | "cart"
  | "my_orders"
  | "custom_request"
  | "inventory"
  | "staff"
  | "orders"
  | "custom_admin"
  | "merchants"
  | "merchant_sales"
  | "merchant_profile"
  | "support";
type AuthMode = "client_login" | "client_register" | "admin_login" | "merchant_login" | "merchant_register";
type ToastType = "success" | "error" | "info";
interface Toast {
  id: number;
  msg: string;
  type: ToastType;
}

/* =========================================================
   Page
   ========================================================= */
export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [adminMerchants, setAdminMerchants] = useState<AdminMerchant[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("client_login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<"parts" | "salvage" | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("store");
  const [parts, setParts] = useState<Part[]>([]);
  const [catalog, setCatalog] = useState<Part[]>([]); // كل القطع — يُستخدم لاستخراج صور الطلبات
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customRequests, setCustomRequests] = useState<CustomRequest[]>([]);
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [searchTerm, setSearchTerm] = useState("");

  // لوحة الطلبات
  const [orderFilter, setOrderFilter] = useState<string>("الكل");
  const [orderSearch, setOrderSearch] = useState("");
  const [inventorySearch, setInventorySearch] = useState("");
  const [lightbox, setLightbox] = useState<{ images: string[]; index: number; title: string } | null>(null);

  // تنبيهات
  const [toasts, setToasts] = useState<Toast[]>([]);

  // حالات نافذة الدفع المتعددة
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"card" | "reservation" | "bank_transfer">("card");

  // نموذج بطاقة للعرض فقط (محاكاة) — بيانات البطاقة لا تُرسل للسيرفر أبداً
  const [cardForm, setCardForm] = useState({
    cardNumber: "",
    cardHolder: "",
    expiry: "",
    cvc: "",
  });

  const [partForm, setPartForm] = useState({
    id: 0,
    part_name: "",
    make: "",
    model: "",
    year: "",
    vin: "",
    price: "",
    category: "parts" as "parts" | "salvage",
    image_url: "",
  });
  const [isEditing, setIsEditing] = useState(false);

  const [employeeForm, setEmployeeForm] = useState({ name: "", email: "", password: "" });
  const [employeeMsg, setEmployeeMsg] = useState("");

  const [customForm, setCustomForm] = useState({
    part_name: "",
    make: "",
    model: "",
    year: "",
    vin: "",
    category: "parts" as "parts" | "salvage",
    notes: "",
    merchant_id: "",
  });

  const [replyInputs, setReplyInputs] = useState<{ [key: number]: string }>({});

  const notify = useCallback((msg: string, type: ToastType = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);

  // عدد تذاكر الدعم اللي تنتظر رد الإدارة (للشارة في القائمة)
  const [openTickets, setOpenTickets] = useState(0);
  const fetchSupportCount = useCallback(
    () =>
      fetch("/api/support")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (Array.isArray(data)) setOpenTickets(data.filter((t: { status: string }) => t.status === "open").length);
        })
        .catch((err) => console.error("خطأ جلب تذاكر الدعم:", err)),
    []
  );

  // المستخدم الحالي يُقرأ من جلسة السيرفر (cookie) — مو من localStorage اللي يقدر أي أحد يعدّله
  useEffect(() => {
    fetch("/api/auth")
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data) => {
        setUser(data.user ?? null);
        setMerchant(data.merchant ?? null);
        if (data.user?.role === "merchant") setActiveTab("inventory");
      })
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (user?.role === "merchant") {
      if (merchant?.status === "approved") {
        fetchMyParts();
        fetchCustomRequestsAdmin();
      }
      return;
    }
    if (user) {
      if (selectedCategory) {
        fetchParts(selectedCategory);
      } else {
        fetchAllParts();
      }

      if (user.role === "admin") {
        fetchOrdersAdmin();
        fetchCustomRequestsAdmin();
        fetchMerchantsAdmin();
        fetchSupportCount();
      } else {
        fetchMyOrders();
        fetchCustomRequestsClient();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, selectedCategory, merchant?.status]);

  useEffect(() => {
    if (user && user.role !== "merchant") fetchCatalog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // إغلاق النوافذ بزر Esc والتنقل بين الصور بالأسهم
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightbox(null);
        if (!paymentLoading) setShowPaymentModal(false);
      }
      if (lightbox && lightbox.images.length > 1) {
        if (e.key === "ArrowLeft") setLightbox((l) => (l ? { ...l, index: (l.index + 1) % l.images.length } : l));
        if (e.key === "ArrowRight")
          setLightbox((l) => (l ? { ...l, index: (l.index - 1 + l.images.length) % l.images.length } : l));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox, paymentLoading]);

  const fetchCatalog = async () => {
    try {
      const res = await fetch("/api/parts");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) setCatalog(data);
      }
    } catch (err) {
      console.error("خطأ جلب الكتالوج:", err);
    }
  };

  const fetchAllParts = async () => {
    try {
      const res = await fetch("/api/parts");
      if (res.ok) {
        const data = await res.json();
        setParts(data);
        if (Array.isArray(data)) setCatalog(data);
      }
    } catch (err) {
      console.error("خطأ جلب القطع:", err);
    }
  };

  // قطع التاجر نفسه فقط
  const fetchMyParts = async () => {
    try {
      const res = await fetch("/api/parts?mine=1");
      if (res.ok) setParts(await res.json());
    } catch (err) {
      console.error("خطأ جلب قطع التاجر:", err);
    }
  };

  const fetchMerchantsAdmin = async () => {
    try {
      const res = await fetch("/api/merchants");
      if (res.ok) setAdminMerchants(await res.json());
    } catch (err) {
      console.error("خطأ جلب التجار:", err);
    }
  };

  const refreshMerchant = async () => {
    try {
      const res = await fetch("/api/merchants/me");
      if (res.ok) {
        const data = await res.json();
        setMerchant(data.merchant);
        if (data.merchant?.status === "approved") notify("حسابك معتمد! تقدر تضيف قطعك الحين");
        else notify("حالة الحساب ما تغيّرت", "info");
      }
    } catch {
      notify("حدث خطأ في الاتصال بالخادم", "error");
    }
  };

  const reloadParts = () => {
    if (user?.role === "merchant") fetchMyParts();
    else if (selectedCategory) fetchParts(selectedCategory);
    else fetchAllParts();
  };

  // رفع صورة القطعة بدل لصق الرابط
  const handleUploadPartImage = async (file: File) => {
    if (file.size > 1.5 * 1024 * 1024) return notify("حجم الصورة أكبر من 1.5 ميجا", "error");
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر رفع الصورة");
      setPartForm((f) => ({ ...f, image_url: data.url }));
    } catch (err) {
      notify(err instanceof Error ? err.message : "تعذر رفع الصورة", "error");
    } finally {
      setUploadingImage(false);
    }
  };

  const fetchParts = async (category: "parts" | "salvage") => {
    try {
      const res = await fetch(`/api/parts?category=${category}`);
      if (res.ok) {
        const data = await res.json();
        setParts(data);
      }
    } catch (err) {
      console.error("خطأ جلب القطع حسب القسم:", err);
    }
  };

  const fetchOrdersAdmin = async () => {
    try {
      const res = await fetch("/api/orders");
      if (res.ok) {
        const data = await res.json();
        setOrders(data);
      }
    } catch (err) {
      console.error("خطأ جلب الطلبات:", err);
    }
  };

  // السيرفر يرجّع طلبات المستخدم المسجّل فقط
  const fetchMyOrders = async () => {
    try {
      const res = await fetch("/api/orders");
      if (res.ok) {
        const data = await res.json();
        setOrders(data);
      }
    } catch (err) {
      console.error("خطأ جلب طلبات العميل:", err);
    }
  };

  const fetchCustomRequestsAdmin = async () => {
    try {
      const res = await fetch("/api/custom-requests");
      if (res.ok) {
        const data = await res.json();
        setCustomRequests(data);
      }
    } catch (err) {
      console.error("خطأ جلب الطلبات الخاصة للإدارة:", err);
    }
  };

  const fetchStores = async () => {
    try {
      const res = await fetch("/api/merchants/stores");
      if (res.ok) setStores(await res.json());
    } catch (err) {
      console.error("خطأ جلب المحلات:", err);
    }
  };

  const fetchCustomRequestsClient = async () => {
    fetchStores();
    try {
      const res = await fetch("/api/custom-requests");
      if (res.ok) {
        const data = await res.json();
        setCustomRequests(data);
      }
    } catch (err) {
      console.error("خطأ جلب الطلبات الخاصة للعميل:", err);
    }
  };

  /**
   * صور الطلب — تُجمع بالترتيب:
   * 1) order.image_url إن وُجد
   * 2) صور العناصر داخل order.items (مصفوفة أو JSON نصي)
   * 3) احتياطياً: مطابقة أسماء القطع في items_summary مع الكتالوج
   */
  const getOrderImages = (ord: Order): string[] => {
    const imgs: string[] = [];
    const push = (u?: string | null) => {
      if (u && typeof u === "string" && u.trim() && !imgs.includes(u)) imgs.push(u);
    };
    push(ord.image_url);

    let items: unknown = ord.items;
    if (typeof items === "string") {
      try {
        items = JSON.parse(items);
      } catch {
        items = null;
      }
    }
    if (Array.isArray(items)) {
      (items as OrderItem[]).forEach((it) => push(it?.image_url));
    }

    if (imgs.length === 0 && ord.items_summary) {
      catalog.forEach((p) => {
        if (p.image_url && p.part_name && ord.items_summary.includes(p.part_name)) push(p.image_url);
      });
    }
    return imgs;
  };

  const handleUpdateOrderStatus = async (orderId: number, newStatus: string) => {
    try {
      const res = await fetch("/api/orders", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: orderId, status: newStatus }),
      });

      if (res.ok) {
        fetchOrdersAdmin();
        notify(`تم تحديث الطلب #${orderId} إلى (${newStatus})`);
      } else {
        const data = await res.json();
        notify(data.error || "فشل تغيير حالة الطلب", "error");
      }
    } catch (err) {
      console.error("خطأ تحديث حالة الطلب:", err);
      notify("حدث خطأ في الاتصال بالخادم", "error");
    }
  };

  const handleSendCustomRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    try {
      const res = await fetch("/api/custom-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          part_name: customForm.part_name,
          make: customForm.make,
          model: customForm.model,
          year: customForm.year,
          vin: customForm.vin,
          category: customForm.category,
          notes: customForm.notes,
          merchant_id: customForm.merchant_id || null,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        notify(data.message || "تم إرسال الطلب بنجاح!");
        setCustomForm({ part_name: "", make: "", model: "", year: "", vin: "", category: "parts", notes: "", merchant_id: customForm.merchant_id });
        fetchCustomRequestsClient();
      } else {
        notify(data.error || "حدث خطأ أثناء إرسال الطلب", "error");
      }
    } catch (err) {
      console.error(err);
      notify("حدث خطأ في الاتصال بالخادم", "error");
    }
  };

  const handleReplyCustomRequest = async (requestId: number, newStatus: string) => {
    const adminReply = replyInputs[requestId] ?? customRequests.find((r) => r.id === requestId)?.admin_reply ?? "";
    if (!adminReply && !confirm("هل تريد إرسال الحالة بدون كتابة ملاحظة؟")) {
      return;
    }

    try {
      const res = await fetch("/api/custom-requests", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id: requestId,
          status: newStatus,
          admin_reply: adminReply,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        notify("تم حفظ الرد وتحديث حالة الطلب بنجاح!");
        fetchCustomRequestsAdmin();
      } else {
        notify(data.error || "حدث خطأ أثناء الرد", "error");
      }
    } catch (err) {
      console.error(err);
      notify("حدث خطأ في الاتصال بالخادم", "error");
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    try {
      const action = authMode === "client_register" ? "register" : "login";
      const role = authMode === "admin_login" ? "admin" : authMode === "merchant_login" ? "merchant" : "client";

      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, role, ...authForm }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "حدث خطأ أثناء الدخول");

      setUser(data.user);
      setMerchant(data.merchant ?? null);
      setActiveTab(data.user.role === "merchant" ? "inventory" : "store");
    } catch (err: any) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmployeeMsg("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add_employee", ...employeeForm }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "حدث خطأ أثناء إضافة الموظف");

      setEmployeeMsg("تمت إضافة الموظف/الإداري بنجاح!");
      notify("تمت إضافة الموظف بنجاح");
      setEmployeeForm({ name: "", email: "", password: "" });
    } catch (err: any) {
      setEmployeeMsg(`خطأ: ${err.message}`);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    }).catch(() => {});
    setUser(null);
    setMerchant(null);
    setAuthMode((m) => (m === "merchant_register" ? "merchant_login" : m));
    setAdminMerchants([]);
    setParts([]);
    setCart([]);
    setOrders([]);
    setCustomRequests([]);
    setSelectedCategory(null);
    setActiveTab("store");
  };

  const addToCart = (part: Part) => {
    setCart((prevCart) => {
      const existing = prevCart.find((item) => item.id === part.id);
      if (existing) {
        return prevCart.map((item) => (item.id === part.id ? { ...item, quantity: item.quantity + 1 } : item));
      }
      return [...prevCart, { ...part, quantity: 1 }];
    });
    notify(`تمت إضافة "${part.part_name}" إلى السلة`);
  };

  const updateCartQuantity = (id: number, delta: number) => {
    setCart(
      (prevCart) =>
        prevCart
          .map((item) => {
            if (item.id === id) {
              const newQty = item.quantity + delta;
              return newQty > 0 ? { ...item, quantity: newQty } : null;
            }
            return item;
          })
          .filter(Boolean) as CartItem[]
    );
  };

  const removeFromCart = (id: number) => {
    setCart((prevCart) => prevCart.filter((item) => item.id !== id));
  };

  const calculateSubtotal = () => {
    return cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  };

  const calculateFinalTotal = () => {
    const base = calculateSubtotal();
    return paymentMethod === "reservation" ? base + 150 : base;
  };

  const handleOpenCheckoutModal = () => {
    if (cart.length === 0 || !user) return;
    setCardForm((prev) => ({ ...prev, cardHolder: user.name }));
    setShowPaymentModal(true);
  };

  // إرسال الطلب وحفظ طريقة الدفع المحددة
  const handleProcessPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentLoading(true);

    const paymentText =
      paymentMethod === "bank_transfer" ? "تحويل بنكي" : paymentMethod === "reservation" ? "نظام حجز (+150)" : "دفع إلكتروني";

    // تأخير بسيط لمحاكاة بوابة الدفع
    setTimeout(async () => {
      try {
        // نرسل رقم القطعة والكمية فقط — السيرفر يحسب السعر من قاعدة البيانات
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: cart.map((c) => ({ id: c.id, quantity: c.quantity })),
            payment_method: paymentMethod,
          }),
        });

        setPaymentLoading(false);
        setShowPaymentModal(false);

        if (res.ok) {
          notify(`تم تأكيد طلبك بنجاح — طريقة الدفع: ${paymentText}`);
          setCart([]);
          fetchMyOrders();
          setActiveTab("my_orders");
        } else {
          const data = await res.json();
          notify(data.error || "فشل إرسال الطلب", "error");
        }
      } catch (err) {
        setPaymentLoading(false);
        setShowPaymentModal(false);
        console.error(err);
        notify("حدث خطأ أثناء الاتصال بالخادم", "error");
      }
    }, 1800);
  };

  const resetPartForm = () =>
    setPartForm({ id: 0, part_name: "", make: "", model: "", year: "", vin: "", price: "", category: "parts", image_url: "" });

  const handleSavePart = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const endpoint = isEditing ? `/api/parts/${partForm.id}` : "/api/parts";
      const method = isEditing ? "PUT" : "POST";

      const cleanedData = {
        part_name: partForm.part_name || null,
        make: partForm.make || null,
        model: partForm.model || null,
        year: partForm.year ? Number(partForm.year) : null,
        vin: partForm.vin || null,
        price: partForm.price ? Number(partForm.price) : null,
        category: partForm.category,
        image_url: partForm.image_url || null,
      };

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cleanedData),
      });

      const data = await res.json();

      if (res.ok) {
        notify(isEditing ? "تم تعديل القطعة بنجاح" : "تمت إضافة القطعة للمخزن");
        resetPartForm();
        setIsEditing(false);
        reloadParts();
      } else {
        notify(data.error || "حدث خطأ عند حفظ البيانات", "error");
      }
    } catch (err: any) {
      console.error(err);
      notify("حدث خطأ في الاتصال بالخادم", "error");
    }
  };

  const handleDeletePart = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذه القطعة من المخزن؟")) return;
    try {
      const res = await fetch(`/api/parts/${id}`, { method: "DELETE" });
      if (res.ok) {
        notify("تم حذف القطعة", "info");
        reloadParts();
      } else {
        const data = await res.json().catch(() => ({ error: "تعذر الحذف" }));
        notify(data.error || "فشل عملية الحذف", "error");
      }
    } catch (err) {
      console.error(err);
      notify("حدث خطأ في الاتصال بالخادم", "error");
    }
  };

  /* ---------- Toasts (shared) ---------- */
  const toastLayer = (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] flex flex-col gap-2 w-[min(92vw,420px)] pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`aph-in pointer-events-auto flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold shadow-2xl backdrop-blur-xl ${
            t.type === "error"
              ? "bg-red-950/90 border-red-500/30 text-red-200"
              : t.type === "info"
              ? "bg-zinc-900/95 border-white/10 text-zinc-200"
              : "bg-emerald-950/90 border-emerald-500/30 text-emerald-200"
          }`}
        >
          <Icon name={t.type === "error" ? "ban" : t.type === "info" ? "info" : "check"} className="w-4 h-4 shrink-0" strokeWidth={2.4} />
          <span className="flex-1">{t.msg}</span>
        </div>
      ))}
    </div>
  );

  /* =========================================================
     Auth screen
     ========================================================= */
  // ننتظر التحقق من الجلسة عشان ما تظهر شاشة الدخول لحظة للمستخدم المسجّل
  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#0A0C0F] flex items-center justify-center text-orange-500">
        <Icon name="spinner" className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  if (!user && authMode === "merchant_register") {
    return (
      <div className="aph-root min-h-screen bg-[#0A0C0F] text-zinc-100 relative" dir="rtl">
        <style dangerouslySetInnerHTML={{ __html: FONT_CSS }} />
        <div className="absolute inset-0" style={gridBg} />
        <div className="relative flex flex-col items-center p-5 sm:p-10">
          <div className="mb-8">
            <Logo size="lg" />
          </div>
          <MerchantSignup
            onCancel={() => setAuthMode("merchant_login")}
            onDone={(u, m) => {
              setAuthMode("merchant_login");
              setUser(u);
              setMerchant(m);
              setActiveTab("inventory");
            }}
          />
        </div>
        <SupportWidget guest notify={notify} />
        {toastLayer}
      </div>
    );
  }

  if (!user) {
    const isAdmin = authMode === "admin_login";
    const isMerchant = authMode === "merchant_login";
    const portals: { mode: AuthMode; label: string; icon: string; active: boolean }[] = [
      { mode: "client_login", label: "العملاء", icon: "user", active: !isAdmin && !isMerchant },
      { mode: "merchant_login", label: "التجار", icon: "store", active: isMerchant },
      { mode: "admin_login", label: "الإدارة", icon: "shield", active: isAdmin },
    ];
    return (
      <div className="aph-root min-h-screen bg-[#0A0C0F] text-zinc-100 flex" dir="rtl">
        <style dangerouslySetInnerHTML={{ __html: FONT_CSS }} />

        {/* Brand panel */}
        <aside className="hidden lg:flex relative w-[46%] overflow-hidden border-l border-white/[0.06] bg-[#0E1116]">
          <div className="absolute inset-0" style={gridBg} />
          <div className="absolute -top-40 -right-40 w-[520px] h-[520px] rounded-full bg-orange-500/20 blur-[120px]" />
          <div className="absolute bottom-0 left-0 w-[380px] h-[380px] rounded-full bg-sky-500/10 blur-[120px]" />
          <div className="relative z-10 flex flex-col justify-between p-12 w-full">
            <Logo size="lg" />

            <div className="space-y-6 max-w-md">
              <span className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-xs font-bold text-orange-300">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse" />
                منصة موثوقة لقطع السيارات
              </span>
              <h1 className="text-4xl xl:text-5xl font-black leading-[1.25] text-white">
                كل قطعة تحتاجها سيارتك
                <span className="block text-orange-500">في مكان واحد.</span>
              </h1>
              <p className="text-zinc-400 leading-relaxed">
                قطع غيار جديدة ووكالة، وقطع تشاليح أصلية مفحوصة — مع طلب خاص لأي قطعة غير متوفرة ومتابعة لحظية لطلباتك.
              </p>

              <div className="grid grid-cols-3 gap-3 pt-2">
                {[
                  { icon: "shield", t: "قطع مفحوصة" },
                  { icon: "truck", t: "توصيل سريع" },
                  { icon: "lock", t: "دفع آمن" },
                ].map((f) => (
                  <div key={f.t} className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3.5">
                    <Icon name={f.icon} className="w-5 h-5 text-orange-400" />
                    <p className="text-xs font-bold text-zinc-300 mt-2">{f.t}</p>
                  </div>
                ))}
              </div>
            </div>

            <p className="text-xs text-zinc-600">© {new Date().getFullYear()} AutoParts Hub — جميع الحقوق محفوظة</p>
          </div>
        </aside>

        {/* Form */}
        <main className="flex-1 flex items-center justify-center p-5 sm:p-10 relative">
          <div className="absolute inset-0 lg:hidden" style={gridBg} />
          <div className="relative w-full max-w-[420px] aph-in">
            <div className="lg:hidden mb-8 flex justify-center">
              <Logo size="lg" />
            </div>

            <div className="mb-7">
              <h2 className="text-2xl font-extrabold text-white">
                {isAdmin ? "بوابة الإدارة" : isMerchant ? "بوابة التجار" : authMode === "client_login" ? "أهلاً بعودتك" : "إنشاء حساب جديد"}
              </h2>
              <p className="text-sm text-zinc-500 mt-1.5">
                {isAdmin
                  ? "دخول مخصص للإدارة والموظفين فقط."
                  : isMerchant
                  ? "ادخل لإدارة قطع محلك ومتابعة مبيعاتك ومستحقاتك."
                  : authMode === "client_login"
                  ? "سجّل دخولك لتصفح القطع ومتابعة طلباتك."
                  : "أنشئ حسابك خلال ثوانٍ وابدأ الطلب."}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07] mb-6">
              {portals.map((p) => (
                <button
                  key={p.mode}
                  type="button"
                  onClick={() => {
                    setAuthMode(p.mode);
                    setAuthError("");
                  }}
                  className={`h-10 rounded-lg text-sm font-bold transition flex items-center justify-center gap-2 ${
                    p.active ? "bg-white text-zinc-900 shadow" : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <Icon name={p.icon} className="w-4 h-4" />
                  {p.label}
                </button>
              ))}
            </div>

            {authError && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-300">
                <Icon name="info" className="w-4 h-4 mt-0.5 shrink-0" />
                {authError}
              </div>
            )}

            <form onSubmit={handleAuth} className="space-y-4">
              {authMode === "client_register" && (
                <div>
                  <label className={labelCls}>الاسم الكامل</label>
                  <div className="relative">
                    <Icon name="user" className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      required
                      placeholder="محمد عبدالله"
                      className={`${inputCls} pr-10`}
                      value={authForm.name}
                      onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className={labelCls}>البريد الإلكتروني</label>
                <div className="relative">
                  <Icon name="mail" className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="email"
                    required
                    placeholder="name@example.com"
                    dir="ltr"
                    className={`${inputCls} pr-10 text-right`}
                    value={authForm.email}
                    onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>كلمة المرور</label>
                <div className="relative">
                  <Icon name="lock" className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    className={`${inputCls} pr-10`}
                    value={authForm.password}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  />
                </div>
              </div>

              <button type="submit" disabled={authLoading} className={`${btnPrimary} w-full h-12 text-base mt-2`}>
                {authLoading ? (
                  <Icon name="spinner" className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    {isAdmin
                      ? "دخول لوحة الإدارة"
                      : isMerchant
                      ? "دخول لوحة التاجر"
                      : authMode === "client_login"
                      ? "تسجيل الدخول"
                      : "إنشاء الحساب"}
                    <Icon name="arrowLeft" className="w-4 h-4" strokeWidth={2.2} />
                  </>
                )}
              </button>
            </form>

            {isMerchant && (
              <div className="mt-6 rounded-xl border border-violet-500/20 bg-violet-500/[0.06] p-4 text-center">
                <p className="text-sm text-zinc-300">عندك محل قطع غيار أو تشليح؟</p>
                <button
                  onClick={() => {
                    setAuthMode("merchant_register");
                    setAuthError("");
                  }}
                  className="mt-2 font-bold text-violet-300 hover:text-violet-200 inline-flex items-center gap-1.5"
                >
                  <Icon name="store" className="w-4 h-4" />
                  سجّل محلك كتاجر
                </button>
              </div>
            )}

            {!isAdmin && !isMerchant && (
              <p className="text-center text-sm text-zinc-500 mt-6">
                {authMode === "client_login" ? (
                  <>
                    ليس لديك حساب؟{" "}
                    <button onClick={() => setAuthMode("client_register")} className="font-bold text-orange-400 hover:text-orange-300">
                      سجّل الآن
                    </button>
                  </>
                ) : (
                  <>
                    لديك حساب بالفعل؟{" "}
                    <button onClick={() => setAuthMode("client_login")} className="font-bold text-orange-400 hover:text-orange-300">
                      سجّل دخولك
                    </button>
                  </>
                )}
              </p>
            )}
          </div>
        </main>
        <SupportWidget guest notify={notify} />
        {toastLayer}
      </div>
    );
  }

  if (user.role === "merchant" && merchant && merchant.status !== "approved") {
    return (
      <>
        <MerchantStatusScreen merchant={merchant} onLogout={handleLogout} onRefresh={refreshMerchant} />
        <SupportWidget guest={false} notify={notify} />
        {toastLayer}
      </>
    );
  }

  /* =========================================================
     Derived data
     ========================================================= */
  const filteredParts = parts.filter(
    (p) =>
      p.part_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.make?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.model?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const inventoryParts = parts.filter((p) => {
    const q = inventorySearch.trim().toLowerCase();
    if (!q) return true;
    return [p.part_name, p.make, p.model, p.vin, String(p.year ?? "")].some((v) => v?.toString().toLowerCase().includes(q));
  });

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const ORDER_STATUSES = ["معلق", "قيد التوصيل", "مكتمل", "ملغي"];
  const orderCounts = ORDER_STATUSES.reduce<Record<string, number>>((acc, s) => {
    acc[s] = orders.filter((o) => o.status === s).length;
    return acc;
  }, {});
  // الصافي للمتجر = إجمالي الطلبات غير الملغية − حصة التجار (سعر قطعهم − العمولة) − القطع الملغية
  // يعني: قطع المتجر كاملة + عمولات التجار + رسوم الحجز
  const { grossSales, merchantsShare, storeNet } = orders
    .filter((o) => o.status !== "ملغي")
    .reduce(
      (acc, o) => {
        const total = Number(o.total_price || 0);
        let toMerchants = 0;
        let cancelled = 0;
        if (Array.isArray(o.items)) {
          for (const it of o.items) {
            const line = Number(it.price || 0) * Number(it.quantity || 0);
            if (it.item_status === "ملغي") cancelled += line;
            else if (it.merchant_id) toMerchants += line - Number(it.commission_amount || 0);
          }
        }
        acc.grossSales += total - cancelled;
        acc.merchantsShare += toMerchants;
        acc.storeNet += total - cancelled - toMerchants;
        return acc;
      },
      { grossSales: 0, merchantsShare: 0, storeNet: 0 }
    );

  const visibleOrders = orders.filter((o) => {
    if (orderFilter !== "الكل" && o.status !== orderFilter) return false;
    const q = orderSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(o.id).includes(q) ||
      o.user_name?.toLowerCase().includes(q) ||
      o.user_email?.toLowerCase().includes(q) ||
      o.items_summary?.toLowerCase().includes(q)
    );
  });

  const pendingCustom = customRequests.filter((r) => r.status === "قيد النظر" || !r.admin_reply).length;

  const pendingMerchants = adminMerchants.filter((m) => m.status === "pending").length;
  const isMerchantUser = user.role === "merchant";

  const navItems: { key: Tab; label: string; icon: string; badge?: number; onClick?: () => void }[] =
    isMerchantUser
      ? [
          { key: "inventory", label: "قطعي", icon: "box", onClick: fetchMyParts },
          { key: "merchant_sales", label: "مبيعاتي", icon: "chart" },
          { key: "custom_admin", label: "الطلبات الخاصة", icon: "message", badge: pendingCustom, onClick: fetchCustomRequestsAdmin },
          { key: "merchant_profile", label: "ملف المحل", icon: "store" },
          { key: "support", label: "الدعم الفني", icon: "message" },
        ]
      : user.role === "client"
      ? [
          { key: "store", label: "المتجر", icon: "grid", onClick: () => setSelectedCategory(null) },
          { key: "cart", label: "السلة", icon: "cart", badge: totalCartCount },
          { key: "my_orders", label: "طلباتي", icon: "box", onClick: () => fetchMyOrders() },
          { key: "custom_request", label: "طلب قطعة خاصة", icon: "search", onClick: () => fetchCustomRequestsClient() },
        ]
      : [
          { key: "store", label: "المتجر", icon: "grid", onClick: () => setSelectedCategory(null) },
          { key: "orders", label: "إدارة الطلبات", icon: "clipboard", badge: orderCounts["معلق"], onClick: fetchOrdersAdmin },
          { key: "custom_admin", label: "الطلبات الخاصة", icon: "message", badge: pendingCustom, onClick: fetchCustomRequestsAdmin },
          { key: "merchants", label: "التجار", icon: "store", badge: pendingMerchants, onClick: fetchMerchantsAdmin },
          { key: "inventory", label: "المخزن", icon: "box" },
          { key: "staff", label: "الموظفين", icon: "users" },
          { key: "support", label: "الدعم الفني", icon: "message", badge: openTickets, onClick: fetchSupportCount },
        ];

  /* ---------- Order total after removing cancelled items ---------- */
  // لو انلغت بعض قطع الطلب (والطلب نفسه مو ملغي) ينقص سعرها من الإجمالي
  const cancelledAmount = (ord: Order) => {
    if (ord.status === "ملغي" || !Array.isArray(ord.items)) return 0;
    return (ord.items as OrderItem[])
      .filter((it) => it.item_status === "ملغي")
      .reduce((s, it) => s + Number(it.price || 0) * Number(it.quantity || 0), 0);
  };
  const orderTotal = (ord: Order) => {
    const cut = cancelledAmount(ord);
    const total = Math.round((Number(ord.total_price || 0) - cut) * 100) / 100;
    return (
      <>
        <p className="text-2xl font-black text-white whitespace-nowrap">
          {fmt(total)} <span className="text-xs text-zinc-500">ر.س</span>
        </p>
        {cut > 0 && (
          <p className="text-[11px] text-zinc-500 whitespace-nowrap">
            <span className="line-through">{fmt(ord.total_price)}</span> · خصم الملغي {fmt(cut)}
          </p>
        )}
      </>
    );
  };

  /* ---------- Order items: each part with its store and its own status ---------- */
  const orderItemsList = (ord: Order, summaryCls: string) => {
    const items = Array.isArray(ord.items) ? (ord.items as OrderItem[]) : [];
    // الطلبات القديمة ما لها عناصر محفوظة — نعرض الملخص النصي
    if (items.length === 0) return <p className={summaryCls}>{ord.items_summary}</p>;
    return (
      <ul className="rounded-xl border border-white/[0.07] divide-y divide-white/[0.06] bg-white/[0.02]">
        {items.map((it, i) => {
          const cancelled = it.item_status === "ملغي";
          return (
            <li key={`${it.id ?? "x"}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
              <span className={`text-sm font-semibold min-w-0 flex-1 truncate ${cancelled ? "text-zinc-500 line-through" : "text-zinc-200"}`}>
                {it.part_name} <span className="text-zinc-500 font-normal">×{it.quantity ?? 1}</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-400">
                <Icon name="store" className="w-3.5 h-3.5" />
                {it.store_name || "AutoParts Hub"}
              </span>
              <StatusBadge status={it.item_status || ord.status} />
            </li>
          );
        })}
      </ul>
    );
  };

  /* ---------- Order thumbnail (used in admin + client) ---------- */
  const orderThumb = (ord: Order, size: "lg" | "md" = "lg") => {
    const imgs = getOrderImages(ord);
    const dim = size === "lg" ? "w-24 h-24 sm:w-28 sm:h-28" : "w-20 h-20";
    if (imgs.length === 0) {
      return (
        <div
          className={`${dim} shrink-0 rounded-xl bg-[#0D1014] border border-white/[0.07] flex flex-col items-center justify-center text-zinc-600 gap-1`}
        >
          <Icon name="box" className="w-6 h-6" />
          <span className="text-[10px] font-medium">بدون صورة</span>
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={() => setLightbox({ images: imgs, index: 0, title: `طلب #${ord.id}` })}
        className={`${dim} group relative shrink-0 rounded-xl overflow-hidden border border-white/10 bg-[#0D1014] focus:outline-none focus:ring-4 focus:ring-orange-500/20`}
        title="عرض صور الطلب"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imgs[0]} alt={`صورة الطلب #${ord.id}`} className="w-full h-full object-cover transition duration-300 group-hover:scale-110" />
        <span className="absolute inset-0 bg-black/0 group-hover:bg-black/45 transition flex items-center justify-center">
          <Icon name="zoom" className="w-6 h-6 text-white opacity-0 group-hover:opacity-100 transition" />
        </span>
        {imgs.length > 1 && (
          <span dir="ltr" className="absolute bottom-1.5 left-1.5 rounded-md bg-black/75 backdrop-blur px-1.5 py-0.5 text-[10px] font-bold text-white">
            +{imgs.length - 1}
          </span>
        )}
      </button>
    );
  };

  /* =========================================================
     App shell
     ========================================================= */
  return (
    <div className="aph-root min-h-screen bg-[#0A0C0F] text-zinc-100" dir="rtl">
      <style dangerouslySetInnerHTML={{ __html: FONT_CSS }} />

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#0A0C0F]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="h-16 flex items-center justify-between gap-4">
            <button
              onClick={() => {
                setSelectedCategory(null);
                setActiveTab(isMerchantUser ? "inventory" : "store");
              }}
              className="shrink-0"
            >
              <Logo />
            </button>

            <div className="flex items-center gap-2 sm:gap-3">
              {isMerchantUser && merchant ? (
                <div className="hidden sm:flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] pl-3 pr-1.5 py-1.5">
                  <StoreAvatar merchant={merchant} size="sm" />
                  <div className="leading-tight">
                    <p className="text-xs font-bold text-zinc-200 max-w-[140px] truncate">{merchant.store_name}</p>
                    <p className="text-[10px] font-semibold text-violet-400">حساب تاجر · عمولة {merchant.commission_rate}٪</p>
                  </div>
                </div>
              ) : (
              <div className="hidden sm:flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] pl-3 pr-1.5 py-1.5">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-black ${
                    user.role === "admin" ? "bg-orange-500/15 text-orange-300" : "bg-sky-500/15 text-sky-300"
                  }`}
                >
                  {user.name?.trim()?.charAt(0) || "؟"}
                </div>
                <div className="leading-tight">
                  <p className="text-xs font-bold text-zinc-200 max-w-[140px] truncate">{user.name}</p>
                  <p className={`text-[10px] font-semibold ${user.role === "admin" ? "text-orange-400" : "text-sky-400"}`}>
                    {user.role === "admin" ? "حساب الإدارة" : "حساب عميل"}
                  </p>
                </div>
              </div>
              )}
              {user.role === "client" && (
                <button
                  onClick={() => setActiveTab("cart")}
                  className="relative w-10 h-10 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] flex items-center justify-center text-zinc-200 transition"
                  title="السلة"
                >
                  <Icon name="cart" className="w-5 h-5" />
                  {totalCartCount > 0 && (
                    <span className="absolute -top-1.5 -left-1.5 min-w-[20px] h-5 px-1 rounded-full bg-orange-500 text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-[#0A0C0F]">
                      {totalCartCount}
                    </span>
                  )}
                </button>
              )}
              <button
                onClick={handleLogout}
                className="h-10 px-3 rounded-xl text-red-300 hover:bg-red-500/10 border border-red-500/20 text-sm font-semibold flex items-center gap-2 transition"
                title="تسجيل الخروج"
              >
                <Icon name="logout" className="w-4 h-4" />
                <span className="hidden sm:inline">خروج</span>
              </button>
            </div>
          </div>

          {/* Nav */}
          <nav className="aph-scroll -mb-px flex gap-1 overflow-x-auto">
            {navItems.map((n) => {
              const active = activeTab === n.key;
              return (
                <button
                  key={n.key}
                  onClick={() => {
                    n.onClick?.();
                    setActiveTab(n.key);
                  }}
                  className={`relative shrink-0 flex items-center gap-2 px-3.5 h-11 text-sm font-semibold transition border-b-2 ${
                    active ? "text-white border-orange-500" : "text-zinc-500 border-transparent hover:text-zinc-200"
                  }`}
                >
                  <Icon name={n.icon} className="w-4 h-4" />
                  {n.label}
                  {!!n.badge && n.badge > 0 && (
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                        active ? "bg-orange-500 text-white" : "bg-white/10 text-zinc-300"
                      }`}
                    >
                      {n.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {/* =================== 1. Category picker =================== */}
        {activeTab === "store" && !selectedCategory && (
          <div className="aph-in">
            <section className={`relative overflow-hidden ${panelCls} p-8 md:p-12 mb-8`}>
              <div className="absolute inset-0" style={gridBg} />
              <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-orange-500/15 blur-[100px]" />
              <div className="relative max-w-2xl">
                <p className="text-sm font-bold text-orange-400 mb-3">مرحباً {user.name} 👋</p>
                <h1 className="text-3xl md:text-5xl font-black text-white leading-[1.3]">
                  ابحث عن القطعة المناسبة
                  <span className="text-zinc-500"> لسيارتك بسهولة.</span>
                </h1>
                <p className="text-zinc-400 mt-4 md:text-lg">اختر القسم الذي تريد تصفحه — قطع جديدة ووكالة، أو تشاليح أصلية مفحوصة.</p>
              </div>
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {[
                {
                  key: "parts" as const,
                  icon: "wrench",
                  title: "قطع الغيار",
                  tag: "جديد · وكالة",
                  desc: "قطع استهلاكية معتمدة وأصلية متاحة في المخزن مع رقم الهيكل للتأكد من التوافق.",
                  accent: "sky",
                },
                {
                  key: "salvage" as const,
                  icon: "car",
                  title: "قطع التشاليح",
                  tag: "مستعمل · مفحوص",
                  desc: "قطع تشاليح أصلية مفكوكة ومفحوصة بحالة موضحة لكل قطعة وبأسعار مناسبة.",
                  accent: "lime",
                },
              ].map((c) => (
                <button
                  key={c.key}
                  onClick={() => setSelectedCategory(c.key)}
                  className={`group relative overflow-hidden text-right ${panelCls} p-7 md:p-8 transition duration-300 hover:-translate-y-1 ${
                    c.accent === "sky" ? "hover:border-sky-500/40" : "hover:border-lime-500/40"
                  }`}
                >
                  <div
                    className={`absolute -bottom-20 -left-20 w-64 h-64 rounded-full blur-[90px] opacity-0 group-hover:opacity-100 transition duration-500 ${
                      c.accent === "sky" ? "bg-sky-500/20" : "bg-lime-500/15"
                    }`}
                  />
                  <Icon
                    name={c.icon}
                    className={`absolute left-6 bottom-6 w-28 h-28 opacity-[0.05] group-hover:opacity-[0.1] transition ${
                      c.accent === "sky" ? "text-sky-300" : "text-lime-300"
                    }`}
                    strokeWidth={1.2}
                  />
                  <div className="relative">
                    <div className="flex items-center justify-between mb-8">
                      <div
                        className={`w-14 h-14 rounded-2xl flex items-center justify-center ring-1 ring-inset transition ${
                          c.accent === "sky"
                            ? "bg-sky-500/10 text-sky-300 ring-sky-500/25 group-hover:bg-sky-500 group-hover:text-white"
                            : "bg-lime-500/10 text-lime-300 ring-lime-500/25 group-hover:bg-lime-500 group-hover:text-zinc-900"
                        }`}
                      >
                        <Icon name={c.icon} className="w-7 h-7" />
                      </div>
                      <span className="text-xs font-bold text-zinc-500 border border-white/10 rounded-full px-3 py-1">{c.tag}</span>
                    </div>
                    <h2 className="text-2xl font-extrabold text-white">{c.title}</h2>
                    <p className="text-sm text-zinc-400 mt-2 leading-relaxed max-w-sm">{c.desc}</p>
                    <span
                      className={`inline-flex items-center gap-2 mt-6 text-sm font-bold ${
                        c.accent === "sky" ? "text-sky-300" : "text-lime-300"
                      }`}
                    >
                      تصفح القسم
                      <Icon name="arrowLeft" className="w-4 h-4 transition group-hover:-translate-x-1" strokeWidth={2.2} />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* =================== 2. Store listing =================== */}
        {activeTab === "store" && selectedCategory && (
          <div className="aph-in space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <button
                  onClick={() => setSelectedCategory(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-zinc-200 mb-2 transition"
                >
                  <Icon name="chevronRight" className="w-3.5 h-3.5" />
                  كل الأقسام
                </button>
                <h2 className="text-2xl md:text-3xl font-black text-white">
                  {selectedCategory === "parts" ? "قطع الغيار" : "قطع التشاليح"}
                  <span className="text-base font-semibold text-zinc-500 mr-3">{filteredParts.length} قطعة</span>
                </h2>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative sm:w-80">
                  <Icon name="search" className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    placeholder="ابحث باسم القطعة، الماركة، أو الموديل..."
                    className={`${inputCls} pr-10`}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07]">
                  <button
                    onClick={() => setSelectedCategory("parts")}
                    className={`h-9 px-4 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                      selectedCategory === "parts" ? "bg-sky-500 text-white" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    <Icon name="wrench" className="w-3.5 h-3.5" />
                    قطع الغيار
                  </button>
                  <button
                    onClick={() => setSelectedCategory("salvage")}
                    className={`h-9 px-4 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                      selectedCategory === "salvage" ? "bg-lime-500 text-zinc-900" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    <Icon name="car" className="w-3.5 h-3.5" />
                    التشاليح
                  </button>
                </div>
              </div>
            </div>

            {filteredParts.length === 0 ? (
              <EmptyState
                icon="search"
                title="لا توجد قطع مطابقة"
                hint="جرّب كلمة بحث مختلفة، أو أرسل طلباً خاصاً وسنوفر لك القطعة."
                action={
                  user.role === "client" ? (
                    <button onClick={() => setActiveTab("custom_request")} className={btnPrimary}>
                      <Icon name="send" className="w-4 h-4" />
                      طلب قطعة غير متوفرة
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {filteredParts.map((part) => (
                  <article
                    key={part.id}
                    className={`group ${panelCls} overflow-hidden flex flex-col transition duration-300 hover:border-white/15 hover:-translate-y-1 hover:shadow-2xl hover:shadow-black/40`}
                  >
                    <div className="relative aspect-[4/3] bg-[#0D1014] overflow-hidden">
                      {part.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={part.image_url}
                          alt={part.part_name}
                          className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-zinc-700 gap-2" style={gridBg}>
                          <Icon name={part.category === "salvage" ? "car" : "wrench"} className="w-10 h-10" strokeWidth={1.4} />
                          <span className="text-[11px] font-medium text-zinc-600">لا توجد صورة</span>
                        </div>
                      )}
                      <div className="absolute top-3 right-3">
                        <CategoryBadge category={part.category} />
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col">
                      <h3 className="font-bold text-zinc-100 text-[15px] leading-snug line-clamp-2">{part.part_name}</h3>
                      <p className="flex items-center gap-1.5 text-xs text-zinc-400 mt-2">
                        <Icon name="car" className="w-3.5 h-3.5 text-zinc-500" />
                        {part.make} {part.model} {part.year ? `· ${part.year}` : ""}
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-1.5 truncate">
                        <span className="text-zinc-600">{part.category === "salvage" ? "الحالة: " : "VIN: "}</span>
                        <span className={part.category === "salvage" || !part.vin ? "" : "font-mono"}>{part.vin || "غير محدد"}</span>
                      </p>
                      <p className="flex items-center gap-1.5 text-[11px] mt-2 text-zinc-500">
                        <Icon name="store" className="w-3.5 h-3.5" />
                        يباع بواسطة:{" "}
                        <span className={`font-bold truncate ${part.store_name ? "text-violet-300" : "text-orange-300"}`}>
                          {part.store_name || "AutoParts Hub"}
                        </span>
                      </p>

                      <div className="mt-auto pt-4 flex items-end justify-between gap-3">
                        <div>
                          <p className="text-[10px] text-zinc-500 font-medium">السعر</p>
                          <p className="text-xl font-black text-white">
                            {fmt(part.price)} <span className="text-xs font-bold text-zinc-500">ر.س</span>
                          </p>
                        </div>
                        {user.role === "client" ? (
                          <button
                            onClick={() => addToCart(part)}
                            className="h-10 px-3.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-lg shadow-orange-500/20"
                          >
                            <Icon name="plus" className="w-4 h-4" strokeWidth={2.4} />
                            أضف للسلة
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-zinc-500 bg-white/[0.04] border border-white/[0.07] rounded-lg px-2.5 py-1.5 flex items-center gap-1">
                            <Icon name="shield" className="w-3.5 h-3.5" />
                            معاينة إدارية
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* =================== 3. Cart =================== */}
        {activeTab === "cart" && user.role === "client" && (
          <div className="aph-in">
            <SectionHeader icon="cart" title="سلة المشتريات" subtitle={`${totalCartCount} قطعة في السلة`} />

            {cart.length === 0 ? (
              <EmptyState
                icon="cart"
                title="السلة فارغة حالياً"
                hint="أضف بعض القطع من المتجر لتبدأ طلبك."
                action={
                  <button onClick={() => setActiveTab("store")} className={btnPrimary}>
                    تصفح المتجر
                  </button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                <div className={`lg:col-span-2 ${panelCls} divide-y divide-white/[0.06]`}>
                  {cart.map((item) => (
                    <div key={item.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
                      <div className="flex items-center gap-4 flex-1 min-w-0">
                        <div className="w-20 h-20 rounded-xl bg-[#0D1014] border border-white/[0.07] overflow-hidden flex items-center justify-center shrink-0">
                          {item.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={item.image_url} alt={item.part_name} className="w-full h-full object-cover" />
                          ) : (
                            <Icon name="image" className="w-6 h-6 text-zinc-700" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-1.5">
                          <h4 className="font-bold text-zinc-100 truncate">{item.part_name}</h4>
                          <p className="text-xs text-zinc-500">
                            {item.make} {item.model} {item.year ? `· ${item.year}` : ""}
                          </p>
                          <CategoryBadge category={item.category} />
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-5">
                        <div className="flex items-center h-10 rounded-xl border border-white/10 bg-[#0D1014] overflow-hidden">
                          <button
                            onClick={() => updateCartQuantity(item.id, 1)}
                            className="w-10 h-full flex items-center justify-center text-zinc-300 hover:bg-white/[0.06] transition"
                          >
                            <Icon name="plus" className="w-4 h-4" strokeWidth={2.2} />
                          </button>
                          <span className="w-9 text-center text-sm font-bold">{item.quantity}</span>
                          <button
                            onClick={() => updateCartQuantity(item.id, -1)}
                            className="w-10 h-full flex items-center justify-center text-zinc-300 hover:bg-white/[0.06] transition"
                          >
                            <Icon name="minus" className="w-4 h-4" strokeWidth={2.2} />
                          </button>
                        </div>

                        <p className="font-black text-white w-28 text-left">
                          {fmt(item.price * item.quantity)} <span className="text-xs font-bold text-zinc-500">ر.س</span>
                        </p>

                        <button
                          onClick={() => removeFromCart(item.id)}
                          className="w-10 h-10 rounded-xl text-zinc-500 hover:text-red-300 hover:bg-red-500/10 flex items-center justify-center transition"
                          title="إزالة"
                        >
                          <Icon name="trash" className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <aside className={`${panelCls} p-6 lg:sticky lg:top-36 space-y-5`}>
                  <h3 className="font-extrabold text-white text-lg">ملخص الطلب</h3>
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between text-zinc-400">
                      <span>عدد القطع</span>
                      <span className="font-semibold text-zinc-200">{totalCartCount}</span>
                    </div>
                    <div className="flex justify-between text-zinc-400">
                      <span>المجموع الفرعي</span>
                      <span className="font-semibold text-zinc-200">{fmt(calculateSubtotal())} ر.س</span>
                    </div>
                  </div>
                  <div className="border-t border-white/[0.07] pt-4 flex justify-between items-end">
                    <span className="text-sm font-bold text-zinc-300">الإجمالي</span>
                    <span className="text-3xl font-black text-white">
                      {fmt(calculateSubtotal())} <span className="text-sm text-zinc-500">ر.س</span>
                    </span>
                  </div>
                  <button onClick={handleOpenCheckoutModal} className={`${btnPrimary} w-full h-12 text-base`}>
                    <Icon name="lock" className="w-4 h-4" />
                    المتابعة للدفع والتعميد
                  </button>
                  <p className="text-[11px] text-zinc-500 text-center flex items-center justify-center gap-1.5">
                    <Icon name="shield" className="w-3.5 h-3.5" />
                    مدفوعات مشفرة وآمنة — مدى · فيزا · تحويل بنكي
                  </p>
                </aside>
              </div>
            )}
          </div>
        )}

        {/* =================== Payment modal =================== */}
        {showPaymentModal && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" dir="rtl">
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => !paymentLoading && setShowPaymentModal(false)} />
            <div className="aph-in relative w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#12151B] border border-white/10 shadow-2xl">
              <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-5 border-b border-white/[0.07] bg-[#12151B]/95 backdrop-blur">
                <div>
                  <h3 className="text-lg font-extrabold text-white">إتمام الطلب</h3>
                  <p className="text-xs text-zinc-500 mt-0.5">اختر طريقة الدفع المناسبة لك</p>
                </div>
                <button
                  onClick={() => setShowPaymentModal(false)}
                  disabled={paymentLoading}
                  className="w-9 h-9 rounded-xl hover:bg-white/[0.06] text-zinc-400 hover:text-white flex items-center justify-center transition"
                >
                  <Icon name="x" className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                {/* Payment methods */}
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { key: "card" as const, icon: "card", t: "دفع إلكتروني", s: "مدى / فيزا" },
                    { key: "reservation" as const, icon: "lock", t: "نظام الحجز", s: "+150 ر.س" },
                    { key: "bank_transfer" as const, icon: "bank", t: "تحويل بنكي", s: "الراجحي" },
                  ].map((m) => {
                    const on = paymentMethod === m.key;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setPaymentMethod(m.key)}
                        className={`relative rounded-2xl border p-3.5 text-right transition ${
                          on
                            ? "border-orange-500/70 bg-orange-500/[0.08] ring-4 ring-orange-500/10"
                            : "border-white/10 bg-white/[0.02] hover:border-white/20"
                        }`}
                      >
                        {on && (
                          <span className="absolute top-2.5 left-2.5 w-5 h-5 rounded-full bg-orange-500 text-white flex items-center justify-center">
                            <Icon name="check" className="w-3 h-3" strokeWidth={3} />
                          </span>
                        )}
                        <Icon name={m.icon} className={`w-6 h-6 ${on ? "text-orange-400" : "text-zinc-400"}`} />
                        <p className="text-xs font-bold text-zinc-100 mt-3">{m.t}</p>
                        <p className="text-[10px] text-zinc-500 mt-0.5">{m.s}</p>
                      </button>
                    );
                  })}
                </div>

                {/* Summary */}
                <div className="rounded-2xl bg-[#0D1014] border border-white/[0.07] p-4 space-y-2.5">
                  <div className="flex justify-between text-sm text-zinc-400">
                    <span>قيمة القطع</span>
                    <span className="text-zinc-200 font-semibold">{fmt(calculateSubtotal())} ر.س</span>
                  </div>
                  {paymentMethod === "reservation" && (
                    <div className="flex justify-between text-sm text-amber-300">
                      <span>رسوم الحجز والتثبيت</span>
                      <span className="font-semibold">+ 150 ر.س</span>
                    </div>
                  )}
                  <div className="flex justify-between items-end pt-3 border-t border-white/[0.07]">
                    <span className="text-sm font-bold text-zinc-200">الإجمالي النهائي</span>
                    <span className="text-2xl font-black text-white">
                      {fmt(calculateFinalTotal())} <span className="text-xs text-zinc-500">ر.س</span>
                    </span>
                  </div>
                </div>

                <form onSubmit={handleProcessPayment} className="space-y-4">
                  {paymentMethod === "card" && (
                    <div className="space-y-4">
                      {/* Card preview */}
                      <div className="relative h-44 rounded-2xl overflow-hidden p-5 flex flex-col justify-between bg-gradient-to-br from-zinc-800 via-zinc-900 to-black border border-white/10">
                        <div className="absolute -top-16 -left-16 w-48 h-48 rounded-full bg-orange-500/25 blur-3xl" />
                        <div className="relative flex justify-between items-start">
                          <div className="w-11 h-8 rounded-md bg-gradient-to-br from-amber-200 to-amber-500 opacity-90" />
                          <span className="text-xs font-black text-white/80" dir="ltr">
                            AutoParts<span className="text-orange-400">Hub</span>
                          </span>
                        </div>
                        <p className="relative text-lg sm:text-xl font-mono tracking-[0.18em] text-white text-left" dir="ltr">
                          {cardForm.cardNumber || "•••• •••• •••• ••••"}
                        </p>
                        <div className="relative flex justify-between text-[11px] text-white/70" dir="ltr">
                          <span className="uppercase truncate max-w-[60%]">{cardForm.cardHolder || "CARD HOLDER"}</span>
                          <span className="font-mono">{cardForm.expiry}</span>
                        </div>
                      </div>

                      <div>
                        <label className={labelCls}>اسم حامل البطاقة</label>
                        <input
                          type="text"
                          required
                          className={inputCls}
                          value={cardForm.cardHolder}
                          onChange={(e) => setCardForm({ ...cardForm, cardHolder: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>رقم البطاقة (مدى / فيزا)</label>
                        <input
                          type="text"
                          required
                          maxLength={19}
                          dir="ltr"
                          className={`${inputCls} font-mono tracking-widest text-left`}
                          value={cardForm.cardNumber}
                          onChange={(e) => setCardForm({ ...cardForm, cardNumber: e.target.value })}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelCls}>تاريخ الانتهاء</label>
                          <input
                            type="text"
                            required
                            placeholder="MM/YY"
                            dir="ltr"
                            className={`${inputCls} text-center font-mono`}
                            value={cardForm.expiry}
                            onChange={(e) => setCardForm({ ...cardForm, expiry: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>CVC</label>
                          <input
                            type="password"
                            required
                            maxLength={4}
                            placeholder="•••"
                            className={`${inputCls} text-center font-mono`}
                            value={cardForm.cvc}
                            onChange={(e) => setCardForm({ ...cardForm, cvc: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {paymentMethod === "reservation" && (
                    <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4 space-y-4">
                      <div className="flex gap-3">
                        <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center shrink-0">
                          <Icon name="lock" className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-bold text-amber-200 text-sm">حجز القطعة لمدة 48 ساعة</p>
                          <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                            نحجز القطعة في المستودع ونمنع بيعها لغيرك خلال 48 ساعة، وتضاف <b className="text-amber-200">150 ر.س</b> كرسوم حجز
                            وتأكيد إداري.
                          </p>
                        </div>
                      </div>
                      <div>
                        <label className={labelCls}>رقم التواصل للتأكيد مع المستودع</label>
                        <div className="relative">
                          <Icon name="phone" className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                          <input type="tel" required placeholder="05xxxxxxxx" dir="ltr" className={`${inputCls} pr-10 text-right`} />
                        </div>
                      </div>
                    </div>
                  )}

                  {paymentMethod === "bank_transfer" && (
                    <div className="rounded-2xl border border-violet-500/25 bg-violet-500/[0.06] p-4 space-y-4">
                      <p className="font-bold text-violet-200 text-sm flex items-center gap-2">
                        <Icon name="bank" className="w-4 h-4" />
                        بيانات الحساب البنكي الرسمي
                      </p>
                      <dl className="rounded-xl bg-[#0D1014] border border-white/[0.07] divide-y divide-white/[0.06] text-xs">
                        <div className="flex justify-between p-3">
                          <dt className="text-zinc-500">اسم البنك</dt>
                          <dd className="font-semibold text-zinc-200">مصرف الراجحي</dd>
                        </div>
                        <div className="flex justify-between p-3">
                          <dt className="text-zinc-500">اسم الحساب</dt>
                          <dd className="font-semibold text-zinc-200">شركة AutoParts Hub المحدودة</dd>
                        </div>
                        <div className="flex justify-between items-center p-3 gap-3">
                          <dt className="text-zinc-500 shrink-0">الآيبان</dt>
                          <dd className="font-mono font-semibold text-emerald-300 text-[11px] sm:text-xs" dir="ltr">
                            SA44 8000 0000 6080 1010 9999
                          </dd>
                        </div>
                      </dl>
                      <div>
                        <label className={labelCls}>اسم المحوّل (كما هو في الحساب البنكي)</label>
                        <input type="text" required placeholder="أدخل اسم المحوّل" className={inputCls} />
                      </div>
                    </div>
                  )}

                  <button type="submit" disabled={paymentLoading} className={`${btnPrimary} w-full h-12 text-base`}>
                    {paymentLoading ? (
                      <>
                        <Icon name="spinner" className="w-5 h-5 animate-spin" />
                        جاري تأكيد العملية...
                      </>
                    ) : (
                      <>
                        تأكيد الطلب — {fmt(calculateFinalTotal())} ر.س
                      </>
                    )}
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* =================== 4. Client orders =================== */}
        {activeTab === "my_orders" && user.role === "client" && (
          <div className="aph-in">
            <SectionHeader
              icon="box"
              title="طلباتي"
              subtitle="تابع حالة طلباتك المشتراة"
              actions={
                <button onClick={() => fetchMyOrders()} className={btnGhost}>
                  <Icon name="refresh" className="w-4 h-4" />
                  تحديث
                </button>
              }
            />

            {orders.length === 0 ? (
              <EmptyState
                icon="box"
                title="لا توجد طلبات بعد"
                hint="عند إتمام أول طلب من السلة سيظهر هنا مع حالته."
                action={
                  <button onClick={() => setActiveTab("store")} className={btnPrimary}>
                    ابدأ التسوق
                  </button>
                }
              />
            ) : (
              <div className="space-y-3">
                {orders.map((ord) => (
                  <div key={ord.id} className={`${panelCls} p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:items-center`}>
                    {orderThumb(ord, "md")}
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-white">طلب #{ord.id}</span>
                        <StatusBadge status={ord.status} />
                        <PaymentBadge method={ord.payment_method} />
                      </div>
                      {orderItemsList(ord, "text-sm text-zinc-300 line-clamp-2")}
                      <p className="text-xs text-zinc-500 flex items-center gap-1.5">
                        <Icon name="calendar" className="w-3.5 h-3.5" />
                        {formatDate(ord.created_at)}
                      </p>
                    </div>
                    <div className="sm:text-left sm:border-r sm:border-white/[0.07] sm:pr-5">
                      <p className="text-[11px] text-zinc-500">إجمالي المبلغ</p>
                      {orderTotal(ord)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* =================== 5. Client custom request =================== */}
        {activeTab === "custom_request" && user.role === "client" && (
          <div className="aph-in">
            <SectionHeader icon="search" title="طلب قطعة غير متوفرة" subtitle="اختر المحل وأرسل مواصفات القطعة، ويرد عليك المحل بالتوفر والسعر" />
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
              <div className={`lg:col-span-2 ${panelCls} p-6 lg:sticky lg:top-36`}>
                <form onSubmit={handleSendCustomRequest} className="space-y-4">
                  <div>
                    <label className={labelCls}>المحل المطلوب منه</label>
                    <select
                      className={inputCls}
                      value={customForm.merchant_id}
                      onChange={(e) => setCustomForm({ ...customForm, merchant_id: e.target.value })}
                    >
                      <option value="">متجر AutoParts Hub (الإدارة)</option>
                      {stores.map((st) => (
                        <option key={st.id} value={String(st.id)}>
                          {st.store_name}
                          {st.city ? ` — ${st.city}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>القسم المطلوب</label>
                    <div className="grid grid-cols-2 gap-2">
                      {(["parts", "salvage"] as const).map((c) => (
                        <button
                          type="button"
                          key={c}
                          onClick={() => setCustomForm({ ...customForm, category: c })}
                          className={`h-11 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition ${
                            customForm.category === c
                              ? c === "parts"
                                ? "border-sky-500/60 bg-sky-500/10 text-sky-200"
                                : "border-lime-500/60 bg-lime-500/10 text-lime-200"
                              : "border-white/10 text-zinc-400 hover:border-white/20"
                          }`}
                        >
                          <Icon name={c === "parts" ? "wrench" : "car"} className="w-4 h-4" />
                          {c === "parts" ? "قطع غيار (جديدة)" : "تشاليح (مستعملة)"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className={labelCls}>اسم القطعة</label>
                    <input
                      type="text"
                      placeholder="مثال: كمبروسر مكيف"
                      required
                      className={inputCls}
                      value={customForm.part_name}
                      onChange={(e) => setCustomForm({ ...customForm, part_name: e.target.value })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>الشركة</label>
                      <input
                        type="text"
                        placeholder="تويوتا"
                        required
                        className={inputCls}
                        value={customForm.make}
                        onChange={(e) => setCustomForm({ ...customForm, make: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>الموديل</label>
                      <input
                        type="text"
                        placeholder="كامري"
                        required
                        className={inputCls}
                        value={customForm.model}
                        onChange={(e) => setCustomForm({ ...customForm, model: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>سنة الصنع</label>
                      <input
                        type="number"
                        placeholder="2020"
                        className={inputCls}
                        value={customForm.year}
                        onChange={(e) => setCustomForm({ ...customForm, year: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>{customForm.category === "salvage" ? "الحالة المطلوبة" : "رقم الهيكل (VIN)"}</label>
                      <input
                        type="text"
                        placeholder={customForm.category === "salvage" ? "نظيفة" : "اختياري"}
                        className={inputCls}
                        value={customForm.vin}
                        onChange={(e) => setCustomForm({ ...customForm, vin: e.target.value })}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>ملاحظات إضافية</label>
                    <textarea
                      placeholder="أي تفاصيل تساعدنا في إيجاد القطعة..."
                      rows={3}
                      className={textareaCls}
                      value={customForm.notes}
                      onChange={(e) => setCustomForm({ ...customForm, notes: e.target.value })}
                    />
                  </div>

                  <button type="submit" className={`${btnPrimary} w-full`}>
                    <Icon name="send" className="w-4 h-4" />
                    إرسال الطلب
                  </button>
                </form>
              </div>

              <div className="lg:col-span-3 space-y-3">
                <h3 className="text-sm font-bold text-zinc-400 mb-1">طلباتك السابقة ({customRequests.length})</h3>
                {customRequests.length === 0 ? (
                  <EmptyState icon="message" title="لم تقدم أي طلب خاص بعد" hint="أرسل طلبك من النموذج وسيظهر هنا مع رد المحل." />
                ) : (
                  customRequests.map((req) => {
                    const isReplied = req.admin_reply && req.admin_reply.trim() !== "";
                    const displayStatus = isReplied && req.status === "قيد النظر" ? "تم الرد" : req.status;
                    return (
                      <div key={req.id} className={`${panelCls} p-5 space-y-3`}>
                        <div className="flex justify-between items-start gap-3">
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="font-bold text-white">{req.part_name}</h4>
                              <CategoryBadge category={req.category} long />
                            </div>
                            <p className="text-xs text-zinc-500 flex items-center gap-1.5">
                              <Icon name="car" className="w-3.5 h-3.5" />
                              {req.make} {req.model} · {req.year || "سنة غير محددة"}
                              {req.vin && (
                                <span className="text-zinc-600">
                                  {" "}
                                  — {req.category === "salvage" ? "الحالة:" : "VIN:"} {req.vin}
                                </span>
                              )}
                            </p>
                          </div>
                          <StatusBadge status={displayStatus} />
                        </div>

                        <p className="text-[11px] text-zinc-500 flex items-center gap-1.5">
                          <Icon name="store" className="w-3.5 h-3.5" />
                          مرسل إلى: <span className="text-zinc-300 font-semibold">{req.store_name || "متجر AutoParts Hub"}</span>
                        </p>

                        {req.notes && (
                          <p className="text-xs text-zinc-400 bg-white/[0.02] border border-white/[0.06] rounded-xl p-3 leading-relaxed">
                            <span className="text-zinc-500 font-semibold">ملاحظاتك: </span>
                            {req.notes}
                          </p>
                        )}

                        {req.admin_reply && (
                          <div className="rounded-xl border border-orange-500/20 bg-orange-500/[0.06] p-3.5 flex gap-3">
                            <div className="w-8 h-8 rounded-lg bg-orange-500/15 text-orange-300 flex items-center justify-center shrink-0">
                              <Icon name="message" className="w-4 h-4" />
                            </div>
                            <div>
                              <p className="text-[11px] font-bold text-orange-300">رد {req.store_name ? `محل ${req.store_name}` : "فريق AutoParts Hub"}</p>
                              <p className="text-sm text-zinc-200 mt-0.5 leading-relaxed">{req.admin_reply}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* =================== 6. Admin custom requests =================== */}
        {activeTab === "custom_admin" && (user.role === "admin" || (isMerchantUser && merchant?.status === "approved")) && (
          <div className="aph-in">
            <SectionHeader
              icon="message"
              title="الطلبات الخاصة الواردة"
              subtitle={`${customRequests.length} طلب — ${pendingCustom} بانتظار الرد`}
              actions={
                <button onClick={fetchCustomRequestsAdmin} className={btnGhost}>
                  <Icon name="refresh" className="w-4 h-4" />
                  تحديث
                </button>
              }
            />

            {customRequests.length === 0 ? (
              <EmptyState
                icon="message"
                title="لا توجد طلبات خاصة"
                hint={isMerchantUser ? "ستظهر هنا طلبات العملاء الموجهة لمحلك." : "ستظهر هنا طلبات العملاء للقطع غير المتوفرة."}
              />
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {customRequests.map((req) => (
                  <div key={req.id} className={`${panelCls} overflow-hidden flex flex-col`}>
                    <div className="p-5 space-y-4 flex-1">
                      <div className="flex justify-between items-start gap-3">
                        <div className="space-y-2 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-zinc-500">#{req.id}</span>
                            <CategoryBadge category={req.category} long />
                            {!isMerchantUser && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] font-semibold text-zinc-300">
                                <Icon name="store" className="w-3 h-3" />
                                {req.store_name || "متجر AutoParts Hub"}
                              </span>
                            )}
                          </div>
                          <h3 className="font-extrabold text-lg text-white">{req.part_name}</h3>
                        </div>
                        <StatusBadge status={req.status} />
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-3">
                          <p className="text-zinc-500 mb-1">العميل</p>
                          <p className="font-semibold text-zinc-200 truncate">{req.user_name}</p>
                          <p className="text-zinc-500 truncate" dir="ltr">
                            {req.user_email}
                          </p>
                        </div>
                        <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-3">
                          <p className="text-zinc-500 mb-1">السيارة</p>
                          <p className="font-semibold text-zinc-200 truncate">
                            {req.make} {req.model}
                          </p>
                          <p className="text-zinc-500 truncate">
                            {req.year || "السنة غير محددة"} · {req.category === "salvage" ? "الحالة" : "VIN"}: {req.vin || "—"}
                          </p>
                        </div>
                      </div>

                      {req.notes && (
                        <p className="text-xs text-zinc-300 bg-white/[0.02] border border-white/[0.06] rounded-xl p-3 leading-relaxed">
                          <span className="text-zinc-500 font-semibold block mb-1">تفاصيل العميل</span>
                          {req.notes}
                        </p>
                      )}

                      <div>
                        <label className={labelCls}>الرد للعميل</label>
                        <textarea
                          rows={2}
                          placeholder="مثال: متوفرة بسعر 450 ريال / ستتوفر خلال أسبوع"
                          className={textareaCls}
                          value={replyInputs[req.id] !== undefined ? replyInputs[req.id] : req.admin_reply || ""}
                          onChange={(e) => setReplyInputs({ ...replyInputs, [req.id]: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 border-t border-white/[0.07] divide-x divide-x-reverse divide-white/[0.07]">
                      <button
                        onClick={() => handleReplyCustomRequest(req.id, "تم الرد")}
                        className="h-12 text-xs font-bold text-sky-300 hover:bg-sky-500/10 flex items-center justify-center gap-1.5 transition"
                      >
                        <Icon name="send" className="w-4 h-4" />
                        إرسال الرد
                      </button>
                      <button
                        onClick={() => handleReplyCustomRequest(req.id, "متوفرة")}
                        className="h-12 text-xs font-bold text-emerald-300 hover:bg-emerald-500/10 flex items-center justify-center gap-1.5 transition"
                      >
                        <Icon name="check" className="w-4 h-4" strokeWidth={2.4} />
                        متوفرة
                      </button>
                      <button
                        onClick={() => handleReplyCustomRequest(req.id, "غير متوفرة")}
                        className="h-12 text-xs font-bold text-red-300 hover:bg-red-500/10 flex items-center justify-center gap-1.5 transition"
                      >
                        <Icon name="ban" className="w-4 h-4" />
                        غير متوفرة
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* =================== 7. Inventory =================== */}
        {activeTab === "inventory" && (user.role === "admin" || isMerchantUser) && (
          <div className="aph-in">
            <SectionHeader
              icon="box"
              title={isMerchantUser ? "قطع محلي" : "إدارة المخزن"}
              subtitle={
                isMerchantUser
                  ? `${parts.length} قطعة معروضة باسم محلك · عمولة المنصة ${merchant?.commission_rate ?? 0}٪ تنخصم من السعر`
                  : `${parts.length} قطعة مسجلة`
              }
            />
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <div className={`${panelCls} p-6 lg:sticky lg:top-36`}>
                <div className="flex items-center justify-between mb-5">
                  <h3 className="font-extrabold text-white">{isEditing ? "تعديل القطعة" : "إضافة قطعة جديدة"}</h3>
                  {isEditing && (
                    <span className="text-[11px] font-bold text-orange-300 bg-orange-500/10 rounded-full px-2.5 py-1">#{partForm.id}</span>
                  )}
                </div>

                <form onSubmit={handleSavePart} className="space-y-4">
                  <div>
                    <label className={labelCls}>القسم</label>
                    <div className="grid grid-cols-2 gap-2">
                      {(["parts", "salvage"] as const).map((c) => (
                        <button
                          type="button"
                          key={c}
                          onClick={() => setPartForm({ ...partForm, category: c })}
                          className={`h-11 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition ${
                            partForm.category === c
                              ? c === "parts"
                                ? "border-sky-500/60 bg-sky-500/10 text-sky-200"
                                : "border-lime-500/60 bg-lime-500/10 text-lime-200"
                              : "border-white/10 text-zinc-400 hover:border-white/20"
                          }`}
                        >
                          <Icon name={c === "parts" ? "wrench" : "car"} className="w-4 h-4" />
                          {c === "parts" ? "قطع غيار" : "تشاليح"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className={labelCls}>اسم القطعة</label>
                    <input
                      type="text"
                      required
                      className={inputCls}
                      value={partForm.part_name}
                      onChange={(e) => setPartForm({ ...partForm, part_name: e.target.value })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>الشركة</label>
                      <input
                        type="text"
                        required
                        className={inputCls}
                        value={partForm.make}
                        onChange={(e) => setPartForm({ ...partForm, make: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>الموديل</label>
                      <input
                        type="text"
                        required
                        className={inputCls}
                        value={partForm.model}
                        onChange={(e) => setPartForm({ ...partForm, model: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>السنة</label>
                      <input
                        type="number"
                        className={inputCls}
                        value={partForm.year}
                        onChange={(e) => setPartForm({ ...partForm, year: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>{isMerchantUser ? "سعر البيع للعميل (ر.س)" : "السعر (ر.س)"}</label>
                      <input
                        type="number"
                        required
                        className={inputCls}
                        value={partForm.price}
                        onChange={(e) => setPartForm({ ...partForm, price: e.target.value })}
                      />
                    </div>
                  </div>
                  {isMerchantUser && merchant && Number(partForm.price) > 0 && (
                    <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-xs space-y-1.5">
                      {(() => {
                        const c = previewCommission(Number(partForm.price), merchant.commission_rate);
                        return (
                          <>
                            <div className="flex justify-between text-zinc-400">
                              <span>العميل يدفع</span>
                              <span className="font-bold text-zinc-200">{fmt(Number(partForm.price))} ر.س</span>
                            </div>
                            <div className="flex justify-between text-orange-300">
                              <span>عمولة المنصة ({merchant.commission_rate}٪)</span>
                              <span className="font-bold">−{fmt(c.commission)} ر.س</span>
                            </div>
                            <div className="flex justify-between text-emerald-300 border-t border-white/[0.06] pt-1.5">
                              <span className="font-bold">صافي لك</span>
                              <span className="font-black">{fmt(c.net)} ر.س</span>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}
                  <div>
                    <label className={labelCls}>{partForm.category === "salvage" ? "حالة القطعة" : "رقم الهيكل (VIN)"}</label>
                    <input
                      type="text"
                      placeholder={partForm.category === "salvage" ? "ممتازة، بها خدش بسيط، شبه جديدة..." : ""}
                      className={inputCls}
                      value={partForm.vin}
                      onChange={(e) => setPartForm({ ...partForm, vin: e.target.value })}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className={`${labelCls} mb-0`}>صورة القطعة</label>
                      <label
                        className={`text-[11px] font-bold text-orange-300 hover:text-orange-200 cursor-pointer inline-flex items-center gap-1 ${
                          uploadingImage ? "opacity-50 pointer-events-none" : ""
                        }`}
                      >
                        {uploadingImage ? <Icon name="spinner" className="w-3.5 h-3.5 animate-spin" /> : <Icon name="upload" className="w-3.5 h-3.5" />}
                        رفع من الجهاز
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            if (f) handleUploadPartImage(f);
                          }}
                        />
                      </label>
                    </div>
                    <input
                      type="text"
                      placeholder="https://... أو ارفع صورة"
                      dir="ltr"
                      className={`${inputCls} text-left`}
                      value={partForm.image_url}
                      onChange={(e) => setPartForm({ ...partForm, image_url: e.target.value })}
                    />
                    {partForm.image_url && (
                      <div className="mt-3 aspect-[16/9] rounded-xl overflow-hidden border border-white/10 bg-[#0D1014]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={partForm.image_url} alt="معاينة" className="w-full h-full object-cover" />
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button type="submit" className={`${btnPrimary} flex-1`}>
                      <Icon name={isEditing ? "check" : "plus"} className="w-4 h-4" strokeWidth={2.4} />
                      {isEditing ? "حفظ التعديلات" : isMerchantUser ? "عرض القطعة للبيع" : "إضافة للمخزن"}
                    </button>
                    {isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditing(false);
                          resetPartForm();
                        }}
                        className={`${btnGhost} h-11`}
                      >
                        إلغاء
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className={`lg:col-span-2 ${panelCls} overflow-hidden`}>
                <div className="p-4 border-b border-white/[0.07]">
                  <div className="relative">
                    <Icon name="search" className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      placeholder="ابحث في المخزن..."
                      className={`${inputCls} pr-10`}
                      value={inventorySearch}
                      onChange={(e) => setInventorySearch(e.target.value)}
                    />
                  </div>
                </div>
                {inventoryParts.length === 0 ? (
                  <div className="p-6">
                    <EmptyState icon="box" title="لا توجد قطع" hint="أضف أول قطعة من النموذج." />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-sm">
                      <thead>
                        <tr className="text-[11px] uppercase tracking-wide text-zinc-500 border-b border-white/[0.07]">
                          <th className="px-4 py-3 font-semibold">القطعة</th>
                          <th className="px-4 py-3 font-semibold">القسم</th>
                          <th className="px-4 py-3 font-semibold">الحالة / VIN</th>
                          <th className="px-4 py-3 font-semibold">السعر</th>
                          <th className="px-4 py-3 font-semibold w-24"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05]">
                        {inventoryParts.map((p) => (
                          <tr
                            key={p.id}
                            className={`transition hover:bg-white/[0.02] ${isEditing && partForm.id === p.id ? "bg-orange-500/[0.05]" : ""}`}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#0D1014] border border-white/[0.07] flex items-center justify-center shrink-0">
                                  {p.image_url ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={p.image_url} alt={p.part_name} className="w-full h-full object-cover" />
                                  ) : (
                                    <Icon name="image" className="w-4 h-4 text-zinc-700" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-zinc-100 truncate max-w-[220px]">{p.part_name}</p>
                                  <p className="text-xs text-zinc-500">
                                    {p.make} {p.model} {p.year ? `· ${p.year}` : ""}
                                  </p>
                                  {!isMerchantUser && p.store_name && (
                                    <p className="text-[11px] font-semibold text-violet-300 mt-0.5 flex items-center gap-1">
                                      <Icon name="store" className="w-3 h-3" />
                                      {p.store_name}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <CategoryBadge category={p.category} />
                            </td>
                            <td className="px-4 py-3 text-xs text-zinc-400 max-w-[160px] truncate">{p.vin || "—"}</td>
                            <td className="px-4 py-3 font-bold text-white whitespace-nowrap">
                              {fmt(p.price)} <span className="text-[11px] text-zinc-500">ر.س</span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex gap-1 justify-end">
                                <button
                                  onClick={() => {
                                    setIsEditing(true);
                                    setPartForm({
                                      id: p.id,
                                      part_name: p.part_name || "",
                                      make: p.make || "",
                                      model: p.model || "",
                                      year: p.year ? p.year.toString() : "",
                                      vin: p.vin || "",
                                      price: p.price ? p.price.toString() : "",
                                      category: p.category || "parts",
                                      image_url: p.image_url || "",
                                    });
                                    window.scrollTo({ top: 0, behavior: "smooth" });
                                  }}
                                  className="w-9 h-9 rounded-lg text-zinc-400 hover:text-sky-300 hover:bg-sky-500/10 flex items-center justify-center transition"
                                  title="تعديل"
                                >
                                  <Icon name="edit" className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeletePart(p.id)}
                                  className="w-9 h-9 rounded-lg text-zinc-400 hover:text-red-300 hover:bg-red-500/10 flex items-center justify-center transition"
                                  title="حذف"
                                >
                                  <Icon name="trash" className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* =================== Merchant: sales & profile =================== */}
        {activeTab === "merchant_sales" && isMerchantUser && merchant && <MerchantSales merchant={merchant} notify={notify} />}
        {activeTab === "merchant_profile" && isMerchantUser && merchant && (
          <MerchantProfile merchant={merchant} onUpdated={setMerchant} notify={notify} />
        )}

        {/* =================== Support =================== */}
        {activeTab === "support" && isMerchantUser && <SupportInbox notify={notify} />}
        {activeTab === "support" && user.role === "admin" && <AdminSupport notify={notify} onChanged={fetchSupportCount} />}

        {/* =================== Admin: merchants =================== */}
        {activeTab === "merchants" && user.role === "admin" && (
          <AdminMerchants merchants={adminMerchants} reload={fetchMerchantsAdmin} notify={notify} />
        )}

        {/* =================== 8. Staff =================== */}
        {activeTab === "staff" && user.role === "admin" && (
          <div className="aph-in max-w-xl mx-auto">
            <SectionHeader icon="users" title="إضافة موظف / إداري" subtitle="أنشئ حساباً للموظف للوصول إلى لوحة التحكم" />
            <div className={`${panelCls} p-6 sm:p-8`}>
              {employeeMsg && (
                <div
                  className={`mb-5 flex items-center gap-2.5 rounded-xl border p-3.5 text-sm ${
                    employeeMsg.startsWith("خطأ")
                      ? "border-red-500/30 bg-red-500/10 text-red-300"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  }`}
                >
                  <Icon name={employeeMsg.startsWith("خطأ") ? "info" : "check"} className="w-4 h-4 shrink-0" />
                  {employeeMsg}
                </div>
              )}

              <form onSubmit={handleAddEmployee} className="space-y-4">
                <div>
                  <label className={labelCls}>اسم الموظف</label>
                  <div className="relative">
                    <Icon name="user" className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      required
                      placeholder="مثال: أحمد علي"
                      className={`${inputCls} pr-10`}
                      value={employeeForm.name}
                      onChange={(e) => setEmployeeForm({ ...employeeForm, name: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>البريد الإلكتروني</label>
                  <div className="relative">
                    <Icon name="mail" className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="email"
                      required
                      placeholder="employee@autoparts.com"
                      dir="ltr"
                      className={`${inputCls} pr-10 text-right`}
                      value={employeeForm.email}
                      onChange={(e) => setEmployeeForm({ ...employeeForm, email: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>كلمة المرور</label>
                  <div className="relative">
                    <Icon name="lock" className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="password"
                      required
                      placeholder="••••••••"
                      className={`${inputCls} pr-10`}
                      value={employeeForm.password}
                      onChange={(e) => setEmployeeForm({ ...employeeForm, password: e.target.value })}
                    />
                  </div>
                </div>
                <button type="submit" className={`${btnPrimary} w-full h-12 mt-2`}>
                  <Icon name="plus" className="w-4 h-4" strokeWidth={2.4} />
                  إنشاء حساب الموظف
                </button>
              </form>
            </div>
          </div>
        )}

        {/* =================== 9. Admin orders dashboard =================== */}
        {activeTab === "orders" && user.role === "admin" && (
          <div className="aph-in">
            <SectionHeader
              icon="clipboard"
              title="إدارة الطلبات"
              subtitle="تابع طلبات العملاء وحدّث حالتها"
              actions={
                <button onClick={fetchOrdersAdmin} className={btnGhost}>
                  <Icon name="refresh" className="w-4 h-4" />
                  تحديث
                </button>
              }
            />

            {/* KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
              {[
                { label: "إجمالي الطلبات", value: fmt(orders.length), icon: "clipboard", tone: "text-zinc-200 bg-white/[0.05]" },
                { label: "بانتظار المعالجة", value: fmt(orderCounts["معلق"]), icon: "clock", tone: "text-amber-300 bg-amber-500/10" },
                { label: "قيد التوصيل", value: fmt(orderCounts["قيد التوصيل"]), icon: "truck", tone: "text-sky-300 bg-sky-500/10" },
                {
                  label: "صافي المتجر",
                  value: fmt(Math.round(storeNet * 100) / 100),
                  unit: "ر.س",
                  icon: "wallet",
                  tone: "text-emerald-300 bg-emerald-500/10",
                  hint: `إجمالي المبيعات ${fmt(Math.round(grossSales * 100) / 100)} − حصة التجار ${fmt(Math.round(merchantsShare * 100) / 100)}`,
                },
              ].map((k: { label: string; value: string; unit?: string; icon: string; tone: string; hint?: string }) => (
                <div key={k.label} className={`${panelCls} p-4 sm:p-5`}>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-zinc-500">{k.label}</p>
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${k.tone}`}>
                      <Icon name={k.icon} className="w-4 h-4" />
                    </span>
                  </div>
                  <p className="text-2xl sm:text-3xl font-black text-white mt-3">
                    {k.value} {k.unit && <span className="text-xs font-bold text-zinc-500">{k.unit}</span>}
                  </p>
                  {k.hint && <p className="text-[11px] text-zinc-500 mt-1.5 leading-relaxed">{k.hint}</p>}
                </div>
              ))}
            </div>

            {/* Filters */}
            <div className="flex flex-col lg:flex-row gap-3 mb-4">
              <div className="aph-scroll flex gap-1.5 overflow-x-auto p-1 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                {["الكل", ...ORDER_STATUSES].map((s) => {
                  const on = orderFilter === s;
                  const count = s === "الكل" ? orders.length : orderCounts[s];
                  return (
                    <button
                      key={s}
                      onClick={() => setOrderFilter(s)}
                      className={`shrink-0 h-9 px-3.5 rounded-lg text-xs font-bold flex items-center gap-2 transition ${
                        on ? "bg-white text-zinc-900" : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      {s}
                      <span className={`text-[10px] px-1.5 rounded-md ${on ? "bg-zinc-900/10" : "bg-white/[0.06]"}`}>{count}</span>
                    </button>
                  );
                })}
              </div>
              <div className="relative flex-1">
                <Icon name="search" className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  placeholder="ابحث برقم الطلب، اسم العميل، البريد أو القطعة..."
                  className={`${inputCls} pr-10`}
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                />
              </div>
            </div>

            {visibleOrders.length === 0 ? (
              <EmptyState
                icon="clipboard"
                title={orders.length === 0 ? "لا توجد طلبات حالياً" : "لا توجد طلبات مطابقة"}
                hint={orders.length === 0 ? "ستظهر طلبات العملاء هنا فور إتمامها." : "جرّب تغيير الفلتر أو كلمة البحث."}
              />
            ) : (
              <div className="space-y-3">
                {visibleOrders.map((ord) => {
                  const imgs = getOrderImages(ord);
                  return (
                    <div
                      key={ord.id}
                      className={`${panelCls} p-4 sm:p-5 flex flex-col md:flex-row gap-4 md:items-center transition hover:border-white/15`}
                    >
                      <div className="flex gap-4 flex-1 min-w-0">
                        {orderThumb(ord)}

                        <div className="flex-1 min-w-0 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-black text-white text-lg">#{ord.id}</span>
                            <StatusBadge status={ord.status} />
                            <PaymentBadge method={ord.payment_method} />
                            {imgs.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500">
                                <Icon name="image" className="w-3.5 h-3.5" />
                                {imgs.length} {imgs.length === 1 ? "صورة" : "صور"}
                              </span>
                            )}
                          </div>
                          {orderItemsList(ord, "text-sm text-zinc-200 font-medium line-clamp-2")}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
                            <span className="flex items-center gap-1.5">
                              <Icon name="user" className="w-3.5 h-3.5" />
                              <span className="text-zinc-300 font-semibold">{ord.user_name}</span>
                            </span>
                            <span className="flex items-center gap-1.5" dir="ltr">
                              {ord.user_email}
                              <Icon name="mail" className="w-3.5 h-3.5" />
                            </span>
                            {ord.created_at && (
                              <span className="flex items-center gap-1.5">
                                <Icon name="calendar" className="w-3.5 h-3.5" />
                                {formatDate(ord.created_at)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex md:flex-col items-center md:items-end justify-between gap-3 md:border-r md:border-white/[0.07] md:pr-5 md:min-w-[190px]">
                        <div className="md:text-left">
                          <p className="text-[11px] text-zinc-500">الإجمالي</p>
                          {orderTotal(ord)}
                        </div>
                        <div className="relative">
                          <select
                            value={ord.status}
                            onChange={(e) => handleUpdateOrderStatus(ord.id, e.target.value)}
                            className="appearance-none h-10 rounded-xl bg-[#0D1014] border border-white/10 pr-3 pl-9 text-xs font-bold text-zinc-100 outline-none cursor-pointer transition focus:border-orange-500/70 focus:ring-4 focus:ring-orange-500/10 hover:border-white/20"
                          >
                            <option value="معلق">⏳ معلق</option>
                            <option value="قيد التوصيل">🚚 قيد التوصيل</option>
                            <option value="مكتمل">✅ مكتمل</option>
                            <option value="ملغي">❌ ملغي</option>
                          </select>
                          <Icon
                            name="chevronLeft"
                            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 -rotate-90 text-zinc-500 pointer-events-none"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* =================== Lightbox =================== */}
      {lightbox && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" dir="rtl">
          <div className="absolute inset-0 bg-black/90 backdrop-blur-md" onClick={() => setLightbox(null)} />
          <div className="aph-in relative w-full max-w-4xl">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-bold text-white">
                {lightbox.title}
                {lightbox.images.length > 1 && (
                  <span className="text-zinc-400 font-medium mr-2">
                    ({lightbox.index + 1} / {lightbox.images.length})
                  </span>
                )}
              </p>
              <button
                onClick={() => setLightbox(null)}
                className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition"
              >
                <Icon name="x" className="w-5 h-5" />
              </button>
            </div>
            <div className="relative rounded-2xl overflow-hidden bg-black border border-white/10 flex items-center justify-center max-h-[75vh]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={lightbox.images[lightbox.index]} alt={lightbox.title} className="max-h-[75vh] w-auto max-w-full object-contain" />
              {lightbox.images.length > 1 && (
                <>
                  <button
                    onClick={() =>
                      setLightbox((l) => (l ? { ...l, index: (l.index - 1 + l.images.length) % l.images.length } : l))
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur transition"
                  >
                    <Icon name="chevronRight" className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => setLightbox((l) => (l ? { ...l, index: (l.index + 1) % l.images.length } : l))}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur transition"
                  >
                    <Icon name="chevronLeft" className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
            {lightbox.images.length > 1 && (
              <div className="aph-scroll flex gap-2 mt-3 overflow-x-auto justify-center">
                {lightbox.images.map((src, i) => (
                  <button
                    key={src + i}
                    onClick={() => setLightbox((l) => (l ? { ...l, index: i } : l))}
                    className={`w-16 h-16 shrink-0 rounded-lg overflow-hidden border-2 transition ${
                      i === lightbox.index ? "border-orange-500" : "border-transparent opacity-50 hover:opacity-100"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {user.role === "client" && <SupportWidget guest={false} notify={notify} />}
      {toastLayer}
    </div>
  );
}
