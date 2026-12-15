import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowRight,
  ChefHat,
  Coffee,
  Edit3,
  LogOut,
  Menu as MenuIcon,
  Minus,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import {
  checkAdminSession,
  fetchSharedMenu,
  loginAdmin,
  logoutAdmin,
  saveSharedMenu,
} from "./lib/menu-api";
import { supabase } from "./lib/supabase";
import type { CartLine, Category, MenuData, MenuItem } from "./lib/types";

const ORDER_ID_KEY = "runway-cafe-order-counter";
const TABLE_KEY = "runway-cafe-selected-table";
const TABLES = Array.from({ length: 10 }, (_, index) => `T${String(index + 1).padStart(2, "0")}`);

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);

function getNextOrderId() {
  let nextNumber = 1;
  try {
    const savedNumber = Number(localStorage.getItem(ORDER_ID_KEY));
    if (Number.isInteger(savedNumber) && savedNumber >= 1) nextNumber = savedNumber + 1;
    localStorage.setItem(ORDER_ID_KEY, String(nextNumber));
  } catch {
    nextNumber = 1;
  }
  return `RC${String(nextNumber).padStart(3, "0")}`;
}

function getUrlTable() {
  const table = new URLSearchParams(window.location.search).get("table")?.trim().toUpperCase() ?? "";
  return TABLES.includes(table) ? table : "";
}

function getSessionTable() {
  const table = sessionStorage.getItem(TABLE_KEY)?.trim().toUpperCase() ?? "";
  return TABLES.includes(table) ? table : "";
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <a className={`brand ${compact ? "brand-compact" : ""}`} href="/">
      <span className="brand-mark"><span>R</span></span>
      <span className="brand-copy">
        <strong>RUNWAY</strong>
        <small>CAFE · EST. 2024</small>
      </span>
    </a>
  );
}

export default function App() {
  const [data, setData] = useState<MenuData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const path = window.location.pathname.replace(/\/+$/, "") || "/";

  const refreshMenu = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const next = await fetchSharedMenu();
      setData(next);
      return next;
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "The shared menu could not be loaded.");
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  const updateMenu = useCallback(async (next: MenuData) => {
    const saved = await saveSharedMenu(next);
    setData(saved);
    setLoadError("");
    return saved;
  }, []);

  useEffect(() => {
    refreshMenu().catch(() => undefined);
  }, [refreshMenu]);

  useEffect(() => {
    const channel = supabase
      .channel("menu-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "categories" },
        () => refreshMenu().catch(() => undefined),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "menu_items" },
        () => refreshMenu().catch(() => undefined),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refreshMenu]);

  if (path === "/admin") {
    return (
      <AdminApp
        data={data}
        loading={loading}
        loadError={loadError}
        refreshMenu={refreshMenu}
        updateMenu={updateMenu}
      />
    );
  }
  return (
    <CustomerApp
      data={data}
      loading={loading}
      loadError={loadError}
      refreshMenu={refreshMenu}
    />
  );
}

