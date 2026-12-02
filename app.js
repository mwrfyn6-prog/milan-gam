(function () {
const gameGrid = document.querySelector("#game-grid");
const searchInput = document.querySelector("#game-search");
const emptyState = document.querySelector("#empty-state");
const dialog = document.querySelector("#room-dialog");
const dialogTitle = document.querySelector("#dialog-title");
const dialogDescription = document.querySelector("#dialog-description");
const dialogNote = document.querySelector("#dialog-note");
const roomForm = document.querySelector("#room-form");
const playerCount = document.querySelector("#player-count");
const quickJoinForm = document.querySelector("#quick-join-form");
const quickJoinCode = document.querySelector("#quick-join-code");
const quickJoinStatus = document.querySelector("#quick-join-status");
const loginButton = document.querySelector("#discord-login");
const logoutButton = document.querySelector("#discord-logout");
const profileBar = document.querySelector("#profile-bar");
const profileToggle = document.querySelector("#profile-toggle");
const profileMenu = document.querySelector("#profile-menu");
const profileXp = document.querySelector("#profile-xp");
const profileAvatar = document.querySelector("#profile-avatar");
const profileAvatarFallback = document.querySelector("#profile-avatar-fallback");
const leaderboardList = document.querySelector("#leaderboard-list");
const themeToggle = document.querySelector("#theme-toggle");
const milanMenuButton = document.querySelector("#milan-menu-button");
const milanDrawer = document.querySelector("#milan-side-drawer");
const milanDrawerBackdrop = document.querySelector("#milan-drawer-backdrop");
const milanDrawerClose = document.querySelector("#milan-drawer-close");
const drawerQuickJoin = document.querySelector("#drawer-open-quick-join");
const milanImportantDialog = document.querySelector("#milan-important-dialog");
const milanDrawerEditor = document.querySelector("#milan-drawer-editor");
const milanImportantEditorList = document.querySelector("#milan-important-editor-list");
const milanImportantAdd = document.querySelector("#milan-important-add");
const milanNotesDialog = document.querySelector("#milan-notes-dialog");
const milanNotesEditor = document.querySelector("#milan-notes-editor");
const milanNotesEdit = document.querySelector("#milan-notes-edit");
const milanNotesInput = document.querySelector("#milan-notes-input");
const milanNotesEditorStatus = document.querySelector("#milan-notes-editor-status");
const milanDrawerEditorStatus = document.querySelector("#milan-drawer-editor-status");
const milanImportantList = document.querySelector("#milan-important-list");
const milanNotesList = document.querySelector("#milan-notes-list");
const milanDrawerEditorCancel = document.querySelector("#milan-drawer-editor-cancel");
const milanAnnouncements = document.querySelector("#milan-announcements");
const milanAnnouncementGrid = document.querySelector("#milan-announcement-grid");
const importantPreviewTools = document.querySelector("#important-preview-tools");
const importantPreviewReturn = document.querySelector("#important-preview-return");
const emojiTools = window.MilanDiscordEmojis;
const openGamesScreenButton = document.querySelector("#open-games-screen");
const gamesScreen = document.querySelector("#games");
const gamesScreenBackdrop = document.querySelector("#games-screen-backdrop");
const gamesScreenClose = document.querySelector("#games-screen-close");
const openLeaderboardScreenButton = document.querySelector("#open-leaderboard-screen");
const leaderboardScreen = document.querySelector("#leaderboard");
const leaderboardScreenBackdrop = document.querySelector("#leaderboard-screen-backdrop");
const leaderboardScreenClose = document.querySelector("#leaderboard-screen-close");
const supabaseFactory = window.supabase && window.supabase.createClient;
const config = window.MILAN_SUPABASE_CONFIG;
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
  ? "أضف رابط Supabase ومفتاح النشر في supabase-config.js."
  : !supabaseFactory
    ? "تعذّر تحميل مكتبة Supabase. تحقق من اتصال الإنترنت ثم حدّث الصفحة."
    : "تعذّر تهيئة اتصال Supabase.";
window.MilanSupabaseClient = supabaseClient;

let currentSession = null;
let currentProfile = null;
let selectedGame = null;
const milanWhitelist = new Set([
  "239502294708649986",
  "732965227787714610",
  "589553667309568020",
  "761478412211978240",
  "900579933556969473",
  "1545160734655254599",
]);
const milanOwnerId = "239502294708649986";
const defaultMilanImportant = [
  { title: "معلومات الدخول", text: "كل لعبة لها حدّ مختلف لعدد اللاعبين، ويمكن للمضيف اختيار عدد المباريات قبل البدء.", titleColor: "#5438ae", textColor: "#77717a", cardColor: "#f2eefb" },
  { title: "المسابقة والنقاط", text: "الفائز يحصل على 25 XP، ويحصل باقي المشاركين على 5 XP عند انتهاء الجولة.", titleColor: "#5438ae", textColor: "#77717a", cardColor: "#f2eefb" },
];
const defaultMilanNotes = [
  "شارك رمز الغرفة فقط مع الأشخاص الذين تريدهم باللعب معك.",
  "قد تحتاج تحديث الصفحة إذا تغيّر إعداد قاعدة البيانات أو انتهت جلسة Discord.",
];
let milanImportant = defaultMilanImportant;
let milanNotes = defaultMilanNotes;
let isMilanOwner = false;
let milanDrawerLoaded = false;
let milanDrawerVersion = null;
let importantPreviewMode = false;
let editingImportantIndex = null;
let drawerEditSnapshot = null;
let drawerSaving = false;
const importantEditorData = new WeakMap();

function getDiscordUserId(user) {
  const identities = user && Array.isArray(user.identities) ? user.identities : [];
  const discordIdentity = identities.find((identity) => identity.provider === "discord");
  return (
    discordIdentity?.identity_data?.id ||
    discordIdentity?.identity_data?.sub ||
    discordIdentity?.identity_data?.provider_id ||
    discordIdentity?.id ||
    discordIdentity?.identity_id ||
    user?.app_metadata?.provider_id ||
    user?.user_metadata?.provider_id ||
    user?.user_metadata?.sub ||
    null
  );
}

function setWhitelistMenuVisibility(user) {
  const wasOwner = isMilanOwner;
  const discordId = getDiscordUserId(user);
  milanMenuButton.hidden = !discordId || !milanWhitelist.has(String(discordId));
  isMilanOwner = String(discordId) === milanOwnerId;
  milanImportantAdd.hidden = !isMilanOwner;
  milanNotesEdit.hidden = !isMilanOwner;
  if (!isMilanOwner) {
    if (milanImportantDialog.open) milanImportantDialog.close();
    if (milanNotesDialog.open) milanNotesDialog.close();
    if (importantPreviewMode) {
      importantPreviewMode = false;
      importantPreviewTools.hidden = true;
      renderMilanDrawerContent();
    }
  }
  if (wasOwner !== isMilanOwner) renderMilanDrawerContent();
  if (milanMenuButton.hidden) closeMilanDrawer();
}

function openMilanDrawer() {
  const returnToEditor = importantPreviewMode && isMilanOwner;
  if (importantPreviewMode) {
    importantPreviewMode = false;
    importantPreviewTools.hidden = true;
    renderMilanDrawerContent();
  }
  milanDrawer.hidden = false;
  milanDrawerBackdrop.hidden = false;
  milanDrawer.classList.add("open");
  milanDrawerBackdrop.classList.add("open");
  document.body.classList.add("milan-screen-active");
  milanDrawer.setAttribute("aria-hidden", "false");
  milanMenuButton.setAttribute("aria-expanded", "true");
  milanDrawerClose.focus();
  if (returnToEditor) milanImportantDialog.showModal();
}

function closeMilanDrawer() {
  const wasOpen = milanDrawer.classList.contains("open");
  milanDrawer.classList.remove("open");
  milanDrawerBackdrop.classList.remove("open");
  document.body.classList.remove("milan-screen-active");
  milanDrawer.setAttribute("aria-hidden", "true");
  milanMenuButton.setAttribute("aria-expanded", "false");
  if (wasOpen && !milanMenuButton.hidden) milanMenuButton.focus();
  window.setTimeout(() => {
    if (!milanDrawer.classList.contains("open")) {
      milanDrawer.hidden = true;
      milanDrawerBackdrop.hidden = true;
    }
  }, 220);
}

function openGamesScreen() {
  gamesScreen.hidden = false;
  gamesScreenBackdrop.hidden = false;
  gamesScreen.classList.add("open");
  gamesScreenBackdrop.classList.add("open");
  gamesScreen.setAttribute("aria-hidden", "false");
  document.body.classList.add("games-screen-active");
  searchInput.value = "";
  gameGrid.querySelectorAll(".game-card").forEach((card) => { card.hidden = false; });
  emptyState.hidden = true;
  window.setTimeout(() => gamesScreenClose.focus(), 20);
}

function closeGamesScreen() {
  gamesScreen.classList.remove("open");
  gamesScreenBackdrop.classList.remove("open");
  gamesScreen.setAttribute("aria-hidden", "true");
  document.body.classList.remove("games-screen-active");
  window.setTimeout(() => {
    gamesScreen.hidden = true;
    gamesScreenBackdrop.hidden = true;
  }, 220);
  openGamesScreenButton.focus();
}

function openLeaderboardScreen() {
  leaderboardScreen.hidden = false;
  leaderboardScreenBackdrop.hidden = false;
  leaderboardScreen.classList.add("open");
  leaderboardScreenBackdrop.classList.add("open");
  leaderboardScreen.setAttribute("aria-hidden", "false");
  document.body.classList.add("leaderboard-screen-active");
  window.setTimeout(() => leaderboardScreenClose.focus(), 20);
}

function closeLeaderboardScreen() {
  leaderboardScreen.classList.remove("open");
  leaderboardScreenBackdrop.classList.remove("open");
  leaderboardScreen.setAttribute("aria-hidden", "true");
  document.body.classList.remove("leaderboard-screen-active");
  window.setTimeout(() => {
    leaderboardScreen.hidden = true;
    leaderboardScreenBackdrop.hidden = true;
  }, 220);
  openLeaderboardScreenButton.focus();
}

function validImportantSize(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max ? value : 0;
}

function renderMilanDrawerContent(important = milanImportant, notes = milanNotes) {
  milanImportantList.replaceChildren();
  important.forEach((item, index) => {
    const article = document.createElement("article");
    article.classList.toggle("custom-important-text", Boolean(item.textColor && item.textColor !== "#77717a"));
    article.style.setProperty("--important-card-color", item.cardColor || "#f2eefb");
    article.style.setProperty("--important-title-color", item.titleColor || "#5438ae");
    article.style.setProperty("--important-text-color", item.textColor || "#77717a");
    const title = document.createElement("strong");
    const text = document.createElement("p");
    title.textContent = item.title || "عنوان الخبر";
    text.textContent = item.text || "نص الخبر";
    if (emojiTools.isValid(item.emoji)) title.prepend(emojiTools.createImage(item.emoji, "important-emoji"));
    title.style.textAlign = ["right", "center", "left"].includes(item.titleAlign) ? item.titleAlign : "";
    if (validImportantSize(item.titleSize, 8, 80)) title.style.setProperty("--shelf-title-size", `${item.titleSize}px`);
    if (validImportantSize(item.textSize, 8, 80)) text.style.setProperty("--shelf-text-size", `${item.textSize}px`);
    article.append(title, text);
    if (isMilanOwner) {
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "important-item-edit";
      edit.textContent = "تعديل";
      edit.setAttribute("aria-label", `تعديل ${item.title || "الخبر"}`);
      edit.addEventListener("click", () => openImportantEditor(index));
      article.append(edit);
    }
    milanImportantList.append(article);
  });

  milanNotesList.replaceChildren();
  notes.forEach((note) => {
    const item = document.createElement("li");
    item.textContent = note;
    milanNotesList.append(item);
  });

  milanAnnouncementGrid.replaceChildren();
  milanAnnouncements.hidden = important.length === 0 && !importantPreviewMode;
  important.forEach((item, index) => {
    const article = document.createElement("article");
    article.className = "milan-announcement-card";
    article.classList.toggle("custom-announcement-background", Boolean(item.cardColor && item.cardColor !== "#f2eefb"));
    article.classList.toggle("custom-announcement-text", Boolean(item.textColor && item.textColor !== "#77717a"));
    article.style.setProperty("--announcement-card-color", item.cardColor || "#f2eefb");
    article.style.setProperty("--announcement-title-color", item.titleColor || "#5438ae");
    article.style.setProperty("--announcement-text-color", item.textColor || "#77717a");
    const width = validImportantSize(item.width, 1, 1200);
    const height = validImportantSize(item.height, 1, 2000);
    if (width) article.style.width = `${width}px`;
    if (height) {
      article.style.height = `${height}px`;
      article.style.minHeight = "0";
      article.style.overflow = "auto";
    }

    const meta = document.createElement("div");
    meta.className = "milan-announcement-meta";
    meta.innerHTML = `<span>خبر مهم</span><span>${String(index + 1).padStart(2, "0")}</span>`;

    const title = document.createElement("h3");
    title.textContent = item.title || "عنوان الخبر";
    title.style.textAlign = ["right", "center", "left"].includes(item.titleAlign) ? item.titleAlign : "";
    if (validImportantSize(item.titleSize, 8, 80)) title.style.fontSize = `${item.titleSize}px`;
    if (emojiTools.isValid(item.emoji)) title.prepend(emojiTools.createImage(item.emoji, "important-emoji"));
    const text = document.createElement("p");
    text.textContent = item.text || "نص الخبر";
    if (validImportantSize(item.textSize, 8, 80)) text.style.fontSize = `${item.textSize}px`;
    article.append(meta, title, text);
    if (importantPreviewMode && index === (editingImportantIndex ?? drawerEditSnapshot.important.length)) addImportantResizeHandle(article);
    milanAnnouncementGrid.append(article);
  });
}

async function loadMilanDrawerContent() {
  if (!supabaseClient) {
    milanImportant = defaultMilanImportant;
    milanNotes = defaultMilanNotes;
    renderMilanDrawerContent();
    return;
  }
  const { data, error } = await supabaseClient
    .from("milan_drawer_content")
    .select("important,notes,updated_at")
    .eq("id", 1)
    .maybeSingle();
  const invalid = data && (!Array.isArray(data.important) || !Array.isArray(data.notes) ||
    data.important.some((item) => !item || typeof item !== "object" ||
      typeof item.title !== "string" || typeof item.text !== "string") ||
    data.notes.some((note) => typeof note !== "string"));
  if (error || invalid) {
    console.error("تعذّر تحميل الأشياء المهمة:", error || "البيانات المحفوظة غير صالحة.");
    milanDrawerEditorStatus.textContent = "تعذّر تحميل الأشياء المهمة. حدّث الصفحة قبل التعديل.";
    milanDrawerEditorStatus.className = "error";
  } else if (data) {
    milanImportant = data.important;
    milanNotes = data.notes;
    milanDrawerVersion = data.updated_at;
    milanDrawerLoaded = true;
  } else {
    milanDrawerLoaded = true;
  }
  if (importantPreviewMode) renderImportantPreview();
  else renderMilanDrawerContent();
}

function setTheme(theme) {
  const isDark = theme === "dark";
  document.body.dataset.theme = isDark ? "dark" : "light";
  themeToggle.querySelector(".theme-toggle-icon").textContent = isDark ? "☾" : "☼";
  const label = isDark ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن";
  themeToggle.setAttribute("aria-label", label);
  themeToggle.title = label;
}

let savedTheme = null;
try {
  savedTheme = window.localStorage.getItem("milan-theme");
} catch (error) {
  console.warn("تعذر قراءة إعداد المظهر المحفوظ.", error);
}
setTheme(savedTheme === "dark" ? "dark" : "light");

themeToggle.addEventListener("click", () => {
  const nextTheme = document.body.dataset.theme === "dark" ? "light" : "dark";
  setTheme(nextTheme);
  try {
    window.localStorage.setItem("milan-theme", nextTheme);
  } catch (error) {
    console.warn("تعذر حفظ إعداد المظهر.", error);
  }
});

document.querySelector("#year").textContent = String(new Date().getFullYear());

searchInput.addEventListener("input", () => {
  const query = searchInput.value.trim().toLocaleLowerCase("ar");
  let visibleCount = 0;
  gameGrid.querySelectorAll(".game-card").forEach((card) => {
    const matches = card.dataset.name.toLocaleLowerCase("ar").includes(query);
    card.hidden = !matches;
    if (matches) visibleCount += 1;
  });
  emptyState.hidden = visibleCount > 0;
});

function authErrorMessage(error) {
  const message = error && error.message ? error.message : "صار خطأ غير متوقع.";
  if (/not found|does not exist|schema cache/i.test(message)) {
    return "قاعدة بيانات Milan غير مجهزة. نفّذ ملف supabase-schema.sql من SQL Editor في Supabase.";
  }
  if (/jwt|expired|unauthorized/i.test(message)) {
    return "انتهت جلسة الدخول. سجّل خروج ثم ادخل عبر Discord مرة ثانية.";
  }
  return message;
}

function getDisplayName(user, profile) {
  const metadata = user.user_metadata || {};
  const discordName =
    metadata.global_name ||
    (metadata.custom_claims && metadata.custom_claims.global_name) ||
    metadata.full_name ||
    metadata.name ||
    metadata.preferred_username;
  return profile.display_name === "لاعب Milan" && discordName
    ? discordName
    : profile.display_name || discordName || "لاعب Milan";
}

function isSafeAvatarUrl(value) {
  if (!value) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function setProfileAvatar(url, name) {
  const hasAvatar = isSafeAvatarUrl(url);
  profileAvatarFallback.textContent = (name || "م").trim().charAt(0) || "م";
  profileAvatar.hidden = !hasAvatar;
  profileAvatarFallback.hidden = hasAvatar;
  profileAvatar.onerror = () => {
    profileAvatar.hidden = true;
    profileAvatarFallback.hidden = false;
  };
  if (hasAvatar) profileAvatar.src = url;
  else profileAvatar.removeAttribute("src");
}

function createAvatar(url, name) {
  const avatar = document.createElement("span");
  avatar.className = "avatar-shell leaderboard-avatar";
  const fallback = document.createElement("span");
  fallback.textContent = (name || "م").trim().charAt(0) || "م";
  fallback.setAttribute("aria-hidden", "true");
  avatar.append(fallback);
  if (isSafeAvatarUrl(url)) {
    const image = document.createElement("img");
    image.src = url;
    image.alt = "";
    image.referrerPolicy = "no-referrer";
    image.loading = "lazy";
    image.addEventListener("error", () => image.remove(), { once: true });
    avatar.prepend(image);
  }
  return avatar;
}

function addListText(list, text, className) {
  const item = document.createElement("li");
  item.className = className;
  item.textContent = text;
  list.append(item);
}

async function loadLeaderboard() {
  if (!supabaseClient || !currentSession) return;
  const { data, error } = await supabaseClient
    .from("milan_profiles")
    .select("display_name,xp,avatar_url")
    .order("xp", { ascending: false })
    .limit(10);
  if (error) {
    leaderboardList.replaceChildren();
    addListText(leaderboardList, "تعذّر تحميل لوحة المتصدرين.", "leaderboard-placeholder");
    return;
  }
  leaderboardList.replaceChildren();
  if (!data.length) {
    addListText(leaderboardList, "كونوا أول أبطال Milan!", "leaderboard-placeholder");
    return;
  }
  data.forEach((player, index) => {
    const item = document.createElement("li");
    const identity = document.createElement("span");
    identity.className = "leaderboard-identity";
    const rank = document.createElement("span");
    rank.className = "leaderboard-rank";
    rank.textContent = new Intl.NumberFormat("ar").format(index + 1);
    const name = document.createElement("span");
    name.className = "leaderboard-name";
    name.textContent = player.display_name || "لاعب Milan";
    const score = document.createElement("strong");
    score.textContent = `${new Intl.NumberFormat("ar").format(player.xp || 0)} XP`;
    identity.append(rank, createAvatar(player.avatar_url, name.textContent), name);
    item.append(identity, score);
    leaderboardList.append(item);
  });
}

function setQuickJoinStatus(message, isError = false) {
  quickJoinStatus.textContent = message;
  quickJoinStatus.className = `quick-join-status${isError ? " error" : ""}`;
  quickJoinStatus.hidden = false;
}

function setDialogStatus(message, isError = false) {
  dialogNote.textContent = message;
  dialogNote.className = `dialog-note${isError ? " error-message" : ""}`;
  dialogNote.hidden = false;
}

async function loadProfile(user) {
  const { data, error } = await supabaseClient
    .from("milan_profiles")
    .select("user_id,display_name,xp,avatar_url")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("ملفك الشخصي ما تجهّز. أعد تسجيل الدخول بعد إعداد قاعدة البيانات.");
  const displayName = getDisplayName(user, data);
  const metadata = user.user_metadata || {};
  currentProfile = {
    ...data,
    display_name: displayName,
    avatar_url: data.avatar_url || metadata.avatar_url || metadata.picture || null,
  };
  profileToggle.setAttribute("aria-label", `قائمة حساب ${displayName}`);
  profileXp.textContent = new Intl.NumberFormat("ar").format(data.xp || 0);
  setProfileAvatar(currentProfile.avatar_url, displayName);
  profileBar.hidden = false;
  loginButton.hidden = true;
  await loadLeaderboard();
}

async function handleSession(session) {
  currentSession = session;
  currentProfile = null;
  profileBar.hidden = true;
  profileAvatar.hidden = true;
  profileAvatarFallback.hidden = false;
  loginButton.hidden = false;
  setWhitelistMenuVisibility(session?.user);
  if (!session) {
    profileMenu.hidden = true;
    profileToggle.setAttribute("aria-expanded", "false");
    leaderboardList.replaceChildren();
    addListText(leaderboardList, "سجّل دخولك وابدأ اللعب لتظهر النتائج هنا.", "leaderboard-placeholder");
    milanImportant = defaultMilanImportant;
    milanNotes = defaultMilanNotes;
    renderMilanDrawerContent();
    return;
  }
  try {
    await loadProfile(session.user);
    await loadMilanDrawerContent();
  } catch (error) {
    setQuickJoinStatus(authErrorMessage(error), true);
    setDialogStatus(authErrorMessage(error), true);
  }
}

async function signInWithDiscord() {
  if (!supabaseClient) {
    window.alert("أضف رابط Supabase ومفتاح النشر في supabase-config.js أولاً.");
    return;
  }
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: "discord",
    options: {
      redirectTo: `${window.location.origin}${window.location.pathname}`,
      scopes: "identify email",
    },
  });
  if (error) window.alert(authErrorMessage(error));
}

async function runRoomCommand(action, options = {}, source = "dialog") {
  const report = source === "quick" ? setQuickJoinStatus : setDialogStatus;
  if (!supabaseClient) {
    report("الاتصال غير مهيأ. أضف إعدادات Supabase في supabase-config.js.", true);
    return;
  }
  if (!currentSession || !currentProfile) {
    report("سجّل الدخول عبر Discord أولاً عشان تلعب.", true);
    return;
  }
  report("جاري الاتصال بالغرفة...");
  const { data, error } = await supabaseClient.rpc("milan_room_command", {
    p_action: action,
    p_code: options.code || null,
    p_game: options.game || selectedGame || null,
    p_max_players: options.maxPlayers || null,
    p_display_name: currentProfile.display_name,
    p_payload: options.payload || {},
  });
  if (error) {
    report(authErrorMessage(error), true);
    return;
  }
  if (!data || !data.code) {
    report("لم يتمكن الموقع من فتح الغرفة. حاول مرة أخرى.", true);
    return;
  }
  if (!window.MilanRoom) {
    report("تعذّر فتح واجهة الغرفة. حدّث الصفحة وحاول مرة أخرى.", true);
    return;
  }
  void window.MilanRoom.open(data.code);
}

gameGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-game-id]");
  if (!button) return;
  const card = button.closest(".game-card");
  selectedGame = button.dataset.gameId;
  dialogTitle.textContent = button.dataset.game;
  dialogDescription.textContent = card.dataset.description;
  roomForm.reset();
  playerCount.replaceChildren();
  for (let count = Number(card.dataset.minPlayers); count <= Number(card.dataset.maxPlayers); count += 1) {
    const option = document.createElement("option");
    option.value = String(count);
    option.textContent = `${new Intl.NumberFormat("ar").format(count)} لاعبين`;
    playerCount.append(option);
  }
  setDialogStatus(currentSession
    ? "أنشئ غرفة وشارك رمزها مع أصحابك."
    : "سجّل دخولك باستخدام Discord قبل إنشاء غرفة.", !currentSession);
  dialog.showModal();
});

roomForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = roomForm.querySelector('[type="submit"]');
  submit.disabled = true;
  await runRoomCommand("create", {
    game: selectedGame,
    maxPlayers: Number(playerCount.value),
  });
  submit.disabled = false;
});

quickJoinForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const code = quickJoinCode.value.trim().toUpperCase();
  if (!/^[A-F0-9]{6}$/.test(code)) {
    setQuickJoinStatus("رمز الغرفة لازم يكون ٦ أحرف أو أرقام.", true);
    quickJoinCode.focus();
    return;
  }
  const button = quickJoinForm.querySelector('[type="submit"]');
  button.disabled = true;
  await runRoomCommand("join", { code }, "quick");
  button.disabled = false;
});

loginButton.addEventListener("click", () => void signInWithDiscord());
openGamesScreenButton.addEventListener("click", openGamesScreen);
gamesScreenClose.addEventListener("click", closeGamesScreen);
gamesScreenBackdrop.addEventListener("click", closeGamesScreen);
openLeaderboardScreenButton.addEventListener("click", openLeaderboardScreen);
leaderboardScreenClose.addEventListener("click", closeLeaderboardScreen);
leaderboardScreenBackdrop.addEventListener("click", closeLeaderboardScreen);
leaderboardScreen.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeLeaderboardScreen();
});
gamesScreen.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeGamesScreen();
});
if (milanMenuButton) {
  milanMenuButton.addEventListener("click", () => {
    if (milanDrawer.classList.contains("open")) closeMilanDrawer();
    else openMilanDrawer();
  });
}
milanDrawerClose.addEventListener("click", closeMilanDrawer);
milanDrawerBackdrop.addEventListener("click", closeMilanDrawer);
milanDrawer.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeMilanDrawer();
  if (event.key !== "Tab") return;
  const focusable = [...milanDrawer.querySelectorAll("a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex='-1'])")]
    .filter((element) => element.getClientRects().length);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
