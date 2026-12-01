(function () {
  const client = window.MilanSupabaseClient;
  const dialog = document.querySelector("#suggestion-dialog");
  const form = document.querySelector("#suggestion-form");
  const input = document.querySelector("#suggestion-content");
  const status = document.querySelector("#suggestion-status");
  const login = document.querySelector("#suggestion-login");
  const shelf = document.querySelector("#suggestions-shelf");
  const details = document.querySelector("#suggestions-details");
  const list = document.querySelector("#suggestions-list");
  const listStatus = document.querySelector("#suggestions-list-status");
  const more = document.querySelector("#suggestions-more");
  const whitelist = new Set([
    "239502294708649986", "732965227787714610", "589553667309568020",
    "761478412211978240", "900579933556969473", "1545160734655254599",
  ]);
  let canSend = false;
  let canView = false;
  let requestId = null;
  let offset = 0;
  let loading = false;

  function setAccess(session) {
    const couldSend = canSend;
    const identity = session?.user?.identities?.find((item) => item.provider === "discord");
    const discordId = identity?.identity_data?.sub;
    canSend = typeof discordId === "string" && /^\d+$/.test(discordId);
    canView = canSend && whitelist.has(discordId);
    shelf.hidden = !canView;
    login.hidden = canSend;
    input.disabled = !canSend;
    form.querySelector('button[type="submit"]').disabled = !canSend;
    if (!canView) {
      details.open = false;
      list.replaceChildren();
      listStatus.textContent = "";
      more.hidden = true;
    }
    if (!canSend) status.textContent = "يجب تسجيل الدخول عبر Discord لإرسال اقتراح.";
    else if (!dialog.open || !couldSend) status.textContent = "";
  }

  function deliveryMessage(value) {
    if (value === "sent") return "وصل إلى Discord.";
    if (value === "failed") return "لم يصل إلى Discord؛ يمكن إعادة الإرسال.";
    return "لم يتم التأكد من وصوله إلى Discord؛ تحقّق من الروم قبل إعادة الإرسال.";
  }

  function dmMessage(value, kind) {
    const label = kind === "received" ? "رسالة الاستلام" : "رسالة جاري العمل";
    if (value === "sent") return `${label}: أُرسلت على الخاص.`;
    if (value === "failed") return `${label}: تعذّر إرسالها على الخاص.`;
    if (value === "pending" || value === "unknown") return `${label}: حالة الإرسال غير مؤكدة.`;
    return kind === "working" ? "لم يبدأ العمل على الاقتراح بعد." : "رسالة الاستلام: لم تُرسل لهذا الاقتراح.";
  }

  function makeCard(item) {
    const card = document.createElement("article");
    card.className = "suggestion-card";
    const author = document.createElement("div");
    author.className = "suggestion-author";
    const image = document.createElement("img");
    image.className = "suggestion-avatar";
    if (/^https:\/\/cdn\.discordapp\.com\/(?:avatars\/\d+\/[a-zA-Z0-9_]+\.(?:png|webp|gif)(?:\?[^#]*)?|embed\/avatars\/[0-5]\.png)$/.test(item.avatar_url)) {
      image.src = item.avatar_url;
    }
    image.alt = "";
    image.referrerPolicy = "no-referrer";
    image.loading = "lazy";
    const name = document.createElement("strong");
    name.textContent = item.display_name;
    author.append(image, name);
    const text = document.createElement("p");
    text.className = "suggestion-text";
    text.textContent = item.content;
    const time = document.createElement("time");
    time.dateTime = item.created_at;
    time.textContent = new Intl.DateTimeFormat("ar", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.created_at));
    const delivery = document.createElement("span");
    delivery.className = "suggestion-delivery";
    delivery.textContent = deliveryMessage(item.delivery_status);
    card.append(author, text, time, delivery);
    for (const [value, kind] of [[item.received_dm_status, "received"], [item.working_dm_status, "working"]]) {
      const dm = document.createElement("span");
      dm.className = "suggestion-delivery";
      dm.textContent = dmMessage(value, kind);
      card.append(dm);
    }
    if (item.delivery_status === "sent" && !item.discord_button_added) {
      const attach = document.createElement("button");
      attach.type = "button";
      attach.className = "suggestion-retry";
      attach.textContent = "إضافة الزر إلى رسالة Discord";
      attach.addEventListener("click", async () => {
        attach.disabled = true;
        listStatus.textContent = "جارٍ إضافة الزر...";
        const result = await client.functions.invoke("milan-suggestions", { body: { action: "attach-button", id: item.id } });
        if (result.error || result.data?.status !== "attached") {
          console.error("تعذّرت إضافة الزر:", result.error || "استجابة غير صالحة");
          listStatus.textContent = "تعذّرت إضافة الزر. تحقق من صلاحيات البوت ثم حاول مجددًا.";
          attach.disabled = false;
          return;
        }
        await loadSuggestions(true);
      });
      card.append(attach);
    }
    if (item.delivery_status === "failed") {
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "suggestion-retry";
      retry.textContent = "إعادة الإرسال إلى Discord";
      retry.addEventListener("click", async () => {
        retry.disabled = true;
        listStatus.textContent = "جارٍ إعادة الإرسال...";
        const result = await client.functions.invoke("milan-suggestions", { body: { action: "retry", id: item.id } });
        if (result.error || !result.data?.status) {
          console.error("تعذّرت إعادة إرسال الاقتراح:", result.error || "استجابة غير صالحة");
          listStatus.textContent = "تعذّرت إعادة الإرسال. حدّث القائمة وتحقق من الروم.";
          retry.disabled = false;
          return;
        }
        await loadSuggestions(true);
      });
      card.append(retry);
    }
    return card;
  }

  async function loadSuggestions(reset) {
    if (!client || !canView || loading) return;
    loading = true;
    const start = reset ? 0 : offset;
    listStatus.textContent = "جارٍ تحميل الاقتراحات...";
    more.hidden = true;
    const { data, error } = await client.from("milan_suggestions")
      .select("id,display_name,avatar_url,content,created_at,delivery_status,received_dm_status,working_dm_status,discord_button_added")
      .order("created_at", { ascending: false }).order("id", { ascending: false }).range(start, start + 19);
    loading = false;
    if (!canView) return;
    if (error || !Array.isArray(data)) {
      console.error("تعذّر تحميل الاقتراحات:", error || "استجابة غير صالحة");
      listStatus.textContent = "تعذّر تحميل الاقتراحات. حاول التحديث.";
      return;
    }
    if (reset) list.replaceChildren();
    data.forEach((item) => list.append(makeCard(item)));
    offset = start + data.length;
    more.hidden = data.length < 20;
    listStatus.textContent = offset ? "" : "لا توجد اقتراحات بعد.";
  }

  document.querySelector("#open-suggestion").addEventListener("click", () => {
    if (!dialog.open) dialog.showModal();
  });
  document.querySelector("#suggestion-close").addEventListener("click", () => dialog.close());
  login.addEventListener("click", () => document.querySelector("#discord-login").click());
  input.addEventListener("input", () => { requestId = null; });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!client || !canSend || !form.reportValidity()) return;
    const content = input.value.trim();
    if (!content) {
      status.textContent = "اكتب اقتراحك أولًا.";
      return;
    }
    if (!requestId) requestId = crypto.randomUUID();
    const submit = form.querySelector('button[type="submit"]');
    input.disabled = true;
    submit.disabled = true;
    status.textContent = "جارٍ إرسال اقتراحك...";
    const result = await client.functions.invoke("milan-suggestions", {
      body: { action: "submit", content, requestId },
    });
    input.disabled = !canSend;
    submit.disabled = !canSend;
    if (result.error || !result.data?.id || !["pending", "sent", "failed", "unknown"].includes(result.data?.status)) {
      console.error("تعذّر إرسال الاقتراح:", result.error || "استجابة غير صالحة");
      status.textContent = "تعذّر التأكد من الإرسال. حاول مجددًا دون تغيير النص لتجنب التكرار.";
      return;
    }
    const delivery = result.data.status;
    status.textContent = delivery === "sent" ? "تم إرسال اقتراحك بنجاح."
      : delivery === "failed" ? "حُفظ اقتراحك، لكن تعذّر إرساله إلى Discord؛ ستتمكن الإدارة من إعادة إرساله."
        : "حُفظ اقتراحك، لكن لم نتمكن من التأكد من وصوله إلى Discord.";
    if (result.data.dmStatus === "failed") status.textContent += " تعذّر إرسال تأكيد على الخاص؛ تحقق من إعدادات خصوصية Discord.";
    else if (result.data.dmStatus === "pending" || result.data.dmStatus === "unknown") status.textContent += " حالة رسالة التأكيد على الخاص غير مؤكدة.";
    input.value = "";
    requestId = null;
    if (details.open && canView) void loadSuggestions(true);
  });
  details.addEventListener("toggle", () => { if (details.open) void loadSuggestions(true); });
  document.querySelector("#suggestions-refresh").addEventListener("click", () => void loadSuggestions(true));
  more.addEventListener("click", () => void loadSuggestions(false));
  setAccess(null);
  if (!client) {
    status.textContent = "خدمة الاقتراحات غير متاحة؛ تأكد من إعداد Supabase.";
    login.disabled = true;
  } else {
    client.auth.onAuthStateChange((_event, session) => setAccess(session));
    client.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error("تعذّر التحقق من تسجيل الدخول:", error);
        status.textContent = "تعذّر التحقق من تسجيل الدخول. حدّث الصفحة.";
      } else setAccess(data.session);
    });
  }
})();