function CustomerApp({
  data,
  loading,
  loadError,
  refreshMenu,
}: {
  data: MenuData | null;
  loading: boolean;
  loadError: string;
  refreshMenu: () => Promise<MenuData>;
}) {
  const urlTable = getUrlTable();
  const [tableNumber, setTableNumber] = useState(urlTable || getSessionTable());
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [orderError, setOrderError] = useState("");
  const [validating, setValidating] = useState(false);

  useEffect(() => {
    if (tableNumber) sessionStorage.setItem(TABLE_KEY, tableNumber);
  }, [tableNumber]);

  const filteredItems = useMemo(() => {
    if (!data) return [];
    const query = search.trim().toLowerCase();
    return data.items.filter((item) => {
      const categoryMatches = selectedCategory === "all" || item.category_id === selectedCategory;
      const searchMatches =
        !query ||
        `${item.name} ${item.description} ${data.categories.find((category) => category.id === item.category_id)?.name ?? ""}`
          .toLowerCase()
          .includes(query);
      return categoryMatches && searchMatches;
    });
  }, [data, search, selectedCategory]);

  const totalQuantity = cart.reduce((sum, line) => {
    const currentItem = data?.items.find((item) => item.id === line.item.id);
    return currentItem?.is_available ? sum + line.quantity : sum;
  }, 0);
  const total = cart.reduce((sum, line) => {
    const currentItem = data?.items.find((item) => item.id === line.item.id);
    return currentItem?.is_available ? sum + currentItem.price * line.quantity : sum;
  }, 0);

  function selectTable(table: string) {
    setTableNumber(table);
  }

  function changeQuantity(item: MenuItem, change: number) {
    if (!item.is_available) return;
    setCart((current) => {
      const existing = current.find((line) => line.item.id === item.id);
      if (!existing && change > 0) return [...current, { item, quantity: 1 }];
      return current
        .map((line) => (line.item.id === item.id ? { ...line, quantity: line.quantity + change } : line))
        .filter((line) => line.quantity > 0);
    });
  }

  async function openWhatsApp() {
    setOrderError("");
    setValidating(true);
    try {
      const latest = await refreshMenu();
      const currentLines = cart
        .map((line) => {
          const currentItem = latest.items.find((item) => item.id === line.item.id);
          return currentItem?.is_available
            ? { item: currentItem, quantity: line.quantity }
            : null;
        })
        .filter((line): line is CartLine => Boolean(line));

      if (!tableNumber || currentLines.length === 0) {
        throw new Error("An item in your cart is no longer available. Please update your cart.");
      }
      if (currentLines.length !== cart.length) {
        throw new Error("An item in your cart is no longer available. Please update your cart.");
      }

      const currentTotal = currentLines.reduce(
        (sum, line) => sum + line.item.price * line.quantity,
        0,
      );
      const orderId = getNextOrderId();
      const message = [
        "🍽️ *RUNWAY CAFE – ORDER SUMMARY*",
        "",
        `🪑 *Table:* ${tableNumber}`,
        `🧾 *Order ID:* ${orderId}`,
        "",
        "*Your Order:*",
        "",
        ...currentLines.flatMap((line, index) => [
          `${index + 1}. ${line.item.name}`,
          `${line.quantity} × ${money(line.item.price)} = ${money(line.item.price * line.quantity)}`,
        ]),
        "━━━━━━━━━━━━━━",
        `*TOTAL: ${money(currentTotal)}*`,
        "━━━━━━━━━━━━━━",
        "",
        "📝 *Special Instructions:*",
        instructions.trim() || "None",
        "",
        "Thank you for choosing *Runway Cafe!* ☕",
      ].join("\n");
      window.location.assign(`https://wa.me/918289842739?text=${encodeURIComponent(message)}`);
    } catch (error) {
      setOrderError(error instanceof Error ? error.message : "The latest menu could not be checked.");
    } finally {
      setValidating(false);
    }
  }

  if (!tableNumber) {
    return (
      <main className="table-welcome">
        <div className="table-welcome-brand"><Brand /></div>
        <section className="table-selector">
          <span className="eyebrow muted">WELCOME TO RUNWAY CAFE</span>
          <h1>Which table are you seated at?</h1>
          <p>Select your table to open the digital menu.</p>
          <div className="table-grid">
            {TABLES.map((table) => (
              <button key={table} onClick={() => selectTable(table)}>
                <span>TABLE</span>
                <strong>{table.replace("T", "")}</strong>
              </button>
            ))}
          </div>
          <small>Tip: Scan your table QR code to select it automatically.</small>
        </section>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="table-welcome">
        <div className="table-welcome-brand"><Brand /></div>
        <section className="table-selector">
          {loading ? <div className="loading-state"><span className="spinner" /> Loading shared menu…</div> :
            <div className="alert alert-error">{loadError || "The shared menu could not be loaded."}</div>}
        </section>
      </main>
    );
  }

  return (
    <div className="customer-app">
      <header className="site-header">
        <Brand />
        <div className="header-right">
          <button className="table-pill table-change" onClick={() => setTableNumber("")}>
            <span className="table-dot" /> TABLE <strong>{tableNumber}</strong>
          </button>
          <button className="cart-button" onClick={() => setCartOpen(true)} aria-label="Open cart">
            <ShoppingBag size={18} /><span>Cart</span>
            {totalQuantity > 0 && <b>{totalQuantity}</b>}
          </button>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-photo" />
          <div className="hero-content">
            <span className="eyebrow"><span /> GOOD FOOD, GOOD COMPANY</span>
            <h1>Welcome to<br /><em>Runway Cafe.</em></h1>
            <p>A little pause in your day, made delicious.</p>
            <a className="hero-link" href="#menu">EXPLORE THE MENU <ArrowRight size={15} /></a>
          </div>
          <div className="hero-caption"><span>TABLE {tableNumber}</span><i /> MADE FRESH, JUST FOR YOU</div>
        </section>

        <section className="menu-section" id="menu">
          <div className="section-heading">
            <div><span className="eyebrow muted">THOUGHTFULLY MADE</span><h2>Find your <em>favourite.</em></h2></div>
            <p>Made with care. Best enjoyed right here.</p>
          </div>
          <div className="menu-controls">
            <div className="category-list">
              <button className={selectedCategory === "all" ? "category-chip active" : "category-chip"} onClick={() => setSelectedCategory("all")}>All</button>
              {data.categories.map((category) => (
                <button key={category.id} className={selectedCategory === category.id ? "category-chip active" : "category-chip"} onClick={() => setSelectedCategory(category.id)}>{category.name}</button>
              ))}
            </div>
            <label className="search-field"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find something lovely" /></label>
          </div>
          {filteredItems.length === 0 ? (
            <div className="empty-state"><Coffee size={24} /><strong>No dishes found</strong><span>Try another category or search.</span></div>
          ) : (
            <div className="menu-grid">
              {filteredItems.map((item, index) => {
                const line = cart.find((entry) => entry.item.id === item.id);
                const category = data.categories.find((entry) => entry.id === item.category_id);
                return (
                  <article className={`menu-card ${!item.is_available ? "unavailable-card" : ""}`} key={item.id}>
                    <div className="food-photo">
                      {item.image_url ? <img src={item.image_url} alt={item.name} loading="lazy" /> : <div className="image-placeholder"><ChefHat size={28} /></div>}
                      <span className="food-number">{String(index + 1).padStart(2, "0")}</span>
                      {item.is_available ? <span className="food-tag">{category?.name ?? "KITCHEN"}</span> : <span className="sold-tag">CURRENTLY UNAVAILABLE</span>}
                    </div>
                    <div className="food-details">
                      <div className="food-title-row"><h3>{item.name}</h3><span className="food-price">{money(item.price)}</span></div>
                      <p>{item.description}</p>
                      <div className="food-bottom">
                        <span className="fresh-note"><span /> MADE WITH CARE</span>
                        {item.is_available ? (
                          line ? (
                            <div className="quantity-control">
                              <button onClick={() => changeQuantity(item, -1)} aria-label={`Remove one ${item.name}`}><Minus size={14} /></button>
                              <span>{line.quantity}</span>
                              <button onClick={() => changeQuantity(item, 1)} aria-label={`Add one ${item.name}`}><Plus size={14} /></button>
                            </div>
                          ) : (
                            <button className="add-button" onClick={() => changeQuantity(item, 1)}>ADD <Plus size={14} /></button>
                          )
                        ) : <button className="add-button disabled" disabled>UNAVAILABLE</button>}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="site-footer"><Brand compact /><span>© {new Date().getFullYear()} Runway Cafe</span><a href="/admin">ADMIN</a></footer>

      {cartOpen && (
        <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setCartOpen(false); }}>
          <aside className="cart-panel">
            <div className="panel-heading"><div><span className="eyebrow muted">YOUR SELECTION</span><h2>Your cart <em>({totalQuantity})</em></h2></div><button className="icon-button" onClick={() => setCartOpen(false)}><X /></button></div>
            {cart.length === 0 ? (
              <div className="empty-cart"><ShoppingBag size={28} /><strong>Your cart is empty.</strong><span>Add something delicious from the menu.</span><button className="dark-button" onClick={() => setCartOpen(false)}>BACK TO MENU</button></div>
            ) : (
              <>
                <div className="cart-lines">
                  {cart.map(({ item, quantity }) => {
                    const currentItem = data.items.find((entry) => entry.id === item.id);
                    if (!currentItem?.is_available) return null;
                    return (
                      <div className="cart-line" key={item.id}>
                        {currentItem.image_url ? <img src={currentItem.image_url} alt="" /> : <div className="cart-placeholder"><ChefHat /></div>}
                        <div className="cart-line-info"><strong>{currentItem.name}</strong><span>{money(currentItem.price)} each</span><div className="cart-quantity"><button onClick={() => changeQuantity(currentItem, -1)}><Minus size={12} /></button><span>{quantity}</span><button onClick={() => changeQuantity(currentItem, 1)}><Plus size={12} /></button></div></div>
                        <strong className="line-total">{money(currentItem.price * quantity)}</strong>
                      </div>
                    );
                  })}
                </div>
                <div className="cart-summary"><div><span>Total amount</span><strong>{money(total)}</strong></div></div>
                <button className="checkout-button" onClick={() => { setCartOpen(false); setCheckoutOpen(true); }}>CONTINUE TO CHECKOUT <ArrowRight size={16} /></button>
              </>
            )}
          </aside>
        </div>
      )}

      {checkoutOpen && (
        <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setCheckoutOpen(false); }}>
          <section className="checkout-panel" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
            <div className="panel-heading"><div><span className="eyebrow muted">ORDER REVIEW</span><h2 id="checkout-title">Review your <em>order.</em></h2><p className="checkout-subtitle">Check the details before sending your order.</p></div><button className="icon-button" aria-label="Close order review" onClick={() => setCheckoutOpen(false)}><X /></button></div>
            <div className="checkout-table"><div><span>TABLE</span><strong>{tableNumber}</strong></div><small>Selected for this ordering session</small></div>
            <div className="checkout-section-title"><span>YOUR ITEMS</span><small>{cart.reduce((count, line) => count + line.quantity, 0)} items</small></div>
            <div className="checkout-items">
              {cart.map(({ item, quantity }) => {
                const currentItem = data.items.find((entry) => entry.id === item.id);
                if (!currentItem?.is_available) return null;
                return <div key={item.id}><span>{currentItem.name} <i>× {quantity} · {money(currentItem.price)} each</i></span><strong>{money(currentItem.price * quantity)}</strong></div>;
              })}
            </div>
            <div className="checkout-total"><div><span>Total amount</span><small>Taxes included</small></div><strong>{money(total)}</strong></div>
            <label className="instruction-label" htmlFor="instructions">SPECIAL INSTRUCTIONS <span>OPTIONAL</span></label>
            <textarea id="instructions" value={instructions} maxLength={1000} onChange={(event) => setInstructions(event.target.value)} placeholder="Allergies, no onions, extra napkins…" />
            <div className="checkout-help"><ShoppingBag size={16} /><span>WhatsApp will open with your order. Press <strong>SEND</strong> to submit it; staff will confirm it shortly.</span></div>
            {orderError && <div className="alert alert-error">{orderError}</div>}
            <button className="checkout-button whatsapp-button" onClick={() => void openWhatsApp()} disabled={cart.length === 0 || validating}>
              {validating ? "CHECKING LATEST MENU…" : <>PLACE ORDER ON WHATSAPP <ArrowRight size={16} /></>}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

function AdminApp({
  data,
  loading,
  loadError,
  refreshMenu,
  updateMenu,
}: {
  data: MenuData | null;
  loading: boolean;
  loadError: string;
  refreshMenu: () => Promise<MenuData>;
  updateMenu: (data: MenuData) => Promise<MenuData>;
}) {
  const [authStatus, setAuthStatus] = useState<"checking" | "authenticated" | "unauthenticated">("checking");
  const [tab, setTab] = useState<"overview" | "menu" | "categories">("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    checkAdminSession()
      .then((authenticated) => setAuthStatus(authenticated ? "authenticated" : "unauthenticated"))
      .catch(() => setAuthStatus("unauthenticated"));
  }, []);

  async function login(password: string) {
    await loginAdmin(password);
    setAuthStatus("authenticated");
  }

  async function saveData(next: MenuData) {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await updateMenu(next);
      setNotice("Shared menu saved to Supabase.");
      return true;
    } catch (saveError) {
      setError(getErrorMessage(saveError, "The menu could not be saved."));
      if (saveError instanceof Error && /changed/i.test(saveError.message)) {
        refreshMenu().catch(() => undefined);
      }

      return false;
    } finally {
      setBusy(false);
    }
  }

  function getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message;
    if (
      error &&
      typeof error === "object" &&
      "message" in error &&
      typeof error.message === "string"
    ) {
      return error.message;
    }
    return fallback;
  }

  const nav = [
    { id: "overview" as const, label: "Overview", icon: <Settings size={17} /> },
    { id: "menu" as const, label: "Menu items", icon: <Coffee size={17} /> },
    { id: "categories" as const, label: "Categories", icon: <MenuIcon size={17} /> },
  ];

  async function logout() {
    await logoutAdmin();
    setAuthStatus("unauthenticated");
  }

  if (authStatus === "checking") {
    return <div className="loading-state"><span className="spinner" /> Checking admin session…</div>;
  }
  if (authStatus === "unauthenticated") {
    return <AdminLogin onLogin={login} />;
  }
  if (!data) {
    return (
      <main className="login-page">
        {loading ? <div className="loading-state"><span className="spinner" /> Loading shared menu…</div> :
          <div className="alert alert-error">{loadError || "The shared menu could not be loaded."}</div>}
      </main>
    );
  }

  return (
    <div className="admin-layout">
      <aside className={`admin-sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="admin-brand-row"><Brand compact /><button className="sidebar-close" onClick={() => setSidebarOpen(false)}><X /></button></div>
        <span className="admin-nav-label">WORKSPACE</span>
        <nav>
          {nav.map((item) => (
            <button key={item.id} className={tab === item.id ? "admin-nav-item active" : "admin-nav-item"} onClick={() => { setTab(item.id); setSidebarOpen(false); }}>
              {item.icon}<span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom"><a href="/" className="view-site"><ArrowRight size={16} /> View customer menu</a><button onClick={logout} className="logout-button"><LogOut size={16} /> Sign out</button></div>
      </aside>
      <div className={`admin-main ${sidebarOpen ? "admin-shaded" : ""}`}>
        <header className="admin-header"><button className="mobile-menu" onClick={() => setSidebarOpen(true)}><MenuIcon /></button><div><span className="eyebrow muted">RUNWAY CAFE / ADMIN</span><h1>{nav.find((item) => item.id === tab)?.label}</h1></div></header>
        <main className="admin-content">
          {notice && <div className="alert alert-success">{notice}</div>}
          {error && <div className="alert alert-error">{error}</div>}
          {busy && <div className="saving-indicator"><span className="spinner" /> Saving shared menu…</div>}
          {tab === "overview" && <AdminOverview data={data} />}
          {tab === "menu" && <AdminMenu data={data} busy={busy} saveData={saveData} onEdit={setEditingItem} />}
          {tab === "categories" && <AdminCategories data={data} busy={busy} saveData={saveData} />}
        </main>
      </div>
      {editingItem !== undefined && (
        <MenuItemModal
          item={editingItem}
          categories={data.categories}
          onClose={() => setEditingItem(undefined)}
          onSave={async (item) => {
            const items = editingItem
              ? data.items.map((entry) => entry.id === item.id ? item : entry)
              : [...data.items, item];
            const saved = await saveData({ ...data, items });
            if (saved) setEditingItem(undefined);
          }}
        />
      )}
    </div>
  );
}

function AdminLogin({ onLogin }: { onLogin: (password: string) => Promise<void> }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onLogin(value);
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Admin login failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-page">
      <Brand />
      <form className="login-card" onSubmit={submit}>
        <span className="eyebrow muted">STAFF ACCESS</span>
        <h1>Admin sign in</h1>
        <p>Sign in with the password for 369amalkb@gmail.com.</p>
        <label>PASSWORD<input type="password" value={value} onChange={(event) => setValue(event.target.value)} autoFocus /></label>
        {error && <div className="alert alert-error">{error}</div>}
        <button className="dark-button" type="submit" disabled={busy}>{busy ? "SIGNING IN…" : <>SIGN IN <ArrowRight size={15} /></>}</button>
        <a className="login-back" href="/">← Back to the menu</a>
      </form>
      <small className="login-footnote">Admin password and session are verified by Supabase.</small>
    </main>
  );
}

function AdminOverview({ data }: { data: MenuData }) {
  const available = data.items.filter((item) => item.is_available).length;
  return (
    <div className="overview-page">
      <div className="admin-welcome"><div><span className="eyebrow muted">RUNWAY CAFE MENU</span><h2>Manage your <em>menu.</em></h2><p>Changes are saved to the shared Supabase database.</p></div></div>
      <div className="stat-grid">
        <StatCard label="Total menu items" value={data.items.length.toString()} />
        <StatCard label="Available items" value={available.toString()} />
        <StatCard label="Unavailable items" value={(data.items.length - available).toString()} />
        <StatCard label="Food categories" value={data.categories.length.toString()} />
      </div>
      <div className="admin-note"><Settings size={16} /><span><strong>Supabase shared menu:</strong> menu changes are stored in the database and synchronized across devices.</span></div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return <article className="stat-card"><span>{label}</span><strong>{value}</strong></article>;
}

function AdminMenu({ data, busy, saveData, onEdit }: {
  data: MenuData;
  busy: boolean;
  saveData: (data: MenuData) => Promise<boolean>;
  onEdit: (item: MenuItem | null) => void;
}) {
  async function toggle(item: MenuItem) {
    await saveData({ ...data, items: data.items.map((entry) => entry.id === item.id ? { ...entry, is_available: !entry.is_available } : entry) });
  }
  async function remove(item: MenuItem) {
    if (!window.confirm(`Delete "${item.name}"?`)) return;
    await saveData({ ...data, items: data.items.filter((entry) => entry.id !== item.id) });
  }
  return (
    <section className="admin-card">
      <div className="admin-card-heading"><div><span className="eyebrow muted">FOOD MENU</span><h3>Menu items</h3></div><button className="admin-primary" disabled={busy} onClick={() => onEdit(null)}><Plus size={15} /> ADD ITEM</button></div>
      <div className="menu-admin-list">
        {data.items.map((item) => {
          const category = data.categories.find((entry) => entry.id === item.category_id);
          return (
            <article className="menu-admin-row" key={item.id}>
              {item.image_url ? <img src={item.image_url} alt="" /> : <div className="menu-admin-placeholder"><ChefHat /></div>}
              <div className="menu-admin-info"><strong>{item.name}</strong><span>{category?.name ?? "Uncategorised"} · {money(item.price)}</span><small>{item.description}</small></div>
              <button className={item.is_available ? "availability-toggle available" : "availability-toggle"} disabled={busy} onClick={() => void toggle(item)}><i />{item.is_available ? "AVAILABLE" : "UNAVAILABLE"}</button>
              <div className="row-actions"><button disabled={busy} onClick={() => onEdit(item)} aria-label={`Edit ${item.name}`}><Edit3 size={15} /><span>Edit</span></button><button disabled={busy} className="delete-action" onClick={() => void remove(item)} aria-label={`Delete ${item.name}`}><Trash2 size={15} /><span>Delete</span></button></div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function AdminCategories({ data, busy, saveData }: {
  data: MenuData;
  busy: boolean;
  saveData: (data: MenuData) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  async function add(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const saved = await saveData({
      ...data,
      categories: [...data.categories, { id: crypto.randomUUID(), name: trimmed, display_order: data.categories.length + 1 }],
    });
    if (saved) setName("");
  }
  async function rename(category: Category) {
    const next = window.prompt("Category name", category.name)?.trim();
    if (!next) return;
    await saveData({ ...data, categories: data.categories.map((entry) => entry.id === category.id ? { ...entry, name: next } : entry) });
  }
  async function move(category: Category, direction: -1 | 1) {
    const ordered = [...data.categories].sort((a, b) => a.display_order - b.display_order);
    const index = ordered.findIndex((entry) => entry.id === category.id);
    const target = ordered[index + direction];
    if (!target) return;
    await saveData({
      ...data,
      categories: data.categories.map((entry) =>
        entry.id === category.id
          ? { ...entry, display_order: target.display_order }
          : entry.id === target.id
            ? { ...entry, display_order: category.display_order }
            : entry,
      ),
    });
  }
  async function remove(category: Category) {
    const used = data.items.filter((item) => item.category_id === category.id).length;
    if (used) {
      window.alert(`Move or delete the ${used} item${used === 1 ? "" : "s"} in this category first.`);
      return;
    }
    if (!window.confirm(`Delete "${category.name}"?`)) return;
    await saveData({ ...data, categories: data.categories.filter((entry) => entry.id !== category.id) });
  }
  return (
    <section className="admin-card category-admin">
      <div className="admin-card-heading"><div><span className="eyebrow muted">MENU SECTIONS</span><h3>Categories</h3></div></div>
      <div className="category-admin-list">
        {[...data.categories].sort((a, b) => a.display_order - b.display_order).map((category, index) => (
          <div className="category-admin-row" key={category.id}>
            <span>{String(index + 1).padStart(2, "0")}</span><strong>{category.name}</strong>
            <div className="category-actions"><button disabled={busy || index === 0} onClick={() => void move(category, -1)} aria-label={`Move ${category.name} up`}>↑</button><button disabled={busy || index === data.categories.length - 1} onClick={() => void move(category, 1)} aria-label={`Move ${category.name} down`}>↓</button><button disabled={busy} onClick={() => void rename(category)}><Edit3 size={13} /><span>Rename</span></button><button disabled={busy} onClick={() => void remove(category)} aria-label={`Delete ${category.name}`}><Trash2 size={14} /></button></div>
          </div>
        ))}
      </div>
      <form className="add-category-form" onSubmit={(event) => void add(event)}><label>Add a category</label><div><input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Morning favourites" required /><button className="admin-primary" disabled={busy}><Plus size={15} /> ADD CATEGORY</button></div></form>
    </section>
  );
}

function MenuItemModal({ item, categories, onClose, onSave }: {
  item: MenuItem | null;
  categories: Category[];
  onClose: () => void;
  onSave: (item: MenuItem) => Promise<void>;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [price, setPrice] = useState(item ? String(item.price) : "");
  const [categoryId, setCategoryId] = useState(item?.category_id ?? categories[0]?.id ?? "");
  const [imageUrl, setImageUrl] = useState(item?.image_url ?? "");
  const [available, setAvailable] = useState(item?.is_available ?? true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsedPrice = Number(price);
    if (!name.trim() || !categoryId || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError("Enter a name, category and valid non-negative price.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({
        id: item?.id ?? crypto.randomUUID(),
        name: name.trim(),
        description: description.trim(),
        price: parsedPrice,
        image_url: imageUrl.trim() || null,
        category_id: categoryId,
        is_available: available,
        featured: item?.featured ?? false,
      });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The item could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="overlay modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form className="editor-modal" onSubmit={submit}>
        <div className="panel-heading"><div><span className="eyebrow muted">{item ? "EDIT ITEM" : "NEW ITEM"}</span><h2>{item ? "Update food item" : "Add food item"}</h2></div><button type="button" className="icon-button" onClick={onClose}><X /></button></div>
        <label>Food name<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
        <label>Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <div className="form-two-col"><label>Price (₹)<input type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required /></label><label>Category<select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label></div>
        <label>Image URL<input value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://..." /><small>Use a public image URL for the shared menu.</small></label>
        <label className="switch-label"><input type="checkbox" checked={available} onChange={(event) => setAvailable(event.target.checked)} /><span><strong>Available to order</strong><small>Unavailable items cannot be added to the customer cart.</small></span></label>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="modal-actions"><button type="button" className="admin-outline" disabled={saving} onClick={onClose}>CANCEL</button><button className="admin-primary" type="submit" disabled={saving}>{saving ? "SAVING…" : item ? "SAVE CHANGES" : "ADD ITEM"}</button></div>
      </form>
    </div>
  );
}