document.querySelector("#drawer-open-games").addEventListener("click", () => {
  closeMilanDrawer();
  openGamesScreen();
});
document.querySelector("#drawer-open-leaderboard").addEventListener("click", () => {
  closeMilanDrawer();
  openLeaderboardScreen();
});
drawerQuickJoin.addEventListener("click", () => {
  closeMilanDrawer();
  openGamesScreen();
  document.querySelector("#quick-join-form").scrollIntoView({ behavior: "smooth", block: "center" });
  window.setTimeout(() => quickJoinCode.focus(), 350);
});
function canEditDrawer() {
  if (!isMilanOwner) return;
  if (!milanDrawerLoaded) {
    window.alert("تعذّر تحميل المحتوى. حدّث الصفحة قبل التعديل.");
    return false;
  }
  return true;
}

function openImportantEditor(index) {
  if (!canEditDrawer()) return;
  if (index === null && milanImportant.length >= 20) {
    window.alert("يمكن إضافة 20 خبرًا كحد أقصى.");
    return;
  }
  editingImportantIndex = index;
  drawerEditSnapshot = { important: [...milanImportant], notes: [...milanNotes], version: milanDrawerVersion };
  const item = index === null
    ? { title: "", text: "", titleColor: "#5438ae", textColor: "#77717a", cardColor: "#f2eefb" }
    : drawerEditSnapshot.important[index];
  if (!item) {
    window.alert("تعذّر العثور على الخبر. حدّث الصفحة وحاول مجددًا.");
    return;
  }
  document.querySelector("#milan-important-dialog-title").textContent = index === null ? "إضافة خبر" : "تعديل الخبر";
  milanImportantEditorList.replaceChildren(createImportantEditorItem(item));
  milanDrawerEditorStatus.textContent = "";
  milanDrawerEditorStatus.className = "";
  milanImportantDialog.showModal();
  milanImportantEditorList.querySelector("input")?.focus();
}
milanImportantAdd.addEventListener("click", () => openImportantEditor(null));
milanDrawerEditorCancel.addEventListener("click", () => {
  milanImportantDialog.close();
  importantPreviewMode = false;
  importantPreviewTools.hidden = true;
  renderMilanDrawerContent();
});
for (const modal of [milanImportantDialog, milanNotesDialog]) {
  modal.addEventListener("cancel", (event) => {
    event.preventDefault();
    if (!drawerSaving) modal.close();
  });
}
milanNotesEdit.addEventListener("click", () => {
  if (!canEditDrawer()) return;
  drawerEditSnapshot = { important: [...milanImportant], notes: [...milanNotes], version: milanDrawerVersion };
  milanNotesInput.value = milanNotes.join("\n");
  milanNotesEditorStatus.textContent = "";
  milanNotesEditorStatus.className = "";
  milanNotesDialog.showModal();
  milanNotesInput.focus();
});
document.querySelector("#milan-notes-editor-cancel").addEventListener("click", () => milanNotesDialog.close());
importantPreviewReturn.addEventListener("click", openMilanDrawer);

