(function () {
  let pending = null;

  function isValid(emoji) {
    return emoji && typeof emoji === "object" && !Array.isArray(emoji) &&
      typeof emoji.id === "string" && /^\d+$/.test(emoji.id) &&
      typeof emoji.name === "string" && emoji.name.length > 0 && emoji.name.length <= 100 &&
      typeof emoji.animated === "boolean";
  }

  function createImage(emoji, className) {
    const image = document.createElement("img");
    image.className = className;
    image.src = `https://cdn.discordapp.com/emojis/${emoji.id}.${emoji.animated ? "gif" : "png"}?size=64`;
    image.alt = `إيموجي ${emoji.name}`;
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    return image;
  }

  function load(client) {
    if (!pending) {
      pending = client.functions.invoke("milan-discord-roles?kind=emojis", { body: {} }).then((result) => {
        if (result.error) throw result.error;
        if (!Array.isArray(result.data?.emojis) || !result.data.emojis.every(isValid)) {
          throw new Error("Invalid Discord emojis response");
        }
        return result.data.emojis;
      }).catch((error) => {
        pending = null;
        throw error;
      });
    }
    return pending;
  }

  window.MilanDiscordEmojis = { isValid, createImage, load };
})();
