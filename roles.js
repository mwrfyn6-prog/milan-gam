(function () {
  const client = window.MilanSupabaseClient;
  const emojiTools = window.MilanDiscordEmojis;
  const grid = document.querySelector("#discord-role-grid");
  const section = document.querySelector("#discord-roles");
  const openButton = document.querySelector("#manage-discord-roles");
  const form = document.querySelector("#role-editor");
  const cancelButton = document.querySelector("#role-editor-cancel");
  const status = document.querySelector("#role-editor-status");
  const allowedIds = new Set([
    "239502294708649986", "732965227787714610", "589553667309568020",
    "761478412211978240", "900579933556969473", "1545160734655254599",
  ]);
  const defaults = {
    columns: 3, cardWidth: 0, cardHeight: 0, memberColumns: 1,
    memberWidth: 0, memberHeight: 38, roleOrder: [], hiddenRoles: [], roleWidths: {}, roleHeights: {}, roleColors: {}, roleEmojis: {},
    hiddenMembers: {}, memberOrder: {}, memberSizes: {},
  };
  let settings = structuredClone(defaults);
  let savedSettings = null;
  let roles = [];
  let editing = false;
  let ready = false;
  let canManage = false;
  let drag = null;
  let settingsVersion = null;
  let emojis = [];
  let emojiStatus = "idle";
  const openMembers = new Set();
  const openColors = new Set();
  const openEmojis = new Set();

  function validSettings(value) {
    const object = (item) => item !== null && typeof item === "object" && !Array.isArray(item);
    const ids = (item) => Array.isArray(item) && item.every((id) => typeof id === "string");
    const records = (item, check) => object(item) && Object.values(item).every(check);
    const number = (item, min, max) => Number.isInteger(item) && item >= min && item <= max;
    const checks = {
      columns: (v) => number(v, 1, 12), cardWidth: (v) => number(v, 0, 1200),
      cardHeight: (v) => number(v, 0, 2000), memberColumns: (v) => number(v, 1, 12),
      memberWidth: (v) => number(v, 0, 1200), memberHeight: (v) => number(v, 32, 1000),
      roleOrder: ids, hiddenRoles: ids,
      roleWidths: (v) => records(v, (width) => number(width, 1, 1200)),
      roleHeights: (v) => records(v, (height) => number(height, 1, 2000)),
      roleColors: (v) => records(v, (colors) => object(colors) &&
        ["text", "background", "border"].every((key) =>
          !Object.hasOwn(colors, key) || /^#[0-9a-f]{6}$/i.test(colors[key]))),
      roleEmojis: (v) => records(v, emojiTools.isValid),
      hiddenMembers: (v) => records(v, ids), memberOrder: (v) => records(v, ids),
      memberSizes: (v) => records(v, (members) => records(members, (size) =>
        object(size) && ["width", "height"].every((key) =>
          !Object.hasOwn(size, key) || number(size[key], 1, 1200)))),
    };
    return object(value) && Object.entries(checks).every(([key, check]) =>
      !Object.hasOwn(value, key) || check(value[key]));
  }

  function ordered(items, order) {
    const positions = new Map((order || []).map((id, index) => [id, index]));
    return [...items].sort((a, b) =>
      (positions.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (positions.get(b.id) ?? Number.MAX_SAFE_INTEGER));
  }

  function makeButton(text, label, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.setAttribute("aria-label", label);
    button.addEventListener("click", action);
    return button;
  }

  function moveItem(items, id, direction) {
    const ids = items.map((item) => item.id);
    const index = ids.indexOf(id);
    const target = index + direction;
    if (index >= 0 && target >= 0 && target < ids.length) {
      [ids[index], ids[target]] = [ids[target], ids[index]];
    }
    return ids;
  }

  function reorder(items, source, target) {
    const ids = items.map((item) => item.id);
    const from = ids.indexOf(source);
    const to = ids.indexOf(target);
    if (from >= 0 && to >= 0 && from !== to) {
      ids.splice(from, 1);
      ids.splice(to, 0, source);
    }
    return ids;
  }

  function dragHandle(kind, roleId, id, label) {
    const handle = document.createElement("span");
    handle.className = "role-drag-handle";
    handle.draggable = true;
    handle.textContent = "⠿";
    handle.title = label;
    handle.addEventListener("dragstart", (event) => {
      drag = { kind, roleId, id };
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", id);
    });
    handle.addEventListener("dragend", () => { drag = null; });
    return handle;
  }

  function setDropTarget(element, kind, roleId, id) {
    element.addEventListener("dragover", (event) => {
      if (drag && drag.kind === kind && (kind === "role" || drag.roleId === roleId)) event.preventDefault();
    });
    element.addEventListener("drop", (event) => {
      if (!drag || drag.kind !== kind || (kind === "member" && drag.roleId !== roleId)) return;
      event.preventDefault();
      event.stopPropagation();
      if (kind === "role") {
        settings.roleOrder = reorder(ordered(roles, settings.roleOrder), drag.id, id);
      } else {
        const role = roles.find((item) => item.id === roleId);
        settings.memberOrder[roleId] = reorder(ordered(role.members, settings.memberOrder[roleId]), drag.id, id);
      }
      drag = null;
      render();
    });
  }

  function addResizeHandle(element, onResize) {
    const handle = document.createElement("span");
    handle.className = "role-resize-handle";
    handle.title = "اسحب لتغيير المقاس";
    handle.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const startX = event.clientX;
      const startY = event.clientY;
      const rect = element.getBoundingClientRect();
      handle.setPointerCapture(event.pointerId);
      const onMove = (moveEvent) => {
        element.style.width = `${Math.max(32, rect.width + moveEvent.clientX - startX)}px`;
        element.style.height = `${Math.max(32, rect.height + moveEvent.clientY - startY)}px`;
      };
      const finish = (upEvent) => {
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", finish);
        handle.removeEventListener("pointercancel", cancel);
        onResize(Math.max(32, Math.round(rect.width + upEvent.clientX - startX)),
          Math.max(32, Math.round(rect.height + upEvent.clientY - startY)));
        render();
      };
      const cancel = () => {
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", finish);
        handle.removeEventListener("pointercancel", cancel);
        render();
      };
      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("pointerup", finish);
      handle.addEventListener("pointercancel", cancel);
    });
    element.append(handle);
  }

  function makeSizeInput(label, value, onChange, max = 1200) {
    const wrapper = document.createElement("label");
    wrapper.textContent = label;
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.max = String(max);
    input.required = true;
    input.value = value || 0;
    input.addEventListener("change", () => {
      if (!input.reportValidity()) return;
      onChange(Number(input.value));
      render();
    });
    wrapper.append(input);
    return wrapper;
  }

  function addRoleColorControls(card, role) {
    const details = document.createElement("details");
    details.className = "role-color-controls";
    details.open = openColors.has(role.id);
    details.addEventListener("toggle", () => {
      if (details.open) openColors.add(role.id);
      else openColors.delete(role.id);
    });
    const summary = document.createElement("summary");
    summary.textContent = "ألوان الرتبة";
    details.append(summary);
    const options = [
      { key: "text", label: "لون الكتابة", variable: "--role-text-color", fallback: "#242226" },
      { key: "background", label: "لون الخلفية", variable: "--role-background", fallback: "#ffffff" },
    ];
    for (const option of options) {
      const row = document.createElement("div");
      row.className = "role-color-row";
      const label = document.createElement("label");
      label.textContent = option.label;
      const input = document.createElement("input");
      input.type = "color";
      input.value = settings.roleColors[role.id]?.[option.key] || option.fallback;
      input.addEventListener("input", () => {
        settings.roleColors[role.id] ||= {};
        settings.roleColors[role.id][option.key] = input.value;
        card.style.setProperty(option.variable, input.value);
      });
      label.append(input);
      const reset = makeButton("الأصلي", `استعادة ${option.label} الأصلي لرتبة ${role.name}`, () => {
        const colors = settings.roleColors[role.id];
        if (colors) {
          delete colors[option.key];
          if (!Object.keys(colors).length) delete settings.roleColors[role.id];
        }
        card.style.removeProperty(option.variable);
        input.value = option.fallback;
      });
      row.append(label, reset);
      details.append(row);
    }
    card.append(details);
  }

  function updateRoleEmoji(card, roleId) {
    const name = card.querySelector(".discord-role-heading h3");
    name.querySelector(".role-emoji-image")?.remove();
    const emoji = settings.roleEmojis[roleId];
    if (emoji) name.prepend(emojiTools.createImage(emoji, "role-emoji-image"));
  }

  function updateEmojiOptions(details, card, roleId) {
    const content = details.querySelector(".role-emoji-content");
    content.replaceChildren();
    const selected = settings.roleEmojis[roleId];
    const remove = makeButton("إزالة الإيموجي", "إزالة إيموجي الرتبة", () => {
      delete settings.roleEmojis[roleId];
      updateRoleEmoji(card, roleId);
      updateEmojiOptions(details, card, roleId);
    });
    remove.disabled = !selected;
    content.append(remove);
    if (emojiStatus !== "ready" || !emojis.length) {
      const message = document.createElement("p");
      message.textContent = emojiStatus === "loading" || emojiStatus === "idle" ? "جارٍ تحميل إيموجيات السيرفر..."
        : emojiStatus === "error" ? "تعذّر تحميل الإيموجيات. حدّث الصفحة وحاول مجددًا."
          : "لا توجد إيموجيات في السيرفر.";
      content.append(message);
      return;
    }
    if (selected && !emojis.some((emoji) => emoji.id === selected.id)) {
      const message = document.createElement("p");
      message.textContent = "الإيموجي المختار لم يعد موجودًا في السيرفر.";
      content.append(message);
    }
    const list = document.createElement("div");
    list.className = "role-emoji-list";
    for (const emoji of emojis) {
      const button = makeButton("", `اختيار إيموجي ${emoji.name}`, () => {
        settings.roleEmojis[roleId] = { ...emoji };
        updateRoleEmoji(card, roleId);
        updateEmojiOptions(details, card, roleId);
      });
      button.title = emoji.name;
      button.setAttribute("aria-pressed", String(selected?.id === emoji.id));
      button.append(emojiTools.createImage(emoji, "role-emoji-image"));
      list.append(button);
    }
    content.append(list);
  }

  function addRoleEmojiControls(card, roleId) {
    const details = document.createElement("details");
    details.className = "role-emoji-controls";
    const summary = document.createElement("summary");
    summary.textContent = "إيموجي الرتبة";
    const content = document.createElement("div");
    content.className = "role-emoji-content";
    details.append(summary, content);
    details.open = openEmojis.has(roleId);
    if (details.open) updateEmojiOptions(details, card, roleId);
    details.addEventListener("toggle", () => {
      if (details.open) {
        openEmojis.add(roleId);
        updateEmojiOptions(details, card, roleId);
      } else {
        openEmojis.delete(roleId);
        content.replaceChildren();
      }
    });
    card.append(details);
  }

  async function loadEmojis() {
    try {
      emojis = await emojiTools.load(client);
      emojiStatus = "ready";
    } catch (error) {
      console.error("تعذّر تحميل إيموجيات Discord:", error);
      emojiStatus = "error";
    }
    for (const details of grid.querySelectorAll(".role-emoji-controls[open]")) {
      const card = details.closest(".discord-role-card");
      updateEmojiOptions(details, card, card.dataset.roleId);
    }
  }

  function setRoleWidth(card, width) {
    card.style.width = width ? `${width}px`
      : settings.cardWidth ? `min(${settings.cardWidth}px, var(--role-default-width))` : "";
  }

  function addRoleWidthHandle(card, roleId) {
    const handle = document.createElement("span");
    handle.className = "role-width-handle";
    handle.title = "اسحب يسارًا لتوسيع هذه الرتبة أو يمينًا لتصغيرها";
    handle.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const startX = event.clientX;
      const startWidth = card.getBoundingClientRect().width;
      const widthAt = (x) => Math.max(32, Math.min(1200, grid.clientWidth, Math.round(startWidth + startX - x)));
      handle.setPointerCapture(event.pointerId);
      const move = (e) => setRoleWidth(card, widthAt(e.clientX));
      const cleanup = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", finish);
        handle.removeEventListener("pointercancel", cancel);
      };
      const finish = (e) => {
        cleanup();
        settings.roleWidths[roleId] = widthAt(e.clientX);
        render();
      };
      const cancel = () => { cleanup(); render(); };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", finish);
      handle.addEventListener("pointercancel", cancel);
    });
    card.append(handle);
  }

  function render() {
    grid.replaceChildren();
    grid.style.setProperty("--role-columns", settings.columns);
    const sortedRoles = ordered(roles, settings.roleOrder);
    const shownRoles = editing ? sortedRoles : sortedRoles.filter((role) => !settings.hiddenRoles.includes(role.id));
    if (!shownRoles.length) {
      const empty = document.createElement("p");
      empty.className = "discord-roles-status";
      empty.textContent = "لا توجد رتب معروضة حاليًا.";
      grid.append(empty);
      return;
    }
    for (const role of shownRoles) {
      const card = document.createElement("article");
      card.className = "discord-role-card";
      card.dataset.roleId = role.id;
      card.classList.toggle("role-is-hidden", settings.hiddenRoles.includes(role.id));
      card.style.setProperty("--role-color", role.color || "#5865f2");
      const colors = settings.roleColors[role.id] || {};
      if (colors.text) card.style.setProperty("--role-text-color", colors.text);
      if (colors.background) card.style.setProperty("--role-background", colors.background);
      setRoleWidth(card, settings.roleWidths[role.id]);
      const cardHeight = settings.roleHeights[role.id] ?? settings.cardHeight;
      if (cardHeight) {
        card.style.height = `${cardHeight}px`;
        card.style.minHeight = "0";
      }
      const heading = document.createElement("div");
      heading.className = "discord-role-heading";
      const name = document.createElement("h3");
      name.textContent = role.name;
      const hidden = settings.hiddenMembers[role.id] || [];
      const members = ordered(role.members, settings.memberOrder[role.id]);
      const visibleMembers = members.filter((member) => !hidden.includes(member.id));
      const count = document.createElement("span");
      count.textContent = `${new Intl.NumberFormat("ar").format(visibleMembers.length)} عضوا`;
      heading.append(name, count);
      card.append(heading);
      updateRoleEmoji(card, role.id);
      if (editing) {
        const controls = document.createElement("div");
        controls.className = "role-item-controls";
        controls.append(
          dragHandle("role", role.id, role.id, "اسحب لترتيب الرتبة"),
          makeButton("↑", `تقديم رتبة ${role.name}`, () => { settings.roleOrder = moveItem(sortedRoles, role.id, -1); render(); }),
          makeButton("↓", `تأخير رتبة ${role.name}`, () => { settings.roleOrder = moveItem(sortedRoles, role.id, 1); render(); }),
          makeButton(settings.hiddenRoles.includes(role.id) ? "إظهار الرتبة" : "إخفاء الرتبة", `تغيير ظهور ${role.name}`, () => {
            settings.hiddenRoles = settings.hiddenRoles.includes(role.id)
              ? settings.hiddenRoles.filter((id) => id !== role.id) : [...settings.hiddenRoles, role.id];
            render();
          }),
          makeSizeInput("عرض هذه الرتبة (0 جماعي)", settings.roleWidths[role.id], (width) => {
            if (width) settings.roleWidths[role.id] = width;
            else delete settings.roleWidths[role.id];
          }),
          makeSizeInput("ارتفاع هذه الرتبة (0 جماعي)", settings.roleHeights[role.id], (height) => {
            if (height) settings.roleHeights[role.id] = height;
            else delete settings.roleHeights[role.id];
          }, 2000),
        );
        card.append(controls);
        addRoleColorControls(card, role);
        addRoleEmojiControls(card, role.id);
        setDropTarget(card, "role", role.id, role.id);
        addResizeHandle(card, (width, height) => {
          settings.roleWidths[role.id] = Math.min(1200, width);
          settings.roleHeights[role.id] = Math.min(2000, height);
        });
        addRoleWidthHandle(card, role.id);
      }
      const memberGrid = document.createElement("div");
      memberGrid.className = "discord-role-members";
      memberGrid.classList.toggle("role-members-auto", settings.memberColumns === 1);
      memberGrid.style.setProperty("--member-columns", settings.memberColumns);
      const shownMembers = editing ? members : visibleMembers;
      if (!shownMembers.length) {
        const empty = document.createElement("p");
        empty.className = "discord-role-empty";
        empty.textContent = "لا يوجد أعضاء معروضون بهذه الرتبة.";
        memberGrid.append(empty);
      }
      for (const member of shownMembers) {
        const wrapper = document.createElement("div");
        wrapper.className = "role-member-wrap";
        wrapper.classList.toggle("role-is-hidden", hidden.includes(member.id));
        const person = document.createElement("div");
        person.className = "discord-role-member";
        const size = settings.memberSizes[role.id]?.[member.id] || {};
        const width = size.width ?? settings.memberWidth;
        const height = size.height ?? settings.memberHeight;
        if (width) person.style.width = `${width}px`;
        if (height) person.style.minHeight = `${height}px`;
        const fallback = document.createElement("span");
        fallback.className = "discord-member-avatar-fallback";
        fallback.textContent = (member.displayName || "م").trim().charAt(0) || "م";
        person.append(fallback);
        if (member.avatarUrl) {
          const image = document.createElement("img");
          image.className = "discord-member-avatar";
          image.src = member.avatarUrl;
          image.alt = "";
          image.referrerPolicy = "no-referrer";
          image.loading = "lazy";
          image.addEventListener("error", () => image.remove(), { once: true });
          person.prepend(image);
        }
        const label = document.createElement("span");
        label.textContent = member.displayName;
        person.append(label);
        wrapper.append(person);
        if (editing) {
          const controls = document.createElement("details");
          controls.className = "role-member-controls";
          const memberKey = JSON.stringify([role.id, member.id]);
          controls.open = openMembers.has(memberKey);
          controls.addEventListener("toggle", () => {
            if (controls.open) openMembers.add(memberKey);
            else openMembers.delete(memberKey);
          });
          const summary = document.createElement("summary");
          summary.textContent = "تحكم بالعضو";
          controls.append(summary);
          const actions = document.createElement("div");
          actions.className = "role-item-controls";
          const saveSize = (key, value) => {
            settings.memberSizes[role.id] ||= {};
            settings.memberSizes[role.id][member.id] ||= {};
            if (value) settings.memberSizes[role.id][member.id][key] = value;
            else delete settings.memberSizes[role.id][member.id][key];
          };
          actions.append(
            dragHandle("member", role.id, member.id, "اسحب لترتيب العضو"),
            makeButton("↑", `تقديم ${member.displayName}`, () => { settings.memberOrder[role.id] = moveItem(members, member.id, -1); render(); }),
            makeButton("↓", `تأخير ${member.displayName}`, () => { settings.memberOrder[role.id] = moveItem(members, member.id, 1); render(); }),
            makeButton(hidden.includes(member.id) ? "إظهار" : "إخفاء", `تغيير ظهور ${member.displayName}`, () => {
              settings.hiddenMembers[role.id] = hidden.includes(member.id)
                ? hidden.filter((id) => id !== member.id) : [...hidden, member.id];
              render();
            }),
            makeSizeInput("عرض (0 جماعي)", size.width, (value) => saveSize("width", value)),
            makeSizeInput("ارتفاع (0 جماعي)", size.height, (value) => saveSize("height", value)),
          );
          controls.append(actions);
          wrapper.append(controls);
          setDropTarget(wrapper, "member", role.id, member.id);
          addResizeHandle(person, (newWidth, newHeight) => {
            saveSize("width", Math.min(1200, newWidth));
            saveSize("height", Math.min(1200, newHeight));
          });
        }
        memberGrid.append(wrapper);
      }
      card.append(memberGrid);
      grid.append(card);
    }
  }

  function syncInputs() {
    for (const key of ["columns", "cardWidth", "cardHeight", "memberColumns", "memberWidth", "memberHeight"]) {
      form.elements[key].value = settings[key];
    }
  }

  function setAccess(session) {
    const identity = session?.user?.identities?.find((item) => item.provider === "discord");
    const id = identity?.identity_data?.sub;
    canManage = allowedIds.has(id);
    openButton.hidden = !canManage;
    if (!canManage && editing) cancelEditing();
  }

  function cancelEditing() {
    if (!editing) return;
    settings = savedSettings;
    savedSettings = null;
    editing = false;
    form.hidden = true;
    section.classList.remove("role-editing");
    render();
  }

  async function load() {
    if (!client) {
      grid.textContent = "تعذّر الاتصال بـ Supabase لعرض الرتب.";
      return;
    }
    const [roleResult, settingsResult] = await Promise.all([
      client.functions.invoke("milan-discord-roles", { body: {} }),
      client.from("milan_role_display_settings").select("settings, updated_at").eq("id", 1).maybeSingle(),
    ]);
    if (roleResult.error || !Array.isArray(roleResult.data?.roles)) {
      console.error("تعذّر تحميل رتب Discord:", roleResult.error || "استجابة غير صالحة");
      grid.textContent = "تعذّر تحميل الرتب من Discord.";
      return;
    }
    if (settingsResult.error) {
      console.error("تعذّر تحميل إعدادات عرض الرتب:", settingsResult.error);
      grid.textContent = "تعذّر تحميل إعدادات عرض الرتب. تأكد من تحديث قاعدة البيانات.";
      return;
    }
    roles = roleResult.data.roles;
    if (roles.some((role) => !role.id || !Array.isArray(role.members) || role.members.some((member) => !member.id))) {
      grid.textContent = "دالة Discord تحتاج تحديثًا قبل عرض الرتب.";
      return;
    }
    const storedSettings = settingsResult.data?.settings ?? {};
    if (!validSettings(storedSettings)) {
      console.error("إعدادات عرض الرتب المحفوظة غير صالحة.");
      grid.textContent = "إعدادات عرض الرتب المحفوظة غير صالحة. راجع إعدادات قاعدة البيانات.";
      return;
    }
    settings = { ...structuredClone(defaults), ...storedSettings };
    settingsVersion = settingsResult.data?.updated_at ?? null;
    ready = true;
    render();
  }

  openButton.addEventListener("click", () => {
    if (!canManage) return;
    if (!ready) {
      window.alert("تعذّر تحميل الرتب أو إعداداتها. حدّث الصفحة وحاول مرة أخرى.");
      return;
    }
    savedSettings = structuredClone(settings);
    editing = true;
    if (emojiStatus === "idle") {
      emojiStatus = "loading";
      void loadEmojis();
    }
    form.hidden = false;
    section.classList.add("role-editing");
    syncInputs();
    status.textContent = "";
    document.querySelector("#milan-drawer-close").click();
    render();
    section.scrollIntoView({ behavior: "smooth", block: "start" });
    form.elements.columns.focus({ preventScroll: true });
  });
  cancelButton.addEventListener("click", cancelEditing);
  form.addEventListener("change", (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !Object.hasOwn(defaults, input.name)) return;
    if (!input.reportValidity()) return;
    settings[input.name] = Number(input.value);
    render();
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!canManage || !client || !form.reportValidity()) return;
    const controls = form.querySelectorAll("input, button");
    controls.forEach((control) => { control.disabled = true; });
    grid.inert = true;
    status.textContent = "جاري الحفظ...";
    const updatedAt = new Date(Math.max(Date.now(), settingsVersion ? Date.parse(settingsVersion) + 1 : 0)).toISOString();
    const table = client.from("milan_role_display_settings");
    const result = settingsVersion === null
      ? await table.insert({ id: 1, settings, updated_at: updatedAt }).select("updated_at").maybeSingle()
      : await table.update({ settings, updated_at: updatedAt }).eq("id", 1)
        .eq("updated_at", settingsVersion).select("updated_at").maybeSingle();
    controls.forEach((control) => { control.disabled = false; });
    grid.inert = false;
    if (result.error || !result.data) {
      console.error("تعذّر حفظ إعدادات الرتب:", result.error || "تغيرت الإعدادات منذ تحميل الصفحة.");
      status.textContent = "تعذّر الحفظ؛ ربما غيّرها محرر آخر. انسخ تعديلاتك إن لزم، ثم حدّث الصفحة وحاول مجددًا.";
      return;
    }
    settingsVersion = result.data.updated_at;
    status.textContent = "";
    savedSettings = null;
    editing = false;
    form.hidden = true;
    section.classList.remove("role-editing");
    render();
  });
  if (client) {
    client.auth.onAuthStateChange((_event, session) => setAccess(session));
    client.auth.getSession().then(({ data, error }) => {
      if (error) console.error("تعذّر التحقق من صلاحية إدارة الرتب:", error);
      else setAccess(data.session);
    });
  }
  void load();
})();