function createImportantEditorItem(item) {
  const card = document.createElement("div");
  card.className = "milan-important-editor-card";
  card.innerHTML = `
    <div class="milan-important-editor-fields">
      <label>العنوان
        <input type="text" class="important-title" maxlength="80" value="">
      </label>
      <label>النص
        <textarea class="important-text" rows="3" maxlength="500"></textarea>
      </label>
      <div class="milan-important-colors">
        <label><span>لون العنوان</span><input type="color" class="important-title-color" value="#5438ae"></label>
        <label><span>لون النص</span><input type="color" class="important-text-color" value="#77717a"></label>
        <label><span>لون المربع</span><input type="color" class="important-card-color" value="#f2eefb"></label>
      </div>
      <div class="important-layout-fields">
        <label>محاذاة العنوان
          <select class="important-title-align">
            <option value="right">يمين</option><option value="center">وسط</option><option value="left">يسار</option>
          </select>
        </label>
        <label>حجم العنوان <input type="number" class="important-title-size" min="8" max="80" placeholder="تلقائي"></label>
        <label>حجم النص <input type="number" class="important-text-size" min="8" max="80" placeholder="تلقائي"></label>
        <label>عرض البطاقة (0 تلقائي) <input type="number" class="important-width" min="0" max="1200" required></label>
        <label>ارتفاع البطاقة (0 تلقائي) <input type="number" class="important-height" min="0" max="2000" required></label>
      </div>
      <details class="important-emoji-controls">
        <summary>إيموجي الخبر</summary>
        <div class="important-emoji-content"></div>
      </details>
      <button type="button" class="important-preview-button">معاينة وتغيير الحجم بالسحب</button>
    </div>
    <button type="button" class="milan-important-remove" aria-label="حذف الخبر">×</button>
  `;
  card.querySelector(".important-title").value = item.title || "";
  card.querySelector(".important-text").value = item.text || "";
  card.querySelector(".important-title-color").value = item.titleColor || "#5438ae";
  card.querySelector(".important-text-color").value = item.textColor || "#77717a";
  card.querySelector(".important-card-color").value = item.cardColor || "#f2eefb";
  card.querySelector(".important-title-align").value = ["right", "center", "left"].includes(item.titleAlign) ? item.titleAlign : "right";
  card.querySelector(".important-title-size").value = validImportantSize(item.titleSize, 8, 80) || "";
  card.querySelector(".important-text-size").value = validImportantSize(item.textSize, 8, 80) || "";
  card.querySelector(".important-width").value = validImportantSize(item.width, 1, 1200);
  card.querySelector(".important-height").value = validImportantSize(item.height, 1, 2000);
  importantEditorData.set(card, { original: item, emoji: emojiTools.isValid(item.emoji) ? item.emoji : null });
  const emojiDetails = card.querySelector(".important-emoji-controls");
  emojiDetails.addEventListener("toggle", () => {
    if (emojiDetails.open) void renderImportantEmojiPicker(card);
  });
  card.querySelector(".important-preview-button").addEventListener("click", () => {
    if (!milanDrawerEditor.reportValidity()) return;
    importantPreviewMode = true;
    importantPreviewTools.hidden = false;
    renderImportantPreview();
    const index = editingImportantIndex ?? drawerEditSnapshot.important.length;
    milanImportantDialog.close();
    closeMilanDrawer();
    window.setTimeout(() => {
      milanAnnouncementGrid.children[index]?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 250);
  });
  const remove = card.querySelector(".milan-important-remove");
  remove.hidden = editingImportantIndex === null;
  remove.addEventListener("click", () => {
    if (!window.confirm("حذف هذا الخبر؟ سيُحذف عند الضغط على حفظ.")) return;
    card.remove();
    milanDrawerEditorStatus.textContent = "اضغط حفظ لتأكيد حذف الخبر، أو إلغاء للتراجع.";
  });
  return card;
}

function readImportantEditorItem(card) {
  const data = importantEditorData.get(card);
  const item = {
    ...data.original,
    title: card.querySelector(".important-title").value.trim(),
    text: card.querySelector(".important-text").value.trim(),
    titleColor: card.querySelector(".important-title-color").value,
    textColor: card.querySelector(".important-text-color").value,
    cardColor: card.querySelector(".important-card-color").value,
  };
  const alignment = card.querySelector(".important-title-align").value;
  if (alignment !== "right" || Object.hasOwn(data.original, "titleAlign")) item.titleAlign = alignment;
  for (const [key, selector] of [["titleSize", ".important-title-size"], ["textSize", ".important-text-size"]]) {
    const value = card.querySelector(selector).value;
    if (value) item[key] = Number(value);
    else delete item[key];
  }
  for (const [key, selector] of [["width", ".important-width"], ["height", ".important-height"]]) {
    const value = Number(card.querySelector(selector).value);
    if (value || Object.hasOwn(data.original, key)) item[key] = value;
  }
  if (data.emoji) item.emoji = data.emoji;
  else delete item.emoji;
  return item;
}

function renderImportantPreview() {
  const item = readImportantEditorItem(milanImportantEditorList.querySelector(".milan-important-editor-card"));
  const items = [...drawerEditSnapshot.important];
  if (editingImportantIndex === null) items.push(item);
  else items[editingImportantIndex] = item;
  renderMilanDrawerContent(items);
}

function addImportantResizeHandle(article) {
  const editorCard = milanImportantEditorList.firstElementChild;
  const widthInput = editorCard.querySelector(".important-width");
  const heightInput = editorCard.querySelector(".important-height");
  const handle = document.createElement("span");
  handle.className = "important-resize-handle";
  handle.title = "اسحب لتغيير حجم البطاقة";
  handle.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    const rect = article.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const originalWidth = widthInput.value;
    const originalHeight = heightInput.value;
    handle.setPointerCapture(event.pointerId);
    const move = (e) => {
      const width = Math.max(100, Math.min(1200, milanAnnouncementGrid.clientWidth, Math.round(rect.width + startX - e.clientX)));
      const height = Math.max(60, Math.min(2000, Math.round(rect.height + e.clientY - startY)));
      article.style.width = `${width}px`;
      article.style.height = `${height}px`;
      article.style.minHeight = "0";
      article.style.overflow = "auto";
      widthInput.value = width;
      heightInput.value = height;
    };
    const cleanup = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", finish);
      handle.removeEventListener("pointercancel", cancel);
    };
    const finish = (e) => { move(e); cleanup(); renderImportantPreview(); };
    const cancel = () => {
      cleanup();
      widthInput.value = originalWidth;
      heightInput.value = originalHeight;
      renderImportantPreview();
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", finish);
    handle.addEventListener("pointercancel", cancel);
  });
  article.append(handle);
}

