(function () {
  const client = window.MilanSupabaseClient;
  const grid = document.querySelector("#milan-rules-grid");
  const publicStatus = document.querySelector("#milan-rules-status");
  const shelf = document.querySelector("#milan-rules-shelf");
  const manage = document.querySelector("#milan-rules-manage");
  const manageStatus = document.querySelector("#milan-rules-manage-status");
  const dialog = document.querySelector("#milan-rules-dialog");
  const form = document.querySelector("#milan-rules-form");
  const editorTitle = document.querySelector("#milan-rules-editor-title");
  const title = document.querySelector("#milan-rules-title");
  const inputs = document.querySelector("#milan-rules-inputs");
  const status = document.querySelector("#milan-rules-editor-status");
  const deleteButton = document.querySelector("#milan-rules-delete");
  const colors = {
    cardColor: document.querySelector("#milan-rules-card-color"),
    titleColor: document.querySelector("#milan-rules-title-color"),
    rowColor: document.querySelector("#milan-rules-row-color"),
    textColor: document.querySelector("#milan-rules-text-color"),
    numberColor: document.querySelector("#milan-rules-number-color"),
  };
  const defaults = {
    cardColor: "#f2eefb", titleColor: "#5438ae", rowColor: "#ffffff",
    textColor: "#34303b", numberColor: "#7653d6",
  };
  const ownerId = "239502294708649986";
  let allowed = false;
  let cards = [];
  let version = null;
  let editIndex = null;
  let editVersion = null;
  let saving = false;

  function normalize(card) {
    const result = { title: card.title, rules: card.rules.slice() };
    for (const key of Object.keys(colors)) {
      result[key] = typeof card[key] === "string" && /^#[\da-f]{6}$/i.test(card[key]) ? card[key] : defaults[key];
    }
    return result;
  }

  function render() {
    grid.replaceChildren();
    manage.replaceChildren();
    cards.forEach((card, index) => {
      const article = document.createElement("article");
      article.className = "milan-rules-card";
      article.style.setProperty("--rules-card", card.cardColor);
      article.style.setProperty("--rules-title", card.titleColor);
      article.style.setProperty("--rules-row", card.rowColor);
      article.style.setProperty("--rules-text", card.textColor);
      article.style.setProperty("--rules-number", card.numberColor);
      const heading = document.createElement("h3");
      heading.textContent = card.title;
      const list = document.createElement("ol");
      card.rules.forEach((rule, position) => {
        const row = document.createElement("li");
        const number = document.createElement("span");
        number.textContent = `${position + 1}.`;
        const text = document.createElement("span");
        text.textContent = rule;
        row.append(number, text);
        list.append(row);
      });
      article.append(heading, list);
      grid.append(article);
      if (allowed) {
        const item = document.createElement("article");
        const label = document.createElement("strong");
        label.textContent = card.title;
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "تعديل";
        button.setAttribute("aria-label", `تعديل ${card.title}`);
        button.addEventListener("click", () => openEditor(index));
        item.append(label, button);
        manage.append(item);
      }
    });
    if (version) publicStatus.textContent = cards.length ? "" : "لا توجد قوانين بعد.";
  }

  async function load() {
    if (!client) {
      publicStatus.textContent = "تعذّر تحميل القوانين: خدمة الموقع غير متاحة.";
      publicStatus.className = "error";
      return;
    }
    try {
      const { data, error } = await client.from("milan_rules").select("cards,updated_at").eq("id", 1).maybeSingle();
      if (error || !data || !Array.isArray(data.cards) || typeof data.updated_at !== "string" ||
          data.cards.some((card) => !card || typeof card.title !== "string" || !Array.isArray(card.rules) ||
            card.rules.some((rule) => typeof rule !== "string"))) {
        throw error || new Error("بيانات القوانين غير صالحة");
      }
      cards = data.cards.map(normalize);
      version = data.updated_at;
      publicStatus.className = "";
      manageStatus.textContent = "";
      render();
    } catch (error) {
      console.error("تعذّر تحميل قوانين ميلان:", error);
      publicStatus.textContent = "تعذّر تحميل القوانين. حدّث الصفحة للمحاولة مجددًا.";
      publicStatus.className = "error";
      manageStatus.textContent = "تعذّر تحميل القوانين؛ حدّث الصفحة قبل التعديل.";
      manageStatus.className = "error";
    }
  }

  function updateLineNumbers() {
    inputs.querySelectorAll(".milan-rules-input-row").forEach((row, index) => {
      row.querySelector("label").textContent = `القانون ${index + 1}`;
    });
  }

  function addLine(value = "") {
    const row = document.createElement("div");
    row.className = "milan-rules-input-row";
    const label = document.createElement("label");
    const field = document.createElement("textarea");
    field.rows = 2;
    field.maxLength = 1000;
    field.required = true;
    field.value = value;
    const id = `milan-rule-line-${crypto.randomUUID()}`;
    label.htmlFor = id;
    field.id = id;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "حذف";
    remove.addEventListener("click", () => { row.remove(); updateLineNumbers(); });
    row.append(label, field, remove);
    inputs.append(row);
    updateLineNumbers();
    return field;
  }

  function openEditor(index) {
    if (!allowed || !version || saving) return;
    editIndex = index;
    editVersion = version;
    const card = index === null ? { title: "", rules: [], ...defaults } : cards[index];
    editorTitle.textContent = index === null ? "إضافة مربع قوانين" : "تعديل مربع القوانين";
    title.value = card.title;
    Object.keys(colors).forEach((key) => { colors[key].value = card[key]; });
    inputs.replaceChildren();
    card.rules.forEach((rule) => addLine(rule));
    deleteButton.hidden = index === null;
    status.textContent = "";
    status.className = "";
    dialog.showModal();
  }

  async function save(nextCards) {
    if (!allowed || !client || saving) return;
    saving = true;
    const controls = [...form.querySelectorAll("input, textarea, button")];
    controls.forEach((control) => { control.disabled = true; });
    status.textContent = "جارٍ الحفظ...";
    status.className = "";
    try {
      const updatedAt = new Date(Math.max(Date.now(), Date.parse(editVersion) + 1)).toISOString();
      const { data, error } = await client.from("milan_rules")
        .update({ cards: nextCards, updated_at: updatedAt }).eq("id", 1).eq("updated_at", editVersion)
        .select("updated_at").maybeSingle();
      if (error || !data) {
        console.error("تعذّر حفظ القوانين:", error || "تغيرت القوانين منذ فتح المحرر");
        status.textContent = error ? "تعذّر حفظ القوانين. حاول مجددًا." : "غيّر شخص آخر القوانين. حدّث الصفحة ثم أعد التعديل.";
        status.className = "error";
        return;
      }
      cards = nextCards;
      version = data.updated_at;
      render();
      dialog.close();
    } catch (error) {
      console.error("تعذّر حفظ القوانين:", error);
      status.textContent = "تعذّر حفظ القوانين. حاول مجددًا.";
      status.className = "error";
    } finally {
      saving = false;
      controls.forEach((control) => { control.disabled = false; });
    }
  }

  document.querySelector("#milan-rules-add").addEventListener("click", () => openEditor(null));
  document.querySelector("#milan-rules-add-line").addEventListener("click", () => addLine().focus());
  document.querySelector("#milan-rules-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => { if (saving) event.preventDefault(); });
  deleteButton.addEventListener("click", () => {
    if (!saving && editIndex !== null && window.confirm("هل تريد حذف هذا المربع وقوانينه؟")) {
      void save(cards.filter((_card, index) => index !== editIndex));
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const ruleTexts = [...inputs.querySelectorAll("textarea")].map((field) => field.value.trim());
    if (!title.value.trim() || ruleTexts.some((rule) => !rule)) {
      status.textContent = "أكمل العنوان ونص كل قانون أو احذف السطر الفارغ.";
      status.className = "error";
      return;
    }
    const card = { title: title.value.trim(), rules: ruleTexts };
    Object.keys(colors).forEach((key) => { card[key] = colors[key].value; });
    const nextCards = cards.slice();
    if (editIndex === null) nextCards.push(card);
    else nextCards[editIndex] = card;
    void save(nextCards);
  });
  function setAccess(session) {
    const identity = session?.user?.identities?.find((item) => item.provider === "discord");
    allowed = identity?.identity_data?.sub === ownerId;
    shelf.hidden = !allowed;
    if (!allowed && dialog.open) dialog.close();
    render();
  }
  if (client) {
    client.auth.onAuthStateChange((_event, session) => setAccess(session));
    client.auth.getSession().then(({ data, error }) => {
      if (error) console.error("تعذّر التحقق من صلاحية تعديل القوانين:", error);
      else setAccess(data.session);
    });
  }
  void load();
})();
