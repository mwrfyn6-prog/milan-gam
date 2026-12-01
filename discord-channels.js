(function () {
  const client = window.MilanSupabaseClient;
  const guildId = "1120481694416392282";
  const ownerId = "239502294708649986";
  const shelf = document.querySelector("#discord-channels-shelf");
  const manage = document.querySelector("#discord-channel-manage");
  const manageStatus = document.querySelector("#discord-channel-manage-status");
  const grid = document.querySelector("#discord-channels-grid");
  const publicStatus = document.querySelector("#discord-channels-status");
  const dialog = document.querySelector("#discord-channel-dialog");
  const form = document.querySelector("#discord-channel-form");
  const editorTitle = document.querySelector("#discord-channel-editor-title");
  const title = document.querySelector("#discord-channel-title");
  const name = document.querySelector("#discord-channel-name");
  const color = document.querySelector("#discord-channel-color");
  const id = document.querySelector("#discord-channel-id");
  const description = document.querySelector("#discord-channel-description");
  const status = document.querySelector("#discord-channel-editor-status");
  const deleteButton = document.querySelector("#discord-channel-delete");
  let channels = [];
  let version = null;
  let editVersion = null;
  let editIndex = null;
  let allowed = false;
  let saving = false;
  const defaultColor = "#5865f2";

  function buttonTextColor(hex) {
    const components = [1, 3, 5].map((offset) => {
      const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * components[0] + 0.7152 * components[1] + 0.0722 * components[2];
    return luminance > 0.179 ? "#000000" : "#ffffff";
  }

  function channelId(value) {
    const text = value.trim();
    if (/^\d{1,25}$/.test(text)) return text;
    try {
      const url = new URL(text);
      if (url.protocol !== "https:" || !["discord.com", "discordapp.com"].includes(url.hostname) ||
          url.port || url.username || url.password) return null;
      const match = url.pathname.match(/^\/channels\/(\d{1,25})\/(\d{1,25})\/?$/);
      return match && match[1] === guildId ? match[2] : null;
    } catch {
      return null;
    }
  }

  function render() {
    grid.replaceChildren();
    manage.replaceChildren();
    channels.forEach((channel, index) => {
      const card = document.createElement("article");
      card.className = "discord-channel-card";
      const heading = document.createElement("h3");
      heading.textContent = channel.title;
      const link = document.createElement("a");
      link.href = `https://discord.com/channels/${guildId}/${channel.channelId}`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = `# ${channel.name}`;
      if (channel.buttonColor) {
        link.classList.add("custom-color");
        link.style.backgroundColor = channel.buttonColor;
        link.style.color = buttonTextColor(channel.buttonColor);
      }
      const text = document.createElement("p");
      text.textContent = channel.description;
      card.append(heading, link, text);
      grid.append(card);
      if (allowed) {
        const item = document.createElement("article");
        const label = document.createElement("strong");
        label.textContent = channel.title;
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "تعديل";
        button.setAttribute("aria-label", `تعديل روم ${channel.title}`);
        button.addEventListener("click", () => openEditor(index));
        item.append(label, button);
        manage.append(item);
      }
    });
    if (version) publicStatus.textContent = channels.length ? "" : "لا توجد رومات مضافة بعد.";
  }

  async function load() {
    if (!client) {
      publicStatus.textContent = "تعذّر تحميل الرومات: خدمة الموقع غير متاحة.";
      publicStatus.className = "error";
      return;
    }
    try {
      const { data, error } = await client.from("milan_discord_channels")
        .select("channels,updated_at").eq("id", 1).maybeSingle();
      if (error || !data || !Array.isArray(data.channels) || typeof data.updated_at !== "string" ||
          data.channels.some((channel) => !channel || typeof channel.title !== "string" ||
            typeof channel.name !== "string" || typeof channel.description !== "string" ||
            typeof channel.channelId !== "string" || !/^\d{1,25}$/.test(channel.channelId) ||
            (channel.buttonColor !== undefined && (typeof channel.buttonColor !== "string" ||
              !/^#[0-9a-f]{6}$/i.test(channel.buttonColor))))) {
        throw error || new Error("بيانات الرومات غير صالحة");
      }
      channels = data.channels;
      version = data.updated_at;
      publicStatus.className = "";
      manageStatus.textContent = "";
      render();
    } catch (error) {
      console.error("تعذّر تحميل رومات Discord:", error);
      publicStatus.textContent = "تعذّر تحميل الرومات. حدّث الصفحة للمحاولة مجددًا.";
      publicStatus.className = "error";
      manageStatus.textContent = "تعذّر تحميل الرومات؛ حدّث الصفحة قبل التعديل.";
      manageStatus.className = "error";
    }
  }

  function openEditor(index) {
    if (!allowed || !version || saving) return;
    editIndex = index;
    editVersion = version;
    const item = index === null ? { title: "", name: "", channelId: "", description: "" } : channels[index];
    editorTitle.textContent = index === null ? "إضافة روم" : "تعديل الروم";
    title.value = item.title;
    name.value = item.name;
    color.value = item.buttonColor || defaultColor;
    id.value = item.channelId;
    description.value = item.description;
    deleteButton.hidden = index === null;
    status.textContent = "";
    status.className = "";
    dialog.showModal();
  }

  async function save(nextChannels) {
    if (!allowed || !client || saving) return;
    saving = true;
    const controls = [...form.querySelectorAll("input, textarea, button")];
    controls.forEach((control) => { control.disabled = true; });
    status.textContent = "جارٍ الحفظ...";
    status.className = "";
    try {
      const updatedAt = new Date(Math.max(Date.now(), Date.parse(editVersion) + 1)).toISOString();
      const { data, error } = await client.from("milan_discord_channels")
        .update({ channels: nextChannels, updated_at: updatedAt }).eq("id", 1).eq("updated_at", editVersion)
        .select("updated_at").maybeSingle();
      if (error || !data) {
        console.error("تعذّر حفظ رومات Discord:", error || "تغيرت الرومات منذ فتح المحرر");
        status.textContent = error ? "تعذّر حفظ الرومات. حاول مجددًا." : "تغيّرت الرومات. حدّث الصفحة ثم أعد التعديل.";
        status.className = "error";
        return;
      }
      channels = nextChannels;
      version = data.updated_at;
      render();
      dialog.close();
    } catch (error) {
      console.error("تعذّر حفظ رومات Discord:", error);
      status.textContent = "تعذّر حفظ الرومات. حاول مجددًا.";
      status.className = "error";
    } finally {
      saving = false;
      controls.forEach((control) => { control.disabled = false; });
    }
  }

  document.querySelector("#discord-channel-add").addEventListener("click", () => openEditor(null));
  document.querySelector("#discord-channel-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => { if (saving) event.preventDefault(); });
  deleteButton.addEventListener("click", () => {
    if (!saving && editIndex !== null && window.confirm("هل تريد حذف هذا الروم من الموقع؟")) {
      void save(channels.filter((_item, index) => index !== editIndex));
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const parsedId = channelId(id.value);
    if (!parsedId || !title.value.trim() || !name.value.trim() || !description.value.trim()) {
      status.textContent = "أكمل البيانات وأدخل معرّف روم صحيحًا أو رابط روم من سيرفر Milan.";
      status.className = "error";
      return;
    }
    const item = { title: title.value.trim(), name: name.value.trim().replace(/^#\s*/, ""),
      channelId: parsedId, description: description.value.trim(), buttonColor: color.value };
    if (!item.name) {
      status.textContent = "أدخل اسم الروم.";
      status.className = "error";
      return;
    }
    const nextChannels = channels.slice();
    if (editIndex === null) nextChannels.push(item);
    else nextChannels[editIndex] = item;
    void save(nextChannels);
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
      if (error) console.error("تعذّر التحقق من صلاحية تعديل الرومات:", error);
      else setAccess(data.session);
    });
  }
  void load();
})();