async function renderImportantEmojiPicker(card) {
  const content = card.querySelector(".important-emoji-content");
  content.textContent = "جارٍ تحميل الإيموجيات...";
  try {
    const emojis = await emojiTools.load(supabaseClient);
    if (!card.isConnected) return;
    content.replaceChildren();
    const data = importantEditorData.get(card);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "إزالة الإيموجي";
    remove.disabled = !data.emoji;
    remove.addEventListener("click", () => { data.emoji = null; void renderImportantEmojiPicker(card); });
    content.append(remove);
    if (!emojis.length) {
      content.append(document.createTextNode(" لا توجد إيموجيات في السيرفر."));
      return;
    }
    if (data.emoji && !emojis.some((emoji) => emoji.id === data.emoji.id)) {
      const message = document.createElement("p");
      message.textContent = "الإيموجي المختار لم يعد موجودًا في السيرفر.";
      content.append(message);
    }
    const list = document.createElement("div");
    list.className = "important-emoji-list";
    for (const emoji of emojis) {
      const button = document.createElement("button");
      button.type = "button";
      button.title = emoji.name;
      button.setAttribute("aria-label", `اختيار إيموجي ${emoji.name}`);
      button.setAttribute("aria-pressed", String(data.emoji?.id === emoji.id));
      button.append(emojiTools.createImage(emoji, "important-emoji-option"));
      button.addEventListener("click", () => { data.emoji = { ...emoji }; void renderImportantEmojiPicker(card); });
      list.append(button);
    }
    content.append(list);
  } catch (error) {
    console.error("تعذّر تحميل إيموجيات Discord:", error);
    content.textContent = "تعذّر تحميل الإيموجيات. أغلق القائمة وافتحها للمحاولة مجددًا.";
    if (importantEditorData.get(card).emoji) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "إزالة الإيموجي";
      remove.addEventListener("click", () => { importantEditorData.get(card).emoji = null; remove.remove(); });
      content.append(remove);
    }
  }
}

