(function () {
  const client = window.MilanSupabaseClient;
  const shelf = document.querySelector("#suggestions-details");
  const list = document.querySelector("#suggestion-template-list");
  const listStatus = document.querySelector("#suggestion-template-status");
  const dialog = document.querySelector("#suggestion-template-dialog");
  const form = document.querySelector("#suggestion-template-form");
  const title = document.querySelector("#suggestion-template-title");
  const format = document.querySelector("#suggestion-template-format");
  const heading = document.querySelector("#suggestion-template-heading");
  const body = document.querySelector("#suggestion-template-body");
  const color = document.querySelector("#suggestion-template-color");
  const footer = document.querySelector("#suggestion-template-footer");
  const image = document.querySelector("#suggestion-template-image");
  const imageMode = document.querySelector("#suggestion-template-image-mode");
  const channelId = document.querySelector("#suggestion-channel-id");
  const linkUrl = document.querySelector("#suggestion-link-url");
  const preview = document.querySelector("#suggestion-template-preview");
  const status = document.querySelector("#suggestion-template-editor-status");
  const names = { received: "رسالة استلام الاقتراح", working: "رسالة جاري العمل" };
  const whitelist = new Set([
    "239502294708649986", "732965227787714610", "589553667309568020",
    "761478412211978240", "900579933556969473", "1545160734655254599",
  ]);
  let allowed = false;
  let templates = [];
  let editing = null;
  let loading = false;
  let saving = false;
  let imagePath = "";
  let imagePreview = "";
  const fields = "kind,format,title,body,color,footer,image_path,image_mode,updated_at";

  function render() {
    list.replaceChildren();
    for (const kind of ["received", "working"]) {
      const item = templates.find((entry) => entry.kind === kind);
      if (!item) continue;
      const row = document.createElement("div");
      row.className = "suggestion-template-item";
      const label = document.createElement("strong");
      label.textContent = names[kind];
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "تعديل";
      button.setAttribute("aria-label", `تعديل ${names[kind]}`);
      button.addEventListener("click", () => openEditor(item));
      row.append(label, button);
      list.append(row);
    }
  }

  async function load() {
    if (!client || !allowed || loading) return;
    loading = true;
    listStatus.textContent = "جارٍ تحميل رسائل الخاص...";
    listStatus.className = "";
    try {
      const { data, error } = await client.from("milan_suggestion_dm_templates")
        .select(fields);
      if (!allowed) return;
      if (error || !Array.isArray(data) || data.length !== 2 ||
          !["received", "working"].every((kind) => data.some((entry) => entry.kind === kind))) {
        console.error("تعذّر تحميل رسائل الخاص:", error || "القوالب غير مكتملة");
        listStatus.textContent = "تعذّر تحميل رسائل الخاص. أغلق الرف وافتحه للمحاولة مجددًا.";
        listStatus.className = "error";
        return;
      }
      templates = data;
      render();
      listStatus.textContent = "";
    } catch (error) {
      console.error("تعذّر تحميل رسائل الخاص:", error);
      listStatus.textContent = "تعذّر تحميل رسائل الخاص. أغلق الرف وافتحه للمحاولة مجددًا.";
      listStatus.className = "error";
    } finally {
      loading = false;
    }
  }

  function previewText(target, value) {
    const pattern = /(\{\{user\}\}|<#\d{1,25}>|@everyone|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\|\|[^|\n]+\|\||`[^`\n]+`|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)|^> [^\n]+)/gm;
    let position = 0;
    for (const match of value.matchAll(pattern)) {
      target.append(document.createTextNode(value.slice(position, match.index)));
      const part = match[0];
      let node;
      if (part === "{{user}}" || part.startsWith("<#") || part === "@everyone") {
        node = document.createElement("span");
        node.className = "mention";
        node.textContent = part === "{{user}}" ? "@صاحب الاقتراح" : part.startsWith("<#") ? `#${part.slice(2, -1)}` : part;
      } else if (part.startsWith("[")) {
        node = document.createElement("span");
        node.textContent = part.slice(1, part.indexOf("]"));
        node.style.color = "#00a8fc";
      } else if (part.startsWith("> ")) {
        node = document.createElement("blockquote");
        node.textContent = part.slice(2);
      } else {
        const marker = ["**", "__", "~~", "||"].find((item) => part.startsWith(item)) || part[0];
        node = document.createElement(({ "**": "b", "*": "i", "__": "u", "~~": "s", "`": "code", "||": "span" })[marker]);
        if (marker === "||") node.className = "spoiler";
        node.textContent = part.slice(marker.length, -marker.length);
      }
      target.append(node);
      position = match.index + part.length;
    }
    target.append(document.createTextNode(value.slice(position)));
  }

  function updatePreview() {
    preview.replaceChildren();
    const isEmbed = format.value === "embed";
    preview.classList.toggle("embed", isEmbed);
    preview.style.setProperty("--preview-color", color.value);
    if (isEmbed && heading.value.trim()) {
      const text = document.createElement("strong");
      text.textContent = heading.value;
      preview.append(text);
    }
    const text = document.createElement("div");
    previewText(text, body.value || "نص الرسالة");
    preview.append(text);
    if (isEmbed && footer.value.trim()) {
      const foot = document.createElement("small");
      foot.textContent = footer.value;
      preview.append(foot);
    }
    if (isEmbed && (imagePreview || imagePath)) {
      const picture = document.createElement("img");
      picture.alt = "معاينة صورة الإيمبد";
      picture.src = imagePreview || client.storage.from("milan-suggestion-images").getPublicUrl(imagePath).data.publicUrl;
      picture.className = imageMode.value === "thumbnail" ? "thumbnail" : "";
      preview.append(picture);
    }
  }

  function insertText(prefix, suffix = "") {
    const start = body.selectionStart;
    const end = body.selectionEnd;
    const selected = body.value.slice(start, end);
    const replacement = prefix + selected + suffix;
    if (body.value.length - selected.length + replacement.length > body.maxLength) {
      status.textContent = "لا يمكن الإضافة: تجاوزت الحد الأقصى للنص.";
      status.className = "error";
      return;
    }
    body.setRangeText(replacement, start, end, "end");
    body.focus();
    body.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    updatePreview();
  }

  document.querySelector(".suggestion-format-toolbar").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.wrap) insertText(button.dataset.wrap, button.dataset.wrap);
    else if (button.dataset.format === "quote") insertText("> ");
  });
  document.querySelector("#suggestion-mention-user").addEventListener("click", () => insertText("{{user}}"));
  document.querySelector("#suggestion-mention-everyone").addEventListener("click", () => insertText("@everyone"));
  document.querySelector("#suggestion-mention-channel").addEventListener("click", () => {
    if (!/^\d{1,25}$/.test(channelId.value.trim())) {
      status.textContent = "أدخل معرّف الروم الرقمي أولًا.";
      status.className = "error";
      return;
    }
    insertText(`<#${channelId.value.trim()}>`);
  });
  document.querySelector("#suggestion-insert-link").addEventListener("click", () => {
    let url;
    try { url = new URL(linkUrl.value); } catch { url = null; }
    if (!url || !["http:", "https:"].includes(url.protocol) || /[)\s]/.test(linkUrl.value)) {
      status.textContent = "أدخل رابطًا صحيحًا يبدأ بـ https:// أو http://.";
      status.className = "error";
      return;
    }
    const selected = body.value.slice(body.selectionStart, body.selectionEnd);
    if (selected) insertText("[", `](${url.href})`);
    else insertText(url.href);
  });
  image.addEventListener("change", () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    imagePreview = image.files[0] ? URL.createObjectURL(image.files[0]) : "";
    updatePreview();
  });
  document.querySelector("#suggestion-template-image-remove").addEventListener("click", () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    imagePreview = "";
    image.value = "";
    imagePath = "";
    updatePreview();
  });

  function openEditor(item) {
    if (!allowed || saving) return;
    editing = { ...item };
    title.textContent = names[item.kind];
    format.value = item.format;
    heading.value = item.title;
    body.value = item.body;
    color.value = `#${item.color.toString(16).padStart(6, "0")}`;
    footer.value = item.footer;
    imagePath = item.image_path;
    imageMode.value = item.image_mode;
    image.value = "";
    channelId.value = "";
    linkUrl.value = "";
    status.textContent = "";
    status.className = "";
    updatePreview();
    dialog.showModal();
  }

  form.addEventListener("input", updatePreview);
  form.addEventListener("change", updatePreview);
  document.querySelector("#suggestion-template-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    imagePreview = "";
    image.value = "";
  });
  dialog.addEventListener("cancel", (event) => {
    if (saving) event.preventDefault();
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!allowed || !editing || saving || !form.reportValidity()) return;
    if (!body.value.trim()) {
      status.textContent = "اكتب نص الرسالة أولًا.";
      status.className = "error";
      return;
    }
    const file = image.files[0];
    const extensions = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
    if (file && (!extensions[file.type] || file.size > 4194304 || file.size === 0)) {
      status.textContent = "اختر صورة PNG أو JPG أو GIF أو WebP بحجم لا يتجاوز 4 ميجابايت.";
      status.className = "error";
      return;
    }
    const expandedLength = body.value.trim().replaceAll("{{user}}", "<@1234567890123456789012345>").length;
    if (expandedLength > (format.value === "text" ? 2000 : 4096)) {
      status.textContent = "النص طويل بعد إضافة المنشن؛ قلّل عدد المنشنات أو الأحرف.";
      status.className = "error";
      return;
    }
    saving = true;
    const controls = [...form.querySelectorAll("input, textarea, select, button")];
    controls.forEach((element) => { element.disabled = true; });
    status.textContent = "جارٍ الحفظ...";
    status.className = "";
    try {
      if (file) {
        const { data: sessionData, error: sessionError } = await client.auth.getSession();
        if (sessionError || !sessionData.session?.user?.id) throw sessionError || new Error("No active session");
        const path = `${sessionData.session.user.id}/${crypto.randomUUID()}.${extensions[file.type]}`;
        const { error: uploadError } = await client.storage.from("milan-suggestion-images").upload(path, file, { contentType: file.type });
        if (uploadError) throw uploadError;
        imagePath = path;
        image.value = "";
      }
      const updatedAt = new Date(Math.max(Date.now(), Date.parse(editing.updated_at) + 1)).toISOString();
      const values = { format: format.value, title: heading.value.trim(), body: body.value.trim(),
        color: parseInt(color.value.slice(1), 16), footer: footer.value.trim(), image_path: imagePath,
        image_mode: imageMode.value, updated_at: updatedAt };
      const { data, error } = await client.from("milan_suggestion_dm_templates").update(values)
        .eq("kind", editing.kind).eq("updated_at", editing.updated_at)
        .select(fields).maybeSingle();
      if (error || !data) {
        console.error("تعذّر حفظ رسالة الخاص:", error || "تغيرت الرسالة منذ فتح المحرر");
        status.textContent = error ? "تعذّر حفظ الرسالة. حاول مجددًا." : "غيّر شخص آخر الرسالة. أغلق المحرر وأعد فتح الرف.";
        status.className = "error";
        return;
      }
      templates = templates.map((entry) => entry.kind === data.kind ? data : entry);
      render();
      dialog.close();
    } catch (error) {
      console.error("تعذّر حفظ رسالة الخاص:", error);
      status.textContent = "تعذّر حفظ الرسالة. حاول مجددًا.";
      status.className = "error";
    } finally {
      saving = false;
      controls.forEach((element) => { element.disabled = false; });
    }
  });

  function setAccess(session) {
    const identity = session?.user?.identities?.find((item) => item.provider === "discord");
    const nextAllowed = whitelist.has(identity?.identity_data?.sub);
    const changed = nextAllowed !== allowed;
    allowed = nextAllowed;
    if (!allowed) {
      templates = [];
      list.replaceChildren();
      listStatus.textContent = "";
      if (dialog.open) dialog.close();
    } else if (changed && shelf.open) void load();
  }

  shelf.addEventListener("toggle", () => { if (shelf.open) void load(); });
  if (client) {
    client.auth.onAuthStateChange((_event, session) => setAccess(session));
    client.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error("تعذّر التحقق من صلاحية رسائل الخاص:", error);
        listStatus.textContent = "تعذّر التحقق من تسجيل الدخول.";
      } else setAccess(data.session);
    });
  }
})();
