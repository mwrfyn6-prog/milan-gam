(function () {
  const config = window.MILAN_SUPABASE_CONFIG;
  const supabaseFactory = window.supabase && window.supabase.createClient;
  const hasSupabaseConfig =
    config &&
    config.url &&
    config.anonKey &&
    !config.url.includes("YOUR_PROJECT");
  const supabaseClient =
    hasSupabaseConfig && supabaseFactory
      ? supabaseFactory(config.url, config.anonKey)
      : null;
  const supabaseSetupMessage = !hasSupabaseConfig
    ? "إعدادات Supabase غير مكتملة في supabase-config.js."
    : !supabaseFactory
      ? "تعذّر تحميل مكتبة Supabase. تحقق من اتصال الإنترنت ثم حدّث الصفحة."
      : "تعذّر تهيئة اتصال Supabase.";
  const imageBucket = "milan-shop-images";
  const shopHeaderText = document.querySelector("#shop-header-text");
  const shopStatus = document.querySelector("#shop-status");
  const productGrid = document.querySelector("#shop-product-grid");
  const emptyState = document.querySelector("#shop-empty");
  const loginButton = document.querySelector("#shop-login");
  const logoutButton = document.querySelector("#shop-logout");
  const accountAvatar = document.querySelector("#shop-account-avatar");
  const accountImage = document.querySelector("#shop-account-image");
  const accountFallback = document.querySelector("#shop-account-fallback");
  const adminButton = document.querySelector("#shop-admin-open");
  const adminDialog = document.querySelector("#shop-admin-dialog");
  const settingsDialog = document.querySelector("#shop-settings-dialog");
  const productsDialog = document.querySelector("#shop-products-dialog");
  const ordersDialog = document.querySelector("#shop-orders-dialog");
  const messagesDialog = document.querySelector("#shop-messages-dialog");
  const messagesList = document.querySelector("#shop-message-list");
  const messagesStatus = document.querySelector("#shop-messages-status");
  const infoDialog = document.querySelector("#shop-info-dialog");
  const productDialog = document.querySelector("#shop-product-dialog");
  const cartButton = document.querySelector("#shop-cart-open");
  const cartCount = document.querySelector("#shop-cart-count");
  const cartDialog = document.querySelector("#shop-cart-dialog");
  const cartItems = document.querySelector("#shop-cart-items");
  const cartTotal = document.querySelector("#shop-cart-total");
  const cartCheckout = document.querySelector("#shop-cart-checkout");
  const productDetailDialog = document.querySelector("#shop-product-detail-dialog");
  const detailImage = document.querySelector("#shop-detail-image");
  const detailImageFallback = document.querySelector("#shop-detail-image-fallback");
  const detailName = document.querySelector("#shop-detail-name");
  const detailPrice = document.querySelector("#shop-detail-price");
  const detailQuantity = document.querySelector("#shop-detail-quantity");
  const detailDescription = document.querySelector("#shop-detail-description");
  const detailOrderButton = document.querySelector("#shop-detail-order");
  const orderDialog = document.querySelector("#shop-order-dialog");
  const orderForm = document.querySelector("#shop-order-form");
  const orderName = document.querySelector("#shop-order-name");
  const orderLoginPrompt = document.querySelector("#shop-order-login-prompt");
  const orderPhone = document.querySelector("#shop-order-phone");
  const orderSummary = document.querySelector("#shop-order-summary");
  const orderSubmit = document.querySelector("#shop-order-submit");
  const orderStatus = document.querySelector("#shop-order-status");
  const orderSuccessDialog = document.querySelector("#shop-order-success");
  const settingsForm = document.querySelector("#shop-settings-form");
  const productForm = document.querySelector("#shop-product-form");
  const settingsStatus = document.querySelector("#shop-settings-status");
  const productsStatus = document.querySelector("#shop-products-status");
  const productStatus = document.querySelector("#shop-product-status");
  const manageList = document.querySelector("#shop-manage-list");
  const productName = document.querySelector("#shop-product-name");
  const productPrice = document.querySelector("#shop-product-price");
  const productQuantity = document.querySelector("#shop-product-quantity");
  const productImage = document.querySelector("#shop-product-image");
  const productDescription = document.querySelector("#shop-product-description");
  const productDialogTitle = document.querySelector("#shop-product-dialog-title");
  const whatsappLink = document.querySelector("#shop-whatsapp");
  const phoneLink = document.querySelector("#shop-phone");
  const ordersList = document.querySelector("#shop-orders-list");
  const ordersStatus = document.querySelector("#shop-orders-status");
  const ordersRefresh = document.querySelector("#shop-orders-refresh");

  let currentSession = null;
  let isOwner = false;
  let cart = new Map();
  let selectedProduct = null;
  let pendingOrderItems = [];
  let isSubmittingOrder = false;
  let orders = [];
  let settings = {
    id: 1,
    header_text: "",
    whatsapp_phone: "",
    phone: "",
    return_policy: "",
    about_us: "",
  };
  let products = [];
  let editingProduct = null;
  let ordersLoadVersion = 0;
  let messagesLoadVersion = 0;
  const orderStatusLabels = {
    pending: "تم الطلب",
    processing: "جاري التنفيذ",
    completed: "مكتمل",
    delivered: "تم التسليم",
    cancelled: "ملغي سابقًا",
  };
  const activeOrderStatuses = ["pending", "processing", "completed", "delivered"];

  function setStatus(element, message, isError = false) {
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle("error", isError);
  }

  function formatPrice(value) {
    return `${new Intl.NumberFormat("ar-SA", { maximumFractionDigits: 2 }).format(Number(value))} ر.س`;
  }

  function digitsOnly(value) {
    return String(value || "").replace(/\D/g, "");
  }

  function imageUrl(path) {
    return supabaseClient.storage.from(imageBucket).getPublicUrl(path).data.publicUrl;
  }

  function getCartEntries() {
    cart.forEach((quantity, productId) => {
      const product = products.find((item) => item.id === productId);
      if (!product || Number(product.quantity) < 1) cart.delete(productId);
      else if (quantity > Number(product.quantity)) cart.set(productId, Number(product.quantity));
    });
    return [...cart.entries()].map(([productId, quantity]) => ({
      product: products.find((item) => item.id === productId),
      quantity,
    }));
  }

  function renderCart() {
    const entries = getCartEntries();
    cartCount.textContent = new Intl.NumberFormat("ar-SA").format(
      entries.reduce((sum, entry) => sum + entry.quantity, 0),
    );
    cartItems.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement("p");
      empty.className = "shop-cart-empty";
      empty.textContent = "سلتك فارغة حاليًا.";
      cartItems.append(empty);
    }

    let total = 0;
    entries.forEach(({ product, quantity }) => {
      const item = document.createElement("article");
      item.className = "shop-cart-item";
      const info = document.createElement("div");
      const name = document.createElement("h3");
      name.textContent = product.name;
      const subtotal = Number(product.price) * quantity;
      total += subtotal;
      const price = document.createElement("p");
      price.textContent = `${formatPrice(product.price)} × ${new Intl.NumberFormat("ar-SA").format(quantity)} = ${formatPrice(subtotal)}`;
      info.append(name, price);

      const controls = document.createElement("div");
      controls.className = "shop-cart-controls";
      const decrease = document.createElement("button");
      decrease.type = "button";
      decrease.dataset.cartAction = "decrease";
      decrease.dataset.productId = product.id;
      decrease.setAttribute("aria-label", `تقليل كمية ${product.name}`);
      decrease.textContent = "−";
      const count = document.createElement("span");
      count.textContent = new Intl.NumberFormat("ar-SA").format(quantity);
      const increase = document.createElement("button");
      increase.type = "button";
      increase.dataset.cartAction = "increase";
      increase.dataset.productId = product.id;
      increase.setAttribute("aria-label", `زيادة كمية ${product.name}`);
      increase.textContent = "+";
      increase.disabled = quantity >= Number(product.quantity);
      controls.append(decrease, count, increase);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "shop-cart-remove";
      remove.dataset.cartAction = "remove";
      remove.dataset.productId = product.id;
      remove.textContent = "إزالة من السلة";
      item.append(info, controls, remove);
      cartItems.append(item);
    });

    cartTotal.textContent = formatPrice(total);
    cartCheckout.disabled = entries.length === 0;
  }

  function changeCartQuantity(productId, delta) {
    const product = products.find((item) => item.id === productId);
    if (!product) {
      cart.delete(productId);
      renderCart();
      return;
    }

    const nextQuantity = (cart.get(productId) || 0) + delta;
    if (nextQuantity <= 0) cart.delete(productId);
    else if (nextQuantity <= Number(product.quantity)) cart.set(productId, nextQuantity);
    else setStatus(shopStatus, `المتوفر من «${product.name}» ${product.quantity} فقط.`, true);
    renderCart();
  }

  function addToCart(product) {
    if (Number(product.quantity) < 1) return;
    const nextQuantity = (cart.get(product.id) || 0) + 1;
    if (nextQuantity > Number(product.quantity)) {
      setStatus(shopStatus, `المتوفر من «${product.name}» ${product.quantity} فقط.`, true);
      return;
    }
    cart.set(product.id, nextQuantity);
    renderCart();
    setStatus(shopStatus, `أُضيف «${product.name}» إلى السلة.`);
  }

  function hasDiscordSession(session) {
    return Boolean(session && (
      session.user.identities?.some((identity) => identity.provider === "discord") ||
      session.user.app_metadata?.provider === "discord" ||
      session.user.app_metadata?.providers?.includes("discord")
    ));
  }

  function updateOrderLoginState() {
    const signedIn = hasDiscordSession(currentSession);
    orderForm.hidden = !signedIn;
    orderLoginPrompt.hidden = signedIn;
  }

  function renderOrderSummary(items) {
    orderSummary.replaceChildren();
    let total = 0;
    items.forEach(({ product, quantity }) => {
      const line = document.createElement("div");
      line.className = "shop-order-summary-line";
      const label = document.createElement("span");
      label.textContent = `${product.name} × ${new Intl.NumberFormat("ar-SA").format(quantity)}`;
      const price = Number(product.price) * quantity;
      total += price;
      const amount = document.createElement("strong");
      amount.textContent = formatPrice(price);
      line.append(label, amount);
      orderSummary.append(line);
    });
    const totalLine = document.createElement("div");
    totalLine.className = "shop-order-summary-line shop-order-summary-total";
    const totalLabel = document.createElement("span");
    totalLabel.textContent = "المجموع";
    const totalAmount = document.createElement("strong");
    totalAmount.textContent = formatPrice(total);
    totalLine.append(totalLabel, totalAmount);
    orderSummary.append(totalLine);
  }

  function openOrderForm(items) {
    const validItems = items
      .map(({ productId, quantity }) => ({
        product: products.find((item) => item.id === productId),
        quantity,
      }))
      .filter((item) => item.product && Number.isInteger(item.quantity) && item.quantity > 0);
    if (!validItems.length) {
      setStatus(shopStatus, "أضف منتجًا متوفرًا إلى الطلب أولًا.", true);
      return;
    }

    pendingOrderItems = validItems.map(({ product, quantity }) => ({ productId: product.id, quantity }));
    orderForm.reset();
    orderPhone.value = "";
    updateOrderLoginState();
    renderOrderSummary(validItems);
    setStatus(orderStatus, "");
    isSubmittingOrder = false;
    orderSubmit.disabled = false;
    orderDialog.showModal();
  }

  function openProductDetails(product) {
    selectedProduct = product;
    detailImage.hidden = false;
    detailImageFallback.hidden = true;
    detailImage.src = imageUrl(product.image_path);
    detailImage.alt = product.name;
    detailName.textContent = product.name;
    detailPrice.textContent = formatPrice(product.price);
    detailQuantity.textContent = Number(product.quantity) > 0
      ? `الكمية المتوفرة: ${new Intl.NumberFormat("ar-SA").format(product.quantity)}`
      : "نفدت الكمية";
    detailDescription.textContent = product.description || "لا يوجد وصف لهذا المنتج.";
    detailOrderButton.disabled = Number(product.quantity) < 1;
    detailOrderButton.textContent = Number(product.quantity) > 0 ? "اطلب الآن" : "نفدت الكمية";
    productDetailDialog.showModal();
  }

  function renderContacts() {
    const whatsappNumber = digitsOnly(settings.whatsapp_phone);
    whatsappLink.hidden = !whatsappNumber;
    if (whatsappNumber) whatsappLink.href = `https://wa.me/${whatsappNumber}`;

    const phoneNumber = String(settings.phone || "").trim();
    phoneLink.hidden = !digitsOnly(phoneNumber);
    if (!phoneLink.hidden) phoneLink.href = `tel:${phoneNumber.replace(/[^\d+]/g, "")}`;
  }

  function createProductCard(product) {
    const article = document.createElement("article");
    article.className = "shop-product-card";

    const imageWrap = document.createElement("div");
    imageWrap.className = "shop-product-image-wrap";
    const image = document.createElement("img");
    image.className = "shop-product-image";
    image.alt = product.name;
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    const fallback = document.createElement("span");
    fallback.className = "shop-image-fallback";
    fallback.textContent = "تعذّر تحميل الصورة";
    fallback.hidden = true;
    image.addEventListener("load", () => {
      image.hidden = false;
      fallback.hidden = true;
    });
    image.addEventListener("error", () => {
      image.hidden = true;
      fallback.hidden = false;
    });
    image.src = imageUrl(product.image_path);
    imageWrap.append(image, fallback);

    const body = document.createElement("div");
    body.className = "shop-product-body";
    const name = document.createElement("h3");
    name.textContent = product.name;
    const price = document.createElement("p");
    price.className = "shop-product-price";
    price.textContent = formatPrice(product.price);
    const quantity = document.createElement("p");
    quantity.className = "shop-product-quantity";
    quantity.textContent = Number(product.quantity) > 0
      ? `الكمية المتوفرة: ${new Intl.NumberFormat("ar").format(product.quantity)}`
      : "نفدت الكمية";
    body.append(name, price, quantity);

    if (product.description) {
      const description = document.createElement("p");
      description.className = "shop-product-description";
      description.textContent = product.description;
      body.append(description);
    }

    const purchaseActions = document.createElement("div");
    purchaseActions.className = "shop-purchase-actions";
    const orderNow = document.createElement("button");
    orderNow.type = "button";
    orderNow.className = "shop-order-button";
    orderNow.dataset.action = "details";
    orderNow.dataset.productId = product.id;
    orderNow.textContent = "اطلب الآن";
    const addToCartButton = document.createElement("button");
    addToCartButton.type = "button";
    addToCartButton.className = "shop-add-to-cart";
    addToCartButton.dataset.action = "cart-add";
    addToCartButton.dataset.productId = product.id;
    addToCartButton.textContent = "إضافة إلى السلة";
    orderNow.disabled = Number(product.quantity) < 1;
    addToCartButton.disabled = Number(product.quantity) < 1;
    purchaseActions.append(orderNow, addToCartButton);
    body.append(purchaseActions);

    if (isOwner) {
      const actions = document.createElement("div");
      actions.className = "shop-product-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.dataset.action = "edit";
      edit.dataset.productId = product.id;
      edit.textContent = "تعديل";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "shop-product-delete";
      remove.dataset.action = "delete";
      remove.dataset.productId = product.id;
      remove.textContent = "حذف";
      actions.append(edit, remove);
      body.append(actions);
    }

    article.append(imageWrap, body);
    return article;
  }

  function renderShop() {
    shopHeaderText.textContent = settings.header_text || "أهلًا بكم في متجر Milan.";
    renderContacts();
    productGrid.replaceChildren(...products.map(createProductCard));
    emptyState.hidden = products.length > 0;
    renderCart();
  }

  function setSettingsForm() {
    settingsForm.elements.header_text.value = settings.header_text || "";
    settingsForm.elements.whatsapp_phone.value = settings.whatsapp_phone || "";
    settingsForm.elements.phone.value = settings.phone || "";
    settingsForm.elements.return_policy.value = settings.return_policy || "";
    settingsForm.elements.about_us.value = settings.about_us || "";
  }

  function renderManageList() {
    manageList.replaceChildren();
    if (!products.length) {
      const empty = document.createElement("p");
      empty.className = "shop-manage-empty";
      empty.textContent = "ما أضفت أي منتج بعد.";
      manageList.append(empty);
      return;
    }

    products.forEach((product) => {
      const item = document.createElement("div");
      item.className = "shop-manage-item";
      const name = document.createElement("strong");
      name.textContent = product.name;
      const actions = document.createElement("div");
      const edit = document.createElement("button");
      edit.type = "button";
      edit.dataset.action = "edit";
      edit.dataset.productId = product.id;
      edit.textContent = "تعديل";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "shop-product-delete";
      remove.dataset.action = "delete";
      remove.dataset.productId = product.id;
      remove.textContent = "حذف";
      actions.append(edit, remove);
      item.append(name, actions);
      manageList.append(item);
    });
  }

  function renderOrders(openOrders = new Set()) {
    ordersList.replaceChildren();
    if (!orders.length) {
      const empty = document.createElement("p");
      empty.className = "shop-manage-empty";
      empty.textContent = "لا توجد طلبات حتى الآن.";
      ordersList.append(empty);
      return;
    }

    orders.forEach((order) => {
      const card = document.createElement("details");
      card.className = "shop-order-card";
      card.dataset.orderId = order.id;
      card.open = openOrders.has(order.id);
      const heading = document.createElement("summary");
      heading.textContent = `طلب ${order.id.slice(0, 8)} — ${order.customer_name} — ${orderStatusLabels[order.status] || order.status}`;
      const details = document.createElement("div");
      details.className = "shop-order-details";
      const date = document.createElement("p");
      date.textContent = new Intl.DateTimeFormat("ar-SA", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(order.created_at));
      const customer = document.createElement("p");
      customer.textContent = `الاسم: ${order.customer_name} | Discord: ${order.discord_username} | الجوال: ${order.phone}`;

      const items = document.createElement("div");
      items.className = "shop-order-items";
      (order.items || []).forEach((item) => {
        const line = document.createElement("p");
        line.textContent = `${item.product_name} × ${new Intl.NumberFormat("ar-SA").format(item.quantity)} — ${formatPrice(Number(item.unit_price) * Number(item.quantity))}`;
        items.append(line);
      });

      const total = document.createElement("p");
      total.textContent = `المجموع: ${formatPrice(order.total)}`;
      details.append(date, customer, items, total);
      if (order.notes) {
        const notes = document.createElement("p");
        notes.textContent = `ملاحظات العميل: ${order.notes}`;
        details.append(notes);
      }

      const controls = document.createElement("div");
      controls.className = "shop-order-admin-controls";
      const select = document.createElement("select");
      select.dataset.orderStatus = order.id;
      if (order.status === "cancelled") {
        const oldStatus = document.createElement("option");
        oldStatus.value = "cancelled";
        oldStatus.textContent = orderStatusLabels.cancelled;
        select.append(oldStatus);
      }
      activeOrderStatuses.forEach((value) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = orderStatusLabels[value];
        select.append(option);
      });
      select.value = order.status;
      const save = document.createElement("button");
      save.type = "button";
      save.dataset.orderAction = "save-status";
      save.dataset.orderId = order.id;
      save.textContent = "حفظ الحالة";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.dataset.orderAction = "delete";
      remove.dataset.orderId = order.id;
      remove.textContent = "حذف الطلب";
      controls.append(select, save, remove);
      details.append(controls);
      const events = [...(order.events || [])].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      const deliveryLabels = {
        queued: "بانتظار الإرسال",
        sending: "قيد الإرسال؛ تحقق من Discord قبل إعادة المحاولة",
        sent: "تم الإرسال",
        failed: "فشل الإرسال",
        unknown: "الإرسال غير مؤكد؛ تحقق من Discord قبل إعادة المحاولة",
      };
      events.forEach((event) => {
        const line = document.createElement("div");
        line.className = "shop-dm-event";
        const text = document.createElement("span");
        text.textContent = `${orderStatusLabels[event.kind] || event.kind}: ${deliveryLabels[event.delivery_status] || event.delivery_status}`;
        line.append(text);
        if (event.discord_id && ["queued", "failed"].includes(event.delivery_status)) {
          const retry = document.createElement("button");
          retry.type = "button";
          retry.dataset.orderAction = "retry-message";
          retry.dataset.eventId = event.id;
          retry.textContent = "إرسال";
          line.append(retry);
        } else if (!event.discord_id) {
          text.textContent += " — معرّف Discord غير متاح";
        }
        details.append(line);
      });
      card.append(heading, details);
      ordersList.append(card);
    });
  }

  async function loadOrders() {
    if (!isOwner || !currentSession) return false;
    const version = ++ordersLoadVersion;
    setStatus(ordersStatus, "جاري تحميل الطلبات...");
    try {
      const { data, error } = await supabaseClient
        .from("milan_shop_orders")
        .select("id,customer_name,discord_username,phone,notes,total,status,created_at,items:milan_shop_order_items(product_name,unit_price,quantity),events:milan_shop_dm_events(id,kind,discord_id,delivery_status,created_at)")
        .order("created_at", { ascending: false })
        .abortSignal(AbortSignal.timeout(12000));
      if (version !== ordersLoadVersion || !isOwner || !ordersDialog.open) return false;
      if (error) throw error;
      const openOrders = new Set([...ordersList.querySelectorAll("details[open]")].map((card) => card.dataset.orderId));
      orders = data || [];
      renderOrders(openOrders);
      setStatus(ordersStatus, "");
      return true;
    } catch (error) {
      if (version === ordersLoadVersion && isOwner && ordersDialog.open) {
        setStatus(ordersStatus, `تعذّر تحميل الطلبات: ${error.message || error}. تحقق من الاتصال وحاول التحديث.`, true);
      }
      return false;
    }
  }

  async function updateOrderStatus(orderId) {
    if (!isOwner || !currentSession) return;
    const select = ordersList.querySelector(`select[data-order-status="${CSS.escape(orderId)}"]`);
    if (!select) return;
    if (!activeOrderStatuses.includes(select.value)) {
      setStatus(ordersStatus, "اختر حالة جديدة للطلب.", true);
      return;
    }
    const { error } = await supabaseClient.rpc("milan_set_shop_order_status", {
      p_order_id: orderId,
      p_status: select.value,
    });
    if (error) {
      const message = error.message.includes("PRODUCT_UNAVAILABLE")
        ? "الكمية لم تعد متوفرة لإعادة تفعيل هذا الطلب."
        : `تعذّر تحديث الطلب: ${error.message}`;
      setStatus(ordersStatus, message, true);
      return;
    }

    await loadShopData();
    if (await loadOrders()) setStatus(ordersStatus, "تم تحديث حالة الطلب. راجع حالة رسالة Discord داخل الطلب.");
  }

  async function deleteOrder(orderId) {
    if (!isOwner || !currentSession || !window.confirm("حذف الطلب نهائيًا وإرجاع كمياته للمخزون؟ لا يمكن التراجع.")) return;
    const { error } = await supabaseClient.rpc("milan_delete_shop_order", { p_order_id: orderId });
    if (error) {
      setStatus(ordersStatus, `تعذّر حذف الطلب: ${error.message}`, true);
      return;
    }
    await loadShopData();
    if (await loadOrders()) setStatus(ordersStatus, "تم حذف الطلب وإرجاع الكميات المتاحة للمخزون.");
  }

  async function retryOrderMessage(eventId) {
    if (!isOwner || !currentSession) return;
    setStatus(ordersStatus, "جاري إرسال رسالة Discord...");
    try {
      const { data, error } = await supabaseClient.functions.invoke("milan-shop-messages", { body: { id: eventId } });
      if (error) throw error;
      if (await loadOrders()) setStatus(ordersStatus, data.status === "sent" ? "تم إرسال الرسالة." :
        data.status === "not_claimed" ? "الرسالة قيد الإرسال أو أُرسلت مسبقًا؛ حدّث الطلبات." :
          "لم يتأكد إرسال الرسالة؛ راجع حالتها داخل الطلب.", data.status !== "sent");
    } catch (error) {
      console.error("تعذّر تشغيل خدمة رسائل الطلبات:", error);
      setStatus(ordersStatus, "تعذّر الاتصال بخدمة رسائل الطلبات أو تشغيلها. تأكد من نشر دالة milan-shop-messages وإعدادها في Supabase، وتحقق من Discord وحالة الرسالة قبل إعادة المحاولة.", true);
    }
  }

  async function loadOrderMessages() {
    if (!isOwner || !currentSession) return;
    const version = ++messagesLoadVersion;
    messagesList.replaceChildren();
    setStatus(messagesStatus, "جاري تحميل الرسائل...");
    const fields = "kind,title,body,color,footer,image_path,image_mode,updated_at";
    let data;
    try {
      const result = await supabaseClient.from("milan_shop_dm_templates").select(fields)
        .abortSignal(AbortSignal.timeout(12000));
      if (version !== messagesLoadVersion || !isOwner || !messagesDialog.open) return;
      if (result.error) throw result.error;
      data = result.data;
      if (!data || !activeOrderStatuses.every((kind) => data.some((item) => item.kind === kind))) {
        throw new Error("القوالب غير مكتملة. طبّق تحديث قاعدة البيانات.");
      }
    } catch (error) {
      if (version === messagesLoadVersion && isOwner && messagesDialog.open) {
        setStatus(messagesStatus, `تعذّر تحميل رسائل الطلبات: ${error.message || error}`, true);
      }
      return;
    }
    activeOrderStatuses.forEach((kind) => {
      const item = data.find((entry) => entry.kind === kind);
      const section = document.querySelector("#shop-message-template").content.firstElementChild.cloneNode(true);
      const form = section.querySelector("form");
      const status = section.querySelector("[role='status']");
      const image = section.querySelector(".shop-message-image");
      let imagePath = item.image_path;
      let updatedAt = item.updated_at;
      section.querySelector("summary").textContent = `رسالة ${orderStatusLabels[kind]}`;
      form.elements.title.value = item.title;
      form.elements.body.value = item.body;
      form.elements.color.value = `#${item.color.toString(16).padStart(6, "0")}`;
      form.elements.footer.value = item.footer;
      form.elements.image_mode.value = item.image_mode;
      function showImage() {
        image.hidden = !imagePath;
        if (imagePath) image.src = supabaseClient.storage.from("milan-shop-message-images").getPublicUrl(imagePath).data.publicUrl;
        else image.removeAttribute("src");
      }
      showImage();
      section.querySelector("[data-remove-image]").addEventListener("click", () => {
        imagePath = "";
        form.elements.image.value = "";
        showImage();
      });
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!isOwner || !currentSession) {
          setStatus(status, "يلزم تسجيل الدخول بحساب المالك.", true);
          return;
        }
        if (!form.elements.body.value.trim()) {
          setStatus(status, "اكتب نص الرسالة أولًا.", true);
          return;
        }
        const file = form.elements.image.files[0];
        const extensions = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
        if (file && (!extensions[file.type] || !file.size || file.size > 4194304)) {
          setStatus(status, "اختر صورة PNG أو JPG أو GIF أو WebP حتى 4 ميجابايت.", true);
          return;
        }
        const button = form.querySelector("[type='submit']");
        button.disabled = true;
        setStatus(status, "جاري حفظ الرسالة...");
        try {
          if (file) {
            const path = `${currentSession.user.id}/${crypto.randomUUID()}.${extensions[file.type]}`;
            const { error: uploadError } = await supabaseClient.storage.from("milan-shop-message-images")
              .upload(path, file, { contentType: file.type });
            if (uploadError) throw uploadError;
            imagePath = path;
            form.elements.image.value = "";
            showImage();
          }
          const nextUpdatedAt = new Date(Math.max(Date.now(), Date.parse(updatedAt) + 1)).toISOString();
          const values = {
            title: form.elements.title.value.trim(), body: form.elements.body.value.trim(),
            color: parseInt(form.elements.color.value.slice(1), 16), footer: form.elements.footer.value.trim(),
            image_path: imagePath, image_mode: form.elements.image_mode.value, updated_at: nextUpdatedAt,
          };
          const result = await supabaseClient.from("milan_shop_dm_templates").update(values)
            .eq("kind", kind).eq("updated_at", updatedAt).select(fields).maybeSingle();
          if (result.error) throw result.error;
          if (!result.data) {
            setStatus(status, "تغيرت الرسالة منذ فتحها. أعد فتح رسائل الطلبات قبل التعديل.", true);
            return;
          }
          updatedAt = result.data.updated_at;
          setStatus(status, "تم حفظ الرسالة.");
        } catch (error) {
          console.error("تعذّر حفظ رسالة الطلب:", error);
          setStatus(status, `تعذّر حفظ الرسالة: ${error.message || error}`, true);
        } finally {
          button.disabled = false;
        }
      });
      messagesList.append(section);
    });
    setStatus(messagesStatus, "");
  }

  async function submitOrder(event) {
    event.preventDefault();
    if (isSubmittingOrder) return;
    if (!hasDiscordSession(currentSession)) {
      updateOrderLoginState();
      return;
    }
    if (!pendingOrderItems.length) {
      setStatus(orderStatus, "أضف منتجًا إلى الطلب أولًا.", true);
      return;
    }

    isSubmittingOrder = true;
    orderSubmit.disabled = true;
    setStatus(orderStatus, "جاري إرسال الطلب...");
    try {
      const { error } = await supabaseClient.rpc("milan_create_shop_order", {
        p_customer_name: orderName.value.trim(),
        p_discord_username: "",
        p_phone: orderPhone.value.trim(),
        p_notes: String(new FormData(orderForm).get("notes") || "").trim(),
        p_items: pendingOrderItems.map((item) => ({
          product_id: item.productId,
          quantity: item.quantity,
        })),
      });
      if (error) {
        const message = error.message.includes("DISCORD_LOGIN_REQUIRED")
          ? "الرجاء تسجيل الدخول عبر Discord لمتابعة عملية الطلب."
          : error.message.includes("PRODUCT_UNAVAILABLE")
            ? "عذرًا، تغيّرت الكمية المتوفرة. حدّث المنتجات وحاول مرة أخرى."
            : `تعذّر إرسال الطلب: ${error.message}`;
        setStatus(orderStatus, message, true);
        return;
      }

      orderDialog.close();
      cart.clear();
      pendingOrderItems = [];
      renderCart();
      orderSuccessDialog.showModal();
      void loadShopData();
    } catch (error) {
      setStatus(orderStatus, `تعذّر الاتصال لإرسال الطلب: ${error.message || error}`, true);
    } finally {
      isSubmittingOrder = false;
      orderSubmit.disabled = false;
    }
  }

  async function loadShopData() {
    const [settingsResult, productsResult] = await Promise.all([
      supabaseClient
        .from("milan_shop_settings")
        .select("id,header_text,whatsapp_phone,phone,return_policy,about_us,updated_at")
        .eq("id", 1)
        .maybeSingle(),
      supabaseClient
        .from("milan_shop_products")
        .select("id,name,price,image_path,quantity,description,created_at")
        .order("created_at", { ascending: false }),
    ]);

    if (settingsResult.error || productsResult.error) {
      const error = settingsResult.error || productsResult.error;
      setStatus(shopStatus, `تعذّر تحميل بيانات المتجر: ${error.message}. تأكد من تطبيق إعدادات المتجر في قاعدة البيانات.`, true);
      return false;
    }

    if (settingsResult.data) settings = settingsResult.data;
    products = productsResult.data || [];
    renderShop();
    renderManageList();
    setStatus(shopStatus, "");
    return true;
  }

  async function syncSession(session) {
    const wasOwner = isOwner;
    currentSession = session;
    isOwner = false;
    adminButton.hidden = true;
    if (!session) {
      [adminDialog, settingsDialog, productsDialog, ordersDialog, productDialog, messagesDialog].forEach((dialog) => {
        if (dialog.open) dialog.close();
      });
      orders = [];
      ordersList.replaceChildren();
    }
    if (wasOwner) renderShop();
    loginButton.hidden = Boolean(session);
    logoutButton.hidden = !session;
    accountAvatar.hidden = !session;
    accountImage.hidden = true;
    accountFallback.hidden = false;
    accountImage.removeAttribute("src");
    const avatarUrl = session?.user.user_metadata?.avatar_url || session?.user.user_metadata?.picture;
    if (avatarUrl) accountImage.src = avatarUrl;
    if (orderDialog.open) updateOrderLoginState();

    if (!session || !supabaseClient) return;
    const { data, error } = await supabaseClient.rpc("milan_can_manage_rules");
    if (error) {
      setStatus(shopStatus, `تعذّر التحقق من صلاحية إدارة المتجر: ${error.message}`, true);
      return;
    }
    isOwner = data === true;
    adminButton.hidden = !isOwner;
    renderShop();
  }

  function openProductEditor(product = null) {
    editingProduct = product;
    productForm.reset();
    productName.value = product?.name || "";
    productPrice.value = product ? String(product.price) : "";
    productQuantity.value = product ? String(product.quantity) : "";
    productDescription.value = product?.description || "";
    productImage.required = !product;
    productDialogTitle.textContent = product ? "تعديل المنتج" : "إضافة منتج";
    setStatus(productStatus, "");
    productDialog.showModal();
  }

  async function saveSettings(event) {
    event.preventDefault();
    if (!isOwner || !currentSession) {
      setStatus(settingsStatus, "يلزم تسجيل الدخول بحساب المالك لتعديل الإعدادات.", true);
      return;
    }

    const values = new FormData(settingsForm);
    const row = {
      id: 1,
      header_text: String(values.get("header_text") || "").trim(),
      whatsapp_phone: String(values.get("whatsapp_phone") || "").trim(),
      phone: String(values.get("phone") || "").trim(),
      return_policy: String(values.get("return_policy") || "").trim(),
      about_us: String(values.get("about_us") || "").trim(),
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabaseClient
      .from("milan_shop_settings")
      .upsert(row, { onConflict: "id" })
      .select("id,header_text,whatsapp_phone,phone,return_policy,about_us,updated_at")
      .single();
    if (error) {
      setStatus(settingsStatus, `تعذّر حفظ الإعدادات: ${error.message}`, true);
      return;
    }

    settings = data;
    renderShop();
    setStatus(settingsStatus, "تم حفظ إعدادات المتجر.");
  }

  async function saveProduct(event) {
    event.preventDefault();
    if (!isOwner || !currentSession) {
      setStatus(productStatus, "يلزم تسجيل الدخول بحساب المالك لإدارة المنتجات.", true);
      return;
    }

    const name = productName.value.trim();
    const price = Number(productPrice.value);
    const quantity = Number(productQuantity.value);
    if (!name || name.length > 120 || !Number.isFinite(price) || price < 0 ||
        !Number.isInteger(quantity) || quantity < 0) {
      setStatus(productStatus, "تحقق من اسم المنتج والسعر والكمية.", true);
      return;
    }

    const file = productImage.files && productImage.files[0];
    let imagePath = editingProduct?.image_path || "";
    let uploadedPath = "";
    if (file) {
      const extensionByType = {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/gif": "gif",
        "image/webp": "webp",
      };
      const extension = extensionByType[file.type];
      if (!extension || file.size > 4 * 1024 * 1024) {
        setStatus(productStatus, "اختر صورة PNG أو JPG أو GIF أو WebP لا يتجاوز حجمها 4 ميجابايت.", true);
        return;
      }

      uploadedPath = `${currentSession.user.id}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabaseClient.storage
        .from(imageBucket)
        .upload(uploadedPath, file, { contentType: file.type, upsert: false });
      if (uploadError) {
        setStatus(productStatus, `تعذّر رفع الصورة: ${uploadError.message}`, true);
        return;
      }
      imagePath = uploadedPath;
    }

    if (!imagePath) {
      setStatus(productStatus, "أضف صورة للمنتج قبل الحفظ.", true);
      return;
    }

    const row = {
      ...(editingProduct ? { id: editingProduct.id } : {}),
      name,
      price,
      quantity,
      description: productDescription.value.trim(),
      image_path: imagePath,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabaseClient.from("milan_shop_products").upsert(row);
    if (error) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabaseClient.storage.from(imageBucket).remove([uploadedPath]);
        const cleanupMessage = cleanupError ? ` ولم تُحذف الصورة المرفوعة: ${cleanupError.message}` : "";
        setStatus(productStatus, `تعذّر حفظ المنتج: ${error.message}${cleanupMessage}`, true);
      } else {
        setStatus(productStatus, `تعذّر حفظ المنتج: ${error.message}`, true);
      }
      return;
    }

    productDialog.close();
    editingProduct = null;
    const loaded = await loadShopData();
    if (loaded && productsDialog.open) renderManageList();
  }

  async function deleteProduct(product) {
    if (!isOwner || !currentSession || !window.confirm(`هل تريد حذف المنتج «${product.name}»؟`)) return;
    const { data, error } = await supabaseClient
      .from("milan_shop_products")
      .delete()
      .eq("id", product.id)
      .select("id")
      .maybeSingle();
    if (error) {
      setStatus(productsStatus, `تعذّر حذف المنتج: ${error.message}`, true);
      return;
    }
    if (!data) {
      setStatus(productsStatus, "لم يعد المنتج موجودًا. حدّث الصفحة وحاول مجددًا.", true);
      await loadShopData();
      return;
    }

    const { error: imageError } = await supabaseClient.storage.from(imageBucket).remove([product.image_path]);
    await loadShopData();
    if (imageError) {
      setStatus(productsStatus, `حُذف المنتج، لكن تعذّر حذف ملف صورته: ${imageError.message}`, true);
      return;
    }
    setStatus(productsStatus, "تم حذف المنتج.");
  }

  loginButton.addEventListener("click", async () => {
    if (!supabaseClient) {
      setStatus(shopStatus, "إعدادات Supabase غير مكتملة في supabase-config.js.", true);
      return;
    }
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: "discord",
      options: {
        redirectTo: `${window.location.origin}${window.location.pathname}`,
        scopes: "identify email",
      },
    });
    if (error) setStatus(shopStatus, `تعذّر تسجيل الدخول: ${error.message}`, true);
  });

  logoutButton.addEventListener("click", async () => {
    const { error } = await supabaseClient.auth.signOut();
    if (error) setStatus(shopStatus, `تعذّر تسجيل الخروج: ${error.message}`, true);
  });

  adminButton.addEventListener("click", () => {
    if (!isOwner) return;
    adminDialog.showModal();
  });

  document.querySelector("#shop-settings-open").addEventListener("click", () => {
    if (!isOwner) return;
    setSettingsForm();
    settingsForm.querySelectorAll("details").forEach((item) => { item.open = false; });
    setStatus(settingsStatus, "");
    settingsDialog.showModal();
  });
  document.querySelector("#shop-products-open").addEventListener("click", () => {
    if (!isOwner) return;
    renderManageList();
    setStatus(productsStatus, "");
    productsDialog.showModal();
  });
  document.querySelector("#shop-orders-open").addEventListener("click", () => {
    if (!isOwner) return;
    ordersDialog.showModal();
    void loadOrders();
  });
  document.querySelector("#shop-messages-open").addEventListener("click", () => {
    if (!isOwner) return;
    messagesDialog.showModal();
    void loadOrderMessages();
  });

  cartButton.addEventListener("click", () => {
    renderCart();
    cartDialog.showModal();
  });
  cartItems.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-cart-action]");
    if (!button) return;
    const productId = button.dataset.productId;
    if (button.dataset.cartAction === "remove") {
      cart.delete(productId);
      renderCart();
    } else {
      changeCartQuantity(productId, button.dataset.cartAction === "increase" ? 1 : -1);
    }
  });
  cartCheckout.addEventListener("click", () => {
    const items = [...cart.entries()].map(([productId, quantity]) => ({ productId, quantity }));
    cartDialog.close();
    openOrderForm(items);
  });
  detailImage.addEventListener("load", () => {
    detailImage.hidden = false;
    detailImageFallback.hidden = true;
  });
  detailImage.addEventListener("error", () => {
    detailImage.hidden = true;
    detailImageFallback.hidden = false;
  });
  detailOrderButton.addEventListener("click", () => {
    if (!selectedProduct || Number(selectedProduct.quantity) < 1) return;
    productDetailDialog.close();
    openOrderForm([{ productId: selectedProduct.id, quantity: 1 }]);
  });
  orderForm.addEventListener("submit", (event) => void submitOrder(event));
  document.querySelector("#shop-order-login").addEventListener("click", () => loginButton.click());
  accountImage.addEventListener("load", () => {
    accountImage.hidden = false;
    accountFallback.hidden = true;
  });
  accountImage.addEventListener("error", () => {
    accountImage.hidden = true;
    accountFallback.hidden = false;
  });
  ordersRefresh.addEventListener("click", () => void loadOrders());
  ordersDialog.addEventListener("close", () => { ordersLoadVersion++; });
  messagesDialog.addEventListener("close", () => { messagesLoadVersion++; });
  ordersList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-order-action]");
    if (!button || button.disabled) return;
    let action;
    if (button.dataset.orderAction === "save-status") action = updateOrderStatus(button.dataset.orderId);
    else if (button.dataset.orderAction === "delete") action = deleteOrder(button.dataset.orderId);
    else if (button.dataset.orderAction === "retry-message") action = retryOrderMessage(button.dataset.eventId);
    if (!action) return;
    button.disabled = true;
    action.catch((error) => {
      console.error("تعذّر تنفيذ إجراء الطلب:", error);
      setStatus(ordersStatus, "تعذّر تنفيذ الإجراء. تحقق من حالة الطلب قبل المحاولة مجددًا.", true);
    }).finally(() => { button.disabled = false; });
  });

  document.querySelector("#shop-product-add").addEventListener("click", () => openProductEditor());
  settingsForm.addEventListener("submit", (event) => void saveSettings(event));
  productForm.addEventListener("submit", (event) => void saveProduct(event));

  document.querySelectorAll("[data-info-page]").forEach((button) => {
    button.addEventListener("click", () => {
      const isReturnPolicy = button.dataset.infoPage === "return_policy";
      document.querySelector("#shop-info-title").textContent = isReturnPolicy ? "سياسة الاسترجاع" : "من نحن";
      document.querySelector("#shop-info-copy").textContent = settings[button.dataset.infoPage] || "لم تتم إضافة نص بعد.";
      infoDialog.showModal();
    });
  });

  document.querySelectorAll("[data-dialog-close]").forEach((button) => {
    button.addEventListener("click", () => button.closest("dialog").close());
  });

  productGrid.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const product = products.find((item) => item.id === button.dataset.productId);
    if (!product) return;
    if (button.dataset.action === "details") openProductDetails(product);
    else if (button.dataset.action === "cart-add") addToCart(product);
    else if (!isOwner) return;
    else if (button.dataset.action === "edit") openProductEditor(product);
    else if (button.dataset.action === "delete") void deleteProduct(product);
  });

  manageList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button || !isOwner) return;
    const product = products.find((item) => item.id === button.dataset.productId);
    if (!product) return;
    if (button.dataset.action === "edit") openProductEditor(product);
    else if (button.dataset.action === "delete") void deleteProduct(product);
  });

  if (!supabaseClient) {
    loginButton.disabled = true;
    setStatus(shopStatus, supabaseSetupMessage, true);
    return;
  }

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => void syncSession(session), 0);
  });

  void (async () => {
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) {
      setStatus(shopStatus, `تعذّر التحقق من تسجيل الدخول: ${error.message}`, true);
      return;
    }
    await loadShopData();
    await syncSession(data.session);
  })();
})();