async function saveDrawerContent(important, notes, form, status) {
  if (!isMilanOwner || !supabaseClient || drawerSaving) return false;
  const controls = [...form.querySelectorAll("input, textarea, select, button")];
  drawerSaving = true;
  controls.forEach((control) => { control.disabled = true; });
  status.textContent = "جاري الحفظ...";
  status.className = "";
  const version = drawerEditSnapshot.version;
  const updatedAt = new Date(Math.max(Date.now(), version ? Date.parse(version) + 1 : 0)).toISOString();
  const table = supabaseClient.from("milan_drawer_content");
  try {
    const result = version === null
      ? await table.insert({ id: 1, important, notes, updated_at: updatedAt }).select("updated_at").maybeSingle()
      : await table.update({ important, notes, updated_at: updatedAt }).eq("id", 1)
        .eq("updated_at", version).select("updated_at").maybeSingle();
    if (result.error || !result.data) {
      console.error("تعذّر حفظ محتوى القائمة:", result.error || "تغير المحتوى منذ تحميل الصفحة.");
      status.textContent = result.error ? authErrorMessage(result.error) : "تغير المحتوى منذ تحميل الصفحة. حدّث الصفحة قبل إعادة التعديل.";
      status.className = "error";
      return false;
    }
    milanDrawerVersion = result.data.updated_at;
    milanImportant = important;
    milanNotes = notes;
    importantPreviewMode = false;
    importantPreviewTools.hidden = true;
    renderMilanDrawerContent();
    return true;
  } catch (error) {
    console.error("تعذّر حفظ محتوى القائمة:", error);
    status.textContent = "تعذّر حفظ المحتوى. حاول مجددًا.";
    status.className = "error";
    return false;
  } finally {
    drawerSaving = false;
    controls.forEach((control) => { control.disabled = false; });
  }
}

milanDrawerEditor.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!milanDrawerEditor.reportValidity()) return;
  const card = milanImportantEditorList.querySelector(".milan-important-editor-card");
  const important = [...drawerEditSnapshot.important];
  if (card) {
    const item = readImportantEditorItem(card);
    if (!item.title || !item.text) {
      milanDrawerEditorStatus.textContent = "أكمل عنوان الخبر ونصه.";
      milanDrawerEditorStatus.className = "error";
      return;
    }
    if (editingImportantIndex === null) important.push(item);
    else important[editingImportantIndex] = item;
  } else if (editingImportantIndex !== null) {
    important.splice(editingImportantIndex, 1);
  } else {
    return;
  }
  if (await saveDrawerContent(important, drawerEditSnapshot.notes, milanDrawerEditor, milanDrawerEditorStatus)) milanImportantDialog.close();
});
milanNotesEditor.addEventListener("submit", async (event) => {
  event.preventDefault();
  const notes = milanNotesInput.value.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 30);
  if (await saveDrawerContent(drawerEditSnapshot.important, notes, milanNotesEditor, milanNotesEditorStatus)) milanNotesDialog.close();
});
profileToggle.addEventListener("click", () => {
  profileMenu.hidden = !profileMenu.hidden;
  profileToggle.setAttribute("aria-expanded", String(!profileMenu.hidden));
});
document.addEventListener("click", (event) => {
  if (!profileBar.contains(event.target)) {
    profileMenu.hidden = true;
    profileToggle.setAttribute("aria-expanded", "false");
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !profileMenu.hidden) {
    profileMenu.hidden = true;
    profileToggle.setAttribute("aria-expanded", "false");
    profileToggle.focus();
  }
});
logoutButton.addEventListener("click", async () => {
  if (!supabaseClient) return;
  let notificationError = null;
  try {
    const { error } = await supabaseClient.rpc("milan_notify_auth_event", { p_event: "logout" });
    notificationError = error;
  } catch (error) {
    notificationError = error;
  }
  const { error } = await supabaseClient.auth.signOut();
  if (error) window.alert(authErrorMessage(error));
  else if (notificationError) {
    console.error("Could not send Discord logout notification.", notificationError);
    const reason = typeof notificationError.message === "string"
      ? notificationError.message
      : String(notificationError);
    window.alert(`تم تسجيل الخروج، لكن تعذّر إرسال إشعار Discord.\n\nالسبب: ${reason}`);
  }
});

document.querySelector("#dialog-close").addEventListener("click", () => dialog.close());

if (supabaseClient) {
  void loadMilanDrawerContent();
  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_IN") {
      window.setTimeout(() => {
        void supabaseClient.rpc("milan_notify_auth_event", { p_event: "login" })
          .then(({ error }) => {
            if (error) console.error("Could not send Discord login notification.", error);
          })
          .catch((error) => console.error("Could not send Discord login notification.", error));
      }, 0);
    }
    window.setTimeout(() => void handleSession(session), 0);
  });
  supabaseClient.auth.getSession().then(({ data, error }) => {
    if (error) setQuickJoinStatus(authErrorMessage(error), true);
    else void handleSession(data.session);
  });
} else {
  loginButton.disabled = true;
  loginButton.title = supabaseSetupMessage;
  leaderboardList.replaceChildren();
  addListText(leaderboardList, supabaseSetupMessage, "leaderboard-placeholder");
}
})();
